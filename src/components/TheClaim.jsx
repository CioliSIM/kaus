// ── TheClaim.jsx ──────────────────────────────────────────────────────────────
// The surface that puts a belief to work, and the reason it is shaped this
// way. A beautiful simulation of a phenomenon is a thing PhET, Mathigon and
// Desmos have been building with real design teams for fifteen years, and
// competing on that ground leaves unused the one asset nobody else has.
//
// That asset is `useMisconceptions`: 204 named beliefs, 620 tagged
// distractors, and a record of which of them this reader holds. Nothing
// else in this field can name a reader's belief, so nothing else in this
// field can do what happens here.
//
// The shape of it, and every part is deliberate:
//
//   1. The page states the belief as the reader's own, in the reader's
//      voice.
//   2. It says what that belief predicts, BEFORE the reader does anything,
//      so the prediction cannot be fitted to the outcome afterwards.
//   3. The reader commits, by hand, with a gesture. No options. Nobody can
//      be right here by eliminating two of three.
//   4. Reality is then evaluated in the open, one value at a time, with the
//      arithmetic visible. The page never says wrong. It says: at x = 0 you
//      shaded, and 0² − 4 is −4.
//
// That last line is the whole thing. A verdict is an opinion about the
// reader. An evaluation is a fact about a number, and a fact about a number
// is the only thing that can honestly contradict a belief.
import { L as tr, markItalian, isIt } from "./lang"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { getMisconception, ensureBeliefs, onBeliefsLoaded } from "./misconceptions"
import { worldFor } from "./beliefWorld"
import { CLAIMS } from "./claims"
import { getLiveBeliefs } from "./useMisconceptions"
import { useSounds } from "./useSounds"
import { sfxDrag, sfxEdge } from "./sfx"

const SERIF = "'Fraunces',serif"
const MONO = "'DM Mono',monospace"
const W = 760, H = 330
const PAD = 46
const AXIS = 252, BAND = 18, PLOT_TOP = 26, PLOT_BOT = 214

export default function TheClaim({ darkMode, goHome, onOpenFix, beliefId }) {
  const ink = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const ink3 = darkMode ? "#6e655a" : "#857c70"
  const paper = darkMode ? "#141210" : "#ffffff"
  const bg = darkMode ? "#0f0e0c" : "#f9f6f0"
  const bdr = darkMode ? "#2a2620" : "#ddd5c8"
  const sage = darkMode ? "#4e9e7e" : "#2D5A4E"
  const warm = darkMode ? "#d4703a" : "#C8602A"
  const sand = darkMode ? "#c9a227" : "#A8893E"
  const wash = darkMode
    ? `radial-gradient(1100px 460px at 8% -14%, ${warm}2a, transparent 66%),
       radial-gradient(820px 400px at 88% 2%, ${sand}1e, transparent 64%), ${bg}`
    : `radial-gradient(1100px 460px at 8% -14%, ${warm}26, transparent 66%),
       radial-gradient(820px 400px at 88% 2%, ${sand}18, transparent 64%), ${bg}`

  // Which belief is on trial. The reader's own, strongest first, and only
  // one that has a trial written for it. Nothing is invented: if the model
  // holds no belief with a trial, the page says so rather than picking a
  // stranger's.
  const [id, setId] = useState(null)
  useEffect(() => {
    if (beliefId && CLAIMS[beliefId]) { setId(beliefId); return }
    let live = []
    try { live = getLiveBeliefs() } catch {}
    const mine = live.map(b => b.id).find(x => CLAIMS[x])
    setId(mine || null)
  }, [beliefId])

  const claim = id ? CLAIMS[id] : null
  // The sentence arrives with its chapter: see the note in misconceptions.js.
  // `tick` is the redraw once it has, and until then this screen draws what
  // it has always drawn for a belief it does not recognise.
  const [, setBeliefTick] = useState(0)
  useEffect(() => {
    if (!id) return
    let alive = true
    const off = onBeliefsLoaded(() => { if (alive) setBeliefTick(t => t + 1) })
    ensureBeliefs([id]).catch(() => {})
    return () => { alive = false; off() }
  }, [id])
  const belief = id ? getMisconception(id) : null

  // ── the gesture ───────────────────────────────────────────────────────────
  const [bands, setBands] = useState([])      // [[a,b], ...] in x units
  const [drawing, setDrawing] = useState(null)
  const [stage, setStage] = useState("claim") // claim -> shade -> run -> done
  const sounds = useSounds()
  const [probe, setProbe] = useState(null)
  const svgRef = useRef(null)

  const X = useCallback(x => {
    if (!claim) return PAD
    return PAD + ((x - claim.xmin) / (claim.xmax - claim.xmin)) * (W - 2 * PAD)
  }, [claim])
  const invX = useCallback(px => {
    if (!claim) return 0
    return claim.xmin + ((px - PAD) / (W - 2 * PAD)) * (claim.xmax - claim.xmin)
  }, [claim])

  // the curve, scaled to the plot box, with a cap so a rational function
  // cannot flatten everything else into a line
  const curve = useMemo(() => {
    if (!claim) return null
    const pts = []
    let lo = 0, hi = 0
    for (let i = 0; i <= 600; i++) {
      const x = claim.xmin + (i / 600) * (claim.xmax - claim.xmin)
      const v = claim.f(x)
      if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
      pts.push([x, v])
    }
    // A symmetric cap wasted most of the box: x² − 4 runs from −4 to 32, so
    // half the height went to values the curve never takes. The scale is the
    // range the function actually uses, with zero always inside it, and a
    // robust upper end so one vertical asymptote cannot flatten the rest.
    const mags = pts.map(([, v]) => Math.abs(v)).filter(Number.isFinite).sort((p1, p2) => p1 - p2)
    const robust = mags.length ? mags[Math.floor(mags.length * 0.93)] * 1.25 : 10
    const cap = Math.max(2, Math.min(Math.max(Math.abs(lo), Math.abs(hi)), robust))
    const top = Math.max(0.6, Math.min(hi, cap)), bot = Math.min(-0.6, Math.max(lo, -cap))
    const Y = v => PLOT_BOT - ((Math.max(bot, Math.min(top, v)) - bot) / (top - bot)) * (PLOT_BOT - PLOT_TOP)
    const segs = []
    let cur = []
    for (const [x, v] of pts) {
      if (!Number.isFinite(v) || v > top + 1e-9 || v < bot - 1e-9) { if (cur.length > 1) segs.push(cur); cur = []; continue }
      cur.push(`${X(x).toFixed(1)},${Y(v).toFixed(1)}`)
    }
    if (cur.length > 1) segs.push(cur)
    return { Y, cap, d: segs.map(s => "M" + s.join("L")).join(" ") }
  }, [claim, X])

  const svgPoint = e => {
    const r = svgRef.current.getBoundingClientRect()
    return ((e.clientX - r.left) / r.width) * W
  }

  function onDown(e) {
    if (stage !== "shade") return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const x = invX(svgPoint(e))
    setDrawing([x, x])
  }
  function onMove(e) {
    if (!drawing) return
    const x = invX(svgPoint(e))
    setDrawing([drawing[0], x])
  }
  function onUp() {
    if (!drawing) return
    const a = Math.min(drawing[0], drawing[1]), b = Math.max(drawing[0], drawing[1])
    setDrawing(null)
    if (b - a < 0.08) return
    setBands(prev => merge([...prev, [a, b]]))
  }

  // ── the run ───────────────────────────────────────────────────────────────
  const raf = useRef(0)
  function run() {
    setStage("run")
    const start = performance.now()
    const dur = 3400
    // THREE AND A HALF SECONDS OF SILENCE, ON THE ONE SCREEN WHERE THE
    // READER HAS STAKED SOMETHING. The probe walks the line working the
    // expression out at every step, and the whole sweep made no sound at
    // all. It sweeps audibly now: the pitch follows the probe along the
    // line, which is the sound this project already uses for a thing being
    // dragged, so the ear follows the walk. The sweep is rate limited
    // inside sfxDrag, so a 3.4 second walk is about sixty soft blips and
    // not a frame-by-frame rattle.
    const step = now => {
      const p = Math.min(1, (now - start) / dur)
      setProbe(claim.xmin + p * (claim.xmax - claim.xmin))
      try { sfxDrag(p) } catch {}
      if (p < 1) raf.current = requestAnimationFrame(step)
      else {
        setStage("done")
        // AND A VERDICT THAT IS NOT A VERDICT. Nothing here says wrong, by
        // design: what comes back is a fact about a number. So the sound is
        // not the wrong thud either. Agreement gets the chord; a
        // disagreement gets the boundary tone, which is the sound of having
        // run into something rather than of having failed.
        try {
          const v = verdictRef.current
          if (v && (v.over.length || v.under.length)) sfxEdge(); else sounds.correct()
        } catch {}
      }
    }
    raf.current = requestAnimationFrame(step)
  }
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  // What the line actually does, sampled finely, and where it disagrees with
  // what the reader painted. Both directions: shaded where it fails, and left
  // out where it holds.
  // run() fires before this memo is in scope, and it needs the verdict to
  // choose its closing sound, so the value follows it in a ref.
  const verdictRef = useRef(null)
  const verdict = useMemo(() => {
    if (!claim) return null
    const N = 1400
    const over = [], under = []
    for (let i = 0; i <= N; i++) {
      const x = claim.xmin + (i / N) * (claim.xmax - claim.xmin)
      const v = claim.f(x)
      const truth = Number.isFinite(v) && claim.holds(v)
      const said = bands.some(([a, b]) => x >= a && x <= b)
      if (said && !truth) over.push(x)
      if (!said && truth) under.push(x)
    }
    const span = (claim.xmax - claim.xmin) / N
    const worst = over.length
      ? over.reduce((m, x) => (Math.abs(claim.f(x)) > Math.abs(claim.f(m)) ? x : m), over[0])
      : null
    return { over, under, overLen: over.length * span, underLen: under.length * span, worst }
  }, [claim, bands])
  // and the sweep's closing sound reads it from here
  useEffect(() => { verdictRef.current = verdict }, [verdict])

  // The true region as intervals, which is what the strip above the line
  // draws.
  const truth = useMemo(() => {
    if (!claim) return []
    const N = 900, out = []
    let open = null
    for (let i = 0; i <= N; i++) {
      const x = claim.xmin + (i / N) * (claim.xmax - claim.xmin)
      const v = claim.f(x)
      const ok = Number.isFinite(v) && claim.holds(v)
      if (ok && open == null) open = x
      if (!ok && open != null) { out.push([open, x]); open = null }
    }
    if (open != null) out.push([open, claim.xmax])
    return out
  }, [claim])

  const shownProbe = stage === "run" ? probe : (stage === "done" ? claim?.xmax : null)
  const probeVal = shownProbe != null && claim ? claim.f(shownProbe) : null

  if (!id) {
    return (
      <Shell bg={bg} ink={ink} goHome={goHome} wash={wash}>
        <h1 style={{ fontFamily: SERIF, fontSize: "clamp(1.6rem,5vw,2.2rem)", fontWeight: 700, lineHeight: 1.2 }}>{tr(<>
          Nothing of yours is on trial yet.
        </>, <>Per ora niente di tuo è sotto processo.</>)}</h1>
        <p style={{ fontSize: "1.12rem", color: ink2, lineHeight: 1.7, maxWidth: "60ch" }}>{tr(<>
          This page takes a belief the model has actually caught you holding and lets you put it to
          work, so that arithmetic can disagree with it rather than Kaus. It needs one first.
          Answer a few practice questions and come back.
        </>, <>Questa pagina prende una convinzione che il modello ti ha davvero sorpreso ad avere e te la fa mettere alla prova, così a contraddirla è l'aritmetica e non Kaus. Prima però gliene serve una. Rispondi a qualche domanda di pratica e poi torna qui.</>)}</p>
      </Shell>
    )
  }

  // AND THE SENTENCE ITSELF MIGHT NOT BE HERE, which is a state this page
  // did not have until the catalogue was split by chapter. Everything below
  // opens with `belief.you` in a heading, so a null belief was a crash
  // rather than a screen. The only door into this page is the beliefs tab,
  // which cannot draw a row without the sentence, so nothing reaches here
  // in that state today. It is guarded anyway: the alternative to four
  // lines is that the next door anybody opens to this page is a door onto
  // the error boundary, and a reader whose connection dropped between the
  // tab and this press deserves a sentence rather than a stack trace.
  if (!belief || !belief.you) {
    return (
      <Shell bg={bg} ink={ink} goHome={goHome} wash={wash}>
        <h1 style={{ fontFamily: SERIF, fontSize: "clamp(1.6rem,5vw,2.2rem)", fontWeight: 700, lineHeight: 1.2 }}>{tr(<>
          The sentence is not here yet.
        </>, <>La frase non è ancora arrivata.</>)}</h1>
        <p style={{ fontSize: "1.12rem", color: ink2, lineHeight: 1.7, maxWidth: "60ch" }}>{tr(<>
          This page states a belief in your own words before anything else happens, and the
          wording lives in a separate file that has not come down. Your record is untouched.
          Reloading the page gets it.
        </>, <>Questa pagina, prima di tutto, scrive una convinzione con parole tue, e quelle parole stanno in un file a parte che non è ancora arrivato. Il tuo registro è intatto. Ricaricando la pagina arriva.</>)}</p>
      </Shell>
    )
  }

  return (
    <Shell bg={bg} ink={ink} goHome={goHome} wash={wash}>
      <div style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.78rem)", fontWeight: 800, letterSpacing: "0.16em",
                    textTransform: "uppercase", color: warm, marginBottom: "0.6rem" }}>{tr(<>
        Kaus thinks you believe this
      </>, <>Kaus pensa che tu creda questo</>)}</div>
      <h1 style={{ fontFamily: SERIF, fontSize: "clamp(1.45rem,4.6vw,2.05rem)", fontWeight: 700,
                   lineHeight: 1.26, margin: "0 0 0.9rem", letterSpacing: "-0.01em" }}>
        “{belief.you}”
      </h1>

      <AnimatePresence mode="wait">
        {stage === "claim" && (
          <motion.div key="c" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3 }}>
            <p style={{ fontSize: "1.14rem", color: ink2, lineHeight: 1.72, maxWidth: "62ch" }}>{tr(<>
              If that is true then here, on </>, <>Se è vero, allora qui, su </>)}<Mono c={ink}>{claim.expr}</Mono>{tr(<>, the answer is{" "}
              <strong style={{ color: ink }}>{claim.predicts}</strong>. That is a claim about which
              numbers work, and a claim about numbers can be checked one number at a time.
            </>, <>, la risposta è questa: <strong style={{ color: ink }}>{claim.predicts}</strong>. È un'affermazione su quali numeri funzionano, e un'affermazione sui numeri si può controllare un numero alla volta.</>)}</p>
            <p style={{ fontSize: "1.14rem", color: ink2, lineHeight: 1.72, maxWidth: "62ch" }}>{tr(<>
              So put it on the line yourself. Nothing is being marked.
            </>, <>Allora mettila tu sulla retta. Nessuno ti sta dando un voto.</>)}</p>
            <Button bg={sage} onClick={() => setStage("shade")}>{tr(<>Show me the line →</>, <>Fammi vedere la retta →</>)}</Button>
          </motion.div>
        )}

        {stage !== "claim" && (
          <motion.div key="s" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>
            <p style={{ fontSize: "1.1rem", color: ink2, lineHeight: 1.65, maxWidth: "62ch",
                        margin: "0 0 0.8rem" }}>
              {stage === "shade"
                ? <>{tr(<>Drag along the line to shade every </>, <>Trascina lungo la retta per colorare ogni </>)}<Mono c={ink}>x</Mono>{tr(<> that makes{" "}</>, <> che rende{" "}</>)}
                    <Mono c={ink}>{claim.expr}</Mono>{tr(<> true. Drag again to add another stretch.</>, <> vera. Trascina di nuovo per aggiungere un altro tratto.</>)}</>
                : stage === "run"
                  ? <>{tr(<>Walking the line, working out </>, <>Percorro la retta, calcolando </>)}<Mono c={ink}>{claim.fText}</Mono>{tr(<> at every step.</>, <> a ogni passo.</>)}</>
                  : null}
            </p>

            <div style={{ background: paper, border: `1px solid ${bdr}`, borderRadius: 18,
                          padding: "0.7rem 0.5rem 0.4rem", marginBottom: "1rem" }}>
              {/* THE ONE FIGURE ON THE CLAIM SCREEN HAD NO NAME, and this is
                  the screen the whole site opens an argument on. The label is
                  live, because what is drawn genuinely changes: a bare axis
                  to begin with, then the curve uncovered as far as the probe
                  has been dragged, then the stretch the claim is about
                  shaded in. */}
              <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img"
                aria-label={
                  stage === "shade"
                    ? tr("A curve over a number line, with the stretch the claim is about shaded. Drag across it to move the shading.", "Una curva sopra una retta dei numeri, con colorato il tratto di cui parla l'affermazione. Trascina sopra per spostare la parte colorata.")
                    : shownProbe == null
                      ? tr("A number line with a curve waiting to be uncovered. Drag across it to run the probe along.", "Una retta dei numeri con una curva ancora da scoprire. Trascina sopra per far avanzare la sonda.")
                      : tr("A curve over a number line, uncovered from the left as far as the probe has been dragged.", "Una curva sopra una retta dei numeri, scoperta da sinistra fin dove è stata trascinata la sonda.")}
                style={{ width: "100%", height: "auto", display: "block", touchAction: "none",
                         // dragging across the picture selects the tick
                         // labels, which then sit on the line as blue blocks
                         userSelect: "none", WebkitUserSelect: "none",
                         cursor: stage === "shade" ? "ew-resize" : "default" }}
                onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>

                {/* the curve, behind everything, revealed by the probe */}
                <path d={curve.d} fill="none" stroke={sage} strokeWidth="2.4" strokeOpacity="0.9"
                  style={{ clipPath: shownProbe == null ? "inset(0 100% 0 0)"
                            : `inset(0 ${Math.max(0, 100 - ((X(shownProbe) + 2) / W) * 100).toFixed(2)}% 0 0)` }}/>
                <line x1={PAD} y1={curve.Y(0)} x2={W - PAD} y2={curve.Y(0)}
                  stroke={ink3} strokeOpacity="0.35" strokeWidth="1" strokeDasharray="4,4"/>
                <text x={PAD - 8} y={curve.Y(0) + 4} textAnchor="end"
                  style={{ fontFamily: MONO, fontSize: 12, fill: ink3 }}>0</text>

                {/* what the reader painted */}
                {[...bands, ...(drawing ? [[Math.min(...drawing), Math.max(...drawing)]] : [])].map(([a, b], i) => (
                  <rect key={i} x={X(a)} y={AXIS - BAND / 2} width={Math.max(2, X(b) - X(a))} height={BAND}
                    rx={BAND / 2} fill={sand} fillOpacity="0.55" stroke={sand} strokeWidth="1.5"/>
                ))}

                {/* where it disagrees, revealed only as the probe passes */}
                {stage !== "shade" && verdict.over.filter((_, i) => i % 11 === 0)
                  .filter(x => shownProbe == null || x <= shownProbe).map((x, i) => (
                  <line key={"o" + i} x1={X(x)} y1={AXIS - BAND / 2 - 3} x2={X(x)} y2={AXIS + BAND / 2 + 3}
                    stroke="#c0392b" strokeWidth="1.6" strokeOpacity="0.8"/>
                ))}
                {/* Where it is actually true, as a strip of its own directly
                    above the reader's band, revealed only as the probe
                    reaches it. Two bands side by side say more than any
                    number could, and dots underneath instead collide with
                    the tick labels and read as a broken line. */}
                {stage !== "shade" && truth.filter(([a1]) => shownProbe == null || a1 <= shownProbe).map(([a1, b1], i) => (
                  <rect key={"t" + i} x={X(a1)} y={AXIS - BAND / 2 - 13}
                    width={Math.max(2, X(Math.min(b1, shownProbe ?? b1)) - X(a1))} height={7} rx={3.5}
                    fill={sage} fillOpacity="0.85"/>
                ))}

                {/* the line itself */}
                <line x1={PAD} y1={AXIS} x2={W - PAD} y2={AXIS} stroke={ink} strokeWidth="2"/>
                {ticks(claim).map(x => (
                  <g key={x}>
                    <line x1={X(x)} y1={AXIS - 5} x2={X(x)} y2={AXIS + 5} stroke={ink} strokeWidth="1.5"/>
                    <text x={X(x)} y={AXIS + 24} textAnchor="middle"
                      style={{ fontFamily: MONO, fontSize: 13, fill: ink2 }}>{x}</text>
                  </g>
                ))}
                {claim.roots.map(r => (
                  <g key={"r" + r}>
                    <line x1={X(r)} y1={PLOT_TOP} x2={X(r)} y2={AXIS + 12} stroke={warm}
                      strokeWidth="1.3" strokeDasharray="4,4" strokeOpacity="0.55"/>
                    <circle cx={X(r)} cy={AXIS} r="4.5" fill={paper} stroke={warm} strokeWidth="2"/>
                  </g>
                ))}

                {/* the probe, and the arithmetic it is doing right now */}
                {shownProbe != null && stage === "run" && (
                  <g>
                    <line x1={X(shownProbe)} y1={PLOT_TOP - 4} x2={X(shownProbe)} y2={AXIS + 30}
                      stroke={ink} strokeWidth="1.4" strokeOpacity="0.5"/>
                    <circle cx={X(shownProbe)} cy={curve.Y(Math.max(-curve.cap, Math.min(curve.cap, probeVal || 0)))}
                      r="5" fill={sage}/>
                    <g transform={`translate(${Math.max(PAD, Math.min(W - PAD - 190, X(shownProbe) - 95))} ${H - 42})`}>
                      <rect width="190" height="30" rx="9" fill={paper} stroke={bdr}/>
                      <text x="95" y="20" textAnchor="middle" style={{ fontFamily: MONO, fontSize: 14, fill: ink }}>
                        {`x = ${dec(shownProbe.toFixed(2))}   →   ${fmt(probeVal)}`}
                      </text>
                    </g>
                  </g>
                )}
              </svg>
              {stage !== "shade" && (
                <div style={{ display: "flex", gap: "1.1rem", flexWrap: "wrap", justifyContent: "center",
                              padding: "0 0.6rem 0.5rem", fontSize: "0.92rem", color: ink3 }}>
                  <span><Swatch c={sage}/>{tr(<> where it is true</>, <> dove è vera</>)}</span>
                  <span><Swatch c={sand}/>{tr(<> where you said</>, <> dove l'hai detto tu</>)}</span>
                </div>
              )}
            </div>

            {stage === "shade" && (
              <div style={{ display: "flex", gap: "0.7rem", flexWrap: "wrap", alignItems: "center" }}>
                <Button bg={sage} onClick={run} disabled={bands.length === 0}>{tr(<>
                  Let it run →
                </>, <>Fallo partire →</>)}</Button>
                {bands.length > 0 && (
                  <button onClick={() => setBands([])}
                    style={{ background: "none", border: `1.5px solid ${bdr}`, borderRadius: 11,
                             padding: "0.6rem 1rem", color: ink2, cursor: "pointer",
                             fontFamily: "inherit", fontSize: "1rem", fontWeight: 600 }}>{tr(<>
                    Start again
                  </>, <>Ricomincia</>)}</button>
                )}
                {bands.length === 0 && (
                  <span style={{ fontSize: "1rem", color: ink3 }}>{tr(<>Shade something first.</>, <>Prima colora qualcosa.</>)}</span>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {stage === "done" && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }} role="status"
            style={{ marginTop: "0.4rem", background: paper, borderTop: `1px solid ${bdr}`, borderRight: `1px solid ${bdr}`, borderBottom: `1px solid ${bdr}`,
                     borderLeft: `5px solid ${verdict.over.length ? warm : sage}`,
                     borderRadius: 16, padding: "1.1rem 1.25rem" }}>
            {verdict.over.length > 0 ? (
              <>
                <div style={{ fontFamily: SERIF, fontSize: "1.3rem", fontWeight: 700, lineHeight: 1.45,
                              marginBottom: "0.5rem" }}>
                  {tr(<>At <Mono c={ink}>x = {verdict.worst.toFixed(2)}</Mono> you shaded, and{" "}
                  <Mono c={ink}>{claim.fText}</Mono> is{" "}
                  <Mono c={warm}>{fmt(claim.f(verdict.worst))}</Mono>.</>,
                  <>Hai colorato <Mono c={ink}>x = {dec(verdict.worst.toFixed(2))}</Mono>, e lì{" "}
                  <Mono c={ink}>{claim.fText}</Mono> vale{" "}
                  <Mono c={warm}>{fmt(claim.f(verdict.worst))}</Mono>.</>)}
                </div>
                <p style={{ fontSize: "1.1rem", color: ink2, lineHeight: 1.7, margin: 0 }}>{tr(<>
                  Not an opinion about you, and nobody has marked anything. It is one number, and
                  it is on the side of the line you said it would not be. Every red tick is another
                  one, and all of them are in the stretch that{" "}
                  <strong style={{ color: ink }}>{claim.predicts}</strong> picked out.
                </>, <>Non è un'opinione su di te, e nessuno ha dato voti. È un numero, e sta dal lato della retta dove tu avevi detto che non sarebbe stato. Ogni tacca rossa è un altro numero così, e stanno tutte proprio dove diceva la convinzione: <strong style={{ color: ink }}>{claim.predicts}</strong>.</>)}</p>
              </>
            ) : verdict.under.length > verdict.over.length && verdict.underLen > 0.4 ? (
              <>
                <div style={{ fontFamily: SERIF, fontSize: "1.3rem", fontWeight: 700, lineHeight: 1.45,
                              marginBottom: "0.5rem" }}>{tr(<>
                  Nothing you shaded failed. What you left out did.
                </>, <>Niente di quello che hai colorato è sbagliato. Il problema è quello che hai lasciato fuori.</>)}</div>
                <p style={{ fontSize: "1.1rem", color: ink2, lineHeight: 1.7, margin: 0 }}>{tr(<>
                  Every green dot under the line is an </>, <>Ogni pallino verde sotto la retta è una </>)}<Mono c={ink}>x</Mono>{tr(<> where{" "}</>, <> dove{" "}</>)}
                  <Mono c={ink}>{claim.expr}</Mono>{tr(<> is true and you did not claim it. The belief did
                  not put a wrong number in, it kept right ones out, which is the harder half to
                  notice.
                </>, <> è vera e tu non l'hai presa. La convinzione non ha messo dentro un numero sbagliato, ha tenuto fuori quelli giusti, che è la metà più difficile da notare.</>)}</p>
              </>
            ) : (
              <>
                <div style={{ fontFamily: SERIF, fontSize: "1.3rem", fontWeight: 700, lineHeight: 1.45,
                              marginBottom: "0.5rem" }}>{tr(<>
                  Nothing disagreed.
                </>, <>Nessuna contraddizione.</>)}</div>
                <p style={{ fontSize: "1.1rem", color: ink2, lineHeight: 1.7, margin: 0 }}>{tr(<>
                  The line you drew and the arithmetic agree everywhere. Whatever the model caught
                  you doing, you are not doing it here.
                </>, <>La retta che hai disegnato e l'aritmetica sono d'accordo ovunque. Qualunque cosa il modello ti abbia visto fare, qui non la stai facendo.</>)}</p>
              </>
            )}

            <div style={{ display: "flex", gap: "0.7rem", flexWrap: "wrap", marginTop: "1rem" }}>
              <button onClick={() => { setBands([]); setProbe(null); setStage("shade") }}
                style={{ background: "none", border: `1.5px solid ${bdr}`, borderRadius: 11,
                         padding: "0.6rem 1rem", color: ink2, cursor: "pointer",
                         fontFamily: "inherit", fontSize: "1rem", fontWeight: 600 }}>{tr(<>
                Draw it again
              </>, <>Disegnala di nuovo</>)}</button>
              {belief.fix && onOpenFix && (
                <Button bg={sage} onClick={() => onOpenFix({ mod: belief.fix.mod, slide: belief.fix.slide })}>{tr(<>
                  Where this gets taken apart →
                </>, <>Dove viene smontata →</>)}</Button>
              )}
            </div>
            <p style={{ fontSize: "1.02rem", color: ink3, lineHeight: 1.65, marginTop: "0.9rem", marginBottom: 0 }}>
              {belief.but}
            </p>
            {/* AND THE REASON IT WAS WORTH AN AFTERNOON. The reader has just
                drawn their own belief on a line and watched the arithmetic
                disagree with it, which settles the argument. Settling an
                argument is not the same as making somebody glad they had it.
                The last thing on this page is where the belief would have
                cost them something outside this page, because that is the
                sentence worth carrying out of the room. */}
            {worldFor(id) && (
              <p style={{ fontSize: "1.18rem", color: ink2, lineHeight: 1.65,
                          marginTop: "0.9rem", marginBottom: 0, paddingTop: "0.9rem",
                          borderTop: `1px dashed ${bdr}` }}>
                {/* The page sets its own prose at 1.1rem. This was at 1.02,
                    so the last thing a reader sees here was also the hardest
                    thing to read. It is the payoff of the whole page, so it
                    is a step above the body rather than a step below it. */}
                {tr(<><span style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.84rem)", fontWeight: 800,
                               letterSpacing: "0.14em", textTransform: "uppercase",
                               color: sage, display: "block", marginBottom: "0.4rem" }}>
                  where it costs you
                </span></>, <><span style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.84rem)", fontWeight: 800,
                               letterSpacing: "0.14em", textTransform: "uppercase",
                               color: sage, display: "block", marginBottom: "0.4rem" }}>quanto ti costa</span></>)}
                {worldFor(id)}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </Shell>
  )
}

// The page is one column of text over a single flat colour, and on a wide
// screen that reads as a document that failed to load rather than a page that
// chose to be quiet. The wash is the one the home page puts behind its own
// title: it gives the top of the column something to sit against and costs
// the reading nothing.
function Shell({ bg, ink, goHome, wash, children }) {
  return (
    <div style={{ minHeight: "100dvh", color: ink, fontFamily: "'Inter',sans-serif",
                  background: wash || bg }}>
      <div style={{ maxWidth: 860, margin: "0 auto", padding: "1.1rem clamp(1rem,4vw,1.8rem) 4rem" }}>
        <button onClick={goHome}
          style={{ background: "none", border: "1.5px solid rgba(128,120,108,0.4)", borderRadius: 11,
                   padding: "0.45rem 0.85rem", cursor: "pointer", color: "inherit", opacity: 0.8,
                   fontFamily: "inherit", fontSize: "0.95rem", fontWeight: 600, marginBottom: "1.6rem" }}>{tr(<>
          ← Back
        </>, <>← Indietro</>)}</button>
        {children}
      </div>
    </div>
  )
}

function Button({ bg, onClick, disabled, children }) {
  return (
    <motion.button whileHover={disabled ? {} : { y: -2 }} whileTap={disabled ? {} : { scale: 0.98 }}
      onClick={onClick} disabled={disabled}
      style={{ background: disabled ? "rgba(128,120,108,0.25)" : bg, color: "#fff", border: "none",
               borderRadius: 12, padding: "0.7rem 1.2rem", cursor: disabled ? "default" : "pointer",
               fontFamily: "inherit", fontSize: "1.05rem", fontWeight: 700, marginTop: "0.9rem" }}>
      {children}
    </motion.button>
  )
}

const Swatch = ({ c }) => (
  <span style={{ display: "inline-block", width: 16, height: 7, borderRadius: 4,
                 background: c, opacity: 0.85, marginRight: 6, verticalAlign: "middle" }}/>
)

const Mono = ({ c, children }) => (
  <span style={{ fontFamily: MONO, fontWeight: 700, color: c }}>{children}</span>
)

function fmt(v) {
  if (v == null || !Number.isFinite(v)) return tr("no value", "nessun valore")
  const r = Math.round(v * 100) / 100
  return (r < 0 ? "−" : "") + dec(Math.abs(r).toFixed(2).replace(/\.00$/, ""))
}
// A decimal written the Italian way when the page is in Italian.
function dec(t) { return isIt() ? String(t).replace(".", ",") : t }

function ticks(c) {
  const out = []
  const step = (c.xmax - c.xmin) > 9 ? 2 : 1
  for (let x = Math.ceil(c.xmin); x <= c.xmax; x += step) out.push(x)
  return out
}

function merge(list) {
  const s = [...list].sort((a, b) => a[0] - b[0])
  const out = []
  for (const [a, b] of s) {
    const last = out[out.length - 1]
    if (last && a <= last[1] + 0.03) last[1] = Math.max(last[1], b)
    else out.push([a, b])
  }
  return out
}
