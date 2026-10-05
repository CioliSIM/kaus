import { useState, useEffect, useRef } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { coachSay } from "./CoachOverlay"
import { useSounds } from "./useSounds"

// ── The geometric playground for completing the square ──────────────
// This is a foundation rather than a warm-up before the "real" exercise:
// understanding comes from playing with the concept from different
// physical angles, the way an athlete internalizes a move by trying it
// slow, trying it mirrored, trying it from memory, not by repeating the
// identical rep over and over. Two phases, two different physical
// relationships to the same idea (why (b/2)² closes the square):
//
//  1. BUILD: a Cuisenaire-rods-style fitting puzzle. A tray of pieces,
//     each labeled with its real dimensions (x·x, b/2·x, x·b/2, and
//     the missing b/2·b/2 piece), plus one deliberately wrong piece.
//     Drag pieces into the empty outline of the square; a correct
//     piece snaps into place, a wrong one does not fit anywhere.
//     The discovery (there is a hole) and its measurement (it is
//     exactly (b/2)²) happen in the same physical act of finding and
//     placing the last piece.
//  2. PREDICT: given a new b, guess the hole's size on a number line
//     BEFORE checking, using the intuition just built.
//
// No phase ever asks a question with a typed or chosen numeric answer.
// The number is always named AFTER the gesture confirms it, never before.

// ── PuzzlePhase: a Cuisenaire-rods-style fitting puzzle ─────────────
// A tray of labeled pieces, each one stamped with its real dimensions
// (x·x, b/2·x, x·b/2, and the missing piece b/2·b/2), plus one
// deliberately wrong piece whose label matches no empty slot. The student
// drags pieces freely from the tray into the empty outline of the completed
// square. A correct piece snaps into place and grows to fill its slot; a
// wrong piece fits nowhere and springs back to the tray. The discovery
// (there is a hole) and its measurement (the hole is exactly (b/2)²) happen
// in the same physical act of finding and placing the last piece, so
// neither of them has to be told.
function PuzzlePhase({ dark, b, onDone }) {
  const TRAY_START = { square:{x:230,y:6}, vstrip:{x:300,y:6}, hstrip:{x:230,y:78}, gap:{x:300,y:78}, wrong:{x:230,y:148} }
  const sounds = useSounds()
  const pal = dark
    ? { ink:"#e8e0d4", ink2:"#9e9080" }
    : { ink:"#1a1814", ink2:"#4a4540" }
  const svgRef = useRef(null)
  const halfB = b / 2
  const [placed, setPlaced] = useState({}) // { pieceId: true }
  const [dragId, setDragId] = useState(null)
  const [positions, setPositions] = useState(TRAY_START)
  const dragOffset = useRef({ x: 0, y: 0 })
  const spokeWrongOnce = useRef(false)
  // A mirror of `placed` that is safe to read from the pointerup handler.
  // See the note on the drop below: firing the celebration from inside a
  // setState updater runs it during render, where nothing is allowed to
  // update another component.
  const placedRef = useRef({})

  useEffect(() => { placedRef.current = placed }, [placed])

  // Outline geometry (the empty square, x by x, plus the two strips).
  // Generous acceptance zones, well beyond the visible outline, so a
  // slightly imprecise drop still reads as a correct intent.
  const real = {
    square: { x: 25, y: 12, w: 130, h: 130 },
    vstrip: { x: 159, y: 12, w: 32, h: 130 },
    hstrip: { x: 25, y: 146, w: 130, h: 32 },
    gap:    { x: 159, y: 146, w: 32, h: 32 },
  }
  const zone = {
    square: { x: 0,   y: 0,  w: 200, h: 168 },
    vstrip: { x: 130, y: 0,  w: 110, h: 168 },
    hstrip: { x: 0,   y: 100, w: 200, h: 108 },
    gap:    { x: 130, y: 100, w: 110, h: 108 },
  }

  const pieceSize = { square: 50, vstrip: { w: 13.8, h: 56 }, hstrip: { w: 56, h: 13.8 }, gap: 14, wrong: { w: 56, h: 13.8 } }

  function overlaps(px, py, pw, ph, zx, zy, zw, zh) {
    return px < zx + zw && px + pw > zx && py < zy + zh && py + ph > zy
  }

  function handlePointerDown(id, e) {
    if (placed[id]) return
    setDragId(id)
    const svgEl = svgRef.current
    const pt = svgEl.createSVGPoint()
    pt.x = e.clientX; pt.y = e.clientY
    const p = pt.matrixTransform(svgEl.getScreenCTM().inverse())
    dragOffset.current = { x: p.x - positions[id].x, y: p.y - positions[id].y }
  }

  const positionsRef = useRef(TRAY_START)
  useEffect(() => { positionsRef.current = positions }, [positions])

  useEffect(() => {
    if (!dragId) return
    function onMove(e) {
      const svgEl = svgRef.current
      if (!svgEl) return
      const pt = svgEl.createSVGPoint()
      pt.x = e.clientX; pt.y = e.clientY
      const p = pt.matrixTransform(svgEl.getScreenCTM().inverse())
      setPositions(prev => ({ ...prev, [dragId]: { x: p.x - dragOffset.current.x, y: p.y - dragOffset.current.y } }))
    }
    function onUp() {
      const id = dragId
      setDragId(null)
      const pos = positionsRef.current[id]
      const size = id === "vstrip" ? pieceSize.vstrip : id === "hstrip" ? pieceSize.hstrip
                 : id === "wrong" ? pieceSize.wrong : { w: pieceSize[id], h: pieceSize[id] }
      const targetZone = id === "wrong" ? null : zone[id]

      if (targetZone && overlaps(pos.x, pos.y, size.w, size.h, targetZone.x, targetZone.y, targetZone.w, targetZone.h)) {
        setPositions(prev => ({ ...prev, [id]: { x: real[id].x, y: real[id].y } }))
        sounds.correct()
        // `coachSay` must not live inside this updater. React runs updaters
        // during render, so the celebration would set state on CoachOverlay
        // from inside another component's render pass ("Cannot update a
        // component while rendering a different component"), and React may
        // replay an updater, so it could also fire twice. The decision is
        // made here, in the event, where side effects belong.
        const nextPlaced = { ...placedRef.current, [id]: true }
        placedRef.current = nextPlaced
        setPlaced(nextPlaced)
        if (Object.keys(nextPlaced).length === 4) {
          coachSay("celebrate", `All four pieces in. The hole you just filled was (${b}/2)² = ${halfB * halfB}. Every time, no exceptions.`)
        }
      } else {
        // bounce back to tray
        setPositions(prev => ({ ...prev, [id]: TRAY_START[id] }))
        if (id === "wrong" && !spokeWrongOnce.current) {
          spokeWrongOnce.current = true}
      }
    }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    return () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
    }
  }, [dragId])

  const allPlaced = Object.keys(placed).length === 4

  function Piece({ id, w, h, fill, stroke, label, labelColor, rotateLabel }) {
    const pos = positions[id]
    const isPlaced = placed[id]
    return (
      <g transform={`translate(${pos.x},${pos.y})`}
        style={{ cursor: isPlaced ? "default" : "grab", touchAction:"none" }}
        onPointerDown={e => handlePointerDown(id, e)}>
        <rect width={w} height={h} fill={fill} stroke={stroke} strokeWidth="1.5" rx="2"/>
        <text x={w/2} y={h/2+4} textAnchor="middle" fontSize={Math.min(11, w/4.2, h/2.2)}
          fill={labelColor} fontFamily="'DM Mono',monospace"
          transform={rotateLabel ? `rotate(90,${w/2},${h/2})` : undefined}>
          {label}
        </text>
      </g>
    )
  }

  return (
    <div>
      <div style={{ textAlign:"center", fontSize:"1.02rem", color:pal.ink2, marginBottom:"0.6rem", letterSpacing:"0.01em", lineHeight:1.55 }}>
        x² + {b}x = (x² area) + (two strips of bx/2). The missing piece below is what "completing the square" adds
      </div>
      <div style={{ textAlign:"center", fontSize:"1.15rem", fontWeight:600, color:pal.ink, marginBottom:"1.1rem", minHeight:"1.4em", lineHeight:1.6 }}>
        {allPlaced
          ? `Every piece found its place. The last one (labeled ${halfB}·${halfB}) was the missing piece all along.`
          : Object.keys(placed).length === 0
            ? "Match each labeled piece to the slot with the same shape and size."
            : `${Object.keys(placed).length} of 4 placed. Keep going.`}
      </div>
      {/* The hit-testing math below is all in SVG user-space (pointer
          coords go through getScreenCTM().inverse()), so it is completely
          unaffected by how big the SVG actually renders on screen. Raising
          this maxWidth cap makes every piece, label and gap visibly bigger
          for free, without touching a single coordinate or zone. */}
      <div style={{ display:"flex", justifyContent:"center" }}>
        <svg ref={svgRef} viewBox="0 0 360 200" width="100%" style={{ maxWidth:540 }}>
          {/* empty outline of the completed square */}
          <rect x={real.square.x} y={real.square.y} width={real.square.w} height={real.square.h}
            fill="none" stroke={pal.ink2} strokeWidth="1.3" strokeDasharray="4,3" opacity={placed.square?0:0.6}/>
          <rect x={real.vstrip.x} y={real.vstrip.y} width={real.vstrip.w} height={real.vstrip.h}
            fill="none" stroke={pal.ink2} strokeWidth="1.3" strokeDasharray="4,3" opacity={placed.vstrip?0:0.6}/>
          <rect x={real.hstrip.x} y={real.hstrip.y} width={real.hstrip.w} height={real.hstrip.h}
            fill="none" stroke={pal.ink2} strokeWidth="1.3" strokeDasharray="4,3" opacity={placed.hstrip?0:0.6}/>
          <rect x={real.gap.x} y={real.gap.y} width={real.gap.w} height={real.gap.h}
            fill="none" stroke="#A32D2D" strokeWidth="1.3" strokeDasharray="3,2" opacity={placed.gap?0:0.8}/>

          {!placed.square && <Piece id="square" w={50} h={50} fill={dark?"#3C3489":"#CECBF6"} stroke="#534AB7" label={`x·x`} labelColor={dark?"#EEEDFE":"#3C3489"}/>}
          {placed.square && (
            <g transform={`translate(${real.square.x},${real.square.y})`}>
              <rect width={real.square.w} height={real.square.h} fill={dark?"#3C3489":"#CECBF6"} stroke="#534AB7" strokeWidth="1.5"/>
              <text x={real.square.w/2} y={real.square.h/2+6} textAnchor="middle" fontSize="18" fill={dark?"#EEEDFE":"#3C3489"} fontFamily="'Fraunces',serif">x²</text>
            </g>
          )}
          {!placed.vstrip && <Piece id="vstrip" w={pieceSize.vstrip.w} h={pieceSize.vstrip.h} fill={dark?"#0F6E56":"#9FE1CB"} stroke="#0F6E56" label={`${halfB}·x`} labelColor={dark?"#E1F5EE":"#085041"} rotateLabel/>}
          {placed.vstrip && (
            <g transform={`translate(${real.vstrip.x},${real.vstrip.y})`}>
              <rect width={real.vstrip.w} height={real.vstrip.h} fill={dark?"#0F6E56":"#9FE1CB"} stroke="#0F6E56" strokeWidth="1.5"/>
              <text x={real.vstrip.w/2} y={real.vstrip.h/2+4} textAnchor="middle" fontSize="11" fill={dark?"#E1F5EE":"#085041"}>{halfB}x</text>
            </g>
          )}
          {!placed.hstrip && <Piece id="hstrip" w={pieceSize.hstrip.w} h={pieceSize.hstrip.h} fill={dark?"#0F6E56":"#9FE1CB"} stroke="#0F6E56" label={`x·${halfB}`} labelColor={dark?"#E1F5EE":"#085041"}/>}
          {placed.hstrip && (
            <g transform={`translate(${real.hstrip.x},${real.hstrip.y})`}>
              <rect width={real.hstrip.w} height={real.hstrip.h} fill={dark?"#0F6E56":"#9FE1CB"} stroke="#0F6E56" strokeWidth="1.5"/>
              <text x={real.hstrip.w/2} y={real.hstrip.h/2+4} textAnchor="middle" fontSize="11" fill={dark?"#E1F5EE":"#085041"}>{halfB}x</text>
            </g>
          )}
          {!placed.gap && <Piece id="gap" w={14} h={14} fill={dark?"#854F0B":"#FAC775"} stroke="#BA7517" label={`${halfB}·${halfB}`} labelColor={dark?"#FAEEDA":"#633806"}/>}
          {placed.gap && (
            <g transform={`translate(${real.gap.x},${real.gap.y})`}>
              <rect width={real.gap.w} height={real.gap.h} fill={dark?"#854F0B":"#FAC775"} stroke="#BA7517" strokeWidth="1.5"/>
              <text x={real.gap.w/2} y={real.gap.h/2+4} textAnchor="middle" fontSize="10" fill={dark?"#FAEEDA":"#633806"}>{halfB*halfB}</text>
            </g>
          )}
          {!placed.wrong && <Piece id="wrong" w={pieceSize.wrong.w} h={pieceSize.wrong.h} fill={dark?"#712B13":"#F0997B"} stroke="#D85A30" label={`x·${b+1}`} labelColor={dark?"#FAECE7":"#712B13"}/>}
        </svg>
      </div>
      <AnimatePresence>
        {allPlaced && (
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} style={{ textAlign:"center", marginTop:"1rem" }}>
            <motion.button whileHover={{ scale: 1.04, y: -1 }} whileTap={{ scale: 0.96 }}
              onClick={onDone}
              style={{ background:"none", border:`1.5px solid ${dark?"#d4703a":"#c8602a"}`, borderRadius:9,
                       padding:"0.6rem 1.3rem", color: dark?"#d4703a":"#c8602a", fontWeight:700, cursor:"pointer" }}>
              Try predicting it next →
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// A horizontal drag gauge, replacing a plain <input type="range"> so the
// "guess the area" gesture is a real drag-and-feel interaction, not a
// generic browser slider. The track itself is the drag surface (like the
// track-based challenges elsewhere), with a live fill and a puck.
//
// It is a numbered line: ticks every 10, a readable scale under them, the
// value riding on the puck where the finger already is, and the true answer
// appearing as a second marker on the SAME line once the guess is locked
// in, with the distance between the two drawn between them. A bare bar with
// only its end values labelled turns aiming at a number into eyeballing a
// fraction of a rectangle, which is a puzzle about the widget rather than
// about the maths. The guess stops being a form field and becomes a
// measurement that can be watched getting better.
function DragGauge({ dark, value, onChange, disabled, min=0, max=60, truth=null, showTruth=false }) {
  const trackRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  const pal = dark
    ? { bdr:"#3a342c", trk:"#1c1812", lab:"#9e9080", tick:"#5f574c" }
    : { bdr:"#ddd5c8", trk:"#f2ede4", lab:"#6b6258", tick:"#b5aca1" }
  const accent = dark ? "#d4703a" : "#c8602a"
  const truthCol = dark ? "#4a8070" : "#2d5a4e"

  function valAt(clientX) {
    const rect = trackRef.current.getBoundingClientRect()
    const t = Math.min(1, Math.max(0, (clientX-rect.left)/rect.width))
    return Math.round(min + t*(max-min))
  }
  function down(e) {
    if (disabled) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
    onChange(valAt(e.clientX))
  }
  function move(e) { if (dragging && !disabled) onChange(valAt(e.clientX)) }
  function up() { setDragging(false) }

  const pos = v => (v-min)/(max-min)*100
  const pct = pos(value)
  const tPct = truth === null ? null : pos(truth)
  const ticks = []
  for (let v = min; v <= max; v += 10) ticks.push(v)

  return (
    <div style={{ userSelect:"none" }}>
      <div ref={trackRef} onPointerDown={down} onPointerMove={move} onPointerUp={up}
        style={{ position:"relative", height:66, borderRadius:16, touchAction:"none",
          background:pal.trk, border:`2px solid ${disabled?pal.bdr:accent+"55"}`,
          cursor:disabled?"default":"grab" }}>

        {/* the scale itself */}
        {ticks.map(v => (
          <div key={v} aria-hidden="true" style={{ position:"absolute", left:`${pos(v)}%`, top:0, bottom:0,
            width:1, background:pal.tick, opacity:v===min||v===max?0:0.55 }}/>
        ))}

        <div style={{ position:"absolute", left:0, top:0, bottom:0, width:`${pct}%`,
          borderRadius:"14px 0 0 14px",
          background:dark?"rgba(212,112,58,0.22)":"rgba(200,96,42,0.16)" }}/>

        {/* how far off the guess was, drawn as the gap it is */}
        {showTruth && tPct !== null && (
          <div style={{ position:"absolute", top:"50%", height:6, transform:"translateY(-50%)",
            left:`${Math.min(pct,tPct)}%`, width:`${Math.abs(tPct-pct)}%`,
            background:`repeating-linear-gradient(90deg, ${truthCol}, ${truthCol} 5px, transparent 5px, transparent 10px)`,
            opacity:0.75, borderRadius:3 }}/>
        )}

        {showTruth && tPct !== null && (
          <motion.div initial={{ opacity:0, scale:0.7 }} animate={{ opacity:1, scale:1 }}
            transition={{ type:"spring", stiffness:340, damping:18 }}
            style={{ position:"absolute", left:`${tPct}%`, top:0, bottom:0, width:4,
              transform:"translateX(-50%)", background:truthCol, borderRadius:2 }}/>
        )}

        <motion.div animate={{ left:`${pct}%` }} transition={dragging?{duration:0}:{type:"spring",stiffness:420}}
          style={{ position:"absolute", top:"50%", minWidth:52, height:44, borderRadius:22,
            display:"flex", alignItems:"center", justifyContent:"center",
            background:accent, border:"3px solid #fff", boxShadow:"0 4px 14px rgba(0,0,0,0.3)",
            transform:"translate(-50%,-50%)", pointerEvents:"none",
            fontFamily:"'DM Mono',monospace", fontSize:"1.3rem", fontWeight:800, color:"#fff" }}>
          {value}
        </motion.div>
      </div>

      <div style={{ position:"relative", height:22, marginTop:"0.3rem" }}>
        {ticks.map(v => (
          <span key={v} style={{ position:"absolute", left:`${pos(v)}%`, transform:"translateX(-50%)",
            fontFamily:"'DM Mono',monospace", fontSize:"1rem", fontWeight:700, color:pal.lab }}>{v}</span>
        ))}
      </div>
    </div>
  )
}

function PredictPhase({ dark, onDone }) {
  const ROUNDS = [10, 8, 14] // fresh b values, none repeating the build b=6
  const [round, setRound] = useState(0)
  const [guess, setGuess] = useState(50) // position on the number line, 0-100
  const [locked, setLocked] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [history, setHistory] = useState([]) // one row per completed round
  const sounds = useSounds()
  const pal = dark
    ? { ink:"#e8e0d4", ink2:"#9e9080", bdr:"#2a2620" }
    : { ink:"#1a1814", ink2:"#4a4540", bdr:"#ddd5c8" }

  const b = ROUNDS[round]
  const halfB = b / 2
  const actualGap = halfB * halfB
  // Map the 0-100 slider to a 0-60 area-guess range, wide enough to
  // comfortably cover every round's possible gap with margin.
  const guessedArea = Math.round((guess / 100) * 60)
  const isLastRound = round === ROUNDS.length - 1

  useEffect(() => {
    const lines = [
      `New number, b=${b}. Before you check anything, what's your gut say the hole will be?`,
      `Round two. Same question, different b. Let's see if that feel from before carries over.`,
      `Last one. Trust whatever instinct you've built in the last two tries.`,
    ]
    coachSay("thinking", lines[round] || lines[0])
  }, [round])

  function lockIn() {
    setLocked(true)
    setTimeout(() => {
      setRevealed(true)
      const close = Math.abs(guessedArea - actualGap) <= 4
      close ? sounds.correct() : sounds.wrong()
      setHistory(prev => [...prev, { b, guessedArea, actualGap, close }])
      coachSay(close ? "correct" : "wrong",
        close
          ? `Close. Your sense for this is forming.`
          : `Off by ${Math.abs(guessedArea - actualGap)} this time. That's fine, the gap closes fast with more reps.`)
    }, 500)
  }

  function nextRound() {
    if (isLastRound) { onDone?.() ; return }
    setRound(r => r + 1)
    setGuess(50)
    setLocked(false)
    setRevealed(false)
  }

  return (
    <div>
      <div style={{ display:"flex", justifyContent:"center", gap:"0.3rem", marginBottom:"0.8rem" }}>
        {ROUNDS.map((_, i) => (
          <div key={i} style={{
            width: 22, height: 5, borderRadius: 3,
            background: i < history.length
              ? (history[i].close ? (dark?"#4a8070":"#2d5a4e") : (dark?"#d4703a":"#c8602a"))
              : i === round ? (dark?"#d4703a":"#c8602a") : pal.bdr,
            opacity: i === round && !history[i] ? 1 : i < history.length ? 1 : 0.4,
          }}/>
        ))}
      </div>

      {/* The round number, the expression and the instruction are three
          separate facts, ordered and sized by importance. Run together as
          one small grey sentence they bury the only one that has to be
          read, which expression is being judged. */}
      <div style={{ textAlign:"center", marginBottom:"1.1rem" }}>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.8rem", fontWeight:800,
          letterSpacing:"0.14em", textTransform:"uppercase", color:pal.ink2, marginBottom:"0.5rem" }}>
          Round {round+1} of {ROUNDS.length}
        </div>
        <div style={{ fontFamily:"'Fraunces',serif", fontSize:"clamp(2rem, 8vw, 2.7rem)",
          fontWeight:800, color:pal.ink, lineHeight:1.1, letterSpacing:"-0.02em" }}>
          x² + {b}x
        </div>
        <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.42rem", fontWeight:700,
          color:pal.ink, lineHeight:1.4, marginTop:"0.7rem" }}>
          {!locked
            ? "How big is the corner square that completes it?"
            : revealed
              ? <>It was <span style={{ fontFamily:"'DM Mono',monospace", color:dark?"#4a8070":"#2d5a4e" }}>({b}/2)² = {actualGap}</span></>
              : "Locking it in…"}
        </div>
        {!locked && (
          <div style={{ fontSize:"1.12rem", color:pal.ink2, lineHeight:1.6, marginTop:"0.35rem" }}>
            Drag the marker to your answer. Feel for it, do not calculate.
          </div>
        )}
      </div>

      <div style={{ padding:"0 0.3rem" }}>
        <DragGauge dark={dark} value={guessedArea} onChange={v=>setGuess(v/60*100)}
          disabled={locked} min={0} max={60} truth={actualGap} showTruth={revealed}/>
      </div>

      {revealed && (
        <div style={{ display:"flex", justifyContent:"center", gap:"1.4rem", margin:"0.9rem 0 0.2rem",
          fontFamily:"'DM Mono',monospace", fontSize:"1.05rem", fontWeight:700 }}>
          <span style={{ color:dark?"#d4703a":"#c8602a" }}>you said {guessedArea}</span>
          <span style={{ color:dark?"#4a8070":"#2d5a4e" }}>actual {actualGap}</span>
        </div>
      )}

      {!locked ? (
        <div style={{ textAlign:"center", marginTop:"1rem" }}>
          <motion.button whileHover={{ scale: 1.04, y: -1 }} whileTap={{ scale: 0.96 }}
            onClick={lockIn}
            style={{ background: dark?"#d4703a":"#c8602a", border:"none", borderRadius:11,
                     padding:"0.85rem 1.8rem", color:"#fff", fontWeight:800, cursor:"pointer",
                     fontSize:"1.12rem", letterSpacing:"0.01em",
                     boxShadow:`0 6px 18px ${dark?"rgba(212,112,58,0.35)":"rgba(200,96,42,0.3)"}` }}>
            Lock it in
          </motion.button>
        </div>
      ) : (
        <AnimatePresence>
          {revealed && (
            <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
              <div style={{ textAlign:"center", marginBottom:"0.8rem" }}>
                <div style={{ fontSize:"1.18rem", lineHeight:1.6, fontWeight:600, color: Math.abs(guessedArea-actualGap)<=4 ? (dark?"#4a8070":"#2d5a4e") : pal.ink2 }}>
                  {Math.abs(guessedArea-actualGap)<=4
                    ? "Close. Your sense for this is forming."
                    : `Off this time by ${Math.abs(guessedArea-actualGap)}. That gap will close fast with a bit more of this.`}
                </div>
              </div>
              <div style={{ textAlign:"center" }}>
                <motion.button whileHover={{ scale: 1.04, y: -1 }} whileTap={{ scale: 0.96 }}
                  onClick={nextRound}
                  style={{ background:"none", border:`2px solid ${dark?"#d4703a":"#c8602a"}`, borderRadius:11,
                           padding:"0.75rem 1.6rem", color: dark?"#d4703a":"#c8602a", fontWeight:800,
                           cursor:"pointer", fontSize:"1.1rem" }}>
                  {isLastRound ? "Continue →" : "Next round →"}
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  )
}

export default function SquarePlayground({ dark, onComplete }) {
  const [phase, setPhase] = useState(0) // 0 puzzle, 1 predict, 2 done
  const pal = dark
    ? { ink:"#e8e0d4", ink2:"#9e9080" }
    : { ink:"#1a1814", ink2:"#4a4540" }

  const PHASES = ["build", "predict"]
  const b1 = 6  // used in the build puzzle

  return (
    <div style={{ margin:"1rem 0" }}>
      <div style={{ display:"flex", gap:"0.4rem", justifyContent:"center", marginBottom:"1rem" }}>
        {PHASES.map((p, i) => (
          <div key={p} style={{
            width: i===phase ? 20 : 7, height:7, borderRadius:4,
            background: i < phase ? (dark?"#4a8070":"#2d5a4e") : i===phase ? (dark?"#d4703a":"#c8602a") : (dark?"#2a2620":"#ddd5c8"),
            transition:"all 0.25s",
          }}/>
        ))}
      </div>

      {phase === 0 && (
        <div style={{ textAlign:"center", marginBottom:"0.7rem" }}>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.4rem", color:pal.ink, fontWeight:600 }}>
            x² + {b1}x
          </div>
        </div>
      )}

      <AnimatePresence mode="wait">
        {phase === 0 && (
          <motion.div key="build" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}>
            <PuzzlePhase dark={dark} b={b1} onDone={() => setPhase(1)}/>
          </motion.div>
        )}
        {phase === 1 && (
          <motion.div key="predict" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}>
            <PredictPhase dark={dark} onDone={() => { setPhase(2); onComplete?.() }}/>
          </motion.div>
        )}
        {phase === 2 && (
          <motion.div key="done" initial={{opacity:0}} animate={{opacity:1}}
            style={{ textAlign:"center", padding:"1rem 0", fontSize:"1.05rem", color:pal.ink2, lineHeight:1.6 }}>
            You've felt this from two angles now: built it piece by piece, and predicted it.
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
