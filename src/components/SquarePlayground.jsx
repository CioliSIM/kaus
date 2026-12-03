import { useState, useEffect, useRef } from "react"
import { L } from "./lang"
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

// ── PuzzlePhase: an area model you assemble with your hands ─────────
// x² + bx, drawn as the area it is: one x-by-x square and two strips of
// x by b/2. Laid out that way the four pieces do not make a rectangle,
// they make a square with one corner missing, and the missing corner is
// (b/2)². The discovery and its measurement happen in the same act of
// finding where the last piece goes, so neither has to be told.
//
// EVERY PIECE IS DRAWN AT ITS TRUE SIZE. The tray used to hold shrunken
// copies at 38% while the instruction said to match each piece "to the
// slot with the same shape and size", which was not true of anything on
// screen: the x² piece was a third of its slot and the (b/2)² piece was a
// fourteen-pixel dot with a three-pixel label inside it. Pieces and slots
// are now the same size, so the match is something the eye can make, the
// labels are legible, and the one piece that fits nowhere is x by b, the
// whole of b rather than half of it, drawn visibly too fat for the slot.
// That is the actual mistake it stands for.
function PuzzlePhase({ dark, b, onDone, onProgress }) {
  const sounds = useSounds()
  const pal = dark
    ? { ink:"#e8e0d4", ink2:"#9e9080", bdr:"#2a2620", board:"#15120e", tray:"#131110" }
    : { ink:"#1a1814", ink2:"#4a4540", bdr:"#ddd5c8", board:"#f4efe6", tray:"#f7f3ec" }
  // The chapter's own palette. These were a purple, a mint, an amber and a
  // salmon that belong to no other screen in the app.
  const C = dark ? {
    sq:  { fill:"#1e3c34", stroke:"#4a8070", ink:"#cfe0d9" },
    st:  { fill:"#3a3017", stroke:"#b89848", ink:"#f0e3c4" },
    gp:  { fill:"#45220f", stroke:"#d4703a", ink:"#f6d9c6" },
    bad: { fill:"#262320", stroke:"#6b6258", ink:"#b8ada0" },
  } : {
    sq:  { fill:"#cfe0d9", stroke:"#2d5a4e", ink:"#1d3e35" },
    st:  { fill:"#f0e3c4", stroke:"#a8893e", ink:"#55441a" },
    gp:  { fill:"#f6d9c6", stroke:"#c8602a", ink:"#7a3a15" },
    bad: { fill:"#e9e3d8", stroke:"#8d8478", ink:"#43403a" },
  }
  const svgRef = useRef(null)
  const halfB = b / 2
  const SIDE = 130                 // x, in user units
  const STRIP = 32                 // b/2, in user units
  const U = STRIP / halfB          // one unit of b
  const [placed, setPlaced] = useState({}) // { pieceId: true }
  const [dragId, setDragId] = useState(null)
  const dragOffset = useRef({ x: 0, y: 0 })
  const spokeWrongOnce = useRef(false)
  // A mirror of `placed` that is safe to read from the pointerup handler.
  // See the note on the drop below: firing the celebration from inside a
  // setState updater runs it during render, where nothing is allowed to
  // update another component.
  const placedRef = useRef({})

  // Outline geometry (the empty square, x by x, plus the two strips), and
  // the tray beside it, where every piece starts at the size of the slot it
  // belongs to. The one that belongs nowhere is x by b: the same length as a
  // strip and twice its width, so it can be seen not to fit.
  const real = {
    square: { x: 25,  y: 12,  w: SIDE,  h: SIDE  },
    vstrip: { x: 159, y: 12,  w: STRIP, h: SIDE  },
    hstrip: { x: 25,  y: 146, w: SIDE,  h: STRIP },
    gap:    { x: 159, y: 146, w: STRIP, h: STRIP },
  }
  const pieceSize = {
    square: { w: SIDE,  h: SIDE  },
    vstrip: { w: STRIP, h: SIDE  },
    hstrip: { w: SIDE,  h: STRIP },
    gap:    { w: STRIP, h: STRIP },
    wrong:  { w: SIDE,  h: Math.round(b * U) },
  }
  const TRAY_START = {
    square: { x: 232, y: 10  }, vstrip: { x: 372, y: 10  },
    hstrip: { x: 232, y: 152 }, gap:    { x: 372, y: 152 },
    wrong:  { x: 232, y: 196 },
  }
  const [positions, setPositions] = useState(TRAY_START)
  // Generous acceptance zones, well beyond the visible outline, so a
  // slightly imprecise drop still reads as a correct intent. Every zone
  // ends before x = 240, and the tray begins at x = 232 with pieces that
  // run rightward, so nothing starts life already inside its own target.
  const zone = {
    square: { x: 0,   y: 0,   w: 200, h: 168 },
    vstrip: { x: 130, y: 0,   w: 110, h: 168 },
    hstrip: { x: 0,   y: 100, w: 200, h: 108 },
    gap:    { x: 130, y: 100, w: 110, h: 108 },
  }

  useEffect(() => { placedRef.current = placed }, [placed])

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
      const size = pieceSize[id]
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
        onProgress?.(Object.keys(nextPlaced).length)
        if (Object.keys(nextPlaced).length === 4) {
          coachSay("celebrate", L("All four pieces in. The hole you just filled is half the middle coefficient, squared. Every time, no exceptions.", "Tutti e quattro i pezzi a posto. Il buco che hai appena riempito è metà del coefficiente centrale, al quadrato. Ogni volta, senza eccezioni."))
        }
      } else {
        // bounce back to tray
        setPositions(prev => ({ ...prev, [id]: TRAY_START[id] }))
        if (id === "wrong" && !spokeWrongOnce.current) {
          spokeWrongOnce.current = true
          // The decoy is the misconception drawn to scale, so say which one
          // it is rather than only that it did not fit.
          coachSay("challenge", L("That strip is x by the whole of the middle coefficient. The two that fit are x by half of it.", "Quella striscia è x per tutto il coefficiente centrale. Le due che entrano sono x per la sua metà."))
        }
      }
    }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    return () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
    }
  }, [dragId])

  const nPlaced = Object.keys(placed).length
  const allPlaced = nPlaced === 4

  function Piece({ id, fill, stroke, label, labelColor, fontSize, rotateLabel }) {
    const pos = positions[id]
    const { w, h } = pieceSize[id]
    const lifted = dragId === id
    return (
      <g transform={`translate(${pos.x},${pos.y})`}
        style={{ cursor: lifted ? "grabbing" : "grab", touchAction:"none" }}
        onPointerDown={e => handlePointerDown(id, e)}>
        {/* A thumb is wider than the (b/2)² piece. The two narrow pieces get
            an invisible margin to grab by, sized so it still clears its
            neighbours in the tray. */}
        {(w < 40 || h < 40) && (
          <rect x={-9} y={-9} width={w + 18} height={h + 18} fill="transparent"/>
        )}
        <rect width={w} height={h} fill={fill} stroke={stroke} strokeWidth="2" rx="3"
          style={{ filter: lifted ? "drop-shadow(0 4px 8px rgba(0,0,0,0.35))" : "none" }}/>
        <text x={w/2} y={h/2 + fontSize*0.36} textAnchor="middle" fontSize={fontSize}
          fill={labelColor} fontFamily="'DM Mono',monospace" fontWeight="700"
          style={{ pointerEvents:"none" }}
          transform={rotateLabel ? `rotate(90,${w/2},${h/2})` : undefined}>
          {label}
        </text>
      </g>
    )
  }

  // A faint ground in the slot's own colour, not an outline alone: four
  // dashed rectangles sharing their edges read as one grid of lines, and
  // the reader has to work out where one slot stops and the next starts.
  function Slot({ id, col, dashed, tint }) {
    const r = real[id]
    if (placed[id]) return null
    return (
      <g>
        <rect x={r.x} y={r.y} width={r.w} height={r.h} rx="3" fill={col} opacity={tint}/>
        <rect x={r.x} y={r.y} width={r.w} height={r.h} rx="3"
          fill="none" stroke={col} strokeWidth="1.6" strokeDasharray={dashed} opacity={0.8}/>
      </g>
    )
  }

  function Filled({ id, c, label, fontSize }) {
    const r = real[id]
    return (
      <g transform={`translate(${r.x},${r.y})`}>
        <rect width={r.w} height={r.h} fill={c.fill} stroke={c.stroke} strokeWidth="2" rx="3"/>
        <text x={r.w/2} y={r.h/2 + fontSize*0.36} textAnchor="middle" fontSize={fontSize}
          fill={c.ink} fontFamily="'Fraunces',serif" fontWeight="700">{label}</text>
      </g>
    )
  }

  return (
    <div>
      {/* ONE SENTENCE OF SETUP AND ONE OF INSTRUCTION. There were five lines
          of stage directions above this picture, counting the two the slide
          prints over it, and between them they said the same thing three
          times and one thing that was not true. */}
      <div style={{ textAlign:"center", fontFamily:"'Fraunces',serif", fontSize:"1.28rem",
        color:pal.ink, fontWeight:600, lineHeight:1.5, marginBottom:"0.35rem" }}>
        {L(<>x² + {b}x drawn as area: one square x by x, and two strips x by {halfB}.</>, <>x² + {b}x disegnato come area: un quadrato x per x, e due strisce x per {halfB}.</>)}
      </div>
      <div style={{ textAlign:"center", fontSize:"1.15rem", color:pal.ink2,
        lineHeight:1.55, marginBottom:"0.9rem" }}>
        {L(<>Lay those three down and a corner stays open. Find what closes it. Every piece is drawn
        at the size of the slot it belongs to, and one piece in the tray belongs nowhere.</>, <>Metti giù questi tre e un angolo resta aperto. Trova cosa lo chiude. Ogni pezzo è disegnato
        della misura del suo posto, e un pezzo nel vassoio non va da nessuna parte.</>)}
      </div>
      <div style={{ textAlign:"center", fontSize:"1.15rem", fontWeight:600, color:pal.ink,
        marginBottom:"0.8rem", minHeight:"1.4em", lineHeight:1.6 }}>
        {allPlaced
          ? L(`That is (x + ${halfB})². Closing the corner took ${halfB} by ${halfB}, which is ${halfB * halfB}.`, `Quello è (x + ${halfB})². Per chiudere l'angolo ci voleva ${halfB} per ${halfB}, cioè ${halfB * halfB}.`)
          : nPlaced === 0
            ? L("Drag each piece onto the slot it fits.", "Trascina ogni pezzo nel posto in cui entra.")
            : L(`${nPlaced} of 4 placed.`, `${nPlaced} su 4 a posto.`)}
      </div>
      {/* The hit-testing math below is all in SVG user-space (pointer
          coords go through getScreenCTM().inverse()), so it is completely
          unaffected by how big the SVG actually renders on screen. Raising
          this maxWidth cap makes every piece, label and gap visibly bigger
          for free, without touching a single coordinate or zone. */}
      <div style={{ display:"flex", justifyContent:"center" }}>
        <svg ref={svgRef} viewBox="0 -24 410 300" width="100%" style={{ maxWidth:620 }}
          role="img"
          aria-label={L(`An area model of x squared plus ${b} x. A dashed board on the left holds four slots: a large square x by x, a tall strip ${halfB} by x, a wide strip x by ${halfB}, and a small empty corner ${halfB} by ${halfB}. A tray on the right holds those four pieces at the same sizes, and one extra strip x by ${b} that fits no slot.`, `Un modello ad area di x al quadrato più ${b} x. Una tavola tratteggiata a sinistra ha quattro posti: un grande quadrato x per x, una striscia alta ${halfB} per x, una striscia larga x per ${halfB}, e un piccolo angolo vuoto ${halfB} per ${halfB}. Un vassoio a destra contiene quei quattro pezzi delle stesse misure, più una striscia x per ${b} che non entra da nessuna parte.`)}>
          {/* the board and the tray, so the two halves of the picture read
              as two different places rather than as pieces scattered about */}
          <rect x={17} y={4} width={182} height={182} rx={8} fill={pal.board} stroke={pal.bdr} strokeWidth="1"/>
          <rect x={224} y={2} width={182} height={266} rx={8} fill={pal.tray} stroke={pal.bdr} strokeWidth="1"/>
          <text x={108} y={-9} textAnchor="middle" fontSize="11.5" letterSpacing="1.4"
            fontFamily="'DM Mono',monospace" fontWeight="700" fill={pal.ink2}>THE BOARD</text>
          <text x={315} y={-9} textAnchor="middle" fontSize="11.5" letterSpacing="1.4"
            fontFamily="'DM Mono',monospace" fontWeight="700" fill={pal.ink2}>THE PIECES</text>

          <Slot id="square" col={C.sq.stroke} dashed="5,4" tint={dark?0.1:0.07}/>
          <Slot id="vstrip" col={C.st.stroke} dashed="5,4" tint={dark?0.12:0.09}/>
          <Slot id="hstrip" col={C.st.stroke} dashed="5,4" tint={dark?0.12:0.09}/>
          <Slot id="gap"    col={C.gp.stroke} dashed="3,3" tint={dark?0.16:0.13}/>
          {!placed.gap && (
            <text x={real.gap.x + STRIP/2} y={real.gap.y + STRIP/2 + 8} textAnchor="middle"
              fontSize="22" fontWeight="700" fontFamily="'Fraunces',serif" fill={C.gp.stroke}>?</text>
          )}

          {placed.square ? <Filled id="square" c={C.sq} label="x²" fontSize={26}/>
            : <Piece id="square" fill={C.sq.fill} stroke={C.sq.stroke} label="x · x" labelColor={C.sq.ink} fontSize={17}/>}
          {placed.vstrip ? <Filled id="vstrip" c={C.st} label={`${halfB}x`} fontSize={15}/>
            : <Piece id="vstrip" fill={C.st.fill} stroke={C.st.stroke} label={`${halfB}·x`} labelColor={C.st.ink} fontSize={13}/>}
          {placed.hstrip ? <Filled id="hstrip" c={C.st} label={`${halfB}x`} fontSize={15}/>
            : <Piece id="hstrip" fill={C.st.fill} stroke={C.st.stroke} label={`x · ${halfB}`} labelColor={C.st.ink} fontSize={14}/>}
          {placed.gap ? <Filled id="gap" c={C.gp} label={`${halfB * halfB}`} fontSize={15}/>
            : <Piece id="gap" fill={C.gp.fill} stroke={C.gp.stroke} label={`${halfB}·${halfB}`} labelColor={C.gp.ink} fontSize={11}/>}
          {!placed.wrong && (
            <Piece id="wrong" fill={C.bad.fill} stroke={C.bad.stroke} label={`x · ${b}`} labelColor={C.bad.ink} fontSize={14}/>
          )}
        </svg>
      </div>
      <AnimatePresence>
        {allPlaced && (
          <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} style={{ textAlign:"center", marginTop:"1rem" }}>
            <motion.button whileHover={{ scale: 1.04, y: -1 }} whileTap={{ scale: 0.96 }}
              onClick={onDone}
              style={{ background:"none", border:`1.5px solid ${dark?"#d4703a":"#c8602a"}`, borderRadius:9,
                       padding:"0.6rem 1.3rem", color: dark?"#d4703a":"#c8602a", fontWeight:700, cursor:"pointer" }}>
              {L("Try predicting it next →", "Adesso prova a prevederlo →")}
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
              translate:"-50%", background:truthCol, borderRadius:2 }}/>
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
      L(`New number, b=${b}. Before you check anything, what’s your gut say the hole will be?`, `Nuovo numero, b=${b}. Prima di controllare qualsiasi cosa, cosa ti dice l'istinto sul buco?`),
      L(`Round two. Same question, different b. Let’s see if that feel from before carries over.`, `Secondo giro. Stessa domanda, b diverso. Vediamo se quella sensazione di prima ti accompagna.`),
      L(`Last one. Trust whatever instinct you’ve built in the last two tries.`, `L'ultimo. Fidati dell'istinto che ti sei costruito nei due tentativi precedenti.`),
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
          ? L(`Close. Your sense for this is forming.`, `Vicino. Il tuo senso per questa cosa si sta formando.`)
          : L(`Off by ${Math.abs(guessedArea - actualGap)} this time. That’s fine, the gap closes fast with more reps.`, `Fuori di ${Math.abs(guessedArea - actualGap)} questa volta. Va bene, la distanza si chiude in fretta con un po' di ripetizioni.`))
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
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.8rem)", fontWeight:800,
          letterSpacing:"0.14em", textTransform:"uppercase", color:pal.ink2, marginBottom:"0.5rem" }}>
          {L(<>Round {round+1} of {ROUNDS.length}</>, <>Giro {round+1} di {ROUNDS.length}</>)}
        </div>
        <div style={{ fontFamily:"'Fraunces',serif", fontSize:"clamp(2rem, 8vw, 2.7rem)",
          fontWeight:800, color:pal.ink, lineHeight:1.1, letterSpacing:"-0.02em" }}>
          x² + {b}x
        </div>
        <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.42rem", fontWeight:700,
          color:pal.ink, lineHeight:1.4, marginTop:"0.7rem" }}>
          {!locked
            ? L("How big is the corner square that completes it?", "Quanto è grande il quadratino d'angolo che lo completa?")
            : revealed
              ? <>{L("It was", "Era")} <span style={{ fontFamily:"'DM Mono',monospace", color:dark?"#4a8070":"#2d5a4e" }}>({b}/2)² = {actualGap}</span></>
              : L("Locking it in…", "Lo blocco…")}
        </div>
        {!locked && (
          <div style={{ fontSize:"1.12rem", color:pal.ink2, lineHeight:1.6, marginTop:"0.35rem" }}>
            {L("Drag the marker to your answer. Feel for it, do not calculate.", "Trascina il segno sulla tua risposta. Vai a sensazione, non calcolare.")}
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
            {L("Lock it in", "Bloccala")}
          </motion.button>
        </div>
      ) : (
        <AnimatePresence>
          {revealed && (
            <motion.div initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}>
              <div style={{ textAlign:"center", marginBottom:"0.8rem" }}>
                <div style={{ fontSize:"1.18rem", lineHeight:1.6, fontWeight:600, color: Math.abs(guessedArea-actualGap)<=4 ? (dark?"#4a8070":"#2d5a4e") : pal.ink2 }}>
                  {Math.abs(guessedArea-actualGap)<=4
                    ? L("Close. Your sense for this is forming.", "Vicino. Il tuo senso per questa cosa si sta formando.")
                    : L(`Off this time by ${Math.abs(guessedArea-actualGap)}. That gap will close fast with a bit more of this.`, `Fuori di ${Math.abs(guessedArea-actualGap)} questa volta. Questa distanza si chiuderà in fretta con un po' di pratica.`)}
                </div>
              </div>
              <div style={{ textAlign:"center" }}>
                <motion.button whileHover={{ scale: 1.04, y: -1 }} whileTap={{ scale: 0.96 }}
                  onClick={nextRound}
                  style={{ background:"none", border:`2px solid ${dark?"#d4703a":"#c8602a"}`, borderRadius:11,
                           padding:"0.75rem 1.6rem", color: dark?"#d4703a":"#c8602a", fontWeight:800,
                           cursor:"pointer", fontSize:"1.1rem" }}>
                  {isLastRound ? L("Continue →", "Continua →") : L("Next round →", "Prossimo giro →")}
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  )
}

export default function SquarePlayground({ dark, onComplete, onProgress }) {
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

      <AnimatePresence mode="wait">
        {phase === 0 && (
          <motion.div key="build" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}>
            <PuzzlePhase dark={dark} b={b1} onProgress={onProgress}
              onDone={() => { onProgress?.(4); setPhase(1) }}/>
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
            {L("You’ve felt this from two angles now: built it piece by piece, and predicted it.", "Adesso l'hai sentito da due lati: l'hai costruito pezzo per pezzo, e l'hai previsto.")}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
