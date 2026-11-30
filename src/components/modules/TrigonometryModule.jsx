import { useState, useEffect, useRef, createContext, useContext } from "react"
import Path from "../SlidePath"
import { scrollPageToTop } from "../pageTop"
import { motion, AnimatePresence } from "framer-motion"
import { coachSay, piPresence, piSilence } from "../CoachOverlay"
import Coach, { stopSpeaking, CoachRead } from "../Coach"
import { CoachGuide, useCoachCompanion, CoachTakeover } from "../CoachCompanion"
import AskBlock from "../AskBlock"
import { litText, figHalo, whiteOn } from "../textSafe"
import { noteRep } from "../trainingLog"
import { sliderKeys, sliderAria, say } from "../sliderA11y"
import { useFigK, figPx, neg } from "../slideKit"
import { ChapterTitle, ChapterDoors } from "../ChapterLanding"
import SlideAside from "../SlideAside"
import { sharedAudioCtx } from "../audio"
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
// A NEGATIVE READOUT MUST WEAR THE REAL MINUS. toFixed hands back U+002D, the
// hyphen, which is narrower and sits lower than U+2212 and reads as a dash
// rather than as arithmetic. The shared Axes already converts its own tick
// labels; the live readouts beside the point did not, so the circle printed
// "0.82" in the right character and "-0.03" in the wrong one, side by side.
// `neg` is the project's own converter, in slideKit, used by every module.
const num2 = v => neg(v.toFixed(2))

const TXT = (c, dark) => litText(c, dark) || (dark ? _TXT.d : _TXT.l)[c] || _TXT.l[c] || c

// Horizontal drag gauge: replaces the native <input type="range"> for a
// single continuous parameter.
function ParamGauge({dark,value,onChange,min,max,step,col,ariaLabel,valueText}){
  const trackRef=useRef(null)
  const[dragging,setDragging]=useState(false)
  function valAt(clientX){
    const rect=trackRef.current.getBoundingClientRect()
    const t=Math.min(1,Math.max(0,(clientX - rect.left - 15) / Math.max(1, rect.width - 30)))
    const raw=min+t*(max-min)
    return Math.round(raw/step)*step
  }
  function down(e){e.currentTarget.setPointerCapture(e.pointerId);setDragging(true);onChange(valAt(e.clientX))}
  function move(e){if(dragging)onChange(valAt(e.clientX))}
  function up(){setDragging(false)}
  const pct=Math.min(100,Math.max(0,(value-min)/(max-min)*100))
  return <div ref={trackRef}
      {...sliderKeys({value, min, max, step: step, onChange: onChange, disabled: undefined})}
      {...sliderAria({value, min, max, label: ariaLabel, valueText, disabled: undefined})} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
    style={{position:"relative",height:44,borderRadius:12,touchAction:"none",cursor:"pointer",
      background:dark?"#1c1812":"#f2ede4",border:`1.5px solid ${dark?"#3a342c":"#ddd5c8"}`}}>
    <div style={{position:"absolute",left:0,top:0,bottom:0,width:`calc(${pct}% + ${(15 - pct*30/100).toFixed(2)}px)`,borderRadius:"14px 0 0 14px",
      background:dark?`${col}30`:`${col}22`}}/>
    <motion.div animate={{left:`calc(${pct}% + ${(15 - pct*30/100).toFixed(2)}px)`}} transition={dragging?{duration:0}:{type:"spring",stiffness:420}}
      style={{position:"absolute",top:"50%",width:30,height:30,borderRadius:"50%",boxSizing:"border-box",background:col,
        border:"2.5px solid #fff",boxShadow:"0 3px 10px rgba(0,0,0,0.32)",translate:"-50% -50%",
        pointerEvents:"none"}}/>
  </div>
}

// ── playSound ─────────────────────────────────────────────────────────────────
// Browsers cap live AudioContexts per document, WebKit at four to six, and a
// single Learn pass fires this forty-odd times (every pick, every quadrant
// chip, every unlocked step), so building a new context per call throws past
// the cap, the bare catch below swallows it, and every sound in the module
// goes silent for the rest of the session with nothing in the console. One
// context, created on first use and reused, avoids all of that.
// The context is shared with every other sound in the app. See audio.js:
// each file solving the cap on its own is what put the application past it.
function audioCtx() { return sharedAudioCtx() }
function playSound(t){try{const c=audioCtx();if(!c)return;const o=c.createOscillator(),g=c.createGain();o.connect(g);g.connect(c.destination);if(t==="correct"){o.frequency.value=523;g.gain.setValueAtTime(0.18,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.4)}else{o.frequency.value=200;g.gain.setValueAtTime(0.12,c.currentTime);g.gain.exponentialRampToValueAtTime(0.001,c.currentTime+0.25)};o.start();o.stop(c.currentTime+0.5);o.onended=()=>{try{o.disconnect();g.disconnect()}catch{}}}catch(e){}}

function LevelBadge({dark,label}){const pal=P(dark);return<div style={{background:dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)",border:`1.5px solid ${pal.sage}`,borderRadius:12,padding:"0.6rem 1rem",marginBottom:"0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.sageT,fontWeight:700,textAlign:"center"}}>{label}</div>}
function Next({dark,onClick,label}){const pal=P(dark);return<motion.button data-kaus-next="" data-hold="" whileHover={{y:-2}} whileTap={{scale:0.97}} onClick={() => { onClick && onClick(); scrollPageToTop() }} style={{width:"100%",padding:"0.9rem",background:pal.sageF,border:"none",borderRadius:12,color:"#fff",fontSize:"1.12rem",fontWeight:700,cursor:"pointer",boxShadow:`0 6px 20px ${pal.sage}44`}}>{label || "Continue →"}</motion.button>}
// Four hues that identify the option slots in a challenge, so A, B, C and D
// are told apart by colour and not only by a letter. They are deliberately
// NOT the palette's sage or the wrong-answer red: those two mean "correct"
// and "incorrect" everywhere in this app, and an option must not look like it
// is already giving the answer away before it has been picked.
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

export function ExSteps({dark,steps=[],accent}){
  const pal=P(dark)
  const col=accent||pal.sand
  // Numbered boxes make an argument look like an assembly manual, and the
  // number tells the reader nothing the order of the lines is not already
  // telling them. One accent rail with dots instead, and the final line,
  // where the answer lands, carries the weight.
  return<div className="ex-steps" style={{display:"flex",flexDirection:"column",gap:"0.15rem",marginTop:"0.2rem","--emph":col}}>
    {steps.map((st,i)=>{
      const last=i===steps.length-1
      return (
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
    {caption&&<div style={{padding:"0.8rem 1rem",fontSize:"1.3rem",color:pal.ink2,lineHeight:1.6,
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
// THREE PLACES ON THE WHEEL, DRAWN.
//
// The Ferris wheel paragraph was fifteen rendered lines on a phone and it is
// the first real idea in the chapter: equal turning, unequal climbing. It
// walks a reader through three positions, and three positions on a circle is
// a picture, not a sentence. So each one is a picture: the wheel, the cabin
// where it is, and an arrow in the direction the cabin is actually travelling
// at that instant. At the bottom the arrow lies flat, halfway round it stands
// straight up, over the top it lies flat again, and the reader can see the
// unevenness before reading a word about it.
//
// Clockwise, because that is the way the dial above this turns.
function WheelSpot({dark,col,at,label,children}){
  const pal=P(dark)
  // Cabin position and the tangent it is moving along, for a wheel going
  // clockwise: at the bottom it travels right, at the right it climbs, at
  // the top it travels left.
  const spots={
    bottom:{cx:20,cy:35,dx:1,dy:0},
    side:  {cx:35,cy:20,dx:0,dy:-1},
    top:   {cx:20,cy:5, dx:-1,dy:0},
  }
  const {cx,cy,dx,dy}=spots[at]||spots.bottom
  const L=11
  const ex=cx+dx*L, ey=cy+dy*L
  // Arrowhead: two short strokes back from the tip, turned 30 degrees each way.
  const head=(a)=>{const r=a*Math.PI/180
    const hx=-(dx*Math.cos(r)-dy*Math.sin(r))*4.2
    const hy=-(dx*Math.sin(r)+dy*Math.cos(r))*4.2
    return `${ex+hx},${ey+hy}`}
  return <div style={{minWidth:0}}>
    <div style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"0.3rem"}}>
      <svg width="46" height="46" viewBox="0 0 40 40" aria-hidden="true" style={{flexShrink:0}}>
        <circle cx="20" cy="20" r="15" fill="none" stroke={col} strokeOpacity="0.4" strokeWidth="1.6"/>
        <circle cx="20" cy="20" r="1.6" fill={col} fillOpacity="0.5"/>
        <line x1={cx} y1={cy} x2={ex} y2={ey} stroke={col} strokeWidth="2" strokeLinecap="round"/>
        <polyline points={`${head(30)} ${ex},${ey} ${head(-30)}`} fill="none" stroke={col}
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        <circle cx={cx} cy={cy} r="3.4" fill={col}/>
      </svg>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.92rem",fontWeight:800,
        letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(col, dark),minWidth:0}}>{label}</div>
    </div>
    <div className="kaus-prose" style={{fontSize:"1.22rem",color:pal.ink,lineHeight:1.6}}>{children}</div>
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

// ── Axes ─────────────────────────────────────────────────────────────────────
// A curve floating on two grey hairlines is a picture of a parabola; the same
// curve on a numbered frame is one that can be READ: where it cuts, how deep
// the vertex sits, what "c lifts it by 3" means in units. So these plots get
// a real frame, and the hard part is that the frame must not compete with the
// curve. Deliberately:
//   - the axis lines are recessive ink, never an accent colour
//   - the numbers wear a text token, not the curve's colour, so the eye still
//     reads the coloured thing as the subject
//   - the tick step is CHOSEN, not fixed: a step is picked so ticks land no
//     closer than about 26px apart, which is why one axis can label 5, 10
//     while the other labels every 2. A plot that labels every unit is a
//     ruler, not a graph.
//   - nothing is drawn outside the box, and the origin gets a single 0
//
// `sx` and `sy` are pixels per unit and are deliberately separate: most of
// these plots squash y, one of them drawing y at 0.38 of the x scale, so a
// tall curve still fits, and ticks that ignored that would be lies.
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
  // the origin, which would print lies, they move to the roomy side of the
  // axis.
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

// The closed hint button does not sit inert until clicked: a slow looping
// pulse-ring and a periodic bulb wiggle mark it as something to press, and
// the reveal is a small reward, with a gradient header bar, a spring-in bulb
// pop and a soft coloured shadow.
function HintButton({hint,dark,accent, onOpen}){
  const pal=P(dark)
  const [shown,setShown]=useState(false)
  if(!hint) return null
  const col=accent||pal.sand
  return (
    <div style={{marginBottom:"0.9rem"}}>
      {!shown?(
        <motion.button whileHover={{scale:1.05,y:-2}} whileTap={{scale:0.96}}
          animate={{boxShadow:[`0 0 0 0 ${col}00`,`0 0 0 7px ${col}22`,`0 0 0 0 ${col}00`]}}
          transition={{boxShadow:{duration:2.4,repeat:Infinity,ease:"easeInOut"}}}
          onClick={()=>{setShown(true);onOpen&&onOpen()}}
          style={{display:"flex",alignItems:"center",gap:"0.55rem",
            background:dark?`${col}14`:`${col}0a`,cursor:"pointer",
            border:`1.5px solid ${col}`,borderRadius:12,padding:"0.6rem 1.2rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
            color:pal.ink,fontWeight:700,letterSpacing:"0.04em"}}>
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
            {/* Three fixes, all of which work on hints that are plain strings
                so no call site has to change: the text steps up to 1.25rem,
                it arrives one sentence at a time instead of as a block, and
                anything an author marked with strong gets the tinted
                monospace pill the explanation panel already uses, so a
                formula inside a hint reads as a formula. */}
            <div className="hint-body kaus-cardx" style={{background:dark?`${col}1c`:`${col}0d`,padding:"1.15rem 1.3rem",
              borderRight: `1.5px solid ${col}`, borderBottom: `1.5px solid ${col}`, borderLeft: `1.5px solid ${col}`,borderTop:"none"}}>
              <style>{`.hint-body strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
              {/* Pi hands the hint over himself, and each sentence becomes
                  its own numbered beat, so a two-sentence hint reads as two
                  moves that can be made. Pi is silent here on purpose: the
                  text beside him IS the delivery, and a second voice over the
                  challenge coach would be two Pis at once. */}
              {/* A 0.72rem digit inside a 22px filled disc is too small to
                  read comfortably and too heavy to ignore, so it does the
                  worst of both: it pulls the eye off the sentence without
                  being legible itself. It also carries no information, since
                  two or three sentences read top to bottom are already in
                  order.

                  In its place, a thread: a hairline rail with a dot on each
                  beat, the same sequence expressed by position instead of by
                  notation. The last dot wears a soft ring, so the payoff line
                  is marked as the landing point without a word. Each marker
                  sits in a cell exactly one line-height tall and centres
                  inside it, so it lands on the first line at any type size
                  instead of being nudged there by a hand-tuned margin. */}
              {(() => {
                const parts = (Array.isArray(hint)
                  ? hint
                  : typeof hint==="string"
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

// Per-slide narration that never blocks. Pi has one short line about the
// slide's topic but never speaks on mount: it waits silently for the first
// move of the reader's own (a tap, a drag or a scroll) on that slide, then
// speaks once and gets out of the way. Nothing below it is ever gated: every
// slide is fully visible and interactive from the first frame whether or not
// Pi has spoken. Generic and shared by every slide from Trig_S0 to Trig_S8,
// and the same shape as QuadraticModule's `SlideIntro`, with the same shared
// `CoachGuide` companion and the same one-shot window-listener pattern.
function SlideIntro({ dark, beats }) {
  const [open, setOpen] = useState(false)
  const anchorRef = useRef(null)

  // Every slide already visited stays mounted, hidden with display:none, so
  // Previous keeps its answers. This intro arms a listener on `window`, which
  // does not care which slide is on screen: a click on Next is a pointerdown,
  // so the slide being left opens ITS intro while hidden, and its Coach
  // speaks with priority, which by design interrupts whatever else is
  // talking. Two guides then advance their beats against each other, each
  // killing the other's line, and the box on screen appears, dies mid
  // sentence and comes back. With eight or nine slides per module that
  // compounds.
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

// Anti-repeat picker for Pi's inline reaction lines, the same one as in
// QuadraticModule.jsx: small, self-contained, no dependencies. Pass a ref
// (useRef(-1)) local to the one call site so the exact same line never lands
// twice in a row at that spot.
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

// Warm, varied correct-answer lines for the shared `MCQ`'s inline feedback
// panel. Each one names the actual mechanics of this module, the unit circle,
// the sweeping angle, waves, rather than generic praise that could be dropped
// into any other module unchanged.
const TRIG_CORRECT_LINES = [
  "That came off the circle, not off a table. Completely different thing.",
  "You watched where the point actually goes. That is the method.",
  "That is the angle talking, and you heard it.",
  "You looked at the circle instead of the formula. That is the switch.",
  "That instinct is the entire reason the circle beats memorising.",
  "Nailed it. You read the shape of the wave, not a rule about it.",
  "Geometry, not guesswork.",
  "Yes. Sine and cosine are two readings of one point, and you kept them attached to it.",
  "Right. You kept the angle attached to the place it points at, which is the habit.",
  "Correct, and you did not need a single memorised value to get there.",
  "That one. An angle is a position on a circle before it is a number in a table.",
  "Got it. The same circle answers every question in this chapter, which is why it is worth the trouble.",
]

// Encouraging, never-scolding wrong-answer lines for the same panel.
// A SHARED LINE MAY ASK, NEVER DIAGNOSE. This pool is drawn from at random on
// every wrong pick in the module, so no line in it can know which question it
// landed on. Lines that asserted what the reader had just done were therefore
// bluffing on most of the questions they reached, and a line that asserted how
// many options the card held was false wherever a question has fewer. A line
// may ask, or name something worth checking; the sentence that says what
// actually went wrong is the per-question note, written for its own question,
// and it is the only thing allowed to diagnose.
const TRIG_WRONG_LINES = [
  "No. Go and stand where the point stands at that angle.",
  "Not that one. Which axis is that number even measuring.",
  "Not it. Sine and cosine are the two coordinates of one point, so if one of them is wrong the point is somewhere else entirely.",
  "Close. Which quadrant does that angle land in.",
  "Wrong, and nothing bad happens to you. Watch the point as the angle grows.",
  "Not that one. Watch the sweep, do not go hunting for a rule.",
  "No. Degrees or radians. Say which the question is in before you pick.",
  "Close. Draw the angle roughly and check the sign your answer would need.",
  "No. An equation on a circle has more than one answer per lap. How many did the question want.",
  "Not it. Go back to what the slide established and check your answer against it.",
]

// ── The challenge system ─────────────────────────────────────────────────────
// A question that announces itself with the same banner every time and then a
// line rolled from a pool of six generic teases is a dead spot: the line is
// not about the question and not about the lesson, and by the third one it
// stops being read. There is no such pool here.
//
// Two things take its place. A challenge declares what KIND of moment it is,
// a quick check, a trap, a prediction, the last one on this idea, so
// consecutive questions do not look identical. And `bridge` gives Pi a line
// written for THAT question, carrying over from what the slide has just
// taught. A challenge either has something worth saying or Pi says nothing.
const CHALLENGE_FLAVOURS = {
  work:    { icon:"🛠",  label:"Put it to work",          rule:"solid"  },
  quick:   { icon:"⚡",  label:"Quick one",               rule:"dotted" },
  trap:    { icon:"🪤",  label:"Mind the trap",           rule:"dashed" },
  predict: { icon:"🔮",  label:"Call it before you look", rule:"solid"  },
  listen:  { icon:"👂",  label:"Were you listening?",     rule:"dotted" },
  prove:   { icon:"🧾",  label:"Prove it",                rule:"double" },
  last:    { icon:"🏁",  label:"Last one on this",        rule:"solid"  },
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

// No line here says that the options are options. Such a line earns none of
// the reader's attention however well it is drawn, so what is left is what
// pays for itself: the hand-over above the arena, because it is about the
// lesson just left; the hint, because the reader asks for it; and `coachTip`,
// which these components accept and render under the question as Pi's read of
// what is being asked.

// Every slide in this file opened with the same inline eyebrow markup (DM
// Mono 0.82rem, uppercase, tracked), so it is extracted here once: a short
// coloured tick anchors the eyebrow in a flex row, and the label itself is a
// touch larger and more widely tracked. The heading under it is enlarged
// inline at each call site, because the headings differ per slide while the
// eyebrow never did.
function SlideEyebrow({ children, dark, color, center }) {
  const pal = P(dark)
  const col = color || pal.warm
  return (
    <div className="kaus-eyebrow" style={{display:"flex",alignItems:"center",gap:"0.55rem",marginBottom:"1.3rem",
      justifyContent:center?"center":"flex-start"}}>
      <div style={{width:"20px",height:"3px",borderRadius:"2px",background:col,flexShrink:0}}/>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        color:TXT(col, dark),textTransform:"uppercase",letterSpacing:"0.14em"}}>
        {children}
      </div>
    </div>
  )
}

// Shared `MCQ`, backing every discrete question in every Learn slide from
// Trig_S0 to Trig_S8. Pi's reaction lives directly INSIDE this feedback
// panel, the one spot on screen guaranteed visible the instant an option is
// picked, since it is the panel the pick itself opens. A real, small,
// animated Coach instance reacts every time, correct or wrong, and still
// attempts speech through `autoSpeak` as a bonus, but the visible reaction
// never depends on that succeeding. Hint-on-request, inline recolour, inline
// feedback and wrong picks that do not lock are all kept; the tick or cross
// marker on the selected option is what makes the recolour literal rather
// than a plain colour swap.
//
// The question announces itself: a CHALLENGE banner, icon plus word plus
// gradient underline, makes it unmistakable that the slide has shifted from
// reading to being tested, the per-call label is demoted to a small filled
// pill beside it, and Pi opens with a varied one-liner before the first pick.
//
// `correctMsgRef` and `wrongMsgRef` are OPTIONAL shared refs. Created fresh
// inside each instance they only ever stop ONE question repeating itself; a
// slide mounting two questions answerable back to back can pass one shared
// pair so siblings draw from the same memory of what was just said.
// Single-question slides pass nothing and keep private refs.
//
//   `coachTip`  a method reminder (the rule that applies, the trap, what to
//               look at first) that REPLACES Pi's generic tease before the
//               first pick, which leaves the pool as the fallback, not the
//               norm
//   `takeaway`  the one generalisable line worth carrying to the next
//               question, set apart on its own tinted panel above the
//               reasoning rather than closing a paragraph
//
// `flavour` and `bridge` are both read in the body below. A call site passing
// one the component did not declare would be a ReferenceError that takes the
// whole slide down, so they are declared here rather than picked up from
// scope.
// ── The slide verdict ────────────────────────────────────────────────────────
// A slide would otherwise end the same way whether it was walked straight
// through or fought for twenty minutes. Every question on a slide reports how
// it went, first try or not, hint opened or not, and Pi reads that back at
// the foot of the slide.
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
        color:TXT("#A32D2D", dark),marginBottom:"0.3rem"}}>where it went</div>
      <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,
        overflowWrap:"anywhere"}}>{children}</div>
    </motion.div>
  )
}

function MCQInner({given, onHintOpen, q,options,correct,explanation,takeaway,hint,dark,onAnswer,topic="Check the idea",accent,coachTip,
  flavour="work",bridge,
  correctMsgRef:sharedCorrectRef,wrongMsgRef:sharedWrongRef,wrongNote,wrongNotes}){
  const pal=P(dark)
  const [sel,setSel]=useState(null)
  const [shuffled]=useState(()=>{
    const idx=options.map((_,i)=>i)
    for(let i=idx.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]}
    return idx
  })
  const newCorrect=shuffled.indexOf(correct)
  const ok=sel===newCorrect
  const col=accent||pal.sand
  // Pi's reaction, computed once per pick rather than re-rolled on every
  // render, and reused as both the visible feedback header and the exact
  // string handed to the embedded Coach's `message` prop below.
  const [reaction,setReaction]=useState("")
  const localCorrectRef=useRef(-1)
  const localWrongRef=useRef(-1)
  const correctMsgRef=sharedCorrectRef||localCorrectRef
  const wrongMsgRef=sharedWrongRef||localWrongRef

  function pick(i){
    // Locked once correct, and re-tapping the option already selected does
    // nothing, so a double tap does not replay the sound and re-roll Pi's
    // line on top of itself.
    if(ok||sel===i) return // wrong picks stay open for another try
    setSel(i)
    const right = i===newCorrect
    playSound(right?"correct":"wrong")
    setReaction(right?randomVariant(TRIG_CORRECT_LINES,correctMsgRef):randomVariant(TRIG_WRONG_LINES,wrongMsgRef))
    onAnswer(right)
  }

  // The challenge is a self-contained arena: its own bordered, tinted panel
  // with a corner glow, the question in a card of its own at 1.55rem, and the
  // options in a responsive grid with one hue per letter, dealt in one at a
  // time. A question presented as small type followed by a plain list reads
  // as static and gets scrolled past. See _EXPLANATION_STANDARD.md.
  return (
    <div className="kaus-challenge" style={{position:"relative",overflow:"hidden",borderRadius:20,
      border:`2px solid ${col}4d`,padding:"1.25rem clamp(0.8rem, 3.6vw, 1.35rem) 1.35rem",marginTop:"1.2rem",
      background:dark?`linear-gradient(150deg, ${col}16, rgba(0,0,0,0.18) 62%)`
        :`linear-gradient(150deg, ${col}0f, rgba(255,255,255,0.7) 62%)`,
      boxShadow:dark?`0 10px 34px ${col}22`:`0 10px 30px ${col}1a`}}>
      <div aria-hidden="true" style={{position:"absolute",top:-70,right:-60,width:200,height:200,
        borderRadius:"50%",background:col,opacity:dark?0.14:0.09,filter:"blur(60px)",pointerEvents:"none"}}/>
      {/* Pi's hand-over from the lesson sits ABOVE the banner, and the banner
          itself is the shared TrigChallengeHead carrying this question's
          flavour, rather than a second hand-rolled copy of the same markup
          that could only ever say "CHALLENGE". */}
      <TrigChallengeHead dark={dark} col={col} topic={topic} flavour={flavour}/>
      <div className="kaus-cardx" style={{position:"relative",borderRadius:16,padding:"0.95rem 1.1rem",
        border:`1.5px solid ${col}45`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.72)",
        marginBottom:"1rem"}}>
        <AskBlock lead={(sel!==null)?null:(bridge)} node={q} given={given} col={col} dark={dark}/>
        {/* Question first, then Pi's read of it, inside the same card as a
            quiet line rather than a second portrait talking over the
            first. */}
        {/* Pi's read of the question, under the ask. Without this render
            `coachTip` is destructured and shown nowhere, and every read
            written into the banks goes unseen. */}
        <CoachRead tip={coachTip} answered={sel!==null} dark={dark} col={col} id="trig-mcq"/>
      </div>
      {hint&&<div style={{position:"relative"}}><HintButton hint={hint} dark={dark} accent={col} onOpen={onHintOpen}/></div>}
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
              onClick={()=>pick(i)}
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
          className="kaus-ansx kaus-cardx" style={{position:"relative",marginTop:"1rem",padding:"1.05rem 1.2rem",borderRadius:12,
            background:ok?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)"):(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)"),
            border:`2px solid ${ok?"#2D5A4E":"#A32D2D"}`,
            display:"flex",flexDirection:"column",gap:"0.7rem",
            boxShadow:ok?"0 6px 22px rgba(45,90,78,0.18)":"0 6px 22px rgba(163,45,45,0.15)"}}>
          <Coach mood={ok?"correct":"wrong"} message={reaction || (ok?"Correct":"Not quite")} size={36} showBubble={true} autoSpeak dark={dark}/>
          {/* `sel` is the position ON SCREEN after the deal, so it has to be mapped
          back through the order before it can index a source-ordered list. */}
      {!ok && <WrongNote dark={dark}>
        {(wrongNotes && sel!==null && wrongNotes[shuffled[sel]]) || wrongNote}
      </WrongNote>}
          {/* The point first, the working under it. This module shows the
              worked explanation on a wrong pick too, which is a nudge and not
              a spoiler since the question stays open to retry, and the
              takeaway follows the same rule: it is what a reader who has just
              missed the question needs most. Both branches render the shared
              TrigKeep rather than a second copy of this markup. */}
          <TrigKeep dark={dark}>{takeaway}</TrigKeep>
          <ExplainPanel dark={dark}>{explanation}</ExplainPanel>
        </motion.div>
      )}
    </div>
  )
}

// A labeled header separates the coach's reaction from the reasoning, and the
// scoped rule below turns every <strong> already written into these
// explanations into a monospace tinted pill in ITS OWN inline colour, so
// computed values pop out of the prose with no content rewriting. The body is
// set large, because the reader has earned the block by answering. A grey
// pill around a value would chop the sentence into pieces and say only "this
// is a number", so the value keeps its monospace and gains a coloured rule
// underneath, staying inside the sentence that gives it meaning. The header
// is not the opening of the block either: the takeaway states the point above
// it, so this reads as how the point follows rather than as the explanation's
// title.
function ExplainPanel({dark, children}) {
  const pal = P(dark)
  return (
    <div className="mcq-explain">
      <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:color-mix(in srgb, currentColor 26%, var(--emph, #2d5a4e)); }`}</style>
      <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.55rem"}}>
        <span style={{fontSize:"1.12rem"}}>📐</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:pal.sageT}}>How it follows</span>
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.75}}>
        {children}
      </div>
    </div>
  )
}

// The three small shared pieces of the arena, so the question components
// do not each carry their own copy of the banner, the question card and the
// status rail. The head takes `flavour` rather than having a second component bolted
// on beside it: the fixed icon and "CHALLENGE" pair becomes the icon and
// label of the kind of moment this question is, and the underline changes
// weight with it, so two questions in a row are visibly different objects.
// `flavour` defaults to "work", so a call site that passes none renders
// exactly as it did before the prop existed.
function TrigChallengeHead({dark,col,topic,flavour="work"}){
  const c=col||P(dark).sand
  const FLAV=CHALLENGE_FLAVOURS[flavour]||CHALLENGE_FLAVOURS.work
  return (<>
    <div style={{position:"relative",display:"flex",alignItems:"center",justifyContent:"space-between",
      flexWrap:"wrap",gap:"0.5rem",marginBottom:"0.7rem"}}>
      <div style={{display:"flex",alignItems:"center",gap:"0.55rem"}}>
        <span aria-hidden="true" style={{fontSize:"1.12rem",display:"inline-block",
            lineHeight:1,opacity:0.85}}>{FLAV.icon}</span>
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:800,
          letterSpacing:"0.1em",textTransform:"uppercase",color:TXT(c, dark)}}>{FLAV.label}</span>
      </div>
      {topic&&(
        <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:700,
          letterSpacing:"0.06em",textTransform:"uppercase",color:TXT(c, dark),
          background:"transparent",border:`1px solid ${c}55`,
          padding:"0.18rem 0.55rem",borderRadius:20}}>{topic}</span>
      )}
    </div>
    {FLAV.rule==="solid"
      ? <div style={{position:"relative",height:2,width:"100%",borderRadius:2,marginBottom:"0.9rem",
          background:`linear-gradient(90deg, ${c}aa, ${c}00)`}}/>
      : <div style={{position:"relative",height:0,width:"100%",marginBottom:"0.9rem",
          borderTop:`${FLAV.rule==="double"?3:2}px ${FLAV.rule} ${c}`,opacity:0.5}}/>}
  </>)
}

// The one sentence worth carrying leads, at heading size, directly under Pi's
// reaction, and on a wrong answer too: somebody who has just missed the
// question is the reader who most needs the point stated outright before the
// working shows where it comes from.
function TrigKeep({dark,children}){
  const pal=P(dark)
  if(!children) return null
  // THE SAME BLOCK AS THE OTHER TWENTY ONE CHAPTERS. It was a quiet card
  // under a small "The point" label, which read as a footnote to the slide
  // rather than its conclusion.
  return (
    <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
      transition={{delay:0.3,duration:0.4,ease:"easeOut"}}
      style={{borderRadius:16,overflow:"hidden",
        border:`2px solid ${pal.sand}`,
        background:dark?`${pal.sand}1e`:`${pal.sand}10`,
        boxShadow:dark?`0 10px 30px ${pal.sand}26`:`0 8px 24px ${pal.sand}1f`}}>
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
          overflowWrap:"anywhere"}}>{children}</div>
      </div>
    </motion.div>
  )
}

// ── S0: Module intro, concept hook, no UI-mechanic instructions ───────────────
// The concept hook before the first playground. It introduces the CONCEPT
// only, in plain language, before any interactive control has been seen, so
// nothing here tells the reader to drag or tap anything. The layout is a
// single clock-face dial rather than three cards, one big card and three
// more: the real-world examples sit around its rim like hour markers, and the
// core idea sits at its centre.
// Every interactive element states, in one short line each: what it lets you
// change, what to watch while you change it, and what it proves. A playground
// that cannot answer the third one is a toy. Three chips, the third carrying
// the weight.

function Trig_S0({next,dark}){
  const pal=P(dark)
  // THE FIRST SCREEN OF THIS CHAPTER USED TO BE THE ONE PLACE IT BROKE ITS
  // OWN PROMISE. The slide ends on "Nothing here gets explained at you. You
  // drag it first", and until now there was nothing on it to drag: a hand
  // went round on a loop, by itself, while the reader watched. Measured
  // across all twenty two chapters, three of them opened that way, and this
  // was one. The hand is now the reader's. It keeps turning on its own until
  // the first touch, which is what invites the touch, and from then on it
  // goes exactly where they put it.
  const [theta,setTheta]=useState(0)   // degrees, clockwise from straight up
  const [held,setHeld]=useState(false) // has the reader taken hold of it
  const [drag,setDrag]=useState(false)
  const dialRef=useRef(null)
  const norm=a=>{let x=((a+180)%360+360)%360-180; return x}
  const fromPointer=(e)=>{
    const el=dialRef.current; if(!el) return
    const r=el.getBoundingClientRect()
    const dx=e.clientX-(r.left+r.width/2), dy=e.clientY-(r.top+r.height/2)
    if(!r.width) return
    setTheta(Math.atan2(dy,dx)*180/Math.PI+90)
    setHeld(true)
  }
  const MARKERS=[
    {icon:"🎡",label:"A Ferris wheel",angle:-90},
    {icon:"🕰️",label:"A clock’s hands",angle:30},
    {icon:"🎵",label:"A sound wave",angle:150},
  ]
  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"All of this is one point going round a circle. That is the chapter." },
    ]}/>

    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}}>
      <SlideEyebrow dark={dark} color={pal.warm} center>Take hold of it</SlideEyebrow>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,letterSpacing:"-0.015em",
        color:pal.ink,lineHeight:1.25,marginBottom:"1.35rem",textAlign:"center"}}>
        What do a wheel, a clock, and a sound wave have in common?
      </div>
    </motion.div>

    {/* The dial, one hero visual. Real-world examples sit on its rim like
        hour markers; the core idea sits at its centre. Nothing here is a card
        in a row. */}
    <motion.div initial={{opacity:0,scale:0.9}} animate={{opacity:1,scale:1}}
      transition={{delay:0.1,type:"spring",stiffness:200,damping:20}}
      ref={dialRef}
      style={{position:"relative",width:"min(88vw, 360px)",aspectRatio:"1/1",
        margin:"0 auto 1.3rem"}}>

      {/* rim + face */}
      {/* The pair (cos θ, sin θ) sits at the centre of this dial in real
          text, and the examples ride its rim as their own elements. What is
          left for the drawing to say is the one thing the slide is built on
          and the words never state: there is a hand going round, and it
          never stops. */}
      <svg role="img" aria-label="A clock face with twelve tick marks round its rim and a dashed circle just inside it. A single hand sweeps round the face from the centre, carrying one dot at its tip, turning continuously and never stopping."
        viewBox="0 0 200 200" width="100%" height="100%" style={{position:"absolute",inset:0}}>
        <circle cx="100" cy="100" r="82" fill="none" stroke={pal.bdr} strokeWidth={2}/>
        <circle cx="100" cy="100" r="82" fill="none" stroke={pal.warm} strokeWidth={2} strokeDasharray="2,7" opacity={0.6}/>
        {/* faint hour ticks all the way around, clock-style */}
        {Array.from({length:12}).map((_,i)=>{
          const a=(i/12)*2*Math.PI
          const x1=100+72*Math.cos(a), y1=100+72*Math.sin(a)
          const x2=100+80*Math.cos(a), y2=100+80*Math.sin(a)
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={pal.bdr} strokeWidth={1.5}/>
        })}
        {/* the sweeping radius: one point going around, on its own until
            somebody takes hold of it, and theirs after that */}
        <motion.g animate={held?{rotate:theta}:{rotate:360}}
          transition={held?{type:"spring",stiffness:420,damping:34}
                          :{duration:9,repeat:Infinity,ease:"linear"}}
          style={{transformOrigin:"100px 100px"}}>
          <line x1="100" y1="100" x2="100" y2="22" stroke={pal.warm} strokeWidth={2.5} strokeLinecap="round"/>
          <circle cx="100" cy="22" r="6.5" fill={pal.warm} stroke={dark?"#12100c":"#fff"} strokeWidth={2}/>
        </motion.g>
      </svg>

      {/* the core concept, dead center of the dial */}
      <div style={{position:"absolute",left:"50%",top:"50%",transform:"translate(-50%,-50%)",
        width:"58%",textAlign:"center",pointerEvents:"none"}}>
        {/* The mathematical object is the hero. This pair IS the whole
            module, so it gets hero weight at the centre of the dial instead
            of sitting at caption size. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.45rem,6.4vw,2.05rem)",
          color:pal.ink,fontWeight:800,letterSpacing:"-0.02em",lineHeight:1.12}}>
          (<span style={{color:pal.warmT}}>cos θ</span>, <span style={{color:pal.sageT}}>sin θ</span>)
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",color:pal.ink2,
          marginTop:"0.45rem",letterSpacing:"0.02em",lineHeight:1.4}}>
          where that point is
        </div>
      </div>

      {/* the three real-world examples, planted around the rim like hour
          markers */}
      {MARKERS.map((m,i)=>{
        const rad=(m.angle*Math.PI)/180
        // A 5.6rem label centred on a 45% radius reaches past the dial on a
        // phone and takes the page with it. Pulled in to 41% and narrowed,
        // the label stays inside the circle it belongs to at every width.
        const left=50+41*Math.cos(rad), top=50+41*Math.sin(rad)
        return (
          <motion.div key={m.label}
            initial={{opacity:0,scale:0.6}} animate={{opacity:1,scale:1}}
            transition={{delay:0.5+i*0.15,type:"spring",stiffness:300}}
            style={{position:"absolute",left:`${left}%`,top:`${top}%`,
              translate:"-50% -50%",display:"flex",flexDirection:"column",
              alignItems:"center",gap:"0.15rem",width:"5rem"}}>
            <div style={{width:"2.6rem",height:"2.6rem",borderRadius:"50%",
              display:"flex",alignItems:"center",justifyContent:"center",fontSize:"1.3rem",
              background:pal.card,
              border:`1.5px solid ${held&&Math.abs(norm((theta-90)-m.angle))<26?pal.warm:pal.bdr}`,
              transform:held&&Math.abs(norm((theta-90)-m.angle))<26?"scale(1.14)":"scale(1)",
              transition:"transform 0.18s, border-color 0.18s, box-shadow 0.18s",
              boxShadow:held&&Math.abs(norm((theta-90)-m.angle))<26
                ? `0 0 0 4px ${pal.warm}26`
                : (dark?"0 3px 12px rgba(0,0,0,0.4)":"0 3px 10px rgba(0,0,0,0.1)")}}>
              {m.icon}
            </div>
            <div style={{fontSize:"1.03rem",color:pal.ink2,fontWeight:600,textAlign:"center",lineHeight:1.25}}>
              {m.label}
            </div>
          </motion.div>
        )
      })}

      {/* THE WHOLE DIAL IS THE HANDLE, not the hand. A 6px dot that is
          already turning is something a finger cannot land on and something
          Playwright refuses to click, and it would have been the only
          target on the slide. Anywhere inside the circle sets the angle, so
          a reader who grabs at it anywhere gets what they reached for. */}
      <div role="slider" tabIndex={0}
        aria-label="Turn the dial"
        aria-valuemin={-180} aria-valuemax={180}
        aria-valuenow={Math.round(norm(theta))}
        aria-valuetext={`${Math.round(((norm(theta))+360)%360)} degrees round`}
        onPointerDown={e=>{setDrag(true); try{e.currentTarget.setPointerCapture(e.pointerId)}catch{}; fromPointer(e)}}
        onPointerMove={e=>{ if(drag) fromPointer(e) }}
        onPointerUp={e=>{setDrag(false); try{e.currentTarget.releasePointerCapture(e.pointerId)}catch{}}}
        onPointerCancel={()=>setDrag(false)}
        onKeyDown={e=>{
          const k=e.key
          if(k==="ArrowLeft"||k==="ArrowDown"){e.preventDefault(); setHeld(true); setTheta(t=>t-15)}
          else if(k==="ArrowRight"||k==="ArrowUp"){e.preventDefault(); setHeld(true); setTheta(t=>t+15)}
        }}
        style={{position:"absolute",inset:0,borderRadius:"50%",touchAction:"none",
          cursor:drag?"grabbing":"grab",background:"transparent"}}/>
    </motion.div>

    {/* The line that answers the hand. Before anybody touches it, it asks
        for the touch; after that it names whatever the hand is pointing at,
        which is the claim underneath turned into something that happens. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.9}}
      style={{textAlign:"center",fontSize:"1.3rem",color:pal.ink2,marginBottom:"0.5rem",
        lineHeight:1.6,minHeight:"3.2em"}}>
      {!held
        ? <>Take hold of the hand and turn it. It is the only moving part here. Nothing
            else in this chapter moves without it.</>
        : (() => {
            const pointing=MARKERS.find(m=>Math.abs(norm((theta-90)-m.angle))<26)
            return pointing
              ? <>Pointing at <strong style={{color:pal.warmT}}>{pointing.label.toLowerCase()}</strong>.
                  Same hand, same turn, and all you changed was what you read off it.</>
              : <>Keep going. There are three things on this rim and one hand, and it
                  reaches every one of them.</>
          })()}
    </motion.div>

    {/* THE CLAIM USED TO BE THE WHOLE EXPLANATION. One centred line, "All
        three are the same rotation, read off the dial from a different
        angle", and the slide moved on. It is true, it is the point of the
        chapter, and to a reader who does not already know trigonometry it
        is a sentence to nod at, not a thing to understand: nothing on the
        page says WHY a wheel and a sound are the same object. Simone, about
        exactly this habit across the whole project: "ti soffermi più sulla
        quantità che qualità, più a presentare tante informazioni e cose
        all'utente piuttosto che preoccuparti e assicurarti che le capisca
        veramente."
        So one of the three is walked through properly, in the reader's own
        body, a Ferris wheel cabin they have sat in, and the other two are
        hung off it in a sentence each once the idea is already theirs. */}
    <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.95}}
      style={{marginBottom:"1.3rem"}}>
      {/* CUT FROM THREE PARAGRAPHS TO TWO. The dial directly above is the
          figure for all of this, so the words only have to point at it. */}
      <p style={{fontSize:"1.3rem",lineHeight:1.65,color:pal.ink,margin:"0 0 0.7rem"}}>
        Here is what they have in common. Put yourself in a Ferris wheel cabin. The wheel turns
        at a dead steady speed, and you do not rise at a steady speed at all.
      </p>
      {/* THE THREE POSITIONS WERE A LIST INSIDE A SENTENCE.
          Fifteen rendered lines on a phone, and the three places on the wheel
          that the whole idea rests on were three clauses after a colon. They
          are three places on a circle, so they are drawn as three places on a
          circle, with the arrow showing which way the cabin is actually
          moving at each one. The unevenness is visible before it is read. */}
      <div style={{display:"grid",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(210px,100%),1fr))",
        gap:"0.8rem 1rem",marginBottom:"0.85rem"}}>
        <WheelSpot dark={dark} col={pal.warm} at="bottom" label="Down at the bottom">
          You are carried sideways more than up.
        </WheelSpot>
        <WheelSpot dark={dark} col={pal.warm} at="side" label="Halfway round">
          You are climbing as fast as you ever will.
        </WheelSpot>
        <WheelSpot dark={dark} col={pal.warm} at="top" label="Over the top">
          You hang almost level.
        </WheelSpot>
      </div>
      <p style={{fontSize:"1.3rem",lineHeight:1.65,color:pal.ink,margin:"0 0 0.85rem"}}>
        Steady turning, <b style={{color:pal.warmT}}>uneven climbing</b>, which is exactly what
        the dot on the dial above does when you turn the hand by equal steps.
      </p>
      <p style={{fontSize:"1.3rem",lineHeight:1.65,color:pal.ink,margin:0}}>
        Your cabin&rsquo;s height <b>is</b> that dot&rsquo;s height, the same number twice. A
        clock is the same wheel with the cabins taken out; a sound wave is that height written
        down again and again as the turning goes on, which is why it comes out as a row of
        hills. One point, going round, and the whole chapter is asking where it is now and how
        high.
      </p>
    </motion.div>

    {/* THE "ONCE THE DIAL READS EASILY" LIST IS GONE. Three promises about
        what the chapter will later do — read cos and sin off a circle, take
        a tone apart, end on one equation — on the first screen, to a reader
        who has just met the word cosine. Simone on the identical block in
        the functions chapter: "è inutile, la devi togliere tutta". He is
        right, and for the same reason here: a promise about slide 14 is
        information the reader cannot use, cannot check, and will not
        remember, and it buys the page nothing except length.
        The closing slogan went with it ("Nothing here gets explained at
        you. You drag it first."). The slide has just been dragged; saying
        so afterwards is a claim about itself, not teaching. */}
    <Next dark={dark} onClick={next} label="Off the triangle, onto the circle →"/>
  </>
}

// ── S1: Unit circle ──────────────────────────────────────────────────────────
function Trig_S1({next,dark}){
  const pal=P(dark)
  // See the note beside this slide’s closing question.
  const [walked, setWalked] = useState(false)
  // NOT π/4. At 45° cos and sin are the same number, so the chapter's
  // first figure opened reading (0.71, 0.71) with both dashed legs labelled
  // 0.71 and the identity strip reading 0.500 + 0.500 = 1.000: four
  // identical numbers, and nothing on screen saying which is the across one.
  const[theta,setTheta]=useState(35*Math.PI/180)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",8000)},[])

  // Optional auto-preview, off by default: the learner drives the angle by
  // dragging the point.
  const[auto,setAuto]=useState(false)
  const[dragging,setDragging]=useState(false)
  const[hasDragged,setHasDragged]=useState(false)
  const tickRef=useRef(null)
  const svgRef=useRef(null)
  useEffect(()=>{
    if(!auto)return
    tickRef.current=setInterval(()=>setTheta(t=>(t+0.012)%(Math.PI*2)),40)
    return()=>clearInterval(tickRef.current)
  },[auto])

  const W=300,H=300,cx=150,cy=150,r=108
  const px=cx+r*Math.cos(-theta)
  const py=cy+r*Math.sin(-theta)
  const cosV=Math.cos(theta),sinV=Math.sin(theta)
  // THE SIN READOUT CAN WALK OFF THE FIGURE. It is parked 19px to one side
  // of the point and the sign of cos picks which side, which is right in the
  // middle of the turn and wrong at the ends of it: near 0 degrees and near
  // 180 the point is already against the edge of the circle, so the label
  // goes out over it. Measured at 358 degrees, the label hung 17px outside
  // the 300px frame. The side is chosen by the room that is actually there,
  // and the sign of cos only decides it when both sides have room. 48 is the
  // widest the label gets: five characters of Fraunces 700 at 19px.
  const SIN_W = 48
  const sinRight = cosV >= 0
    ? (px + 19 + SIN_W <= W || px - 19 - SIN_W < 0)
    : (px - 19 - SIN_W < 0 && px + 19 + SIN_W <= W)
  const thetaDeg=Math.round(theta*180/Math.PI)

  // Quadrant color
  const qCol=thetaDeg<=90?"#d04808":thetaDeg<=180?pal.sage:thetaDeg<=270?"#7050d0":"#2060c0"
  const springT=dragging?{duration:0}:{type:"spring",stiffness:90,damping:15}

  function angleFromClient(clientX,clientY){
    const svg=svgRef.current
    if(!svg) return theta
    const rect=svg.getBoundingClientRect()
    const scaleX=W/rect.width,scaleY=H/rect.height
    const x=(clientX-rect.left)*scaleX,y=(clientY-rect.top)*scaleY
    let a=-Math.atan2(y-cy,x-cx)
    if(a<0) a+=Math.PI*2
    return a
  }
  function onDragDown(e){
    e.currentTarget.setPointerCapture(e.pointerId)
    setAuto(false); setDragging(true); setHasDragged(true)
    setTheta(angleFromClient(e.clientX,e.clientY))
  }
  function onDragMove(e){ if(dragging) setTheta(angleFromClient(e.clientX,e.clientY)) }
  function onDragUp(){ setDragging(false) }
  // The same walk round the circle, from the keyboard. Dragging the point is
  // the only control this slide has, so without this a reader without a
  // pointer cannot move the angle at all. One press is a degree, shift or
  // page is fifteen, and Home and End are the two ends of the turn.
  function onDragKey(e){
    // theta is in radians everywhere else in this component, so the step
    // has to be too: adding 1 to it moved the point 57 degrees, and End
    // computed 360, which wrapped straight back to Home.
    const step = (e.shiftKey ? 15 : 1) * Math.PI/180
    let next
    if(e.key==="ArrowRight"||e.key==="ArrowUp") next = theta + step
    else if(e.key==="ArrowLeft"||e.key==="ArrowDown") next = theta - step
    else if(e.key==="PageUp") next = theta + 15*Math.PI/180
    else if(e.key==="PageDown") next = theta - 15*Math.PI/180
    else if(e.key==="Home") next = 0
    else if(e.key==="End") next = 2*Math.PI - Math.PI/180
    else return
    e.preventDefault(); e.stopPropagation()
    setAuto(false); setHasDragged(true)
    setTheta(((next % (2*Math.PI)) + 2*Math.PI) % (2*Math.PI))
  }


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        // The headline under this sets up a reversal: "They taught you sin
        // and cos using triangles. That's not what they are." The beat was
        // answering it before it had been asked, so the reversal landed on a
        // reader who already knew. It now sends them to the dial, which is
        // where the answer is meant to come from.
        text:"Turn the hand yourself before you read a word. The slide only works in that order." },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.warm} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Trigonometry</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
          They taught you sin and cos using triangles.
          <span style={{color:pal.warmT}}> That’s not what they are.</span>
        </div>
        {/* THE THREAD: the slide opens from what the last one left in the
            reader's hands, so the chapter reads as one lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          You turned the hand and watched how high the dot sat. Those two readings, how far
          across and how far up, <b style={{color:pal.warmT}}>are</b> cos and sin. Nothing is
          about to be added to that; the rest of this slide is just you catching the dot in the
          act.
        </div>
        {/* One paragraph here would carry four beats, a triangle metaphor,
            the definition and a list of applications. Lead line plus two
            chips: same substance, one idea at a time. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.75,marginBottom:"0.6rem"}}>
          A triangle is a frozen moment. sin and cos describe{" "}
          <strong style={{color:pal.warmT}}>rotation</strong>: where a point ends up
          after spinning around a circle.
        </div>
        <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap"}}>
          {["waves","sound","electricity","light","orbits"].map(w=>(
            <span key={w} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
              color:pal.warmT,background:dark?`${pal.warm}1c`:`${pal.warm}12`,
              border:`1px solid ${pal.warm}66`,borderRadius:16,padding:"0.2rem 0.62rem"}}>{w}</span>
          ))}
          <span style={{fontSize:"1.12rem",color:pal.ink2,alignSelf:"center"}}>all come from this one idea</span>
        </div>
      </div>
    </motion.div>

    {/* The hero is the coordinate pair itself, live, popping on every change,
        with the two words of instruction on a pill instead of a sentence
        buried in the readout strip below the graph. */}
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
      style={{textAlign:"center",marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.15,letterSpacing:"-0.02em"}}>
        (<motion.span key={`c${num2(cosV)}`} initial={{scale:1.18}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:18}}
          style={{display:"inline-block",color:pal.warmT}}>{num2(cosV)}</motion.span>
        ,{" "}
        <motion.span key={`s${num2(sinV)}`} initial={{scale:1.18}} animate={{scale:1}}
          transition={{type:"spring",stiffness:420,damping:18}}
          style={{display:"inline-block",color:pal.sageT}}>{num2(sinV)}</motion.span>)
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",color:pal.ink2,marginTop:"0.25rem"}}>
        = (<span style={{color:pal.warmT}}>cos</span> <span style={{color:TXT(qCol, dark),fontWeight:700}}>{thetaDeg}°</span>,{" "}
        <span style={{color:pal.sageT}}>sin</span> <span style={{color:TXT(qCol, dark),fontWeight:700}}>{thetaDeg}°</span>)
      </div>
      {!hasDragged&&(
        <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.7rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{rotate:[0,360]}} transition={{duration:2.6,repeat:Infinity,ease:"linear"}}
            style={{display:"inline-block"}}>↻</motion.span>
          Spin the point
        </div>
      )}
    </motion.div>

    {/* ── Interactive circle: warm card, no dark bg ── */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
        border:`2px solid ${qCol}55`,
        boxShadow:dark?`0 8px 40px ${qCol}33`:`0 8px 32px ${qCol}22`,
        transition:"border-color 0.5s,box-shadow 0.5s"}}>

      {/* Coloured header: changes with quadrant */}
      <motion.div
        animate={{background:
          thetaDeg<=90?"linear-gradient(135deg,#7a3010,#b04820)":
          thetaDeg<=180?"linear-gradient(135deg,#1a3a28,#2a5e3e)":
          thetaDeg<=270?"linear-gradient(135deg,#2a1840,#4a2870)":
          "linear-gradient(135deg,#0e2040,#1a3868)"
        }}
        transition={{duration:0.4}}
        className="kaus-cardx" style={{padding:"0.85rem 1.3rem",
          display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            color:"rgba(255,255,255,0.7)",marginBottom:"0.12rem"}}>
            Unit circle · θ = {thetaDeg}°
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:"#fff",fontWeight:700}}>
            {(thetaDeg%90===0)?"On an axis: one coordinate is exactly 0":
             thetaDeg<90?"Quadrant 1: both positive":
             thetaDeg<180?"Quadrant 2: cos negative":
             thetaDeg<270?"Quadrant 3: both negative":
             "Quadrant 4: sin negative"}
          </div>
        </div>
        {/* These two readouts carry one colour per function, matching each
            one's dashed projection line, so a number and its picture always
            agree. Swapping colour with their own sign instead turns a
            negative cos green, which is exactly sin's colour and the same
            green as the sin projection line in the graph below. */}
        <div style={{display:"flex",gap:"1rem"}}>
          <div style={{textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:"rgba(255,255,255,0.62)"}}>cos θ</div>
            {/* THESE TWO NUMBERS SIT ON THE DARK GRADIENT ABOVE, NOT ON THE
                PAGE. TXT walks a hue toward the page's opposite, so in light
                mode it handed back the dark-surface variants and printed
                #9e4e0f and #1c7247 on a near-black band: measured 1.57:1,
                the worst contrast in the app, on the readout the whole slide
                is about. These are the light-band values, measured against
                the lightest stop of all four quadrant gradients: 3.96 and
                4.22, against the 3.0 large bold type needs. */}
            <div style={{color:"#ffd2a8",
              fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,lineHeight:1}}>
              {cosV.toFixed(3)}
            </div>
          </div>
          <div style={{textAlign:"center"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
              color:"rgba(255,255,255,0.62)"}}>sin θ</div>
            <div style={{color:"#a8f0cc",
              fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:700,lineHeight:1}}>
              {sinV.toFixed(3)}
            </div>
          </div>
        </div>
      </motion.div>

      {/* SVG, light background */}
      <div style={{background:dark?"#1a1610":"#faf7f0"}}>
        {/* Grab anywhere in the diagram and drag: the point IS θ, so no
            separate slider is needed */}
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%"
          style={{display:"block",cursor:dragging?"grabbing":"grab",touchAction:"none"}}
          tabIndex={0} role="slider" aria-label="the angle round the circle, in degrees"
          aria-valuemin={0} aria-valuemax={360} aria-valuenow={Math.round(theta*180/Math.PI)}
          aria-valuetext={`${Math.round(theta*180/Math.PI)} degrees`} onKeyDown={onDragKey}
          onPointerDown={onDragDown} onPointerMove={onDragMove}
          onPointerUp={onDragUp} onPointerCancel={onDragUp}>
          {/* Invisible full-canvas hit area so a tap anywhere, not only
              exactly on the dot, grabs it */}
          <rect x={0} y={0} width={W} height={H} fill="transparent"/>
          {/* Subtle grid */}
          {[-1,-0.5,0.5,1].map(v=>[
            <line key={`h${v}`} x1={cx+r*v} y1={20} x2={cx+r*v} y2={H-20}
              stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>,
            <line key={`vv${v}`} x1={20} y1={cy+r*v} x2={W-20} y2={cy+r*v}
              stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
          ])}

          {/* Quadrant fill */}
          <motion.path
 initial={{fill:qCol}}            d={`M ${cx},${cy} L ${cx+r},${cy} A ${r},${r} 0 ${theta>Math.PI?1:0},0 ${px},${py} Z`}
            animate={{fill:qCol}} transition={{duration:0.4}}
            opacity={0.08}/>

          {/* This is the unit circle where a drawn frame pays off most
              plainly: the slide's entire job is reading cos and sin AS
              LENGTHS off the two dashed projections, and the live readouts
              are decimals, so two hairlines with a lone −1 and 1 caption are
              not enough. The circle has radius r, so one unit is exactly r
              pixels in BOTH directions; minPx is opened up to 40 so the step
              lands on 0.5 rather than 0.25. */}
          <Axes ox={cx} oy={cy} W={W} H={H} sx={r} sy={r} dark={dark} minPx={40} part="lines"/>

          {/* Unit circle */}
          <circle cx={cx} cy={cy} r={r} fill="none"
            stroke={dark?"rgba(255,255,255,0.2)":"rgba(0,0,0,0.15)"} strokeWidth={2}/>

          {/* Trailing arc: shows the path swept */}
          <path d={`M ${cx+r},${cy} A ${r},${r} 0 ${theta>Math.PI?1:0},0 ${px},${py}`}
            fill="none" stroke={qCol} strokeWidth={3} opacity={0.35} strokeLinecap="round"/>

          {/* cos projection */}
          <motion.line initial={{x2:px,y2:py,y1:py}} x1={cx} y1={py} x2={px} y2={py}
            stroke={pal.warm} strokeWidth={3} strokeDasharray="7,4" opacity={0.9}
            animate={{x2:px,y2:py,y1:py}} transition={springT}/>
          {/* sin projection */}
          <motion.line initial={{x1:px,x2:px,y2:py}} x1={px} y1={cy} x2={px} y2={py}
            stroke={pal.sage} strokeWidth={3} strokeDasharray="7,4" opacity={0.9}
            animate={{x1:px,x2:px,y2:py}} transition={springT}/>
          {/* Radius */}
          <motion.line initial={{x2:px,y2:py}} x1={cx} y1={cy} x2={px} y2={py}
            stroke={dark?"rgba(255,255,255,0.55)":"rgba(0,0,0,0.4)"} strokeWidth={2.5}
            animate={{x2:px,y2:py}} transition={springT}/>

          {/* Angle arc */}
          <path d={`M ${cx+32},${cy} A 32,32 0 ${theta>Math.PI?1:0},0 ${cx+32*Math.cos(-theta)},${cy+32*Math.sin(-theta)}`}
            fill="none" stroke={qCol} strokeWidth={2} opacity={0.6}/>
          <text x={cx+46*Math.cos(-theta/2)} y={cy-46*Math.sin(theta/2)+5}
            fontSize={15} fontFamily="DM Mono"
            fill={qCol} textAnchor="middle" fontWeight={700}>θ</text>

          {/* Glow behind point */}
          <motion.circle initial={{cx:px,cy:py}} cx={px} cy={py} r={22}
            fill={qCol} opacity={0.14}
            animate={{cx:px,cy:py}} transition={springT}/>
          {/* The affordance is visual. A halo breathes under the handle until
              the first drag, in place of a sentence under the graph asking
              for one. */}
          {!hasDragged&&!auto&&(
            <motion.circle initial={{r:16,opacity:0.8}} cx={px} cy={py} r={16} fill="none" stroke={qCol} strokeWidth={2.5}
              animate={{r:[16,30,16],opacity:[0.8,0,0.8]}}
              transition={{duration:1.9,repeat:Infinity,ease:"easeOut"}}/>
          )}
          {/* Point: drag this, or anywhere in the circle, to set θ
              directly */}
          <motion.circle initial={{cx:px,cy:py}} cx={px} cy={py} r={12}
            fill={qCol} stroke={dark?"#1a1610":"#faf7f0"} strokeWidth={3}
            animate={{cx:px,cy:py}} transition={springT}/>

          {/* Live coordinate labels: values meant to be watched sit at 18px
              and up, not at axis-number size. */}
          {/* THE TWO READOUTS CAN LAND ON EACH OTHER. cos is parked beside
              the midpoint of the horizontal leg and sin beside the midpoint
              of the vertical one, and at the angles where the point is close
              to an axis those two midpoints are nearly the same height:
              measured, 0.82 and 0.57 overlapped by 16px. The sin label steps
              away by a line when that happens, and nowhere else. */}
          <motion.text
            animate={{x:(cx+px)/2,y:py+(sinV<=0?24:-14)}}
            transition={springT}
            fontSize={19} fontFamily="Fraunces,serif"
            fill={pal.warm} fontWeight={700} textAnchor="middle"
            stroke={dark?"#1a1610":"#faf7f0"} strokeWidth={3} paintOrder="stroke">
            {num2(cosV)}
          </motion.text>
          <motion.text
            animate={{x:px+(sinRight?19:-19),
              y:(Math.abs(((cy+py)/2+5)-(py+(sinV<=0?24:-14)))<21
                ? (cy+py)/2+5+(sinV<=0?-23:23)
                : (cy+py)/2+5)}}
            transition={springT}
            fontSize={19} fontFamily="Fraunces,serif"
            fill={pal.sage} fontWeight={700} textAnchor={sinRight?"start":"end"}
            stroke={dark?"#1a1610":"#faf7f0"} strokeWidth={3} paintOrder="stroke">
            {num2(sinV)}
          </motion.text>
          {/* The numbers go on last: an SVG has no z-index, so drawn
              where the axes are they end up under the curve. */}
          <Axes ox={cx} oy={cy} W={W} H={H} sx={r} sy={r} dark={dark} minPx={40} bg={dark?"#1a1610":"#faf7f0"} part="labels"/>
        </svg>
      </div>

      {/* Readout: no separate slider, the point above IS the control */}
      <div style={{padding:"0.8rem 1.2rem",
        background:dark?"rgba(0,0,0,0.1)":"rgba(255,255,255,0.8)",
        borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
            color:pal.ink2,lineHeight:1.6}}>
            {!hasDragged&&!auto&&<span style={{color:TXT(qCol, dark),fontWeight:700}}>Where does the point land?</span>}
            {/* The bands are the value's own precision, not a loose 5°:
                at 5° the readout beside this line already prints cos 0.996
                and sin 0.087, and on an axis the point is in no quadrant
                at all. */}
            {hasDragged&&!auto&&thetaDeg===0&&"Right at the start, (1,0): cos = 1, sin = 0."}
            {hasDragged&&!auto&&(thetaDeg===90||thetaDeg===180||thetaDeg===270||thetaDeg===360)&&"On an axis: one of the two coordinates is exactly 0."}
            {hasDragged&&!auto&&thetaDeg>0&&thetaDeg<90&&`Q1: both positive. x=${num2(cosV)}, y=${num2(sinV)}.`}
            {hasDragged&&!auto&&thetaDeg>90&&thetaDeg<180&&"Q2: x goes negative, so cos is negative."}
            {hasDragged&&!auto&&thetaDeg>180&&thetaDeg<270&&"Q3: both negative, below and left."}
            {hasDragged&&!auto&&thetaDeg>270&&thetaDeg<360&&"Q4: x positive again, y still negative."}
            {auto&&<span style={{color:TXT(qCol, dark),fontWeight:700}}>Rotating on its own. Drag to take control.</span>}
          </div>
          {/* "Auto" names a mode, not an action, so the only way to find out
              what the control does is to press it. The label says what it
              does instead, and at 0.95rem it is legible beside the 1.15rem
              line next to it rather than reading as fine print. */}
          {!auto&&<motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}}
            onClick={()=>setAuto(true)}
            style={{minHeight:44,background:"none",border:`1.5px solid ${pal.bdr}`,borderRadius:6,
              padding:"0.3rem 0.8rem",fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              color:pal.ink2,cursor:"pointer",flexShrink:0,marginLeft:"0.8rem"}}>
            Spin it for me
          </motion.button>}
        </div>

        {/* The card under this slide claims cos²θ+sin²θ=1 is "just
            Pythagoras", and this strip is what shows it HOLDING: it
            recomputes from the two live values while the point is dragged,
            both squares swing wildly, and the total never moves off 1.000.
            The invariant becomes something to watch refuse to change, which
            is the whole point of the identity. */}
        <div style={{marginTop:"0.7rem",display:"flex",alignItems:"center",justifyContent:"center",
          gap:"0.45rem",flexWrap:"wrap",padding:"0.6rem 0.8rem",borderRadius:12,
          background:dark?"rgba(168,137,62,0.13)":"rgba(168,137,62,0.11)",
          border:`1.5px solid ${pal.sand}`}}>
          <motion.span key={`cq${num2(cosV)}`} initial={{scale:1.2}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:18}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
              fontWeight:800,color:pal.warmT}}>
            {(cosV*cosV).toFixed(3)}
          </motion.span>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2}}>+</span>
          <motion.span key={`sq${num2(sinV)}`} initial={{scale:1.2}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:18}}
            style={{display:"inline-block",fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",
              fontWeight:800,color:pal.sageT}}>
            {(sinV*sinV).toFixed(3)}
          </motion.span>
          <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:pal.ink2}}>=</span>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",fontWeight:800,color:pal.sandT}}>
            {(cosV*cosV+sinV*sinV).toFixed(3)}
          </span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.12rem",fontWeight:700,color:pal.sandT}}>
            always
          </span>
        </div>
        {/* A playground states what it PROVES, not just what it does. One
            line, and it names the thing to keep an eye on. */}
        <div style={{marginTop:"0.5rem",textAlign:"center",fontSize:"1.2rem",
          color:pal.ink,lineHeight:1.6}}>
          Spin anywhere you like: <b style={{color:pal.warmT,fontWeight:800}}>both squares</b> swing,
          the <b style={{color:pal.sandT,fontWeight:800}}>total</b> never leaves 1.000.
        </div>
      </div>
    </motion.div>

      </>},
      {cue:"The definition the circle has just drawn", node:<>
    {/* This slide's load-bearing idea is a DEFINITION, and as a small caption
        under the live pair, or as the LevelBadge at the very bottom after the
        question is already answered, it is barely readable. It gets hero
        treatment here: the two equations at 2.3rem in the colours their own
        dashed projection lines wear in the graph, what they MEAN in plain
        words, and the line about when to reach for it that turns a definition
        into a tool. */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.28}}
      style={{borderRadius:16,marginBottom:"1rem",overflow:"hidden",
        border:`2px solid ${pal.sand}`,
        boxShadow:dark?`0 6px 26px ${pal.sand}30`:`0 6px 20px ${pal.sand}22`}}>
      {/* THE BEAT'S CUE DIRECTLY ABOVE THIS CARD ALREADY READS "the
          definition the circle has just drawn", so this banner printed the
          word "definition" a second time two lines later. It carries the
          claim the card is actually making instead. */}
      <div style={{background:`linear-gradient(120deg, ${pal.sandF}, ${pal.sandF}bb)`,
        padding:"0.6rem 1.2rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
        fontWeight:800,letterSpacing:"0.12em",textTransform:"uppercase",color:"#fff"}}>
        Coordinates, not ratios
      </div>
      <div className="kaus-cardx" style={{padding:"1.1rem 1.25rem",background:dark?`${pal.sand}12`:`${pal.sand}08`}}>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(190px, 100%), 1fr))",gap:"0.7rem"}}>
          {[
            {col:pal.warm,eq:<>cos θ = <em style={{fontStyle:"normal"}}>x</em></>,
             say:<>how far <b style={{color:pal.warmT,fontWeight:800}}>across</b> the point sits</>},
            {col:pal.sage,eq:<>sin θ = <em style={{fontStyle:"normal"}}>y</em></>,
             say:<>how far <b style={{color:pal.sageT,fontWeight:800}}>up</b> the point sits</>},
          ].map(({col,eq,say},i)=>(
            <div key={i} style={{borderRadius:12,padding:"0.85rem 1rem",textAlign:"center",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.75rem,7.2vw,2.3rem)",fontWeight:800,
                color:TXT(col, dark),lineHeight:1.1,letterSpacing:"-0.02em"}}>{eq}</div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.5,marginTop:"0.3rem"}}>{say}</div>
            </div>
          ))}
        </div>
        <div style={{marginTop:"0.9rem",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
          Not a ratio you look up. A <b style={{color:pal.sandT,fontWeight:800}}>pair of coordinates</b> you
          read off a picture.
        </div>
        <div style={{marginTop:"0.5rem",padding:"0.7rem 0.95rem",borderRadius:12,
          borderLeft:`5px solid ${pal.sand}`,background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.7)"}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT}}>Reach for it when</span>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.65,marginTop:"0.25rem"}}>
            an angle is past 90°, where no triangle exists any more. The circle still has a point
            there, so cos and sin still have values, and <strong style={{color:pal.sageT}}>their signs come free with the quadrant</strong>.
          </div>
        </div>
      </div>
    </motion.div>

      </>},
      {cue:"Three things that follow from it", node:<>
    {/* ── Three consequences, typographic ── */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
      transition={{delay:0.35,duration:0.5}}>
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"1rem"}}>
        {[
          {col:pal.warm,sym:"cos²θ + sin²θ = 1",
           /* Five flat lines would carry the referent, the substitution, the
              check and the punchline all at one weight. Same substance,
              restructured: a hero claim, the substitution on its own tinted
              line, and the punchline set apart. */
           idea:<>
             <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5,marginBottom:"0.5rem"}}>
               The total you just watched <b style={{color:pal.warmT,fontWeight:800}}>refuse to move</b> is this identity.
             </div>
             <div style={{fontSize:"1.2rem",fontWeight:600,color:pal.ink,lineHeight:1.65,marginBottom:"0.5rem"}}>
               The point sits on a circle of radius 1, and that circle <em>is</em> x² + y² = 1.
             </div>
             <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
               color:pal.warmT,padding:"0.55rem 0.8rem",borderRadius:9,
               background:dark?`${pal.warm}18`:`${pal.warm}0c`,border:`1px solid ${pal.warm}44`}}>
               x = cos θ, y = sin θ → (cos θ)² + (sin θ)² = 1 ✓
             </div>
             <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.65,marginTop:"0.5rem"}}>
               Not a mysterious trig fact: <b style={{color:pal.warmT,fontWeight:800}}>Pythagoras</b> on a radius-1 circle.
             </div>
           </>},
          {col:pal.sage,sym:"Period = 2π",
           idea:"One full turn puts the point back where it started, so sine and cosine repeat every 2π: 2π radians is exactly one turn. Tangent is the exception, and for a reason you can see on the circle: it repeats after only π, because half a turn flips the sign of both coordinates and their ratio does not notice."},
          {col:"#7050d0",sym:"Every wave ↔ this circle",
           idea:"Sound, light, AC current. Every one of them is a point tracing this circle at some speed. Different frequency, same circle."},
        ].map(({col,sym,idea},i)=>(
          <motion.div key={i}
            initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}}
            transition={{delay:0.4+i*0.08}}
            className="kaus-cardx" style={{borderRadius:12,padding:"0.9rem 1.1rem",
              border:`1.5px solid ${col}33`,
              background:dark?`${col}0d`:`${col}07`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
              color:TXT(col, dark),fontWeight:800,marginBottom:"0.45rem",letterSpacing:"-0.01em"}}>{sym}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.75}}>{idea}</div>
          </motion.div>
        ))}
      </div>
    </motion.div>
      </>},
    ]} onDone={()=>setWalked(true)}/>
    {/* THE QUESTION WAS OPEN WHILE THE TEACHING WAS STILL FOLDED. Written
        after the route, it rendered from the first frame, above beats the
        reader had not reached: on the circle slide the definition cos θ = x,
        sin θ = y was still behind its cue while the question asking for cos
        and sin sat open underneath. A question waits for the route it is
        about. */}
    {walked && (<>

    {/* Flavour "trap": option B is the correct pair with its two numbers
        swapped, which is the mistake this whole slide exists to stop. The
        bridge hands over from the definition card immediately above it. */}
    {/* The options are parallel, and the reasoning lives in the hint going in
        and the explanation coming out. A correct option carrying the only
        parenthetical on the grid is also its longest line, and can be picked
        on shape alone without reading a single value. */}
    {/* A first sentence narrating the drag the reader has just done spends the
        line on describing the screen back to the person looking at it; the
        callback survives as a clause. */}
    <MCQ dark={dark} topic="Naming the coordinates" accent={pal.warm} flavour="trap"
      coachTip="There is no triangle down there. The definition only ever wanted coordinates."
      q={<>At <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>θ = 270°</b> the point sits at the bottom of the
        circle: <b style={{color:pal.ink,fontWeight:800}}>(0, −1)</b>. What are <b style={{color:pal.warmT,fontWeight:800}}>cos θ</b> and{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>sin θ</b>?</>}
      options={[
        "cos = 0, sin = −1",
        "cos = −1, sin = 0",
        "cos = 0, sin = 1",
        "cos = −1, sin = −1",
      ]}
      wrongNotes={[
        null,
        "The two coordinates were read the wrong way round. cos is the ACROSS reading and sin the UP one, and at the bottom of the circle the point has gone nowhere across.",
        "That is the TOP of the circle. At 270° the point hangs below the centre, so the up reading comes out negative.",
        "No point on a unit circle can read −1 both ways: that would put it √2 from the centre, and every point on the circle sits exactly 1 away.",
      ]}
      correct={0}
      explanation={<>
        <ExFacts dark={dark} accent={pal.warm} items={[
          { term:"cos 270° = 0", read:"is the x, the across number in the pair (0, −1)." },
          { term:"sin 270° = −1", read:"is the y, the up number, a full unit below centre.", color:pal.sageT },
        ]}/>
        <ExNote dark={dark} accent={pal.warm} label="Notice what you did not do">
          There is <strong>no triangle</strong> at 270°, and none was needed. The point still has
          coordinates, and coordinates are all the definition ever asked for.
        </ExNote>
      </>}
      takeaway={<>Any angle at all, however large or negative, has a cos and a sin, because the point always has an x and a y.</>}
      hint={[
        <>Nothing here has to be calculated. The prompt already hands you the point.</>,
        <>All that is left is matching two numbers to two names, so decide which <strong>axis</strong> each name belongs to first.</>,
      ]}
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Nothing here has to be recalled. The prompt already gives you the point, and cos and sin are its two coordinates, in the order coordinates are always written.")}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
        The circle is the definition. Trig values are coordinates: geometry, not memorisation.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="cos θ = x · sin θ = y · on the unit circle · period 2π"/>
      <Next dark={dark} onClick={next} label="The angles you can get exactly →"/>
    </motion.div>}
    </>)}
  </>
}

function Trig_S2({next,dark}){
  const pal=P(dark)
  // See the note beside this slide’s closing question.
  const [walked, setWalked] = useState(false)
  const[picked,setPicked]=useState(null)
  const[ans,setAns]=useState(null)
  // Five first-quadrant angles leave the sixteen entries of the standard
  // table looking like sixteen things to learn, and S5's cos(x) = −√2/2
  // question needs the missing twelve. `refQ` drives the reflection widget
  // below, which generates the other three quadrants from whichever
  // first-quadrant angle is in hand.
  const[refQ,setRefQ]=useState(0)
  const[touchedRef,setTouchedRef]=useState(false)
  // The reflection widget asks before it answers. A quadrant chip only moves
  // the point; the two signs stay withheld until they are called, one card
  // each, and the card then marks the call and names the half of the circle
  // that decided it. Printing the signs straight from the chip would have the
  // picture give away the thing it exists to make the reader work out.
  // Nothing is gated behind getting it right, and the magnitudes are never
  // hidden, because the size is the part the reference angle hands over for
  // free.
  const[sgn,setSgn]=useState({cos:null,sin:null})
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=280,H=280,cx=140,cy=140,r=100

  // These values are written the way they are printed: a root sign and a
  // slash. Handed to a screen reader as characters they come out as a pause
  // and a stroke, so the spoken layer says the words.
  const sayVal = v => String(v).replace(/\u221a/g,"root ").replace(/\//g," over ")
  const specials=[
    {deg:0,   rad:"0",      cos:"1",     sin:"0",     col:pal.warm,   label:"0°"},
    {deg:30,  rad:"π/6",    cos:"√3/2",  sin:"1/2",   col:"#d04808",  label:"30°"},
    {deg:45,  rad:"π/4",    cos:"√2/2",  sin:"√2/2",  col:pal.sage,   label:"45°"},
    {deg:60,  rad:"π/3",    cos:"1/2",   sin:"√3/2",  col:"#2060c0",  label:"60°"},
    {deg:90,  rad:"π/2",    cos:"0",     sin:"1",     col:"#7050d0",  label:"90°"},
  ]

  // Geometric insight for each. Every entry leads with the cut that produces
  // the triangle rather than with the triangle's NAME: the name is the one
  // part a reader cannot use, while the cut is what makes the values obvious.
  const insights=[
    "You have not moved yet. Still parked at (1,0), so cos is the whole width and sin has nothing to report.",
    "Fold an equilateral triangle down the middle: the base is cut to 1, the hypotenuse is still 2, so Pythagoras gives the height √(2²−1²) = √3. Sides 1, √3, 2, and dividing through by 2 stands it on the unit circle. That one fold settles two rows at once: this one, and 60° read from the other corner.",
    "A square, cut corner to corner: sides 1, 1, √2. Divide by √2 and both legs come back the same, which is the one angle where cos and sin stop arguing.",
    "Same triangle, other corner. Walk from 30° round to 60° and cos and sin just swap jobs.",
    "A quarter turn and you are straight up at (0,1). Nothing across, everything up.",
  ]

  const cur = picked!==null ? specials[picked] : null


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"Five rows in the table. Two of them you can see without lifting a pen, and the other three fall out of a folded triangle and a halved square." },
    ]}/>
    {/* A route: one beat at a time, the way on says where it goes, and
        nothing the reader has not reached yet sits below them. */}
    <Path stack dark={dark} col={pal.sage} beats={[
      {node:<>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sage}>Special Angles</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sage}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
          Don’t memorise the table.<br/>
          <span style={{color:TXT(pal.sage, dark)}}>Understand two triangles.</span>
        </div>
        {/* THE THREAD: the slide opens from what the last one left in the
            reader's hands, so the chapter reads as one lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          Reading the dot off the circle works at any angle you like, and gives you a decimal.
          At a handful of angles you can do better than read: you can work the value out{" "}
          <b style={{color:TXT(pal.sage, dark)}}>exactly</b>, with no calculator anywhere near
          it. Two of them, 0° and 90°, are free, because the point is sitting on an axis
          and you can see both readings. The three in between come out of two triangles you
          could draw from memory.
        </div>
        {/* The two triangles are the substance, so they become two cards, and
            the instruction moves to the pill below rather than sharing a
            paragraph with them. */}
        {/* Two fixed columns gave each card about 140px on a phone, and the
            sentence underneath each ratio came out two or three words to a
            line. The cards stack instead wherever a column would fall under
            190px, and sit side by side everywhere else. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(190px,100%),1fr))",gap:"0.6rem"}}>
          {[
            // The two cards said where each triangle comes from and left the
            // ratio to be taken on trust, on a slide whose own instruction is
            // “don’t memorise the table”. One line of Pythagoras each and the
            // numbers are the reader’s.
            {col:pal.warm,name:"30-60-90",sides:"1 : √3 : 2",
             from:"half an equilateral triangle of side 2: the base halves to 1, so the height is √(4−1)"},
            {col:pal.sage,name:"45-45-90",sides:"1 : 1 : √2",
             from:"a unit square cut corner to corner: the diagonal is √(1+1)"},
          ].map(({col,name,sides,from})=>(
            <div key={name} style={{borderRadius:12,padding:"0.7rem 0.8rem",textAlign:"center",
              border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,color:TXT(col, dark),lineHeight:1.15}}>{name}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:700,
                color:pal.ink,marginTop:"0.2rem"}}>{sides}</div>
              <div style={{fontSize:"1.03rem",color:pal.ink2,lineHeight:1.4,marginTop:"0.2rem"}}>{from}</div>
            </div>
          ))}
        </div>
      </div>
    </motion.div>

    {/* Two words on a pill, plus the pulsing dots in the circle below. */}
    {picked===null&&(
      <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
        <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sageT,
          background:dark?`${pal.sage}22`:`${pal.sage}12`,border:`1.5px solid ${pal.sage}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{scale:[1,1.25,1]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>◎</motion.span>
          Tap an angle
        </div>
      </div>
    )}

    {/* Unit circle with clickable dots */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 8px 40px rgba(0,0,0,0.55)":"0 8px 36px rgba(0,0,0,0.13)"}}>
      <div style={{background:dark?"linear-gradient(135deg,#0e1a12,#1a3020)":"linear-gradient(135deg,#1a4030,#2a6048)",
        padding:"0.75rem 1.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:"#fff",fontWeight:700}}>
          {cur?`${cur.label} = ${cur.rad} rad`:"Where do the values come from?"}
        </div>
      </div>
      <div style={{background:dark?"#0e1208":"#f4f8f0",display:"flex",justifyContent:"center"}}>
        {/* The five dots inside are radios, so this is a group and not an
            image. The name says what the dial holds and, once an angle is
            open, that the triangle under it has been drawn: the cards below
            print the two values, but only the picture says they are the two
            legs of one triangle, which is the entire claim of the slide. */}
        <svg role="group" aria-label={`A quarter of a circle of radius 1, with five dots on the rim at 0, 30, 45, 60 and 90 degrees. ${
            cur?`The dot at ${cur.label} is open, and the right triangle beneath it is drawn and shaded, its horizontal leg ${sayVal(cur.cos)}, its vertical leg ${sayVal(cur.sin)} and the radius itself as the slanted side.`
              :"No angle is open yet, so no triangle is drawn."}`}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block",maxWidth:300}}>
          <line x1={20} y1={cy} x2={W-20} y2={cy} stroke={dark?"#5a4a38":"#b0a080"} strokeWidth={1.5}/>
          <line x1={cx} y1={20} x2={cx} y2={H-20} stroke={dark?"#5a4a38":"#b0a080"} strokeWidth={1.5}/>
          <circle cx={cx} cy={cy} r={r} fill="none"
            stroke={dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.12)"} strokeWidth={1.5}/>

          {specials.map(({deg,col,label},i)=>{
            const rad=deg*Math.PI/180
            const px=cx+r*Math.cos(-rad), py=cy+r*Math.sin(-rad)
            const isSel=picked===i
            return <g key={deg}>
              {/* The slide's whole claim is that these values come from two
                  triangles, so the right triangle the claim is about is
                  drawn, shaded, with its three sides labelled by the very
                  numbers in the cards below. Dots and two dashed segments
                  alone show no triangle anywhere. The dashed cos/sin legs
                  stay on top of it, so the projections and the triangle are
                  visibly the same two sides. */}
              {isSel&&deg!==0&&deg!==90&&(
                <polygon points={`${cx},${cy} ${px},${cy} ${px},${py}`}
                  fill={col} opacity={0.16} stroke={col} strokeWidth={2}/>
              )}
              {/* Radius line */}
              {isSel&&<line x1={cx} y1={cy} x2={px} y2={py}
                stroke={col} strokeWidth={2.5} opacity={0.85}/>}
              {/* cos/sin projections */}
              {isSel&&<>
                <line x1={cx} y1={py} x2={px} y2={py}
                  stroke={pal.warm} strokeWidth={2} strokeDasharray="5,3" opacity={0.7}/>
                <line x1={px} y1={cy} x2={px} y2={py}
                  stroke={pal.sage} strokeWidth={2.5} strokeDasharray="5,3" opacity={0.9}/>
                <line x1={cx} y1={cy} x2={px} y2={cy}
                  stroke={pal.warm} strokeWidth={2.5} strokeDasharray="5,3" opacity={0.9}/>
                {/* Side labels, coloured to match the cos/sin readouts
                    below */}
                {deg!==0&&deg!==90&&<>
                  <text x={(cx+px)/2} y={cy+(py<cy?18:-8)} fontSize={15} fontFamily="DM Mono"
                    fill={TXT(pal.warm, dark)} fontWeight="bold" textAnchor="middle"
                    stroke={dark?"#0e1208":"#f4f8f0"} strokeWidth={3} paintOrder="stroke">{cur?cur.cos:""}</text>
                  <text x={px+(px>cx?9:-9)} y={(cy+py)/2+5} fontSize={15} fontFamily="DM Mono"
                    fill={pal.sage} fontWeight="bold" textAnchor={px>cx?"start":"end"}
                    stroke={dark?"#0e1208":"#f4f8f0"} strokeWidth={3} paintOrder="stroke">{cur?cur.sin:""}</text>
                  <text x={cx+(px-cx)*0.42+(py<cy?-13:13)} y={cy+(py-cy)*0.42-8} fontSize={15} fontFamily="DM Mono"
                    fill={col} fontWeight="bold" textAnchor="middle"
                    stroke={dark?"#0e1208":"#f4f8f0"} strokeWidth={3} paintOrder="stroke">1</text>
                </>}
              </>}
              {/* The dots announce themselves until the first tap */}
              {picked===null&&(
                <motion.circle initial={{r:13,opacity:0.7}} cx={px} cy={py} r={13} fill="none" stroke={col} strokeWidth={2}
                  animate={{r:[13,21,13],opacity:[0.7,0,0.7]}}
                  transition={{duration:1.7,repeat:Infinity,ease:"easeOut",delay:i*0.18}}/>
              )}
              {/* Dot */}
              {/* These five dots are the slide's only interaction and
                  nothing below repeats them, so without a tab stop and a
                  key the whole of it was shut. They behave as radios: one
                  angle is open at a time, and picking a second closes the
                  first. */}
              <motion.circle initial={{r:isSel?13:10}} cx={px} cy={py} r={isSel?13:10}
                fill={col} stroke={dark?"#0e1208":"#f4f8f0"} strokeWidth={isSel?3:2}
                style={{cursor:"pointer",outlineOffset:3}}
                role="radio" aria-checked={isSel} tabIndex={0}
                aria-label={`${deg} degrees on the circle`}
                onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();setPicked(picked===i?null:i)}}}
                animate={{r:isSel?13:10}}
                transition={{type:"tween",duration:0.18,ease:"easeOut"}}
                onClick={()=>setPicked(picked===i?null:i)}/>
              {/* Label */}
              <text x={px+(px>cx?15:-15)} y={py+(py>cy?18:-13)}
                fontSize={14} fontFamily="DM Mono" fill={col} fontWeight={700}
                textAnchor={px>cx?"start":"end"}>{label}</text>
            </g>
          })}
        </svg>
      </div>

      {/* Detail for selected angle */}
      <AnimatePresence mode="wait">
        {cur?(
          <motion.div key={picked} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}
            exit={{opacity:0}} transition={{duration:0.2}}
            className="kaus-cardx" style={{borderTop:`3px solid ${cur.col}`,
              background:dark?`${cur.col}10`:`${cur.col}07`,
              padding:"0.9rem 1.2rem"}}>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",
              gap:"0.6rem",marginBottom:"0.7rem"}}>
              {[
                {label:"angle",val:`${cur.deg}° = ${cur.rad}`,col:dark?"rgba(255,255,255,0.7)":pal.ink},
                {label:"cos",val:cur.cos,col:pal.warm},
                {label:"sin",val:cur.sin,col:pal.sage},
              ].map(({label,val,col})=>(
                <div key={label} style={{textAlign:"center",padding:"0.5rem 0.3rem",
                  borderRadius:9,background:dark?"rgba(0,0,0,0.2)":"rgba(0,0,0,0.03)",
                  border:`1px solid ${cur.col}33`}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                    color:TXT(cur.col, dark),fontWeight:800,marginBottom:"0.25rem",
                    textTransform:"uppercase",letterSpacing:"0.06em"}}>{label}</div>
                  <motion.div key={val} initial={{scale:1.25}} animate={{scale:1}}
                    transition={{type:"spring",stiffness:420,damping:17}}
                    style={{fontFamily:"'DM Mono',monospace",fontSize:"1.5rem",
                      color:TXT(col, dark),fontWeight:800,lineHeight:1.15}}>{val}</motion.div>
                </div>
              ))}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
              color:pal.ink,lineHeight:1.7}}>
              💡 {insights[picked]}
            </div>
          </motion.div>
        ):(
          <div style={{padding:"0.75rem 1.2rem",borderTop:`1px solid ${pal.bdr}`,
            fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,textAlign:"center"}}>
            Tap a dot and the triangle behind that angle turns up here.
          </div>
        )}
      </AnimatePresence>
    </motion.div>

      </>},
      {cue:"The other twelve angles, for free", node:<>
    {/* ── Reflections build the rest of the table ─────────────────────
        Five angles is a quarter of the standard table. The other twelve are
        not twelve more facts: they are these five reflected, with the two
        signs coming free from which half of the circle the point is in.
        Taught here, and used by the cos(x) = −√2/2 question two slides later,
        which needs it. */}
    {(()=>{
      const baseIdx=(picked!==null&&picked>0&&picked<4)?picked:2   // 30 / 45 / 60, default 45
      const base=specials[baseIdx]
      const rd=base.deg
      const QUADS=[
        {q:"Q1",deg:rd,        cs:"+",ss:"+",col:"#d04808",why:"right and up"},
        {q:"Q2",deg:180-rd,    cs:"−",ss:"+",col:pal.sage,  why:"left and up"},
        {q:"Q3",deg:180+rd,    cs:"−",ss:"−",col:"#7050d0", why:"left and down"},
        {q:"Q4",deg:360-rd,    cs:"+",ss:"−",col:"#2060c0", why:"right and down"},
      ]
      const cur=QUADS[refQ]
      const RW=300,RH=200,rcx=150,rcy=100,rr=74
      const curRad=cur.deg*Math.PI/180
      const cpx=rcx+rr*Math.cos(-curRad), cpy=rcy+rr*Math.sin(-curRad)
      return (
        <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.3}}
          style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
            border:`2px solid ${cur.col}`,
            boxShadow:dark?`0 6px 28px ${cur.col}33`:`0 6px 22px ${cur.col}22`,
            transition:"border-color 0.35s, box-shadow 0.35s"}}>

          <div style={{background:`linear-gradient(120deg, ${cur.col}, ${cur.col}bb)`,
            padding:"0.6rem 1.2rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            fontWeight:800,letterSpacing:"0.12em",textTransform:"uppercase",color:"#fff",
            transition:"background 0.35s"}}>
            {/* The cue that opens this beat reads "the other twelve angles,
                for free", so this banner was the same sentence with a
                different noun in it. */}
            One angle learned, four angles known
          </div>

          <div className="kaus-cardx" style={{padding:"1.05rem 1.2rem 0.9rem",background:dark?`${cur.col}0d`:`${cur.col}07`}}>
            {/* The hero claim: one sentence, and it is the whole slide's
                payoff. */}
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.5rem",fontWeight:700,
              color:pal.ink,lineHeight:1.45,marginBottom:"0.8rem"}}>
              Sixteen table entries, or <b style={{color:TXT(cur.col, dark),fontWeight:800}}>four angles and one mirror</b>.
            </div>

            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.9rem"}}>
              Reflecting a point across an axis <b style={{color:pal.ink,fontWeight:800}}>never changes how far</b> it
              is from either axis. Only the <b style={{color:TXT(cur.col, dark),fontWeight:800}}>direction</b> changes, so only
              the signs do.
            </div>

            {!touchedRef&&(
              <div style={{textAlign:"center",marginBottom:"0.7rem"}}>
                <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
                  fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(cur.col, dark),
                  background:dark?`${cur.col}22`:`${cur.col}12`,border:`1.5px solid ${cur.col}`,
                  borderRadius:20,padding:"0.42rem 1rem"}}>
                  <motion.span animate={{x:[0,5,0]}} transition={{duration:1.4,repeat:Infinity,ease:"easeInOut"}}
                    style={{display:"inline-block"}}>⇄</motion.span>
                  Mirror it
                </span>
              </div>
            )}

            {/* Four quadrant chips: free choice, no gate, no target. */}
            <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:"0.4rem",marginBottom:"0.8rem"}}>
              {QUADS.map((Q,i)=>(
                <motion.button key={Q.q} whileHover={{y:-2}} whileTap={{scale:0.96}}
                  onClick={()=>{setRefQ(i);setTouchedRef(true);setSgn({cos:null,sin:null})}}
                  style={{padding:"0.55rem 0.3rem",borderRadius:12,cursor:"pointer",
                    border:`2px solid ${refQ===i?Q.col:`${Q.col}55`}`,
                    background:refQ===i?(dark?`${Q.col}26`:`${Q.col}14`):"transparent",
                    fontFamily:"'DM Mono',monospace",fontWeight:800,color:TXT(Q.col, dark),
                    fontSize:"1.12rem",lineHeight:1.25}}>
                  <div style={{fontSize:"0.93rem",letterSpacing:"0.08em"}}>{Q.q}</div>
                  <div style={{fontSize:"1.2rem"}}>{Q.deg}°</div>
                </motion.button>
              ))}
            </div>

            {/* The picture: the base angle greyed in Q1, the reflection
                live. */}
            <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.8rem",
              border:`1.5px solid ${cur.col}44`,background:dark?"#12100a":"#fbf8f2"}}>
              {/* The two cards under this picture ask the reader to call
                  each sign, so the label gives the evidence and stops: which
                  side of centre and which side of the axis the lit point
                  stands on, which is exactly what a reader looking at it
                  works from. The signs themselves appear here only once they
                  have been called, the same moment they appear on the legs. */}
              <svg role="img" aria-label={`A circle of radius 1 with both axes through its centre and four points on the rim, one in each quarter, every one of them ${rd} degrees away from the horizontal. The point in ${cur.q} is lit with its radius drawn solid and the other three are faint; it stands ${cur.cs==="+"?"to the right of centre":"to the left of centre"} and ${cur.ss==="+"?"above the horizontal axis":"below the horizontal axis"}. Two dashed legs run from it back to the axes, measuring ${sayVal(base.cos)} across and ${sayVal(base.sin)} up and down${(sgn.cos||sgn.sin)?", now carrying the signs you called":", with no sign written on either of them yet"}.`}
                viewBox={`0 0 ${RW} ${RH}`} width="100%" style={{display:"block"}}>
                <line x1={20} y1={rcy} x2={RW-20} y2={rcy} stroke={dark?"#5a4a38":"#c0b098"} strokeWidth={1.5}/>
                <line x1={rcx} y1={16} x2={rcx} y2={RH-34} stroke={dark?"#5a4a38":"#c0b098"} strokeWidth={1.5}/>
                <circle cx={rcx} cy={rcy} r={rr} fill="none"
                  stroke={dark?"rgba(255,255,255,0.15)":"rgba(0,0,0,0.12)"} strokeWidth={1.5}/>

                {/* the four reflected points, all four always drawn, so the
                    symmetry is visible even before the first tap */}
                {QUADS.map((Q,i)=>{
                  const a=Q.deg*Math.PI/180
                  const x=rcx+rr*Math.cos(-a), y=rcy+rr*Math.sin(-a)
                  const on=refQ===i
                  return <g key={Q.q}>
                    <line x1={rcx} y1={rcy} x2={x} y2={y} stroke={Q.col}
                      strokeWidth={on?2.6:1.4} opacity={on?0.9:0.3}/>
                    <circle cx={x} cy={y} r={on?9:5.5} fill={Q.col}
                      stroke={dark?"#12100a":"#fbf8f2"} strokeWidth={on?2.5:1.5} opacity={on?1:0.5}/>
                  </g>
                })}

                {/* the live reflection's own legs, in cos/sin colours */}
                <line x1={rcx} y1={cpy} x2={cpx} y2={cpy} stroke={pal.warm}
                  strokeWidth={2.5} strokeDasharray="5,3" opacity={0.9}/>
                <line x1={cpx} y1={rcy} x2={cpx} y2={cpy} stroke={pal.sage}
                  strokeWidth={2.5} strokeDasharray="5,3" opacity={0.9}/>
                <line x1={rcx} y1={rcy} x2={cpx} y2={rcy} stroke={pal.warm}
                  strokeWidth={2.5} strokeDasharray="5,3" opacity={0.9}/>

                {/* The leg labels print the magnitude only. Printing the sign
                    the cards below are about to ask for has the question
                    answer itself before it is asked, while the magnitude can
                    stay on screen because the reference angle is what hands
                    it over; only the sign waits for the reader's call. */}
                <text x={(rcx+cpx)/2} y={rcy+(cpy<rcy?16:-8)} fontSize={15} fontFamily="DM Mono"
                  fill={TXT(pal.warm, dark)} fontWeight="bold" textAnchor="middle"
                  stroke={dark?"#12100a":"#fbf8f2"} strokeWidth={3} paintOrder="stroke">
                  {sgn.cos?cur.cs:""}{base.cos}
                </text>
                <text x={cpx+(cpx>rcx?9:-9)} y={(rcy+cpy)/2+5} fontSize={15} fontFamily="DM Mono"
                  fill={pal.sage} fontWeight="bold" textAnchor={cpx>rcx?"start":"end"}
                  stroke={dark?"#12100a":"#fbf8f2"} strokeWidth={3} paintOrder="stroke">
                  {sgn.sin?cur.ss:""}{base.sin}
                </text>

                {/* This caption is short and small so that it fits the 300px
                    viewBox. At DM Mono 15px, "same 45° gap to the horizontal
                    axis, every time" is about 400px of text, so centred it
                    loses its first and last words to the frame. It still says
                    the one thing that matters: the gap to the horizontal axis
                    never changes. */}
                <text x={rcx} y={RH-12} fontSize={12} fontFamily="DM Mono" textAnchor="middle"
                  fill={cur.col} fontWeight="bold">
                  every arm: {rd}° off the horizontal
                </text>
              </svg>
            </div>

            {/* The readout is a commitment. The size is printed, because the
                reference angle gives it; the sign is the reader's to call off
                the picture, and only then does the card confirm it and name
                the half of the circle that decided it. */}
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.55rem",marginBottom:"0.8rem"}}>
              {[
                {lab:"cos",col:pal.warm,sign:cur.cs,mag:base.cos,ask:"Right of centre, or left?",
                 where:cur.cs==="+"?"the right half, and across counts as positive there"
                                   :"the left half, so across counts as negative"},
                {lab:"sin",col:pal.sage,sign:cur.ss,mag:base.sin,ask:"Above centre, or below?",
                 where:cur.ss==="+"?"the top half, and up counts as positive there"
                                   :"the bottom half, so up counts as negative"},
              ].map(({lab,col,sign,mag,where,ask})=>{
                const said=sgn[lab]
                const right=said===sign
                const edge=said===null?col:right?pal.sage:"#A32D2D"
                return (
                  <div key={lab} style={{borderRadius:12,padding:"0.7rem 0.85rem",textAlign:"center",
                    border:`2px solid ${edge}`,background:dark?`${col}14`:`${col}0a`,
                    transition:"border-color 0.25s"}}>
                    <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                      letterSpacing:"0.08em",textTransform:"uppercase",color:TXT(col, dark)}}>{lab} {cur.deg}°</div>
                    {said===null?(
                      <>
                        {/* MEASURED AT 320: this frame gives a formula 178px, and the
          longest one in the app, "n(n−1)···(n−k+1)", is 203 at 1.7rem, so
          it ran out through a frame with overflow hidden. The size
          follows the width and is back at 1.7rem by 315, so nothing but
          the narrowest phone sees a smaller one. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.15rem,5.4vw,1.7rem)",fontWeight:800,
                          color:TXT(col, dark),lineHeight:1.2,marginTop:"0.15rem"}}>?{mag}</div>
                        <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.4,
                          marginTop:"0.2rem",fontWeight:700}}>{ask}</div>
                        <div style={{display:"flex",gap:"0.4rem",marginTop:"0.4rem"}}>
                          {["+","−"].map(s=>(
                            <motion.button key={s} whileHover={{y:-2}} whileTap={{scale:0.93}}
                              onClick={()=>{playSound(s===sign?"correct":"wrong");setSgn(g=>({...g,[lab]:s}))}}
                              style={{flex:1,padding:"0.35rem 0",borderRadius:12,cursor:"pointer",
                                border:`2px solid ${col}`,background:dark?`${col}22`:`${col}12`,
                                fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",fontWeight:800,
                                color:TXT(col, dark),lineHeight:1.1}}>{s}</motion.button>
                          ))}
                        </div>
                      </>
                    ):(
                      <>
                        {/* MEASURED AT 320: this frame gives a formula 178px, and the
          longest one in the app, "n(n−1)···(n−k+1)", is 203 at 1.7rem, so
          it ran out through a frame with overflow hidden. The size
          follows the width and is back at 1.7rem by 315, so nothing but
          the narrowest phone sees a smaller one. */}
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"clamp(1.15rem,5.4vw,1.7rem)",fontWeight:800,
                          color:TXT(col, dark),lineHeight:1.2,marginTop:"0.15rem"}}>
                          <motion.span key={sign} initial={{scale:1.5}} animate={{scale:1}}
                            transition={{type:"spring",stiffness:400,damping:16}}
                            style={{display:"inline-block"}}>{sign}</motion.span>{mag}
                        </div>
                        <div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.45,marginTop:"0.2rem"}}>
                          {right
                            ? <>Yes. The point sits on {where}.</>
                            : <>It is <b style={{color:TXT("#A32D2D", dark),fontWeight:800}}>{sign}</b>. The point sits on {where}.</>}
                        </div>
                      </>
                    )}
                  </div>
                )
              })}
            </div>

            {/* The rule itself, stated once, as one rule and not four. */}
            <div style={{borderRadius:12,padding:"0.85rem 1rem",
              borderLeft:`5px solid ${pal.sand}`,background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                letterSpacing:"0.1em",textTransform:"uppercase",color:pal.sandT,marginBottom:"0.3rem"}}>
                The reference angle
              </div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
                color:pal.ink,lineHeight:1.45,marginBottom:"0.45rem"}}>
                Measure the gap to the <b style={{color:pal.sandT,fontWeight:800}}>horizontal axis</b>, not to zero.
              </div>
              <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
                That acute gap is the reference angle. It gives you both <b style={{color:pal.warmT,fontWeight:800}}>sizes</b>,
                and the quadrant gives you both <b style={{color:TXT(cur.col, dark),fontWeight:800}}>signs</b>. Two things to
                decide instead of a row to recall.
              </div>
            </div>
          </div>
        </motion.div>
      )
    })()}

      </>},
    ]} onDone={()=>setWalked(true)}/>
    {/* THE QUESTION WAS OPEN WHILE THE TEACHING WAS STILL FOLDED. Written
        after the route, it rendered from the first frame, above beats the
        reader had not reached: on the circle slide the definition cos θ = x,
        sin θ = y was still behind its cue while the question asking for cos
        and sin sat open underneath. A question waits for the route it is
        about. */}
    {walked && (<>
    {/* Flavour "prove": the slide's headline claim is to understand two
        triangles rather than memorise the table, and this question tests that
        claim on one value rather than applying a method. */}
    {/* The constraint sets up and the question closes, so the emphasis lands
        on the thing wanted rather than on the method; S7's prompt has the
        same shape. The options carry no parenthetical, which would otherwise
        make the correct answer the only annotated line on the grid. */}
    <MCQ dark={dark} topic="Why the table folds in half" accent={pal.sage} flavour="predict"
      coachTip="This is a question about every pair of angles that behaves like that, not about the two in front of you."
      q={<><b style={{color:pal.warmT,fontWeight:800}}>cos 30°</b> and{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>sin 60°</b> are the same number, and so are
        cos 20° and sin 70°.{" "}
        <b style={{color:pal.sageT,fontWeight:800}}>Which pairs of angles always do that, and why?</b></>}
      options={[
        "Any two that add to 90°: one triangle, read from each of its two corners",
        "Any two that add to 180°, because the circle is symmetric about the vertical axis",
        "Only 30° and 60°, because that is the one triangle with a √3 in it",
        "Any two angles at all: cos and sin always agree somewhere",
      ]}
      wrongNotes={[
        null,
        "Two angles adding to 180° sit on opposite sides of the vertical axis, and their cosines come out opposite rather than matching anybody’s sine.",
        "20° and 70° do it too, and they are in the question. The √3 is not what makes it work: adding to a right angle is.",
        "Try 10° and 10°: cos is near 0.98 and sin near 0.17. The agreement needs the pair to add to 90°.",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={pal.sage} steps={[
          <>Stand the 30-60-90 triangle on the circle with its <strong>30°</strong> corner at the centre: across reads √3/2 and up reads 1/2.</>,
          <>Turn the same triangle so its <strong>60°</strong> corner is at the centre. Nothing about the triangle changed, but across and up have swapped places: 1/2 across, √3/2 up.</>,
          <>The two non-right corners of any right triangle add to <strong>90°</strong>, so that swap is not special to this one: <strong>cos θ = sin(90° − θ)</strong> for every θ.</>,
        ]}/>
        <ExNote dark={dark} accent={pal.sage} label="Which is where the name came from">
          Cosine is short for the <strong>sine of the complement</strong>. It also halves the work:
          every value for an angle above 45° is a value you already have for one below it, stood
          the other way up.
          {/* AND WHERE THE OTHER HALF OF THE NAME CAME FROM. This card already
              takes the trouble to say that "cosine" means something, which
              leaves the reader holding the obvious follow-up: then what on
              earth does "sine" mean? It is a meaningless syllable they have
              been typing for years. The answer is a mistranslation, it is
              genuinely funny, and it is not a decoration: jya means the
              bowstring, which is the CHORD OF A CIRCLE, so the original name
              agreed with the previous slide's whole argument and the triangle
              was never in it. _TEACHING_STANDARD rule 13. */}
          <div style={{marginTop:"0.55rem"}}>
            That leaves <i>sine</i>, and it is an accident.{" "}
            <strong>The Sanskrit word was jyā, the bowstring</strong>, because what the Indian
            astronomers were measuring was the chord a circle’s arc pulls taut. It went into
            Arabic as jiba, and the Latin translators read the unvowelled consonants as jaib,
            which means a fold or a bay, so they wrote <i>sinus</i>: a bay. The translation is from
            about 1150, and everybody since has said sine without a word of it meaning
            anything, while the name it lost was the better one. <strong>A bowstring is a line across a circle</strong>, which is
            exactly what the last slide spent its time arguing, and there was never a triangle in
            the name at all.
          </div>
        </ExNote>
      </>}
      takeaway={<>cos θ = sin(90° − θ), always, because the two readings are one triangle stood two ways. Half of any table of standard values is the other half upside down.</>}
      hint="Stand one right triangle on the circle twice, once with each of its two non-right corners at the centre. The across-reading and the up-reading change places. Then ask what those two corners always add up to."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Take one right triangle and stand it on the circle twice, once on each of its two non-right corners. The two readings swap. Then ask what those two corners add up to, in any right triangle at all.")}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
        Know the two triangles and the three awkward rows take seconds each. The other two you can read off the axes. Nothing here is worth memorising.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="30-60-90: sides 1,√3,2 · 45-45-90: sides 1,1,√2"/>
      <Next dark={dark} onClick={next} label="Three identities, and why they exist →"/>
    </motion.div>}
    </>)}
  </>
}

// ── S3: Identities ────────────────────────────────────────────────────────────
function Trig_S3({next,dark}){
  const pal=P(dark)
  // A SET, NOT ONE INDEX. These cards were an exclusive accordion, so
  // opening the next one unmounted the one just read. Rule: nothing on
  // the page disappears once it has been shown.
  const[picked,setPicked]=useState(()=>new Set())
  const togglePicked=k=>setPicked(p=>{const n=new Set(p); n.has(k)?n.delete(k):n.add(k); return n})
  // The identity cards are driven entirely by `picked`; this slide keeps no
  // separate phase state for them.
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const identities=[
    {key:"pyth",col:pal.warm,label:"Pythagorean",formula:"sin²θ + cos²θ = 1",
     content:<>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>
         The point (cosθ, sinθ) lives on the unit circle, and that circle is x²+y²=1.
         So substitute x=cosθ and y=sinθ and read what falls out:
       </div>
       <div style={{background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.04)",borderRadius:12,
         padding:"0.8rem 1rem",marginBottom:"0.8rem",
         display:"flex",flexDirection:"column",gap:"0.35rem"}}>
         {["x² + y² = 1","(cosθ)² + (sinθ)² = 1","sin²θ + cos²θ = 1  ✓"].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
             color:TXT(i===2?pal.warmT:pal.ink, dark),fontWeight:i===2?700:400}}>{s}</div>
         ))}
       </div>
       <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.warmT,
         fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.4rem"}}>
         Also gives you:
       </div>
       {/* FOUR NAMES ARRIVE IN TWO LINES AND NOT ONE OF THEM IS DEFINED.
           tan, sec, cot and csc are all new here, and a reader who does not
           know what tan is reads "tan²θ + 1 = sec²θ" as two pieces of
           furniture rather than as a consequence. They cost one line each,
           and every one of them is a reading off the same circle the chapter
           is built on, so the line also keeps the slide's own argument
           intact. _TEACHING_STANDARD rule 13. */}
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.18rem",color:pal.ink,
         lineHeight:1.68,marginBottom:"0.55rem"}}>
         Four names turn up in those two lines, and each one is a single division on the same
         circle: <b style={{fontFamily:"'DM Mono',monospace"}}>tan θ = sin/cos</b>, which on the
         circle is up over across, and{" "}
         <b style={{fontFamily:"'DM Mono',monospace"}}>sec θ = 1/cos</b>. Flip both and you have
         the other pair, <b style={{fontFamily:"'DM Mono',monospace"}}>cot θ = cos/sin</b> and{" "}
         <b style={{fontFamily:"'DM Mono',monospace"}}>csc θ = 1/sin</b>. Nothing new is being
         measured. The two lines below are this one identity divided through by cos²θ and then
         by sin²θ, which is why they are not two more things to carry.
       </div>
       <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",marginBottom:"0.8rem"}}>
         {[
           "÷ cos²θ  →  tan²θ + 1 = sec²θ   (wherever cos θ ≠ 0)",
           "÷ sin²θ  →  1 + cot²θ = csc²θ   (wherever sin θ ≠ 0)",
         ].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
             color:pal.ink,padding:"0.35rem 0.7rem",borderRadius:6,
             background:dark?`${pal.warm}10`:`${pal.warm}08`,
             border:`1px solid ${pal.warm}30`}}>{s}</div>
         ))}
       </div>
       <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.warmT,
         fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.4rem"}}>
         Worked example:
       </div>
       <div style={{display:"flex",flexDirection:"column",gap:"0.3rem"}}>
         {["sinθ = 3/5  →  sin²θ = 9/25",
           "cos²θ = 1 − 9/25 = 16/25",
           "cosθ = ±4/5, and the quadrant picks the sign  ✓"].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
             color:TXT(i===2?pal.warmT:pal.ink, dark),fontWeight:i===2?700:400,
             borderLeft:i===2?`3px solid ${pal.warm}`:"none",
             paddingLeft:i===2?"0.6rem":"0"}}>{s}</div>
         ))}
       </div>
     </>,
    },
    {key:"dbl",col:pal.sage,label:"Double angle",formula:"sin(2θ) = 2 sinθ cosθ",
     content:<>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>
         Take the addition formula sin(A+B) = sinA cosB + cosA sinB and feed it the same
         angle twice. Set A = B = θ:
       </div>
       <div style={{background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.04)",borderRadius:12,
         padding:"0.8rem 1rem",marginBottom:"0.8rem",
         display:"flex",flexDirection:"column",gap:"0.35rem"}}>
         {["sin(θ+θ) = sinθ cosθ + cosθ sinθ",
           "sin(2θ)  = 2 sinθ cosθ  ✓"].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
             color:TXT(i===1?pal.sageT:pal.ink, dark),fontWeight:i===1?700:400}}>{s}</div>
         ))}
       </div>
       <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.sageT,
         fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.4rem"}}>
         Also gives you:
       </div>
       <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",marginBottom:"0.8rem"}}>
         {["cos(2θ) = cos²θ − sin²θ",
           "cos(2θ) = 2cos²θ − 1",
           "cos(2θ) = 1 − 2sin²θ"].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
             color:pal.ink,padding:"0.35rem 0.7rem",borderRadius:6,
             background:dark?`${pal.sage}10`:`${pal.sage}08`,
             border:`1px solid ${pal.sage}30`}}>{s}</div>
         ))}
       </div>
       <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.sageT,
         fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.4rem"}}>
         Worked example:
       </div>
       <div style={{display:"flex",flexDirection:"column",gap:"0.3rem"}}>
         {["sin(2 · 30°) = 2 · sin30° · cos30°",
           "           = 2 · (1/2) · (√3/2)",
           "           = √3/2 = sin(60°)  ✓"].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
             color:TXT(i===2?pal.sageT:pal.ink, dark),fontWeight:i===2?700:400,
             borderLeft:i===2?`3px solid ${pal.sage}`:"none",
             paddingLeft:i===2?"0.6rem":"0"}}>{s}</div>
         ))}
       </div>
     </>,
    },
    {key:"add",col:"#7050d0",label:"Addition formula",formula:"sin(A+B) = sinA cosB + cosA sinB",
     content:<>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.8rem"}}>
         This one looks like pure memorisation and it is not. It falls straight out of the rotation idea from slide one.
         The point at angle B is (cosB, sinB). Rotate that point by another angle A and it lands exactly on angle A+B,
         so <strong style={{color:pal.warmT}}>if you can rotate a point by A, the formula is already yours</strong>.
       </div>
       <div style={{background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.04)",borderRadius:12,
         padding:"0.8rem 1rem",marginBottom:"0.8rem",
         display:"flex",flexDirection:"column",gap:"0.35rem"}}>
         {["start at (cosB, sinB), the point at angle B",
           "rotating (1,0) by A lands at (cosA, sinA), which is what cos and sin mean",
           "(0,1) sits a quarter turn ahead of (1,0), and rotating keeps it a quarter turn ahead",
           "a quarter turn sends (x, y) to (−y, x), so (0,1) lands at (−sinA, cosA)",
           "(cosB, sinB) = cosB·(1,0) + sinB·(0,1)",
           "rotate both pieces by A and add them back together:",
           "x = cosB·cosA − sinB·sinA        y = cosB·sinA + sinB·cosA",
           "and that point is, by definition, (cos(A+B), sin(A+B))  ✓"].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:i===4?"1rem":"1.06rem",
             color:TXT(i===5?"#7050d0":pal.ink, dark),fontWeight:i===5?700:400,lineHeight:1.6}}>{s}</div>
         ))}
       </div>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.9rem"}}>
         Match the components: the x-coordinate is cos(A+B), the y-coordinate is sin(A+B).
         Both formulas at once, read off one picture, and nothing memorised.
       </div>
       <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:TXT("#7050d0", dark),
         fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.4rem"}}>
         Companion identities (same rotation, sign flipped or swapped):
       </div>
       <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",marginBottom:"0.8rem"}}>
         {["sin(A−B) = sinA cosB − cosA sinB",
           "cos(A+B) = cosA cosB − sinA sinB",
           "cos(A−B) = cosA cosB + sinA sinB"].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
             color:pal.ink,padding:"0.35rem 0.7rem",borderRadius:6,
             background:dark?"rgba(112,80,208,0.1)":"rgba(112,80,208,0.11)",
             border:"1px solid rgba(112,80,208,0.3)"}}>{s}</div>
         ))}
       </div>
       <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:TXT("#7050d0", dark),
         fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.4rem"}}>
         Worked example, sin(75°):
       </div>
       <div style={{display:"flex",flexDirection:"column",gap:"0.3rem"}}>
         {["sin(75°) = sin(45° + 30°)",
           "= sin45°·cos30° + cos45°·sin30°",
           "= (√2/2)(√3/2) + (√2/2)(1/2)",
           "= (√6 + √2) / 4  ✓"].map((s,i)=>(
           <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
             color:TXT(i===3?"#7050d0":pal.ink, dark),fontWeight:i===3?700:400,
             borderLeft:i===3?"3px solid #7050d0":"none",
             paddingLeft:i===3?"0.6rem":"0"}}>{s}</div>
         ))}
       </div>
     </>,
    },
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"You need three identities, not twenty; the rest fall out of them." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#7050d0"}>Trig Identities</SlideEyebrow>
      <div style={{borderLeft:"5px solid #7050d0",paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
          Three identities generate all the others.
        </div>
        {/* Lead line kept, instruction moved to the pill below. A third
            sentence of stage direction and a second one restating the first
            both earn nothing here. */}
        {/* This line names the mechanism rather than restating the claim:
            each card below opens on a derivation, so the reader knows what
            kind of thing is about to be shown. The heading above and Pi's
            arrival line already state the claim itself twice. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.8}}>
          Open one and you get its derivation, not its statement. Everything else on the formula
          sheet is one of these three{" "}
          <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>divided through, fed the same angle twice, or
          run with one sign flipped</b>.
        </div>
      </div>

      {/* WHY THERE ARE IDENTITIES AT ALL. This slide used to open straight
          onto three cards, which is a formula sheet with doors on it: the
          reader is told these three generate the rest and is never told why
          anybody needed even one of them. The honest reason is a failure,
          sin does not come apart the way arithmetic does, and it takes
          four lines and one number the reader can check in their head.
          Simone's rule for the whole project: ask why the thing exists
          before accepting what it says. */}
      <motion.div initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.15}}
        style={{marginBottom:"1.1rem"}}>
        <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:"0 0 0.8rem"}}>
          First, why anybody needed these. In algebra you take things apart freely:{" "}
          <span className="kaus-nowrap" style={{fontFamily:"'DM Mono',monospace"}}>3(A + B) = 3A + 3B</span>. Try the
          same move on sin.
        </p>
        <div style={{borderLeft:`4px solid ${pal.warm}`,paddingLeft:"0.9rem",
          margin:"0 0 0.9rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
            color:pal.warmT,lineHeight:1.6,overflowWrap:"anywhere"}}>
            sin(30° + 30°) =? sin 30° + sin 30° = 0.5 + 0.5 = 1
          </div>
          <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.62,marginTop:"0.35rem"}}>
            But 30° + 30° is 60°, and sin 60° is <b style={{color:pal.warmT}}>0.866</b>. Not
            close. Not a rounding slip. The move is{" "}
            <b style={{color:pal.warmT}}>not allowed</b>, and the circle says why: sin is a
            height on it, not a quantity you are multiplying into a bracket. Turn twice
            as far and the dot does not rise twice as high. It never did.
          </div>
          {/* THE SENTENCE POINTED AT "THE DIAL", WHICH IS ON ANOTHER SLIDE.
              A reader here had nothing to look at while being told that
              looking would explain it. The three heights are the whole
              argument: halfway up at 30°, not twice as high at 60°, and
              the sum of the two heights is the very top of the circle,
              which is 90° and not 60°. */}
          <svg viewBox="0 0 330 150" role="img"
            aria-label="A quarter of the unit circle. At 30 degrees the dot is halfway up. At 60 degrees it is not twice as high, it is at 0.866. The height 1, which is what adding the two halves would give, is the very top of the circle, at 90 degrees."
            style={{width:"100%",maxWidth:330,display:"block",margin:"0.7rem auto 0"}}>
            <line x1="52" y1="124" x2="196" y2="124" stroke={pal.bdr} strokeWidth="1.5"/>
            <line x1="56" y1="14" x2="56" y2="134" stroke={pal.bdr} strokeWidth="1.5"/>
            <path d="M 156 124 A 100 100 0 0 0 56 24" fill="none" stroke={pal.bdr} strokeWidth="2"/>
            {/* height 1: where 0.5 + 0.5 would land */}
            <line x1="56" y1="24" x2="190" y2="24" stroke={pal.sand} strokeWidth="2"
              strokeDasharray="5 4"/>
            <circle cx="56" cy="24" r="5" fill={pal.sand}/>
            {/* 60 degrees */}
            <line x1="106" y1="124" x2="106" y2="37" stroke={pal.sage} strokeWidth="3"/>
            <circle cx="106" cy="37" r="5" fill={pal.sage}/>
            {/* 30 degrees */}
            <line x1="143" y1="124" x2="143" y2="74" stroke={pal.warm} strokeWidth="3"/>
            <circle cx="143" cy="74" r="5" fill={pal.warm}/>
            {/* 16 and 15 units in a 330-unit box render at 11.4 and 10.7
                on a 320px phone, under the project's 11.5 floor for text
                inside a figure. 17 lands all four on 12.1, and the longest
                of them still ends 7 units inside the box. */}
            <text x="200" y="28" fontSize="17" fontWeight="800" fontFamily="'DM Mono',monospace"
              fill={TXT(pal.sandT, dark)}>1 is the top</text>
            <text x="200" y="52" fontSize="17" fontWeight="800" fontFamily="'DM Mono',monospace"
              fill={TXT(pal.sage, dark)}>60° → 0.866</text>
            <text x="200" y="88" fontSize="17" fontWeight="800" fontFamily="'DM Mono',monospace"
              fill={TXT(pal.warm, dark)}>30° → 0.5</text>
            <text x="124" y="146" textAnchor="middle" fontSize="17" fontWeight="700"
              fontFamily="'DM Mono',monospace" fill={pal.ink2}>turn twice as far</text>
          </svg>
        </div>
        <ExBeats dark={dark} accent={"#7050d0"} beats={[
          {k:"The problem you are stuck with", read:<>You constantly need to break an angle into pieces: 75° is a sum of two angles you know, a wave is a sum of two waves, and <b style={{color:pal.sandT,fontWeight:800}}>the obvious way of doing it is forbidden</b>.</>},
          {k:"So that is what an identity is for", read:<><strong>The correct way, worked out once
            by somebody so that nobody has to work it out again.</strong> The replacement for a
            step algebra would have given you free.</>},
        ]}/>
        <div style={{height:"0.9rem"}}/>
        <p style={{fontSize:"1.3rem",lineHeight:1.68,color:pal.ink,margin:0}}>
          One of the three below is not even new. <span className="kaus-nowrap" style={{fontFamily:"'DM Mono',monospace",
          color:TXT("#7050d0", dark),fontWeight:700}}>sin²θ + cos²θ = 1</span> says that the
          point <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace"}}>(cos θ, sin θ)</span> sits at
          distance 1 from the centre, which is what being on the unit circle means. It is the
          circle, written in this chapter&rsquo;s names. The other two are the ones somebody
          had to go and find.
        </p>
      </motion.div>

      {picked.size===0&&(
        <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:TXT("#7050d0", dark),
            background:dark?"rgba(112,80,208,0.2)":"rgba(112,80,208,0.1)",
            border:"1.5px solid #7050d0",borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{y:[0,3,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>▼</motion.span>
            Open a card
          </div>
        </div>
      )}

      {/* Three identity cards */}
      <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
        {identities.map(({key,col,label,formula,content})=>(
          <motion.div key={key} initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
            style={{borderRadius:12,overflow:"hidden",
              border:`2px solid ${picked.has(key)?col:`${col}50`}`,
              boxShadow:picked.has(key)?dark?`0 6px 28px ${col}44`:`0 6px 22px ${col}28`:"none",
              transition:"border-color 0.25s,box-shadow 0.25s"}}>
            {/* Every accordion button in this file, on S3, S5, S6, S7 and S8,
                declares `background` exactly once. A style object that
                declares it twice renders correctly, because the second key
                wins silently, but the dead first one invites a future edit to
                "fix" the wrong declaration. */}
            <motion.button whileHover={{y:-2,boxShadow:`0 4px 16px ${col}30`}} whileTap={{scale:0.98}}
              onClick={()=>{
                const opening = !picked.has(key)
                togglePicked(key)
                // Opening a card is the only action on this slide, so it is
                // where Pi has to be. One line per identity, saying where it
                // COMES FROM, which is the thing three formulas side by side
                // cannot show.
                if(opening) coachSay(key==="pyth"?"idle":"exploring",
                  key==="pyth" ? "This one is not a trig fact at all. It is Pythagoras on a triangle whose hypotenuse happens to be 1."
                  : key==="dbl" ? "Watch what this does: it turns an angle you cannot look up into two you can. That is most of what trig manipulation ever is."
                  :               "This is the parent of the other one. Put A = B into it and the double angle formula falls straight out, which is why there are three identities here and not twenty.")
              }}
              className="kaus-cardx" style={{width:"100%",textAlign:"left",border:"none",
                cursor:"pointer",padding:"0.85rem 1.1rem",
                background:picked.has(key)?dark?`${col}18`:`${col}0c`:"transparent",
                display:"flex",alignItems:"center",justifyContent:"space-between",
                transition:"background 0.2s"}}>
              <div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                  color:TXT(col, dark),fontWeight:800,textTransform:"uppercase",
                  letterSpacing:"0.1em",marginBottom:"0.3rem"}}>{label}</div>
                {/* the identity itself is the object this card is about, so
                    it carries the weight, not the category label */}
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",
                  color:TXT(picked.has(key)?col:pal.ink, dark),fontWeight:800,letterSpacing:"-0.01em"}}>{formula}</div>
              </div>
              <motion.span animate={{rotate:picked.has(key)?180:0}} transition={{duration:0.25}}
                // The caret points at the control you are meant to touch.
                // Softened it fell under the 3:1 floor, so the cue was
                // fainter than the thing it was pointing at.
                style={{color:TXT(col, dark),display:"inline-block",fontSize:"0.93rem"}}>▼</motion.span>
            </motion.button>
            <AnimatePresence>
              {picked.has(key)&&(
                <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                  exit={{opacity:0,height:0}} transition={{duration:0.28}}>
                  <div style={{padding:"0.8rem 1.1rem 1rem",borderTop:`1px solid ${col}33`}}>
                    {content}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ))}
      </div>

      {/* Each row names the situation that summons the identity. A hero size
          and a derivation leave a reader able to derive all three and still
          unable to choose one: a formula whose job is unstated has not really
          been taught. */}
      <div style={{borderRadius:16,overflow:"hidden",marginBottom:"1rem",
        border:`2px solid ${pal.sand}`,
        boxShadow:dark?`0 5px 22px ${pal.sand}2a`:`0 5px 18px ${pal.sand}1e`}}>
        <div style={{background:`linear-gradient(120deg, ${pal.sandF}, ${pal.sandF}bb)`,
          padding:"0.6rem 1.2rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          fontWeight:800,letterSpacing:"0.12em",textTransform:"uppercase",color:"#fff"}}>
          Which one to reach for
        </div>
        <div className="kaus-cardx" style={{padding:"1rem 1.2rem",background:dark?`${pal.sand}10`:`${pal.sand}07`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.85rem"}}>
            Each one answers a <b style={{color:pal.sandT,fontWeight:800}}>different question</b>.
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.55rem"}}>
            {[
              {col:pal.warm,name:"Pythagorean",
               when:<>You know <b style={{color:pal.warmT,fontWeight:800}}>one</b> of sin or cos and want the other.</>,
               buys:"Trades a known value for its partner, up to a sign the quadrant settles."},
              {col:pal.sage,name:"Double angle",
               when:<>An angle appears <b style={{color:pal.sageT,fontWeight:800}}>twice over</b>, as 2θ next to θ.</>,
               buys:"Collapses two different angles into one, which is what makes an equation solvable."},
              {col:"#7050d0",name:"Addition",
               when:<>An awkward angle is a <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>sum</b> of two friendly ones.</>,
               buys:"75° becomes 45° + 30°, so a value you never learned comes out of two you did."},
            ].map(({col,name,when,buys})=>(
              <div key={name} style={{borderRadius:12,padding:"0.8rem 0.95rem",
                border:`2px solid ${col}`,background:dark?`${col}12`:`${col}08`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.09em",textTransform:"uppercase",color:TXT(col, dark),marginBottom:"0.3rem"}}>{name}</div>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.55}}>{when}</div>
                <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6,marginTop:"0.3rem"}}>{buys}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </motion.div>

    {/* The Pythagorean card stops at cos θ = ±4/5 and says the quadrant
        picks the sign without picking it. That is the one step the card
        leaves to the reader, so it is the one worth asking for. */}
    {/* The badge names the question, and "which of the two signs" named its
        answer instead: two of the four options are not a sign at all, so a
        reader who trusts the badge is down to a two-way choice before
        reaching them. */}
    <MCQ dark={dark} topic="From sin to cos" accent={pal.warm} flavour="prove"
      coachTip="The identity is blind to direction: it squares everything. Whatever tells you the sign has to come from outside it."
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.55rem"}}>
          {["sin θ = 3/5","θ in the second quadrant"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          What is <b style={{color:pal.warmT}}>cos θ</b>?
        </div>
      </>}
      options={["−4/5","4/5","±4/5, the identity cannot tell","16/25"]}
      wrongNotes={[
        null,
        "The size is right and the sign is not. In the second quadrant the point sits to the LEFT of the vertical axis, so its across reading is negative.",
        "The identity cannot tell, and you were handed something that can. Second quadrant means left of centre, and that settles the sign on its own.",
        "That is cos²θ, one step short. The identity hands back the square, and the square root still has to be taken.",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.warm} formula="cos²θ = 1 − 9/25 = 16/25  →  cos θ = ±4/5"
          caption={<>The identity squares both coordinates, so it loses every sign it was given and
            hands back a pair.</>}/>
        <ExNote dark={dark} accent={pal.warm} label="Where the sign comes from">
          In the second quadrant x is negative and y is positive, and x is exactly cos θ. So the
          quadrant is not extra information bolted on, it is the only thing left that still knows
          a direction after the squaring threw it away. <strong>cos θ = −4/5</strong>.
        </ExNote>
      </>}
      takeaway={<>An identity built out of squares can never return a sign. It narrows the answer to two and then stops, and something that still knows direction, here the quadrant, has to finish the job.</>}
      hint="Work the identity first and you will have two candidates. Then ask which coordinate cos θ actually is on the unit circle, and what that coordinate does in the second quadrant."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
          border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
          One identity, and an unknown trig value turns into the other one. Two quantities on one string.
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="sin²+cos²=1 · sin(2θ)=2sinθcosθ · sin(A+B)=sinAcosB+cosAsinB"/>
        <Next dark={dark} onClick={next} label="First, the unit on that axis →"/>
      </motion.div>}
  </>
}

// ── S4: Graphs & transformations ─────────────────────────────────────────────
function Trig_S4A({next, dark}) {
  const pal=P(dark)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  return <>
    <SlideIntro dark={dark} beats={[
      {mood:"exploring",eyebrow:"Coach Pi",
       text:"Nobody ever voted for 360. A radian is the circle measuring itself with its own radius, which is a rather better idea."},
    ]}/>
    {/* TWO EYEBROWS AND NO HEADING. The slide opened with a mono caps line
        of mine and then, one line below, the card's own mono caps line
        saying the same thing in other words, and nowhere on the screen was
        the serif heading every other slide in the chapter opens with. One
        eyebrow, one heading, and the card below keeps its border and loses
        the label the slide now carries. */}
    <SlideEyebrow dark={dark} color={pal.sand}>The unit on that axis</SlideEyebrow>
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.42rem,5.6vw,1.72rem)",fontWeight:800,
      color:pal.ink,lineHeight:1.25,margin:"0.4rem 0 1rem"}}>
      Degrees were a choice. <span style={{color:pal.sandT}}>A radian is a better ruler.</span>
    </div>
      {/* THE UNIT ARRIVES HERE, NOT TWO SLIDES LATER. The live equation
          under this reads sin(1.00πx) the moment the slide opens, and the
          question at the foot of it asks for the period of sin(2x − π). A
          reader who has only ever met 30° and 45° is being handed π as an
          angle with nothing said, and the explanation used to sit on the
          equations slide, one slide too late. What a radian IS belongs
          where the first π appears; the conversions and the calculator
          warning stay where they are used, on the next slide. */}
      <div style={{borderRadius:12,padding:"0.85rem 1rem",marginBottom:"0.9rem",
        border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
          Every angle so far has been a number of degrees. From here they are written with{" "}
          <b style={{color:TXT(pal.sandT, dark)}}>π</b> in them, and that is not a new kind of
          angle, it is a better ruler: instead of cutting the full turn into 360 parts you
          measure <b style={{color:TXT(pal.sandT, dark)}}>how far you have actually walked</b>{" "}
          around a circle of radius 1, so the angle and the distance walked come out as{" "}
          <b style={{color:pal.warmT}}>the same number</b>.
        </div>
        {/* MEASURED AT 320, WHERE THIS CARD GIVES THE FIGURE 218px.
            The viewBox was 330 wide, so everything in it rendered at 0.66
            of its written size: three labels at 16 came out at 10.6, under
            the project's 11.5 floor for text inside a figure, and the
            longest of them, fifteen characters starting at x=196, needed
            340 of the 330 units there were and was cut by the svg's own
            viewport. The box is 360 wide now, the labels start at 186, and
            they are written at 19 and 18, which lands them on 11.5 and
            10.9... no: at 19 units in a 360 box on a 218px card the
            rendered size is 11.5, and the longest label ends at 357 of
            360. Nothing about the drawing itself moved. */}
        <svg viewBox="0 0 360 148" role="img"
          aria-label="A circle of radius 1. The radius is drawn along the bottom, and an equal length of the rim is picked out from the same starting point. The angle those two make at the centre is one radian."
          style={{width:"100%",maxWidth:360,display:"block",margin:"0.6rem auto 0.2rem"}}>
          <circle cx="120" cy="76" r="56" fill="none" stroke={pal.bdr} strokeWidth="2"/>
          <line x1="120" y1="76" x2="176" y2="76" stroke={pal.sand} strokeWidth="4"
            strokeLinecap="round"/>
          <text x="148" y="98" textAnchor="middle" fontSize="19" fontWeight="800"
            fontFamily="'DM Mono',monospace" fill={TXT(pal.sandT, dark)}>1</text>
          <path d="M 176 76 A 56 56 0 0 0 150.3 28.7" fill="none" stroke={pal.warm}
            strokeWidth="5" strokeLinecap="round"/>
          <line x1="120" y1="76" x2="150.3" y2="28.7" stroke={pal.ink2} strokeWidth="2"/>
          <path d="M 142 76 A 22 22 0 0 0 131.9 57.4" fill="none" stroke={pal.ink2}
            strokeWidth="1.5"/>
          <text x="186" y="40" fontSize="19" fontWeight="800" fontFamily="'DM Mono',monospace"
            fill={TXT(pal.warm, dark)}>a walk of 1</text>
          <text x="186" y="64" fontSize="19" fontWeight="700" fontFamily="'DM Mono',monospace"
            fill={pal.ink2}>= an angle of 1</text>
          <text x="186" y="88" fontSize="19" fontWeight="700" fontFamily="'DM Mono',monospace"
            fill={pal.ink2}>one radian</text>
        </svg>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginTop:"0.3rem"}}>
          One whole turn is <b style={{color:TXT(pal.sandT, dark)}}>2π</b> of them, half a turn
          is π, a right angle is π/2. Which is why a wave that comes from a circle repeats
          every 2π, and why the period below is written the way it is.
        </div>
      </div>
    <Next dark={dark} onClick={next} label="Now drive the four numbers →"/>
  </>
}

function Trig_S4({next,dark}){
  const pal=P(dark)
  const[A,setA]=useState(1)
  const[B,setB]=useState(1)
  const[C,setC]=useState(0)
  const[D,setD]=useState(0)
  const[ans,setAns]=useState(null)
  const[touchedParam,setTouchedParam]=useState(false)
  // THE ONE FACT EVERYBODY GETS WRONG WAS A THING TO READ.
  // After the playground this slide ran 3505px without a single thing to do,
  // the longest unbroken stretch in the project, and the most-missed idea in
  // it, that a bigger multiplier on x SQUEEZES the wave rather than
  // stretching it, sat in the middle of that as a paragraph. The reader has
  // just dragged B. So they call it first, in two options, and the beats
  // underneath become the explanation of a thing they committed to.
  const[squeeze,setSqueeze]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // The plot keeps a real left gutter. PADL = 34 puts the origin at px 34, so
  // `Axes` sees room on the left (its `leftOk` test is ox > 24) and prints
  // the y numbers outside the axis, right-aligned at x = 28. An origin at px
  // 10 instead flips every y number to the INSIDE of the axis, at x = 16,
  // left-aligned, into the same band as the amplitude label, and at A = 2.5
  // the "A = 3.0" text and the "3" tick print on top of each other. The A
  // label starts at 38 with nothing behind it. Every marker below is
  // expressed through sx() and the two edge constants rather than the
  // literals 10 and W−10, so they all move with the mapping.
  const W=300,H=180
  const PADL=34,PADR=10
  const sx=v=>PADL+v/4*(W-PADL-PADR)
  const sy=v=>H/2-(v/3)*(H/2-12)
  const X0=sx(0),X4=sx(4)
  const Y3=sy(3), YM3=sy(-3)

  // A sample outside the band breaks the subpath rather than being bridged
  // to the next one: joined with an L it draws a straight chord across the
  // gap, which on A + D = 4 is 42px of flat top that the equation does not
  // contain and that nothing on screen marks as a cut.
  let curveClipped=false
  const curvePts=(()=>{
    const p=[]
    let pen="M"
    for(let i=0;i<=120;i++){
      const x=i/120*4,y=A*Math.sin(B*x*Math.PI+C)+D
      if(Math.abs(y)>3){ pen="M"; curveClipped=true; continue }
      p.push(`${pen}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`)
      pen="L"
    }
    return p.join(" ")
  })()
  const basePts=(()=>{
    const p=[]
    for(let i=0;i<=120;i++){
      const x=i/120*4,y=Math.sin(x*Math.PI)
      p.push(`${p.length===0?"M":"L"}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`)
    }
    return p.join(" ")
  })()

  const period=(2/B).toFixed(2)
  const amplitude=Math.abs(A).toFixed(1)

  const params=[
    {key:"A",val:A,set:setA,min:0.2,max:3,step:0.1,col:pal.warm,
     label:"A",desc:`Amplitude = ${amplitude}`},
    {key:"B",val:B,set:setB,min:0.25,max:3,step:0.25,col:pal.sage,
     label:"B",desc:`Period = ${period}`},
    {key:"C",val:C,set:setC,min:-3.14,max:3.14,step:0.1,col:pal.sand,
     // This readout is ALREADY in plot units (−C/(Bπ)), so it carries no "π"
     // suffix: appending one labels a shift the graph draws one unit wide as
     // "1.00π", and the SVG marker beside it has no suffix, so the two would
     // disagree on screen. Both report the same distance in the same units.
     label:"C",desc:`Phase shift = ${num2(-C/(B*Math.PI))}`},
    {key:"D",val:D,set:setD,min:-2,max:2,step:0.25,col:"#7050d0",
     label:"D",desc:`Vertical shift = ${num2(D)}`},
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"exploring", eyebrow:"Coach Pi",
        text:"The grey wave underneath never moves. Change one number and you can see exactly what that number owns." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.sand}>Sinusoidal Graphs</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.sand}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
          Four numbers control one pure wave, and every other wave is a sum of these.
        </div>
        {/* THE THREAD: the slide opens from what the last one left in the
            reader's hands, so the chapter reads as one lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          One point going round gives a height that rises and falls and never stops. Stop
          watching the circle and draw that height against time instead, and you have a{" "}
          <b style={{color:pal.warmT}}>wave</b>, the same object, unrolled. Four numbers are
          enough to describe any of them, which is a surprisingly small bill.
        </div>
        {/* The list of phenomena and the equation are two beats, and an
            instruction is not a beat at all. Chips, hero, pill. */}
        <div style={{display:"flex",gap:"0.45rem",flexWrap:"wrap",marginBottom:"0.2rem"}}>
          {["sound","light","radio","tides","AC current"].map(w=>(
            <span key={w} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:700,
              color:pal.sandT,background:dark?`${pal.sand}1c`:`${pal.sand}12`,
              border:`1px solid ${pal.sand}66`,borderRadius:16,padding:"0.2rem 0.62rem"}}>{w}</span>
          ))}
          <span style={{fontSize:"1.12rem",color:pal.ink2,alignSelf:"center"}}>all one equation</span>
        </div>
      </div>


      {/* Formula display: this is the hero of the slide, and every one of its
          four live numbers pops in its own colour, the same colour its gauge
          and its marker in the graph carry. */}
      <div style={{textAlign:"center",padding:"0.9rem 0.6rem",marginBottom:"0.9rem",
        borderRadius:12,background:dark?"rgba(168,137,62,0.1)":"rgba(168,137,62,0.11)",
        border:`2px solid ${pal.sand}55`}}>
        {/* The live equation is the card: at a flat 2.3rem it needed 472px
            in 289 and wrapped mid-expression while the sliders moved. */}
        <div className="kaus-nowrap-wide"
          style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.1rem,5.5vw,2.3rem)",
          fontWeight:800,color:pal.ink,lineHeight:1.2,letterSpacing:"-0.02em"}}>
          y = <motion.span key={`A${A}`} initial={{scale:1.22}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.warmT}}>{A.toFixed(1)}</motion.span>·sin(
          <motion.span key={`B${B}`} initial={{scale:1.22}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.sageT}}>{B.toFixed(2)}</motion.span>πx{" "}
          {/* THE SIGN BELONGS TO THE NUMBER. Written with a fixed "+" in the
              template, a negative C printed "πx + −0.30" and a negative D
              printed ") + −0.50": two signs where the reader should see one.
              C and D both run below zero on their sliders, so each span
              carries its own sign now. A and B never go negative here. */}
          <motion.span key={`C${C}`} initial={{scale:1.22}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:pal.sandT}}>{C>=0?`+ ${C.toFixed(2)}`:`− ${Math.abs(C).toFixed(2)}`}</motion.span>){" "}
          <motion.span key={`D${D}`} initial={{scale:1.22}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",color:TXT("#7050d0", dark)}}>{D>=0?`+ ${D.toFixed(2)}`:`− ${Math.abs(D).toFixed(2)}`}</motion.span>
        </div>
        {!touchedParam&&(
          <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",marginTop:"0.7rem",
            fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
            letterSpacing:"0.08em",textTransform:"uppercase",color:pal.sandT,
            background:dark?`${pal.sand}22`:`${pal.sand}12`,border:`1.5px solid ${pal.sand}`,
            borderRadius:20,padding:"0.42rem 1rem"}}>
            <motion.span animate={{x:[0,5,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
              style={{display:"inline-block"}}>↔</motion.span>
            Drag a number
          </div>
        )}
      </div>

      {/* SVG */}
      <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
        style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
          boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
        <div style={{background:dark?"#110e06":"#fdf8f0"}}>
          {/* Four letters, four different things done to one wave, and the
              point of the slide is that each one touches exactly one of
              them. The description therefore reports the four properties
              rather than the four numbers: how tall, how often, how far
              along, how high up. The control already said which letter
              moved and to what. */}
          <svg role="img" aria-label={`A sine wave against a numbered frame. It reaches ${say(Math.abs(A))} above and below its middle line, repeats ${say(B)} ${Math.abs(B)===1?"time":"times"} across the same span as the plain sine, ${
              C === 0 ? "starts where the plain sine starts" : (sh => `starts ${say(Math.abs(sh))} ${sh > 0 ? "later" : "earlier"} than the plain sine`)(-C/(B*Math.PI))
            }, and runs about the line y = ${say(D)}.${A < 0 ? " It is flipped upside down." : ""}`}
            viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block"}}>
            {[-2,-1,0,1,2].map(y=>(
              <line key={y} x1={X0} y1={sy(y)} x2={X4} y2={sy(y)}
                stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
            ))}
            {[0,1,2,3,4].map(x=>(
              <line key={x} x1={sx(x)} y1={12} x2={sx(x)} y2={H-12}
                stroke={dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.04)"} strokeWidth={1}/>
            ))}
            {/* The wave that most needs a frame. "Period = 2/B" and
                "amplitude = A" are claims about DISTANCES on this picture,
                and a bare horizontal line with no number on it supports
                neither. The mapping is x/4·(W−PADL−PADR)+PADL across and H/2
                − y/3·(H/2−12) down, so with the 34px left gutter x runs 64 px
                per unit and y only 26: one shared scale would put every y
                tick in the wrong place. The horizontal variable here is plain
                x, with the angle being Bπx inside the sine, so the axis is
                labelled x and not an angle unit. */}
            <Axes ox={X0} oy={sy(0)} W={W} H={H}
              sx={(W-PADL-PADR)/4} sy={(H/2-12)/3} dark={dark} part="lines"/>
            {/* Base sin(x) in grey */}
            <path d={basePts} fill="none" stroke={dark?"rgba(255,255,255,0.12)":"rgba(0,0,0,0.1)"}
              strokeWidth={1.5} strokeDasharray="4,3"/>
            {/* Transformed curve */}
            <path d={curvePts} fill="none" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"/>
            {/* The frame only holds |y| up to 3. When the wave leaves it the
                path breaks rather than bridging, and these two rules say
                where it was cut, so a missing peak is not read as a flat
                one. */}
            {curveClipped&&<>
              <line x1={X0} y1={Y3} x2={X4} y2={Y3} stroke={pal.warm} strokeWidth={1}
                strokeDasharray="3,4" opacity={0.5}/>
              <line x1={X0} y1={YM3} x2={X4} y2={YM3} stroke={pal.warm} strokeWidth={1}
                strokeDasharray="3,4" opacity={0.5}/>
              <text x={X4-4} y={Y3-5} fontSize={11} fontFamily="DM Mono" textAnchor="end"
                fill={TXT(pal.warm, dark)} opacity={0.75}>cut at ±3</text>
            </>}
            {/* Each parameter owns a marker in its own colour, so dragging a
                gauge visibly moves the thing its card names. Without them
                only A has a referent in this picture: the cards below claim B
                sets the period, C the phase and D the midline, and nothing on
                the graph moves that can be pointed at.

                D → the midline, drawn where the wave now oscillates about;
                B → a span bracket exactly one period wide, carrying 2/B;
                C → the wave's start offset from the grey reference wave. */}
            {/* D: the midline the wave rides on */}
            {D!==0&&<>
              <line x1={X0} y1={sy(D)} x2={X4} y2={sy(D)}
                stroke="#7050d0" strokeWidth={1.8} strokeDasharray="7,4" opacity={0.85}/>
              <text x={X4-4} y={sy(D)-6} fontSize={14} fontFamily="DM Mono" textAnchor="end"
                fill="#7050d0" fontWeight="bold"
                stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">
                midline {num2(D)}
              </text>
            </>}
            {/* Amplitude markers. Each line is drawn only while its own value
                is inside the plotted band, because sy(A+D) and sy(D−A) with
                no range test put the top one at y = −40 when A = 3 meets D =
                2, off the viewBox entirely and the label with it. The "A ="
                label drops BELOW its line when that line is within a text
                height of the ceiling, which is A + D above 2.6, the case that
                otherwise clips it. */}
            {A!==1&&(()=>{
              const top=A+D,bot=D-A
              const topIn=top<=3&&top>=-3,botIn=bot<=3&&bot>=-3
              if(!topIn&&!botIn) return null
              const ty=sy(top)
              return <>
                {topIn&&<line x1={X0} y1={ty} x2={X4} y2={ty}
                  stroke={pal.warm} strokeWidth={1.2} strokeDasharray="3,4" opacity={0.55}/>}
                {botIn&&<line x1={X0} y1={sy(bot)} x2={X4} y2={sy(bot)}
                  stroke={pal.warm} strokeWidth={1.2} strokeDasharray="3,4" opacity={0.55}/>}
                {topIn&&<text x={X0+4} y={ty<22?ty+17:ty-6} fontSize={15} fontFamily="DM Mono"
                  fill={TXT(pal.warm, dark)} fontWeight="bold"
                  stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">
                  A = {A.toFixed(1)}
                </text>}
              </>
            })()}
            {/* B: one whole period, measured on the graph. Whether one period
                fits in the four x units drawn is a question about the DATA,
                so it is asked in x units rather than as a pixel comparison
                against the right edge. */}
            {2/B<=4&&(()=>{
              const xe=sx(2/B)
              // The caption is about 153px wide at 15px DM Mono, so a
              // midpoint under 112 or over 212 runs it off the side of the
              // viewBox; at B = 3 the bracket is only 43px wide, and without
              // the clamp the midpoint puts the caption at x = 34 and cuts
              // its first four characters.
              const tx=Math.min(Math.max((X0+xe)/2,112),212)
              return <>
                <line x1={X0} y1={H-8} x2={xe} y2={H-8}
                  stroke={pal.sage} strokeWidth={2.5} opacity={0.9}/>
                <line x1={X0} y1={H-14} x2={X0} y2={H-2} stroke={pal.sage} strokeWidth={2.5}/>
                <line x1={xe} y1={H-14} x2={xe} y2={H-2} stroke={pal.sage} strokeWidth={2.5}/>
                <text x={tx} y={H-16} fontSize={15} fontFamily="DM Mono" textAnchor="middle"
                  fill={TXT(pal.sage, dark)} fontWeight="bold"
                  stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">
                  one period = {period}
                </text>
              </>
            })()}
            {/* C: how far the wave's start has slid off the grey
                reference */}
            {C!==0&&(()=>{
              const shift=-C/(B*Math.PI)          // in the plot's own x units
              if(shift<0||shift>4) return null
              const mx=sx(shift)
              // "shifted 4.00" is about 101px wide, so a left-anchored
              // caption past x = 193 hangs off the right edge. Max shift here
              // is 3.14/(0.25π) = 4.00 exactly, which does, so the caption
              // flips sides.
              const flip=mx>193
              return <>
                <line x1={X0} y1={sy(D)} x2={mx} y2={sy(D)}
                  stroke={pal.sand} strokeWidth={4} opacity={0.75} strokeLinecap="round"/>
                <circle cx={mx} cy={sy(D)} r={5} fill={pal.sand}/>
                <text x={flip?mx-6:mx+6} y={sy(D)+20} fontSize={14} fontFamily="DM Mono"
                  textAnchor={flip?"end":"start"}
                  fill={TXT(pal.sand, dark)} fontWeight="bold"
                  stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">
                  shifted {num2(shift)}
                </text>
              </>
            })()}
            {/* The numbers go on last: an SVG has no z-index, so drawn
                where the axes are they end up under the curve. */}
            <Axes ox={X0} oy={sy(0)} W={W} H={H}
              sx={(W-PADL-PADR)/4} sy={(H/2-12)/3} dark={dark} bg={dark?"#110e06":"#fdf8f0"} part="labels"/>
          </svg>
        </div>

        {/* Four sliders */}
        <div className="kaus-cardx" style={{padding:"0.9rem 1.2rem",
          background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.9)",
          borderTop:`1px solid ${dark?"rgba(255,255,255,0.05)":"rgba(0,0,0,0.05)"}`,
          display:"flex",flexDirection:"column",gap:"0.6rem"}}>
          {params.map(({key,val,set,min,max,step,col,label,desc})=>(
            <div key={key}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:"0.25rem"}}>
                {/* The gauge prints C and D to two decimals, matching the
                    hero equation two blocks up: one decimal there reads C =
                    −3.1 against C = −3.14 above, and D = 0.3 against D =
                    0.25, which is two live readouts of one number disagreeing
                    on screen. A is the only one whose step is a tenth, so it
                    keeps one decimal. */}
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  color:TXT(col, dark),fontWeight:800}}>{label} = {neg(val.toFixed(key==="A"?1:2))}</span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                  color:TXT(col, dark),fontWeight:700}}>{desc}</span>
              </div>
              <ParamGauge dark={dark} value={val} onChange={v=>{setTouchedParam(true);set(v)}} min={min} max={max} step={step} col={col}
                ariaLabel={`${label}, ${desc}`} valueText={`${label} = ${val.toFixed(key==="A"?1:2)}`}/>
            </div>
          ))}
        </div>
      </motion.div>

      {/* A playground says what it PROVES. Four gauges and four live readouts
          name nothing on their own, and the thing the dragging establishes is
          that the four effects are independent: each number owns one property
          of the wave and touching it leaves the other three alone. That is
          what makes reading a wave backwards possible at all, and it is the
          whole reason the slide has four separate controls instead of
          one. */}
      <div className="kaus-cardx" style={{borderRadius:12,padding:"0.9rem 1.1rem",marginBottom:"0.9rem",
        borderLeft:`5px solid ${pal.warm}`,
        background:dark?`${pal.warm}12`:`${pal.warm}08`}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
          color:pal.ink,lineHeight:1.45,marginBottom:"0.4rem"}}>
          Four knobs, and <b style={{color:pal.warmT,fontWeight:800}}>three of them are independent</b>.
        </div>
        {/* THE READING ORDER IS A LIST, SO IT IS A LIST. This was 122 words
            in one block: what each knob does, why B is the exception, and
            the order a measured wave is read in, all running together. The
            order is three steps and now looks like three steps, and the
            exception is one line instead of being buried mid-paragraph. */}
        {/* The reason B drags the shift with it is argued in full under the
            formula below, where −C/B comes out of asking where the handed-over
            angle is zero. Repeating the reason here left the same fact on the
            slide twice, in two different depths. */}
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginBottom:"0.5rem"}}>
          Drag A, D or C and the other readouts hold still. Only{" "}
          <b style={{color:pal.warmT,fontWeight:800}}>B</b> drags a second one with it.
        </div>
        <ExSteps dark={dark} accent={pal.warm} steps={[
          <>Read the height and the level first.</>,
          <>Then the period.</>,
          <>Then the slide, which is the only one that had to wait.</>,
        ]}/>
        <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7,marginTop:"0.5rem"}}>
          That order is what lets you read a measured wave{" "}
          <b style={{color:pal.warmT,fontWeight:800}}>backwards</b> into four numbers instead of
          guessing at its shape.
        </div>
      </div>

      {/* THE FOUR LETTERS NEVER APPEAR TOGETHER IN A WRITTEN WAVE. The four
          cards below each say what one letter does, carefully, and the
          readout above prints the four VALUES, so the reader has seen
          “1.0·sin(1.00πx + 0.00) + 0.00” and has never once seen the shape
          those numbers are filling in. Without it the letters are four
          facts to hold rather than four places to look at. */}
      <div style={{textAlign:"center",borderRadius:12,padding:"0.85rem 0.8rem",
        marginBottom:"0.7rem",border:`2px dashed ${pal.sand}77`,
        background:dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.6)"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.5rem,6.4vw,2rem)",
          fontWeight:800,color:pal.ink,lineHeight:1.3,letterSpacing:"-0.02em",
          marginBottom:"0.4rem",overflowWrap:"anywhere"}}>
          y = <span style={{color:pal.warmT}}>A</span>·sin(
          <span style={{color:pal.sageT}}>B</span>x +{" "}
          <span style={{color:pal.sandT}}>C</span>) + <span style={{color:TXT("#7050d0", dark)}}>D</span>
        </div>
        {/* WHERE EACH LETTER SITS IS A MAP, NOT A SENTENCE. This was one
            77-word block holding three different things: a claim about the
            chapter, a reading of four positions in the formula above, and a
            housekeeping note about what the sliders write. The four positions
            are four chips in the four colours they already wear in the
            equation, so the eye goes from the chip to the letter; the note is
            a note; and the claim keeps its own line. */}
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,textAlign:"left",
          marginBottom:"0.6rem"}}>
          Every wave in this chapter is that one line with four numbers in it.
        </div>
        {/* FOUR CHIPS USED TO SAY WHERE EACH LETTER SITS: A "in front", B
            "against the x", C "inside the bracket", D "outside it". That is
            a map of the page, not an explanation, and it is exactly the
            kind of thing a reader memorises and then cannot use: it says
            nothing about why a number pressed against the x SQUEEZES the
            wave rather than stretching it, which is the one thing everybody
            gets wrong.
            The letters split into two groups for a reason, and the reason
            explains every behaviour on this slide at once, the −C/B shift
            included. So the groups are named by what they act on, and the
            backwards behaviour of the inside pair is argued rather than
            reported. */}
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(200px,100%),1fr))",
          gap:"0.5rem",marginBottom:"0.7rem",textAlign:"left"}}>
          {[
            {head:"Outside the sine",cols:[["A",pal.warmT],["D",TXT("#7050d0", dark)]],
             body:<>These two get hold of the answer <i>after</i> the sine has produced it.{" "}
               <b style={{color:pal.warmT}}>A</b> multiplies that answer, so the wave gets
               taller; <b style={{color:TXT("#7050d0", dark)}}>D</b> is added to it, so the
               whole wave lifts. They do exactly what they look like they do.</>},
            {head:"Inside the sine",cols:[["B",pal.sageT],["C",pal.sandT]],
             body:<>These two never touch the answer. They change the{" "}
               <b style={{color:pal.sageT}}>angle</b> handed to the sine in the first place,
               and that is why they act backwards.</>},
          ].map(({head,cols,body},i)=>(
            <div key={i} style={{borderRadius:12,padding:"0.7rem 0.85rem",
              border:`1.5px solid ${pal.bdr}`,background:dark?"rgba(255,255,255,0.03)":"rgba(0,0,0,0.02)"}}>
              <div style={{display:"flex",alignItems:"center",gap:"0.4rem",marginBottom:"0.35rem"}}>
                {cols.map(([sym,col])=>(
                  <b key={sym} style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:col}}>{sym}</b>
                ))}
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                  letterSpacing:"0.07em",textTransform:"uppercase",color:pal.ink2}}>{head}</span>
              </div>
              <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6}}>{body}</div>
            </div>
          ))}
        </div>
        {/* TWENTY-THREE RENDERED LINES, and three of the four sentences in
            it answer the same question about a different letter. One
            question, asked once, then one named beat per letter: the reader
            can go straight to the one that caught them out instead of
            re-reading the paragraph to find it. */}
        {squeeze===null&&(
          <div style={{borderRadius:12,padding:"0.85rem 1rem",marginBottom:"0.8rem",
            border:`2px solid ${pal.sage}`,background:dark?`${pal.sage}12`:`${pal.sage}08`,
            textAlign:"left"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
              color:pal.ink,lineHeight:1.6,marginBottom:"0.6rem"}}>
              Call it before you read on. You doubled{" "}
              <b style={{color:pal.sageT}}>B</b> a moment ago. Did the wave stretch out, or
              squeeze up?
            </div>
            <div style={{display:"grid",gap:"0.45rem",
              gridTemplateColumns:"repeat(auto-fit,minmax(min(150px,100%),1fr))"}}>
              {["It stretched out","It squeezed up"].map((lab,i)=>(
                <button key={lab} onClick={()=>{setSqueeze(i)}}
                  style={{minHeight:46,borderRadius:12,cursor:"pointer",
                    fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                    color:pal.ink,background:"transparent",
                    border:`2px solid ${pal.sage}55`}}>
                  {lab}
                </button>
              ))}
            </div>
          </div>
        )}
        {squeeze!==null&&(
          <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,textAlign:"left",
            marginBottom:"0.6rem",paddingLeft:"0.9rem",
            borderLeft:`4px solid ${squeeze===1?pal.sage:"#A32D2D"}`}}>
            {squeeze===1
              ? <>It squeezed up, and here is why that is the one everybody gets backwards.</>
              : <>It squeezed up. Almost everyone says stretched, because a bigger number
                 sounds like more wave, and here is exactly where that goes wrong.</>}
          </div>
        )}
        {squeeze!==null&&(<>
        {/* THE ANSWER WAS PRINTED UNDER THE QUESTION. The eyebrow on the
            first beat reads "why a bigger B squeezes", so a reader choosing
            between stretched and squeezed could see the verdict while
            choosing. The whole explanation opens once the call is made. */}
        <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.7,textAlign:"left",
          marginBottom:"0.5rem"}}>
          Here is the backwards bit, and it is worth getting once rather than remembering four
          times. The sine machine only ever asks one thing: <i>what angle am I being
          handed?</i>
        </div>
        <ExBeats dark={dark} accent={pal.sand} beats={[
          {k:"Why a bigger B squeezes", read:<>Put{" "}
            <span className="kaus-nowrap-wide" style={{fontFamily:"'DM Mono',monospace"}}>2x</span>{" "}
            inside it and you reach any given angle at <b style={{color:pal.sageT}}>half</b> the
            x you needed before, so everything the wave does happens twice as soon, and one full
            turn is over in half the distance. A bigger B{" "}
            <b style={{color:pal.sageT}}>squeezes</b> the wave.</>},
          {k:"Why a positive C goes left", read:<>Same story for C: adding to the angle means you
            arrive at it <b style={{color:pal.sandT}}>earlier</b>, so a positive C slides the
            wave left, not right.</>},
          {k:"Where a cycle starts", read:<>Wherever the handed-over angle is zero, which is{" "}
            <span style={{fontFamily:"'DM Mono',monospace",color:pal.sandT,fontWeight:700,
            whiteSpace:"nowrap"}}>Bx + C = 0</span>, that is{" "}
            <span style={{fontFamily:"'DM Mono',monospace",color:pal.sandT,fontWeight:700,
            whiteSpace:"nowrap"}}>x = −C/B</span>. Which is exactly why the shift readout moved
            when you dragged B.</>},
        ]}/>
        </>)}
        <div style={{height:"0.6rem"}}/>
        {/* THE TABLE GAVE THE ANSWER AWAY TOO: its B card reads "bigger
            multiplier, tighter wave". It is the reference you check yourself
            against, so both it and this note open with the explanation. */}
        {squeeze!==null&&<div style={{fontSize:"1.12rem",color:pal.ink,lineHeight:1.6,textAlign:"left"}}>
          The sliders write Bπ rather than B, so one whole turn of the wave lands on a tidy
          number of squares. Which is why the rules below never say B: it is the whole thing
          multiplying x, the π included, that sets the period.
        </div>}
      </div>

      {/* Four-parameter table */}
      {squeeze!==null&&<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(196px, 100%), 1fr))",gap:"0.6rem",marginBottom:"0.9rem"}}>
        {[
          {sym:"A",col:pal.warm,name:"Amplitude",desc:"How far the peaks reach above the midline. Amplitude is |A|, so a minus sign turns the wave upside down and leaves its height alone."},
          /* The two middle cards state the rule in the one form that is true
             of either shape: divide by whatever multiplies x. Stating 2π/B
             and −C/B is the rule for y=A·sin(Bx+C) and NOT for the
             y=A·sin(Bπx+C) this playground plots, so the cards and the gauges
             would disagree. That single sentence also covers the 3sin(2x−π)
             question below, where the multiplier is 2. */
          {sym:"B",col:pal.sage,name:"Frequency",desc:"Period = 2π ÷ whatever multiplies x. B does not stretch the wave, it hurries it: bigger multiplier, tighter wave."},
          {sym:"C",col:pal.sand,name:"Phase shift",desc:"Offset = −C ÷ whatever multiplies x. It decides where the wave starts and has no say in anything else."},
          {sym:"D",col:"#7050d0",name:"Vertical shift",desc:"Lifts or drops the midline by D. The wave rides along on top of it, same shape, new sea level."},
        ].map(({sym,col,name,desc})=>(
          <div key={sym} style={{borderRadius:12,padding:"0.85rem 1rem",
            border:`2px solid ${col}`,
            background:dark?`${col}12`:`${col}08`,
            boxShadow:dark?`0 3px 16px ${col}30`:`0 3px 12px ${col}18`}}>
            <div style={{display:"flex",gap:"0.5rem",alignItems:"center",marginBottom:"0.45rem"}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
                color:TXT(col, dark),fontWeight:800,lineHeight:1}}>{sym}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:pal.ink,fontWeight:700}}>{name}</span>
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink,lineHeight:1.6}}>{desc}</div>
          </div>
        ))}
      </div>}

    </motion.div>

    {/* Flavour "trap": the options shuffle 1, 2, 3 and π between the two
        labels, so a reader with the right numbers in the wrong slots still
        finds something that looks plausible. */}
    {/* An opening that describes four dragged knobs describes the screen back
        to the person who has been looking at it, and the gauges are still at
        A = 1, B = 1, C = 0, D = 0 when this line is read. It states what the
        four controls are FOR, which is the claim the card above them makes,
        and hands the reading itself over to the question. */}
    {/* AN INLINE whiteSpace BEATS .kaus-nowrap-wide AND ITS MEDIA QUERY.
        The class exists exactly so that a handful of long expressions may
        wrap below 360 rather than be drawn under the type floor or cut,
        and the expression in this question carried the class and an
        inline nowrap at the same time: the inline rule won, the wave
        stayed on one line at 231px inside the 208 the card gives at 320,
        and its end was cut off. The class alone does the job it was
        written for.
        AND A JSX COMMENT CANNOT SIT IN AN ATTRIBUTE POSITION. Put between
        the tag name and q=, this note made the chapter fail to load, and
        only ux/allslides.mjs saw it: the production build compiled, the
        checkers passed, and slideclip reported the chapter clean because
        a page that renders nothing has nothing sticking out of it. */}
    <MCQ dark={dark} topic="Reading a wave backwards" accent={pal.sand} flavour="trap"
        coachTip="A slide and a lift move where the wave sits. Height and repeat rate are somebody else’s job."
        q={<>Read this wave backwards: <b className="kaus-nowrap-wide"
          style={{color:pal.sandT,fontWeight:800,display:"inline-block"}}>y = 3·sin(2x − π) + 1</b>.
          What are its <b style={{color:pal.warmT,fontWeight:800}}>amplitude</b> and{" "}
          <b style={{color:pal.sageT,fontWeight:800}}>period</b>?</>}
        options={["Amplitude=3, Period=π","Amplitude=3, Period=2π","Amplitude=1, Period=π","Amplitude=2, Period=3"]}
      wrongNotes={[
        null,
        "The amplitude is right. The 2 pressed against the x squeezes the wave, so one full cycle takes 2π ÷ 2.",
        "The period is right. The 1 on the end lifts the whole wave, and the amplitude is the number out in front of the sine.",
        "The 3 and the 2 have swapped jobs. The 3 multiplies the sine, so it is the amplitude; the 2 multiplies x, so it sets the period.",
      ]}
        correct={0}
        explanation={<>
          <ExFacts dark={dark} accent={pal.sand} items={[
            { term:"3", read:"is the amplitude, read straight off the front with no work at all." },
            { term:"2", read:"sets the period, 2π ÷ 2 = π, so the wave repeats twice as often.", color:pal.sageT },
            { term:"−π", read:"slides it sideways, changing where it starts and not its shape." },
            { term:"+1", read:"lifts the midline, moving the whole wave up with the amplitude untouched.", color:pal.warmT },
          ]}/>
        </>}
        takeaway={<>Amplitude is read off the front, period comes from the x-multiplier alone. The other two numbers move the wave without reshaping it.</>}
        hint="Amplitude and period live in two different slots of that expression, and neither of the remaining numbers touches either of them. Find the slot for each, then ask what a multiplier pressed against the x does to how often the wave repeats."
        onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("The 2π answer reads the bracket as though it said x, with the 2 doing nothing at all. Put x = π into 2x and see how far round the sine has already travelled.")}}}
      />
      {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
          border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
          Sound, light, the current in the wall. Every one of them is these four numbers.
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="amplitude = |A| · period = 2π ÷ the x-multiplier · shift = −C ÷ the x-multiplier"/>
        <Next dark={dark} onClick={next} label="Why one answer is never one answer →"/>
      </motion.div>}
  </>
}

// ── S5: Trig equations ────────────────────────────────────────────────────────
function Trig_S5({next,dark}){
  const pal=P(dark)
  // A SET, NOT ONE INDEX. These cards were an exclusive accordion, so
  // opening the next one unmounted the one just read. Rule: nothing on
  // the page disappears once it has been shown.
  const[phase,setPhase]=useState(()=>new Set([0]))
  const togglePhase=k=>setPhase(p=>{const n=new Set(p); n.has(k)?n.delete(k):n.add(k); return n})
  const[unlocked,setUnlocked]=useState(0)
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=210,cx=150,cy=128,r=88
  const ptAt=deg=>{const rad=deg*Math.PI/180;return[cx+r*Math.cos(rad),cy-r*Math.sin(rad)]}
  const[p1x,p1y]=ptAt(30)
  const[p2x,p2y]=ptAt(150)
  const lineY=cy-r*0.5

  const steps=[
    // The 30-60-90 triangle is reached by tapping a dot where the special
    // angles are taught, and sin(30°) is never printed there, so this step
    // cannot hand the crossing back as something already known or the
    // triangle as something already built. It names the ratio the triangle
    // gives and does the work here.
    {title:"Draw the line y = 1/2 across the circle",col:pal.warm,
     body:<>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.6rem"}}>
         sin(x) is the y-coordinate on the unit circle. So sin(x)=1/2 is really asking:{" "}
         <strong style={{color:pal.warmT}}>where does the circle cross the horizontal line y=1/2?</strong>
       </div>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
         One crossing comes straight out of the 30-60-90 triangle behind the special angles: the leg
         opposite the 30° corner is half the hypotenuse, so sin(30°)=1/2.
         That makes x = π/6 one solution. <strong style={{color:pal.warmT}}>No new formula, just that triangle read on the circle</strong>.
       </div>
     </>},
    {title:"The line crosses the circle twice",col:pal.sage,
     body:<>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.6rem"}}>
         A horizontal line through a circle almost always hits it at <strong style={{color:pal.sageT}}>two</strong> points,
         mirrored left-right across the vertical axis. Both points sit at the same height, so same sine.
       </div>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
         The mirror point is the same distance from 180° as the first point is from 0°:
         x = π − π/6 = 5π/6. That’s the identity sin(π−θ)=sin(θ), not a rule to memorise,
         just “the circle is symmetric left to right.”
       </div>
     </>},
    {title:"The circle keeps spinning, so do the solutions",col:pal.sand,
     body:<>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.6rem"}}>
         Nothing stops the point from going around again. After a full turn (2π) it’s back at the same spot,
         crossing y=1/2 at the exact same two places, forever.
       </div>
       <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
         So the two solutions you found aren’t the only ones: they’re just the first lap.
         Every solution is <strong style={{color:pal.sandT}}>x = π/6 + 2πk</strong> or{" "}
         <strong style={{color:pal.sandT}}>x = 5π/6 + 2πk</strong>, for any whole number k, positive or negative.
       </div>
     </>},
  ]

  const understood = unlocked>=steps.length
  function advance(i){
    playSound("correct")
    setUnlocked(u=>Math.max(u,i+1))
    // The Set accumulates: opening the next step never closes the one just read.
    if(i<steps.length-1)setPhase(p=>{const n=new Set(p);n.add(i+1);return n})
  }


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"idle", eyebrow:"Coach Pi",
        text:"A trig equation asks where a line crosses a circle that never stops turning." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#c03050"}>Trig Equations</SlideEyebrow>
      <div style={{borderLeft:"5px solid #c03050",paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
          A trig equation with any solution at all has infinitely many. The circle is why.
        </div>
        {/* THE THREAD: the slide opens from what the last one left in the
            reader's hands, so the chapter reads as one lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          That wave repeats for ever, in both directions. So a horizontal line drawn through it
          does not cross once. It crosses for ever, and that is not a complication anybody
          invented. It is the circle, coming back round.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.8}}>
          Which is why the method is not a trick to memorise. It is reading the circle
          carefully.
        </div>
      </div>
    </motion.div>

    {/* THE UNIT IS NOT NEW HERE ANY MORE. It used to be introduced on this
        slide, with the comment that every angle up to here had been degrees.
        That was wrong by one slide: the wave gauge prints sin(1.00πx) the
        moment it opens and its closing question asks for the period of
        sin(2x − π). What a radian IS now lands there, where the first π
        appears. What belongs here is what this slide actually spends: the
        conversion both ways, and the one mistake that turns a right answer
        into a completely wrong one. */}
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{delay:0.08}}
      style={{borderRadius:12,padding:"0.9rem 1rem",marginBottom:"0.9rem",
        border:`2px solid ${pal.sand}`,background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
        letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(pal.sandT, dark),
        marginBottom:"0.45rem"}}>every answer below is in that unit</div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72}}>
        The walk round the circle, from the wave slide: one whole turn is{" "}
        <b style={{color:TXT(pal.sandT, dark)}}>2π</b> of it, so π/6 and 30° are the same
        angle written two ways, and every answer on this slide is written the first way.
      </div>
      <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.72,marginTop:"0.55rem"}}>
        It is also why every formula about waves and about the slope of a sine is clean in
        radians and carries a stray π/180 in degrees, and why a calculator left in the wrong
        mode gives you an answer that is not slightly wrong but completely wrong.
      </div>
      <div style={{display:"grid",gap:"0.4rem",marginTop:"0.6rem",
        gridTemplateColumns:"repeat(auto-fit,minmax(min(104px, 100%), 1fr))"}}>
        {[["30°","π/6"],["90°","π/2"],["180°","π"],["360°","2π"]].map(([d,r])=>(
          <div key={d} style={{minWidth:0,borderRadius:12,padding:"0.45rem 0.5rem",
            textAlign:"center",border:`1.5px solid ${pal.sand}77`,
            background:dark?"rgba(0,0,0,0.2)":"rgba(255,255,255,0.7)"}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              color:pal.ink2}}>{d}</div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
              color:TXT(pal.sandT, dark),lineHeight:1.2}}>{r}</div>
          </div>
        ))}
      </div>
      <div style={{marginTop:"0.55rem",fontSize:"1.2rem",color:pal.ink2,lineHeight:1.6}}>
        To go from degrees to radians, multiply by π/180. The other way, multiply by 180/π.
      </div>
    </motion.div>

    {/* The equation the whole slide reasons about is the hero here, not a
        1.15rem fragment at the end of a paragraph. */}
    <motion.div initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} transition={{delay:0.1}}
      style={{textAlign:"center",marginBottom:"0.9rem"}}>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.82rem,7.6vw,2.45rem)",fontWeight:800,
        color:pal.ink,lineHeight:1.15,letterSpacing:"-0.02em"}}>
        sin(x) = <span style={{color:TXT("#c03050", dark)}}>1/2</span>
      </div>
      <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:600,
        color:pal.ink,marginTop:"0.4rem"}}>
        So how many x are there?
      </div>
    </motion.div>

    {/* Live unit-circle diagram: reveals as steps are unlocked */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
      <div style={{background:dark?"linear-gradient(135deg,#2a0e18,#4a1828)":"linear-gradient(135deg,#7a1830,#c03050)",
        padding:"0.75rem 1.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:"#fff",fontWeight:700}}>
          Where the circle meets y = 1/2
        </div>
      </div>
      <div style={{background:dark?"#150a0d":"#fdf3f5",display:"flex",justifyContent:"center"}}>
        {/* This picture fills in a step at a time, and the filling in IS the
            answer to "so how many x are there": one crossing, then the
            second one nobody expects, then a radius that keeps going round
            and keeps landing on the same two. So the label reports how far
            the reveal has got, and it never names a crossing before the
            step that earns it. */}
        <svg role="img" aria-label={`A circle of radius 1 on a numbered frame, with a dashed red horizontal line drawn across it at the height y = 1/2, cutting the circle in two places. ${
            unlocked<1?"Neither crossing is marked yet."
            :unlocked<2?"The first crossing is marked, up and to the right, with a radius drawn out to it and labelled pi over 6."
            :unlocked<3?"Both crossings are marked: one up and to the right at pi over 6, one up and to the left at 5 pi over 6, each with its own radius drawn out to it. They sit at the same height, which is why one line cuts both."
            :"Both crossings are marked, pi over 6 to the right and 5 pi over 6 to the left, and a third radius now sweeps round the circle without stopping, flashing each crossing in turn every time it passes: the same two places, lap after lap."}`}
          viewBox={`0 0 ${W} ${H}`} width="100%" style={{display:"block",maxWidth:320}}>
          {/* The second unit circle that earns a frame, for the most literal
              reason in the module: the slide asks where the circle crosses
              the horizontal line y = 1/2, and without a numbered y axis that
              line floats at no measured height. Stepped in halves, the red
              line lands exactly on the 0.5 tick and the question answers half
              of itself. One unit is r pixels each way; minPx 40 buys the 0.5
              step. */}
          <Axes ox={cx} oy={cy} W={W} H={H} sx={r} sy={r} dark={dark} minPx={40} part="lines"/>
          <circle cx={cx} cy={cy} r={r} fill="none" stroke={dark?"rgba(255,255,255,0.18)":"rgba(0,0,0,0.14)"} strokeWidth={1.5}/>
          {/* the y=1/2 line, the whole point of the slide, in two pieces. The
              y tick labels are right-aligned just left of the axis and this
              line crosses at exactly the height of the 0.5 one, so one line
              ran straight through the glyphs: the halo behind a number
              follows its outline and not a box, so the dashes came through
              the space between the 0 and the 5 and the label read as 0:5.
              The line now stops short of the label and picks up again at the
              axis. */}
          <line x1={20} y1={lineY} x2={cx-30} y2={lineY} stroke="#c03050" strokeWidth={2} strokeDasharray="6,4" opacity={0.75}/>
          <line x1={cx-3} y1={lineY} x2={W-20} y2={lineY} stroke="#c03050" strokeWidth={2} strokeDasharray="6,4" opacity={0.75}/>
          {/* THE LABEL ON THIS LINE IS GONE, and it was printing on top of
              another one. It sat at the right-hand end of the line, seven
              above it; the first crossing the slide reveals sits ON the line
              near that same end, and its own label sits seven above it too,
              so the moment a reader pressed the first insight the picture
              read "pi/61/2" in two colours. Measured at 390: 27 by 18 pixels
              of overlap.
              Moving it was the obvious repair and the wrong one. The card
              this figure sits in is titled "Where the circle meets y = 1/2",
              four lines above, the line is the only red thing in the
              drawing, and the 0.5 on the axis already gives its height. The
              label was saying a third time what two other things said, and
              charging a collision for it. */}

          {unlocked>=1&&<g>
            <line x1={cx} y1={cy} x2={p1x} y2={p1y} stroke={pal.warm} strokeWidth={2.5} opacity={0.8}/>
            <circle cx={p1x} cy={p1y} r={9} fill={pal.warm} stroke={dark?"#150a0d":"#fdf3f5"} strokeWidth={2.5}/>
            <text x={p1x+13} y={p1y-7} fontSize={19} fontFamily="DM Mono" fill={TXT(pal.warm, dark)} fontWeight="bold"
              stroke={dark?"#150a0d":"#fdf3f5"} strokeWidth={3} paintOrder="stroke">π/6</text>
          </g>}
          {unlocked>=2&&<g>
            <line x1={cx} y1={cy} x2={p2x} y2={p2y} stroke={pal.sage} strokeWidth={2.5} opacity={0.8}/>
            <circle cx={p2x} cy={p2y} r={9} fill={pal.sage} stroke={dark?"#150a0d":"#fdf3f5"} strokeWidth={2.5}/>
            <text x={p2x-13} y={p2y-7} fontSize={19} fontFamily="DM Mono" fill={TXT(pal.sage, dark)} fontWeight="bold" textAnchor="end"
              stroke={dark?"#150a0d":"#fdf3f5"} strokeWidth={3} paintOrder="stroke">5π/6</text>
          </g>}
          {/* Step 3 claims the solutions repeat forever because the point
              keeps going around, and a picture frozen at two dots gives that
              claim no referent. A radius sweeps the circle without stopping,
              and each time it passes one of the two crossings that crossing
              flashes, so every lap landing in the same two places is
              something to watch rather than read. */}
          {unlocked>=3&&<g>
            {/* Counterclockwise, which is the direction the whole module
                measures angles in, and the direction the two crossing
                flashes below are already timed for: a positive rotate runs
                clockwise and put the radius on the far side of the circle
                at the moment each crossing lit up. */}
            <motion.g animate={{rotate:-360}} transition={{duration:5,repeat:Infinity,ease:"linear"}}
              style={{transformOrigin:`${cx}px ${cy}px`}}>
              <line x1={cx} y1={cy} x2={cx+r} y2={cy} stroke={pal.sand} strokeWidth={2} opacity={0.75}/>
              <circle cx={cx+r} cy={cy} r={6} fill={pal.sand}/>
            </motion.g>
            {[[p1x,p1y,pal.warm],[p2x,p2y,pal.sage]].map(([qx,qy,qc],k)=>(
              <motion.circle initial={{opacity:0,r:13}} key={k} cx={qx} cy={qy} r={13} fill="none" stroke={qc} strokeWidth={2.5}
                animate={{opacity:[0,0.95,0],r:[10,19,10]}}
                transition={{duration:5,repeat:Infinity,ease:"easeOut",
                  /* Without `times` the three keyframes spread evenly over
                     the 5s lap, so the flash peaked 2.5s after the arm
                     passed, which is half a revolution later. Pinned to the
                     front of the cycle it peaks 0.2s after the arm arrives. */
                  times:[0,0.04,0.3],
                  delay:k===0?5*(30/360):5*(150/360)}}/>
            ))}
            <text x={cx} y={H-4} fontSize={15} fontFamily="DM Mono" textAnchor="middle"
              fill={TXT(pal.sand, dark)} fontWeight="bold">every lap: + 2πk</text>
          </g>}
          {/* The numbers go on last: an SVG has no z-index, so drawn
              where the axes are they end up under the curve. */}
          <Axes ox={cx} oy={cy} W={W} H={H} sx={r} sy={r} dark={dark} minPx={40} bg={dark?"#150a0d":"#fdf3f5"} part="labels"/>
        </svg>
      </div>
      <div style={{padding:"0.65rem 1.2rem",borderTop:`1px solid ${pal.bdr}`,
        fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink2,textAlign:"center"}}>
        {/* Step 1 is open from the first frame and nothing in it is left to
            do, so asking for it to be worked through pointed at a step that
            is already finished. The control that lands the first crossing is
            the button at the end of it, so the caption names that button. */}
        {unlocked===0&&"Two crossings on the first lap alone. Step 1 has the first of them."}
        {unlocked===1&&"One crossing down. Step 2 has the other one."}
        {unlocked===2&&"Both crossings for this lap. Open step 3: the circle doesn’t stop turning."}
        {understood&&<span style={{color:pal.sandT,fontWeight:700}}>Both points, every lap: +2πk forever.</span>}
      </div>
    </motion.div>

    {/* Reasoning steps: an accordion, not a quiz */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.9rem"}}>
      {steps.map(({title,col,body},i)=>(
        <motion.div key={i}
          initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          transition={{delay:0.06*i}}
          style={{borderRadius:12,overflow:"hidden",
            border:`2px solid ${phase.has(i)?col:`${col}44`}`,
            boxShadow:phase.has(i)?dark?`0 5px 24px ${col}44`:`0 5px 18px ${col}22`:"none",
            transition:"border-color 0.2s,box-shadow 0.2s"}}>
          <motion.button whileHover={{y:-2,boxShadow:`0 4px 16px ${col}30`}} whileTap={{scale:0.98}}
            onClick={()=>togglePhase(i)}
            className="kaus-cardx" style={{width:"100%",textAlign:"left",border:"none",
              cursor:"pointer",padding:"0.85rem 1.1rem",
              background:phase.has(i)?dark?`${col}18`:`${col}0c`:"transparent",
              display:"flex",alignItems:"center",gap:"0.9rem",transition:"background 0.2s"}}>
            <div style={{width:28,height:28,borderRadius:"50%",flexShrink:0,
              background:unlocked>i?whiteOn(col):phase.has(i)?whiteOn(col):dark?`${col}25`:`${col}15`,
              border:`2px solid ${col}`,
              display:"flex",alignItems:"center",justifyContent:"center",
              fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              color:TXT((unlocked>i||phase.has(i))?"#fff":col, dark),fontWeight:800}}>
              {unlocked>i?"✓":i+1}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:TXT(phase.has(i)?col:pal.ink, dark),fontWeight:700,transition:"color 0.2s"}}>
              {title}
            </div>
            <motion.span animate={{rotate:phase.has(i)?180:0}} transition={{duration:0.25}}
              style={{color:TXT(col, dark),display:"inline-block",fontSize:"0.93rem",
                marginLeft:"auto",flexShrink:0}}>▼</motion.span>
          </motion.button>
          <AnimatePresence>
            {phase.has(i)&&(
              <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                exit={{opacity:0,height:0}} transition={{duration:0.28}}>
                <div style={{padding:"0 1.1rem 1rem",borderTop:`1px solid ${col}33`}}>
                  <div style={{paddingTop:"0.8rem"}}>{body}</div>
                  <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
                    onClick={e=>{e.stopPropagation();advance(i)}}
                    style={{marginTop:"0.8rem",background:whiteOn(col),border:"none",
                      borderRadius:12,padding:"0.6rem 1.4rem",
                      color:"#fff",fontSize:"1.12rem",fontWeight:700,
                      cursor:"pointer",boxShadow:`0 4px 16px ${col}44`}}>
                    {/* "Got it" is what the coach bar's dismiss says, so the
                        last step of this stack said the same two words as a
                        control that does something else entirely. */}
                    {i<steps.length-1?"Next insight →":"That is the last one →"}
                  </motion.button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}
    </div>

    {/* Done */}
    {understood&&(
      <motion.div initial={{opacity:0,scale:0.96,y:12}} animate={{opacity:1,scale:1,y:0}}
        transition={{type:"spring",stiffness:200,damping:20}}
        style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
          border:`2px solid ${pal.sage}`,
          boxShadow:dark?`0 6px 28px ${pal.sage}44`:`0 6px 22px ${pal.sage}28`}}>
        <div style={{background:pal.sageF,padding:"0.8rem 1.1rem",
          display:"flex",alignItems:"center",gap:"0.8rem"}}>
          <span style={{fontSize:"1.4rem"}}>✓</span>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",color:"#fff",fontWeight:800}}>
            sin(x) = 1/2 → x = π/6 + 2πk  or  x = 5π/6 + 2πk
          </div>
        </div>
        {/* The closing method gives each of its three parts its own row and
            its own reason, so it reads as consequences of the picture above
            it rather than a sequence to follow. One line with an arrow chain
            and a parenthetical is the shape of a recipe, not of an idea. */}
        <div className="kaus-cardx" style={{padding:"0.95rem 1.1rem",background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)"}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>
            Three questions, and they never change.
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:"0.5rem"}}>
            {[
              {col:pal.warm,q:"How big is the angle?",
               a:<>The reference angle, from the triangle you already know. It fixes the <b style={{color:pal.warmT,fontWeight:800}}>size</b>.</>},
              {col:pal.sage,q:"Which quadrants have the right sign?",
               a:<>Usually <b style={{color:pal.sageT,fontWeight:800}}>two</b> of them, because a horizontal or vertical line cuts a circle twice.</>},
              {col:pal.sand,q:"How many laps?",
               a:<>All of them, so every answer carries <b style={{color:pal.sandT,fontWeight:800}}>+2πk</b>. Tangent carries +πk instead, and not as an exception to remember: tan θ = y/x, and half a turn flips the sign of both y and x, so the ratio is unchanged.</>},
            ].map(({col,q,a},i)=>(
              <div key={i} style={{borderRadius:12,padding:"0.7rem 0.9rem",
                borderLeft:`5px solid ${col}`,background:dark?`${col}14`:`${col}09`}}>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",fontWeight:700,
                  color:TXT(col, dark),lineHeight:1.35}}>{q}</div>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,marginTop:"0.2rem"}}>{a}</div>
              </div>
            ))}
          </div>
        </div>
      </motion.div>
    )}

    {/* ── The sideways cut, the half-step the question needs ───────────────────
        The whole slide reasons with a HORIZONTAL line, which is the sine
        case, and then the question below asks for cos(x) = −√2/2, whose two
        solutions come from a VERTICAL line and land in a different pair of
        quadrants. The quadrant signs are taught back on the special-angles
        slide; this card is the half-step that connects them, so nothing in
        the question needs a rule that was never on screen. */}
    {understood&&(
      <motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:0.15}}
        style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
          border:`2px solid ${pal.warm}`,
          boxShadow:dark?`0 5px 24px ${pal.warm}2e`:`0 5px 18px ${pal.warm}20`}}>
        <div style={{background:`linear-gradient(120deg, ${pal.warmF}, ${pal.warmF}bb)`,
          padding:"0.6rem 1.2rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
          fontWeight:800,letterSpacing:"0.12em",textTransform:"uppercase",color:"#fff"}}>
          And if it says cos instead of sin
        </div>
        <div className="kaus-cardx" style={{padding:"1rem 1.2rem",background:dark?`${pal.warm}10`:`${pal.warm}07`}}>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
            color:pal.ink,lineHeight:1.45,marginBottom:"0.75rem"}}>
            Turn the line <b style={{color:pal.warmT,fontWeight:800}}>sideways</b>. Nothing else changes.
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(215px, 100%), 1fr))",gap:"0.6rem",
            marginBottom:"0.8rem"}}>
            {[
              {col:pal.sage,lab:"sin x = k",line:"a horizontal line",
               cut:"cuts the circle at two points at the same height",
               where:<>both on the <b style={{color:pal.sageT,fontWeight:800}}>top</b> half when k is positive, both on the bottom when k is negative</>},
              {col:pal.warm,lab:"cos x = k",line:"a vertical line",
               cut:"cuts the circle at two points the same distance across",
               where:<>both on the <b style={{color:pal.warmT,fontWeight:800}}>right</b> half when k is positive, both on the left when k is negative</>},
            ].map(({col,lab,line,cut,where})=>(
              <div key={lab} style={{borderRadius:12,padding:"0.85rem 1rem",
                border:`2px solid ${col}`,background:dark?`${col}14`:`${col}0a`}}>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                  color:TXT(col, dark),lineHeight:1.2}}>{lab}</div>
                <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:700,
                  color:pal.ink,marginTop:"0.25rem"}}>{line}</div>
                <div style={{fontSize:"1.2rem",color:pal.ink2,lineHeight:1.55,marginTop:"0.2rem"}}>{cut}</div>
                <div style={{fontSize:"1.2rem",color:pal.ink,lineHeight:1.6,marginTop:"0.35rem"}}>{where}</div>
              </div>
            ))}
          </div>
          <div style={{borderRadius:12,padding:"0.75rem 0.95rem",
            borderLeft:`5px solid ${pal.sand}`,background:dark?`${pal.sand}16`:`${pal.sand}0b`}}>
            <div style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
              A negative cosine puts both answers on the <b style={{color:pal.sandT,fontWeight:800}}>left</b> half,
              which is quadrants two and three. The two points there sit the reference angle away from the
              horizontal axis on either side of it, so they are <b style={{color:pal.sandT,fontWeight:800}}>π − ref</b> and{" "}
              <b style={{color:pal.sandT,fontWeight:800}}>π + ref</b>.
            </div>
          </div>
        </div>
      </motion.div>
    )}

    {understood&&<>
      {/* Flavour "listen": nothing here is new. It checks two things stated
          earlier, the reference angle from the special-angles slide and the
          sideways-line card directly above. */}
      <MCQ dark={dark} topic="Both solutions, one lap" accent={"#c03050"} flavour="listen"
        coachTip="Find the size first, worry about where it sits after. A minus moves answers round, it never removes one."
        q={<>Solve <b style={{color:TXT("#c03050", dark),fontWeight:800}}>cos x = −√2/2</b> on{" "}
          <b style={{color:pal.ink,fontWeight:800}}>[0, 2π)</b>. How many solutions, and where?</>}
        options={[
          "Two solutions: x = 3π/4 and x = 5π/4",
          "One solution: x = 3π/4",
          "Two solutions: x = π/4 and x = 7π/4",
          "Four solutions in [0, 2π)",
        ]}
      wrongNotes={[
        null,
        "A horizontal line cuts a circle twice, not once. 5π/4 is the mirror of 3π/4 below the axis, and it has the same cosine.",
        "Those two are where cos is POSITIVE √2/2, on the right half of the circle. A negative cosine puts the point on the left half.",
        "One lap crosses a given height at most twice. Four would take two laps, and the interval given is a single one.",
      ]}
        correct={0}
        explanation={<>
          <ExSteps dark={dark} accent={"#c03050"} steps={[
            <>Size first, sign later: <strong>√2/2</strong> is the 45-45-90 value, so the reference angle is <strong>π/4</strong>.</>,
            <>Feed that single number into the two slots: π − π/4 = <strong>3π/4</strong> and π + π/4 = <strong>5π/4</strong>.</>,
          ]}/>
          {/* A COSINE equation is a vertical cut, as the card immediately
              above has just finished explaining. Calling it a horizontal cut
              here would contradict the slide's own teaching two paragraphs
              later. The count of two is unaffected. */}
          <ExNote dark={dark} accent={"#c03050"} label="Why the count was two before you started">
            A vertical cut across the circle meets it in <strong>two</strong> places for any value strictly
            between −1 and 1. The number of answers was settled by the picture, not by the arithmetic.
          </ExNote>
        </>}
        takeaway={<>Size and sign are decided separately: the reference angle fixes how far from the horizontal axis, the sign of the value fixes which half of the circle.</>}
        hint="The size √2/2 belongs to a triangle you already know, so get the reference angle out of it first. Then ask the circle where a negative cosine is even allowed to live, and how many spots that leaves you."
        onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("π/4 and 7π/4 are the right size on the wrong side of the circle, both with cosine positive. Work out cos π/4 and compare the sign with the one you were given.")}}}
      />
      {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
        <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
          background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
          border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
          {/* The condition is stated rather than left as "two solutions,
              always", which the ExNote a few lines above contradicts: it is
              careful to say strictly between −1 and 1, because a cut at
              exactly ±1 grazes the circle once and a cut outside ±1 misses
              it. Stating it costs three words. The badge also keeps k for the
              given value alone: using k for the lap counter in the same line
              makes x=arcsin(k)+2πk read as though the two were one
              number. */}
          Two solutions in [0,2π) for any sin or cos value strictly between −1 and 1, one when it is
          exactly ±1, none beyond. The picture settles the count before any arithmetic does.
        </div>
        <SlideVerdict dark={dark}/>
        <LevelBadge dark={dark} label="sin(x)=k → x=arcsin(k)+2πn and x=π−arcsin(k)+2πn"/>
        <Next dark={dark} onClick={next} label="Triangles with no right angle →"/>
      </motion.div>}
    </>}
  </>
}

// ── S6: Law of sines & cosines ────────────────────────────────────────────────
function Trig_S6({next,dark}){
  const pal=P(dark)
  // A SET, NOT ONE INDEX. These cards were an exclusive accordion, so
  // opening the next one unmounted the one just read. Rule: nothing on
  // the page disappears once it has been shown.
  const[picked,setPicked]=useState(()=>new Set())
  const togglePicked=k=>setPicked(p=>{const n=new Set(p); n.has(k)?n.delete(k):n.add(k); return n})
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  const W=300,H=218
  // The Law of Cosines card calls the formula "Pythagoras with one correction
  // term that vanishes at 90°", and a fixed polygon under it would show
  // nothing of that term vanishing, leaving the claim pure assertion. Vertex
  // C is a free drag, with no target zone and no gate, and the strip under
  // the triangle recomputes a²+b², the correction −2ab·cos C, and c² live.
  // Park C where the angle reads 90° and the correction hits 0 on screen,
  // leaving a²+b²=c².
  const A=[50,170],B=[250,170]
  const [C,setC]=useState([150,40])
  const [movedC,setMovedC]=useState(false)
  const triSvgRef=useRef(null)
  const figK = useFigK(triSvgRef)
  const dragCRef=useRef(false)
  function cFromClient(clientX,clientY){
    const el=triSvgRef.current
    if(!el) return C
    const rect=el.getBoundingClientRect()
    const x=(clientX-rect.left)*(W/rect.width)
    const y=(clientY-rect.top)*(H/rect.height)
    return [Math.max(14,Math.min(W-14,x)), Math.max(14,Math.min(150,y))]
  }
  function cDown(e){ e.currentTarget.setPointerCapture(e.pointerId); dragCRef.current=true; setMovedC(true); setC(cFromClient(e.clientX,e.clientY)) }
  function cMove(e){ if(dragCRef.current) setC(cFromClient(e.clientX,e.clientY)) }
  function cUp(){ dragCRef.current=false }
  // C is dragged, and nothing else on this slide moves it, so it answers the
  // arrow keys too. The step is one drawing pixel for a fine adjustment and
  // ten with shift, in the same coordinates the pointer writes.
  function cKey(e){
    const d = e.shiftKey ? 10 : 1
    let [x,y] = C
    if(e.key==="ArrowRight") x += d
    else if(e.key==="ArrowLeft") x -= d
    else if(e.key==="ArrowUp") y -= d
    else if(e.key==="ArrowDown") y += d
    else return
    e.preventDefault(); e.stopPropagation()
    // cFromClient clamps the pointer to the same box; the keyboard path
    // had no clamp at all, so arrows walked C off the top of the viewBox
    // and, downwards, below the base, inverting the triangle.
    setMovedC(true); setC([Math.max(14,Math.min(W-14,x)), Math.max(14,Math.min(150,y))])
  }

  // Lengths are reported in a readable unit (25 drawing px = 1 unit), so the
  // squares in the strip below land in the tens rather than the tens of
  // thousands. Nothing about the relationship changes, only the scale.
  const U=25
  const sideA=Math.sqrt((C[0]-B[0])**2+(C[1]-B[1])**2)/U // opposite to A = BC
  const sideB=Math.sqrt((A[0]-C[0])**2+(A[1]-C[1])**2)/U // opposite to B = AC
  const sideC=Math.sqrt((A[0]-B[0])**2+(A[1]-B[1])**2)/U // opposite to C = AB
  // Angle at vertex C, from the two sides meeting there (CA and CB).
  const angC=(()=>{
    const u=[A[0]-C[0],A[1]-C[1]], v=[B[0]-C[0],B[1]-C[1]]
    const nu=Math.hypot(u[0],u[1]), nv=Math.hypot(v[0],v[1])
    if(nu===0||nv===0) return 0
    return Math.acos(Math.max(-1,Math.min(1,(u[0]*v[0]+u[1]*v[1])/(nu*nv))))*180/Math.PI
  })()
  // Everything in the strip is in the same drawing units the labels already
  // use.
  const sumSq=sideA*sideA+sideB*sideB
  const correction=-2*sideA*sideB*Math.cos(angC*Math.PI/180)
  // Tested on the correction itself, not on the angle. Any angle window is
  // the wrong instrument: at 90.20° the correction is +0.224, which the
  // strip prints as "+ 0.2" directly under a caption announcing that the
  // correction is zero. The square and the green state now appear exactly
  // when the printed correction rounds to 0.0.
  const isRight=Math.abs(correction)<0.05

  const laws=[
    {
      key:"sines",col:pal.warm,
      label:"Law of Sines",
      formula:"a/sin A = b/sin B = c/sin C",
      content:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.85rem"}}>
          Divide any side by the sine of the angle opposite it and you get the same number every time.
          That shared number is the <strong style={{color:pal.warmT}}>diameter of the circumscribed circle</strong>, the circle through all three vertices, which I did not believe until I checked it.
        </div>

        {/* Where a theorem is stated and then illustrated, the illustration
            is made the REASON it is true. The law asserted and then applied,
            with the circumscribed-circle fact offered as a second assertion,
            teaches neither. It is really a one-line consequence of measuring
            a single height in two ways, and that argument is short enough to
            draw. Drop the perpendicular from C onto AB: reading it from A's
            corner gives b·sin A, reading it from B's corner gives a·sin B,
            and they are the same segment. */}
        <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.9rem",
          border:`2px solid ${pal.warm}`}}>
          <div style={{background:`linear-gradient(120deg, ${pal.warmF}, ${pal.warmF}bb)`,
            padding:"0.55rem 1.05rem",fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
            fontWeight:800,letterSpacing:"0.11em",textTransform:"uppercase",color:"#fff"}}>
            Why it has to be true
          </div>
          <div style={{padding:"0.9rem 1.05rem",background:dark?`${pal.warm}10`:`${pal.warm}07`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:700,
              color:pal.ink,lineHeight:1.45,marginBottom:"0.7rem"}}>
              Measure <b style={{color:pal.warmT,fontWeight:800}}>one height</b> two different ways.
            </div>

            {/* The two cards under this frame read the same height off two
                different corners, and the equality of those two readings is
                the law of sines. The drawing's job is to make them two
                readings of ONE segment: the dashed altitude is drawn once
                and both cards point at it, which is what the caption inside
                the frame says and what the label has to carry too. */}
            <svg role="img" aria-label="A triangle with corners A at the bottom left, B at the bottom right and C at the top. Its two upper sides are marked b on the left and a on the right. A single dashed line drops from C straight down to the base, meeting it at a right angle marked by a small square, and is labelled h. The caption reads: the same dashed segment, twice."
              viewBox="0 0 260 130" width="100%" style={{display:"block",maxWidth:300,margin:"0 auto 0.7rem"}}>
              <polygon points="30,110 230,110 150,24" fill={dark?`${pal.warm}18`:`${pal.warm}0c`}
                stroke={pal.warm} strokeWidth={2}/>
              {/* the altitude from C, the one segment both readings
                  describe */}
              <line x1={150} y1={24} x2={150} y2={110} stroke={pal.sage} strokeWidth={2.5} strokeDasharray="6,4"/>
              <rect x={150} y={98} width={12} height={12} fill="none" stroke={pal.sage} strokeWidth={1.8}/>
              <text x={158} y={70} fontSize={17} fontFamily="DM Mono" fill={TXT(pal.sage, dark)} fontWeight="bold"
                stroke={dark?"#1a1714":"#fff"} strokeWidth={3} paintOrder="stroke">h</text>
              {/* corners */}
              <text x={20} y={120} fontSize={15} fontFamily="Fraunces,serif" fill={TXT(pal.warm, dark)} fontWeight={700}>A</text>
              <text x={234} y={120} fontSize={15} fontFamily="Fraunces,serif" fill={TXT(pal.warm, dark)} fontWeight={700}>B</text>
              <text x={146} y={18} fontSize={15} fontFamily="Fraunces,serif" fill={TXT(pal.warm, dark)} fontWeight={700}>C</text>
              {/* the two sides that carry the two readings */}
              <text x={78} y={58} fontSize={14} fontFamily="DM Mono" fill={pal.ink2} fontWeight="bold"
                stroke={dark?"#1a1714":"#fff"} strokeWidth={3} paintOrder="stroke">b</text>
              <text x={198} y={58} fontSize={14} fontFamily="DM Mono" fill={pal.ink2} fontWeight="bold"
                stroke={dark?"#1a1714":"#fff"} strokeWidth={3} paintOrder="stroke">a</text>
              <text x={130} y={126} fontSize={12} fontFamily="Fraunces,serif" fill={dark?"#8a7a58":"#76694e"}
                textAnchor="middle">the same dashed segment, twice</text>
            </svg>

            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:"0.5rem",marginBottom:"0.7rem"}}>
              {[
                {from:"From A’s corner",eq:"h = b · sin A"},
                {from:"From B’s corner",eq:"h = a · sin B"},
              ].map(({from,eq})=>(
                <div key={from} style={{borderRadius:12,padding:"0.6rem 0.75rem",textAlign:"center",
                  border:`1.5px solid ${pal.warm}66`,background:dark?"rgba(0,0,0,0.22)":"rgba(255,255,255,0.7)"}}>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                    letterSpacing:"0.06em",textTransform:"uppercase",color:pal.ink2}}>{from}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                    color:pal.warmT,marginTop:"0.2rem"}}>{eq}</div>
                </div>
              ))}
            </div>
            {/* The proof is two lines and the obtuse case is a third thing
                entirely, which is why twenty-one lines of it read as one
                claim with a worry attached. The worry gets a name. */}
            <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
              One segment cannot have two lengths, so b·sin A = a·sin B, and dividing across gives{" "}
              <b style={{color:pal.warmT,fontWeight:800}}>a/sin A = b/sin B</b>. Drop the height
              from a different corner and the third ratio joins them.
            </div>
            <div style={{marginTop:"0.65rem",paddingTop:"0.6rem",
              borderTop:`1px solid ${pal.warm}40`}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.9rem",fontWeight:800,
                letterSpacing:"0.11em",textTransform:"uppercase",color:pal.warmT,
                marginBottom:"0.3rem"}}>And if the triangle is obtuse</div>
              <div className="kaus-prose" style={{fontSize:"1.3rem",color:pal.ink,lineHeight:1.7}}>
                The foot of that perpendicular lands outside the triangle, so the height is read
                off the extension of the base instead, and the angle you meet there is the
                supplement. Since sin(180° − θ) = sin θ, the two readings come out the same and
                nothing in the argument changes.
              </div>
            </div>
          </div>
        </div>

        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.warmT,
          fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.5rem"}}>
          When to use
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",marginBottom:"0.85rem"}}>
          {[
            {tag:"AAS / ASA",desc:"Two angles and any one side, then find the rest"},
            {tag:"SSA",desc:"Two sides and an angle that is not between them, the one case that can hand you two different triangles"},
          ].map(({tag,desc})=>(
            <div key={tag} style={{display:"grid",gridTemplateColumns:"90px 1fr",gap:"0.7rem",
              alignItems:"center",padding:"0.45rem 0.7rem",borderRadius:6,
              background:dark?`${pal.warm}10`:`${pal.warm}07`,
              border:`1px solid ${pal.warm}30`}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                color:pal.warmT,fontWeight:800}}>{tag}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink}}>{desc}</span>
            </div>
          ))}
        </div>

        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.warmT,
          fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.5rem"}}>
          Worked example
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
          lineHeight:1.7,marginBottom:"0.6rem"}}>
          Given: A = 30°, a = 5, B = 45°. Find side b.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.3rem"}}>
          {[
            "b/sin B = a/sin A",
            "b/sin 45° = 5/sin 30°",
            "b = 5 · sin(45°) / sin(30°)",
            "b = 5 · (√2/2) / (1/2)",
            "b = 5√2  ≈  7.07  ✓",
          ].map((s,i)=>(
            <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:TXT(i===4?pal.warmT:pal.ink, dark),fontWeight:i===4?700:400,
              borderLeft:i===4?`3px solid ${pal.warm}`:"none",
              paddingLeft:i===4?"0.7rem":"0"}}>{s}</div>
          ))}
        </div>
      </>,
    },
    {
      key:"cosines",col:pal.sage,
      label:"Law of Cosines",
      // The operand is tied to its operator with a non-breaking space, so a
      // card too narrow for the whole law breaks it after the minus rather
      // than stranding the C on a line of its own.
      formula:"c² = a² + b² − 2ab·cos\u00a0C",
      content:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8,marginBottom:"0.85rem"}}>
          Pythagoras with one correction term bolted on for the angle not being 90°.
          Put C at 90° and cos(90°) = 0 kills that term outright, leaving exactly <strong style={{color:pal.sageT}}>a² + b² = c²</strong>.
          Move C either way and the correction comes back to fix the answer.
        </div>

        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.sageT,
          fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.5rem"}}>
          When to use
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.3rem",marginBottom:"0.85rem"}}>
          {[
            {tag:"SAS",desc:"Two sides plus the included angle, then find the opposite side"},
            {tag:"SSS",desc:"All three sides known, so find any angle via cos C = (a²+b²−c²)/2ab"},
          ].map(({tag,desc})=>(
            <div key={tag} style={{display:"grid",gridTemplateColumns:"90px 1fr",gap:"0.7rem",
              alignItems:"center",padding:"0.45rem 0.7rem",borderRadius:6,
              background:dark?`${pal.sage}10`:`${pal.sage}07`,
              border:`1px solid ${pal.sage}30`}}>
              <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",
                color:pal.sageT,fontWeight:800}}>{tag}</span>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink}}>{desc}</span>
            </div>
          ))}
        </div>

        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",color:pal.sageT,
          fontWeight:700,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:"0.5rem"}}>
          Worked example
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
          lineHeight:1.7,marginBottom:"0.6rem"}}>
          Given: a = 5, b = 7, C = 60°. Find side c.
        </div>
        <div style={{display:"flex",flexDirection:"column",gap:"0.3rem"}}>
          {[
            "c² = a² + b² − 2ab·cos C",
            "c² = 25 + 49 − 2(5)(7)·cos 60°",
            "c² = 74 − 70 · (1/2)",
            "c² = 74 − 35 = 39",
            "c  = √39  ≈  6.24  ✓",
          ].map((s,i)=>(
            <div key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
              color:TXT(i===4?pal.sageT:pal.ink, dark),fontWeight:i===4?700:400,
              borderLeft:i===4?`3px solid ${pal.sage}`:"none",
              paddingLeft:i===4?"0.7rem":"0"}}>{s}</div>
          ))}
        </div>
      </>,
    },
  ]

  return <>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:"Turns out Pythagoras was just a special case this whole time." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Non-Right Triangles</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
          Pythagoras only works for right triangles.<br/>
          <span style={{color:TXT(pal.warm, dark)}}>These two laws work for any triangle.</span>
        </div>
        {/* THE THREAD: the slide opens from what the last one left in the
            reader's hands, so the chapter reads as one lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          Every angle so far has lived on a circle of radius 1, which is a very tidy place.
          Real triangles (the ones on a survey, a roof, a coastline) almost never contain a
          right angle, and Pythagoras quietly refuses to talk about them.
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.85}}>
          Navigation, surveying, structural engineering: almost no real triangle is right-angled.
          Two laws cover all of them, and the only real work is picking <em>which one</em>.
        </div>
      </div>
    </motion.div>

    {/* Triangle SVG */}
    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.2}}
      style={{borderRadius:16,overflow:"hidden",marginBottom:"0.9rem",
        boxShadow:dark?"0 6px 32px rgba(0,0,0,0.5)":"0 6px 28px rgba(0,0,0,0.12)"}}>
      <div style={{background:dark?"#110e06":"#fdf8f0"}}>
        {/* Deliberately not role="img": vertex C inside this frame is the
            control, and an image role would make it presentational and take
            the only draggable point on the slide away from the keyboard.
            C's own label carries the picture instead. */}
        <svg ref={triSvgRef} viewBox={`0 0 ${W} ${H}`} width="100%"
          style={{display:"block",touchAction:"none"}}
          onPointerMove={cMove} onPointerUp={cUp} onPointerCancel={cUp}>
          {/* Triangle */}
          <polygon points={`${A[0]},${A[1]} ${B[0]},${B[1]} ${C[0]},${C[1]}`}
            fill={isRight?(dark?"rgba(74,128,112,0.16)":"rgba(45,90,78,0.1)"):(dark?"rgba(200,96,42,0.11)":"rgba(200,96,42,0.11)")}
            stroke={isRight?pal.sage:pal.warm} strokeWidth={2.5}/>
          {/* The angle at C, and its square marker the instant it reaches
              90° */}
          {(()=>{
            const u=[A[0]-C[0],A[1]-C[1]], v=[B[0]-C[0],B[1]-C[1]]
            const nu=Math.hypot(u[0],u[1])||1, nv=Math.hypot(v[0],v[1])||1
            const ua=[u[0]/nu,u[1]/nu], va=[v[0]/nv,v[1]/nv]
            const R=26
            const p1=[C[0]+ua[0]*R,C[1]+ua[1]*R], p2=[C[0]+va[0]*R,C[1]+va[1]*R]
            return <>
              <path d={`M ${p1[0]},${p1[1]} A ${R},${R} 0 0,${(ua[0]*va[1]-ua[1]*va[0])>0?1:0} ${p2[0]},${p2[1]}`}
                fill="none" stroke={isRight?pal.sage:"#7050d0"} strokeWidth={2.5}/>
              {isRight&&<rect x={-7} y={-7} width={14} height={14} fill="none" stroke={pal.sage} strokeWidth={2}
                transform={`translate(${C[0]+(ua[0]+va[0])*10},${C[1]+(ua[1]+va[1])*10}) rotate(${Math.atan2(ua[1],ua[0])*180/Math.PI})`}/>}
              <text x={C[0]+(ua[0]+va[0])*24} y={C[1]+(ua[1]+va[1])*24+6} fontSize={19} fontFamily="DM Mono"
                textAnchor="middle" fill={isRight?pal.sage:"#7050d0"} fontWeight="bold"
                stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">
                {angC.toFixed(0)}°
              </text>
            </>
          })()}
          {/* Vertices */}
          {[[A,"A",pal.warm,-18,8],[B,"B",pal.sage,10,8]].map(([pt,lbl,col,dx,dy])=>(
            <g key={lbl}>
              <circle cx={pt[0]} cy={pt[1]} r={6} fill={col} stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2}/>
              <text x={pt[0]+dx} y={pt[1]+dy} fontSize={16} fontFamily="Fraunces,serif"
                fill={col} fontWeight={700}>{lbl}</text>
            </g>
          ))}
          {/* C is the handle. It announces itself with a halo until first
              drag. */}
          {!movedC&&(
            <motion.circle initial={{r:14,opacity:0.8}} cx={C[0]} cy={C[1]} r={14} fill="none" stroke="#7050d0" strokeWidth={2.5}
              animate={{r:[14,26,14],opacity:[0.8,0,0.8]}}
              transition={{duration:1.9,repeat:Infinity,ease:"easeOut"}}/>
          )}
          {/* THE GRAB AREA, WHICH IS NOT THE DOT. A radius in viewBox units
              shrinks with the figure: the visible C is 28px across at 390
              and 22px on a 320px phone, and it is the one thing on this
              slide the reader has to take hold of. This circle is
              invisible, starts the same drag, and is asked for in SCREEN
              pixels, so it is 44px across at every width. */}
          <circle cx={C[0]} cy={C[1]} r={figPx(22, figK, 13)} fill="transparent"
            style={{cursor:"grab"}} onPointerDown={cDown}
            aria-hidden="true" focusable="false"/>
          <circle cx={C[0]} cy={C[1]} r={13} fill="#7050d0" stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={2.5}
            style={{cursor:"grab"}} onPointerDown={cDown}
            tabIndex={0} role="application" onKeyDown={cKey}
            // The dot is the control, so its name has to carry the picture
            // too: the three sides as the slide measures them, and the
            // angle at C, which is the quantity the law of cosines is
            // about and the only one that cannot be read off a ruler.
            aria-label={`Vertex C of a triangle whose base A B is pinned horizontally at the bottom of the frame, ${say(sideC)} long. Moving C with the arrow keys, shift for a bigger step, drags both other sides with it: the one opposite A now measures ${say(sideA)} and the one opposite B ${say(sideB)}, and an arc at C reports the angle there, ${say(angC,0)} degrees.${isRight?" A small square has appeared in that corner, because the angle has reached a right angle and the correction term the law of cosines carries has gone to nothing.":""}`}/>
          <text x={C[0]} y={C[1]+5} fontSize={14} fontFamily="Fraunces,serif" textAnchor="middle"
            fill="#fff" fontWeight={700} style={{pointerEvents:"none"}}>C</text>
          {/* Side labels (a=BC, b=CA, c=AB) */}
          <text x={(B[0]+C[0])/2+12} y={(B[1]+C[1])/2} fontSize={16} fontFamily="DM Mono"
            fill={TXT(pal.warm, dark)} fontWeight="bold"
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">a≈{sideA.toFixed(1)}</text>
          <text x={(A[0]+C[0])/2-18} y={(A[1]+C[1])/2} fontSize={16} fontFamily="DM Mono"
            fill={TXT(pal.sage, dark)} fontWeight="bold" textAnchor="end"
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">b≈{sideB.toFixed(1)}</text>
          <text x={(A[0]+B[0])/2} y={(A[1]+B[1])/2+18} fontSize={16} fontFamily="DM Mono"
            fill="#7050d0" fontWeight="bold" textAnchor="middle"
            stroke={dark?"#110e06":"#fdf8f0"} strokeWidth={3} paintOrder="stroke">c≈{sideC.toFixed(1)}</text>
          {/* Convention note */}
          <text x={W/2} y={H-6} fontSize={figPx(12.2, figK, 12)} fontFamily="Fraunces,serif"
            fill={dark?"#8a7a58":"#76694e"} textAnchor="middle">
            Lowercase = side · Uppercase = opposite angle
          </text>
        </svg>
      </div>

      {/* The payoff lives under the picture and recomputes while the drag
          continues: the correction term crosses zero at the exact frame the
          angle reads 90°, and the two sides of the equation meet. */}
      <div style={{padding:"0.75rem 1rem",borderTop:`1px solid ${pal.bdr}`,
        background:isRight?(dark?"rgba(74,128,112,0.14)":"rgba(45,90,78,0.11)")
          :(dark?"rgba(0,0,0,0.18)":"rgba(255,255,255,0.75)")}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:"0.4rem",
          flexWrap:"wrap",fontFamily:"'DM Mono',monospace"}}>
          <span style={{fontSize:"1.12rem",color:pal.ink2}}>c² =</span>
          <span style={{fontSize:"1.4rem",fontWeight:800,color:pal.warmT}}>{sumSq.toFixed(1)}</span>
          <span style={{fontSize:"1.12rem",color:pal.ink2}}>(a²+b²)</span>
          <span style={{fontSize:"1.2rem",color:pal.ink2}}>{correction>=0?"+":"−"}</span>
          <motion.span key={correction.toFixed(1)} initial={{scale:1.22}} animate={{scale:1}}
            transition={{type:"spring",stiffness:420,damping:17}}
            style={{display:"inline-block",fontSize:"1.4rem",fontWeight:800,
              color:TXT(isRight?pal.sageT:"#7050d0", dark)}}>
            {Math.abs(correction).toFixed(1)}
          </motion.span>
          <span style={{fontSize:"1.12rem",color:pal.ink2}}>=</span>
          <span style={{fontSize:"1.4rem",fontWeight:800,color:TXT("#7050d0", dark)}}>{(sideC*sideC).toFixed(1)}</span>
        </div>
        <div style={{textAlign:"center",marginTop:"0.35rem",fontFamily:"'Fraunces',serif",
          fontSize:"1.2rem",fontWeight:700,color:TXT(isRight?pal.sageT:pal.ink2, dark)}}>
          {isRight
            ? "C is 90°, the correction is 0, and this is exactly Pythagoras ✓"
            : `the correction term is what ${angC.toFixed(0)}° costs you`}
        </div>
        {/* THE DERIVATION USED TO LIVE BEHIND THE DRAG, in the same slot as
            the pill that asked for it, so a reader who did not drag never
            met the argument the slide is built on. It is teaching, so it is
            on the page; the pill below says whether the drag has been
            made. Left-aligned and headed, because 130 words of algebra
            centred gives every line a different left edge. */}
        <div style={{marginTop:"0.6rem",borderLeft:`4px solid ${pal.sage}`,paddingLeft:"0.9rem"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
            letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(pal.sage, dark),
            marginBottom:"0.3rem"}}>Where the correction term comes from</div>
          {/* FOUR STEPS, NOT A WALL. Measured on a phone: this argument was
              one block of 160 words, 24 rendered lines, 941px tall in a
              298px column, and nothing about it said where one move ended
              and the next began. Not a word of the mathematics has gone.
              It is the same derivation set as the steps it already was,
              with the line it lands on as the hero and the obtuse case as
              its own note, which is what this file's own kit is for. */}
          <ExSteps dark={dark} accent={pal.sage} steps={[
            <>Drop a perpendicular from <b style={{color:pal.sageT,fontWeight:800}}>B</b> onto the side CA, the one of length b.</>,
            <>Its foot lands a·cos C along from C, so b is cut into{" "}
              <b style={{color:pal.sageT,fontWeight:800}}>b − a·cos C</b>, and the height is a·sin C.</>,
            <>Pythagoras on that right triangle: c² = (b − a·cos C)² + (a·sin C)².</>,
            <>Expand it, and sin² + cos² = 1 collapses the whole thing.</>,
          ]}/>
          <ExFormula dark={dark} accent={pal.sage} formula="c² = a² + b² − 2ab·cos C"
            caption="Nobody added the last term. Squaring the bracket produced it."/>
        </div>
        {/* OUTSIDE THE RAIL. Inside it the note carried a second left rail
            and a second indent, and its text column came down to five words
            a line on a phone. It is a different thought from the derivation
            anyway, so it stands on its own. */}
        <ExNote dark={dark} accent="#7050d0" label="Past 90°">
          a·cos C turns negative, so the foot slides off the base behind C and
          b − a·cos C comes out longer than b. That is exactly the picture, and
          the same line of algebra still reads it.
        </ExNote>
        {(
          <div style={{textAlign:"center",marginTop:"0.5rem"}}>
            <span style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
              fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
              letterSpacing:"0.08em",textTransform:"uppercase",color:TXT("#7050d0", dark),
              background:dark?"rgba(112,80,208,0.2)":"rgba(112,80,208,0.1)",
              border:"1.5px solid #7050d0",borderRadius:20,padding:"0.42rem 1rem"}}>
              <motion.span animate={movedC?{}:{scale:[1,1.25,1]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
                style={{display:"inline-block"}}>{movedC?"✓":"✥"}</motion.span>
              {movedC?"Dragged · the term crossed zero at 90°":"Drag C to 90°"}
            </span>
          </div>
        )}
      </div>
    </motion.div>

    {/* Two law cards */}
    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {laws.map(({key,col,label,formula,content})=>(
        <motion.div key={key} initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
          style={{borderRadius:12,overflow:"hidden",
            border:`2px solid ${picked.has(key)?col:`${col}50`}`,
            boxShadow:picked.has(key)?dark?`0 6px 28px ${col}44`:`0 6px 22px ${col}28`:"none",
            transition:"border-color 0.25s,box-shadow 0.25s"}}>
          <motion.button whileHover={{y:-2,boxShadow:`0 4px 16px ${col}30`}} whileTap={{scale:0.98}}
            onClick={()=>{
              const opening = !picked.has(key)
              togglePicked(key)
              // Two laws, and the only thing a learner has to get right is
              // WHICH one a given triangle calls for. So that is what Pi
              // says when a card opens, not what the law states.
              if(opening) coachSay("exploring", key==="sines"
                ? "Reach for this one when a side and the angle facing it come as a pair. Spot one complete pair and the law hands you the rest."
                : "Reach for this one when you have no complete pair: three sides, or two sides and the angle wedged between them. It is Pythagoras with a correction term for the angle not being square.")
            }}
            // THE CHEVRON IS NOT PART OF THE LAW. As a flex sibling of the
            // text it took width off the line the formula is printed on, and
            // the law of cosines then wrapped with the chevron standing
            // between cos and its argument and the C alone underneath. Out of
            // the flow and pinned to the corner beside the short eyebrow, it
            // leaves the formula the full width of the card.
            className="kaus-cardx" style={{width:"100%",textAlign:"left",border:"none",position:"relative",
              cursor:"pointer",padding:"0.85rem 1.1rem",
              background:picked.has(key)?dark?`${col}18`:`${col}0c`:"transparent",
              display:"flex",alignItems:"center",justifyContent:"space-between",
              transition:"background 0.2s"}}>
            <div style={{minWidth:0}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",paddingRight:"1.7rem",
                color:TXT(col, dark),fontWeight:800,textTransform:"uppercase",letterSpacing:"0.1em",marginBottom:"0.3rem"}}>{label}</div>
              {/* the law itself carries the weight, not its category
                  label */}
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.4rem",color:TXT(picked.has(key)?col:pal.ink, dark),fontWeight:800,letterSpacing:"-0.01em"}}>{formula}</div>
            </div>
            <motion.span animate={{rotate:picked.has(key)?180:0}} transition={{duration:0.25}}
              style={{color:TXT(col, dark),display:"inline-block",fontSize:"0.93rem",
                position:"absolute",right:"1.1rem",top:"0.92rem"}}>▼</motion.span>
          </motion.button>
          <AnimatePresence>
            {picked.has(key)&&(
              <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                exit={{opacity:0,height:0}} transition={{duration:0.28}}>
                <div className="kaus-cardx" style={{padding:"0.85rem 1.1rem 1rem",borderTop:`1px solid ${col}33`}}>
                  {content}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}
    </div>

    {/* Flavour "predict": the formula is on the page and the drag is live, so
        this asks what the formula does at an angle the drag cannot quite
        reach rather than for a sum. */}
    {/* THE QUESTION WAS ANSWERED BY THE CARD ABOVE IT. It asked how c
        compares with √(a² + b²) once C passes 90°, and the correct option was
        "−2ab·cos C turns positive the moment cos C goes negative", which is
        the sign the derivation card states outright: "a·cos C has turned
        negative". The card is teaching and stays, so the question moves on to
        the thing the card does not reach, which is where the climb stops. The
        answer needs the one fact the card never states, cos C ≥ −1, and the
        reading that a² + b² + 2ab is a square. */}
    {/* THE BRIDGE SAID THE QUESTION'S OWN FIRST LINE BACK. "The correction
        term starts adding instead of taking away" is printed below as the
        opening of the ask, and the bridge opened with an instruction to drag
        a slider for it. A hand-over that restates the ask is the ask said
        twice, once quietly, so it is gone and the ask stands on its own. */}
    <MCQ dark={dark} topic="Where the climb stops" accent={pal.sage} flavour="predict"
      coachTip="Do not compute anything yet. Ask how far down cos C can possibly go, then read the formula at that extreme."
      q={<>
        <div style={{display:"flex",flexWrap:"wrap",gap:"0.45rem",marginBottom:"0.55rem"}}>
          {["a = 9, b = 6 fixed","C opens towards 180°"].map(t=>(
            <span key={t} style={{fontFamily:"'DM Mono',monospace",fontSize:"1.12rem",fontWeight:700,
              color:pal.ink2,padding:"0.3rem 0.75rem",borderRadius:999,
              border:`1.5px solid ${pal.bdr}`,background:pal.card}}>{t}</span>
          ))}
        </div>
        <div style={{fontSize:"1.3rem",fontWeight:700,color:pal.ink,lineHeight:1.5}}>
          The correction term keeps adding as C opens. What value does{" "}
          <b style={{color:pal.sageT}}>c</b> climb towards, and does it get there?
        </div>
      </>}
      options={[
        "Towards 15, which is a + b, and no triangle reaches it",
        "Towards √117 ≈ 10.82, the value c already has at the right angle",
        "Upward with no ceiling at all, since cos C keeps falling",
        "Towards 18, which is twice the longer of the two sides",
      ]}
      wrongNotes={[
        null,
        "That is where c stands at C = 90°, with the correction term switched off. The term keeps adding all the way past that.",
        "cos C stops at −1 and goes no further, so the correction term has a largest value of its own. That ceiling is a + b.",
        "The ceiling is built out of both sides, not out of one of them twice. a + b is 15, the straight line you would get if the triangle flattened completely.",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.sage} formula="c² = a² + b² − 2ab·cos C"
          caption={<>Everything on the right is fixed except cos C, and a cosine cannot go below
            −1, so the last term has a largest size it can ever add: 2ab.</>}/>
        <ExNote dark={dark} accent={pal.sage} label="What happens at the extreme">
          <ExBeats dark={dark} accent={pal.sage} beats={[
            {k:"Put the ceiling in", read:<>cos C = −1 gives c² = a² + b² + 2ab, which is
              (a + b)², so c = a + b = 15.</>},
            {k:"But look what it costs", read:<>cos C = −1 means C = 180°: A, C and B lie on one
              straight line and the triangle has flattened out of existence.</>},
            {k:"So 15 is approached, never reached", read:<>Every real triangle on these two sides
              has C below 180°, so c climbs towards 15 and stays strictly under it. The right
              angle sits at √117 ≈ 10.82, and the whole obtuse range is spent on the climb from
              there.</>},
          ]}/>
        </ExNote>
      </>}
      takeaway={<>Fix two sides and the third is boxed in: c runs between a − b at C = 0 and a + b at C = 180°, never reaching either, and the correction term is what carries it across.</>}
      hint="The last term adds most when cos C is at its lowest, and a cosine has a lowest value. Put that value in and ask what a² + b² + 2ab factors into."
      onAnswer={v=>{if(v){setAns(true)}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
        The Law of Cosines contains Pythagoras as a special case. One formula, all triangles.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="Sines: AAS/ASA/SSA · Cosines: SAS/SSS · Pythagoras is C=90° case"/>
      <Next dark={dark} onClick={next} label="e, raised to an imaginary power →"/>
    </motion.div>}
  </>
}

// ── S7: Euler's formula ───────────────────────────────────────────────────────
// The three values a coordinate on the unit circle can take at a quarter-turn
// multiple. Deliberately only three: the commitment in step four is about
// which coordinate is which, not about arithmetic, and a longer list would
// turn a reading into a guess.
const PI_CHOICES=[{v:-1,label:"−1"},{v:0,label:"0"},{v:1,label:"1"}]
function Trig_S7({next,dark}){
  const pal=P(dark)
  // A SET, NOT ONE INDEX. These cards were an exclusive accordion, so
  // opening the next one unmounted the one just read. Rule: nothing on
  // the page disappears once it has been shown.
  const[phase,setPhase]=useState(()=>new Set([0]))
  const togglePhase=k=>setPhase(p=>{const n=new Set(p); n.has(k)?n.delete(k):n.add(k); return n})
  const[theta,setTheta]=useState(0)
  const[auto,setAuto]=useState(false)
  const[trail,setTrail]=useState([])
  const[ans,setAns]=useState(null)
  const ok=ans
  const[dragging,setDragging]=useState(false)
  const[hasDragged,setHasDragged]=useState(false)
  // The commitment step four takes before it will open the complex plane: the
  // reader states cos π and sin π, commits, and only the point arriving at −1
  // settles it. `reachedPI` latches, so the payoff survives spinning past π.
  const[predCos,setPredCos]=useState(null)
  const[predSin,setPredSin]=useState(null)
  const[committed,setCommitted]=useState(false)
  const[reachedPI,setReachedPI]=useState(false)
  const tickRef=useRef(null)
  const svgRef=useRef(null)
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])
  // A state updater has to be a pure function of its argument: React is free
  // to run it twice, and does under StrictMode in development. Calling
  // setTrail from inside the setTheta updater therefore pushes an extra copy
  // of the same angle into the trail, the comet tail advances at double speed
  // and its 90-sample window covers half the arc it is meant to. The angle is
  // kept in a ref so the next value is computed outside any updater, and both
  // pieces of state are then set once each, from the effect body where side
  // effects belong.
  const thetaRef=useRef(theta)
  useEffect(()=>{thetaRef.current=theta},[theta])
  useEffect(()=>{
    if(!auto)return
    tickRef.current=setInterval(()=>{
      const n=(thetaRef.current+0.022)%(Math.PI*2)
      thetaRef.current=n
      setTheta(n)
      setTrail(tr=>{const a=[...tr,n];return a.length>90?a.slice(-90):a})
    },40)
    return()=>clearInterval(tickRef.current)
  },[auto])

  const W=280,H=240,cx=140,cy=120,r=92
  const cosV=Math.cos(theta),sinV=Math.sin(theta)
  const px=cx+r*cosV,py=cy-r*sinV
  const thetaDeg=Math.round(theta*180/Math.PI)
  // The latch band, which is wide on purpose so the drag can be caught.
  const isPI=Math.abs(theta-Math.PI)<0.08
  // The caption band, which has to be as tight as the words "exactly" and
  // "180°" claim: 0.08 rad is 4.58°, and the latch only fires once, so after
  // the first arrival a reader could sit at 175° under a caption saying the
  // turn was exact.
  const atPI=Math.abs(theta-Math.PI)<0.002
  const springT2=dragging?{duration:0}:{type:"spring",stiffness:80,damping:14}
  const bothRight=predCos===-1&&predSin===0
  // The latch. Declared below `isPI` deliberately: a hook whose dependency
  // array reads a const declared later in the body throws on the very first
  // render. Landing on −1 is the whole payoff, so the auto-spin stops there
  // instead of sliding past, and θ snaps to π exactly so the readout prints
  // −1.00 + 0.00i rather than a rounding of it.
  useEffect(()=>{
    if(!committed||reachedPI||!isPI) return
    setReachedPI(true)
    setAuto(false)
    setTheta(Math.PI)
    thetaRef.current=Math.PI
    playSound("correct")
  },[committed,reachedPI,isPI])

  function angleFromClient2(clientX,clientY){
    const svg=svgRef.current
    if(!svg) return theta
    const rect=svg.getBoundingClientRect()
    const scaleX=W/rect.width,scaleY=H/rect.height
    const x=(clientX-rect.left)*scaleX,y=(clientY-rect.top)*scaleY
    let a=Math.atan2(-(y-cy),x-cx)
    if(a<0) a+=Math.PI*2
    return a
  }
  function onDragDown2(e){
    e.currentTarget.setPointerCapture(e.pointerId)
    setAuto(false); setDragging(true); setHasDragged(true); setTrail([])
    setTheta(angleFromClient2(e.clientX,e.clientY))
  }
  function onDragMove2(e){ if(dragging) setTheta(angleFromClient2(e.clientX,e.clientY)) }
  function onDragUp2(){ setDragging(false) }

  const steps=[
    {
      title:"First: what is eˣ?",
      col:pal.warm,
      body:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          e ≈ 2.718, and e² = e·e, e³ = e·e·e. Fine so far.
          <br/>
          Now multiply e by itself 2.7 times. Or −1 times.
          <br/><br/>
          You cannot, so e<sup>x</sup> was defined for <em>any</em> number x through its Taylor series instead:
        </div>
        <div className="kaus-cardx" style={{background:dark?"rgba(0,0,0,0.15)":"rgba(0,0,0,0.04)",
          borderRadius:12,padding:"1rem 1.2rem",marginBottom:"0.9rem",
          border:`1px solid ${pal.warm}30`}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
            color:pal.warmT,fontWeight:700,marginBottom:"0.5rem",lineHeight:1.6}}>
            eˣ = 1 + x + x²/2! + x³/3! + x⁴/4! + …
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,lineHeight:1.7}}>
            Every term is xⁿ/n!, and the factorial on the bottom makes the sum converge for <em>any</em> x,
            real or imaginary. That is the crack everything else gets through.
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,
          padding:"0.75rem 1rem",borderRadius:12,
          background:dark?`${pal.warm}0e`:`${pal.warm}08`,
          border:`1.5px solid ${pal.warm}44`}}>
          The question Euler asked:{" "}
          <strong style={{color:pal.warmT}}>what happens if you replace x with iθ?</strong>
          <br/>
          {/* Priority is not the interesting claim, and would not be true
              either: a logarithmic form of the same relation was published
              decades earlier. The claim is that the series has no opinion
              about whether x is real, so the substitution is legal before it
              is meaningful. */}
          <span style={{color:pal.ink2,fontSize:"1.2rem"}}>
            The series never asked whether x was real, so nothing stops you.
          </span>
        </div>
      </>,
    },
    {
      title:"Plug in iθ and simplify",
      col:"#7050d0",
      body:<>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.7rem"}}>
          Substitute x = iθ into the series.
          Remember: i² = −1, i³ = −i, i⁴ = 1, then it repeats.
        </div>
        {/* θ reminder chip */}
        <div style={{display:"inline-flex",alignItems:"center",gap:"0.6rem",
          padding:"0.4rem 0.9rem",borderRadius:6,marginBottom:"0.7rem",
          background:dark?"rgba(112,80,208,0.12)":"rgba(112,80,208,0.11)",
          border:"1.5px solid rgba(112,80,208,0.35)"}}>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",
            color:TXT("#7050d0", dark),fontWeight:700,lineHeight:1}}>θ</span>
          <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.03rem",
            color:pal.ink2}}>= the angle (theta), <em>not</em> zero</span>
        </div>
        <div className="kaus-cardx" style={{background:dark?"rgba(0,0,0,0.12)":"rgba(0,0,0,0.03)",
          borderRadius:12,padding:"1rem 1.2rem",marginBottom:"0.9rem",
          border:"1px solid rgba(112,80,208,0.2)"}}>
          {[
            {s:"e^(iθ) = 1 + iθ + (iθ)²/2! + (iθ)³/3! + …",note:"start with the series",c:pal.ink2},
            {s:"     = 1 + iθ − θ²/2! − iθ³/3! + θ⁴/4! + …",note:"i²=−1, i³=−i, i⁴=1",c:pal.ink2},
            {s:"     = (1 − θ²/2! + θ⁴/4! − …)",note:"",c:pal.ink,w:400},
            {s:"     + i(θ − θ³/3! + θ⁵/5! − …)",note:"group real and imaginary",c:pal.ink,w:400},
            {s:"     = cos θ  +  i · sin θ  ✓",note:"",c:"#7050d0",w:700},
          ].map(({s,note,c,w},i)=>(
            <div key={i} style={{marginBottom:i===3?"0.6rem":"0"}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                color:TXT(c, dark),fontWeight:w||400,lineHeight:1.65}}>{s}</div>
              {note&&<div style={{fontFamily:"'Fraunces',serif",fontSize:"1.03rem",
                color:pal.ink2,paddingLeft:"1rem",marginBottom:"0.1rem",
                fontStyle:"italic"}}>{note}</div>}
            </div>
          ))}
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,
          padding:"0.75rem 1rem",borderRadius:12,
          background:dark?"rgba(112,80,208,0.11)":"rgba(112,80,208,0.11)",
          border:"1px solid rgba(112,80,208,0.2)"}}>
          The real terms collect into the Taylor series for{" "}
          <strong style={{color:pal.warmT}}>cos θ</strong>.
          The imaginary terms collect into the Taylor series for{" "}
          <strong style={{color:pal.sageT}}>sin θ</strong>.
          <br/>
          Three completely separate functions, one underlying series.
          That’s not a coincidence. That’s why the formula is true.
        </div>
      </>,
    },
    {
      title:"Set θ = π",
      col:"#e03060",
      body:<>
        {/* This step substitutes θ=π and stops there. The two values and
            everything that follows from them live in step four, where the
            reader has to call them before the plane will open. Naming both
            values here, and printing e^(iπ)+1 = 0 as a hero on top of them,
            leaves step four asking for a prediction whose answer is two cards
            above it. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,marginBottom:"0.8rem"}}>
          The formula has no opinion about which angle you hand it, so hand it{" "}
          <strong style={{color:TXT("#e03060", dark)}}>half a turn</strong>.
        </div>
        <div className="kaus-cardx" style={{background:dark?"rgba(0,0,0,0.18)":"rgba(0,0,0,0.04)",
          borderRadius:12,padding:"0.9rem 1.1rem",marginBottom:"0.9rem",
          border:"1px solid rgba(224,48,96,0.25)"}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",lineHeight:1.6,
            color:pal.ink,fontWeight:700}}>
            e<sup>iπ</sup> = cos(π) + i · sin(π)
          </div>
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,
          padding:"0.8rem 1.05rem",borderRadius:12,
          background:dark?"rgba(224,48,96,0.11)":"rgba(224,48,96,0.04)",
          border:"1px solid rgba(224,48,96,0.2)"}}>
          Nothing has been computed yet, and that is the point: the most famous line in
          mathematics has just been reduced to{" "}
          <strong style={{color:TXT("#e03060", dark)}}>two readings on the unit circle</strong>, the across
          one and the up one, taken half a lap from the start.
        </div>
      </>,
    },
    {
      title:"Call the two values, then watch",
      col:pal.sage,
      body:<>
        {/* Steps one to three are derivations to read. A spinnable plane with
            a sentence on top asking for a prediction is not a commitment, so
            the plane is sealed until the reader states cos π and sin π and
            commits; then it opens, and the verdict is the point arriving at
            −1 with the live readout underneath it, not a tick from the
            page. */}
        {/* THE PREDICTION USED TO VANISH ON COMMIT, which deleted the two
            values the reader had just staked at the exact moment the plane
            arrived to judge them. It stays, locked, with the picks visible
            above the answer. */}
        {(
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
            className="kaus-cardx" style={{borderRadius:12,padding:"1rem 1.1rem",marginBottom:"0.7rem",
              border:`2px solid ${pal.sage}`,
              background:dark?`${pal.sage}14`:`${pal.sage}0a`}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
              color:pal.ink,lineHeight:1.45,marginBottom:"0.25rem"}}>
              Half a lap from 1, the point stands somewhere definite. Where?
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:pal.ink2,lineHeight:1.6,marginBottom:"0.85rem"}}>
              cos is the across-coordinate, sin the up one. Name both before the plane opens.
            </div>
            {[
              {k:"cos",sym:"cos π",set:setPredCos,val:predCos,c:pal.warmT},
              {k:"sin",sym:"sin π",set:setPredSin,val:predSin,c:pal.sageT},
            ].map(({k,sym,set,val,c})=>(
              <div key={k} style={{display:"flex",alignItems:"center",gap:"0.6rem",
                flexWrap:"wrap",marginBottom:"0.55rem"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",
                  fontWeight:800,color:TXT(c, dark),minWidth:62}}>{sym} =</span>
                {PI_CHOICES.map(o=>(
                  <motion.button key={o.v} whileTap={{scale:0.94}}
                    onClick={()=>set(o.v)}
                    style={{fontFamily:"'DM Mono',monospace",fontSize:"1.2rem",fontWeight:800,
                      cursor:"pointer",borderRadius:12,padding:"0.42rem 0.95rem",
                      border:`2px solid ${val===o.v?c:`${c}4d`}`,
                      background:val===o.v?(dark?`${c}30`:`${c}1a`):"transparent",
                      color:TXT(val===o.v?c:pal.ink2, dark)}}>{o.label}</motion.button>
                ))}
              </div>
            ))}
            <motion.button whileHover={predCos!==null&&predSin!==null?{y:-2}:{}}
              whileTap={predCos!==null&&predSin!==null?{scale:0.97}:{}}
              onClick={()=>{if(predCos!==null&&predSin!==null){setCommitted(true);playSound("correct")}}}
              disabled={predCos===null||predSin===null}
              style={{width:"100%",marginTop:"0.5rem",padding:"0.8rem",
                border:"none",borderRadius:12,fontSize:"1.2rem",fontWeight:700,
                fontFamily:"inherit",
                color:TXT(predCos!==null&&predSin!==null?"#fff":pal.ink2, dark),
                background:predCos!==null&&predSin!==null?pal.sageF:dark?"#2a2620":"#e6e0d5",
                cursor:predCos!==null&&predSin!==null?"pointer":"not-allowed",
                boxShadow:predCos!==null&&predSin!==null?`0 6px 20px ${pal.sage}44`:"none"}}>
              {/* The label names both the thing being committed and what it
                  buys. "Commit to it" says neither what "it" is nor what
                  pressing produces. */}
              {committed?"✓ Locked in":"Lock both in, open the plane"}
            </motion.button>
          </motion.div>
        )}
        {/* Mini complex plane */}
        {committed&&<>
        <div style={{borderRadius:12,overflow:"hidden",marginBottom:"0.7rem",
          border:`1.5px solid ${pal.sage}55`}}>
          <div style={{background:dark?"#0a0814":"#f2eeff"}}>
            {/* Theta is set by dragging on this circle and nowhere else:
                the spin button can start it moving but cannot put it
                anywhere. So the figure takes the keys as well, and its one
                label carries both the picture and the control, because a
                slider makes everything inside it presentational. */}
            <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%"
              style={{display:"block",cursor:dragging?"grabbing":"grab",touchAction:"none",outlineOffset:2}}
              {...sliderKeys({value:thetaDeg,min:0,max:359,step:1,
                onChange:v=>{setAuto(false);setHasDragged(true);setTrail([]);setTheta(v*Math.PI/180)}})}
              {...sliderAria({value:thetaDeg,min:0,max:359,
                label:`The point on the unit circle in the complex plane, moved round with the arrow keys. The circle is drawn on a numbered frame with the real axis across and the imaginary axis up, with 1, i, minus 1 and minus i marked at the four quarter points, and a line runs from the centre out to the point, leaving a trail behind it as it travels.`,
                valueText:`${thetaDeg} degrees round, at ${say(cosV)} along the real axis and ${say(sinV)} up the imaginary one`})}
              onPointerDown={onDragDown2} onPointerMove={onDragMove2}
              onPointerUp={onDragUp2} onPointerCancel={onDragUp2}>
              <rect x={0} y={0} width={W} height={H} fill="transparent"/>
              {[-1,0,1].map(v=>[
                <line key={`h${v}`} x1={cx+r*v} y1={12} x2={cx+r*v} y2={H-12}
                  stroke="rgba(112,80,208,0.11)" strokeWidth={1}/>,
                <line key={`vv${v}`} x1={12} y1={cy+r*v} x2={W-12} y2={cy+r*v}
                  stroke="rgba(112,80,208,0.11)" strokeWidth={1}/>
              ])}
              {/* The complex plane gets a real frame, labelled Re and Im
                  rather than x and y, so it is numbered instead of merely
                  implied and e^(iθ) = cos θ + i sin θ can be read off as two
                  measured coordinates. Radius r pixels per unit both ways;
                  minPx 40 puts the ticks on halves. */}
              <Axes ox={cx} oy={cy} W={W} H={H} sx={r} sy={r} dark={dark}
                xLabel="Re" yLabel="Im" minPx={40} part="lines"/>
              <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(112,80,208,0.18)" strokeWidth={2}/>
              {/* Trail */}
              {trail.length>1&&<polyline
                points={trail.map(t=>`${cx+r*Math.cos(t)},${cy-r*Math.sin(t)}`).join(" ")}
                fill="none" stroke="#9060e8" strokeWidth={2.5} opacity={0.5}
                strokeLinecap="round" strokeLinejoin="round"/>}
              {/* Special dots */}
              {[{t:0,l:"1",dx:10,dy:4},{t:Math.PI,l:"−1",dx:-12,dy:4,a:"end"},
                {t:Math.PI/2,l:"i",dx:6,dy:-8},{t:3*Math.PI/2,l:"−i",dx:6,dy:14}].map(({t,l,dx,dy,a})=>(
                <g key={l}>
                  <circle cx={cx+r*Math.cos(t)} cy={cy-r*Math.sin(t)} r={5}
                    fill="rgba(112,80,208,0.6)" stroke={dark?"#0a0814":"#f2eeff"} strokeWidth={1.5}/>
                  <text x={cx+r*Math.cos(t)+dx} y={cy-r*Math.sin(t)+dy}
                    fontSize={15} fontFamily="DM Mono" fill="rgba(112,80,208,0.9)"
                    fontWeight={700} textAnchor={a||"start"}>{l}</text>
                </g>
              ))}
              {/* Radius */}
              <motion.line initial={{x2:px,y2:py}} x1={cx} y1={cy} x2={px} y2={py}
                stroke={isPI?"#ff4080":"#7050d0"} strokeWidth={2.5}
                animate={{x2:px,y2:py}} transition={springT2}/>
              {/* Glow and point: drag this anywhere in the diagram to set
                  θ */}
              <motion.circle initial={{cx:px,cy:py}} cx={px} cy={py} r={20} fill={isPI?"#ff4080":"#7050d0"} opacity={0.14}
                animate={{cx:px,cy:py}} transition={springT2}/>
              {/* a breathing halo instead of a sentence saying which dot to
                  grab */}
              {!hasDragged&&!auto&&(
                <motion.circle initial={{r:16,opacity:0.8}} cx={px} cy={py} r={16} fill="none" stroke="#7050d0" strokeWidth={2.5}
                  animate={{r:[16,30,16],opacity:[0.8,0,0.8]}}
                  transition={{duration:1.9,repeat:Infinity,ease:"easeOut"}}/>
              )}
              <motion.circle initial={{cx:px,cy:py}} cx={px} cy={py} r={12}
                fill={isPI?"#ff4080":"#7050d0"} stroke={dark?"#0a0814":"#f2eeff"} strokeWidth={2.5}
                animate={{cx:px,cy:py}} transition={springT2}/>
              {/* The numbers go on last: an SVG has no z-index, so drawn
                  where the axes are they end up under the curve. */}
              <Axes ox={cx} oy={cy} W={W} H={H} sx={r} sy={r} dark={dark}
                xLabel="Re" yLabel="Im" minPx={40} bg={dark?"#0a0814":"#f2eeff"} part="labels"/>
            </svg>
          </div>
          <div style={{padding:"0.7rem 1rem",
            background:dark?"rgba(0,0,0,0.25)":"rgba(255,255,255,0.85)",
            borderTop:"1px solid rgba(112,80,208,0.1)"}}>
            {/* The instruction sentence is a pill; in its place the formula
                itself sits here at readable size with both halves live and
                colour matched to the cos and sin used everywhere else in this
                module, so the identity is being evaluated in front of the
                reader as the point turns. */}
            <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",
              fontSize:"1.4rem",fontWeight:800,marginBottom:"0.45rem",
              color:TXT(isPI?"#e03060":pal.ink, dark)}}>
              e<sup>i·{(theta/Math.PI).toFixed(2)}π</sup> ={" "}
              <span style={{color:pal.warmT}}>{num2(cosV)}</span>
              {sinV<0?" − ":" + "}
              <span style={{color:pal.sageT}}>{Math.abs(sinV).toFixed(2)}</span>i
            </div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
                color:TXT(isPI?"#e03060":pal.ink2, dark)}}>
                {!hasDragged&&!auto?<span className="kaus-nowrap-wide" style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
                  fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
                  letterSpacing:"0.08em",textTransform:"uppercase",color:TXT("#7050d0", dark),
                  background:dark?"rgba(112,80,208,0.2)":"rgba(112,80,208,0.1)",
                  border:"1.5px solid #7050d0",borderRadius:20,padding:"0.36rem 0.9rem"}}>↻ Spin to π</span>:
                 atPI?"⚡ θ = 180°: half a turn, exactly":
                 auto?<span style={{color:TXT("#7050d0", dark),fontWeight:700}}>Rotating on its own. Drag to take control.</span>:
                 `θ = ${thetaDeg}°`}
              </span>
              {/* The label names both things this control does: it sends the
                  point back to the start AND then turns it on its own. At
                  0.75rem it was also the smallest text on the slide. */}
              {!auto&&<motion.button whileHover={{scale:1.05}} whileTap={{scale:0.95}}
                onClick={()=>{setTheta(0);setTrail([]);setAuto(true)}}
                style={{background:"none",border:"1.5px solid rgba(112,80,208,0.35)",
                  borderRadius:6,padding:"0.25rem 0.7rem",marginLeft:"0.6rem",
                  fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
                  color:TXT("#7050d0", dark),cursor:"pointer",flexShrink:0}}>Spin it from 0</motion.button>}
            </div>
          </div>
        </div>
        {!reachedPI&&(
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
            color:pal.ink,lineHeight:1.7,marginBottom:"0.3rem"}}>
            Your call is locked in. Take the point round to the far side and let the
            readout settle it.
          </div>
        )}
        {reachedPI&&<motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
          transition={{duration:0.35}}>
          <div style={{borderRadius:12,padding:"0.85rem 1rem",marginBottom:"0.8rem",
            border:`2px solid ${bothRight?pal.sage:"#A32D2D"}`,
            background:bothRight?(dark?"rgba(45,90,78,0.15)":"rgba(45,90,78,0.11)")
              :(dark?"rgba(163,45,45,0.15)":"rgba(163,45,45,0.11)")}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",fontWeight:800,
              color:pal.ink,lineHeight:1.45,marginBottom:"0.55rem"}}>
              {bothRight
                ?"Both of them, exactly as you called them."
                :"The circle disagrees with part of that."}
            </div>
            {[
              {sym:"cos π",said:predCos,truth:-1,c:pal.warmT,why:"the across-coordinate, and the point is hard against the left of the circle"},
              {sym:"sin π",said:predSin,truth:0,c:pal.sageT,why:"the up-coordinate, and the point is exactly level with the centre"},
            ].map(({sym,said,truth,c,why})=>(
              <div key={sym} style={{display:"flex",gap:"0.6rem",alignItems:"baseline",
                marginBottom:"0.3rem",flexWrap:"wrap"}}>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                  color:TXT(said===truth?pal.sage:"#A32D2D", dark),width:18,flexShrink:0}}>
                  {said===truth?"✓":"✗"}
                </span>
                <span style={{fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,color:TXT(c, dark)}}>
                  {sym} = {truth===-1?"−1":"0"}
                </span>
                <span style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink2,
                  lineHeight:1.55,minWidth:0}}>
                  {said===truth?why:<>you called it {said===-1?"−1":said===1?"1":"0"}; it is {why}</>}
                </span>
              </div>
            ))}
          </div>
          <div style={{textAlign:"center",padding:"1rem",marginBottom:"0.9rem",
            borderRadius:12,background:dark?"rgba(224,48,96,0.1)":"rgba(224,48,96,0.11)",
            border:"2px solid rgba(224,48,96,0.45)",
            boxShadow:dark?"0 4px 20px rgba(224,48,96,0.3)":"0 4px 16px rgba(224,48,96,0.15)"}}>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.9rem,8vw,2.6rem)",fontWeight:800,color:TXT("#e03060", dark),
              marginBottom:"0.3rem"}}>
              e<sup>iπ</sup> + 1 = 0
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink2}}>
              −1 + 0i is just −1, and adding 1 to it gives zero.
            </div>
          </div>
          <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.85,
            padding:"0.8rem 1.05rem",borderRadius:12,
            background:dark?"rgba(224,48,96,0.11)":"rgba(224,48,96,0.04)",
            border:"1px solid rgba(224,48,96,0.2)"}}>
            Five constants from completely different areas of mathematics:
            <strong style={{color:TXT("#d04808", dark)}}> e</strong> (calculus),
            <strong style={{color:TXT("#7050d0", dark)}}> i</strong> (algebra),
            <strong style={{color:pal.sageT}}> π</strong> (geometry),
            <strong style={{color:pal.sandT}}> 1</strong> and
            <strong style={{color:pal.ink}}> 0</strong> (arithmetic).
            They meet here because{" "}
            <strong style={{color:TXT("#e03060", dark)}}>exponential growth and rotation are the same operation</strong>
            {" "}(written in different languages).
          </div>
        </motion.div>}
        </>}
      </>,
    },
  ]


  // Pi watched this question in silence before. A miss now brings a real
  // hand on the first attempt, because a second blind guess teaches nothing.
  const pi = useCoachCompanion({ dark, wrongThreshold: 1 })

  return <>
    <CoachTakeover {...pi.takeoverProps}/>
    <SlideIntro dark={dark} beats={[
      { mood:"thinking", eyebrow:"Coach Pi",
        text:"Rotation, trig and complex numbers are secretly the same thing." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={"#7050d0"}>Euler’s Formula</SlideEyebrow>
      <div style={{borderLeft:"5px solid #7050d0",paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
          What if you raise e to an imaginary power?
        </div>
        {/* THE THREAD: the slide opens from what the last one left in the
            reader's hands, so the chapter reads as one lesson. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.24rem,4vw,1.34rem)",
          fontWeight:500,color:pal.ink,lineHeight:1.6,
          marginTop:"0.75rem",marginBottom:"1rem",
          padding:"0.85rem 1rem",borderRadius:14,
          borderLeft:`5px solid ${pal.sand}`,
          background:dark?`${pal.sand}14`:`${pal.sand}0a`}}>
          Everything in this chapter has been one point going round a circle. Here is that
          whole sentence written in a single line of algebra, and the reason it is worth
          seeing is not that it is beautiful, though it is. It is that it turns every identity
          on the last six slides into arithmetic.
        </div>
        {/* Slide-opening paragraphs sit at 1.15rem across the module, so this
            one does too; at 1.1rem S7 opens visibly quieter than S1, S3, S5
            and S8. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.85}}>
          {/* THE LINE ABOVE SAYS THE POINT IS NOT THAT IT IS BEAUTIFUL, and
              this one used to answer "what comes out is the most beautiful
              equation ever written", three lines later. One of the two had
              to go, and praise is the cheaper of them. */}
          This sounds like nonsense. e is an ordinary number, and nothing in everyday life gets
          raised to an imaginary power. Do it anyway and what comes back is not a new kind of
          object at all: it is{" "}
          <strong style={{color:TXT("#7050d0", dark)}}>a point on the circle you have been
          turning all chapter</strong>.
        </div>
      </div>

      {/* THIRTY SECONDS ON i, BEFORE ANYTHING IS RAISED TO IT.
          This slide used to open on "raise e to an imaginary power" and then
          spend four steps multiplying i, squaring it and reading it off a
          circle, with nothing anywhere saying what i was. The headline named
          a thing and the steps then computed with it.

          Simone, on the same failure one chapter over: "se l'utente non sa
          manco come fa i ad interagire con un punto, come pretendi di
          spiegare questo senza tenerlo in considerazione".

          THE DIRECTION OF THE REFERENCE WAS WRONG, AND IT MATTERS. This card
          first read as though Complex Numbers were somewhere ahead, on the
          grounds that it is chapter 13 and this is chapter 8. Chapter numbers
          are not the reading order: CHAPTER_ORDER in skillChapters.js runs
          discipline by discipline, Algebra first, and Complex Numbers is the
          last chapter of Algebra while Trigonometry opens Geometry. A reader
          in order met i five chapters ago and has the plane, the modulus and
          the arithmetic. So the card recalls rather than introduces, and it
          still stands up for somebody who arrived here directly, which the
          home page lets anybody do. Everything on this slide runs on one
          property, i² = −1, and that property is the whole of what is
          borrowed. */}
      <div className="kaus-cardx" style={{borderRadius:16,padding:"1.1rem 1.15rem",marginBottom:"1.1rem",
        background:dark?"rgba(112,80,208,0.08)":"rgba(112,80,208,0.07)",
        border:"2px dashed rgba(112,80,208,0.4)"}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
          letterSpacing:"0.12em",textTransform:"uppercase",color:TXT("#7050d0", dark),
          marginBottom:"0.55rem"}}>
          {/* The letter keeps its own case. The house uppercase painted this
              eyebrow THIRTY SECONDS ON I, THEN THE FORMULA, which reads as the
              English pronoun on the one card whose subject is the letter. */}
          Thirty seconds on{" "}
          <span style={{textTransform:"none"}}>i</span>, then the formula
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,
          lineHeight:1.85,marginBottom:"0.75rem"}}>
          {/* THE PROSE INTRODUCED i, WHICH THE COMMENT ABOVE ALREADY SAYS
              IT SHOULD NOT: a reader in order spent a whole chapter of
              Algebra building this number, its plane and its arithmetic, and
              a card that hands it over as news tells them their own work did
              not count. It is one sentence either way, so the recall carries
              the definition with it and still stands up for somebody who
              opened this chapter first. */}
          You built this in Complex Numbers: nothing on the line squares to a negative, since
          3² is 9 and (−3)² is 9 as well, so the answer to{" "}
          <strong style={{whiteSpace:"nowrap"}}>x² = −1</strong> was named rather than found.
          The name is <strong style={{color:TXT("#7050d0", dark)}}>i</strong>, and that name is
          its definition.
        </div>
        <div style={{textAlign:"center",fontFamily:"'DM Mono',monospace",fontSize:"1.7rem",
          fontWeight:800,color:TXT("#7050d0", dark),letterSpacing:"0.02em",
          margin:"0 0 0.75rem"}}>
          i² = −1
        </div>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",color:pal.ink,
          lineHeight:1.8}}>
          That one line is everything this slide borrows. Treat i as an ordinary symbol you
          can add and multiply like any other, and replace i² by −1 whenever one turns up.
        </div>
      </div>

      {/* Formula preview */}
      <div style={{textAlign:"center",padding:"0.85rem 1rem 0.7rem",marginBottom:"1.1rem",
        borderRadius:12,
        background:dark?"rgba(112,80,208,0.1)":"rgba(112,80,208,0.11)",
        border:"2px solid rgba(112,80,208,0.35)"}}>
        {/* this is the object the whole slide builds toward */}
        <div className="kaus-nowrap-wide"
          style={{fontFamily:"'Fraunces',serif",fontSize:"clamp(1.6rem,8.6vw,2.3rem)",
          fontWeight:800,color:TXT("#7050d0", dark),
          letterSpacing:"-0.02em",lineHeight:1.2}}>
          e<sup>iθ</sup> = <span style={{color:pal.warmT}}>cos θ</span> + i · <span style={{color:pal.sageT}}>sin θ</span>
        </div>
      </div>
    </motion.div>

    {/* Four guided steps */}
    <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,fontWeight:600,
      marginBottom:"0.7rem"}}>
      Four steps to get there.
    </div>
    <div style={{display:"flex",flexDirection:"column",gap:"0.45rem",marginBottom:"0.9rem"}}>
      {steps.map(({title,col,body},i)=>(
        <motion.div key={i}
          initial={{opacity:0,x:-10}} animate={{opacity:1,x:0}}
          transition={{delay:0.06*i}}
          style={{borderRadius:12,overflow:"hidden",
            border:`2px solid ${phase.has(i)?col:`${col}44`}`,
            boxShadow:phase.has(i)?dark?`0 5px 24px ${col}44`:`0 5px 18px ${col}22`:"none",
            transition:"border-color 0.2s,box-shadow 0.2s"}}>
          <motion.button whileHover={{y:-2,boxShadow:`0 4px 16px ${col}30`}} whileTap={{scale:0.98}} onClick={()=>togglePhase(i)}
            className="kaus-cardx" style={{width:"100%",textAlign:"left",border:"none",
              cursor:"pointer",padding:"0.85rem 1.1rem",
              background:phase.has(i)?dark?`${col}18`:`${col}0c`:"transparent",
              display:"flex",alignItems:"center",gap:"0.9rem",
              transition:"background 0.2s"}}>
            <div style={{width:28,height:28,borderRadius:"50%",flexShrink:0,
              background:phase.has(i)?whiteOn(col):dark?`${col}25`:`${col}15`,
              border:`2px solid ${col}`,
              display:"flex",alignItems:"center",justifyContent:"center",
              fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",
              color:TXT(phase.has(i)?"#fff":col, dark),fontWeight:800}}>
              {i+1}
            </div>
            <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.2rem",
              color:TXT(phase.has(i)?col:pal.ink, dark),fontWeight:700,transition:"color 0.2s"}}>
              {title}
            </div>
            <motion.span animate={{rotate:phase.has(i)?180:0}} transition={{duration:0.25}}
              style={{color:TXT(col, dark),display:"inline-block",fontSize:"0.93rem",
                marginLeft:"auto",flexShrink:0}}>▼</motion.span>
          </motion.button>
          <AnimatePresence>
            {phase.has(i)&&(
              <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                exit={{opacity:0,height:0}} transition={{duration:0.3}}>
                <div style={{padding:"0 1.1rem 1rem",borderTop:`1px solid ${col}33`}}>
                  {body}
                  {i<steps.length-1&&(
                    <motion.button whileHover={{x:4}} whileTap={{scale:0.97}}
                      onClick={e=>{e.stopPropagation();setPhase(p=>{const n=new Set(p);n.add(i+1);return n})}}
                      style={{marginTop:"0.8rem",background:whiteOn(col),border:"none",
                        borderRadius:12,padding:"0.6rem 1.4rem",
                        color:"#fff",fontSize:"1.12rem",fontWeight:700,
                        cursor:"pointer",boxShadow:`0 4px 16px ${col}44`}}>
                      Next step →
                    </motion.button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}
    </div>

    {/* Flavour "predict": the slide's own step four asks the reader to call
        the value before spinning to it, and the explanation is built the same
        way round, picture first and formula second. */}
    {/* THE BADGE AND THE FIRST CLAUSE HANDED THE ANSWER OVER. "The exponent
        is an angle" is the takeaway of the whole slide, and "read the
        exponent as a quarter turn" picks i on its own: a quarter turn from 1
        is the top of the circle and nothing else in the list sits there. The
        badge names the territory, the way the other badges in this module
        do, and the stem asks for the reading rather than supplying it. */}
    {/* THE BRIDGE POINTED AT A CIRCLE THAT IS NOT ON THE PAGE. Only the
        first step is open on arrival, and it is eˣ and its Taylor series: no
        circle has been drawn or named, so "that circle" had no referent, and
        the tip underneath said the same sentence over again. The bridge now
        names the formula printed at the top of the slide, which is there to
        be read from the first frame, and the tip does the job it is for,
        which is saying what to look at first. */}
    <MCQ dark={dark} topic="From exponent to value" accent={"#7050d0"} flavour="predict"
      coachTip="Nothing here needs the series. The formula asks for exactly two numbers, cos(π/2) and sin(π/2), and you know both."
      q={<>Hand the formula this exponent and read off what comes back.{" "}
        What is{" "}
        <b style={{color:TXT("#7050d0", dark),fontWeight:800}}>e<sup>iπ/2</sup></b>?</>}
      options={["i","−1","1/2 + i·(√3/2)","−i"]}
      wrongNotes={[
        null,
        "That is e to the iπ, a half turn. π/2 is a quarter turn, which lands on the top of the circle.",
        "That is 60°, or π/3. At π/2 the point has swung a full right angle and has no across reading left at all.",
        "That is a quarter turn the other way round. A positive exponent turns anticlockwise.",
      ]}
      correct={0}
      explanation={<>
        <ExSteps dark={dark} accent={"#7050d0"} steps={[
          <>A quarter turn starting from 1 puts the point at the top of the circle, so you can predict the answer before touching the formula.</>,
          <>The formula agrees: cos(π/2) = <strong>0</strong> and sin(π/2) = <strong>1</strong>, so e<sup>iπ/2</sup> = 0 + i·1 = <strong>i</strong>.</>,
        ]}/>
        <ExNote dark={dark} accent={"#7050d0"} label="Why this is the point">
          <ExBeats dark={dark} accent={"#7050d0"} beats={[
            {k:"Multiplying by i is a quarter turn", read:<>Exponents add when you multiply, so
              multiplying any point by i = e<sup>iπ/2</sup> adds π/2 to its angle. That was not
              assumed, it was read off the formula.</>},
            {k:"So do it twice", read:<><strong>i²</strong> is a half turn, which lands on
              −1.</>},
            {k:"And the borrowed fact comes back", read:<>The one property the panel at the top of
              this slide took on trust, i² = −1, falls out of the picture.</>},
          ]}/>
        </ExNote>
      </>}
      takeaway={<>The exponent of e<sup>iθ</sup> is not a size, it is an angle. Reading it as <i>how far round</i> makes every value of the formula predictable from the picture alone.</>}
      hint="Read iπ/2 as a quarter turn starting from 1. Where on the circle does a quarter turn put you? Then check that cos and sin of π/2 give you that same point."
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("−1 is where a half turn lands, so that answer spent π when the exponent only offered half of it. Put your finger on 1 and move a quarter of the way round.")}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
        Multiplying by i is a 90° rotation. e<sup>iθ</sup> is rotation by θ. The imaginary unit was never about imaginary quantities, it is about turning.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="e^(iθ)=cosθ+i·sinθ · from Taylor series · e^(iπ)+1=0"/>
      <Next dark={dark} onClick={next} label="Where all of it is running →"/>
    </motion.div>}
  </>
}

function Trig_S8({next,dark,onGoToPractice}){
  const pal=P(dark)
  // A SET, NOT ONE INDEX. These cards were an exclusive accordion, so
  // opening the next one unmounted the one just read. Rule: nothing on
  // the page disappears once it has been shown.
  const[picked,setPicked]=useState(()=>new Set())
  const togglePicked=k=>setPicked(p=>{const n=new Set(p); n.has(k)?n.delete(k):n.add(k); return n})
  const[ans,setAns]=useState(null)
  const ok=ans
  useEffect(()=>{window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTo({top:0,behavior:"instant"});},[])
  useEffect(()=>{return piPresence("exploring",7000)},[])

  // Each of these four bodies is built in the card idiom the rest of the
  // module uses rather than as a flat five-line paragraph split once by
  // <br/><br/>: a `claim` carrying the whole point at hero size, then an
  // ExSteps chain of what follows from it, one consequence per link, the last
  // one holding the weight. The physics sits in the middle of each chain, the
  // power factor, the arc-to-kilometres step, and what the Fourier weights
  // actually are.
  //
  // `tx` is the accent at text contrast: `col` is tuned for borders and a
  // 44px chip, and #2060c0 or #d04808 set as running prose on the dark card
  // background is a colour that has to be leaned into. It is named here
  // rather than inlined because each one is used twice, once as the chain's
  // rail and once on the load-bearing words inside it, where outside
  // `.mcq-explain` a bare <strong> is only bold, and bold alone is not
  // relief.
  const txAc=dark?"#e8823f":"#b8420a"
  const txNav=pal.sageT
  const txEl=dark?"#6aa0e0":"#1b55ab"
  const txSig=dark?"#a48cf0":"#5d3fbe"
  const apps=[
    {
      icon:"🔊",col:"#d04808",tx:txAc,label:"Acoustics",
      formula:"p(t) = A·sin(2πft + φ)",
      title:"Sound is a trig function",
      claim:<>A pure tone <em>is</em> a sine wave, so those three letters are three things you can hear.</>,
      chain:[
        <>f is how fast the point goes round, so f is the <strong style={{color:TXT(txAc, dark)}}>pitch</strong>; A is how far it swings, so A is the <strong style={{color:TXT(txAc, dark)}}>volume</strong>.</>,
        <>φ is inaudible on its own, and decisive the moment a second wave arrives, because waves add instant by instant.</>,
        <>Half a turn apart, every value meets its own negative and the sum is silence: <strong style={{color:TXT(txAc, dark)}}>destructive interference</strong>, sold in a box as noise cancelling.</>,
      ],
    },
    {
      icon:"🌍",col:pal.sage,tx:txNav,label:"Navigation",
      formula:"d = R·arccos(sinφ₁sinφ₂ + cosφ₁cosφ₂·cos Δλ)",
      title:"Great-circle distance",
      claim:<>The shortest route between two cities is an arc, so distance on Earth is an <em>angle</em> before it is a length.</>,
      chain:[
        <>Two places are pinned by two latitudes and one difference of longitude, and all three of those are <strong style={{color:TXT(txNav, dark)}}>angles</strong>.</>,
        <>The arccos hands back the angle the great circle subtends at the Earth’s centre, and multiplying by R turns that angle into kilometres.</>,
        <>Flight routes, GPS fixes and satellite tracking all run this: the <strong style={{color:TXT(txNav, dark)}}>Law of Cosines on a sphere</strong>, not Pythagoras on a plane.</>,
      ],
    },
    {
      icon:"⚡",col:"#2060c0",tx:txEl,label:"Electrical Engineering",
      formula:"V(t) = V₀·sin(ωt + φ)",
      title:"Alternating current",
      claim:<>Mains power oscillates, and the phase between voltage and current decides how much of it does any work at all.</>,
      chain:[
        <>Both are sine waves at 50 or 60 Hz, but a coil or a capacitor delays one against the other, and that delay is φ.</>,
        <>The power a circuit actually uses is half the peak product, scaled by <strong style={{color:TXT(txEl, dark)}}>cos φ</strong>. The halving is what turns peaks into rms values, and the cosine is what the delay costs on top of it, so push φ towards a quarter turn and almost none of the current does work.</>,
        <><strong style={{color:TXT(txEl, dark)}}>Phasors</strong> turn each sinusoid into a complex number through Euler’s formula, and the differential equations behind all of it collapse into algebra.</>,
      ],
    },
    {
      icon:"🌊",col:"#7050d0",tx:txSig,label:"Signal Processing",
      formula:"f(x) = a₀ + Σ [aₙcos(nx) + bₙsin(nx)]",
      title:"Fourier series: any wave, any shape",
      claim:(dark)=><ExBeats dark={dark} accent={"#7050d0"} beats={[
        {k:"The claim", read:<>Every periodic signal you would meet in physics or engineering is a
          sum of sines and cosines. Not approximated by them, built out of them.</>},
        {k:"And its small print", read:<>Mathematicians can construct periodic functions
          pathological enough to break this, which is exactly how the question of what “sum”
          means got taken seriously.</>},
      ]}/>,
      chain:[
        <>A square wave has corners and a sine has none, yet sines at n, 3n, 5n with the right weights build those corners exactly in the limit.</>,
        <>The weights aₙ and bₙ say how much of each frequency is present, and finding them is what a <strong style={{color:TXT(txSig, dark)}}>Fourier transform</strong> does.</>,
        <>The lone a₀ out front is the one piece no sine can supply: every sine and cosine term averages to zero over a period, so a signal sitting at a nonzero average needs that constant to lift the whole sum.</>,
        <>Keep the large weights, throw the small ones away, and the signal is compressed: that is JPEG, that is MP3, and that is how an MRI reads a body.</>,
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
        // This beat listed three of the fields the cards below are about to
        // reveal, four lines above a line that already lists five of them
        // better ("sound, light, electricity, where the Earth is, your own
        // heartbeat"). A weaker copy of the sentence under it, and a spoiler
        // of the cards under that. It now says how to read the slide, which
        // is the one thing neither of the other two says.
        text:"Watch what changes from card to card. It is never the function, only what somebody decided to call the letters." },
    ]}/>
    <motion.div initial={{opacity:0,y:-16}} animate={{opacity:1,y:0}} transition={{duration:0.5}}>
      <SlideEyebrow dark={dark} color={pal.warm}>Applications</SlideEyebrow>
      <div style={{borderLeft:`5px solid ${pal.warm}`,paddingLeft:"1.2rem",marginBottom:"1.1rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.7rem",fontWeight:800,letterSpacing:"-0.015em",
          color:pal.ink,lineHeight:1.25,marginBottom:"0.6rem"}}>
          The universe is periodic.<br/>
          <span style={{color:TXT(pal.warm, dark)}}>Trigonometry is its language.</span>
        </div>
        {/* The list of domains is one beat; the instruction is not a beat at
            all, so it becomes the pill under the cards. */}
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
          color:pal.ink,lineHeight:1.8}}>
          Anything that repeats is a sine and a cosine underneath: sound, light,
          electricity, where the Earth is, your own heartbeat.
        </div>
      </div>
    </motion.div>

    {picked.size===0&&(
      <div style={{textAlign:"center",marginBottom:"0.8rem"}}>
        <div style={{display:"inline-flex",alignItems:"center",gap:"0.5rem",
          fontFamily:"'DM Mono',monospace",fontSize:"1.03rem",fontWeight:800,
          letterSpacing:"0.08em",textTransform:"uppercase",color:pal.warmT,
          background:dark?`${pal.warm}22`:`${pal.warm}12`,border:`1.5px solid ${pal.warm}`,
          borderRadius:20,padding:"0.42rem 1rem"}}>
          <motion.span animate={{y:[0,3,0]}} transition={{duration:1.5,repeat:Infinity,ease:"easeInOut"}}
            style={{display:"inline-block"}}>▼</motion.span>
          Open a field
        </div>
      </div>
    )}

    <div style={{display:"flex",flexDirection:"column",gap:"0.5rem",marginBottom:"0.9rem"}}>
      {apps.map(({icon,col,tx,label,formula,title,claim,chain},i)=>(
        <motion.div key={label} initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}}
          transition={{delay:0.07*i}}
          style={{borderRadius:12,overflow:"hidden",
            border:`2px solid ${picked.has(i)?col:`${col}50`}`,
            boxShadow:picked.has(i)?dark?`0 6px 28px ${col}44`:`0 6px 22px ${col}28`:"none",
            transition:"border-color 0.25s,box-shadow 0.25s"}}>
          <motion.button whileHover={{y:-2,boxShadow:`0 4px 16px ${col}30`}} whileTap={{scale:0.98}} onClick={()=>togglePicked(i)}
            className="kaus-cardx" style={{width:"100%",textAlign:"left",border:"none",
              cursor:"pointer",padding:"0.85rem 1.1rem",
              background:picked.has(i)?dark?`${col}18`:`${col}0c`:"transparent",
              display:"flex",alignItems:"center",gap:"1rem",transition:"background 0.2s"}}>
            <div style={{width:44,height:44,borderRadius:"50%",
              background:dark?`${col}25`:`${col}15`,
              border:`2px solid ${col}55`,
              display:"flex",alignItems:"center",justifyContent:"center",
              fontSize:"1.4rem",flexShrink:0}}>{icon}</div>
            <div style={{flex:1}}>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",
                color:TXT(col, dark),fontWeight:800,textTransform:"uppercase",
                letterSpacing:"0.1em",marginBottom:"0.15rem"}}>{label}</div>
              <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.3rem",
                color:TXT(picked.has(i)?col:pal.ink, dark),fontWeight:700,transition:"color 0.2s"}}>{title}</div>
            </div>
            {/* The formula lives in the opened card below, on its own line at
                a size that can be read, which is where a mathematical object
                belongs anyway. In the closed row it sat in a 130px box with
                wordBreak:"break-all", so "d = R·arccos(sinφ₁sinφ₂ +
                cosφ₁cosφ₂·cos Δλ)" came out as four lines split mid-symbol,
                and a formula chopped through the middle of its own operators
                is worse than no formula. */}
            <motion.span animate={{rotate:picked.has(i)?180:0}} transition={{duration:0.25}}
              style={{color:TXT(col, dark),display:"inline-block",fontSize:"1.12rem",flexShrink:0}}>▼</motion.span>
          </motion.button>
          <AnimatePresence>
            {picked.has(i)&&(
              <motion.div initial={{opacity:0,height:0}} animate={{opacity:1,height:"auto"}}
                exit={{opacity:0,height:0}} transition={{duration:0.28}}>
                <div style={{padding:"0.8rem 1.2rem 1rem",borderTop:`1px solid ${col}33`}}>
                  <div style={{borderRadius:12,padding:"0.7rem 0.9rem",marginBottom:"0.75rem",
                    textAlign:"center",border:`1.5px solid ${col}59`,
                    background:dark?`${col}1c`:`${col}0e`,
                    fontFamily:"'DM Mono',monospace",fontSize:"1.3rem",fontWeight:800,
                    color:TXT(col, dark),lineHeight:1.5,overflowWrap:"break-word"}}>{formula}</div>
                  {/* The claim, then what follows from it. The claim is the
                      line a reader should be able to leave with on its own;
                      the chain below is why it is true and what it buys. */}
                  <div style={{fontFamily:"'Fraunces',serif",fontSize:"1.4rem",fontWeight:800,
                    color:pal.ink,lineHeight:1.42,marginBottom:"0.25rem",
                    borderLeft:`4px solid ${col}`,paddingLeft:"0.75rem"}}>{typeof claim==="function"?claim(dark):claim}</div>
                  <div style={{fontFamily:"'DM Mono',monospace",fontSize:"0.93rem",fontWeight:800,
                    letterSpacing:"0.12em",textTransform:"uppercase",color:TXT(tx, dark),
                    margin:"0.75rem 0 0.1rem"}}>What follows</div>
                  <ExSteps dark={dark} accent={tx} steps={chain}/>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}
    </div>

    <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.4}}
      className="kaus-cardx" style={{padding:"1rem 1.2rem",borderRadius:12,marginBottom:"0.9rem",
        background:dark?"rgba(200,96,42,0.1)":"rgba(200,96,42,0.11)",
        border:`1.5px solid ${pal.warm}55`,
        fontFamily:"'Fraunces',serif",fontSize:"1.3rem",color:pal.ink,lineHeight:1.8}}>
      You started with a point rotating on a circle.
      You’ve arrived at the mathematics that describes sound, electricity, the Earth’s orbit, and the structure of every digital signal.
      <strong style={{color:pal.warmT}}> That’s trigonometry.</strong>
    </motion.div>

    {/* Flavour "last": the final question of the Learn path, and it closes
        the loop back to the half-turn fact from slide one. */}
    {/* The tip frames what actually separates the four options, which is
        whether a shift can touch a size at all. A tip saying what the hint
        says, and saying it closer to the answer, is wasted: "diametrically
        opposite" is one step from "they negate". The correct option also
        carries no derivation of its own while the other three stay three
        words long. */}
    {/* The badge prints directly above the question and stated the one fact
        the question is asking for: a wave added to its own inverse is the
        answer, not the heading. It names the setup instead. */}
    <MCQ dark={dark} topic="Two signals, one half turn" accent={pal.warm} flavour="last"
      coachTip="Half a turn changes no size on the circle, so this can only be a sign."
      q={<>A <b style={{color:pal.warmT,fontWeight:800}}>pure tone</b> and its noise-cancelling
        signal are identical but shifted by <b style={{color:pal.warmT,fontWeight:800}}>π</b>,
        half a turn. What is their <b style={{color:pal.sageT,fontWeight:800}}>sum</b>?</>}
      options={["Zero at every instant","Double the amplitude","The same wave again","It depends on the frequency"]}
      wrongNotes={[
        null,
        "That is what two IDENTICAL waves do. A half-turn shift makes the second one the negative of the first, so they take each other out instead.",
        "A shift of π is not a shift of a whole cycle. It lands the second wave upside down against the first.",
        "Both waves carry the same frequency, and π is half of that wave’s own cycle whatever the frequency happens to be.",
      ]}
      correct={0}
      explanation={<>
        <ExFormula dark={dark} accent={pal.warm} formula="sin(x + π) = −sin x"
          caption={<>Half a lap sends the point to the diametrically opposite spot, so both of its coordinates come back with the sign flipped.</>}/>
        <ExNote dark={dark} accent={pal.warm} label="What the headphones are doing">
          <ExBeats dark={dark} accent={pal.warm} beats={[
            {k:"Why the sum is zero", read:<>Adding the two signals adds a number to its own
              negative at <strong>every instant</strong>, so the sum is 0 all the way through.
              That is destructive interference, built from one geometric fact.</>},
            {k:"Why a delay would not do", read:<>A real noise canceller{" "}
              <strong>inverts</strong> the signal rather than delaying it, because a fixed delay
              is half a lap for exactly one frequency and the wrong amount for every other one in
              the sound.</>},
          ]}/>
        </ExNote>
      </>}
      takeaway={<>Adding π to an angle negates both sin and cos, because it is a half turn. That one geometric fact is the whole mechanism behind cancellation.</>}
      hint="Adding π moves the point halfway around the circle, to the spot directly opposite. What happens to the up-coordinate of a point when you send it to the other side of the centre?"
      onAnswer={v=>{if(v){pi.clearWrong();setAns(true)}else{pi.bumpWrong("Doubling is what you get when the shift is zero, and this shift is half a lap. Take x = π/2, work out both waves there, and add the two numbers.")}}}
    />
    {ok&&<motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.3}}>
      <div style={{padding:"0.9rem 1rem",borderRadius:12,marginBottom:"0.8rem",
        background:dark?"rgba(45,90,78,0.1)":"rgba(45,90,78,0.11)",
        border:`1.5px solid ${pal.sage}`,fontSize:"1.2rem",color:pal.ink,lineHeight:1.85}}>
        Zero. The phase shift of π inverts the wave, so the two cancel perfectly.
        This is the same identity you proved on the unit circle.
      </div>
      <SlideVerdict dark={dark}/>
      <LevelBadge dark={dark} label="sin(x+π)=−sin(x) · destructive interference · Fourier: any wave = Σ sines"/>
      <motion.button onClick={()=>onGoToPractice?.()}
        whileHover={{y:-2,boxShadow:`0 8px 28px ${pal.warm}55`}}
        whileTap={{scale:0.97}}
        style={{display:"block",width:"100%",padding:"1rem",
          background:`linear-gradient(135deg,${pal.warmF},#e07020)`,
          border:"none",borderRadius:12,color:"#fff",fontSize:"1.2rem",fontWeight:700,
          cursor:"pointer",boxShadow:`0 6px 24px ${pal.warm}44`,letterSpacing:"0.01em"}}>
        Go to Practice →
      </motion.button>
    </motion.div>}
  </>
}

// ── No practice mode in this file ────────────────────────────────────────────
// `view` is seeded from the `mode` prop, so it can hold "practice", but
// Module.jsx mounts every chapter as <ModuleComponent mode="learn"> and no
// branch here renders a practice view, so such a mount falls through to the
// learn render. It would not be inert
// either: it would carry its own question bank, its own scoring and its own
// coach lines, all of which drift away from the real practice engine with
// nobody able to see the drift, and editing them is time spent on rows no
// learner can be shown. The only practice that runs is PracticeSession.

function buildSlides(dark){const pal=P(dark);return[
  {accent:pal.warm,content:({next,dark})=><Trig_S0 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><Trig_S1 next={next} dark={dark}/>},
  {accent:pal.sage,content:({next,dark})=><Trig_S2 next={next} dark={dark}/>},
  {accent:"#7050d0",content:({next,dark})=><Trig_S3 next={next} dark={dark}/>},
  {accent:pal.sand,content:({next,dark})=><Trig_S4A next={next} dark={dark}/>},
  {accent:pal.sand,content:({next,dark})=><Trig_S4 next={next} dark={dark}/>},
  {accent:"#c03050",content:({next,dark})=><Trig_S5 next={next} dark={dark}/>},
  {accent:pal.warm,content:({next,dark})=><Trig_S6 next={next} dark={dark}/>},
  {accent:"#7050d0",content:({next,dark})=><Trig_S7 next={next} dark={dark}/>},
  {accent:pal.sand,content:({next,dark,onGoToPractice})=><Trig_S8 next={next} dark={dark} onGoToPractice={onGoToPractice}/>},
]}

export default function TrigonometryModule({sent,mode,darkMode,onComplete,onGoToPractice,startSlide,onSlideChange}){
  // Re-entering the chapter starts the slide tallies from nothing.
  useEffect(()=>{ resetTally() },[])
  const pal=P(darkMode)
  // `sent` is set when the reader was aimed at a specific slide from outside
  // the chapter, by the beliefs panel's "Take it apart", which knows exactly
  // which slide dismantles the belief. Module has already skipped its own
  // Learn/Practice intro for such a visit, so this component opens straight
  // on the slide: being sent somewhere and then asked where to go is not a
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
  // Giving the visible slide's whole subtree a `key={slide}` inside
  // AnimatePresence makes React unmount it completely on the way out and
  // build a brand new one, with fresh useState everywhere, on the way back,
  // so Previous returns a slide with every answered question and every
  // playground drag reset. `visited` tracks every slide index reached in this
  // Learn session, and the render below keeps each of those mounted forever
  // afterward, just hidden via CSS `display` when it is not the current one,
  // so its internal state sits there untouched until the reader comes back. A
  // slide never reached is still not mounted at all, so nothing narrates
  // ahead of the reader.
  const[visited,setVisited]=useState(()=>new Set([startSlide||0]))
  // Extending `visited` only from goNext leaves every other way of arriving
  // at a slide, Previous or resuming a saved session at an index nobody
  // walked to in THIS session, moving `slide` to an index the render guard
  // below counts as unvisited, and the page comes back empty with only the
  // header on it. Tracking the current slide here covers every route in,
  // including ones added later, instead of patching each navigation callback.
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
  // Every slide from Trig_S0 to Trig_S8 carries its own local `SlideIntro`:
  // Pi narrates once per slide-visit, silently, only after the reader's own
  // first interaction on that slide, and never gates anything. An ambient
  // corner narration firing on mount and on every "Next" click here as well
  // would have Pi speaking twice over the same transition.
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
  if(view==="landing")return(
    <motion.div initial={{opacity:0,y:16}} animate={{opacity:1,y:0}}
      style={{maxWidth:720,margin:"0 auto",padding:"1rem"}}>

      <div className="kaus-mast" style={{display:"flex",alignItems:"center",gap:"1rem",flexWrap:"wrap",marginBottom:"1.15rem",paddingTop:"0.3rem"}}>
        <div style={{fontFamily:"'Fraunces',serif",fontSize:"2rem",fontWeight:500}}>
          <span style={{color:pal.warmT}}>sin θ</span><span style={{color:pal.ink}}>, </span>
          <span style={{color:pal.sageT}}>cos θ</span>
        </div>
        {/* The chapter landing carries one flourish beside its own big symbol: a curve, an arc, a row of dots, drawn at low opacity next to a heading that already names the subject. It illustrates the title rather than adding to it, and every chapter has the same one, so none is announced. */}
        <svg aria-hidden="true" focusable="false" width="110" height="110" viewBox="0 0 110 110" style={{flexShrink:0,opacity:0.7}}>
          <motion.circle cx="55" cy="55" r="42" fill="none" stroke={pal.bdr} strokeWidth={2}
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:1,ease:"easeInOut",delay:0.15}}/>
          <motion.line x1="55" y1="55" x2="90" y2="20" stroke={pal.warm} strokeWidth={3} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:0.8,ease:"easeInOut",delay:0.5}}/>
          <motion.line x1="55" y1="55" x2="90" y2="55" stroke={pal.bdr} strokeWidth={2}
            initial={{opacity:0}} animate={{opacity:1}} transition={{delay:0.9}}/>
          <motion.line x1="90" y1="55" x2="90" y2="20" stroke={pal.sage} strokeWidth={3} strokeLinecap="round"
            initial={{pathLength:0,opacity:0}} animate={{pathLength:1,opacity:1}}
            transition={{duration:0.6,ease:"easeInOut",delay:1.0}}/>
        </svg>
      </div>

      <ChapterTitle dark={darkMode} pal={pal}
        title={<>The mathematics of waves and rotation.</>}
        blurb={<><strong style={{color:pal.warmT}}>One point going round a circle generates the whole of trigonometry</strong>. Shine a light
        on it from the side and the shadow on the wall traces a wave, and it is the same wave as
        your voice, as the current in the socket, and as the light that let you see any of it.</>}/>


      {/* the one strip on this screen that knows who is arriving */}
<ChapterDoors n={8} dark={darkMode} pal={pal}
        learnDesc={"Everything that falls out of that one circle: special angles, identities, graphs, equations, the two laws, and Euler’s formula."}
        practiceDesc={"The difficulty follows you: up on a streak, back down after a miss."}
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
  return<div><div style={{display:"flex",alignItems:"center",gap:"1rem",maxWidth:720,margin:"0 auto",marginBottom:"1rem"}}><motion.button whileHover={{scale:1.03,x:-2}} whileTap={{scale:0.96}} onClick={goPrevOrExit} style={{background:`${pal.warm}14`,border:`1.5px solid ${pal.warm}50`,borderRadius:12,padding:"0.5rem 1rem",color:pal.ink,fontSize:"0.93rem",fontWeight:600,fontFamily:"'DM Mono',monospace",letterSpacing:"0.08em",textTransform:"uppercase",cursor:"pointer",minHeight:40,display:"flex",alignItems:"center",gap:"0.4rem",boxShadow:`0 2px 8px ${pal.warm}14`}}><span aria-hidden="true">←</span> Previous</motion.button>{/* NOTHING BETWEEN THE TWO. There was a progress bar here, and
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
    {/* Every slide the reader has ever reached stays mounted here
        permanently, with display:none when it is not the current one, instead
        of being swapped for a fresh instance on every navigation, so Previous
        genuinely returns to exactly how that slide was left. Framer Motion
        still plays each slide's enter animation, but only the ONE time it
        first mounts: flipping `display` on an already-mounted node never
        re-triggers the initial-to-animate transition, so a revisit shows
        instantly, mid-progress, with no replayed intro and no replayed
        narration. */}
    <div style={{position:"relative",maxWidth:720,margin:"0 auto"}}>
      {slides.map((s,i)=>{
        if(!visited.has(i) && i!==slide) return null
        return (
          <div key={i} style={{display:i===slide?"block":"none"}}>
            <motion.div
              initial={{opacity:0,y:24,scale:0.98}}
              animate={{opacity:1,y:0,scale:1}}
              transition={{duration:0.32,ease:[0.25,0.46,0.45,0.94]}}
              className="kaus-slidepad" style={{background:pal.card,borderRight: `1px solid ${pal.bdr}`, borderBottom: `1px solid ${pal.bdr}`, borderLeft: `1px solid ${pal.bdr}`,
                borderTop:`3px solid ${s.accent}`,borderRadius:16,
                padding:"2.2rem clamp(1.15rem, 4.8vw, 2.4rem)",
                boxShadow:darkMode?"0 8px 48px rgba(0,0,0,0.5)":"0 8px 48px rgba(0,0,0,0.08)"}}>
              <SlideScope id={"m8s"+i}>{s.content({next:goNext,onGoToPractice:goToPractice,onComplete,dark:darkMode})}</SlideScope>
              <SlideAside n={8} i={i} dark={darkMode} />
            </motion.div>
          </div>
        )
      })}
    </div>
  </div>
}
