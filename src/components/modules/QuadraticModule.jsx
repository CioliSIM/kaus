import { useState, useEffect, useRef, createContext, useContext } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { useSounds } from "../useSounds"
import { getBetweenMsg } from "../CoachMessage"
import { coachSay, piPresence, piSilence, setCoachOverlayVisible } from "../CoachOverlay"
import { stopSpeaking, CoachRead } from "../Coach"
import SquarePlayground from "../SquarePlayground"
import { useCoachCompanion, CoachTakeover, CoachGuide } from "../CoachCompanion"
import Coach from "../Coach"
import ChapterVoice from "../ChapterVoice"
import AskBlock from "../AskBlock"

// ── Palette ───────────────────────────────────────────────────────────────────
const P = (dark) => ({
  ink:  dark ? "#e8e0d4" : "#1a1814",
  ink2: dark ? "#9e9080" : "#4a4540",
  bg:   dark ? "#0f0e0c" : "#f9f6f0",
  bg2:  dark ? "#181510" : "#f2ede4",
  bdr:  dark ? "#2a2620" : "#ddd5c8",
  card: dark ? "#1a1714" : "#ffffff",
  warm: dark ? "#d4703a" : "#c8602a", warmT: dark ? "#d4703a" : "#b3541f",
  sage: dark ? "#4a8070" : "#2d5a4e", sageT: dark ? "#569182" : "#2d5a4e",
  sand: dark ? "#b89848" : "#a8893e", sandT: dark ? "#b89848" : "#7f6626",
})

// This module renders no progress indicator and no correct-answer flash: the
// shell owns the slide counter, and a correct answer is already acknowledged
// in place by the feedback box under the question.

// A `setTimeout` that schedules a `setState` and keeps no handle can fire
// into a tree that has already gone: `Next` unmounts its whole slide 1100ms
// after the click, and the module unmounts on navigation. The callback then
// warns, keeps its whole closure alive for the length of the delay, and in
// `Next`'s case advances a slide the reader has already walked away from.
// Every deferred `setState` in this module routes through this one hook
// rather than carrying its own ref and cleanup effect: `later` is
// `setTimeout` with the handle kept and cleared on unmount. Same contract as
// `useTimers` in the other modules, deliberately identical so a reader who
// has met it once does not have to read it again.
function useTimers(){
  const handles=useRef([])
  useEffect(()=>()=>{handles.current.forEach(clearTimeout);handles.current=[]},[])
  return (fn,ms)=>{
    const h=setTimeout(()=>{
      handles.current=handles.current.filter(x=>x!==h)
      fn()
    },ms)
    handles.current.push(h)
    return h
  }
}

// ── Continue button ───────────────────────────────────────────────────────────
function Next({ onClick, dark, label = "Continue →" }) {
  const pal = P(dark)
  const [between, setBetween] = useState(null)
  const later = useTimers()

  function handleClick() {
    const msg = getBetweenMsg()
    setBetween(msg)
    later(() => { setBetween(null); onClick() }, 1100)
  }

  return (
    <>
      <AnimatePresence>
        {between && (
          <motion.div
            initial={{ opacity:0, y:8 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0 }}
            style={{ marginTop:"1.2rem", fontFamily:"'DM Mono',monospace",
                     fontSize:"0.72rem", color:pal.sandT, letterSpacing:"0.1em",
                     fontStyle:"italic" }}>
            {between}
          </motion.div>
        )}
      </AnimatePresence>
      {!between && (
        <motion.button whileHover={{ scale:1.03, y:-1 }} whileTap={{ scale:0.97 }}
          onClick={handleClick}
          style={{ background:pal.warm, border:"none", borderRadius:12,
                   padding:"0.85rem 2.2rem", color:"#fff", fontSize:"1rem",
                   fontWeight:600, cursor:"pointer", marginTop:"1.8rem",
                   display:"block", boxShadow:"0 4px 16px rgba(200,96,42,0.3)" }}>
          {label}
        </motion.button>
      )}
    </>
  )
}

// ── A visible level-up moment when a playground is completed:
//    athletic-progression language ("level cleared", "moved up"),
//    not "task complete". Shown once, right when the gate opens. ────
function LevelBadge({ dark, label }) {
  const pal = P(dark)
  const sounds = useSounds()

  useEffect(() => {
    sounds.correct()
  }, [])

  return (
    <motion.div initial={{ opacity:0, scale:0.7, y:6 }} animate={{ opacity:1, scale:1, y:0 }}
      transition={{ type:"spring", stiffness:340, damping:18 }}
      style={{ display:"inline-flex", alignItems:"center", gap:"0.5rem",
               background: dark ? "rgba(212,112,58,0.16)" : "rgba(200,96,42,0.1)",
               border: `1px solid ${pal.warm}`, borderRadius: 999,
               padding:"0.4rem 0.9rem", marginBottom:"1rem" }}>
      <motion.span initial={{ rotate:-20 }} animate={{ rotate:0 }} transition={{ delay:0.1, type:"spring", stiffness:400 }}
        style={{ fontSize:"0.95rem" }}>🏅</motion.span>
      <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.74rem", fontWeight:700,
                     color: pal.warmT, letterSpacing:"0.04em" }}>
        {label}
      </span>
    </motion.div>
  )
}

function VietaPlayground({ dark, onPlay }) {
  const pal = P(dark)
  const [r1, setR1] = useState(-2)
  const [r2, setR2] = useState(3)
  const [dragging, setDragging] = useState(null)
  const [moved, setMoved] = useState(new Set())
  // Mini-game layer: two concrete targets to chase with the same drag,
  // so this stops being "move a dot, read a formula" and becomes an
  // actual small game with a goal and a payoff. One at a time, like a
  // level clearing.
  const [goalRound, setGoalRound] = useState(0)   // 0: chasing sum=0, 1: chasing prod=0, 2: both cleared
  const nudgedRef = useRef(false)                  // the idle nudge fires at most ONCE, ever
  const sumCelebrated = useRef(false)
  const prodCelebrated = useRef(false)
  const lastGoalMsg = useRef(-1)

  useEffect(()=>{ return piPresence("exploring", 6000) },[])

  const svgRef = useRef(null)
  const playTimer = useRef(null)
  // The ref alone is not enough here: it is cleared on the next drag move but
  // never on unmount, so letting go of a root and leaving the slide inside
  // three seconds would fire `onPlay` into a dead tree. `later` keeps the
  // debounce, since the ref is still cleared per move, and adds the unmount
  // clear the ref cannot give it.
  const later = useTimers()

  const W = 300, H = 224
  const MX0=-5, MX1=5, MY0=16, MY1=-28
  const X0=24, X1=W-24, Y0=8, Y1=H-20
  const toPixX = mx => X0 + (mx-MX0)/(MX1-MX0)*(X1-X0)
  const toPixY = my => Y0 + (MY0-my)/(MY0-MY1)*(Y1-Y0)
  const toMathX = px => Math.max(-5,Math.min(5,Math.round((MX0+(px-X0)/(X1-X0)*(MX1-MX0))*2)/2))

  const axisY = toPixY(0)
  const sum = r1+r2, prod = r1*r2
  const bCoef = -sum

  function curvePts() {
    const pts=[]
    for(let mx=MX0-0.1;mx<=MX1+0.1;mx+=0.1){
      const my=(mx-r1)*(mx-r2)
      pts.push(`${toPixX(mx).toFixed(1)},${toPixY(my).toFixed(1)}`)
    }
    return pts.join(" ")
  }

  // Every other number on this plot is typeset with a real minus sign (the
  // shared Axes does it too), so the readouts use one instead of a hyphen.
  const MINUS = n => String(n).replace("-", "\u2212")
  // Roots snap to a 0.5 grid, so the sum is a multiple of 0.5 and both the
  // product and the midpoint are multiples of 0.25. One decimal place is not
  // enough for either: it prints "\u221215.8" for a product that is really
  // \u221215.75, with the equation underneath repeating the same wrong
  // figure, and it rounds a midpoint of −1.25 so that "twice the midpoint"
  // reads 2 × (−1.3) = −2.6 beside a sum of −2.5. Two places are exact for
  // every value this playground can produce.
  function fmt(n){ return MINUS(Number.isInteger(n)?String(n):String(Math.round(n*100)/100)) }

  function handleMove(clientX){
    const el=svgRef.current; if(!el) return
    const rect=el.getBoundingClientRect()
    const px=(clientX-rect.left)*(W/rect.width)
    const v=toMathX(px)
    if(dragging==="r1"){ setR1(v); setMoved(m=>new Set([...m,"r1"])) }
    if(dragging==="r2"){ setR2(v); setMoved(m=>new Set([...m,"r2"])) }
    clearTimeout(playTimer.current)
    playTimer.current=later(()=>onPlay?.(),3000)
    if(!nudgedRef.current){
      nudgedRef.current = true
      // Not a stage direction: telling the reader what to do with their hand
      // says nothing about the mathematics. The line names what the dashed
      // line IS, which is the one fact that makes the sum card readable
      // later.
      coachSay("idle","That dashed line is the average of your two roots, so it can never get out from between them, however far you pull.")
    }
  }

  useEffect(()=>{
    if(!dragging) return
    const onMove=e=>handleMove(e.clientX??e.touches?.[0]?.clientX)
    const onUp=()=>setDragging(null)
    window.addEventListener("pointermove",onMove)
    window.addEventListener("pointerup",onUp)
    return()=>{ window.removeEventListener("pointermove",onMove); window.removeEventListener("pointerup",onUp) }
  },[dragging,r1,r2])

  const r1px=toPixX(r1), r2px=toPixX(r2)
  const bothMoved=moved.size>=2
  const width = Math.abs(r2-r1)
  // The two on-screen anchors for Vieta (see the SVG note below). The product
  // can easily run past the visible band (roots at ±5 give 25), so its marker
  // clamps to the edge and says which way it went instead of silently
  // vanishing off-canvas.
  const midPx = toPixX(sum/2)
  const yIntClamped = prod > MY0 || prod < MY1
  const yIntPy = toPixY(Math.max(MY1+1.5, Math.min(MY0-1.5, prod)))

  // Goal detection: a real target to chase, not just free dragging.
  const sumGoalHit  = bothMoved && Math.abs(sum) < 0.26 && r1 !== r2
  const prodGoalHit = bothMoved && Math.abs(prod) < 0.26

  useEffect(()=>{
    if(goalRound===0 && sumGoalHit && !sumCelebrated.current){
      sumCelebrated.current = true
      playSound("discover")
      coachSay("correct", randomVariant([
        "Mirror the roots and the sum vanishes. Every time.",
        "Equal distance, opposite sides, sum zero. No exceptions.",
        "There it is: the sum dies the instant they mirror each other.",
      ], lastGoalMsg))
      later(()=>setGoalRound(1), 900)
    }
  },[sumGoalHit, goalRound])

  useEffect(()=>{
    if(goalRound===1 && prodGoalHit && !prodCelebrated.current){
      prodCelebrated.current = true
      playSound("discover")
      coachSay("correct", randomVariant([
        "One root on zero, product zero. Not luck, just the formula.",
        "Level two down: land either root on 0 and the product goes with it.",
        "Zero times anything is zero, and you just watched Vieta say so.",
      ], lastGoalMsg))
      later(()=>setGoalRound(2), 900)
    }
  },[prodGoalHit, goalRound])

  return (
    <div style={{borderRadius:16,overflow:"hidden",
      border:`2px solid ${pal.bdr}`,background:dark?"#0e0c08":"#faf7f2",
      marginBottom:"0.8rem",boxShadow:dark?"0 6px 24px rgba(0,0,0,0.35)":"0 6px 24px rgba(0,0,0,0.08)"}}>

      {/* World context */}
      <div style={{padding:"0.5rem 0.9rem",background:dark?"rgba(45,90,78,0.08)":"rgba(45,90,78,0.05)",
        borderBottom:`1px solid ${pal.bdr}33`}}>
        <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.7}}>
          <span style={{fontSize:"1.15rem"}}>🎵</span>{" "}
          <strong style={{color:pal.sageT}}>Audio engineering:</strong>{" "}
          <span style={{color:pal.ink}}>every filter blocks certain frequencies, and those frequencies are its roots.</span>
        </div>
      </div>

      {/* The picture carries four different marks, and with no legend the
          first thing a reader meets is a guess. One compact legend, in the
          marks' own colours, before they look. */}
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.35rem 0.9rem",
        padding:"0.5rem 0.9rem 0.45rem",borderBottom:`1px solid ${pal.bdr}33`}}>
        {[
          { c:pal.warm, shape:"dot",  t:<>drag <b style={{color:pal.warmT}}>x₁</b> and <b style={{color:pal.sageT}}>x₂</b></>, c2:pal.sage },
          { c:pal.sand, shape:"dash", t:<>the midpoint between them</> },
          { c:pal.ink,  shape:"ring", t:<>where the curve meets the y-axis</> },
        ].map(({c,c2,shape,t},i)=>(
          <span key={i} style={{display:"inline-flex",alignItems:"center",gap:"0.38rem",
            fontSize:"1rem",color:pal.ink2,lineHeight:1.4}}>
            {shape==="dot" && <span style={{display:"inline-flex",gap:2}}>
              <span style={{width:11,height:11,borderRadius:99,background:c}}/>
              <span style={{width:11,height:11,borderRadius:99,background:c2}}/>
            </span>}
            {shape==="dash" && <span style={{width:22,height:0,borderTop:`2.5px dashed ${c}`}}/>}
            {shape==="ring" && <span style={{width:11,height:11,borderRadius:99,border:`2.5px solid ${c}`}}/>}
            {t}
          </span>
        ))}
      </div>

      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%"
        style={{display:"block",touchAction:"none",cursor:dragging?"grabbing":"default"}}>
        {[-4,-2,2,4].map(v=>(
          <line key={v} x1={toPixX(v)} y1={Y0} x2={toPixX(v)} y2={Y1}
            stroke={dark?"#1e1c18":"#e8e4dc"} strokeWidth={0.8} opacity={0.5}/>
        ))}
        {/* The product card claims the curve "cuts the y-axis" at x₁·x₂, so a
            y-axis has to be drawn. Vertical gridlines, an x ruler and a bare
            number floating beside a dot leave that claim as something to take
            on trust instead of something to read off the picture. A real
            Cartesian frame with values on BOTH axes makes it checkable, which
            is the whole point of the slide. */}
        <Axes ox={toPixX(0)} oy={axisY} W={W} H={Y1+8}
          sx={(X1-X0)/(MX1-MX0)} sy={(Y1-Y0)/(MY0-MY1)} dark={dark} minPx={30}/>

        {/* Shaded area between roots: the "blocked" zone */}
        {r1!==r2&&<rect x={Math.min(r1px,r2px)} y={Y0} width={Math.abs(r2px-r1px)} height={Y1-Y0}
          fill={pal.warm} opacity={0.06} rx={2}/>}

        <polyline points={curvePts()} fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round" opacity={0.9}/>
        <line x1={r1px} y1={axisY} x2={r1px} y2={Y0+10} stroke={pal.warm} strokeWidth={1} strokeDasharray="4,3" opacity={0.3}/>
        <line x1={r2px} y1={axisY} x2={r2px} y2={Y0+10} stroke={pal.sage} strokeWidth={1} strokeDasharray="4,3" opacity={0.3}/>

        {/* Vieta's two quantities are each a visible feature of this very
            picture, so they are drawn rather than asserted:
              sum     → the axis of symmetry always sits at the midpoint of
                        the two roots, so it tracks (x₁+x₂)/2 live;
              product → the curve always cuts the y-axis at exactly x₁·x₂.
            Dragging then moves two things the reader can point at, and the
            formulas below are just their names. A slide that promises
            something refuses to change while both numbers on screen change
            has nothing to show, and the promise reads as a riddle. */}
        <line x1={midPx} y1={Y0} x2={midPx} y2={Y1} stroke={pal.sand}
          strokeWidth={2} strokeDasharray="6,4" opacity={0.85}/>
        <circle cx={midPx} cy={axisY} r={5} fill={pal.sand} stroke={dark?"#0e0c08":"#faf7f2"} strokeWidth={2}/>

        <circle cx={toPixX(0)} cy={yIntPy} r={yIntClamped?6:9}
          fill={yIntClamped?"none":pal.ink} stroke={pal.ink} strokeWidth={2.5}/>
        <text x={toPixX(0)+14} y={yIntPy+5} fontSize={13} fontFamily="'DM Mono',monospace"
          fill={pal.ink} fontWeight="bold">{yIntClamped?`↕ ${fmt(prod)}`:fmt(prod)}</text>

        {/* Breathing "grab me" halos: a game-style affordance instead of
            just static dots, gone the moment either one is first touched. */}
        {moved.size===0&&<>
          <motion.circle cx={r1px} cy={axisY} r={13} fill="none" stroke={pal.warm} strokeWidth={2}
            initial={{r:13,opacity:0.6}}
            animate={{r:[13,20,13],opacity:[0.6,0,0.6]}} transition={{duration:1.6,repeat:Infinity,ease:"easeOut"}}/>
          <motion.circle cx={r2px} cy={axisY} r={13} fill="none" stroke={pal.sage} strokeWidth={2}
            initial={{r:13,opacity:0.6}}
            animate={{r:[13,20,13],opacity:[0.6,0,0.6]}} transition={{duration:1.6,repeat:Infinity,ease:"easeOut",delay:0.3}}/>
        </>}

        <motion.circle cx={r1px} cy={axisY} r={15} fill={pal.warm}
          stroke={dark?"#0e0c08":"#faf7f2"} strokeWidth={2.5}
          whileHover={{scale:1.15}} whileTap={{scale:0.92}}
          style={{cursor:"grab",filter:"drop-shadow(0 2px 4px rgba(200,96,42,0.4))",transformOrigin:`${r1px}px ${axisY}px`}}
          onPointerDown={e=>{e.preventDefault();setDragging("r1")}}/>
        <text x={r1px} y={axisY+5} fontSize={13} textAnchor="middle" fontFamily="DM Mono" fill="#fff" fontWeight="bold">x₁</text>
        <text x={r1px} y={axisY-24} fontSize={19} textAnchor="middle" fontFamily="DM Mono" fill={pal.warm} fontWeight="bold">{fmt(r1)}</text>

        <motion.circle cx={r2px} cy={axisY} r={15} fill={pal.sage}
          stroke={dark?"#0e0c08":"#faf7f2"} strokeWidth={2.5}
          whileHover={{scale:1.15}} whileTap={{scale:0.92}}
          style={{cursor:"grab",filter:"drop-shadow(0 2px 4px rgba(45,90,78,0.4))",transformOrigin:`${r2px}px ${axisY}px`}}
          onPointerDown={e=>{e.preventDefault();setDragging("r2")}}/>
        <text x={r2px} y={axisY+5} fontSize={13} textAnchor="middle" fontFamily="DM Mono" fill="#fff" fontWeight="bold">x₂</text>
        <text x={r2px} y={axisY-24} fontSize={19} textAnchor="middle" fontFamily="DM Mono" fill={pal.sage} fontWeight="bold">{fmt(r2)}</text>

        {moved.size===0&&<>
          <text x={r1px-20} y={axisY+32} fontSize={20} fill={pal.warm} opacity={0.7}>←</text>
          <text x={r2px+6}  y={axisY+32} fontSize={20} fill={pal.sage}  opacity={0.7}>→</text>
          <text x={W/2} y={Y1+6} fontSize={14} textAnchor="middle" fontFamily="DM Mono" fontWeight="bold" fill={dark?"#8a7f70":"#5a5245"}>drag either root</text>
        </>}
      </svg>

      <div style={{padding:"0.7rem 1rem 0.7rem",borderTop:`1px solid ${pal.bdr}`}}>

        {/* Each card does one job: it NAMES the marker it belongs to in the
            picture above (same colour swatch), shows what is measured there,
            and only then hands over the coefficient, with the sign rule
            spelled out. The equation lands underneath as the consequence.
            Order and naming are what make this readable:
              1. the equation first would put the coefficients before the two
                 measurements that decide them, backwards from the causal
                 story the slide is telling;
              2. a card carrying two unrelated claims at once ("= −b" AND
                 "twice the midpoint") says nothing about how they relate;
              3. the one genuinely puzzling asymmetry, why the sum flips sign
                 on its way to b while the product walks straight into c
                 unchanged, has to be spelled out somewhere. */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.6rem",marginBottom:"0.6rem"}}>
          {[
            { key:"sum", col:pal.sand, colT:pal.sandT, where:"the dashed line",
              lhs:<><span style={{color:pal.warmT}}>x₁</span> + <span style={{color:pal.sageT}}>x₂</span></>,
              val:sum,
              read:<>it sits exactly halfway between the roots, at <b style={{color:pal.sandT}}>{fmt(sum/2)}</b>, and the sum is double that</>,
              gives:<>b = {fmt(bCoef)}</>, rule:"the sum, sign flipped" },
            { key:"prod", col:pal.ink, colT:pal.ink, where:"the dot on the y-axis",
              lhs:<><span style={{color:pal.warmT}}>x₁</span> · <span style={{color:pal.sageT}}>x₂</span></>,
              val:prod,
              read:<>it is the height of the curve at <b>x = 0</b>, so you read it straight off the y-axis</>,
              gives:<>c = {fmt(prod)}</>, rule:"the product, untouched" },
          ].map(({key,col,colT,where,lhs,val,read,gives,rule})=>(
            <div key={key} style={{borderRadius:12,padding:"0.6rem 0.7rem 0.55rem",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`,
              display:"flex",flexDirection:"column",gap:"0.3rem"}}>
              <div style={{display:"flex",alignItems:"center",gap:"0.38rem"}}>
                <span style={{width:11,height:11,borderRadius:3,background:col,flexShrink:0}}/>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
                  letterSpacing:"0.07em",textTransform:"uppercase",color:colT,lineHeight:1.25}}>
                  {where}
                </span>
              </div>
              <div style={{textAlign:"center"}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.ink2}}>{lhs}</div>
                <motion.div key={val} initial={{scale:1.35}} animate={{scale:1}}
                  transition={{type:"spring",stiffness:420,damping:17}}
                  style={{fontFamily:"'DM Mono',monospace",fontSize:"2rem",fontWeight:800,
                    color:col,lineHeight:1.15}}>
                  {fmt(val)}
                </motion.div>
              </div>
              <div style={{fontSize:"1.02rem",color:pal.ink2,lineHeight:1.5}}>{read}</div>
              <div style={{marginTop:"auto",paddingTop:"0.4rem",borderTop:`1px dashed ${col}55`,
                fontSize:"1.02rem",color:pal.ink2,lineHeight:1.45}}>
                <b style={{color:colT,fontFamily:"'DM Mono',monospace"}}>↳ {gives}</b>{" "}· {rule}
              </div>
            </div>
          ))}
        </div>

        <div style={{borderRadius:12,padding:"0.55rem 0.8rem 0.6rem",textAlign:"center",
          border:`1px solid ${pal.bdr}`,background:dark?"rgba(255,255,255,0.025)":"rgba(0,0,0,0.02)",
          marginBottom:"0.55rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.8rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:pal.ink2,marginBottom:"0.3rem"}}>
            and so the equation reads
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
            color:pal.ink,fontWeight:400,lineHeight:1.35}}>
            {"x² "}
            <span style={{color:pal.sandT,fontWeight:700}}>
              {bCoef===0?"":`${bCoef>0?"+ ":"− "}${Math.abs(bCoef)===1?"":fmt(Math.abs(bCoef))}x`}
            </span>
            {" "}
            <span style={{fontWeight:700,padding:"0 0.3rem",borderRadius:6,
              border:`1.5px solid ${pal.ink}44`}}>
              {prod===0?"+ 0":`${prod>0?"+ ":"− "}${fmt(Math.abs(prod))}`}
            </span>
            {" = 0"}
          </div>
        </div>

        {/* Teaching standard rule 4: a playground has to state what it
            PROVES, not just what happened. The claim is labelled as the
            result, with the load-bearing clause carrying the weight and the
            real-world use kept as the "so what" underneath it. Unlabelled, it
            reads as a caption. */}
        {bothMoved&&<motion.div initial={{opacity:0,y:4}} animate={{opacity:1,y:0}}
          transition={{delay:0.3}}
          style={{borderRadius:12,padding:"0.8rem 1rem",marginBottom:"0.7rem",
            borderLeft:`5px solid ${pal.warm}`,background:dark?`${pal.warm}16`:`${pal.warm}0b`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.3rem"}}>
            What you just proved
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
            color:pal.ink,lineHeight:1.35,marginBottom:"0.3rem"}}>
            The roots are the equation.
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.7}}>
            You never touched a coefficient. Both of them moved anyway. Put the two roots down and{" "}
            <b style={{color:pal.warmT}}>b and c are already decided</b>, with no say left in the
            matter.
          </div>
          <div style={{fontSize:"1.08rem",color:pal.ink2,lineHeight:1.65,marginTop:"0.35rem"}}>
            Which is why engineers design filters by placing roots instead of writing polynomials.
          </div>
        </motion.div>}

        {/* ── The mini-game: two concrete targets, cleared one at a time,
            each with its own small payoff, turning free dragging into
            something with an actual win condition. ── */}
        {bothMoved && goalRound<2 && (
          <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            style={{borderRadius:12,padding:"0.7rem 0.9rem",
              border:`1.5px solid ${(goalRound===0?sumGoalHit:prodGoalHit)?pal.sage:pal.sand}`,
              background:(goalRound===0?sumGoalHit:prodGoalHit)
                ?(dark?"rgba(45,90,78,0.16)":"rgba(45,90,78,0.09)")
                :(dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.06)")}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:"0.4rem",marginBottom:"0.35rem"}}>
              {[0,1].map(i=>(
                <div key={i} style={{width:i===goalRound?18:7,height:7,borderRadius:4,
                  background:i<goalRound?pal.sage:i===goalRound?pal.sand:pal.bdr,transition:"all 0.25s"}}/>
              ))}
            </div>
            <div style={{textAlign:"center",fontSize:"1.18rem",color:pal.ink,fontWeight:700}}>
              🎯 {goalRound===0
                ? "Park the roots so x₁+x₂ = 0: mirror them around the axis"
                : "Now land either root exactly on 0"}
            </div>
            <motion.div key={`${goalRound}-${sumGoalHit}-${prodGoalHit}`}
              initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
              style={{textAlign:"center",fontSize:"1.08rem",marginTop:"0.3rem",
                color:(goalRound===0?sumGoalHit:prodGoalHit)?pal.sageT:pal.ink2,fontWeight:700}}>
              {(goalRound===0?sumGoalHit:prodGoalHit) ? "✓ Cleared!" : `currently: ${goalRound===0?`x₁+x₂ = ${fmt(sum)}`:`x₁·x₂ = ${fmt(prod)}`}`}
            </motion.div>
          </motion.div>
        )}

        {goalRound===2 && (
          <motion.div initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
            transition={{type:"spring",stiffness:340,damping:18}}
            style={{textAlign:"center",borderRadius:12,padding:"0.6rem 0.9rem",
              border:`1.5px solid ${pal.sage}`,background:dark?"rgba(45,90,78,0.16)":"rgba(45,90,78,0.09)",
              fontSize:"1.18rem",color:pal.sageT,fontWeight:700}}>
            🏅 Both patterns found: sum and product, on command.
          </motion.div>
        )}
      </div>
    </div>
  )
}





// ── Shared helpers for slide components ──────────────────────────────────────

// The eyebrow+heading pattern sits at the top of every slide in every module,
// not just intro slides, so it lives in one shared component and the whole
// module's titles pick up any change to it. Three moderate moves give it the
// weight it needs without overdoing it: (1) a short colored tick before the
// eyebrow, a small graphic anchor that says "new section" before the word has
// even been read, (2) an eyebrow a touch bigger and more widely tracked, (3)
// a heading about 17% larger and a notch heavier, with tighter letter-spacing
// so the extra size reads as considered rather than just a bigger font.
// ── Axes ─────────────────────────────────────────────────────────────────────
// A plot drawn as two bare hairlines through the origin, with no ticks, no
// numbers and no letters, is a picture of a parabola. The same curve on a
// numbered frame is a parabola you can READ: where it cuts, how deep the
// vertex sits, what "c lifts it by 3" actually means in units. That is what
// this component draws.
//
// The harder half is that the frame must not compete with the curve. So,
// deliberately:
//   - the axis lines are recessive ink, never an accent colour
//   - the numbers wear a text token, not the curve's colour, so the eye still
//     reads the coloured thing as the subject
//   - the tick step is CHOSEN, not fixed: a step is picked so ticks land no
//     closer than ~26px apart, which is why the y axis here labels 5, 10
//     while the x axis labels every 2. A plot that labels every unit is a
//     ruler, not a graph.
//   - nothing is drawn outside the box, and the origin gets a single 0
//
// `sx` and `sy` are pixels per unit and are deliberately separate: most of
// these plots squash y (here y is drawn at 0.38 of the x scale) so a tall
// parabola still fits, and ticks that ignored that would be lies.
function niceStep(pxPerUnit, minPx = 26) {
  const raw = minPx / Math.max(pxPerUnit, 0.0001)
  const pow = Math.pow(10, Math.floor(Math.log10(raw)))
  for (const m of [1, 2, 2.5, 5, 10]) if (pow * m >= raw) return pow * m
  return pow * 10
}
function Axes({ ox, oy, W, H, sx, sy, dark, xLabel = "x", yLabel = "y", minPx = 26, fontSize = 11.5 }) {
  const line = dark ? "#5f574c" : "#b5aca1"
  const lab  = dark ? "#9e9080" : "#6b6258"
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
  // its labels out of the viewBox. Rather than dropping the numbers, which
  // are the whole point of the frame, or faking the origin, which would print
  // lies, they simply move to the roomy side of the axis.
  const leftOk  = ox > 24
  const belowOk = oy < H - (fontSize + 8)
  return (
    <g aria-hidden="true" fontFamily="'DM Mono',monospace" fontSize={fontSize}>
      {showX && <line x1={0} y1={oy} x2={W} y2={oy} stroke={line} strokeWidth={1.1} opacity={0.75}/>}
      {showY && <line x1={ox} y1={0} x2={ox} y2={H} stroke={line} strokeWidth={1.1} opacity={0.75}/>}
      {showX && xs.map(v => (
        <g key={`x${v}`}>
          <line x1={ox + v * sx} y1={oy - 3.5} x2={ox + v * sx} y2={oy + 3.5} stroke={line} strokeWidth={1.1}/>
          <text x={ox + v * sx} y={belowOk ? oy + fontSize + 4 : oy - 6} textAnchor="middle" fill={lab} opacity={0.9}>{fmt(v)}</text>
        </g>
      ))}
      {showY && ys.map(v => (
        <g key={`y${v}`}>
          <line x1={ox - 3.5} y1={oy - v * sy} x2={ox + 3.5} y2={oy - v * sy} stroke={line} strokeWidth={1.1}/>
          <text x={leftOk ? ox - 6 : ox + 6} y={oy - v * sy + fontSize * 0.36}
            textAnchor={leftOk ? "end" : "start"} fill={lab} opacity={0.9}>{fmt(v)}</text>
        </g>
      ))}
      {showX && showY && leftOk && belowOk && (
        <text x={ox - 6} y={oy + fontSize + 4} textAnchor="end" fill={lab} opacity={0.75}>0</text>
      )}
      {showX && <text x={W - 3} y={oy - 6} textAnchor="end" fill={lab} opacity={0.75} fontStyle="italic">{xLabel}</text>}
      {showY && <text x={ox + 6} y={fontSize + 1} textAnchor="start" fill={lab} opacity={0.75} fontStyle="italic">{yLabel}</text>}
    </g>
  )
}

function SectionTitle({ children, dark, eyebrow, eyebrowColor }) {
  const pal = P(dark)
  const col = eyebrowColor || pal.warm
  return (
    <>
      {eyebrow && (
        <div style={{ display:"flex", alignItems:"center", gap:"0.55rem", marginBottom:"0.6rem" }}>
          <div style={{ width:"20px", height:"3px", borderRadius:"2px", background:col, flexShrink:0 }}/>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.88rem",
            fontWeight:700, letterSpacing:"0.14em", textTransform:"uppercase",
            color: col }}>
            {eyebrow}
          </div>
        </div>
      )}
      <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.76rem",
        fontWeight:800, marginBottom:"0.9rem", lineHeight:1.25,
        letterSpacing:"-0.015em", color:pal.ink }}>
        {children}
      </div>
    </>
  )
}

// One AudioContext, made on first use and reused. Browsers cap the live
// contexts a document may hold (WebKit at four to six) and a single Learn
// pass asks for a sound dozens of times, so building a new context per call
// walks past the cap: the constructor throws, the bare catch below swallows
// it, and every sound in the module goes silent for the rest of the session
// with nothing in the console.
let _audioCtx = null
function audioCtx() {
  if (!_audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    _audioCtx = new AC()
  }
  if (_audioCtx.state === "suspended") { try { _audioCtx.resume() } catch {} }
  return _audioCtx
}
function playSound(type) {
  try {
    const ctx = audioCtx()
    if (!ctx) return
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.connect(g); g.connect(ctx.destination)
    const sounds = {
      tick:    { freq:440, dur:0.06, vol:0.08 },
      correct: { freq:523, dur:0.15, vol:0.12 },
      wrong:   { freq:220, dur:0.18, vol:0.10 },
      discover:{ freq:659, dur:0.28, vol:0.13 },
    }
    const s = sounds[type] || sounds.tick
    o.frequency.value = s.freq
    g.gain.setValueAtTime(s.vol, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + s.dur)
    o.start(ctx.currentTime)
    o.stop(ctx.currentTime + s.dur)
    o.onended = () => { try { o.disconnect(); g.disconnect() } catch {} }
  } catch(e) {}
}

// ── Anti-repeat picker for coach lines that fire from repeatable
//    (per-round / per-param / per-equation) interactions. Pass a ref
//    (useRef(-1)) that's local to the one call-site: it remembers the
//    last variant shown there so the exact same sentence never lands
//    twice in a row for that spot. ─────────────────────────────────
function randomVariant(arr, ref) {
  if (!arr || arr.length === 0) return ""
  if (arr.length === 1) return arr[0]
  let idx = Math.floor(Math.random() * arr.length)
  if (idx === ref.current) idx = (idx + 1) % arr.length
  ref.current = idx
  return arr[idx]
}

// Shared pool for every correct-answer moment in this module, so no call site
// has to invent its own thin set. A coach's praise names WHAT went right and
// connects it to progress rather than acknowledging in one word, and each
// line is a single clean sentence: saying the right thing and then stopping
// is part of the job.
const CORRECT_LINES = [
  "Yes. That is the whole idea, right there.",
  "Got it in one. That instinct was worth trusting.",
  "Correct, and you did not need me for it.",
  "That's it. This one is starting to stick.",
  "Right, and not by luck. You reasoned it out.",
  "Yes. You are getting quicker at these.",
]

// Companion pool for `MCQ`'s own inline feedback (see MCQ below). A single
// static wrong-answer line lands identically on every wrong pick in every
// question in the module, which is the repeated-identical-line anti-pattern
// CORRECT_LINES exists to avoid. Deliberately encouraging, never a scold: a
// wrong answer is a normal step.
const MCQ_WRONG_LINES = [
  "Not that one. Have another look.",
  "Nope. Reasonable place to guess from, though.",
  "No, and nothing is lost. Go again.",
  "Not it. The right one is still sitting there.",
  "Wrong, and it costs you nothing. Pick again.",
]

// There is deliberately no pool of generic question-opening lines here. Every
// question carries a bridge written for it, tying that question to the lesson
// it comes out of, so a shared pool of teases that say nothing in particular
// has no reader.

function ScrollToQ({deps=[]}) {
  const ref = useRef(null)
  useEffect(()=>{
    if(ref.current) setTimeout(()=>ref.current?.scrollIntoView({behavior:"smooth",block:"nearest"}),80)
  }, deps)
  return <div ref={ref}/>
}

// ── HintButton + MCQ ────────────────────────────────────────────────────────
// The question pattern every Learn slide in this module uses. It matches the
// inline `MCQ`/`HintButton` pair in CombinatoricsModule.jsx, which is the
// reachable reference: Module.jsx always routes real Practice through the
// shared PracticeSession.jsx, so a Q&A structure copied from a module's own
// practice code would be a copy of something nobody ever sees.
//   - a "💡 Show hint" button that toggles a hint open. The hint is
//     request-only, never on screen until it is asked for: a hint that is
//     always visible is free, and a free hint is not a hint.
//   - feedback appears INLINE, directly under the options, growing the same
//     card, never a fixed bottom sheet.
//   - wrong picks don't lock the question (`if(ok) return`): the reader can
//     click again until they land on the right one, and nothing forces them
//     through a question before they are done with it.
// The closed button carries a slow looping pulse-ring and a small periodic
// wiggle on the bulb, so it reads as "there is something here" instead of
// sitting inert until clicked, and the reveal card gets a gradient header, a
// spring-in bulb pop and a soft shadow that lifts it off the page: asking for
// the hint should land as a small reward, not as a plain expand/collapse.
//
// Four hues identify the four option slots in a challenge, so A, B, C and D
// are told apart by colour and not only by a letter. They are deliberately
// NOT the palette's sage or the wrong-answer red: those two mean "correct"
// and "incorrect" everywhere in this app, and an option must not look like it
// is already telling you the answer before you have picked it.
const OPT_HUES = (dark) => dark
  ? ["#d4703a", "#5b8fb9", "#b89848", "#8f6bb0"]
  : ["#c8602a", "#3f7296", "#a8893e", "#75579b"]

// ── EXPLANATION KIT ───────────────────────────────────────────────────
// An `explanation` written as one paragraph gives every explanation in the
// project the same shape however different its content, and ten lines of
// prose in front of a reader get skipped rather than read. The problem is the
// shape, not the words. These four pieces are the vocabulary an explanation
// is built from instead. They are deliberately small and composable: a call
// site picks the one or two that fit ITS idea, which is what keeps every
// explanation looking like itself rather than like a template. See
// _EXPLANATION_STANDARD.md.
//
//   ExFacts    a row of 2-4 parallel things being contrasted (a vs b vs c)
//   ExSteps    an argument that has to be walked in order
//   ExFormula  the one expression the whole thing reduces to
//   ExNote     the aside, the trap, the "watch out"
export function ExFacts({ dark, items = [], accent }) {
  const pal = P(dark)
  const col = accent || pal.sand
  return (
    <div style={{ display:"grid", gap:"0.6rem", marginTop:"0.2rem",
      gridTemplateColumns:`repeat(auto-fit,minmax(${items.length > 2 ? 150 : 200}px,1fr))` }}>
      {items.map((it,i)=>{
        const c = it.color || col
        return (
          <motion.div key={i} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
            transition={{delay:0.1+i*0.11,type:"spring",stiffness:300,damping:24}}
            style={{ borderRadius:14, padding:"0.75rem 0.85rem 0.85rem",
              border:`1.5px solid ${c}4d`, background:dark?`${c}14`:`${c}0d` }}>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.45rem", fontWeight:800,
              color:c, lineHeight:1.1, marginBottom:"0.3rem" }}>
              {it.term}
            </div>
            <div style={{ fontSize:"1.22rem", color:pal.ink, fontWeight:700, lineHeight:1.35 }}>
              {it.does}
            </div>
            {it.note && (
              <div style={{ fontSize:"1.1rem", color:pal.ink2, lineHeight:1.5, marginTop:"0.25rem" }}>
                {it.note}
              </div>
            )}
          </motion.div>
        )
      })}
    </div>
  )
}

export function ExSteps({ dark, steps = [], accent }) {
  const pal = P(dark)
  const col = accent || pal.sand
  return (
    // No numbered boxes: a number tells the reader nothing the order of the
    // lines is not already telling them, and boxes make every argument look
    // like an assembly manual. The steps hang off one accent rail, each
    // arriving under the one before it, and the final line, where the answer
    // actually lands, carries the weight.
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

export function ExFormula({ dark, formula, caption, accent }) {
  const pal = P(dark)
  const col = accent || pal.sand
  return (
    <motion.div initial={{opacity:0,scale:0.96}} animate={{opacity:1,scale:1}}
      transition={{delay:0.18,type:"spring",stiffness:280,damping:22}}
      style={{ marginTop:"0.75rem", borderRadius:14, overflow:"hidden",
        border:`1.5px solid ${col}59` }}>
      <div style={{ background:dark?`${col}20`:`${col}12`, padding:"0.85rem 1rem",
        textAlign:"center" }}>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.8rem", fontWeight:800,
          color:col, lineHeight:1.2, letterSpacing:"0.01em" }}>
          {formula}
        </div>
      </div>
      {caption && (
        <div style={{ padding:"0.7rem 1rem", fontSize:"1.18rem", color:pal.ink2, lineHeight:1.6,
          background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.55)" }}>
          {caption}
        </div>
      )}
    </motion.div>
  )
}

export function ExNote({ dark, children, accent, label="Watch out" }) {
  const pal = P(dark)
  const col = accent || pal.warm
  return (
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.22}}
      style={{ marginTop:"0.85rem", display:"flex", gap:"0.7rem", alignItems:"flex-start",
        borderRadius:12, padding:"0.8rem 1rem", borderLeft:`5px solid ${col}`,
        background:dark?`${col}16`:`${col}0c` }}>
      <span style={{ fontSize:"1.2rem", lineHeight:1.4, flexShrink:0 }}>⚠️</span>
      <div style={{ minWidth:0 }}>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.84rem", fontWeight:800,
          letterSpacing:"0.1em", textTransform:"uppercase", color:col, marginBottom:"0.2rem" }}>
          {label}
        </div>
        <div style={{ fontSize:"1.22rem", color:pal.ink, lineHeight:1.62 }}>{children}</div>
      </div>
    </motion.div>
  )
}

function HintButton({dark, hint, accent, onOpen}) {
  const pal = P(dark)
  const [shown, setShown] = useState(false)
  if (!hint) return null
  const col = accent || pal.sand
  return (
    <div style={{ marginBottom:"1rem" }}>
      {!shown ? (
        <motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}}
          animate={{ boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`] }}
          transition={{ boxShadow:{ duration:2.4, repeat:Infinity, ease:"easeInOut" } }}
          onClick={()=>{ setShown(true); onOpen&&onOpen(); playSound("tick") }}
          style={{ display:"flex", alignItems:"center", gap:"0.55rem", background:dark?`${col}14`:`${col}0a`, cursor:"pointer",
            border:`1.5px solid ${col}`, borderRadius:12, padding:"0.65rem 1.25rem",
            fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", color:col, fontWeight:700, letterSpacing:"0.04em" }}>
          <motion.span animate={{ rotate:[0,-14,12,-8,0] }} transition={{ duration:1.6, repeat:Infinity, repeatDelay:1.6 }}
            style={{ fontSize:"1.2rem", display:"inline-block" }}>💡</motion.span>
          <span>Need a hint?</span>
        </motion.button>
      ) : (
        <motion.div initial={{opacity:0,y:-8,scale:0.94}} animate={{opacity:1,y:0,scale:1}}
          transition={{type:"spring",stiffness:300,damping:20}}>
          <div style={{ borderRadius:14, overflow:"hidden", boxShadow:dark?`0 8px 24px ${col}30`:`0 8px 20px ${col}25` }}>
            <div style={{ background:`linear-gradient(120deg, ${col}, ${col}bb)`, padding:"0.7rem 1.2rem", display:"flex", alignItems:"center", gap:"0.6rem" }}>
              <motion.span initial={{scale:0,rotate:-30}} animate={{scale:1,rotate:0}}
                transition={{type:"spring",stiffness:420,damping:14,delay:0.08}}
                style={{fontSize:"1.15rem",display:"inline-block"}}>💡</motion.span>
              <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.86rem", color:"#fff", fontWeight:800,
                textTransform:"uppercase", letterSpacing:"0.11em" }}>Hint</span>
            </div>
            {/* The hint payload gets as much attention as the button that
                opens it. All three treatments work on hints that are plain
                strings, so no call site has to change: the text is 1.25rem,
                it arrives one sentence at a time instead of as a block, and
                anything an author marked with strong gets the tinted
                monospace pill the explanation panel already uses, so a
                formula inside a hint reads as a formula. */}
            {/* Pi hands the hint over directly, and each sentence is its own
                beat, which turns a two-sentence hint into two visible moves
                instead of one grey lump. Pi stays silent here on purpose: the
                text beside the avatar IS the delivery, and a second voice
                reading it over the challenge coach would be two Pis at once.
                */}
            <div className="hint-body" style={{ background:dark?`${col}1c`:`${col}0d`, padding:"1.1rem 1.25rem",
              border:`1.5px solid ${col}`, borderTop:"none" }}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
              {/* The beats are marked with dots, not numbers, and the reason
                  is worth writing down. A 0.72rem digit inside a 22px filled
                  disc is too small to read comfortably and too heavy to
                  ignore, so it does the worst of both: it takes the eye off
                  the sentence without being legible itself. It also carries
                  no information. Two or three sentences read top to bottom
                  already ARE in order, so a digit only labels what the layout
                  has already said.

                  A hairline rail with a dot on each beat is the same sequence
                  expressed by position instead of by notation. The last dot
                  wears a soft ring, so the payoff line is marked as the
                  landing point without a word.

                  The dots align themselves. A badge nudged onto the first
                  line with a hand-tuned `marginTop` drifts the moment the
                  type size changes, so each marker sits in a cell exactly one
                  line-height tall and centres inside it, which puts it on the
                  first line at any size, and the rail runs from the first
                  dot's centre to the last one's by construction. */}
              {(() => {
                const parts = (typeof hint === "string"
                  ? hint.split(/(?<=[.!?])\s+/).filter(Boolean)
                  : [hint])
                const many = parts.length > 1
                const LINE = "2.07rem"   // 1.23rem type at 1.68 line-height
                return (
                  <div style={{ display:"flex", gap:"0.95rem", alignItems:"flex-start" }}>
                    <motion.div initial={{opacity:0,scale:0.8,x:-8}} animate={{opacity:1,scale:1,x:0}}
                      transition={{type:"spring",stiffness:320,damping:20,delay:0.1}}
                      style={{ flexShrink:0, marginTop:"-0.3rem" }}>
                      <Coach mood="thinking" size={58} showBubble={false} autoSpeak={false} dark={dark}/>
                    </motion.div>
                    <div style={{ flex:1, minWidth:0, position:"relative" }}>
                      {many && (
                        <motion.span aria-hidden="true"
                          initial={{scaleY:0}} animate={{scaleY:1}}
                          transition={{duration:0.5,delay:0.22,ease:"easeOut"}}
                          style={{ position:"absolute", left:5, width:2, borderRadius:2,
                            top:`calc(${LINE} / 2)`, bottom:`calc(${LINE} / 2)`,
                            background:col, opacity:0.3, transformOrigin:"top" }}/>
                      )}
                      {parts.map((part,i)=>{
                        const lastOne = i === parts.length - 1
                        return (
                          <motion.div key={i}
                            initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
                            transition={{delay:0.24+i*0.24,type:"spring",stiffness:300,damping:24}}
                            style={{ display:"flex", gap:"0.8rem", alignItems:"flex-start",
                              marginTop:i?"0.9rem":0 }}>
                            {many && (
                              <span aria-hidden="true" style={{ flexShrink:0, width:12, height:LINE,
                                display:"flex", alignItems:"center", justifyContent:"center" }}>
                                <span style={{ width:lastOne?11:9, height:lastOne?11:9, borderRadius:"50%",
                                  background:col, display:"block",
                                  boxShadow:lastOne?`0 0 0 3.5px ${col}2e`:"none" }}/>
                              </span>
                            )}
                            <span style={{ fontFamily:"'Fraunces',serif", fontSize:"1.23rem", color:pal.ink,
                              lineHeight:1.68, display:"block", flex:1, minWidth:0 }}>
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

// Challenges that all announce themselves the same way, with one icon, one
// word and one panel, stop carrying information by the third in a row and
// read as furniture. A challenge declares WHAT KIND of moment it is and looks
// like it: a first go at a rule just explained is not the same event as a
// trap, or a prediction made before the reveal, or a check on whether you
// were actually listening. Different icon, different word, different border,
// different weight of panel.
//
// `bridge` is the other half of it: Pi's line BEFORE the banner, written per
// question, tying this challenge to the thing the slide just taught, in place
// of a pool of generic teases that say nothing and wear out fast.
const CHALLENGE_FLAVOURS = {
  work:    { icon:"🛠",  label:"Put it to work",          border:"solid",  glow:true,  tint:0.10 },
  quick:   { icon:"⚡",  label:"Quick one",               border:"solid",  glow:false, tint:0.04 },
  trap:    { icon:"🪤",  label:"Mind the trap",           border:"dashed", glow:false, tint:0.07 },
  predict: { icon:"🔮",  label:"Call it before you look", border:"solid",  glow:true,  tint:0.10 },
  listen:  { icon:"👂",  label:"Were you listening?",     border:"dotted", glow:false, tint:0.05 },
  prove:   { icon:"🧾",  label:"Prove it",                border:"double", glow:false, tint:0.08 },
  last:    { icon:"🏁",  label:"Last one on this",        border:"solid",  glow:true,  tint:0.12 },
}

// No spoken read of the question sits above the options, here or in any other
// module. How such a line LOOKS is the wrong question: one whose content is
// that the options are options earns none of the reader's attention however
// well it is drawn, and a slide is judged by what it makes the reader read.
// What survives is what pays for itself: the hand-over above the arena,
// because it is about the lesson just left, and the hint, because the reader
// asks for it. `coachTip` is still accepted by these components and still
// sits in the banks, unused, so nothing downstream needs rewriting and the
// text is there if a slide ever has something worth saying at that moment.

// ── The slide verdict ────────────────────────────────────────────────────────
// A slide that ends exactly the same way whether the reader walked straight
// through it or fought it for twenty minutes is dead furniture. Every
// question on a slide reports how it went, first try or not, hint opened or
// not, and Pi reads that back at the foot of the slide.
//
// It is deliberately NOT a score. The slide you had to return to gets the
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
  // A stable pick, not a random one: the same slide always says the same
  // thing, but two slides in a row never say it the same way.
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
      <>Straight through. Worth clocking which slides cost you nothing: those are the ones to move
        faster through next time.</>,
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


// Some slides ask their questions inline rather than through a question card:
// a list of options with their own click handler. Those call this instead,
// with a key of their own choosing, so several questions on one slide stay
// apart.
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
// went. The card itself is untouched: this only watches.
function MCQ(props){
  const tally = useSlideTally(props.slide)
  const outer = props.onAnswer
  return <MCQInner {...props} onHintOpen={tally.onHint}
    onAnswer={(ok)=>{ tally.mark(ok); outer && outer(ok) }}/>
}
function MCQInner({onHintOpen,  dark, topic="Check the idea", prompt, options, correct, explanation, takeaway, hint, onAnswer, onDone, accent, coachTip, bridge, flavour="work", correctMsgRef: sharedCorrectRef, wrongMsgRef: sharedWrongRef }) {
  const pal = P(dark)
  const [picked, setPicked] = useState(null)
  const solved = picked === correct
  const col = accent || pal.sand
  // Pi's reaction line, computed once per pick rather than re-rolled every
  // render, and reused as BOTH the visible header text and the exact string
  // handed to the embedded Coach's `message` prop below, so whatever it says
  // out loud (if speech succeeds) always matches what's already on screen
  // (which never depends on speech succeeding).
  const [reaction, setReaction] = useState("")
  // An anti-repeat ref created fresh inside each <MCQ/> instance only ever
  // stops ONE question from repeating itself. It cannot stop two sibling
  // questions on the same slide from independently landing on the same
  // reaction line, one straight after the other. A slide that mounts several
  // MCQs at once (see QuadS1's a/b/c trio) therefore passes down ONE shared
  // ref pair, so every sibling draws from the same "don't repeat what was
  // just said" memory. A single-question slide passes neither prop and gets
  // its own private ref.
  const localCorrectRef = useRef(-1)
  const localWrongRef = useRef(-1)
  const correctMsgRef = sharedCorrectRef || localCorrectRef
  const wrongMsgRef = sharedWrongRef || localWrongRef
  // A challenge either has something worth saying about itself (`coachTip`,
  // the rule that applies, the trap, what to look at first; or `bridge`,
  // about the lesson it comes out of) or Pi keeps quiet. There is no pool of
  // generic opening teases to fall back on: filler in front of every question
  // is worse than silence.
  const FLAV = CHALLENGE_FLAVOURS[flavour] || CHALLENGE_FLAVOURS.work
  // Nothing gates the question's read on the hand-over finishing. Only one
  // line is ever spoken here, so there is no second voice to collide with,
  // and a gate would withhold the framing for as long as the hand-over takes
  // to say, up to fourteen seconds on the longest lines, exactly where the
  // reader most needs it.

  function pick(i) {
    if (solved) return // locked only once you've actually got it, wrong picks stay open to retry
    setPicked(i)
    const right = i === correct
    playSound(right ? "discover" : "wrong")
    setReaction(right ? randomVariant(CORRECT_LINES, correctMsgRef) : randomVariant(MCQ_WRONG_LINES, wrongMsgRef))
    onAnswer?.(right)
    if (right) onDone?.(true)
  }

  return (
    <div>
      {/* Pi hands over from the lesson to the test, in words written for
          THIS question. Above the banner, because it is about what the reader
          has just read, not about the question they have not reached yet. */}
      {bridge && picked === null && (
        <div style={{ display:"flex", alignItems:"center", gap:"0.5rem", marginBottom:"0.75rem" }}>
          <Coach mood="challenge" message={bridge} size={58} showBubble autoSpeak speakOnVisible
            dark={dark}/>
        </div>
      )}
      {/* A real banner sits above every single question, an icon, the
          word itself, a coloured underline, so there is zero ambiguity that
          the slide just shifted from reading to being tested. Small text with
          no heading and no mark of the shift leaves a question looking like
          more page. `topic` (the per-question label every call site already
          passes, e.g. "About b") sits as a small tag beside it instead of
          carrying the whole weight alone. */}
      {/* The challenge is a self-contained arena: its own bordered, tinted
          panel with a soft glow in the slide's colour, so the reader can SEE
          where the reading stops and the test starts without reading a word.
          A heading, a line of prose and a vertical stack of full-width
          buttons on the lesson's own background read as more page rather than
          as a moment. The question sits in its own card at 1.55rem, and the
          options are a responsive grid rather than a column, so four short
          options are two rows instead of four screens of scrolling. Each
          letter carries its own hue, and the options deal themselves in one
          at a time. */}
      <div style={{ position:"relative", overflow:"hidden", borderRadius:20,
        border:`${FLAV.border==="double"?4:2}px ${FLAV.border} ${col}${FLAV.border==="solid"?"4d":"77"}`,
        padding:"1.25rem 1.35rem 1.35rem",
        background: dark
          ? `linear-gradient(150deg, ${col}${Math.round(FLAV.tint*160).toString(16).padStart(2,"0")}, rgba(0,0,0,0.18) 62%)`
          : `linear-gradient(150deg, ${col}${Math.round(FLAV.tint*150).toString(16).padStart(2,"0")}, rgba(255,255,255,0.7) 62%)`,
        boxShadow: FLAV.glow ? (dark ? `0 10px 34px ${col}22` : `0 10px 30px ${col}1a`) : "none" }}>
        {FLAV.glow && <div aria-hidden="true" style={{ position:"absolute", top:-70, right:-60, width:200, height:200,
          borderRadius:"50%", background:col, opacity:dark?0.14:0.09, filter:"blur(60px)",
          pointerEvents:"none" }}/>}

      <div style={{ position:"relative", display:"flex", alignItems:"center", justifyContent:"space-between",
        flexWrap:"wrap", gap:"0.5rem", marginBottom:"0.7rem" }}>
        <div style={{ display:"flex", alignItems:"center", gap:"0.55rem" }}>
          <motion.span initial={{scale:0,rotate:-20}} animate={{scale:1,rotate:0}}
            transition={{type:"spring",stiffness:380,damping:16}}
            style={{fontSize:"1.35rem",display:"inline-block"}}>{FLAV.icon}</motion.span>
          <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"1rem", fontWeight:800,
            letterSpacing:"0.1em", textTransform:"uppercase", color:col }}>{FLAV.label}</span>
        </div>
        {topic && (
          <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.78rem", fontWeight:700,
            letterSpacing:"0.06em", textTransform:"uppercase", color:dark?"#0b0a08":"#fff",
            background:col, padding:"0.22rem 0.6rem", borderRadius:20 }}>{topic}</span>
        )}
      </div>
      <div style={{ position:"relative", height:3, width:"100%", borderRadius:2, marginBottom:"0.9rem",
        background:`linear-gradient(90deg, ${col}, ${col}00)` }}/>

      {/* The question, in a card of its own, so it is never mistaken for one
          more paragraph of the lesson. */}
      <div style={{ position:"relative", borderRadius:15, padding:"0.95rem 1.1rem",
        border:`1.5px solid ${col}45`, background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
        marginBottom:"1rem" }}>
        <AskBlock node={prompt} col={col} dark={dark}/>
        {/* Pi sits INSIDE this card, in a block of its own, as a line of text
            rather than a second portrait with a second voice. Placed above
            the card, Pi would be commenting on a question the reader has not
            reached yet. */}
        {/* This is where `coachTip` is rendered: Pi's read of the question,
            under the ask. Destructuring it without rendering it anywhere
            leaves every one of these reads written and never seen. */}
        <CoachRead tip={coachTip} dark={dark} col={col} id="quad-mcq"/>
      </div>

      <div style={{ position:"relative" }}>
        <HintButton dark={dark} hint={hint} accent={col} onOpen={onHintOpen}/>
      </div>

      <div style={{ position:"relative", display:"flex", alignItems:"center", gap:"0.5rem",
        marginBottom:"0.55rem" }}>
        <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.74rem", fontWeight:800,
          letterSpacing:"0.14em", textTransform:"uppercase", color:pal.ink2 }}>
          {picked === null ? `Pick one of ${options.length}` : solved ? "Solved" : "Try another"}
        </span>
        <span style={{ flex:1, height:1, background:pal.bdr }}/>
      </div>

      <div style={{ position:"relative", display:"grid", gap:"0.65rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(255px,1fr))" }}>
        {options.map((opt,i)=>{
          const hue = OPT_HUES(dark)[i % 4]
          const isPicked = i===picked
          const isCorrectPick = isPicked && solved
          const isWrongPick = isPicked && picked!==null && !solved
          const dimmed = picked !== null && !isPicked && !solved
          let bg=dark?"rgba(255,255,255,0.03)":"#fff", brd=`${hue}55`, txt=pal.ink, fw=600, sh="none"
          if (isCorrectPick) { bg = dark?"rgba(45,90,78,0.24)":"rgba(45,90,78,0.1)"; brd=pal.sage; txt=pal.sage; fw=800; sh=`0 6px 20px rgba(45,90,78,0.28)` }
          if (isWrongPick) { bg = dark?"rgba(163,45,45,0.22)":"rgba(163,45,45,0.08)"; brd="#A32D2D"; txt="#A32D2D"; sh=`0 6px 20px rgba(163,45,45,0.22)` }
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
              style={{ background:bg, border:`2px solid ${brd}`, borderRadius:15, padding:"0.95rem 1.05rem",
                textAlign:"left", color:txt, fontSize:"1.18rem", fontWeight:fw, cursor:solved?"default":"pointer",
                display:"flex", alignItems:"center", gap:"0.8rem", width:"100%", fontFamily:"inherit",
                lineHeight:1.4, boxShadow:sh }}>
              <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"1rem", width:36, height:36, flexShrink:0,
                fontWeight:800, display:"flex", alignItems:"center", justifyContent:"center", borderRadius:12,
                background: isCorrectPick ? pal.sage : isWrongPick ? "#A32D2D" : `${hue}1f`,
                border: `1.5px solid ${isCorrectPick ? pal.sage : isWrongPick ? "#A32D2D" : `${hue}80`}`,
                color: (isCorrectPick||isWrongPick) ? "#fff" : hue }}>
                {isCorrectPick ? "✓" : isWrongPick ? "✗" : String.fromCharCode(65+i)}
              </span>
              <span style={{ minWidth:0 }}>{opt}</span>
            </motion.button>
          )
        })}
      </div>
      <AnimatePresence>
        {picked !== null && (
          <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} exit={{opacity:0}}
            style={{ marginTop:"1rem", padding:"1.05rem 1.2rem", borderRadius:14,
              background: solved ? (dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.08)") : (dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.08)"),
              border:`2px solid ${solved?pal.sage:"#A32D2D"}`,
              boxShadow: solved ? `0 6px 22px rgba(45,90,78,0.18)` : `0 6px 22px rgba(163,45,45,0.15)` }}>
            {/* Pi's reaction lives directly INSIDE this feedback box, which
                is the one spot on the whole screen guaranteed to be visible
                the instant the reader answers, because it is the box their
                own click just opened. Routing the reaction to the corner
                CoachOverlay instead puts it at the mercy of that component's
                global bus, hide-state and corner placement, where the message
                can simply fail to be seen. A real, small, animated Coach
                instance, not a static checkmark: it reacts with its own face
                and body language every single time, and still attempts real
                speech via `autoSpeak` as a bonus. The coach's own speech
                bubble carries the reaction text directly, so no plain-text
                header above the explanation has to duplicate it. This one
                shared `MCQ` backs every discrete question in the module
                (including `TrackChallenge`, a thin wrapper around it), so a
                change here reaches all of them at once. */}
            <div style={{marginBottom:"0.7rem"}}>
              <Coach mood={solved?"correct":"wrong"} message={reaction || (solved ? "Correct!" : "Not quite")} size={50} showBubble={true} autoSpeak dark={dark}/>
            </div>
            {solved ? (
              // Where the working stops and the plain-language point begins
              // has to be visible at a glance, and the point has to arrive
              // first. So the takeaway leads, at heading size; a labelled
              // header separates the reasoning under it from the reaction
              // above it; and the `.mcq-explain` scoped rule below gives
              // every <strong> already written into these explanations (the
              // computed values and key conclusions authors were marking up
              // anyway) monospace and a rule underneath, in ITS OWN inline
              // colour, so the numbers and the punchline pop out of the prose
              // without a single explanation string being rewritten. A rule
              // and not a pill: a pill lifts the value out of the sentence
              // that gives it meaning, an underline leaves it in place.
              <div style={{ display:"flex", flexDirection:"column", gap:"0.85rem" }}>
                {takeaway && (
                  <motion.div initial={{opacity:0,y:-5}} animate={{opacity:1,y:0}}
                    style={{ padding:"0.95rem 1.15rem 1.05rem", borderRadius:14,
                      border:`2px solid ${pal.sand}`,
                      background:dark?`${pal.sand}1e`:`${pal.sand}12` }}>
                    <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.84rem", fontWeight:800,
                      letterSpacing:"0.13em", textTransform:"uppercase", color:pal.sandT, marginBottom:"0.4rem" }}>
                      The point
                    </div>
                    <div style={{ fontFamily:"'Fraunces',serif", fontSize:"clamp(1.26rem,4.6vw,1.46rem)",
                      fontWeight:700, color:pal.ink, lineHeight:1.5 }}>
                      {takeaway}
                    </div>
                  </motion.div>
                )}
                <div className="mcq-explain">
                  <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em; border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent); }`}</style>
                  <div style={{ display:"flex", alignItems:"center", gap:"0.4rem", marginBottom:"0.55rem" }}>
                    <span style={{fontSize:"1.05rem"}}>📐</span>
                    <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.86rem", fontWeight:800,
                      letterSpacing:"0.12em", textTransform:"uppercase", color:pal.sageT }}>How it follows</span>
                  </div>
                  <div style={{ fontSize:"1.3rem", color:pal.ink, lineHeight:1.75 }}>
                    {explanation}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ fontSize:"1.1rem", color:pal.ink, lineHeight:1.75 }}>
                Have another look. Nothing is locked.
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </div>
  )
}

// NOTE: there is deliberately no slider component and no fixed-column PhET
// layout in this file. Real <input type="range"> controls are banned
// app-wide, AThrottle covers the one case that needed one, and a 250px
// control column beside the plot is not the layout this module uses. A
// slider-audit grep that finds nothing here has found the right answer, not a
// gap.





// A plain tap-an-option question (`MCQ`) with a real hint, not a continuous
// drag with a live symmetry scratchpad and not a ceremony card wrapped around
// it: same mathematics, same worked explanation, one less costume. `onWrong`
// fires on every incorrect attempt, for the coach's stuck-help counter;
// `onResult` fires once, only when the question is actually solved.
//
// It synthesizes ONLY what QuadS1's own playground teaches: a's reshape (sign
// decides which way it opens) and c's vertical shift (where it crosses the
// y-axis), both of them things the reader demonstrated with their own hands
// two minutes earlier. It must not ask for the vertex's exact (x, y) pair via
// the −b/(2a)-then-substitute procedure, because QuadS1 never teaches that
// computation: the b-question only establishes, qualitatively, that the
// vertex sits at x = −b/(2a) and slides left and right, and never solves for
// a concrete x, let alone substitutes it back in for y. Nothing new is
// introduced at the finish line.
function AnatomySynthesisChallenge({dark, onResult, onWrong}) {
  const pal = P(dark)
  // y = −2x² + 3: a=−2 (negative → opens downward), c=3 (y-axis crossing) The
  // prompt names what the reader is actually handed, never a missing tool. An
  // opening like "and no graph this time" is the stage direction teaching
  // rule 10 bans: it describes the absence of a tool instead of the
  // mathematics.
  return (
    <MCQ dark={dark} topic="Reading a and c" flavour="work"
      bridge="You bent it, slid it and lifted it with your own hands. Now I take the graph away and you tell me what the numbers do."
      coachTip="Set x = 0 and one number vanishes, leaving the other standing on the y-axis. The vanished one is bolted to x², where its sign works on the arms instead."
      prompt={<>This parabola arrives as three symbols and nothing else: <strong>y = −2x² + 3</strong>. Which way does it open, and where does it cross the y-axis?</>}
      options={["Opens downward, crosses at y = 3", "Opens upward, crosses at y = −2", "Opens downward, crosses at y = −2", "Opens upward, crosses at y = 3"]}
      correct={0}
      hint="Which of the two bars were you dragging when the curve turned over, and which one were you dragging when it slid up and down? Answer that and the equation reads itself."
      takeaway={<>a's sign and c are readable straight off the equation, with no graph and no algebra.</>}
      explanation={<>
        <ExFacts dark={dark} accent={pal.sand} items={[
          { term:"a = −2", does:"Opens downward", note:"negative a, the flip you dragged" },
          { term:"c = 3", does:"Crosses at y = 3", note:"the height on the y-axis" },
        ]}/>
        <ExNote dark={dark} accent={pal.sand} label="Notice what you did not do">
          You never drew anything and never solved anything. Both answers were <strong>read off the
          equation</strong>, one coefficient at a time.
        </ExNote>
      </>}
      onAnswer={(right)=>{ if(!right) onWrong?.() }}
      onDone={onResult}
    />
  )
}

// The same b²−4ac reasoning and the same numbers, asked as plain options.
function BlindDiscriminantChallenge({dark, onResult, onWrong}) {
  const pal = P(dark)
  // 3x²−2x+5=0 → Δ = (−2)²−4(3)(5) = 4−60 = −56 < 0 → no real roots
  return (
    <MCQ dark={dark} topic="Sign of the discriminant" flavour="trap"
      bridge="Until now the number of real roots was something you could see on a graph. Take the picture away and the count has to come out of a, b and c alone, which is what b²−4ac was built for."
      coachTip="Only the sign of b²−4ac is in play here, never its size, so the real question is whether b² clears 4ac. Both are small enough to weigh up in your head."
      prompt={<>Nobody is asking you to solve this one: <strong>3x² − 2x + 5 = 0</strong>. How many <span style={{fontWeight:800}}>real</span> roots does it have?</>}
      options={["No real roots", "Exactly one (tangent)", "Two real roots"]}
      correct={0}
      hint="Work out b²−4ac. Its sign alone answers the question, and you never have to solve anything."
      takeaway={<>You only ever need the SIGN of Δ, never its value, so a rough estimate of b² against 4ac is usually enough to answer.</>}
      explanation={<>
        <ExFormula dark={dark} accent={pal.sand} formula="Δ = b² − 4ac = 4 − 60 = −56"
          caption={<>(−2)² is 4, and 4·3·5 is 60. The subtraction is the whole calculation.</>}/>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>Δ came out <strong>negative</strong>, and that is the only part of it that matters here.</>,
          <>A negative Δ means the curve <strong>never reaches the axis</strong>, so there is nothing to cross and no real root exists.</>,
        ]}/>
      </>}
      onAnswer={(right)=>{ if(!right) onWrong?.() }}
      onDone={onResult}
    />
  )
}

// A thin wrapper over `MCQ` that keeps its own call-site vocabulary, so the
// two callers (QuadS4's sum-formula check and QuadS7's final formula check)
// can stay as they are: `trueIndex` maps to MCQ's `correct`, `explain` to
// `explanation`, `onResult` to `onDone`. `live` is still accepted for the
// same reason, and nothing uses it.
//
// `hint` reaches MCQ's request-a-hint button rather than printing
// always-visible text, and `onWrong` fires on every incorrect attempt so a
// caller can bump the coach's stuck-help counter during a retry. `topic` has
// to pass through as well: without it a call site falls back to MCQ's generic
// "Check the idea", which is the label-that-says-nothing teaching rule 10 is
// about, since a topic tag should name what the question is ABOUT.
function TrackChallenge({dark, topic, prompt, options, trueIndex, accent, explain, takeaway, hint, onResult, onWrong, coachTip, bridge, flavour, correctMsgRef, wrongMsgRef}) {
  return (
    <MCQ dark={dark} accent={accent} topic={topic} prompt={prompt} options={options}
      correct={trueIndex} explanation={explain} takeaway={takeaway} hint={hint} coachTip={coachTip}
      bridge={bridge} flavour={flavour}
      onAnswer={(right)=>{ if(!right) onWrong?.() }}
      onDone={onResult}
      correctMsgRef={correctMsgRef} wrongMsgRef={wrongMsgRef}/>
  )
}

// QuadS1 force-plays no guide at mount: see `SlideIntro` below, which waits
// for the reader's first click or scroll before Pi says anything. There is no
// tap-the-curve-to-flip-a's-sign teaser either, because clicking a parabola
// to flip a sign shows the effect without ever asking what the sign does.



// Pi's voice belongs on every slide, exploring it alongside the reader, but
// nothing is gated behind it and the slide is never interrupted for it.
//
// So this does not open on mount at all. It waits, silently, for the reader's
// own first move, a tap or drag anywhere or a scroll, and only then has Pi
// speak. The window listeners are one-shot, so it still fires exactly once
// per slide-visit, and they clean up the moment they have fired or the slide
// unmounts. One shared component, so every slide in the module gets the same
// calmer pacing with no per-slide change.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)

  // An intro has to know whether it is the one on screen. Every slide the
  // reader has visited STAYS MOUNTED, hidden with display:none, so that
  // Previous keeps their answers, while a listener armed on `window` does not
  // care which slide is visible. Without this guard, the click on Next is
  // itself a pointerdown: the slide being left opens ITS intro while hidden,
  // and its Coach speaks with priority, which by design interrupts whatever
  // else is talking. Two guides then advance their beats against each other,
  // each killing the other's line, and the box on screen appears, dies mid
  // sentence, and returns. With eight or nine slides per module it compounds.
  //
  // A slide hidden with display:none has no offsetParent, while a slide that
  // is merely scrolled past still has one, and that is exactly the
  // distinction needed.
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

  // And if the user moves on while this intro is still talking, the slide
  // goes display:none but this component stays mounted, so the guide would
  // hold the voice channel and fight the next slide's intro for it. Close it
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

// All three variables are ALWAYS live and adjustable together: three coloured
// horizontal bars stacked one above another (`VarBar` below), each obviously
// belonging to a, b or c, rather than three sequential isolated rounds with
// one lever live and the other two pinned to zero. There is no target zone
// and no lock-in either. Free play only, and the reader decides when they
// have seen enough and taps through to the comprehension questions.
//
// Each question asks what KIND of change its variable causes (reshape against
// shift, and on which axis) rather than a narrow "which direction" trivia
// fact, and the explanations name the transformation category outright (flip
// or stretch, sideways slide, vertical slide) so the takeaway generalizes
// past this one example.
//
// `why` and `explanation` are functions of `dark` returning real structure
// (see the explanation kit above), not single prose strings, and they
// deliberately do DIFFERENT jobs rather than saying the same thing twice:
// `why` states the rule before the question is asked, `explanation` walks the
// argument afterwards and lands on the formula it hands you.
const EX_HEAD = (dark) => ({
  fontFamily:"'Fraunces',serif", fontSize:"1.3rem", fontWeight:700,
  color:P(dark).ink, lineHeight:1.4, marginBottom:"0.6rem",
})
const QUAD_VARS = [
  {
    key: "a", colorKey: "warm", min: -3, max: 3, start: 1,
    why: (dark) => (<>
      <div style={EX_HEAD(dark)}>
        <span style={{color:P(dark).warmT}}>a</span> is the number multiplying x², and it does the one
        thing the other two can never fake. Watch the arms.
      </div>
      <ExFacts dark={dark} accent={P(dark).warm} items={[
        { term:"a < 0", does:"Flips it over", note:"the parabola opens downward" },
        { term:"|a| bigger", does:"Pinches it", note:"the arms close in, narrower" },
        { term:"|a| smaller", does:"Opens it out", note:"the arms flatten, and at a = 0 it gives up on being a parabola entirely", color:P(dark).sageT },
      ]}/>
    </>),
    question: {
      text: "You just dragged a back and forth. What KIND of change did it make to the curve?",
      options: ["Reshaped it: flipped it over and pinched the arms", "Shifted it sideways", "Shifted it up or down"],
      correct: 0,
      flavour: "listen",
      bridge: "That bar sets the number multiplying x², and while you dragged it neither of the other two coefficients moved. Whatever you saw is a's doing alone.",
      // The tip frames the decision and leaves the looking to the hint. A tip
      // saying that a shift carries the vertex somewhere new while a reshape
      // leaves it where it stood would be the hint said twice, and it quietly
      // assumes b = 0.
      coachTip: "Every option here is something a parabola can genuinely be made to do. What is being decided is which of them a number bolted to x² is even capable of.",
      hint: "Drag only the a bar and watch the arms rather than the whole curve. Ask one thing: did you end up with the same curve somewhere else, or with a different curve?",
      // The third step and the correct option have to hold for every setting
      // of the bars. A claim that moving the curve is b and c's job and that
      // a never touches it is false the moment b is away from zero: the
      // vertex lives at −b/2a, so an a in the denominator drags it sideways,
      // and all three bars are live at once, so the learner can produce the
      // counterexample in five seconds. The claim that IS always true is the
      // sharper one, and the false half becomes the aside worth having.
      explanation: (dark) => (<>
        <ExSteps dark={dark} accent={P(dark).warm} steps={[
          <>The arms opened, closed and turned over: while you dragged, the curve's <strong>width</strong> was changing under your hand.</>,
          <>b and c can slide a curve anywhere on the page, but neither can widen it, narrow it or flip it. Only a can.</>,
          <>So a is the <strong>shape</strong> of the parabola, and the other two are only its <strong>address</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={P(dark).warm} label="Now push b off zero and drag a again">
          The vertex travels this time, because its x sits at <strong>−b/2a</strong> and there is an a
          underneath. a still reshapes and still is the only one that can, but with b ≠ 0 the reshape
          carries the vertex along with it.
        </ExNote>
      </>),
      takeaway: "a is the only one of the three that changes the curve's shape, so the sign of a alone settles which way any parabola opens.",
    },
    summary: "a sets the shape: the only one that can flip or pinch the curve",
  },
  {
    key: "b", colorKey: "sage", min: -6, max: 6, start: 0,
    why: (dark) => (<>
      <div style={EX_HEAD(dark)}>
        Every parabola keeps its vertex at one address, and{" "}
        <span style={{color:P(dark).sageT}}>b</span> is what slides that address along the x-axis.
      </div>
      <div style={{fontSize:"1.12rem",color:P(dark).ink2,lineHeight:1.6}}>
        Drag b with a positive and watch. The vertex travels, and the shape does not change at all.
        Only where it sits.
      </div>
    </>),
    question: {
      text: "As b increases (with a positive), which way does the vertex actually move?",
      options: ["Left", "Right", "Only up or down"],
      correct: 0,
      flavour: "trap",
      bridge: "Dragging a changed the curve itself. b cannot: the shape holds steady and only the position moves, and which way it travels is decided by the minus sign in front of b.",
      coachTip: "b is the one of the three you cannot read straight off the equation. It needs a small piece of algebra, which is exactly why it gets a formula of its own.",
      hint: "Read the vertex's address instead of the picture: x = −b/(2a). With a positive, watch what the top of that fraction does as b grows, then ask which direction that is on the x-axis.",
      explanation: (dark) => (<>
        {/* The same correction as the "one formula it hands you" panel: a
            bare "x = ..." in a chapter about solving quadratics reads as a
            root. The subscript says which x this is before the caption has
            to. */}
        <ExFormula dark={dark} accent={P(dark).sage}
          formula={<>x<sub style={{fontSize:"0.52em",letterSpacing:0}}>vertex</sub> = −b / 2a</>}
          caption={<>One coordinate of one point: the x where the vertex sits, for any parabola at all. Not a root.</>}/>
        {/* The whole thing is one minus sign, so the minus sign goes first
            and the rest is consequence, rather than three steps walking the
            fraction. */}
        <ExSteps dark={dark} accent={P(dark).sage} steps={[
          <>With a positive, the only thing standing between b and the vertex is that <strong>minus sign</strong>. So they move in opposite directions.</>,
          <>Push b up, the vertex <strong>slides left</strong>. Every time, and you never have to look at the curve to know it.</>,
          <>Unlike a, this is a pure <strong>sideways shift</strong>: same shape, new position.</>,
        ]}/>
      </>),
      takeaway: "x = −b/(2a) is the axis of symmetry of every parabola, so it locates the vertex, the maximum or minimum, and the midpoint of the two roots all at once.",
    },
    summary: "b slides the vertex sideways, and the shape never changes",
  },
  {
    key: "c", colorKey: "sand", min: -4, max: 4, start: 0,
    why: (dark) => (<>
      <div style={EX_HEAD(dark)}>
        You do not need the graph for <span style={{color:P(dark).sandT}}>c</span>. You need one
        substitution.
      </div>
      <div style={{fontSize:"1.12rem",color:P(dark).ink2,lineHeight:1.6}}>
        Put x = 0 into ax²+bx+c and two thirds of the equation walks out. What is left is c, sitting
        at the exact height where the curve crosses the y-axis.
      </div>
    </>),
    question: {
      text: "You just dragged c up and down. What KIND of change did it make?",
      options: ["A vertical shift: the whole curve slides up or down", "A reshape of the curve", "A sideways shift"],
      correct: 0,
      flavour: "quick",
      bridge: "Of the three coefficients, c is the only one never multiplied by an x. It is a plain constant sitting on top of whatever ax²+bx has already worked out to, at every point on the curve.",
      coachTip: "Watch two things as c moves: the width of the arms, and where the vertex sits along the x-axis. Whatever neither of them does is what c is doing.",
      hint: "Set x = 0 in ax²+bx+c. Two of the three terms disappear. Whatever survives is what c controls.",
      explanation: (dark) => (<>
        <ExFormula dark={dark} accent={P(dark).sand} formula="f(0) = c"
          caption={<>Set x = 0: a·0² and b·0 both vanish, so c is the crossing height itself.</>}/>
        <ExSteps dark={dark} accent={P(dark).sand} steps={[
          <>c is literally the <strong>y-intercept</strong>, not a number that influences it.</>,
          <>Raising or lowering c is a pure <strong>vertical shift</strong>: same shape, same sideways position, just higher or lower.</>,
        ]}/>
      </>),
      takeaway: "You can read the y-intercept of any polynomial straight off its constant term, without drawing or solving anything.",
    },
    summary: "c lifts the whole curve up or down",
  },
]

// Horizontal coloured drag-bar, laid out as a classic slider bank: one
// full-width coloured track per variable, stacked in a column, all of them
// always live, no target and no lock. Custom pointer-event code, never a
// native <input type="range">, which is banned app-wide.
//
// A short tick plays whenever the dragged value actually changes by a whole
// unit, not on every pixel of movement, or it would be a constant buzz: the
// same `playSound` MCQ uses. The track is a tinted gradient in the variable's
// own colour with a matching coloured border rather than a neutral grey
// channel, so the WHOLE bar reads as "this one's colour", not just the knob.
//
// Rule 1 of the slide-craft standard: the affordance belongs ON the control,
// not in a sentence above it. `pulse` (true until the bar has ever been
// dragged) draws a slow breathing ring around the knob and a pair of drifting
// chevrons on the track, so "this slides sideways" is something the eye picks
// up before any text does. It vanishes on first touch.
function VarBar({ label, colorKey, value, min, max, onChange, onDragStart, pal, dark, pulse }) {
  const trackRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  const col = pal[colorKey]
  const lastTick = useRef(value)

  function valAt(clientX) {
    const rect = trackRef.current.getBoundingClientRect()
    const t = Math.min(1, Math.max(0, (clientX-rect.left)/rect.width))
    return Math.round(min + t*(max-min))
  }
  function fire(v) {
    if (v !== lastTick.current) { lastTick.current = v; playSound("tick") }
    onChange(v)
  }
  const pct = ((value-min)/(max-min))*100

  return (
    <div style={{ display:"flex", alignItems:"center", gap:"1.1rem" }}>
      <div style={{ width:36, flexShrink:0, textAlign:"center", fontFamily:"'DM Mono',monospace",
        fontSize:"1.4rem", fontWeight:800, color:col }}>{label}</div>
      <div ref={trackRef}
        onPointerDown={e=>{
          e.currentTarget.setPointerCapture(e.pointerId)
          setDragging(true); onDragStart?.()
          fire(valAt(e.clientX))
        }}
        onPointerMove={e=>{ if(dragging) fire(valAt(e.clientX)) }}
        onPointerUp={()=>setDragging(false)}
        style={{ position:"relative", flex:1, height:56, borderRadius:28,
          background: dark ? `linear-gradient(90deg, ${col}38, ${col}1c)` : `linear-gradient(90deg, ${col}2c, ${col}14)`,
          border:`2px solid ${col}80`,
          boxShadow:"inset 0 3px 10px rgba(0,0,0,0.22)", touchAction:"none",
          cursor:dragging?"grabbing":"grab" }}>
        <div style={{ position:"absolute", left:"50%", top:8, bottom:8, width:2.5,
          background:`${col}55`, transform:"translateX(-50%)", borderRadius:2 }}/>
        {pulse && <>
          <motion.div aria-hidden
            animate={{ x:[-6,6,-6], opacity:[0.35,0.85,0.35] }}
            transition={{ duration:1.8, repeat:Infinity, ease:"easeInOut" }}
            style={{ position:"absolute", left:14, top:"50%", marginTop:-11,
              fontFamily:"'DM Mono',monospace", fontSize:"1.3rem", fontWeight:800,
              color:col, pointerEvents:"none" }}>↔</motion.div>
          <motion.div aria-hidden
            animate={{ scale:[1,1.35,1], opacity:[0.55,0,0.55] }}
            transition={{ duration:1.8, repeat:Infinity, ease:"easeOut" }}
            style={{ position:"absolute", top:0, bottom:0, width:64,
              left:`calc(${pct}% - 32px)`, borderRadius:32,
              border:`2.5px solid ${col}`, pointerEvents:"none" }}/>
        </>}
        <motion.div animate={{ left:`calc(${pct}% - 28px)` }}
          transition={dragging?{duration:0}:{type:"spring",stiffness:420,damping:30}}
          style={{ position:"absolute", top:4, bottom:4, width:56, borderRadius:24,
            background:col, boxShadow:`0 4px 14px ${col}88`,
            display:"flex", alignItems:"center", justifyContent:"center", border:"2px solid #fff" }}>
          <span style={{ color:"#fff", fontFamily:"'DM Mono',monospace", fontWeight:800, fontSize:"1.25rem" }}>
            {value}
          </span>
        </motion.div>
      </div>
    </div>
  )
}

// Slide zero of Learn: a topic-level welcome, what a parabola even is, why it
// is worth an hour, what the reader is about to build, all of it BEFORE the
// first playground. The first thing Coach Pi says on entering a module must
// never be an instruction about UI mechanics the reader has not seen yet, so
// the bars are left to QuadS1's own SlideIntro, which names them in plain
// language once the reader is actually looking at them.
//
// Built as a sequence of small cards rather than paragraphs: three one-word
// icon cards of examples, the equation alone in its own large highlighted
// card because it is the one thing here worth reading twice, then three short
// "what you'll build" cards. Nothing on this slide is a paragraph.
function QuadS0({next, dark}) {
  const pal = P(dark)
  const EXAMPLES = [
    { icon:"⚾", label:"A thrown ball" },
    { icon:"⛲", label:"Fountain water" },
    { icon:"🌉", label:"A bridge cable" },
  ]
  const BUILD = [
    { icon:"🎛️", text:<>What <strong style={{color:pal.warmT}}>a</strong>, <strong style={{color:pal.sageT}}>b</strong>, <strong style={{color:pal.sandT}}>c</strong> each do</> },
    { icon:"🔀", text:"Why some have two solutions, some one, and some none at all" },
    { icon:"🛠️", text:"Build the formula yourself" },
  ]
  return <>
    {/* Rule 7: the coach line is one sentence. */}
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"I am not going to hand you any of this. You are going to find it." },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} eyebrow="Before we touch anything" eyebrowColor={pal.warm}>
        What even is a parabola?
      </SectionTitle>
    </motion.div>

    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
      style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:"0.75rem",marginBottom:"0.9rem"}}>
      {EXAMPLES.map((ex,i)=>(
        <motion.div key={ex.label} initial={{opacity:0,scale:0.88}} animate={{opacity:1,scale:1}}
          transition={{delay:0.15+i*0.08,type:"spring",stiffness:300}}
          style={{borderRadius:14,padding:"1.15rem 0.7rem",textAlign:"center",
            background:dark?"#1a1714":"#fff",border:`1.5px solid ${pal.bdr}`}}>
          <div style={{fontSize:"2rem",marginBottom:"0.4rem"}}>{ex.icon}</div>
          <div style={{fontSize:"1.15rem",color:pal.ink2,fontWeight:600}}>{ex.label}</div>
        </motion.div>
      ))}
    </motion.div>

    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.4}}
      style={{textAlign:"center",fontSize:"1.25rem",color:pal.ink2,marginBottom:"1.1rem"}}>
      Three unrelated things, and all three draw the <strong style={{color:pal.warmT}}>same curve</strong>.
    </motion.div>

    {/* The equation, alone and big: the star of this slide, not a caption
        buried inside a paragraph. */}
    <motion.div initial={{opacity:0,scale:0.92}} animate={{opacity:1,scale:1}}
      transition={{delay:0.5,type:"spring",stiffness:260}}
      style={{textAlign:"center",padding:"1.7rem 1.2rem",borderRadius:20,marginBottom:"1.3rem",
        background:dark?`linear-gradient(135deg, ${pal.warm}24 0%, #1a1510 65%)`:`linear-gradient(135deg, ${pal.warm}18 0%, #fffdf8 65%)`,
        border:`2px solid ${pal.warm}70`,boxShadow:`0 0 0 4px ${pal.warm}14, 0 10px 30px rgba(0,0,0,0.12)`}}>
      <svg width="110" height="64" viewBox="0 0 150 88" style={{margin:"0 auto 0.6rem",display:"block",opacity:0.7}}>
        <motion.path d="M 8 12 Q 75 108 142 12" fill="none" stroke={pal.warm} strokeWidth={4}
          strokeLinecap="round"
          initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
          transition={{duration:1.3,ease:"easeInOut",delay:0.55}}/>
      </svg>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",color:pal.ink,fontWeight:600,letterSpacing:"-0.01em"}}>
        <span style={{color:pal.warmT}}>a</span>x²+<span style={{color:pal.sageT}}>b</span>x+<span style={{color:pal.sandT}}>c</span>{" "}= 0
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",color:pal.ink2,marginTop:"0.6rem",letterSpacing:"0.04em"}}>
        every parabola on Earth
      </div>

      {/* Three chips say what each part of the equation is doing. Showing
          the equation and naming it is decoration: it leaves a reader with a
          shape and no idea what the symbols are claiming, where rule 1 wants
          the load-bearing object to carry a plain statement of what it MEANS.
          Still cards, still no prose, per the intro-slide rule that this page
          introduces the concept and never the controls. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",
        gap:"0.5rem",marginTop:"1rem",textAlign:"left"}}>
        {[
          {k:"x²",col:pal.warm,t:"the bend",b:"drop it and the curve straightens into a line"},
          {k:"a ≠ 0",col:pal.sage,t:"the condition",b:"if a were 0 there would be no x² left to bend it"},
          {k:"= 0",col:pal.sand,t:"the question",b:"where does this curve meet the axis?"},
        ].map(({k,col,t,b:body})=>(
          <div key={k} style={{borderRadius:13,padding:"0.7rem 0.8rem",
            border:`1.5px solid ${col}88`,background:dark?"rgba(255,255,255,0.03)":"rgba(255,255,255,0.65)"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.35rem",fontWeight:800,color:col,lineHeight:1.15}}>{k}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:800,color:pal.ink,lineHeight:1.25,marginTop:"0.1rem"}}>{t}</div>
            <div style={{fontSize:"1.05rem",color:pal.ink2,lineHeight:1.45,marginTop:"0.15rem"}}>{body}</div>
          </div>
        ))}
      </div>
    </motion.div>

    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))",gap:"0.75rem",marginBottom:"0.9rem"}}>
      {BUILD.map((c,i)=>(
        <motion.div key={i} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.7+i*0.08}}
          style={{borderRadius:14,padding:"1.05rem 0.9rem",
            background:dark?"#1a1714":"#fff",border:`1.5px solid ${pal.bdr}`}}>
          <div style={{fontSize:"1.5rem",marginBottom:"0.4rem"}}>{c.icon}</div>
          <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.5}}>{c.text}</div>
        </motion.div>
      ))}
    </div>

    <div style={{textAlign:"center",fontSize:"1.18rem",color:pal.ink2,fontStyle:"italic",marginBottom:"0.4rem"}}>
      Nothing here gets explained at you. Every idea starts with you dragging something.
    </div>

    <Next dark={dark} onClick={next} label="Let's start →"/>
  </>
}

// The question about a bar has to arrive while the reader can still see what
// their hand just did, not after an explore-then-quiz-me gap by which point
// they have forgotten it. So the state is per-variable: each bar has its own
// `touched` flag, set the instant it is first dragged, and its own `answered`
// flag, and the moment a bar moves ITS question appears right underneath it
// while the other two stay exactly as they were. No manual trigger, no
// waiting until later, no locking. Every bar stays fully draggable
// throughout, and the three questions can be tackled in any order, together
// or one at a time, the same as the bars themselves.
function QuadS1({next, dark}) {
  const pal = P(dark)
  const [a, setA] = useState(1)
  const [b, setB] = useState(0)
  const [c, setC] = useState(0)
  const vals = { a, b, c }
  const setters = { a: setA, b: setB, c: setC }
  const [touched, setTouched] = useState({ a:false, b:false, c:false })
  const [answered, setAnswered] = useState({ a:false, b:false, c:false })
  // Three full explanation+question cards stacked up push the graph itself
  // out of view while the other bars are still being dragged. Nothing here is
  // EVER auto-collapsed or auto-removed on a timer, though: the fold is a
  // manual "tuck it away" the reader clicks only once THEY are done reading,
  // which folds that one card down into a small coloured pill. The pill stays
  // clickable to pop it back open, so nothing is destroyed, only put away.
  // Starts all false, so everything opens full and stays put until the reader
  // themselves decides they are finished with it.
  const [collapsed, setCollapsed] = useState({ a:false, b:false, c:false })
  const [challengeDone, setChallengeDone] = useState(false)
  const [showChallenge, setShowChallenge] = useState(false)
  // One shared anti-repeat memory for all three a/b/c MCQs on this slide (see
  // MCQ's own note on the shared ref pair), so answering "b" then "c" never
  // lands on the identical reaction line twice in a row.
  const sharedCorrectMsgRef = useRef(-1)
  const sharedWrongMsgRef = useRef(-1)

  const someTouched = touched.a || touched.b || touched.c
  const allAnswered = answered.a && answered.b && answered.c

  const W=300, H=170, ox=W/2, oy=H*0.62, sc=23

  function pts(av, bv, cv) {
    const p=[]
    for(let x=-5;x<=5;x+=0.1){
      const y=av*x*x+bv*x+cv, px=ox+x*sc, py=oy-y*sc*0.38
      if(px>-4&&px<W+4&&py>-4&&py<H+4) p.push(`${px.toFixed(1)},${py.toFixed(1)}`)
    }
    return p.join(" ")
  }

  const vx = a!==0 ? -b/(2*a) : 0
  const vy = a*vx*vx + b*vx + c
  const vpx = ox+vx*sc, vpy = oy-vy*sc*0.38
  const col = a<0?"#A32D2D":pal.warm

  const pi = useCoachCompanion({
    dark,
    hint: "Drag that bar further and watch which part of the picture actually moves.",
    wrongThreshold: 3,
    enabled: someTouched && !allAnswered,
  })

  function touch(key) {
    setTouched(t => t[key] ? t : { ...t, [key]: true })
  }

  function markAnswered(key) {
    pi.clearWrong()
    setAnswered(prev => ({ ...prev, [key]: true }))
  }

  function toggleCollapse(key) {
    setCollapsed(prev => ({ ...prev, [key]: !prev[key] }))
  }

  // This only flips local state, so the challenge mounts inline right where
  // the button was. It deliberately does not open pi.challenge()'s
  // CoachTakeover, which is a bottom-sheet the reader has to sit through.
  function launchChallenge() { setShowChallenge(true) }

  return <>
    <CoachTakeover {...pi.takeoverProps}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} eyebrow="Anatomy of a Parabola" eyebrowColor={pal.warm}>
        {allAnswered ? "You have now felt what all three of them actually do." : someTouched ? "One quick check per bar, as you go." : "Drag a, b and c. The curve answers back."}
      </SectionTitle>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{background:dark
          ? `linear-gradient(135deg, ${pal.warm}1c 0%, #1a1510 60%)`
          : `linear-gradient(135deg, ${pal.warm}14 0%, #fffdf8 60%)`,
        borderRadius:16,padding:"1.3rem 1.6rem",marginBottom:"1.2rem",
        border:`1.5px solid ${pal.warm}66`,
        boxShadow:`0 0 0 4px ${pal.warm}14, 0 10px 26px rgba(0,0,0,0.1)`}}>
      {/* Rules 1, 2 and 5. The equation is the hero of this slide, so it is
          at hero size (2.5rem, weight 700) rather than 2.2rem in book weight
          above a paragraph narrating the exercise. No stage directions: one
          short question line, then a two word pill, then the bars themselves,
          each of which pulses until it is touched. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",color:pal.ink,
        fontWeight:700,letterSpacing:"-0.02em",marginBottom:"0.7rem"}}>
        <span style={{color:pal.warmT}}>a</span>x²+<span style={{color:pal.sageT}}>b</span>x+<span style={{color:pal.sandT}}>c</span>=0
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",color:pal.ink,
        fontWeight:600,lineHeight:1.45}}>
        {!someTouched && <>Three numbers. What does each one actually do to the curve?</>}
        {someTouched && !allAnswered && <>Any bar, any order. Answer when you feel like it.</>}
        {allAnswered && <>You bent it with a, slid it with b, lifted it with c.</>}
      </div>
      {!someTouched && (
        <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.8rem",
          fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>↔</motion.span>
          Drag a bar
        </div>
      )}
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.25}}
      style={{maxWidth:600,margin:"0 auto"}}>
      <div style={{background:dark
          ? `linear-gradient(160deg, ${col}14 0%, #0e0c08 55%)`
          : `linear-gradient(160deg, ${col}0f 0%, #fffdf8 55%)`,
        borderRadius:20,
        border:`2px solid ${col}55`,padding:"1.6rem",
        boxShadow:`0 0 0 4px ${col}12, 0 10px 30px rgba(0,0,0,0.12)`}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block",minHeight:280,margin:"0 auto",maxWidth:420}}>
          {/* A real numbered frame, not two unlabelled hairlines. y is
              plotted at 0.38 of the x scale, so the y ticks are told that
              scale rather than assuming a square plot. */}
          <Axes ox={ox} oy={oy} W={W} H={H} sx={sc} sy={sc*0.38} dark={dark}/>
          <motion.polyline key={`${a}${b}${c}`}
            initial={{opacity:0.5}} animate={{opacity:1}} transition={{duration:0.12}}
            points={pts(a,b,c)} fill="none" stroke={col} strokeWidth={3.5} strokeLinecap="round"/>
          {/* Ghost of original x² */}
          {(b!==0||c!==0||a!==1)&&<polyline
            points={pts(1,0,0)} fill="none" stroke={dark?"#2a2620":"#d4cfc8"}
            strokeWidth={1.2} strokeDasharray="5,4" opacity={0.5}/>}

          {/* Live vertex marker: a reference to look at, never a drag
              target. It shows where a, b and c currently put the vertex, and
              nothing more. */}
          {vpx>4&&vpx<W-4&&vpy>4&&vpy<H-4&&
            <motion.circle key={`v${a}${b}${c}`} cx={vpx} cy={vpy} r={9}
              fill={col} stroke="#fff" strokeWidth={2.5}
              initial={{scale:0.5}} animate={{scale:1}} transition={{type:"spring",stiffness:500}}/>}
        </svg>

        {/* Rule 2: this is the live object, the thing that changes under the
            reader's hand, so it gets hero treatment (2.3rem, weight 700) and
            each coefficient springs when its own bar moves. At 1.5rem in book
            weight it would be smaller than the static generic equation above
            it. */}
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.3rem",
          fontWeight:700,letterSpacing:"-0.02em",
          color:pal.ink,marginTop:"0.4rem",marginBottom:"1.3rem",lineHeight:1.25}}>
          y ={" "}
          <motion.span key={`a${a}`} initial={{scale:1.3}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.warmT}}>{a===1?"":a===-1?"-":a}</motion.span>x²
          {b!==0&&<>{" "}<motion.span key={`b${b}`} initial={{scale:1.3}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.sageT}}>{b>0?"+ "+b:"− "+Math.abs(b)}</motion.span>x</>}
          {c!==0&&<>{" "}<motion.span key={`c${c}`} initial={{scale:1.3}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.sandT}}>{c>0?"+ "+c:"− "+Math.abs(c)}</motion.span></>}
        </div>

        {/* Three coloured bars, stacked one above another, ALWAYS live and
            adjustable together, with no target zone anywhere. The moment a
            bar moves, its own question appears directly underneath it,
            instead of a separate quiz phase after the fact.

            Once `touched`, a question stays mounted permanently. MCQ already
            shows its own coloured correct/explanation box, so once solved
            that box stays on screen for as long as the reader wants to read
            it. Swapping the question out for a one-line recap the instant it
            is answered takes the explanation away before it has been read.
            Nothing is ever removed. */}
        <div style={{display:"flex",flexDirection:"column",gap:"1.1rem"}}>
          {QUAD_VARS.map(v => (
            <div key={v.key}>
              <VarBar label={v.key} colorKey={v.colorKey} value={vals[v.key]} min={v.min} max={v.max}
                onChange={setters[v.key]} onDragStart={()=>touch(v.key)} pal={pal} dark={dark}
                pulse={!touched[v.key]}/>
              <AnimatePresence initial={false} mode="wait">
                {touched[v.key] && answered[v.key] && collapsed[v.key] ? (
                  // Tucked-away state: the reader has read the explanation in
                  // full and chosen to put it away themselves, never a timer.
                  // A small colourful pill rather than a plain recap line,
                  // and clicking it pops the full card back open.
                  <motion.button key={`${v.key}-pill`} onClick={()=>toggleCollapse(v.key)}
                    initial={{opacity:0,height:0,marginTop:0}} animate={{opacity:1,height:"auto",marginTop:"0.6rem"}}
                    exit={{opacity:0,height:0,marginTop:0}}
                    whileHover={{y:-1}} whileTap={{scale:0.98}}
                    style={{display:"flex",alignItems:"center",gap:"0.65rem",width:"100%",
                      textAlign:"left",cursor:"pointer",border:"none",
                      padding:"0.7rem 1rem",borderRadius:14,overflow:"hidden",
                      background:dark?`${pal[v.colorKey]}1c`:`${pal[v.colorKey]}10`,
                      borderLeft:`4px solid ${pal[v.colorKey]}`}}>
                    <span style={{fontSize:"1.1rem",flexShrink:0,color:pal[v.colorKey]}}>✓</span>
                    <span style={{flex:1,fontFamily:"'Fraunces',serif",fontSize:"1.02rem",
                      color:pal.ink,lineHeight:1.4}}>{v.summary}</span>
                    <span style={{flexShrink:0,fontSize:"0.85rem",color:pal.ink2,opacity:0.7}}>▾ reopen</span>
                  </motion.button>
                ) : touched[v.key] ? (
                  <motion.div key={`${v.key}-q`}
                    initial={{opacity:0,height:0,marginTop:0}} animate={{opacity:1,height:"auto",marginTop:"0.75rem"}}
                    exit={{opacity:0,height:0,marginTop:0}}
                    style={{overflow:"hidden"}}>
                    <div style={{padding:"1.05rem 1.2rem",borderRadius:14,
                      background:dark?"#1a1510":"#faf7f2",border:`1.5px solid ${pal[v.colorKey]}55`}}>
                      {/* The "why" line above each question is
                          bigger and upright, set in a coloured quote-card
                          rather than a plain italic caption. */}
                      <div style={{display:"flex",gap:"0.7rem",alignItems:"flex-start",
                        padding:"0.85rem 1rem",borderRadius:12,marginBottom:"1rem",
                        background:dark?`${pal[v.colorKey]}1c`:`${pal[v.colorKey]}0d`,
                        borderLeft:`4px solid ${pal[v.colorKey]}`}}>
                        <span style={{fontSize:"1.25rem",flexShrink:0,lineHeight:1.3}}>💡</span>
                        <div style={{minWidth:0,flex:1}}>
                          {typeof v.why === "function" ? v.why(dark) : v.why}
                        </div>
                      </div>
                      <MCQ dark={dark} accent={pal[v.colorKey]} topic={`About ${v.key}`}
                        coachTip={v.question.coachTip} takeaway={v.question.takeaway}
                        bridge={v.question.bridge} flavour={v.question.flavour}
                        prompt={v.question.text} options={v.question.options} correct={v.question.correct}
                        hint={v.question.hint}
                        explanation={typeof v.question.explanation === "function"
                          ? v.question.explanation(dark) : v.question.explanation}
                        onAnswer={(right)=>{ if(!right){ pi.bumpWrong(v.question.hint) } }}
                        onDone={()=>markAnswered(v.key)}
                        correctMsgRef={sharedCorrectMsgRef} wrongMsgRef={sharedWrongMsgRef}
                      />
                      {/* Appears only once answered, alongside
                          the explanation and never replacing it. Purely
                          optional and reader-triggered: reading time is
                          never on a clock. */}
                      {answered[v.key] && (
                        <motion.button initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.3}}
                          onClick={()=>toggleCollapse(v.key)}
                          whileHover={{y:-1}} whileTap={{scale:0.97}}
                          style={{marginTop:"1rem",padding:"0.55rem 1rem",borderRadius:10,
                            border:`1.5px solid ${pal[v.colorKey]}66`,background:"transparent",
                            color:pal[v.colorKey],fontSize:"0.92rem",fontWeight:700,cursor:"pointer"}}>
                          Got it, tuck this away
                        </motion.button>
                      )}
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </div>

      {allAnswered && (
        <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} style={{marginTop:"1.3rem"}}>
          {/* Rule 1: the load-bearing idea gets hero treatment, a plain
              statement of what it means, and a line on when to reach for it.
              This slide makes the reader FEEL all three coefficients, so the
              one formula it earns, x = −b/(2a), must not survive only as a
              clause inside b's hint text on the way to a quiz. The three jobs
              sit beside it as the thing the reader just proved with their own
              hands (rule 4). */}
          <div style={{borderRadius:18,padding:"1.3rem 1.4rem",marginBottom:"1.2rem",
            border:`2.5px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
              letterSpacing:"0.14em",textTransform:"uppercase",color:pal.sageT,
              textAlign:"center",marginBottom:"0.5rem"}}>
              What you just proved
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:"0.55rem",marginBottom:"1.1rem"}}>
              {[
                {k:"a",col:pal.warm,job:"reshapes",sub:"flips and pinches, the only shape-changer"},
                {k:"b",col:pal.sage,job:"slides sideways",sub:"same shape, new position"},
                {k:"c",col:pal.sand,job:"lifts",sub:"straight up or straight down"},
              ].map(({k,col,job,sub})=>(
                <div key={k} style={{borderRadius:13,padding:"0.7rem 0.6rem",textAlign:"center",
                  border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",fontWeight:800,color:col,lineHeight:1.1}}>{k}</div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:800,color:pal.ink,lineHeight:1.25,marginTop:"0.15rem"}}>{job}</div>
                  <div style={{fontSize:"1.05rem",color:pal.ink2,lineHeight:1.4,marginTop:"0.15rem"}}>{sub}</div>
                </div>
              ))}
            </div>

            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
              letterSpacing:"0.14em",textTransform:"uppercase",color:pal.sandT,
              textAlign:"center",marginBottom:"0.4rem"}}>
              And the one formula it hands you
            </div>
            {/* This formula invites one exact misreading. A bare "x = ..." in
                a chapter about solving quadratics reads as a SOLUTION, so the
                eye files -b/2a next to the roots. It is not a root: it is one
                coordinate of one point. The subscript says so before the
                sentence underneath has to, and the prose names the two
                different things that one expression can be, because the
                confusion lives precisely between them: -b/2a is a NUMBER, the
                vertex's x; "x = -b/2a" is a LINE, the axis of symmetry. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2rem, 8vw, 2.5rem)",
              fontWeight:800,letterSpacing:"-0.02em",color:pal.ink,
              textAlign:"center",lineHeight:1.2,marginBottom:"0.7rem"}}>
              x<sub style={{fontSize:"0.4em",fontWeight:700,letterSpacing:"0.02em",color:pal.sandT}}>vertex</sub>
              {" "}= −<span style={{color:pal.sageT}}>b</span> / 2<span style={{color:pal.warmT}}>a</span>
            </div>
            {/* The fold leads and the rest follows from it. Listing that it
                is a coordinate and not a root, and also the axis of symmetry,
                and also the midpoint, and also the maximum, gives four facts
                to hold at once; the fold is the one that makes the other
                three unavoidable. */}
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
              A parabola is symmetric, and this is where the <b style={{color:pal.sandT}}>mirror
              stands</b>. One number: the x the whole curve folds across. Which makes it a{" "}
              <b style={{color:pal.sandT}}>coordinate, not a solution</b>. It is not a root, and
              nothing was solved to find it.
            </div>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginTop:"0.55rem"}}>
              Everything else falls out of the fold. The vertex has to sit on the mirror, because it
              is the one point with nothing on the other side to swap with. The two roots have to
              land the same distance either way, so this number is their exact{" "}
              <b style={{color:pal.sandT}}>midpoint</b> whenever roots exist. And the highest or
              lowest point of the curve is the vertex, so it happens here too.
            </div>
            <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.75,marginTop:"0.55rem"}}>
              Reach for it any time a question asks for a highest point, a lowest point, or the best
              value of something. Those are vertex questions, and this one line answers them without
              solving the equation at all.
            </div>
          </div>

          {!showChallenge ? (
            <motion.button key="trigger" whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={launchChallenge}
              style={{width:"100%",padding:"1rem",background:pal.sand,border:"none",
                borderRadius:14,color:"#fff",fontSize:"1.15rem",fontWeight:700,cursor:"pointer"}}>
              Pi wants to test that →
            </motion.button>
          ) : (
            <motion.div key="challenge" initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
              style={{padding:"1.15rem 1.3rem",borderRadius:14,
                background:dark?"#1a1510":"#faf7f2",border:`1.5px solid ${pal.bdr}`}}>
              {/* The challenge stays mounted once shown, and the badge and
                  Continue just APPEND below it, at the reader's own pace,
                  with no timer. A badge that REPLACES the challenge on a
                  timer cuts the explanation off mid-read. */}
              <AnatomySynthesisChallenge dark={dark}
                onWrong={()=>{ pi.bumpWrong() }}
                onResult={()=>{
                  pi.clearWrong()
                  setChallengeDone(true)
                }}/>
              {challengeDone && (
                <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} style={{marginTop:"1.2rem"}}>
                  <SlideVerdict dark={dark}/>
                  <LevelBadge dark={dark} label="ax²+bx+c: one curve, three numbers, all in your hands"/>
                  <Next dark={dark} onClick={next}/>
                </motion.div>
              )}
            </motion.div>
          )}
        </motion.div>
      )}
    </motion.div>
  </>
}

function QuadS2({next, dark}) {
  const pal = P(dark)
  const [cVal, setCVal] = useState(5)    // c shifts curve up/down, set by dragging, not a slider
  const [moved, setMoved] = useState(false)
  const [guess, setGuess] = useState(null)
  const [stage, setStage] = useState(0)  // 0=play/predict 2=reveal
  const [proved, setProved] = useState(false)  // the count has been committed once
  const [dragging, setDragging] = useState(false)
  const [challengeDone, setChallengeDone] = useState(null)
  const svgRef = useRef(null)
  const draggingRef = useRef(false)

  // Fixed a=1, b=-3. Roots when c changes: Δ = 9 - 4c
  const a=1, b=-3
  const disc = b*b - 4*a*cVal
  const realTouches = disc>0?2:disc===0?1:0

  const W=300, H=180, ox=W/2, oy=H*0.65, sc=23

  function pts(cv) {
    const p=[]
    for(let x=-5;x<=5;x+=0.1){
      const y=a*x*x+b*x+cv, px=ox+x*sc, py=oy-y*sc*0.38
      if(px>-4&&px<W+4&&py>-4&&py<H+4) p.push(`${px.toFixed(1)},${py.toFixed(1)}`)
    }
    return p.join(" ")
  }

  // Root x-positions
  const rootPxs = []
  if(disc>=0){
    const r1 = (-b+Math.sqrt(Math.max(0,disc)))/(2*a)
    const r2 = (-b-Math.sqrt(Math.max(0,disc)))/(2*a)
    const rp1 = ox+r1*sc, rp2 = ox+r2*sc
    if(disc===0) rootPxs.push(rp1)
    else { rootPxs.push(rp1); rootPxs.push(rp2) }
  }

  // The grab handle is the vertex, not an arbitrary point on the curve, and
  // it costs nothing in honesty: with a and b fixed, changing c moves the
  // vertex straight up and down by exactly the same amount as it moves the
  // y-intercept, so the vertex is just as faithful a handle for c. It also
  // reads as grabbing the curve ITSELF, its lowest point, the part the eye is
  // already tracking, rather than a dot that merely happens to sit on it.
  const vxGraph = -b/(2*a)                  // 1.5 and fixed: only c moves here
  const vyGraph = cVal - (b*b)/(4*a)        // vertex height is c − 2.25
  const vPx = ox + vxGraph*sc
  const vPy = oy - vyGraph*sc*0.38

  const pi = useCoachCompanion({
    dark,
    hint: "Grab the vertex, the lowest point of the curve, and pull it down. Its height is what c controls.",
    wrongThreshold: 3,
    enabled: stage!==2 || challengeDone===null,
  })

  function dDown(e) {
    e.currentTarget.setPointerCapture(e.pointerId)
    draggingRef.current = true; setDragging(true); pi.poke()
  }
  function dMove(e) {
    if(!draggingRef.current || !svgRef.current) return
    const rect = svgRef.current.getBoundingClientRect()
    const py = (e.clientY-rect.top)/rect.height*H
    // The pointer grabs the VERTEX, whose height is c−2.25, so the vertex
    // height is read off the cursor and the offset added back to recover c.
    // The drag still tracks the cursor 1:1.
    const graphY = (oy-py)/(sc*0.38) + (b*b)/(4*a)
    const next = Math.round(Math.min(8,Math.max(-2,graphY))*4)/4
    setCVal(next); setMoved(true)
    // Resetting to stage 0 on every drag is right only before the count has
    // been committed, where the question must be answered for THIS c with
    // nothing on screen answering it. Afterwards the reading has to stay
    // live: the Δ strip below recomputes under the reader's hand so they
    // watch its sign flip at the exact frame the curve lifts off the axis,
    // which is the payoff this slide is built for, and an unconditional reset
    // cancels it the moment they move.
    if(!proved){ setGuess(null); if(stage!==0) setStage(0) }
  }
  function dUp() { draggingRef.current = false; setDragging(false) }

  function confirmTouches(n) {
    setGuess(n)
    const right = n===realTouches
    playSound(right?"discover":"wrong")
    if(right) {
      pi.clearWrong()
      const line = n===2 ? `Two crossings, and Δ is positive at c=${cVal}.`
        : n===1 ? `Just a graze: c=${cVal} is the exact spot where Δ=0.`
        : `It never comes down, and Δ stays negative at c=${cVal}.`
      coachSay("correct", line)
      setStage(2); setProved(true)
    } else {
      pi.bumpWrong()
      coachSay("challenge","Count where it actually crosses, not where you'd expect it to.")
    }
  }

  // No CoachTakeover popup: the challenge mounts inline in place of the
  // trigger button, the same as QuadS1's launchChallenge.
  const [showChallenge, setShowChallenge] = useState(false)
  function launchChallenge() { setShowChallenge(true) }

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:"Pull the vertex down. You are about to feel what Δ means before I say the word." },
    ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} eyebrow="The Discriminant" eyebrowColor={pal.sage}>
        Drag the curve itself down. Count how many times it touches the axis.
      </SectionTitle>
    </motion.div>

    {/* The equation is the hero, with c live inside it and popping on
        every change; the instruction is two words on a pill; and the only
        sentence left is the question the slide actually asks. Narrating the
        exercise instead, which dot, which direction, what to do after that,
        plus a promise that one number will explain it all later, spends five
        lines of text to say "grab the point and drag it". Everything such a
        paragraph describes in words, the graph below says by moving. */}
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{textAlign:"center",marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",fontWeight:700,
        color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>
        x² − 3x + <motion.span key={cVal} initial={{scale:1.3}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:17}}
          style={{display:"inline-block",color:pal.sageT,fontWeight:800}}>{cVal}</motion.span>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:600,
        color:pal.ink,marginTop:"0.55rem",lineHeight:1.45}}>
        How many times does it meet the axis?
      </div>
      <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.75rem",
        fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
        letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
        background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
        borderRadius:20,padding:"0.42rem 1rem"}}>
        <motion.span animate={{y:[0,4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
          style={{display:"inline-block"}}>↕</motion.span>
        Drag the vertex
      </div>
    </motion.div>

    {/* The main interactive graph: the curve is the control */}
    <div style={{background:dark?"#0e0c08":"#faf7f2",borderRadius:16,
      border:`2px solid ${pal.sage}44`,padding:"1rem",marginBottom:"0.8rem",
      boxShadow:dark?"0 6px 22px rgba(0,0,0,0.35)":"0 6px 22px rgba(0,0,0,0.07)"}}>

      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block",minHeight:280,touchAction:"none"}}>
        {/* This slide asks the reader to watch a height (the vertex at
            c − 2.25) cross a line, so that line is a numbered frame and not
            two unnumbered hairlines. The frame turns "dragged it down a bit"
            into "dragged it to −2", which is the difference between a
            picture and a reading, and it lets the reader check Δ = 9 − 4c
            against the curve instead of taking it on trust. */}
        <Axes ox={ox} oy={oy} W={W} H={H} sx={sc} sy={sc*0.38} dark={dark}/>

        {/* Curve */}
        <motion.polyline key={cVal}
          initial={{opacity:0.7}} animate={{opacity:1}} transition={{duration:0.08}}
          points={pts(cVal)} fill="none"
          stroke={disc>0?pal.warm:disc===0?pal.sand:pal.sage}
          strokeWidth={3} strokeLinecap="round"/>

        {/* Touch points: shown when the curve is near or on the axis */}
        {stage>=2&&rootPxs.map((rpx,i)=>(
          <motion.circle key={i} cx={rpx} cy={oy} r={8}
            fill={disc===0?pal.sand:"#fff"} stroke={pal.warm} strokeWidth={2.5}
            initial={{scale:0}} animate={{scale:1}} transition={{delay:i*0.15,type:"spring",stiffness:400}}/>
        ))}

        {/* The label waits for the reader to commit. Printing "tangent
            touch!" the instant the vertex lands on the axis gives away the
            answer to the question asked below it. (An "almost..." branch
            would be unreachable: c snaps to quarters, so Δ = 9 − 4c is always
            a whole number and never lands strictly between 0 and 0.3.) */}
        {stage>=2&&disc===0&&<text x={ox} y={oy-18}
          fontSize={16} fontFamily="Fraunces" textAnchor="middle" fill={pal.sand} fontWeight="bold">
          tangent touch
        </text>}

        {/* The handle is the vertex (see the note above the geometry). A soft
            halo pulses under it until the first drag, so the grab target
            announces itself without a line of text telling the reader where
            to put their finger. */}
        {!moved && (
          <motion.circle initial={{r:15,opacity:0.75}} cx={vPx} cy={vPy} r={15} fill="none" stroke={pal.sage} strokeWidth={2}
            animate={{ r:[15,26,15], opacity:[0.75,0,0.75] }}
            transition={{ duration:1.9, repeat:Infinity, ease:"easeOut" }}/>
        )}
        <circle cx={vPx} cy={vPy} r={15} fill={pal.sage} stroke="#fff" strokeWidth={2.5}
          onPointerDown={dDown} onPointerMove={dMove} onPointerUp={dUp}
          style={{cursor:"grab"}}/>
      </svg>

      {/* Big, live numeric readout, the same direct cause-and-effect
          pattern as QuadS1's "a = ...": c is SEEN changing as the hand moves,
          not just a shape that either matches a target or doesn't. */}
      <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"2rem",
        fontWeight:800,color:pal.sageT,marginTop:"0.4rem"}}>
        c = {cVal}
      </div>
      {/* This line appears only once the count has been committed (stage
          2). Sitting permanently under the graph it would read "crosses the
          axis twice ✓" two inches above a question that asks the reader to
          count the crossings, so the slide would be answering itself. After
          the commitment it earns its keep: it keeps updating through further
          dragging, so the wording and the Δ strip below it change together at
          the exact frame the curve lifts off the axis. */}
      {stage>=2&&(
        <div style={{textAlign:"center",marginTop:"0.3rem",fontFamily:"'Fraunces',serif",
          fontSize:"1.15rem",fontWeight:700,lineHeight:1.5,
          color:disc>0?pal.warmT:disc===0?pal.sandT:pal.sageT}}>
          {disc>0?"crosses the axis twice"
            :disc===0?"touches once, tangent"
            :"floats above, never touches"}
        </div>
      )}
      {/* Once Δ has been earned (stage 2) it lives here, right under the
          picture, recomputing while the reader keeps dragging: the sign flips
          at the exact frame the curve starts crossing. That is the lesson,
          felt rather than read, and it is lost if the slide promises the
          formula and then delivers it in a paragraph after the exercise. */}
      {stage>=2&&(
        <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
          style={{marginTop:"0.75rem",padding:"0.7rem 0.9rem",borderRadius:12,
            background:dark?`${pal.sand}1a`:`${pal.sand}10`,border:`1.5px solid ${pal.sand}`,
            display:"flex",alignItems:"center",justifyContent:"center",
            gap:"0.55rem",flexWrap:"wrap"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.08rem",color:pal.ink2}}>
            Δ = 9 − 4({cVal}) =
          </span>
          <motion.span key={disc} initial={{scale:1.25}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
              fontWeight:800,color:disc>0?pal.warmT:disc===0?pal.sandT:pal.sageT}}>
            {Math.round(disc*100)/100}
          </motion.span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",fontWeight:700,
            color:disc>0?pal.warmT:disc===0?pal.sandT:pal.sageT}}>
            {disc>0?"positive, so 2 roots":disc===0?"zero, so 1 root":"negative, so 0 roots"}
          </span>
        </motion.div>
      )}
    </div>
    {!dragging && !moved && (
      <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:1}}
        style={{textAlign:"center",fontSize:"1.15rem",color:pal.ink2,fontStyle:"italic",marginTop:"-0.4rem",marginBottom:"0.7rem"}}>
        Drag the vertex, up or down
      </motion.div>
    )}

    {/* After exploring: how many times does it touch right now? */}
    {stage===0&&moved&&(
      <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{delay:0.5}}>
        {/* Rule 9: the given value and the actual question are told apart
            typographically, not set in identical flat text. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",color:pal.ink,
          fontWeight:700,marginBottom:"0.6rem",lineHeight:1.5}}>
          Right now, at <span style={{color:pal.sageT}}>c = {cVal}</span>. How many times does the
          curve actually <span style={{color:pal.warmT}}>touch the x-axis</span>?
        </div>
        <div style={{display:"flex",gap:"0.5rem"}}>
          {[{n:0,label:"Never (floats above)"},{n:1,label:"Once (tangent)"},{n:2,label:"Twice (crosses)"}].map(({n,label})=>(
            <motion.button key={n} whileTap={{scale:0.94}} whileHover={{y:-2}}
              onClick={()=>confirmTouches(n)}
              style={{flex:1,padding:"0.8rem 0.4rem",borderRadius:12,border:`1.5px solid ${pal.bdr}`,
                textAlign:"center",fontSize:"1.12rem",cursor:"pointer",lineHeight:1.4,
                background:dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",color:pal.ink}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.6rem",fontWeight:700,marginBottom:"0.15rem"}}>{n}</div>
              {label}
            </motion.button>
          ))}
        </div>
        {guess!==null&&guess!==realTouches&&(
          <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.2}}
            style={{marginTop:"0.5rem",fontSize:"1.15rem",fontWeight:600,color:"#A32D2D",textAlign:"center"}}>
            Look again, and watch the curve while you drag
          </motion.div>
        )}
      </motion.div>
    )}

    {/* Reveal: the pattern is Δ */}
    {stage>=2&&(
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        {/* This box confirms the count the reader committed to, so it stands
            down as soon as they drag the vertex to a curve with a different
            count: the live readings above go on speaking for the new one. */}
        {guess===realTouches&&(
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.9rem",
          background:"rgba(45,90,78,0.12)",border:`2px solid ${pal.sage}`,
          display:"flex",gap:"0.5rem"}}>
          <span style={{fontSize:"1.4rem",flexShrink:0}}>✓</span>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
            {realTouches===2?"Correct: two crossings. The curve dipped below the axis."
              :realTouches===1?"Correct: one tangent touch. The vertex lands exactly on the axis."
              :"Correct: floating above. The curve never reaches the axis."}
          </div>
        </div>
        )}

        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,
          fontWeight:700,marginBottom:"0.7rem",lineHeight:1.45}}>
          You didn't draw anything to know that.{" "}
          <span style={{color:pal.sandT}}>One number told you.</span>
        </div>

        {/* The three cases as cards */}
        {/* No row carries its own `disc`: the value is recomputed from c a
            line below. A stored copy also tends to be written with an ASCII
            hyphen, which comes out shorter and thinner than every other minus
            on the slide. */}
        {[
          {c:5,label:"c=5",touches:0,col:pal.sage,why:"Δ<0: floats above"},
          {c:2.25,label:"c=9/4",touches:1,col:pal.sand,why:"Δ=0: tangent touch"},
          {c:0,label:"c=0",touches:2,col:pal.warm,why:"Δ>0: crosses twice"},
        ].map(({c:cv,label,touches:t,col,why},i)=>(
          <motion.div key={i} initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
            transition={{delay:i*0.12,type:"spring",stiffness:280}}
            style={{display:"flex",gap:"0.8rem",alignItems:"center",
              padding:"0.7rem 0.9rem",borderRadius:12,marginBottom:"0.4rem",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}08`}}>
            <div style={{textAlign:"center",minWidth:48}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.1rem",
                color:col,fontWeight:700,lineHeight:1}}>{t}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",color:col}}>roots</div>
            </div>
            <div style={{flex:1}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",color:pal.ink2}}>
                {label} → Δ = 9−4(1)({cv}) = {String(9-4*cv).replace("-","−")}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",color:col,fontWeight:700}}>
                {why}
              </div>
            </div>
          </motion.div>
        ))}

        {/* Rule 1: hero treatment, a plain statement of what the formula
            MEANS rather than a restatement of its symbols, and a line on when
            to reach for it. The formula this whole slide is built to earn
            cannot be a 1.1rem line inside a three line stack, smaller than
            the c readout above it. */}
        <div style={{padding:"1.2rem 1.3rem",borderRadius:16,marginBottom:"0.9rem",marginTop:"0.6rem",
          background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.07)",
          border:`2.5px solid ${pal.sand}`,
          boxShadow:dark?"0 6px 26px rgba(0,0,0,0.3)":`0 6px 26px ${pal.sand}22`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
            letterSpacing:"0.14em",textTransform:"uppercase",color:pal.sandT,
            textAlign:"center",marginBottom:"0.5rem"}}>
            The number you were feeling
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2rem, 8vw, 2.6rem)",
            fontWeight:800,letterSpacing:"-0.02em",color:pal.ink,
            textAlign:"center",lineHeight:1.2,marginBottom:"0.9rem"}}>
            Δ = b² − 4ac
          </div>
          {/* What Δ is actually measuring leads, and the three sign cards
              follow from it. The cards first are three things to learn; after
              the idea they are three consequences of one. */}
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginBottom:"0.9rem"}}>
            Δ is not counting anything. It is measuring <b style={{color:pal.sandT}}>how far the
            vertex is from the axis, and on which side</b>. Pulling the vertex down past the axis is
            the same act as pushing Δ past zero, which is why the sign flipped at the exact frame
            the curve started crossing. Everything below is just that, read as crossings.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:"0.5rem"}}>
            {[
              {sign:"Δ > 0",col:pal.warm,what:"two roots"},
              {sign:"Δ = 0",col:pal.sand,what:"exactly one"},
              {sign:"Δ < 0",col:pal.sage,what:"none at all"},
            ].map(({sign,col,what})=>(
              <div key={sign} style={{borderRadius:12,padding:"0.6rem 0.5rem",textAlign:"center",
                border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,color:col}}>{sign}</div>
                <div style={{fontSize:"1.1rem",color:pal.ink,lineHeight:1.4,marginTop:"0.15rem"}}>{what}</div>
              </div>
            ))}
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.75,marginTop:"0.9rem"}}>
            Reach for Δ before you solve anything. It costs one subtraction and tells you whether
            there is an answer to look for at all, which is the difference between a wasted page of
            algebra and none.
          </div>
        </div>

        {/* The challenge stays mounted once shown, and the badge and Continue
            append below it with no timer, the same as QuadS1. A badge that
            REPLACES the challenge on a timer cuts the explanation off
            mid-read. */}
        {!showChallenge ? (
          <motion.button key="trigger" whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={launchChallenge}
            style={{width:"100%",padding:"0.85rem",background:pal.sand,border:"none",
              borderRadius:12,color:"#fff",fontSize:"1rem",fontWeight:700,cursor:"pointer"}}>
            Now read it straight off the numbers →
          </motion.button>
        ) : (
          <motion.div key="challenge" initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
            <BlindDiscriminantChallenge dark={dark}
              onWrong={()=>{ pi.bumpWrong() }}
              onResult={()=>{
                pi.clearWrong()
                setChallengeDone(true)
              }}/>
            {challengeDone!==null && (
              <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}} style={{marginTop:"1.2rem"}}>
                <SlideVerdict dark={dark}/>
                <LevelBadge dark={dark} label="Δ = b²−4ac: one number, everything"/>
                <Next dark={dark} onClick={next}/>
              </motion.div>
            )}
          </motion.div>
        )}
      </motion.div>
    )}
  </>
}

// One option tile, as a node rather than a component. The three counts are
// argued as pictures, dots against a line, not as digits, and MCQ renders
// whatever node it is handed inside its own lettered button, so the tiles
// keep their meaning inside a standard option row. Called as a function,
// never as <RootCountTile/>: a component declared inside QuadS3 would be a
// new type on every render and would remount the options mid-deal.
function rootCountTile(n, label, col, pal) {
  return (
    <span style={{display:"flex",alignItems:"center",gap:"0.75rem",minWidth:0}}>
      <svg width="62" height="27" viewBox="0 0 70 30" aria-hidden="true"
        style={{flexShrink:0,display:"block"}}>
        <line x1={4} y1={22} x2={66} y2={22} stroke={pal.ink2} strokeWidth={1.5} opacity={0.5}/>
        {n===0 && <circle cx={35} cy={7} r={4.5} fill={col} opacity={0.85}/>}
        {n===1 && <circle cx={35} cy={22} r={5} fill={col}/>}
        {n===2 && <>
          <circle cx={20} cy={22} r={5} fill={col}/>
          <circle cx={50} cy={22} r={5} fill={col}/>
        </>}
      </svg>
      <span style={{minWidth:0}}>{label}</span>
    </span>
  )
}

function QuadS3({next, dark}) {
  const pal = P(dark)
  const [round, setRound] = useState(0)
  // The slide only needs to know which rounds are settled, not what was
  // picked in each: MCQ owns the wrong pick and leaves it on screen to be
  // retried rather than snatching it back on a timer.
  const [solvedR, setSolvedR] = useState({})
  const [done, setDone] = useState(false)
  const topRef = useRef(null)
  const later = useTimers()

  const pi = useCoachCompanion({
    dark,
    hint: "Forget the equation. Look at where the curve sits against that horizontal line.",
    wrongThreshold: 3,
    enabled: !done,
  })

  const W=300, H=150, ox=W/2, oy=H*0.58, sc=24

  function curvePts(a,b,c) {
    const p=[]
    for(let x=-5;x<=5;x+=0.1){
      const y=a*x*x+b*x+c, px=ox+x*sc, py=oy-y*sc*0.36
      if(px>-4&&px<W+4&&py>-4&&py<H+4) p.push(`${px.toFixed(1)},${py.toFixed(1)}`)
    }
    return p.join(" ")
  }

  // 3 rounds: visual count, predict before reveal, counterintuitive case
  // Every round carries its own `eq`, the actual equation, revealed only
  // AFTER the pick so it cannot be used to compute the answer in advance. The
  // Δ value itself appears as a live colour-matched strip pinned under the
  // graph, so "positive Δ, two crossings" is something the reader sees
  // sitting next to the crossings rather than a clause in a sentence they
  // read after answering.
  //
  // The three channels must not all say the same sentence at once. The strip
  // prints Δ and what its sign means, the explanation states what happened
  // geometrically, and Pi says the thing neither of them says: why the count
  // had to be what it is.
  //
  // These rounds go through `MCQ` rather than a bespoke option row with a
  // reveal strip, and the difference is not cosmetic. A bespoke row has no
  // `HintButton`, so its hints have to sit above the options as permanent
  // italic text, readable before committing, which makes a hint free, and it
  // has no `takeaway`, so the point-first layout cannot reach it and what is
  // left is one flat line of prose with Pi talking over the top of it. The
  // hint button, the point-leads layout and the retry-without-losing-your-
  // place behaviour all already live in MCQ. What is genuinely this slide's
  // own, the count argued as a picture of dots against a line rather than as
  // a digit, survives, because MCQ renders whatever node it is handed, and
  // the geometry is written as the explanation with the kit instead of as a
  // paragraph.
  const rounds = [
    {
      eq:"x² − 5x + 4",
      a:1,b:-5,c:4, col:pal.warm,
      disc:9,
      topic:"Count by eye", flavour:"quick",
      title:"How many times does this curve meet the axis?",
      coachTip:"Nothing here needs solving. What is being tested is whether you will trust a picture in front of you more than an equation you have not been given.",
      hint:"Trace the curve left to right with your finger and mark every moment it is exactly on the line. How long it spends above or below the line is not what is being counted.",
      correct:2,
      opts:[{n:0,label:"0"},{n:1,label:"1"},{n:2,label:"2"}],
      takeaway:<>A curve that spends any stretch below the axis has already crossed it twice: once on the way down, once on the way back.</>,
      explanation:<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>The curve arrives above the axis, drops underneath it, and comes back up on the far side.</>,
          <>Nothing can leave the upper side and return without passing through the line twice, which puts the crossings at <strong>x = 1</strong> and <strong>x = 4</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="Notice what you did not do">
          You never solved <strong>x² − 5x + 4 = 0</strong>. The equation appeared under the picture
          only afterwards, to agree with a count you had already made.
        </ExNote>
      </>,
    },
    {
      eq:"x² − 4x + 4",
      a:1,b:-4,c:4, col:pal.sand,
      disc:0,
      topic:"The awkward one", flavour:"predict",
      title:"Its vertex sits exactly on the axis. How many roots?",
      bridge:"One down, and you wrote nothing to get it. This next curve is the one that catches people who count crossings quickly.",
      coachTip:"Your eye is trained to count the places a curve goes through the axis. This one asks whether going through is the only way to meet it.",
      hint:"Find the lowest point of the curve, then find the axis. Now ask whether the curve is anywhere else on that line, to the left or to the right of that point.",
      correct:1,
      opts:[{n:0,label:"0, never touches"},{n:1,label:"1, touches once"},{n:2,label:"2, crosses twice"}],
      takeaway:<>The vertex is the only point that can sit on the axis without the curve passing through, and that is exactly what a single repeated root looks like.</>,
      explanation:<>
        <ExSteps dark={dark} accent={pal.sand} steps={[
          <>The vertex is the one place where the curve stops falling and starts rising again.</>,
          <>Sit that point on the axis and the curve never gets below the line, so the two crossings slide together into <strong>one</strong>, at x = 2.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sand} label="Why it counts as one and not as none">
          The curve does meet the axis, so this is not the empty case; it simply never reaches the
          far side. x² − 4x + 4 is <strong>(x − 2)²</strong>, and the two brackets that normally
          hand you two different roots have collapsed into the same bracket twice.
        </ExNote>
      </>,
    },
    {
      eq:"−x² + 3",
      a:-1,b:0,c:3, col:pal.sage,
      disc:12,
      topic:"Upside down", flavour:"trap",
      title:"This one opens downward. How many roots does it have?",
      bridge:"Two counts in, both straight off the picture. Now I turn one upside down and find out whether your eye stays honest.",
      coachTip:"The shape of this one will answer for you before you have looked at the axis at all. The question is whether the shape has any right to.",
      hint:"Cover the top of the picture with your hand so you cannot see which way the arms point. Count the meetings with the line from whatever is left.",
      correct:2,
      opts:[{n:0,label:"0, opens down, so none"},{n:1,label:"1"},{n:2,label:"2, crosses twice"}],
      takeaway:<>A downward parabola is not a parabola without roots; it is a parabola that meets the axis from the other side.</>,
      // The reason leads, not the comparison. Opening with the two-row
      // contrast leaves the reader to work out for themselves why the rows
      // have to move together, when the answer is a single visible minus
      // sign. Stated first, the rows then read as the same flip twice.
      explanation:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
          color:pal.ink,lineHeight:1.4,marginBottom:"0.6rem"}}>
          Here b is 0, so Δ is nothing but <strong>−4ac</strong>, with a sitting inside it behind a
          minus sign. Turn a over and Δ turns over with it.
        </div>
        <ExFacts dark={dark} accent={pal.sage} items={[
          { term:"a: +1 → −1", does:"Turns the curve over", note:"x² + 3 became −x² + 3, arms up to arms down" },
          { term:"Δ: −12 → +12", does:"Turns the count over too", note:"the same flip, read as crossings: none became two", color:pal.warm },
        ]}/>
        <ExNote dark={dark} accent={pal.sage} label="Why this is the point">
          x² + 3 genuinely does miss the axis, so the instinct is not stupid. It is reading the arms
          when the arms were never the thing deciding. Flipping a took <strong>Δ</strong> from −12
          to +12, which is the exact opposite of what those arms were suggesting.
        </ExNote>
      </>,
    },
  ]

  const cur = rounds[round]
  const curSolved = !!solvedR[round]

  function rootXs(rnd) {
    const {a,b,c,disc} = rnd
    if(disc<0) return []
    const sqD=Math.sqrt(Math.abs(disc))
    return disc===0 ? [ox+(-b/(2*a))*sc]
      : [ox+((-b+sqD)/(2*a))*sc, ox+((-b-sqD)/(2*a))*sc]
  }
  // The root dots and the Δ strip wait for the round to actually be solved,
  // not for any pick. MCQ leaves a wrong pick standing so it can be retried,
  // so painting them on any pick would put the answer on the graph while the
  // question is still open.
  const rXs = curSolved ? rootXs(cur) : []

  function advance() {
    if(round<rounds.length-1){
      setRound(r=>r+1)
      playSound("tick")
      later(()=>topRef.current?.scrollIntoView({behavior:"smooth",block:"nearest"}),80)
    } else setDone(true)
  }

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <div ref={topRef}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} eyebrow="Reading Roots by Eye" eyebrowColor={pal.warm}>
        Look at the curve. How many times does it touch the x-axis?
      </SectionTitle>
    </motion.div>

    {/* Rules 1, 4 and 5. One lead line, and the payoff, Δ with its
        actual value, arrives pinned under the very first graph the moment the
        first answer lands. A paragraph narrating the exercise and promising
        the pattern a name for later holds the payoff back for nothing. */}
    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2}}
      style={{borderLeft:`5px solid ${pal.sage}`,background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        borderRadius:"0 14px 14px 0",padding:"0.9rem 1.1rem",marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
        color:pal.ink,lineHeight:1.5}}>
        Three curves, no algebra. Your eye is enough for all three.
      </div>
    </motion.div>

    {/* A wrong pick does not erase itself after a second, so there is no
        "answered wrongly" state to paint red here. A bar is either settled or
        it is the one the reader is on. */}
    <div style={{display:"flex",gap:"0.4rem",marginBottom:"0.9rem"}}>
      {rounds.map((_,i)=>(
        <div key={i} style={{flex:1,height:4,borderRadius:2,
          background:solvedR[i]?pal.sage:i===round?pal.sand:pal.bdr,
          transition:"background 0.3s"}}/>
      ))}
    </div>

    <motion.div key={round} initial={{opacity:0,x:12}} animate={{opacity:1,x:0}}
      transition={{duration:0.3,type:"spring",stiffness:300}}>

      {/* The round's question lives in the question card of the arena below,
          next to the hint button and the options that answer it, rather than
          as a 1.65rem line of its own up here with the options a long way
          beneath and nothing marking where the reading stops and the test
          starts. What stays above the picture is the one instruction the
          picture needs: look, do not calculate. */}
      {!curSolved && (
        <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:cur.col,
            background:dark?`${cur.col}22`:`${cur.col}12`,border:`1.5px solid ${cur.col}`,
            borderRadius:20,padding:"0.4rem 1rem"}}>
            <motion.span animate={{opacity:[1,0.35,1]}} transition={{duration:1.6,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>👁</motion.span>
            Just look
          </div>
        </div>
      )}

      <div style={{background:dark?"#0e0c08":"#faf7f2",borderRadius:16,
        border:`2px solid ${cur.col}`,padding:"0.8rem",marginBottom:"0.9rem",
        boxShadow:`0 6px 20px ${cur.col}30`}}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block",minHeight:240}}>
          {/* The first round's reveal names the roots ("at x=1 and x=4"), so
              the plot carries the same numbered frame the rest of the module
              uses and those two values are something to read off rather than
              take on trust. */}
          <Axes ox={ox} oy={oy} W={W} H={H} sx={sc} sy={sc*0.36} dark={dark}/>
          <motion.polyline key={round}
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:0.6,ease:"easeOut"}}
            points={curvePts(cur.a,cur.b,cur.c)}
            fill="none" stroke={cur.col} strokeWidth={3} strokeLinecap="round"/>
          {rXs.map((rx,i)=>(
            <motion.circle key={i} cx={rx} cy={oy} r={7}
              fill={cur.disc===0?cur.col:"#fff"} stroke={cur.col} strokeWidth={2.5}
              initial={{scale:0}} animate={{scale:1}}
              transition={{delay:0.3+i*0.1,type:"spring",stiffness:400}}/>
          ))}
        </svg>

        {/* Rules 3 and 4: the equation and its Δ, pinned right under the
            picture they describe, in the same colour as the curve and the
            root dots. Held back until the pick lands so it can never give the
            count away in advance (the beforeEq/afterEq rule from the
            propagation standard). */}
        {curSolved && (
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
            transition={{type:"spring",stiffness:300,damping:22}}
            style={{marginTop:"0.7rem",padding:"0.7rem 0.9rem",borderRadius:12,
              border:`1.5px solid ${cur.col}`,background:dark?`${cur.col}1a`:`${cur.col}10`,
              display:"flex",alignItems:"center",justifyContent:"center",
              gap:"0.6rem",flexWrap:"wrap"}}>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.45rem",fontWeight:700,color:pal.ink}}>
              {cur.eq}
            </span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.15rem",color:pal.ink2}}>Δ =</span>
            <motion.span initial={{scale:1.35}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.6rem",
                fontWeight:800,color:cur.col}}>
              {cur.disc}
            </motion.span>
            <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.15rem",fontWeight:700,color:cur.col}}>
              {cur.disc>0?"positive, so 2 roots":cur.disc===0?"zero, so 1 root":"negative, so 0 roots"}
            </span>
          </motion.div>
        )}
      </div>

      {/* The round's question, its hint, its point and its working, all
          inside the arena every other question in the module uses. Each
          option is a little picture of dots against a line, handed to MCQ as
          a node, so the reader is choosing between three relationships a
          curve can have with the axis rather than between three digits. `key`
          is on the wrapper above, so a new round mounts a fresh MCQ and the
          previous answer does not carry across. */}
      <MCQ dark={dark} accent={cur.col} topic={cur.topic} flavour={cur.flavour}
        bridge={cur.bridge} coachTip={cur.coachTip}
        prompt={cur.title}
        options={cur.opts.map(({n,label})=>rootCountTile(n,label,cur.col,pal))}
        correct={cur.correct}
        hint={cur.hint}
        takeaway={cur.takeaway}
        explanation={cur.explanation}
        onAnswer={(right)=>{ if(right) pi.clearWrong(); else pi.bumpWrong() }}
        onDone={()=>setSolvedR(s=>({...s,[round]:true}))}/>

      {curSolved && (
        <motion.div initial={{opacity:0,y:-4}} animate={{opacity:1,y:0}}
          style={{marginTop:"0.9rem"}}>
          {round<rounds.length-1 ? (
            <motion.button whileTap={{scale:0.97}} whileHover={{y:-2,background:dark?`${cur.col}22`:`${cur.col}14`,boxShadow:`0 4px 14px ${cur.col}40`}} onClick={advance}
              style={{padding:"0.6rem 1.4rem",background:"transparent",
                border:`2px solid ${cur.col}`,borderRadius:9,color:cur.col,
                fontSize:"0.95rem",fontWeight:700,cursor:"pointer"}}>
              Next →
            </motion.button>
          ) : !done && (
            <motion.button whileTap={{scale:0.97}} whileHover={{y:-2,boxShadow:`0 6px 18px ${pal.sage}55`}} onClick={()=>{setDone(true);playSound("discover")}}
              style={{padding:"0.6rem 1.4rem",background:pal.sage,border:"none",
                borderRadius:9,color:"#fff",fontSize:"0.95rem",fontWeight:700,cursor:"pointer"}}>
              See the pattern →
            </motion.button>
          )}
        </motion.div>
      )}
    </motion.div>

    {done && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}>
        {/* Rule 5: four beats, the name, the three cases and the direction
            caveat, need four pieces and not one paragraph carrying all of
            them. A lead line, the formula at hero size, and a card per case
            in the case's own colour, matching the Δ strips the reader just
            watched. */}
        <div style={{padding:"1rem 1.1rem",borderRadius:14,marginBottom:"0.9rem",
          background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.06)",
          border:`1.5px solid ${pal.sand}`}}>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,marginBottom:"0.7rem"}}>
            You classified all three using geometry alone. The pattern has a name.
          </div>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.3rem",
            fontWeight:700,letterSpacing:"-0.02em",color:pal.sandT,lineHeight:1.2,marginBottom:"0.9rem"}}>
            Δ = b²−4ac
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(110px,1fr))",gap:"0.5rem"}}>
            {[
              {sign:"Δ > 0",col:pal.warm,what:"two crossings"},
              {sign:"Δ = 0",col:pal.sand,what:"one tangent touch"},
              {sign:"Δ < 0",col:pal.sage,what:"floats above"},
            ].map(({sign,col,what})=>(
              <div key={sign} style={{borderRadius:12,padding:"0.65rem 0.5rem",textAlign:"center",
                border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,color:col}}>{sign}</div>
                <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.4,marginTop:"0.2rem"}}>{what}</div>
              </div>
            ))}
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",color:pal.ink,fontWeight:700,
            lineHeight:1.45,marginTop:"0.9rem",textAlign:"center"}}>
            Which way it opens doesn't matter.{" "}
            <span style={{color:pal.sandT}}>Only Δ decides.</span>
          </div>
          {/* Rules 1 and 3. The point worth carrying off this slide is WHY
              one number can do this and what it buys: Δ is built from a, b
              and c alone, so it answers "how many solutions" for equations
              that could not be solved by hand at all. That is the reason it
              is worth having, it is not something the three cases say by
              themselves, and without it a strong student has nothing to write
              down beyond the three cases. */}
          <div style={{marginTop:"0.9rem",paddingTop:"0.9rem",borderTop:`1px solid ${pal.sand}55`}}>
            <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
              Δ is assembled out of <b style={{color:pal.warmT}}>a</b>, <b style={{color:pal.sageT}}>b</b>{" "}
              and <b style={{color:pal.sandT}}>c</b> and nothing else, which is why counting the roots
              is <b style={{color:pal.sandT}}>a separate, easier job</b> than finding them.
            </div>
            <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.75,marginTop:"0.55rem"}}>
              So you can answer "does this even have a solution" for an equation with coefficients
              far too ugly to factor, in one subtraction, before committing to any work at all.
            </div>
          </div>
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="Δ: see it before you compute it"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}

function QuadS4({next, dark}) {
  const pal = P(dark)
  const [played, setPlayed] = useState(false)
  // q1Done/q2Done track only whether the reader has moved past each question,
  // not which option they chose or whether it was right. The shared MCQ owns
  // that: it explains either way and the reader taps Continue themselves.
  const [q1Done, setQ1Done] = useState(false)
  const [q2Done, setQ2Done] = useState(false)

  const pi = useCoachCompanion({
    dark,
    hint: "Expand (x−x₁)(x−x₂) on paper yourself. The sum and the product formulas fall straight out of it.",
    wrongThreshold: 3,
    enabled: played,
  })

  // No CoachTakeover popup: this mounts inline where the trigger button sits.
  // It is grounded in a real worked example (x²−5x+6=0, roots 2 and 3) so
  // `live()` below can show a genuine numeric check for whichever option the
  // puck is currently over, instead of four abstract letters with nothing to
  // compute until the very end.
  const [showChallenge, setShowChallenge] = useState(false)
  function launchSumChallenge() { setShowChallenge(true) }
  // Shared between this slide's MCQ and its later TrackChallenge (see MCQ's
  // note on the shared ref pair) so the two questions never echo each other's
  // reaction line.
  const sharedCorrectMsgRef = useRef(-1)
  const sharedWrongMsgRef = useRef(-1)

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{duration:0.4}}>
      <SectionTitle dark={dark} eyebrow="Vieta's Formulas" eyebrowColor={pal.sage}>
        Move the roots. Watch the equation write itself.
      </SectionTitle>
    </motion.div>

    {/* Frame the discovery BEFORE handing over the controls: the tease
        comes first, the instruction to drag comes second, the way a teacher
        sets up an exercise instead of just saying "play". */}
    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.2,duration:0.5}}
      style={{borderLeft:`5px solid ${pal.sage}`,background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        borderRadius:"0 14px 14px 0",padding:"0.9rem 1.1rem",marginBottom:"1rem"}}>
      {/* The claim made here is the reverse of the obvious one, and it
          is both honest and the more surprising of the two: b and c are never
          touched, yet they are already decided the moment the two roots are
          placed. That is what the playground shows. Promising instead that
          "something about the pair refuses to change" while every number on
          screen moves reads as a riddle with no answer. */}
      {/* The promise comes first and the instruction follows it, naming the
          two things that will move on their own. With the tease as the only
          framing, the reader arrives at a four-marker picture with no idea
          what to do or what to watch. */}
      <div style={{fontSize:"1.25rem",color:pal.ink,lineHeight:1.75,fontWeight:500}}>
        You are about to set <strong style={{color:pal.sandT}}>b</strong> and{" "}
        <strong style={{color:pal.ink}}>c</strong> without ever touching them.
      </div>
      <div style={{fontSize:"1.14rem",color:pal.ink2,lineHeight:1.7,marginTop:"0.35rem"}}>
        Drag the two roots anywhere along the x-axis. Two other marks follow them
        on their own: a <b style={{color:pal.sandT}}>dashed line</b> and the point
        where the curve <b style={{color:pal.ink}}>crosses the y-axis</b>. Those two
        are b and c.
      </div>
    </motion.div>

    <VietaPlayground dark={dark} onPlay={()=>{
      if(!played){
        setPlayed(true)
        playSound("discover")
        // Pi names the mechanism rather than repeating the slide's own lead
        // line word for word: a spoken copy of a sentence already on screen
        // adds nothing and talks over the reading of it.
        coachSay("correct","The dashed line tracks the sum of your two roots and the dot tracks their product. b and c are read straight off those two.")
      }
    }}/>

    {played && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        {/* Rules 3 and 5. The expansion IS the proof of Vieta, so it reads as
            the proof: one line of algebra at hero size with the two pieces
            coloured to match the cards they become, the comparison stated
            under it, and the historical note kept to a chip, where an aside
            belongs. As a clause at 1.1rem in the middle of a five line block
            under that aside, the proof is invisible. */}
        <div style={{padding:"1.15rem 1.3rem",borderRadius:16,marginBottom:"0.9rem",
          background:dark?"rgba(168,137,62,0.12)":"rgba(168,137,62,0.07)",
          border:`2px solid ${pal.sand}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.8rem"}}>
            Two roots, and the whole equation was already decided. It falls out of{" "}
            <span style={{color:pal.sandT}}>one multiplication</span>.
          </div>
          <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",
            fontSize:"clamp(1.4rem, 5.5vw, 2rem)",fontWeight:700,letterSpacing:"-0.015em",
            color:pal.ink,lineHeight:1.35,marginBottom:"0.75rem"}}>
            (x − x₁)(x − x₂) = x² <span style={{color:pal.sageT}}>− (x₁+x₂)</span>x{" "}
            <span style={{color:pal.warmT}}>+ x₁x₂</span>
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
            Line that up against <b>x² + bx + c</b> term by term. The x-coefficient has to be{" "}
            <b style={{color:pal.sageT}}>−(x₁+x₂)</b> and the constant has to be{" "}
            <b style={{color:pal.warmT}}>x₁x₂</b>, because two polynomials that agree everywhere agree
            coefficient by coefficient. There is nothing left to prove.
          </div>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.45rem",marginTop:"0.75rem",
            padding:"0.3rem 0.8rem",borderRadius:999,border:`1.5px solid ${pal.sand}`,
            background:dark?`${pal.sand}1c`:`${pal.sand}12`}}>
            <span style={{fontSize:"1.05rem"}}>📜</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",fontWeight:700,color:pal.sandT}}>
              Vieta saw this in 1591
            </span>
          </div>
        </div>

        {/* Two formula cards */}
        <div style={{display:"flex",gap:"0.8rem",marginBottom:"1rem"}}>
          {[
            {title:"➕ Sum of roots",formula:"x₁+x₂ = −b/a",col:pal.sage,
             why:"the x term of the expansion is −(x₁+x₂)"},
            {title:"✖️ Product of roots",formula:"x₁·x₂ = c/a",col:pal.warm,
             why:"the constant term of the expansion is x₁x₂"},
          ].map(({title,formula,col,why},i)=>(
            <motion.div key={i} initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}
              whileHover={{y:-3,boxShadow:`0 8px 22px ${col}35`}}
              transition={{delay:0.2+i*0.15}}
              style={{flex:1,background:dark?`${col}18`:`${col}0d`,
                border:`2px solid ${col}`,borderRadius:14,padding:"1rem",textAlign:"center",
                boxShadow:`0 3px 14px ${col}22`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.02rem",color:col,
                textTransform:"uppercase",letterSpacing:"0.1em",fontWeight:800,marginBottom:"0.6rem"}}>
                {title}
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:700,
                color:pal.ink,marginBottom:"0.5rem",lineHeight:1.2}}>
                {formula}
              </div>
              <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.55}}>{why}</div>
            </motion.div>
          ))}
        </div>

        {/* Rule 1 asks every load-bearing idea for a line on when to reach
            for it, and proving the two formulas and moving straight to a
            question gives Vieta none. These are the four things the pair
            actually buys, and the third is exactly what the question below
            asks, so that question does not arrive out of nowhere
            (rule 2). */}
        <div style={{borderRadius:16,padding:"1.15rem 1.3rem",marginBottom:"1rem",
          border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
            letterSpacing:"0.14em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.35rem"}}>
            What this pair is actually for
          </div>
          {/* Four cards, and in each one the worked example is lifted out of
              the sentence and set as arithmetic that can be followed line by
              line. The prose underneath is one line, because the calculation
              has already said the rest. Four stacked paragraphs instead make
              every job look the same and bury each example inside prose,
              which is a lot of text to read with nothing to look at. */}
          <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.7,marginBottom:"0.9rem"}}>
            Four jobs it does for you, one worked example each.
          </div>
          {(() => {
            const strip = {
              fontFamily:"'DM Mono',monospace", fontSize:"1.12rem", color:pal.ink,
              lineHeight:1.95, textAlign:"center", borderRadius:10, padding:"0.65rem 0.55rem",
              background: dark ? "rgba(0,0,0,0.28)" : "rgba(26,24,20,0.04)",
            }
            const arrow = <div style={{fontSize:"1.05rem",color:pal.ink2,lineHeight:1.1,margin:"0.15rem 0"}}>↓</div>
            const Chip = ({c,children}) => (
              <span style={{display:"inline-block",margin:"0.15rem 0.18rem",padding:"0.16rem 0.62rem",
                borderRadius:999,border:`1.5px solid ${c}`,color:c,fontWeight:700,
                background:dark?`${c}18`:`${c}0d`,whiteSpace:"nowrap"}}>{children}</span>
            )
            const ITEMS = [
              { icon:"✅", head:"Check a factorisation in two seconds",
                calc:<>
                  <div>x² − 5x + 6 <span style={{color:pal.ink2}}>=?</span> (x−2)(x−3)</div>
                  {arrow}
                  <div>
                    <Chip c={pal.sageT}>2 + 3 = 5 ✓</Chip>
                    <Chip c={pal.warmT}>2 · 3 = 6 ✓</Chip>
                  </div>
                </>,
                note:"Both match the equation, so the factorisation is right. Nothing was expanded." },

              { icon:"🧱", head:"Build an equation from the roots you want",
                calc:<>
                  <div><span style={{color:pal.ink2}}>want roots</span> 4 <span style={{color:pal.ink2}}>and</span> −7</div>
                  {arrow}
                  <div>
                    <Chip c={pal.sageT}>sum = −3</Chip>
                    <Chip c={pal.warmT}>product = −28</Chip>
                  </div>
                  {arrow}
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:800}}>
                    x² + 3x − 28
                  </div>
                </>,
                note:"The sum enters with its sign flipped, the product as it stands. No solving involved." },

              // The question immediately below asks for x₁²+x₂², which needs
              // the identity (x₁+x₂)² = x₁²+2x₁x₂+x₂². Keeping that identity
              // inside the question's own hint asks a reader who never opens
              // the hint for something the module has never shown, so it sits
              // on screen before the question, with the rearrangement spelled
              // out.
              { icon:"🎯", head:"Answer about the roots without finding them",
                calc:<>
                  <div>(x₁+x₂)² = x₁² <span style={{color:pal.sandT,fontWeight:700}}>+ 2x₁x₂</span> + x₂²</div>
                  <div style={{fontSize:"1.02rem",color:pal.sandT,lineHeight:1.35}}>one product term too many</div>
                  {arrow}
                  <div style={{fontWeight:700}}>x₁² + x₂² = (x₁+x₂)² <span style={{color:pal.sandT}}>− 2x₁x₂</span></div>
                </>,
                note:"Anything symmetric in the two roots rebuilds from the sum and the product alone." },

              { icon:"🔎", head:"Recover the second root from the first",
                calc:<>
                  <div>
                    <Chip c={pal.warmT}>x₁ = 2</Chip>
                    <span style={{color:pal.ink2}}>and</span>
                    <Chip c={pal.sageT}>sum = 5</Chip>
                  </div>
                  {arrow}
                  <div style={{fontWeight:700}}>x₂ = 5 − 2 = 3</div>
                </>,
                note:"One subtraction. This is how you finish a cubic once one obvious root shows up." },
            ]
            return (
              <div style={{display:"grid",gap:"0.75rem",
                gridTemplateColumns:"repeat(auto-fit,minmax(272px,1fr))"}}>
                {ITEMS.map(({icon,head,calc,note},i)=>(
                  <motion.div key={i} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
                    transition={{delay:0.12+i*0.09,type:"spring",stiffness:250,damping:22}}
                    whileHover={{y:-2,boxShadow:dark?`0 8px 20px ${pal.sage}22`:"0 8px 20px rgba(0,0,0,0.07)"}}
                    style={{borderRadius:15,padding:"1rem 1.05rem 0.9rem",
                      border:`1.5px solid ${pal.sage}55`,
                      background: dark ? "rgba(255,255,255,0.035)" : "#ffffff",
                      boxShadow: dark ? "none" : "0 2px 10px rgba(0,0,0,0.045)",
                      display:"flex",flexDirection:"column",gap:"0.55rem"}}>
                    <div style={{display:"flex",gap:"0.55rem",alignItems:"flex-start"}}>
                      <span style={{fontSize:"1.45rem",lineHeight:1.2,flexShrink:0}}>{icon}</span>
                      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
                        color:pal.ink,lineHeight:1.3}}>{head}</div>
                    </div>
                    <div style={strip}>{calc}</div>
                    <div style={{marginTop:"auto",fontSize:"1.16rem",color:pal.ink2,lineHeight:1.62}}>{note}</div>
                  </motion.div>
                ))}
              </div>
            )
          })()}
        </div>

        {/* Challenge: the same shared MCQ every other question in this
            module uses, rather than a raw button list with an inline reveal
            box and no Continue step. It stays mounted permanently and
            everything after it appends below, because a step that is REPLACED
            the instant it is answered leaves no time to read it. */}
        <div style={{padding:"1.1rem 1.2rem",borderRadius:14,marginBottom:"0.8rem",
          background:dark?"rgba(168,137,62,0.08)":"rgba(168,137,62,0.05)",
          border:`1.5px solid ${pal.sand}`,boxShadow:`0 3px 14px ${pal.sand}20`}}>
          <MCQ dark={dark} accent={pal.sand}
            topic="Symmetric in the roots" flavour="prove"
            bridge="I claimed you can answer questions about the roots without ever finding them. Fair enough, here is one. Prove me right."
            coachTip="The trap is treating (x₁+x₂)² as x₁²+x₂². Expand it and a middle term appears, built out of the other quantity on the chips above."
            prompt={<>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",fontWeight:800,
                color:pal.sandT,lineHeight:1.2,marginBottom:"0.5rem"}}>x² − 5x + 6 = 0</div>
              <div style={{display:"flex",flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.6rem"}}>
                {[{t:"x₁ + x₂ = 5",c:pal.sage},{t:"x₁ · x₂ = 6",c:pal.warm}].map(({t,c})=>(
                  <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.1rem",
                    fontWeight:800,color:c,padding:"0.3rem 0.8rem",borderRadius:999,
                    border:`2px solid ${c}`,background:dark?`${c}16`:`${c}0b`}}>{t}</span>
                ))}
              </div>
              <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
                Find <strong style={{color:pal.warmT}}>x₁² + x₂²</strong> without ever finding x₁ or x₂.
              </div>
            </>}
            options={["25","13","11","36"]}
            correct={1}
            hint="You are handed the sum, so try squaring it and see what comes out. Compare that expansion with what you actually want, and name the piece that is in the way."
            takeaway={<>Any expression symmetric in the two roots can be rebuilt from the sum and the product, so Vieta answers a whole family of questions, not just these two.</>}
            explanation={<>
              <ExFormula dark={dark} accent={pal.sand} formula="x₁² + x₂² = (x₁+x₂)² − 2x₁x₂"
                caption={<>25 − 12 = <strong>13</strong>, and neither root was ever needed.</>}/>
              <ExNote dark={dark} accent={pal.sand} label="Why this is the point">
                The sum and the product are the only two things Vieta hands you, and this identity
                turns them into a quantity that <strong>looks like it needs the roots</strong> but
                does not. That trade is the whole technique.
              </ExNote>
            </>}
            onAnswer={(right)=>{ if(!right){ pi.bumpWrong() } }}
            onDone={()=>{
              setQ1Done(true)
              pi.clearWrong()
            }}
            correctMsgRef={sharedCorrectMsgRef} wrongMsgRef={sharedWrongMsgRef}
          />
        </div>
        {q1Done && (
          !showChallenge ? (
            <motion.button key="trigger" initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
              whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={launchSumChallenge}
              style={{width:"100%",padding:"0.85rem",background:pal.sand,border:"none",
                borderRadius:12,color:"#fff",fontSize:"1rem",fontWeight:700,cursor:"pointer"}}>
              Pi has one more question →
            </motion.button>
          ) : (
            <motion.div key="challenge" initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
              {/* Dividing through by a is a step of its own here, and in the
                  hint as well. "Compare with ax²+bx+c: the x-coefficient is
                  b/a" is not true as written, because the x-coefficient of
                  ax²+bx+c is b and only becomes b/a after that division, and
                  that division is the entire reason this question's answer
                  has an a in it. The prompt also names what the reader is
                  handed rather than opening on a missing graph (teaching rule
                  10). */}
              <TrackChallenge dark={dark} accent={pal.sand} topic="The sum formula" flavour="last"
                bridge="The numbers already check out: roots 2 and 3, sum 5. A formula has to hold for every pair of roots at once, which is a much stronger claim than one example passing."
                coachTip="Dividing by a settles the denominator. The sign on top comes from multiplying the two brackets out and reading the coefficient of x."
                takeaway={<>The minus in −b/a is not a convention to memorise: it comes from the expansion putting −(x₁+x₂) where b sits.</>}
                prompt={<>For <strong>x²−5x+6=0</strong> the roots are 2 and 3, so x₁+x₂ = 5. Which formula for <strong style={{color:pal.sageT}}>x₁+x₂</strong> is the one that works for every quadratic?</>}
                options={["b/a","−b/a","c/a","−c/a"]} trueIndex={1}
                hint="Expanding (x−x₁)(x−x₂) gives you a polynomial whose x² coefficient is 1, so before you can compare anything you have to make ax²+bx+c monic too. Divide it through by a and see what sits in front of x."
                explain={<>
                  <ExSteps dark={dark} accent={pal.sand} steps={[
                    <>The expansion (x−x₁)(x−x₂) = x² <strong>−(x₁+x₂)</strong>x + x₁x₂ starts with a bare x², so it can only be compared with something that also does.</>,
                    <>Divide the equation by a first: ax²+bx+c = 0 becomes x² + <strong>(b/a)</strong>x + c/a = 0. This is the step that puts the a into the answer.</>,
                    <>Now the two x-coefficients must agree: −(x₁+x₂) = b/a, so x₁+x₂ = <strong>−b/a</strong>.</>,
                  ]}/>
                </>}
                onWrong={()=>{ pi.bumpWrong() }}
                onResult={()=>{
                  setQ2Done(true)
                  pi.clearWrong()
                }}
                correctMsgRef={sharedCorrectMsgRef} wrongMsgRef={sharedWrongMsgRef}/>
              {q2Done && (
                <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}} style={{marginTop:"1.2rem"}}>
                  <SlideVerdict dark={dark}/>
                  <LevelBadge dark={dark} label="Vieta: sum=−b/a, product=c/a"/>
                  <Next dark={dark} onClick={next}/>
                </motion.div>
              )}
            </motion.div>
          )
        )}
      </motion.div>
    )}

    {!played && (
      <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:2}}
        style={{textAlign:"center"}}>
        <div style={{fontSize:"1.15rem",color:pal.ink2,fontStyle:"italic",marginBottom:"0.6rem"}}>
          Drag the roots. The equation keeps up on its own
        </div>
        <motion.button whileTap={{scale:0.96}}
          initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:3,type:"spring",stiffness:200}}
          whileHover={{y:-3,boxShadow:`0 6px 20px rgba(200,96,42,0.3)`}}
          onClick={()=>{setPlayed(true);playSound("discover");coachSay("correct","Hold onto that instinct. It's about to get a name.")}}
          style={{padding:"0.65rem 1.4rem",background:pal.warm,border:"none",
            borderRadius:10,color:"#fff",fontSize:"0.95rem",fontWeight:700,
            cursor:"pointer",letterSpacing:"0.01em"}}>
          I've noticed the pattern →
        </motion.button>
      </motion.div>
    )}
  </>
}

function QuadS5({next, dark}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const [phase, setPhase] = useState(0)
  // phase 0: the key idea, what number completes x²+6x?
  // phase 1: now use it, x²+6x+5=0, where do you go from here?
  // phase 2: the insight generalizes
  const [ideaAns, setIdeaAns] = useState(null)
  const [useAns, setUseAns]   = useState(null)
  const [genAns, setGenAns]   = useState(null)
  // Phase 2 is SquarePlayground, where the hole turns out to be (b/2)² by
  // finding where the last piece fits, followed by a beat-by-beat replay of
  // the same idea in algebra: one small reveal at a time, each with a light
  // predict-then-confirm chip choice, rather than a static list of equation
  // and caption rows to read through.
  const [squareDone, setSquareDone] = useState(false)
  const [beat, setBeat]             = useState(0)
  const [beatChoice, setBeatChoice] = useState(null)
  const [beatsDone, setBeatsDone]   = useState(false)
  // Six deferred `setState`s live on this slide: the two phase advances, the
  // three undo-a-wrong-pick clears, and the beat chip's. They all go through
  // `later`, one hook for the whole slide, because a bare `setTimeout` fires
  // into a tree that is gone if the reader leaves inside the delay, and the
  // alternative is six refs and six cleanup effects kept in step by hand.
  const later = useTimers()

  const ideaOk = ideaAns === 2   // (6/2)² = 9, index 2 in the [6,36,9,12] options below
  const useOk  = useAns  === 0   // recognize it becomes (x+3)²=4
  const genOk  = genAns  === 0   // (b/2)²

  const SQUARE_BEATS = [
    {
      eq: "x² + 6x + 5 = 0",
      prompt: "This is exactly the square you just built, with a +5 sitting in the way of it.",
    },
    {
      beforeEq: "x² + 6x + 5 = 0",
      eq: "x² + 6x = −5",
      prompt: "Move the 5 to the other side. What does the left side look like now?",
      options: [
        {label:"x² + 6x", right:true},
        {label:"x² + 6x + 5", right:false},
        {label:"x² − 6x", right:false},
      ],
      why: "Subtract 5 from both sides. The left is bare now: exactly the shape you just fit pieces into.",
    },
    {
      beforeEq: "x² + 6x = −5",
      eq: "x² + 6x + 9 = 4",
      // The prompt must not state the answer it is about to offer: naming the
      // missing piece as (3)² = 9 and then listing 9, 6 and 3 as options
      // leaves the reader nothing to decide.
      prompt: "The square you built was one tile short. What has to be added to BOTH sides here to finish it?",
      options: [
        {label:"9", right:true},
        {label:"6", right:false},
        {label:"3", right:false},
      ],
      why: "Add 9, the exact piece you placed a moment ago. Left becomes a perfect square, right becomes −5+9 = 4.",
    },
    {
      beforeEq: "x² + 6x + 9 = 4",
      eq: "(x + 3)² = 4",
      prompt: "The left side is a real square now, because you built it into one. What does it factor to?",
      options: [
        {label:"(x + 3)²", right:true},
        {label:"(x + 9)²", right:false},
        {label:"(x − 3)²", right:false},
      ],
      why: "x²+6x+9 is exactly (x+3)², and that's the whole reason 9 was the piece that belonged there.",
    },
    {
      beforeEq: "(x + 3)² = 4",
      eq: "x = −3 ± 2",
      prompt: "Square root both sides: x+3 = ±2. So x =",
      options: [
        {label:"−3 ± 2", right:true},
        {label:"3 ± 2", right:false},
        {label:"−3 ± 4", right:false},
      ],
      why: "x+3=±2 → x=−3±2 → x=−1 or x=−5. The ± exists because squaring erases a sign.",
    },
  ]
  const curBeat = SQUARE_BEATS[beat]
  const beatAnswered = beatChoice!==null && (!curBeat.options || curBeat.options[beatChoice].right)
  const beatDisplayEq = beatAnswered ? curBeat.eq : (curBeat.beforeEq || curBeat.eq)

  const pi = useCoachCompanion({
    dark,
    hint: "Halve the x-coefficient, then square it. That number completes the square, always.",
    wrongThreshold: 3,
    enabled: true,
  })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} eyebrow="Completing the Square" eyebrowColor={pal.warm}>
        One missing number turns a quadratic into a square.
      </SectionTitle>
    </motion.div>

    {/* Rule 5: three beats, what a perfect square is, what an
        almost-perfect one is, and what the method does about it, get a lead
        line and a card each rather than one paragraph carrying all three.
        Nothing is cut. */}
    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.15}}
      style={{marginBottom:"1.1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
        color:pal.ink,lineHeight:1.5,marginBottom:"0.7rem"}}>
        The whole method is one move: find the missing number.
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:"0.6rem"}}>
        {[
          {tag:"a perfect square",col:pal.warm,body:<>(x+3)² = x²+6x+<strong>9</strong></>},
          {tag:"almost one",col:pal.sage,body:<>x²+6x+<strong>?</strong>, missing a single number</>},
        ].map(({tag,col,body})=>(
          <div key={tag} style={{borderRadius:12,padding:"0.75rem 0.9rem",
            border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:col,marginBottom:"0.3rem"}}>{tag}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.25rem",color:pal.ink,lineHeight:1.45}}>{body}</div>
          </div>
        ))}
      </div>
    </motion.div>

    {/* ── Phase 0: THE KEY IDEA ── */}
    {phase >= 0 && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>

        {/* Visual: the gap */}
        <div style={{padding:"1rem 1.2rem",borderRadius:16,marginBottom:"1rem",
          background:dark?"#1a1510":"#faf7f2",border:`2px solid ${pal.bdr}`}}>
          {/* Rule 2: this is the object the whole slide is about, so it is
              at hero size (2.3rem) with the blank as a big dashed slot that
              springs when it fills, not a 1.3rem line. */}
          <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:"0.7rem",
            flexWrap:"wrap",fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:700,
            letterSpacing:"-0.02em",marginBottom:"0.9rem"}}>
            <span style={{color:pal.ink}}>x² + 6x + </span>
            <motion.span key={ideaOk?"filled":"blank"}
              initial={ideaOk?{scale:1.35}:{scale:1}} animate={{scale:1}}
              transition={{type:"spring",stiffness:420,damping:17}}
              style={{display:"inline-flex",alignItems:"center",justifyContent:"center",
                width:58,height:58,borderRadius:12,
                border:`3px dashed ${pal.warm}`,
                color:ideaOk?pal.warmT:pal.ink2,fontWeight:800,
                background:ideaOk?dark?"rgba(200,96,42,0.15)":"rgba(200,96,42,0.08)":"transparent",
                fontSize:"2.1rem"}}>
              {ideaOk?"9":"?"}
            </motion.span>
            <span style={{color:pal.ink2,fontSize:"1.7rem",fontWeight:600}}>= (x+3)²</span>
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
            {/* The question right below is about THIS box, and both the
                box and this sentence wait on that answer. Two things go wrong
                otherwise: the reveal fires on a question about a different
                expression, and a sentence that states the missing piece
                unconditionally spoils the box's own dashed "?" from directly
                underneath it.*/}
            {!ideaOk ? (
              <>(x+<em>k</em>)² always gives a middle term of 2<em>k</em>·x.
                Here the middle term is 6x, so what's <em>k</em>? And once you
                have k, what does that make the missing piece?</>
            ) : (
              /* One route, stated once: as a fact and again as its own
                 derivation is the same thing twice. */
              <>The middle term of (x+<em>k</em>)² is always 2<em>k</em>·x, so <em>k</em> is half
                of whatever sits in front of x. Half of 6 is 3, and the piece that finishes the
                square is <strong style={{color:pal.warmT}}>3²</strong> ={" "}
                <strong style={{color:pal.sageT}}>9</strong>. It was never going to be anything else.</>
            )}
          </div>
        </div>

        {/* No line under this question performs the answer. "Half of 6 is
            3. Square that." is the whole calculation, one centimetre above
            four options one of which is 9. The card above already hands the
            reader the move they need (2k·x is the middle term), so the
            working is theirs to do. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",color:pal.ink,
          fontWeight:700,marginBottom:"0.7rem",lineHeight:1.45}}>
          What fills the blank above?
        </div>

        {[6,36,9,12].map((opt,i)=>{
          const right=i===2, sel=ideaAns===i
          return <motion.button key={opt} whileTap={{scale:0.97}} whileHover={ideaAns!==null?{}:{x:4}}
            onClick={()=>{
              if(ideaAns!==null) return
              setIdeaAns(i)
              tally.mark("idea", right)
              if(right){pi.clearWrong();playSound("discover");coachSay("correct","Half of b, squared. That works every single time.");
                later(()=>setPhase(1),1100)}
              else{pi.bumpWrong();playSound("wrong");coachSay("challenge","Take half of 6, then square that. That's your number.");
                later(()=>setIdeaAns(null),900)}
            }}
            style={{display:"block",width:"100%",padding:"0.75rem 1rem",marginBottom:"0.4rem",
              borderRadius:10,border:"none",textAlign:"left",transition:"background 0.15s",
              cursor:ideaAns!==null?"default":"pointer",
              fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:sel?700:400,
              background:sel?(right?pal.sage:"#A32D2D"):dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)",
              color:sel?"#fff":pal.ink}}>
            {opt}
          </motion.button>
        })}
      </motion.div>
    )}

    {/* ── Phase 1: NOW USE IT ── */}
    {phase >= 1 && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}>

        <div style={{padding:"0.8rem 1rem",borderRadius:12,marginBottom:"0.9rem",
          background:"rgba(45,90,78,0.12)",border:`2px solid ${pal.sage}`,
          fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
          {/* The recap names the number the reader actually just found
              (6x → 9), not some other worked example. */}
          ✓ (half of 6)² = 3² = <strong style={{color:pal.sageT}}>9</strong>.
          One rule: <strong>take half the x-coefficient, square it.</strong>
        </div>

        {/* The equation, Rule 2: hero size, it is what the phase is about */}
        <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.4rem",
          color:pal.ink,fontWeight:700,letterSpacing:"-0.02em",margin:"0.9rem 0 0.5rem"}}>
          x² + 6x + <span style={{color:pal.sandT}}>5</span> = 0
        </div>
        <div style={{textAlign:"center",fontSize:"1.2rem",color:pal.ink,marginBottom:"0.9rem",
          fontFamily:"'Fraunces',serif",fontWeight:600,lineHeight:1.45}}>
          You know x²+6x+9 = (x+3)². How does that help here?
        </div>

        {[
          "Add 9 to both sides: x²+6x+9 = 4 → (x+3)² = 4 → x=−1 or x=−5",
          "Subtract 9 from both sides to isolate x",
          "Factor the 5 directly without touching the 9",
        ].map((opt,i)=>{
          const right=i===0, sel=useAns===i
          return <motion.button key={i} whileTap={{scale:0.97}} whileHover={useAns!==null?{}:{y:-2,borderColor:pal.warm}}
            onClick={()=>{
              if(useAns!==null) return
              setUseAns(i)
              tally.mark("order", right)
              if(right){pi.clearWrong();playSound("discover");coachSay("correct","That's the order: constant out of the way first, then the square.");
                later(()=>setPhase(2),1100)}
              else{pi.bumpWrong();playSound("wrong");coachSay("challenge","Move the constant over first; the square only works once it's alone.");
                later(()=>setUseAns(null),900)}
            }}
            style={{display:"block",width:"100%",padding:"0.85rem 1rem",marginBottom:"0.5rem",
              borderRadius:12,border:`1.5px solid ${sel?(right?pal.sage:"#A32D2D"):pal.bdr}`,
              textAlign:"left",fontSize:"1.15rem",cursor:useAns!==null?"default":"pointer",
              fontWeight:sel?600:400,lineHeight:1.55,
              background:sel?(right?"rgba(45,90,78,0.15)":"rgba(163,45,45,0.12)"):dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
              color:sel?(right?pal.sageT:"#A32D2D"):pal.ink}}>
            {opt}
          </motion.button>
        })}
      </motion.div>
    )}

    {/* ── Phase 2: FEEL IT WITH YOUR HANDS, THEN NAME IT ──
        Build the square (SquarePlayground) and discover the hole is (b/2)²
        by finding where the last piece fits, then replay the exact same move
        in algebra, one small beat at a time, tapped through rather than read
        as a static list of equation and caption rows. */}
    {phase >= 2 && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}>

        {!squareDone && (
          <>
            {/* Rule 1: one question, one pill, and a small parenthetical for
                the decoy piece, which is a real mechanic and so stays. Three
                lines of stage directions say less. */}
            <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.45rem",
              color:pal.ink,fontWeight:700,lineHeight:1.4,marginBottom:"0.55rem"}}>
              One slot stays empty. What belongs there?
            </div>
            <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
              <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
                fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
                background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
                borderRadius:20,padding:"0.4rem 1rem"}}>
                <motion.span animate={{y:[0,-4,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
                  style={{display:"inline-block"}}>🧩</motion.span>
                Drag the pieces in
              </div>
            </div>
            <div style={{textAlign:"center",fontSize:"1.15rem",color:pal.ink2,marginBottom:"0.8rem",lineHeight:1.6}}>
              (each piece is labelled with its real size, and one of them fits nowhere)
            </div>
            <div style={{background:dark?"#14110d":"#faf7f2",borderRadius:18,
              border:`2px solid ${pal.bdr}`,padding:"1rem",marginBottom:"0.5rem",
              boxShadow:dark?"0 6px 24px rgba(0,0,0,0.35)":"0 6px 24px rgba(0,0,0,0.07)"}}>
              <SquarePlayground dark={dark} onComplete={()=>{
                setSquareDone(true)
                coachSay("correct","Now the same thing in algebra, one line at a time.")
              }}/>
            </div>
          </>
        )}

        {squareDone && !beatsDone && (
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
            <div style={{display:"flex",gap:"0.3rem",justifyContent:"center",marginBottom:"0.7rem"}}>
              {SQUARE_BEATS.map((_,i)=>(
                <div key={i} style={{width:i===beat?20:7,height:7,borderRadius:4,
                  background:i<beat?pal.sage:i===beat?pal.warm:pal.bdr,transition:"all 0.25s"}}/>
              ))}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:700,color:pal.ink2,
              textAlign:"center",marginBottom:"0.5rem",letterSpacing:"0.05em",textTransform:"uppercase"}}>
              the same move, now in algebra
            </div>

            <motion.div key={beat} initial={{opacity:0,x:14}} animate={{opacity:1,x:0}}
              transition={{type:"spring",stiffness:300}}
              style={{background:dark?"rgba(200,96,42,0.08)":"rgba(200,96,42,0.05)",
                border:`2px solid ${pal.warm}`,borderRadius:16,padding:"1.1rem 1.2rem"}}>

              {/* Rule 2: the line of algebra IS the beat, so it carries hero
                  size and springs on every reveal. */}
              <motion.div key={beatDisplayEq} initial={{scale:1.12,opacity:0.6}} animate={{scale:1,opacity:1}}
                transition={{type:"spring",stiffness:400,damping:20}}
                style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"2.3rem",
                  letterSpacing:"-0.02em",color:pal.warmT,fontWeight:700,marginBottom:"0.7rem",lineHeight:1.25}}>
                {beatDisplayEq}
              </motion.div>

              {!beatAnswered ? (
                curBeat.options ? (
                  <>
                    <div style={{fontSize:"1.2rem",color:pal.ink,textAlign:"center",marginBottom:"0.8rem",lineHeight:1.6}}>
                      {curBeat.prompt}
                    </div>
                    <div style={{display:"flex",gap:"0.5rem",justifyContent:"center",flexWrap:"wrap"}}>
                      {curBeat.options.map((opt,i)=>{
                        const sel = beatChoice===i
                        return (
                          <motion.button key={i} whileTap={{scale:0.94}} whileHover={{y:-2}}
                            onClick={()=>{
                              setBeatChoice(i)
                              tally.mark("beat"+beat, !!opt.right)
                              if(opt.right){ pi.clearWrong(); playSound("discover") }
                              else {
                                pi.bumpWrong()
                                playSound("wrong")
                                coachSay("challenge","Read the line above again. It already tells you.")
                                later(()=>setBeatChoice(null),800)
                              }
                            }}
                            style={{padding:"0.6rem 1.1rem",borderRadius:999,cursor:"pointer",
                              border:`1.5px solid ${sel?"#A32D2D":pal.bdr}`,fontFamily:"'DM Mono',monospace",
                              fontSize:"1.15rem",fontWeight:700,
                              background:sel?"rgba(163,45,45,0.12)":dark?"rgba(255,255,255,0.05)":"#fff",
                              color:sel?"#A32D2D":pal.ink}}>
                            {opt.label}
                          </motion.button>
                        )
                      })}
                    </div>
                  </>
                ) : (
                  <div style={{textAlign:"center"}}>
                    <div style={{fontSize:"1.2rem",color:pal.ink,marginBottom:"0.9rem",lineHeight:1.6}}>
                      {curBeat.prompt}
                    </div>
                    <motion.button whileTap={{scale:0.95}} whileHover={{y:-2}}
                      onClick={()=>{setBeatChoice(0);playSound("tick")}}
                      style={{padding:"0.6rem 1.4rem",borderRadius:999,border:"none",
                        background:pal.warm,color:"#fff",fontWeight:700,cursor:"pointer"}}>
                      Got it →
                    </motion.button>
                  </div>
                )
              ) : (
                <motion.div initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}>
                  <div style={{display:"flex",gap:"0.5rem",alignItems:"flex-start",
                    padding:"0.7rem 0.9rem",borderRadius:10,marginBottom:"0.8rem",
                    background:"rgba(45,90,78,0.12)",border:`1.5px solid ${pal.sage}`}}>
                    <span style={{fontSize:"1.1rem"}}>✓</span>
                    <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6}}>
                      {curBeat.why || "Onward."}
                    </div>
                  </div>
                  <div style={{textAlign:"center"}}>
                    <motion.button whileTap={{scale:0.95}} whileHover={{y:-2}}
                      onClick={()=>{
                        if(beat<SQUARE_BEATS.length-1){ setBeat(b=>b+1); setBeatChoice(null) }
                        else { setBeatsDone(true); playSound("discover") }
                      }}
                      style={{padding:"0.55rem 1.3rem",borderRadius:999,
                        border:`1.5px solid ${pal.warm}`,background:"transparent",
                        color:pal.warmT,fontWeight:700,cursor:"pointer"}}>
                      {beat<SQUARE_BEATS.length-1?"Next →":"See the pattern →"}
                    </motion.button>
                  </div>
                </motion.div>
              )}
            </motion.div>
          </motion.div>
        )}

        {beatsDone && (
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
            {/* Rule 2: the answer the whole slide works toward, at the size
                it deserves, with the sentence under it. */}
            <div style={{padding:"1rem",borderRadius:12,margin:"0.9rem 0",
              background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
              border:`1.5px solid ${pal.sage}`,textAlign:"center"}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.3rem",fontWeight:700,
                letterSpacing:"-0.02em",color:pal.sageT,lineHeight:1.2}}>
                x = −1 or x = −5
              </div>
              <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.6,marginTop:"0.4rem"}}>
                and it came out of the exact square you placed with your hands a minute ago.
              </div>
            </div>

            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",color:pal.ink,
              fontWeight:700,marginBottom:"0.5rem",lineHeight:1.45}}>
              For any x²+bx, the completing number is always:
            </div>

            {["(b/2)²","b²","(b/4)²","2b"].map((opt,i)=>{
              const right=i===0, sel=genAns===i
              return <motion.button key={i} whileTap={{scale:0.97}} whileHover={genAns!==null?{}:{x:4}}
                onClick={()=>{
                  if(genAns!==null) return
                  setGenAns(i)
                  tally.mark("general", right)
                  if(right){pi.clearWrong();playSound("discover");coachSay("correct","Every time, no exceptions. That's the whole trick, right there.")}
                  else{pi.bumpWrong();playSound("wrong");coachSay("challenge","Half of b, then square it. That's the piece you're missing.");
                    later(()=>setGenAns(null),900)}
                }}
                style={{display:"block",width:"100%",padding:"0.75rem 1rem",marginBottom:"0.4rem",
                  borderRadius:10,border:"none",textAlign:"left",transition:"background 0.15s",
                  cursor:genAns!==null?"default":"pointer",
                  fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:sel?700:400,
                  background:sel?(right?pal.sage:"#A32D2D"):dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)",
                  color:sel?"#fff":pal.ink}}>
                {opt}
              </motion.button>
            })}

            {genOk && (
              <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}>
                {/* Rule 1: hero size, what the rule MEANS stated plainly, and
                    a line on when to reach for it, which for completing the
                    square is far more than solving equations. The one rule
                    this entire slide exists to produce cannot live as the
                    text on a button tapped once. */}
                <div style={{padding:"1.2rem 1.3rem",borderRadius:18,margin:"0.9rem 0",
                  background:dark?`${pal.warm}16`:`${pal.warm}0b`,
                  border:`2.5px solid ${pal.warm}`,
                  boxShadow:dark?"0 6px 26px rgba(0,0,0,0.3)":`0 6px 26px ${pal.warm}22`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
                    letterSpacing:"0.14em",textTransform:"uppercase",color:pal.warmT,
                    textAlign:"center",marginBottom:"0.45rem"}}>
                    The rule, for any x² + bx
                  </div>
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2rem, 8vw, 2.6rem)",
                    fontWeight:800,letterSpacing:"-0.02em",color:pal.ink,
                    textAlign:"center",lineHeight:1.2,marginBottom:"0.8rem"}}>
                    add (b/2)²
                  </div>
                  <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75}}>
                    What it really does is <b style={{color:pal.warmT}}>rewrite the expression around
                    its own vertex</b>. Once it reads (x + b/2)² + something, the squared part is the
                    only place x appears, and a square is a thing you can undo. That is why the method
                    turns an equation you cannot solve into one you can.
                  </div>
                  {/* These cards are teasers, not explanations. Compressing a
                      whole technique into a half-sentence of shop talk is too
                      little to learn from and too much to be intriguing, and
                      a teaser's job is to leave something open. So each one
                      promises rather than explains, and names the chapter of
                      Kaus that is holding the promise. */}
                  <div style={{marginTop:"1.1rem",paddingTop:"0.9rem",borderTop:`1px dashed ${pal.warm}44`}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
                      letterSpacing:"0.14em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.3rem"}}>
                      You will meet this move again
                    </div>
                    <div style={{fontSize:"1.12rem",color:pal.ink2,lineHeight:1.6,marginBottom:"0.75rem"}}>
                      Nothing to learn here. Just three places where the same trick is waiting for you.
                    </div>
                    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))",gap:"0.6rem"}}>
                      {[
                        {icon:"📍",t:"The vertex, for free",
                         b:"Where a parabola peaks stops being something you calculate and becomes something you read.",
                         where:"Derivatives"},
                        {icon:"∫",t:"The integral that looked impossible",
                         b:"A quadratic under an integral sign is a wall. This is the move that opens it.",
                         where:"Integrals"},
                        {icon:"⭕",t:"A circle in disguise",
                         b:"x²+y²+Dx+Ey+F=0 does not look like a circle. Do this twice and its centre walks out.",
                         where:"Analytic Geometry"},
                      ].map(({icon,t,b,where})=>(
                        <motion.div key={t} whileHover={{y:-3}}
                          style={{borderRadius:14,padding:"0.85rem 0.9rem 0.75rem",
                            display:"flex",flexDirection:"column",gap:"0.4rem",
                            border:`1.5px solid ${pal.warm}66`,
                            background:dark?"rgba(255,255,255,0.035)":"rgba(255,255,255,0.72)"}}>
                          <div style={{width:34,height:34,borderRadius:11,display:"grid",placeItems:"center",
                            fontSize:"1.22rem",background:dark?`${pal.warm}26`:`${pal.warm}16`,
                            border:`1px solid ${pal.warm}44`}}>{icon}</div>
                          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",fontWeight:800,
                            color:pal.ink,lineHeight:1.28}}>{t}</div>
                          <div style={{fontSize:"1.06rem",color:pal.ink2,lineHeight:1.55}}>{b}</div>
                          <div style={{marginTop:"auto",paddingTop:"0.5rem",
                            fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:700,
                            letterSpacing:"0.05em",color:pal.warmT}}>
                            {where} →
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  </div>
                </div>
                <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"0.9rem",
                  background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
                  border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.8}}>
                  <strong style={{color:pal.sageT}}>This is why the quadratic formula has b²−4ac.</strong>{" "}
                  Completing the square on ax²+bx+c=0 generates that exact expression, on its own,
                  with nobody putting it there. The formula is not a thing to memorise. It is this
                  move, done once, in general.
                </div>
                <SlideVerdict dark={dark}/>
                <LevelBadge dark={dark} label="✓ Completing the square"/>
                <Next dark={dark} onClick={next}/>
              </motion.div>
            )}
          </motion.div>
        )}
      </motion.div>
    )}
  </>
}

function QuadS6({next, dark}) {
  const pal = P(dark)
  // What this slide teaches is the SEARCH, not sum-and-product restated.
  // Printing both targets ("p+q must be 1", "p·q must be −12") and then
  // handing over eleven loose numbers leaves nothing to work out: the reader
  // scans a list against two numbers already on screen. Sum-and-product is
  // also the whole of Vieta two slides earlier, so a slide built that way
  // teaches nothing new and then explains itself at length, which is the
  // order that guarantees the explanation goes unread.
  //
  // The technique instead: the pair must multiply to c, so the candidates are
  // the factor pairs of c and there are only ever a handful of them, and the
  // signs of b and c say which half to throw away before the search starts.
  // The explanation afterwards is two short cards, because by then there is
  // little left to say.
  const [tried, setTried] = useState([])     // indices of pairs already tested
  const [found, setFound] = useState(false)

  const B = -1, C = -12
  const PAIRS = [
    { m: 1,  n: -12 }, { m: -1, n: 12 },
    { m: 2,  n: -6 },  { m: -2, n: 6 },
    { m: 3,  n: -4 },  { m: -3, n: 4 },
  ]
  const fmt = v => (v < 0 ? "−" + Math.abs(v) : String(v))
  const winner = PAIRS.findIndex(({m,n}) => m + n === B)
  const M = PAIRS[winner].m, N = PAIRS[winner].n

  const pi = useCoachCompanion({
    dark,
    hint: "Every candidate already multiplies to −12, so the product tells you nothing. Add each pair up and hunt for −1.",
    wrongThreshold: 3,
    enabled: true,
  })

  function tryPair(i) {
    if (found || tried.includes(i)) return
    setTried(t => [...t, i])
    if (i === winner) {
      setFound(true); playSound("discover")
      coachSay("correct", "That is the pair. The factorisation writes itself from here.")
    } else {
      pi.bumpWrong(); playSound("tick")
      const { m, n } = PAIRS[i]
      coachSay("challenge", `${m} and ${n} add to ${m+n}, not −1. Keep going.`)
    }
  }

  const ruleCard = (label, body, col) => (
    <div style={{flex:1, minWidth:200, borderRadius:13, padding:"0.8rem 0.9rem",
      border:`1.5px solid ${col}66`, background:dark?`${col}14`:`${col}0a`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.82rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:col,marginBottom:"0.3rem"}}>{label}</div>
      <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
    </div>
  )

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} eyebrow="Factoring by Inspection" eyebrowColor={pal.sage}>
        There are only ever a handful of pairs to try.
      </SectionTitle>
    </motion.div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.12}}
      style={{textAlign:"center",marginBottom:"1rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(2.1rem, 8vw, 2.7rem)",fontWeight:800,
        letterSpacing:"-0.02em",color:pal.ink,lineHeight:1.15}}>
        x² <span style={{color:pal.sandT}}>− x</span> <span style={{color:pal.warmT}}>− 12</span>
      </div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,marginTop:"0.7rem",
        maxWidth:560,margin:"0.7rem auto 0"}}>
        Factoring this means finding two numbers that multiply to{" "}
        <b style={{color:pal.warmT,fontFamily:"'DM Mono',monospace"}}>−12</b> and add to{" "}
        <b style={{color:pal.sandT,fontFamily:"'DM Mono',monospace"}}>−1</b>. Call them m and n, and
        the answer is <b>(x+m)(x+n)</b>.
      </div>
    </motion.div>

    {/* The part that is genuinely new: you do not have to search blind. The
        two signs in front of you rule out half the candidates before you add
        anything up, which is what turns this from guessing into a method. */}
    <div style={{borderRadius:16,padding:"0.95rem 1.1rem",marginBottom:"1rem",
      border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
        letterSpacing:"0.13em",textTransform:"uppercase",color:pal.sageT,marginBottom:"0.55rem"}}>
        Read the two signs before you search
      </div>
      <div style={{display:"flex",flexWrap:"wrap",gap:"0.6rem"}}>
        {ruleCard(<>c is negative</>,
          <>the two numbers have <b>opposite signs</b>, a plus times a minus is the only way to land below zero</>,
          pal.warmT)}
        {ruleCard(<>b is negative</>,
          <>so the one <b>further from zero is the negative one</b>, because the larger of the two is what decides the sign of the sum</>,
          pal.sandT)}
      </div>
    </div>

    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.86rem",fontWeight:800,
      letterSpacing:"0.13em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.15rem"}}>
      Your move
    </div>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.42rem",fontWeight:700,color:pal.ink,
      lineHeight:1.4,marginBottom:"0.75rem"}}>
      Every pair below multiplies to −12. Tap the one that adds to −1.
    </div>

    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",
      gap:"0.6rem",marginBottom:"1rem"}}>
      {PAIRS.map(({m,n},i)=>{
        const done = tried.includes(i)
        const win  = done && i===winner
        const col  = win ? pal.sage : done ? pal.bdr : pal.warm
        return (
          <motion.button key={i} whileHover={found||done?{}:{y:-3}} whileTap={found||done?{}:{scale:0.96}}
            onClick={()=>tryPair(i)} disabled={found||done}
            style={{borderRadius:13,padding:"0.7rem 0.6rem",textAlign:"center",cursor:found||done?"default":"pointer",
              border:`2px solid ${win?pal.sage:done?pal.bdr:pal.warm+"77"}`,
              background: win ? (dark?`${pal.sage}24`:`${pal.sage}12`)
                : done ? (dark?"rgba(255,255,255,0.02)":"rgba(0,0,0,0.02)")
                : (dark?"rgba(255,255,255,0.04)":"#ffffff"),
              opacity: done && !win ? 0.55 : 1, transition:"all 0.25s"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,
              color: win ? pal.sageT : pal.ink, lineHeight:1.2}}>
              {fmt(m)} , {fmt(n)}
            </div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1rem",marginTop:"0.3rem",
              color: win ? pal.sageT : done ? pal.ink2 : pal.warmT, fontWeight:700}}>
              {done ? `sum ${fmt(m+n)} ${win?"✓":"✗"}` : "sum ?"}
            </div>
          </motion.button>
        )
      })}
    </div>

    {found && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
        <div style={{padding:"1rem 1.2rem",borderRadius:16,marginBottom:"0.9rem",
          background:dark?"rgba(45,90,78,0.16)":"rgba(45,90,78,0.09)",border:`2px solid ${pal.sage}`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.6rem, 6vw, 2.2rem)",
            letterSpacing:"-0.02em",color:pal.sageT,fontWeight:800,lineHeight:1.25,textAlign:"center"}}>
            x² − x − 12 = (x {fmt(M)[0]==="−"?"−":"+"} {Math.abs(M)})(x {fmt(N)[0]==="−"?"−":"+"} {Math.abs(N)})
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink,lineHeight:1.7,textAlign:"center",marginTop:"0.5rem"}}>
            A product is zero when a bracket is, so the roots are{" "}
            <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>x = {fmt(-M)}</b> and{" "}
            <b style={{fontFamily:"'DM Mono',monospace",color:pal.sageT}}>x = {fmt(-N)}</b>.
          </div>
        </div>

        {/* Two cards, one idea each, both short enough to actually be read.
            A four-paragraph essay here is not. */}
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.7rem",marginBottom:"0.9rem"}}>
          <div style={{flex:1,minWidth:230,borderRadius:14,padding:"0.95rem 1rem",
            border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}14`:`${pal.sand}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
              letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.45rem"}}>
              Why the search works
            </div>
            <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.25rem",
              fontWeight:700,color:pal.ink,lineHeight:1.35,marginBottom:"0.45rem"}}>
              (x+m)(x+n) = x² + <span style={{color:pal.sandT}}>(m+n)</span>x + <span style={{color:pal.warmT}}>mn</span>
            </div>
            <div style={{fontSize:"1.1rem",color:pal.ink2,lineHeight:1.6}}>
              b and c <b style={{color:pal.sandT}}>are</b> the sum and the product. You were never guessing.
            </div>
          </div>
          <div style={{flex:1,minWidth:230,borderRadius:14,padding:"0.95rem 1rem",
            border:`2px solid ${pal.warm}`,background:dark?`${pal.warm}14`:`${pal.warm}09`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.84rem",fontWeight:800,
              letterSpacing:"0.12em",textTransform:"uppercase",color:pal.warmT,marginBottom:"0.45rem"}}>
              When to stop searching
            </div>
            <div style={{textAlign:"center",fontFamily:"'Fraunces',serif",fontSize:"1.25rem",
              fontWeight:700,color:pal.ink,lineHeight:1.35,marginBottom:"0.45rem"}}>
              Δ not a perfect square
            </div>
            <div style={{fontSize:"1.1rem",color:pal.ink2,lineHeight:1.6}}>
              Then no whole pair exists, and staring harder will not make one. Go to the formula.
            </div>
          </div>
        </div>

        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="✓ Factoring by inspection"/>
        <Next dark={dark} onClick={next}/>
      </motion.div>
    )}
  </>
}


function QuadS7({next, dark}) {
  const pal = P(dark)
  const [phase, setPhase] = useState(0)
  // q1Done/q2Done/q3Done track only "past this step", the same as QuadS4
  // above: the shared MCQ explains either way and the reader taps Continue
  // themselves.
  const [q1Done, setQ1Done] = useState(false)
  const [q2Done, setQ2Done] = useState(false)
  const [q3Done, setQ3Done] = useState(false)

  const pi = useCoachCompanion({
    dark,
    hint: "Same two moves you just did on real numbers. Only the symbols changed.",
    wrongThreshold: 3,
    enabled: phase<2 || !q3Done,
  })

  // No CoachTakeover popup: this mounts inline where the trigger button sits.
  const [showChallenge, setShowChallenge] = useState(false)
  function launchFinalCheck() { setShowChallenge(true) }
  // Shared across this slide's three sequential questions (two MCQs plus the
  // closing TrackChallenge) so none of them can echo the reaction line the
  // one before it just used.
  const sharedCorrectMsgRef = useRef(-1)
  const sharedWrongMsgRef = useRef(-1)

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Same moves as last slide, now with letters instead of numbers." },
    ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} eyebrow="The Quadratic Formula" eyebrowColor={pal.warm}>
        The quadratic formula isn't magic. It's a consequence.
      </SectionTitle>
    </motion.div>

    {/* Rules 2 and 5. Four beats, the previous slide's work, the "what if",
        what letters buy, and the promise, do not go in one paragraph: the
        object itself sits at hero size, one lead line under it, and the two
        sides of the comparison as cards that can be seen side by side. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{textAlign:"center",marginBottom:"1.15rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",fontWeight:700,
        letterSpacing:"-0.02em",color:pal.warmT,lineHeight:1.2}}>
        ax² + bx + c = 0
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.35rem",fontWeight:600,
        color:pal.ink,lineHeight:1.5,marginTop:"0.6rem"}}>
        Complete the square on <em>this</em>, and you solve every quadratic at once.
      </div>
    </motion.div>

    {/* Phase 0: the key insight question. A derivation slide carries a
        slightly larger body size and a soft shadow, matching the enlarged MCQ
        below it. */}
    <div style={{padding:"1.1rem 1.3rem",borderRadius:16,marginBottom:"1rem",
      background:dark?"#1a1510":"#faf7f2",
      border:`2px solid ${pal.bdr}`,
      boxShadow:dark?"0 6px 22px rgba(0,0,0,0.3)":"0 6px 22px rgba(0,0,0,0.07)"}}>
      {/* Rule 5: the numbers case and the letters case sit side by side, so
          they are one comparison read in a glance, which is the whole point
          of the slide. As two sentences in one block they are not. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:"0.7rem"}}>
        {[
          {tag:"with numbers",col:pal.sage,
           eq:"x² + 6x = −5",
           note:<>the x-coefficient was <strong>6</strong>, and you added (6/2)² = 9</>},
          {tag:"with letters",col:pal.warm,
           eq:"x² + (b/a)x = −c/a",
           note:<>after dividing by a, the x-coefficient is <strong>b/a</strong></>},
        ].map(({tag,col,eq,note})=>(
          <div key={tag} style={{borderRadius:12,padding:"0.8rem 0.9rem",
            border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:col,marginBottom:"0.4rem"}}>{tag}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
              color:pal.ink,lineHeight:1.3,marginBottom:"0.35rem"}}>{eq}</div>
            <div style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.55}}>{note}</div>
          </div>
        ))}
      </div>
    </div>

    {/* This stays mounted once answered, and `phase` still advances so
        the next section appends below it. Gating it on `!q1Done` makes it
        vanish the instant it is answered, leaving no time to read it. */}
    <MCQ dark={dark} accent={pal.warm} topic="The completing term" flavour="listen"
      bridge="You completed the square on x²+6x with a number you could work out in your head. The coefficient of x is now b/a, and a rule that was proved on numbers has to survive the letters unchanged."
      coachTip="Two things go wrong here: halving b while leaving the a underneath it behind, and stopping at the halved value without squaring it."
      prompt={<>So what do you add to <strong style={{color:pal.warmT}}>complete the square</strong> here?</>}
      options={["(b/a)², squaring the whole coefficient","(b/2a)², half the coefficient then squared","b/2a, just the half"]}
      correct={1}
      hint="Go back to what you did to x²+6x one slide ago and write down the two operations you performed, in the order you performed them. Then run those same two on b/a."
      takeaway="A rule proved on numbers holds on letters unchanged, which is the entire reason algebra is worth the trouble."
      explanation={<>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>Halve the x-coefficient: half of b/a is <strong>b/2a</strong>.</>,
          <>Square it: <strong>(b/2a)²</strong>. That is the piece that completes the square.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="Nothing new happened">
          This is the identical rule you used on numbers a moment ago. Only the symbols changed,
          which is exactly why it will work on <strong>every</strong> quadratic and not just this one.
        </ExNote>
      </>}
      onAnswer={(right)=>{ if(!right){ pi.bumpWrong() } }}
      onDone={()=>{
        setQ1Done(true); setPhase(1)
        pi.clearWrong()
      }}
      correctMsgRef={sharedCorrectMsgRef} wrongMsgRef={sharedWrongMsgRef}
    />

    {/* Phase 1: b²−4ac revealed as natural */}
    {phase >= 1 && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}>
        {/* Rule 5: four beats, add the term, what each side becomes, the
            simplification, and the punchline that Δ appeared on its own, are
            numbered steps to be followed one at a time rather than a single
            paragraph, with the line that actually matters at hero size. */}
        <div style={{padding:"1rem 1.1rem",borderRadius:12,marginBottom:"1rem",
          background:"rgba(45,90,78,0.12)",border:`1.5px solid ${pal.sage}`,
          boxShadow:dark?"0 6px 20px rgba(45,90,78,0.15)":"0 6px 20px rgba(45,90,78,0.1)"}}>
          {[
            {n:"1",body:<>Add <strong style={{color:pal.sageT}}>(b/2a)²</strong> to both sides.</>},
            {n:"2",body:<>The left becomes <strong>(x+b/2a)²</strong>, a perfect square.</>},
            {n:"3",body:<>The right becomes (b/2a)²−c/a. Put it over the common denominator 4a².</>},
          ].map(({n,body})=>(
            <div key={n} style={{display:"flex",gap:"0.7rem",alignItems:"flex-start",marginBottom:"0.55rem"}}>
              <span style={{flexShrink:0,width:26,height:26,borderRadius:"50%",background:pal.sage,
                color:"#fff",fontFamily:"'DM Mono',monospace",fontSize:"0.85rem",fontWeight:800,
                display:"flex",alignItems:"center",justifyContent:"center"}}>{n}</span>
              <span style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.65}}>{body}</span>
            </div>
          ))}

          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",letterSpacing:"-0.015em",
            color:pal.warmT,margin:"0.9rem 0 0.7rem",textAlign:"center",fontWeight:700,lineHeight:1.3}}>
            (x + b/2a)² = <span style={{color:pal.sandT}}>b²−4ac</span> / 4a²
          </div>

          <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.75}}>
            That numerator, <strong style={{color:pal.sandT}}>b²−4ac</strong>, is the discriminant Δ you
            already know. Nobody defined it here. It just <em>appeared</em> when you simplified.
          </div>
        </div>

        <div style={{fontSize:"1.2rem",color:pal.ink,fontWeight:700,marginBottom:"0.9rem",lineHeight:1.5}}>
          Square root both sides: x + b/2a = ±√(b²−4ac)/2a.
        </div>

        {/* Stays mounted once shown, so it cannot disappear before it has
            been read. */}
        <MCQ dark={dark} accent={pal.warm} topic="Finishing the derivation" flavour="predict"
          bridge="Nothing here was quoted from memory: the completing term, the discriminant surfacing on its own, the root taken of both sides. Two ordinary algebra steps are left."
          coachTip="It comes down to what happens to b/2a as it crosses the equals sign, and whether what is left can be written over a single denominator."
          prompt={<>Two steps left. So <strong style={{color:pal.warmT}}>x = ?</strong></>}
          options={["(−b ± √(b²−4ac)) / 2a","(b ± √(b²−4ac)) / 2a","−b/2a ± √(b²−4ac)"]}
          correct={0}
          hint="Get x on its own first by moving the b/2a term across, and mind what that does to its sign. Then look at the two terms you are left with and ask whether they could be written over a single denominator."
          takeaway="The ± is not decoration: squaring destroyed a sign, so undoing the square has to hand both possibilities back."
          explanation={<>
            <ExSteps dark={dark} accent={pal.warm} steps={[
              <>Carry b/2a across: x = −b/2a ± √(b²−4ac)/2a.</>,
              <>Both terms already sit over the same denominator, <strong>2a</strong>.</>,
              <>So they collapse into one fraction, and that fraction is the formula.</>,
            ]}/>
            <ExFormula dark={dark} accent={pal.warm} formula="x = (−b ± √(b²−4ac)) / 2a"
              caption={<>You did not memorise this. You just derived it, and the Δ under the root is
                the same discriminant from earlier.</>}/>
          </>}
          onAnswer={(right)=>{ if(!right){ pi.bumpWrong() } }}
          onDone={()=>{
            setQ2Done(true); setPhase(2)
            pi.clearWrong()
          }}
          correctMsgRef={sharedCorrectMsgRef} wrongMsgRef={sharedWrongMsgRef}
        />
      </motion.div>
    )}

    {/* Phase 2: the formula, earned rather than given */}
    {phase >= 2 && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.1}}>
        <motion.div
          initial={{opacity:0,scale:0.92}} animate={{opacity:1,scale:1}}
          transition={{type:"spring",stiffness:180}}
          onAnimationComplete={()=>playSound("discover")}
          style={{textAlign:"center",margin:"0.5rem 0 1rem",padding:"1.25rem",
            borderRadius:18,background:dark?"rgba(200,96,42,0.12)":"rgba(200,96,42,0.07)",
            border:`2px solid ${pal.warm}`,
            boxShadow:dark?"0 8px 26px rgba(200,96,42,0.2)":"0 8px 26px rgba(200,96,42,0.15)"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",
            color:pal.warmT,fontWeight:400,lineHeight:1.5}}>
            x = <strong>−b ± √(b²−4ac)</strong>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
            color:pal.warmT,borderTop:`1px solid ${pal.warm}44`,
            marginTop:"0.5rem",paddingTop:"0.5rem"}}>2a</div>
          <div style={{fontSize:"1.2rem",color:pal.ink2,marginTop:"0.6rem",fontStyle:"italic"}}>
            Nobody handed you that. You built it.
          </div>
        </motion.div>

        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"1rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
          border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
          <strong style={{color:pal.sageT}}>If you ever forget it:</strong> you are completing the square on
          ax²+bx+c=0, and that is the only thing worth keeping. Three lines and the formula is back.
          Nobody has to hold four symbols in the right order for the rest of their life.
        </div>

        {/* This challenge tests the part that is actually conceptual:
            reading a, b and c, with their signs, off the equation before
            plugging into the formula, which is the step where people trip up.
            Asking instead for the exact numeric roots of x²−x−6=0 means
            computing √25 and doing the ± arithmetic in the head, which is
            calculation on paper rather than reasoning. The challenge also
            stays mounted and the badge appends below it, so nothing
            disappears before it has been read. */}
        {!showChallenge ? (
          <motion.button key="trigger" whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={launchFinalCheck}
            style={{width:"100%",padding:"0.85rem",background:pal.sand,border:"none",
              borderRadius:12,color:"#fff",fontSize:"1rem",fontWeight:700,cursor:"pointer"}}>
            Put the formula to work →
          </motion.button>
        ) : (
          <motion.div key="challenge" initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
            <TrackChallenge dark={dark} accent={pal.warm} topic="Reading a, b and c" flavour="quick"
              bridge="The formula is fed a, b and c and nothing else, so it can only ever be as right as those three numbers. Matching an equation against ax²+bx+c comes before any arithmetic."
              coachTip="A term written as just −x still has a coefficient of its own, invisible but present, and the minus in front of it belongs to that coefficient."
              takeaway={<>Reading a, b and c with their signs is where most formula mistakes are actually made, long before any arithmetic.</>}
              prompt={<>Before anything else: for <strong style={{color:pal.warmT}}>x² − x − 6 = 0</strong>, which of these correctly identifies <strong>a</strong>, <strong>b</strong> and <strong>c</strong>?</>}
              options={["a=1, b=−1, c=−6","a=1, b=1, c=−6","a=1, b=−1, c=6"]} trueIndex={0}
              hint="Match x²−x−6=0 against ax²+bx+c=0 one term at a time, and write out each coefficient exactly as it stands, including whatever sits immediately in front of it."
              explain={<>x²<strong>−1</strong>x<strong>−6</strong>=0 matches ax²+bx+c=0 with a=1, <strong>b=−1</strong>, <strong>c=−6</strong>. The minus signs are part of b and c, not something you handle separately.{" "}
                <strong style={{color:pal.sageT}}>Read a, b, c correctly and everything that comes after falls into place on its own.</strong></>}
              onWrong={()=>{ pi.bumpWrong() }}
              onResult={()=>{
                setQ3Done(true)
                pi.clearWrong()
              }}
              correctMsgRef={sharedCorrectMsgRef} wrongMsgRef={sharedWrongMsgRef}/>
            {q3Done && (
              <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}} style={{marginTop:"1.2rem"}}>
                <SlideVerdict dark={dark}/>
                <LevelBadge dark={dark} label="✓ The Quadratic Formula"/>
                <Next dark={dark} onClick={next}/>
              </motion.div>
            )}
          </motion.div>
        )}
      </motion.div>
    )}
  </>
}

function QuadS8({next, dark, onGoToPractice}) {
  const tally = useSlideTallies()
  const pal = P(dark)
  const [current, setCurrent] = useState(0)
  const [spotted, setSpotted] = useState({})        // id → chosen type key
  const [revealed, setRevealed] = useState(new Set())
  const [correctChosen, setCorrectChosen] = useState({}) // id → correct key (for green flash)
  // The two deferred `setState`s in `choose` below (the 600ms pause before
  // the reveal, the 900ms undo of a wrong spot) go through the module's
  // shared `later`, which clears on unmount. A bare `setTimeout` keeps no
  // handle, so tapping and leaving fires it into an unmounted slide.
  const later = useTimers()

  // Each equation has a TYPE that a mathematician would SPOT immediately.
  // The student learns to recognize these types by their structure.
  const equations = [
    {
      id:"A",
      eq:"x² + 6x + 9 = 0",
      teaser:"1, 6 and 9. Do those three look related to you?",
      types: [
        {key:"perfect", label:"It's a perfect square in disguise", correct:true},
        {key:"two",     label:"Looks normal, probably two distinct roots"},
        {key:"none",    label:"Coefficients too big, so no real roots"},
      ],
      reveal:{
        title:"(x + 3)² = 0",
        body:"9 = 3², 6 = 2×3. That is (x+3)², and the only root is x=−3. A perfect square puts its vertex exactly on the x-axis, so you get one tangent touch and nothing more.",
        disc:0, col:pal.sand,
      }
    },
    {
      id:"B",
      eq:"x² + 1 = 0",
      teaser:"No x term at all. Just x² and a positive constant.",
      types: [
        {key:"two",  label:"Two roots, one positive and one negative"},
        {key:"none", label:"No real roots, since x² can't equal a negative number", correct:true},
        {key:"one",  label:"One root at x=0"},
      ],
      reveal:{
        title:"x² = −1, impossible in ℝ",
        body:"x² is never negative, so x²+1 is at least 1. There is no algebra to do here and no algebra that would help: the curve sits a full unit above the axis and stays there. It does have solutions, just not real ones: x=±i.",
        disc:-4, col:"#A32D2D",
      }
    },
    {
      id:"C",
      eq:"x² − 9 = 0",
      teaser:"No x term. The constant is −9. Notice anything about 9?",
      types: [
        {key:"diff",  label:"It's a difference of squares: (x−3)(x+3)", correct:true},
        {key:"none",  label:"Negative constant, so no real roots"},
        {key:"one",   label:"One root at x=3"},
      ],
      reveal:{
        title:"(x−3)(x+3) = 0",
        body:"a²−b² = (a−b)(a+b). So x²−9 = (x−3)(x+3), and the roots are x=3 and x=−3. The difference of two squares is one of the most useful factoring tricks there is, and once you see it there is nothing left to do.",
        disc:36, col:pal.sage,
      }
    },
    {
      id:"D",
      eq:"x² + x + 1 = 0",
      teaser:"The simplest possible coefficients: 1, 1, 1. Surely solvable?",
      types: [
        {key:"easy",  label:"Three 1s, so definitely integer roots"},
        {key:"two",   label:"Two real roots, it's just a normal quadratic"},
        {key:"none",  label:"No real roots: Δ<0 despite the simple look", correct:true},
      ],
      reveal:{
        title:"x² + x + 1 = 0 has no real solution",
        body:"Three ones, and Δ = 1 − 4 = −3 before you have finished reading the thing. x²+x+1 can't be factored over ℝ at all. Its roots are x=(−1±i√3)/2, which means the plainest-looking quadratic on this slide is the one that needs a whole new kind of number.",
        disc:-3, col:"#A32D2D",
      }
    },
  ]

  const done = equations.every(eq => revealed.has(eq.id))
  const cur = equations[current]

  // Four equations get spotted in the same slide-visit, so a single fixed
  // "you got it" sentence would repeat up to four times in a row. Vary it and
  // name the actual equation each time.
  const lastSpotMsg = useRef(-1)
  function choose(id, key) {
    if(spotted[id]) return
    const eq = equations.find(e=>e.id===id)
    const right = eq.types.find(t=>t.key===key)?.correct
    tally.mark("spot"+id, !!right)
    setSpotted(s=>({...s,[id]:key}))
    if(right){
      pi.clearWrong()
      playSound("discover")
      coachSay("correct", randomVariant([
        `Spotted it before calculating. That's fluency.`,
        `Spotted: ${eq.eq} gave itself away.`,
        `That's the tell, every time. One down.`,
        `Right again, ${eq.eq} told you everything.`,
      ], lastSpotMsg))
      setCorrectChosen(p=>({...p,[id]:key}))
      later(()=>setRevealed(r=>new Set([...r,id])),600)
    } else {
      pi.bumpWrong()
      playSound("wrong")
      coachSay("challenge","One of those labels fits this equation exactly. Read the numbers again.")
      later(()=>setSpotted(s=>{const n={...s};delete n[id];return n}),900)
    }
  }

  function goNext() {
    if(current < equations.length-1){
      setCurrent(c=>c+1)
      playSound("tick")
    }
  }

  const isRevealed = revealed.has(cur.id)

  const pi = useCoachCompanion({
    dark,
    hint: "Read the numbers before you do any arithmetic. Is one of them a perfect square, or is a whole term missing?",
    wrongThreshold: 4,
    enabled: !done,
  })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"challenge", eyebrow:"Coach Pi",
        text:"Four equations, one glance each. Read the numbers before you touch the algebra." },
    ]}/>
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SectionTitle dark={dark} eyebrow="Structural Fluency" eyebrowColor={pal.sage}>
        Learn to read an equation.
      </SectionTitle>
    </motion.div>

    <motion.div initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{delay:0.15}}
      style={{borderLeft:`5px solid ${pal.sage}`,
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.06)",
        borderRadius:"0 14px 14px 0",padding:"0.9rem 1.2rem",marginBottom:"1.1rem"}}>
      {/* Rules 1 and 5: the "spot it" stage direction lives as a pill on
          the equation card below, and the idea stays here as one lead line
          rather than a three clause paragraph. */}
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
        lineHeight:1.5,fontWeight:600}}>
        A mathematician <strong style={{color:pal.sageT}}>recognizes the type</strong> before solving anything.
      </div>
    </motion.div>

    {/* Progress dots */}
    <div style={{display:"flex",gap:"0.5rem",marginBottom:"1rem",justifyContent:"center"}}>
      {equations.map((_,i)=>(
        <motion.div key={i}
          animate={{scale: i===current?1.2:1}}
          style={{width:10,height:10,borderRadius:"50%",
            background:revealed.has(equations[i].id)?pal.sage:i===current?pal.warm:pal.bdr,
            transition:"background 0.3s"}}/>
      ))}
    </div>

    {/* Current equation */}
    <motion.div key={cur.id} initial={{opacity:0,x:20}} animate={{opacity:1,x:0}}
      transition={{type:"spring",stiffness:300}}>

      {/* Equation, rule 2: hero size and weight, springing in on every new
          equation, with the "spot the type" instruction reduced to a pill on
          the card itself instead of a sentence above it. */}
      <div style={{textAlign:"center",margin:"0.5rem 0 0.8rem",padding:"1.2rem 1rem",
        borderRadius:16,background:dark?"#1a1510":"#faf7f2",
        border:`2px solid ${isRevealed?cur.reveal.col:pal.bdr}`,
        transition:"border-color 0.4s"}}>
        <motion.div key={cur.id} initial={{scale:1.12,opacity:0.5}} animate={{scale:1,opacity:1}}
          transition={{type:"spring",stiffness:380,damping:20}}
          style={{fontFamily:"'Fraunces',serif",fontSize:"2.5rem",letterSpacing:"-0.02em",
            color:pal.ink,fontWeight:700,lineHeight:1.2}}>
          {cur.eq}
        </motion.div>
        {!isRevealed && (
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.8rem",
            fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
            background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
            borderRadius:20,padding:"0.4rem 1rem"}}>
            <motion.span animate={{opacity:[1,0.35,1]}} transition={{duration:1.6,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>👁</motion.span>
            Spot the type
          </div>
        )}
      </div>

      {/* Teaser: the structural clue, as a chip rather than a whisper */}
      <div style={{fontSize:"1.15rem",color:pal.warmT,fontWeight:600,
        marginBottom:"0.8rem",textAlign:"center",lineHeight:1.5}}>
        💡 {cur.teaser}
      </div>

      {/* Type options, before the reveal */}
      {!isRevealed && cur.types.map(({key,label})=>(
        <motion.button key={key} whileTap={{scale:0.97}} whileHover={{x:4}}
          onClick={()=>choose(cur.id,key)}
          style={{display:"block",width:"100%",padding:"0.85rem 1.1rem",
            marginBottom:"0.5rem",borderRadius:12,
            border:`1.5px solid ${
              correctChosen[cur.id]===key?pal.sage:
              spotted[cur.id]===key?"#A32D2D":pal.bdr}`,
            textAlign:"left",fontSize:"1.15rem",cursor:"pointer",fontWeight:500,
            lineHeight:1.5,
            background:correctChosen[cur.id]===key
              ?"rgba(45,90,78,0.15)"
              :spotted[cur.id]===key
              ?"rgba(163,45,45,0.12)"
              :dark?"rgba(255,255,255,0.04)":"rgba(0,0,0,0.03)",
            color:correctChosen[cur.id]===key?pal.sageT:
              spotted[cur.id]===key?"#A32D2D":pal.ink,
            transition:"all 0.2s"}}>
          {label}
        </motion.button>
      ))}

      {/* Reveal: the satisfying moment */}
      {isRevealed && (
        <motion.div initial={{opacity:0,y:-8,scale:0.97}} animate={{opacity:1,y:0,scale:1}}
          transition={{type:"spring",stiffness:250}}>
          <div style={{padding:"1rem 1.2rem",borderRadius:16,marginBottom:"0.8rem",
            background:dark?`${cur.reveal.col}18`:`${cur.reveal.col}0d`,
            border:`2px solid ${cur.reveal.col}`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.9rem",letterSpacing:"-0.015em",
              color:cur.reveal.col,fontWeight:700,marginBottom:"0.6rem",lineHeight:1.3}}>
              {cur.reveal.title}
            </div>
            {/* Rule 3: the discriminant has a referent on screen, its actual
                value, in the same colour as this reveal and as the equation's
                border, next to what it predicts, rather than being asserted
                in a clause at the end of a paragraph. */}
            <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
              padding:"0.4rem 0.9rem",borderRadius:20,marginBottom:"0.7rem",
              border:`1.5px solid ${cur.reveal.col}`,
              background:dark?`${cur.reveal.col}1e`:`${cur.reveal.col}12`}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.05rem",color:pal.ink2}}>Δ =</span>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.45rem",fontWeight:800,
                color:cur.reveal.col}}>{cur.reveal.disc}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.08rem",fontWeight:700,
                color:cur.reveal.col}}>
                {cur.reveal.disc>0?"two real roots":cur.reveal.disc===0?"one repeated root":"no real roots"}
              </span>
            </div>
            {/* No reveal ends with a clause naming Δ's sign and what it
                confirms: the chip directly above has just printed Δ's value
                and its meaning in the same colour, and the chip is the better
                of the two. */}
            <div style={{fontSize:"1.15rem",color:pal.ink,lineHeight:1.85}}>
              {cur.reveal.body}
            </div>
          </div>

          {current < equations.length-1 ? (
            <motion.button whileTap={{scale:0.97}} whileHover={{y:-2,boxShadow:`0 6px 18px ${pal.warm}55`}} onClick={goNext}
              style={{padding:"0.65rem 1.6rem",background:pal.warm,border:"none",
                borderRadius:10,color:"#fff",fontSize:"1rem",fontWeight:700,
                cursor:"pointer"}}>
              Next equation →
            </motion.button>
          ) : !done && (
            <motion.button whileTap={{scale:0.97}} whileHover={{y:-2,boxShadow:`0 6px 18px ${pal.sage}55`}}
              onClick={()=>setRevealed(r=>new Set([...r,...equations.map(e=>e.id)]))}
              style={{padding:"0.65rem 1.6rem",background:pal.sage,border:"none",
                borderRadius:10,color:"#fff",fontSize:"1rem",fontWeight:700,cursor:"pointer"}}>
              See the big picture →
            </motion.button>
          )}
        </motion.div>
      )}
    </motion.div>

    {/* Final summary */}
    {done && (
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <ScrollToQ deps={[done]}/>
        <div style={{padding:"1rem 1.2rem",borderRadius:16,marginBottom:"1rem",
          background:dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.07)",
          border:`2px solid ${pal.sage}`}}>
          {/* Rule 5: four separate recognition rules get one card each, in
              the colour of the reveal they came from, so the summary reads as
              a set of tells rather than as a paragraph with line breaks. */}
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",
            color:pal.sageT,fontWeight:700,marginBottom:"0.7rem"}}>
            You can now read equations.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:"0.55rem"}}>
            {[
              {col:pal.sand,tell:"perfect square",then:"one root, vertex on the axis"},
              {col:"#A32D2D",tell:"no x term, positive constant",then:"no real roots"},
              {col:pal.sage,tell:"difference of squares",then:"two roots, symmetric around 0"},
              {col:"#A32D2D",tell:"simple-looking but Δ < 0",then:"complex roots only"},
            ].map(({col,tell,then})=>(
              <div key={tell} style={{borderRadius:12,padding:"0.6rem 0.8rem",
                border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.95rem",fontWeight:800,
                  letterSpacing:"0.05em",textTransform:"uppercase",color:col}}>{tell}</div>
                <div style={{fontSize:"1.08rem",color:pal.ink,lineHeight:1.5,marginTop:"0.2rem"}}>→ {then}</div>
              </div>
            ))}
          </div>
          {/* Rule 1: what this slide teaches is that structure chooses the
              METHOD, and that is the sentence worth carrying out of it.
              Closing on a line that restates Δ instead leaves a strong
              student with the note "Δ confirms things", which is not the
              lesson. */}
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginTop:"0.9rem"}}>
            <strong style={{color:pal.sageT}}>Δ = b²−4ac</strong> confirms what the structure already
            suggested. It never had to be the first thing you reached for.
          </div>
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.75,marginTop:"0.55rem"}}>
            That is the real payoff of reading an equation:{" "}
            <b style={{color:pal.sageT}}>the structure picks the cheapest method</b>. A perfect square
            factors on sight, a difference of squares factors on sight, a missing x term means you can
            simply take a root, and only when none of those tells appear do you spend the formula.
          </div>
          <div style={{fontSize:"1.18rem",color:pal.ink2,lineHeight:1.75,marginTop:"0.55rem"}}>
            Fluent people are not faster at the algebra. They do less of it, because they looked first.
          </div>
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="✓ Quadratic Equations, complete"/>
        <motion.button onClick={()=>onGoToPractice?.()}
          whileHover={{y:-2,boxShadow:"0 6px 20px rgba(200,96,42,0.3)"}}
          whileTap={{scale:0.97}}
          style={{display:"block",width:"100%",padding:"0.9rem",
            background:pal.warm,border:"none",borderRadius:12,color:"#fff",
            fontSize:"1.05rem",fontWeight:700,cursor:"pointer",marginTop:"0.8rem"}}>
          Go to Practice →
        </motion.button>
      </motion.div>
    )}

    {/* Nothing fades in under the options to ask "What's special about
        this one?". The teaser chip above the options has already asked that,
        about this specific equation rather than in general terms, and two
        prompts for one idea is one too many. */}
  </>
}


// ── No module-local practice mode ────────────────────────────────────────────
// There is deliberately no `PracticeMode` component and no view==="practice"
// branch in this file. `view` is seeded from the `mode` prop, so it can hold
// "practice", but Module.jsx mounts every chapter as <ModuleComponent
// mode="learn"> and nothing renders a practice view here, so every route into
// practice, in every chapter, lands in PracticeSession instead.
//
// A module-local practice mode is not merely inert, either. It carries its
// own question bank, its own scoring and its own coach lines, all of which
// drift away from the real practice engine where nobody can see the drift,
// and an editing pass over it is spent on rows no learner can ever be shown.
// The only practice in this project is the one that actually runs.


// This function declares no local components of its own. One named
// `SectionTitle` would shadow the module's own and silently restyle every
// slide heading, which is a live trap for anyone editing here.
function buildSlides(dark) {
  const pal = P(dark)

  return [
    // S0: real module-intro slide, no mechanics yet, just the topic.
    { accent: pal.warm, content: ({next,dark}) => <QuadS0 next={next} dark={dark}/> },

    // S1: three parameters, one at a time, predict each effect
    { accent: pal.warm, content: ({next,dark}) => <QuadS1 next={next} dark={dark}/> },

    // S2: discriminant cases, the algebra, the geometry, the beautiful part
    { accent: pal.sage, content: ({next,dark}) => <QuadS2 next={next} dark={dark}/> },

    // S3: compute Δ yourself, then predict
    { accent: pal.warm, content: ({next,dark}) => <QuadS3 next={next} dark={dark}/> },

    // S4: Vieta, playground first, formulas after, challenge uses them
    { accent: pal.sage, content: ({next,dark}) => <QuadS4 next={next} dark={dark}/> },

    // S5: completing the square, find the number yourself
    { accent: pal.warm, content: ({next,dark}) => <QuadS5 next={next} dark={dark}/> },

    // S6: factoring, predict the pair before the game
    { accent: pal.sage, content: ({next,dark}) => <QuadS6 next={next} dark={dark}/> },

    // S7: the quadratic formula, needed first, then it appears
    { accent: pal.warm, content: ({next,dark}) => <QuadS7 next={next} dark={dark}/> },

    // S8: classify with Δ, a diagnostic tool
    { accent: pal.sage, content: ({next,dark,onGoToPractice}) => <QuadS8 next={next} dark={dark} onGoToPractice={onGoToPractice}/> },
  ]
}

// ── Chapter shell and landing page ───────────────────────────────────────────
// Where Pi appears in this module it is as a compact, mostly-see-through text
// box low in the viewport, at a normal size, with the world behind it fully
// visible and unchanged: the register is an NPC passing a remark, not a
// full-screen scene that takes the page over, which wears out fast.
//
// The landing page itself carries zero Pi presence. No greeting beats and no
// preview puzzle widget, just the written intro below, clean and ordered: a
// large coloured equation, a drawn-in parabola touch, and a real-world
// applications row.

export default function QuadraticModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter (the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief). Module already skips its own
  // Learn/Practice intro for such a visit, so this component must not then
  // open its OWN landing page offering the same two choices again: being sent
  // somewhere and then asked where you want to go is not a deep link.
  const [view,setView]=useState(mode==="practice"?"practice":(sent?"learn":"landing"))
  const [slide,setSlide]=useState(startSlide||0)
  // Clicking Previous has to bring a slide back as the reader left it, not as
  // if they were seeing it for the first time. Giving the visible slide's
  // whole subtree a `key={slide}` inside AnimatePresence makes React unmount
  // it completely on the way out and build a brand new one, with fresh
  // useState everywhere, on the way back, which resets every answered
  // question and every playground drag. So `visited` tracks every slide index
  // the reader has ever reached in this Learn session, and the render below
  // keeps every visited slide's component mounted from then on, merely hidden
  // with CSS `display` when it is not the current one. Its internal state,
  // answered and collapsed flags, drag positions, revealed hints, all of it,
  // sits there untouched until the reader scrolls back to it. A slide not yet
  // reached is not mounted at all, so nothing narrates or plays a sound
  // before the reader actually arrives on it.
  const [visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // `visited` is extended here, from the current slide, and not only inside
  // goNext. Every other way of arriving at a slide, Previous or resuming a
  // saved session at an index nobody walked to in THIS session, otherwise
  // moves `slide` to an index the render guard below still counts as
  // unvisited, and the page arrives empty with only the header on it.
  // Tracking it here covers every route in, including ones added later,
  // instead of patching each navigation callback.
  useEffect(()=>{ setVisited(v=>v.has(slide)?v:new Set(v).add(slide)) },[slide])
  const slides=buildSlides(darkMode)
  useEffect(()=>{ if(view==="landing"||view==="practice")return; onSlideChange?.(slide, slides.length) }, [slide, view])
  // Nothing here narrates. Every slide carries its own short `SlideIntro`
  // (see each slide's own function), where Pi speaks once per slide-visit,
  // over content that is already fully visible and interactive, then gets out
  // of the way. A generic one-line CoachGuide on first Learn-entry is barely
  // ever seen, and an ambient corner `coachSay` on every "Next" click has Pi
  // talking twice over the same transition, so neither belongs here.
  //
  // The landing page has no greeting either: Pi stays fully silent and the
  // overlay stays hidden until the reader actually steps into Learn.
  useEffect(()=>{
    piSilence(); stopSpeaking()
    if(mode!=="practice") setCoachOverlayVisible(false)
  },[])
  // Entering Learn swaps views without resetting scroll position of its own
  // accord, so a landing page that had been scrolled down would open the
  // first slide mid-scroll, dropping the reader into the middle of something
  // they have not seen the start of. Same scroll-to-top pattern
  // `goNext`/`goPrevOrExit` use below. Pi's overlay is restored here too,
  // since the landing page itself is coach-free.
  function enterLearn(){
    setView("learn")
    setCoachOverlayVisible(true)
    setTimeout(()=>{
      window.scrollTo({top:0,behavior:"smooth"})
      document.documentElement.scrollTo({top:0,behavior:"smooth"})
      document.body.scrollTo({top:0,behavior:"smooth"})
    },80)
  }
  function goNext(){
    if(slide===slides.length-1){onComplete?.();return}
    stopSpeaking()
    const nextSlide=Math.min(slide+1,slides.length-1)
    setSlide(nextSlide)
    setVisited(v=>v.has(nextSlide)?v:new Set(v).add(nextSlide))
    setTimeout(()=>{
      window.scrollTo({top:0,behavior:"smooth"})
      document.documentElement.scrollTo({top:0,behavior:"smooth"})
      document.body.scrollTo({top:0,behavior:"smooth"})
    },80)
  }
  function goToPractice(){onComplete?.();onGoToPractice?.()}

  let body
  if(view==="landing")body=(
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
      style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

      {/* A coach-free written intro. The equation is a big,
          per-variable-coloured Fraunces display rather than a tiny uppercase
          mono tag, and the hand-drawn parabola sits beside it in the open
          space to the right, in normal flow. Absolutely positioning that
          parabola puts it BEHIND the equation text, overlapping it. */}
      <div style={{display:"flex",alignItems:"center",gap:"1.2rem",flexWrap:"wrap",
        marginBottom:"1.3rem",paddingTop:"0.6rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2.6rem",fontWeight:500}}>
          <span style={{color:pal.warmT}}>a</span><span style={{color:pal.ink}}>x²+</span>
          <span style={{color:pal.sageT}}>b</span><span style={{color:pal.ink}}>x+</span>
          <span style={{color:pal.sandT}}>c</span><span style={{color:pal.ink}}>=0</span>
        </div>
        <svg width="150" height="88" viewBox="0 0 150 88" style={{flexShrink:0,opacity:0.6}}>
          <motion.path d="M 8 12 Q 75 108 142 12" fill="none" stroke={pal.warm} strokeWidth={3.5}
            strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1.3,ease:"easeInOut",delay:0.25}}/>
        </svg>
      </div>

      <h1 style={{fontFamily:"'Fraunces',serif",fontSize:"2.2rem",fontWeight:400,
        color:pal.ink,marginBottom:"0.5rem"}}>Quadratic Equations</h1>
      <p style={{fontSize:"1.15rem",color:pal.ink2,lineHeight:1.85,
        marginBottom:"1.6rem",maxWidth:560}}>
        The Babylonians were solving these on clay tablets, and a satellite dish is
        the same curve again. Find out why ax²+bx+c describes so much of the world,
        and pick up every method for solving it on the way.
      </p>

      {/* Applications row: a few real places this exact shape shows up,
          each one its own item staggering in on load, rather than a list
          named inside a sentence. */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.6rem",marginBottom:"2rem"}}>
        {[
          {icon:"🏀",label:"A ball's arc"},
          {icon:"📡",label:"Satellite dishes"},
          {icon:"🌉",label:"Bridge cables"},
          {icon:"🚀",label:"Rocket landings"},
        ].map((app,i)=>(
          <motion.div key={app.label}
            initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.5+i*0.08}}
            style={{background:pal.card,border:`1px solid ${pal.bdr}`,borderRadius:12,
              padding:"0.7rem 0.4rem",textAlign:"center"}}>
            <div style={{fontSize:"1.4rem",marginBottom:"0.25rem"}}>{app.icon}</div>
            <div style={{fontSize:"0.7rem",color:pal.ink2,lineHeight:1.3}}>{app.label}</div>
          </motion.div>
        ))}
      </div>

      {/* The one strip on this screen that knows who is arriving. */}
      <ChapterVoice n={1} dark={darkMode} style={{marginBottom:"1.8rem"}}
        first={<>Every parabola in this chapter is three numbers and nothing else: <b style={{color:pal.ink}}>a, b and c</b>. Change one, watch what the curve is forced to do, and the formulas at the end stop being things to memorise.</>}/>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"1rem"}}>
        {[
          {key:"learn",icon:"📐",label:"Learn",accent:pal.warm,
           desc:"Parabola, discriminant, Vieta, completing the square, factoring, formula."},
          {key:"practice",icon:"⚡",label:"Practice",accent:pal.sage,
           desc:"Sixteen questions, three lives, two hints. Get a few right in a row and it starts handing you the harder ones."},
        ].map(({key,icon,label,desc,accent})=>(
          <motion.button key={key}
            whileHover={{y:-3,boxShadow:`0 12px 32px ${accent}33`}}
            whileTap={{scale:0.97}}
            onClick={()=>{
              if(key==="learn"){enterLearn()}
              else onGoToPractice?.()
            }}
            style={{background:pal.card,border:`2px solid ${pal.bdr}`,
              borderTop:`4px solid ${accent}`,borderRadius:16,
              padding:"1.5rem 1.2rem",cursor:"pointer",textAlign:"left"}}>
            <div style={{fontSize:"1.9rem",marginBottom:"0.5rem"}}>{icon}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,marginBottom:"0.4rem"}}>{label}</div>
            <div style={{fontSize:"1.1rem",color:pal.ink2,lineHeight:1.6}}>{desc}</div>
          </motion.button>
        ))}
      </div>
    </motion.div>
  )
  else {
    function goPrevOrExit(){
      stopSpeaking(); piSilence();
      if(slide>0){
        setSlide(s=>Math.max(s-1,0))
        setTimeout(()=>{
          window.scrollTo({top:0,behavior:"smooth"})
          document.documentElement.scrollTo({top:0,behavior:"smooth"})
          document.body.scrollTo({top:0,behavior:"smooth"})
        },80)
      }else{
        setView("landing")
      }
    }
    body=(
      <div>
        <div style={{display:"flex",alignItems:"center",gap:"1rem",
          maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}>
          <motion.button whileHover={{ scale:1.03, x:-2 }} whileTap={{ scale:0.97 }}
            onClick={goPrevOrExit}
            style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:10,
              padding:"0.5rem 1rem",color:pal.warmT,fontSize:"0.74rem",fontWeight:600,
              fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",
              textTransform:"uppercase",cursor:"pointer",minHeight:40,
              display:"flex",alignItems:"center",gap:"0.4rem",
              boxShadow:`0 2px 8px ${pal.warm}14`}}>
            ← Previous
          </motion.button>
          <div style={{flex:1,height:1,
            background:`linear-gradient(90deg,transparent,${pal.bdr},transparent)`}}/>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.88rem",
            color:pal.ink2,flexShrink:0}}>
            {slide+1} / {slides.length}
          </div>
        </div>
        {/* See the `visited` note above `useState` near the top of this
            component. Every slide the reader has ever reached stays mounted
            here permanently, with display:none when it is not the current
            one, instead of being swapped for a fresh instance on every
            navigation, so Previous returns a slide exactly as it was left.
            Framer Motion still plays each slide's own enter animation, but
            only the one time it first mounts: flipping `display` back and
            forth on an already-mounted node never re-triggers `initial` to
            `animate`, so revisiting a slide shows it instantly, mid-progress,
            with no replayed intro animation and no replayed coach narration.
            */}
        <div style={{position:"relative",maxWidth:720,margin:"0 auto"}}>
          {slides.map((s,i)=>{
            if(!visited.has(i) && i!==slide) return null
            return (
              <div key={i} style={{display:i===slide?"block":"none"}}>
                <motion.div
                  initial={{opacity:0,y:24,scale:0.98}}
                  animate={{opacity:1,y:0,scale:1}}
                  transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
                  style={{background:pal.card,border:`1px solid ${pal.bdr}`,
                    borderTop:`3px solid ${s.accent}`,borderRadius:18,
                    padding:"2.2rem 2.4rem",
                    boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
                  <SlideScope id={"m1s"+i}>{s.content({
                    next:goNext,
                    dark:darkMode,
                    onGoToPractice:goToPractice,
                    onComplete,
                  })}</SlideScope>
                </motion.div>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  return body
}
