import { motion, AnimatePresence } from "framer-motion"
import { useEffect, useMemo, useRef, useState } from "react"
import Coach from "./Coach"
import { getBeliefs, settleDispute } from "./useMisconceptions"
import { PiSays } from "./Coach"
import { getMisconception } from "./misconceptions"
import { getTrapQuestions } from "./Module"
import { CLAIM_IDS } from "./claims"
import KausMark from "./KausMark"
import { textSafe } from "./PlayCard"
import { chipMaths } from "./Panel"

// ── MisconceptionsPanel ───────────────────────────────────────────────────────
// What the model has to say, said out loud.
//
// The skill cards below this panel report how good the reader is. This
// reports what they believe, in the first person, because that is the only
// form a person can argue with. "Weak at sign analysis" is a grade and
// invites nothing; "You still think the solution lies between the roots" is
// a claim, and the reader either recognises it or objects to it, and both
// are useful.
//
// Every line is backed by an act: the reader chose an option only somebody
// holding that belief would choose. Nothing here is inferred from being
// slow, from opening a hint, or from a wrong answer on a neighbouring
// question.

// The catalogue covers all 22 chapters, so this map has to as well: a belief
// whose module is missing from it falls back to a bare module number, which
// is not a name anybody can read.
const MODULE_NAME = {
  1: "Quadratic Equations",
  2: "Quadratic Inequalities",
  3: "Systems of Equations",
  4: "Polynomials",
  5: "Function Analysis",
  6: "Sequences",
  7: "Limits",
  8: "Trigonometry",
  9: "Analytic Geometry 2D",
  10: "Logarithms & Exp",
  11: "Combinatorics",
  12: "Probability",
  13: "Complex Numbers",
  14: "Euclidean Geometry",
  15: "Number Theory",
  16: "Financial Math",
  17: "Parametric Equations",
  18: "Analytic Geometry 3D",
  19: "Mathematical Proofs",
  20: "Olympic Mathematics",
  21: "Derivatives",
  22: "Integrals",
}

// Every return here is a self-contained phrase, "today" and "yesterday"
// among them, so callers print it on its own rather than putting "last" in
// front of it.
function ago(iso) {
  if (!iso) return ""
  const d = Math.floor((Date.now() - new Date(iso)) / 86400000)
  if (d <= 0) return "today"
  if (d === 1) return "yesterday"
  if (d < 7) return `${d} days ago`
  if (d < 14) return "a week ago"
  return `${Math.floor(d / 7)} weeks ago`
}

// "do not ask again" has to mean it, or the sentence above it is a lie and
// the whole page loses the benefit of the doubt. One flag, read once on
// mount.
const NOTE_KEY = "delta.accountNoteHidden"
function readHidden() {
  try { return localStorage.getItem(NOTE_KEY) === "1" } catch { return false }
}

// Printing every belief through one template in one colour (a grey status
// line, the claim, the correction, an orange button, a grey trailing
// sentence) makes two of them stacked read as one thing said twice. What
// keeps them distinct:
//   · colour carries state and nothing else: warm while the belief is
//     held, sand and a dashed rail on the way out, sage and a strike-through
//     once closed.
//   · a large ghost numeral, so the eye counts them as items.
//   · the claim is set as a quotation, because it is one: the reader said
//     it, with an answer.
//   · one dot per time it was acted on, so the evidence is shown rather
//     than summarised in a log line.
//   · the skill it corrupts, named, which is the only thing on this page
//     that ties it to the shape drawn above.
//   · the chapter it gets taken apart in is a chip beside the button, not
//     a grey run-on nobody reads.
const SERIF = "'Fraunces',serif"
const MONO  = { fontFamily: "'DM Mono',monospace" }



// ── the part where the reader gets to argue ──────────────────────────────────
// Every card on this page is Kaus making a claim about the person reading
// it. Without this, a reader who thinks a claim is wrong has two things they
// can do about it: ignore it, or grind practice until the ordinary three-day
// retirement rule catches up. Neither is a reply.
//
// This is the reply. Saying "that is not mine" does not edit the model,
// which would make the map worth nothing. It opens a case: the hardest
// question in the whole project that offers this exact trap, hint withheld,
// one answer. Right, and the belief closes on the spot. Wrong, and it counts
// for more than an ordinary miss.
function SettleIt({ misId, col, dark, ink, ink2, card, bdr, mono, serif, tried = 0,
                   avoid = [], onDone }) {
  // The questions that have already caught this belief are set aside first.
  // The head of the list is normally the one that raised it a minute ago,
  // and handing that back lets somebody close a belief from short-term
  // memory. Some beliefs are offered by exactly one question in the whole
  // bank, so when setting those aside empties the pool the full list comes
  // back rather than the argument becoming impossible to have.
  const pool = useMemo(() => {
    const fresh = getTrapQuestions(misId, { exclude: avoid })
    return fresh.length ? fresh : getTrapQuestions(misId)
  }, [misId, avoid.join("|")])
  // Hardest first, but a second argument about the same belief must not be
  // the same question again: answering from memory would settle nothing, and
  // the reader would learn the item rather than shed the belief. Each new
  // dispute steps one further down the list and wraps when it runs out.
  const [idx] = useState(() => (pool.length ? tried % pool.length : 0))
  const [q] = useState(() => pool.length ? pool[idx] : null)
  const [t0] = useState(() => Date.now())
  const [picked, setPicked] = useState(null)
  // A ref, not the state, because two taps inside one React batch both read
  // the same render's `picked` and both go through: one argument recorded as
  // two, and on a loss that is two full-weight hits.
  const locked = useRef(false)
  const timer = useRef(null)
  const headRef = useRef(null)
  // The timer has to be cleared on unmount. An orphaned timer from a panel
  // the page has already replaced fires later and collapses the new one
  // mid-sentence.
  useEffect(() => () => clearTimeout(timer.current), [])
  // The control that opens this panel removes itself, so without this the
  // keyboard focus lands on the document body and the reader has to tab from
  // the top of the page to reach the question they just asked for.
  useEffect(() => { headRef.current && headRef.current.focus() }, [])
  if (!q) return null
  const done = picked !== null
  const won = done && picked === q.correct
  const trapped = done && (q.trapOptions || [q.trapOption]).includes(q.options[picked])

  function choose(i) {
    if (locked.current || done) return
    locked.current = true
    setPicked(i)
    const r = settleDispute({
      id: misId,
      correct: i === q.correct,
      // Whether the option chosen is the one encoding THIS belief. Without
      // it, any wrong answer at all is filed as the strongest possible
      // evidence that the reader holds the belief under argument, which is
      // an inference from a miss, and the first rule of this model is that
      // only the act itself counts. A list, because a question can encode
      // one belief in two or three different options and recognising only
      // the first would miss them.
      trap: (q.trapOptions || [q.trapOption]).includes(q.options[i]),
      ms: Date.now() - t0,
      qid: q.q,
    })
    // Long enough to read the verdict and for Pi to finish the line, and no
    // longer: the page rearranging itself is the confirmation that something
    // actually happened, so it should not be made to wait.
    timer.current = setTimeout(() => onDone && onDone(r && r.won), 4600)
  }

  // The line above steps past the hardest question on a second argument, so
  // this says which question is actually being offered rather than always
  // claiming it is the hardest.
  const hardness = pool.length === 1 ? "the only question I have that offers it"
    : idx > 0 ? "the next one down, since you have had the hardest"
    : q.difficulty >= 3 ? "the hardest one I have"
    : q.difficulty === 2 ? "a real one"
    : "one that offers it squarely"

  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.3 }}
      style={{ overflow: "hidden" }}>
      <div style={{ marginTop: "1rem", border: `2px solid ${col}`, borderRadius: 16,
                    background: dark ? `${col}10` : `${col}08`, overflow: "hidden" }}>
        <div style={{ background: col, padding: "0.5rem 1rem", display: "flex",
                      alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
          <span ref={headRef} tabIndex={-1} role="heading" aria-level={3}
            style={{ ...mono, fontSize: "0.9rem", fontWeight: 800, letterSpacing: "0.16em",
                     textTransform: "uppercase", color: "#fff", outline: "none" }}>
            settle it
          </span>
          <span style={{ ...mono, fontSize: "0.92rem", color: "#fff", opacity: 0.85 }}>
            one answer · no hint
          </span>
        </div>

        <div style={{ padding: "1rem 1.1rem 1.15rem" }}>
          {!done && (
            <div style={{ fontSize: "1.1rem", color: ink2, lineHeight: 1.6,
                          marginBottom: "0.9rem" }}>
              Then take {hardness}. If this is not your belief, it will not catch you.
            </div>
          )}

          <div style={{ ...mono, fontSize: "0.9rem", fontWeight: 800, letterSpacing: "0.12em",
                        textTransform: "uppercase", color: col, marginBottom: "0.45rem" }}>
            {MODULE_NAME[q.mod] || `Module ${q.mod}`}
          </div>
          <div style={{ fontFamily: serif, fontSize: "1.32rem", fontWeight: 700, color: ink,
                        lineHeight: 1.45, marginBottom: "0.95rem" }}>
            {q.q}
          </div>

          <div style={{ display: "grid", gap: "0.5rem" }}>
            {q.options.map((opt, i) => {
              const isRight = i === q.correct
              const chosen = picked === i
              const show = done && (chosen || isRight)
              const good = "#2D5A4E", bad = "#b5442f"
              const bg = !show ? card : isRight ? (dark ? `${good}26` : `${good}14`)
                                                : (dark ? `${bad}26` : `${bad}14`)
              const bc = !show ? bdr : isRight ? good : bad
              return (
                <motion.button key={i} whileHover={done ? {} : { x: 3 }}
                  whileTap={done ? {} : { scale: 0.99 }}
                  onClick={() => choose(i)} disabled={done}
                  style={{ textAlign: "left", background: bg, border: `1.5px solid ${bc}`,
                           borderRadius: 11, padding: "0.7rem 0.95rem", color: ink,
                           fontSize: "1.14rem", fontFamily: "inherit",
                           cursor: done ? "default" : "pointer",
                           opacity: done && !show ? 0.42 : 1,
                           display: "flex", alignItems: "center", gap: "0.7rem" }}>
                  <span style={{ ...mono, fontSize: "0.9rem", fontWeight: 800, color: bc,
                                 flexShrink: 0 }}>
                    {show ? (isRight ? "✓" : "✗") : String.fromCharCode(65 + i)}
                  </span>
                  <span style={{ minWidth: 0 }}>{opt}</span>
                </motion.button>
              )
            })}
          </div>

          {done && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              role="status" aria-live="polite"
              style={{ marginTop: "1rem", fontSize: "1.16rem", lineHeight: 1.65, color: ink }}>
              {/* Pi says it out loud. This is the one moment in the project
                  where the reader takes a stated position and has it settled
                  in front of them, and it would otherwise be the only
                  emotional peak in the app that nobody speaks to. */}
              <div style={{ marginBottom: "0.85rem" }}>
                <PiSays dark={dark} mark markCol={col} speakNow
                  text={won
                    ? "You were right and I was wrong. I will take that off the list, and I will remember you argued for it."
                    : trapped
                    ? "It caught you. I would rather be told I am wrong and be proved right than never be told at all, so do that again whenever you think it."
                    : "Wrong, but not by the thing we were arguing about. That question got you a different way, so the argument is still open."}>
                  <span style={{ fontSize: "1.1rem", lineHeight: 1.6, color: ink }}>
                    {won
                      ? <>You were right and I was wrong. I will take that off the list, and
                        I will remember <b style={{ color: ink }}>you argued for it</b>.</>
                      : trapped
                      ? <>It caught you. I would rather be told I am wrong and be proved
                        right than <b style={{ color: ink }}>never be told at all</b>, so do
                        that again whenever you think it.</>
                      : <>Wrong, but <b style={{ color: ink }}>not by the thing we were
                        arguing about</b>. That question got you a different way.</>}
                  </span>
                </PiSays>
              </div>
              {/* There are three outcomes, not two. Answering wrongly for
                  some unrelated reason is not evidence about the belief
                  under argument, so the model records nothing and this says
                  so rather than claiming a win it did not have. */}
              {won ? (
                <>
                  <b style={{ color: "#2D5A4E" }}>Closed, and you closed it.</b>{" "}
                  You said it was not yours, and then answered a question picked to
                  catch exactly that, with nothing to help you. That is not the same as
                  getting one right by chance, which is why it counts for more.
                </>
              ) : trapped ? (
                <>
                  <b style={{ color: "#b5442f" }}>It caught you.</b>{" "}
                  Which is worth more to both of us than never having asked. It stays on
                  the list, and it now counts double, because you walked into it having
                  just told me it was not yours.
                </>
              ) : (
                <>
                  <b style={{ color: "#b5442f" }}>Wrong, but not that way.</b>{" "}
                  You missed it without taking the option this belief would have made you
                  take, so I have learned nothing about the belief and written nothing
                  down. The argument is still open, and you can have it again.
                </>
              )}
            </motion.div>
          )}
        </div>
      </div>
    </motion.div>
  )
}

export default function MisconceptionsPanel({ darkMode, onOpenFix, onCreateAccount, onPutToWork, onOpenRepair, skillRank, refreshKey = 0 }) {
  const ink  = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"
  const card = darkMode ? "#161410" : "#ffffff"
  const warm = darkMode ? "#d4703a" : "#c8602a"
  const sage = darkMode ? "#4e9e7e" : "#2D5A4E"
  const sand = darkMode ? "#c9a227" : "#a8893e"
  // The colour a wrong thing is drawn in, the same one the file and the drill
  // use, so a claim held up for inspection looks the same wherever it appears.
  const bad = darkMode ? "#cf6a5e" : "#a3362c"
  // An accent mixed for a fill is too light to carry text on paper, so the
  // text forms are taken once and used wherever an accent becomes a word.
  const warmT = textSafe(warm, darkMode)
  const sageT = textSafe(sage, darkMode)

  // Colour carries state and nothing else. Hashing the belief id into a hue
  // puts a live belief in the colour of a state it is not in and lets two
  // live beliefs hash to the same hue anyway; taking a colour off a rotating
  // list by position in the stack makes the first card orange and the second
  // purple for no reason a reader could work out, while the two colours that
  // DO mean something sit in the same palette and read as two more arbitrary
  // choices. Three states, three colours, every card of a state identical to
  // every other.

  const [showRetired, setShowRetired] = useState(false)
  // One card open at a time. Three full cards stacked run to four screens of
  // text set in the same two sizes, with nothing to tell one from the next.
  // A belief is a thing to sit with, so the panel opens one and keeps the
  // rest as one-line claims, which makes the whole set visible at a glance.
  const [openId, setOpenId] = useState(null)
  // Which belief is currently being argued with, and a counter that forces
  // the list to be re-read after a dispute settles, since the model lives in
  // localStorage rather than in React state.
  const [disputing, setDisputing] = useState(null)
  const [tick, setTick] = useState(0)
  const [noteHidden, setNoteHidden] = useState(readHidden)
  const hideNote = () => {
    try { localStorage.setItem(NOTE_KEY, "1") } catch {}
    setNoteHidden(true)
  }
  // `refreshKey` is the sibling drill on the same page telling this panel
  // that it wrote to the shared store. Without it, naming one of the
  // reader's own open beliefs correctly in Read the mistake clears it in the
  // model and leaves the card above still saying "you still think this"
  // until the page is left and opened again.
  const all = useMemo(() => getBeliefs(), [tick, refreshKey])
  // A belief whose id has since been renamed or removed from the catalogue
  // renders nothing (Row returns null on a missing entry), so it must not be
  // counted in "N OPEN" either, or the heading promises cards that are not
  // there. Counted and rendered are the same list.
  const known = all.filter(b => getMisconception(b.id))
  const live = known.filter(b => b.status !== "retired")
  const retired = known.filter(b => b.status === "retired")
  // The one that is open. Nothing chosen yet means the first, because a panel
  // that opens entirely shut makes the reader work before it has told them
  // anything.
  const effOpen = (openId && known.some(b => b.id === openId))
    ? openId : (live[0] ? live[0].id : null)

  // `Shell` and `Row` are plain functions, called rather than mounted. As
  // arrow components declared inside this component they would take a new
  // function identity on every render, and React reconciles by type, so a
  // new identity means unmount and remount: every state change on this page
  // (opening the closed list, opening a dispute, ticking the store) would
  // tear down every card and rebuild it, throwing away the verdict of a
  // settle question just answered and handing back the same question,
  // unanswered, with the answer already recorded. What these return is
  // spliced into this component's own tree instead, and nothing below them
  // remounts. The key goes on the element each one returns.
  const Shell = ({ children }) => (
    <div style={{ marginBottom: "2.5rem" }}>
      <div style={{ ...MONO, fontSize:"1rem", fontWeight:800, letterSpacing:"0.16em",
                    textTransform:"uppercase", color:warm, marginBottom:"0.5rem" }}>
        the second model · not how good you are, what you think
      </div>
      <div style={{ display:"flex", alignItems:"baseline", justifyContent:"space-between",
                    flexWrap:"wrap", gap:"0.8rem", marginBottom:"1rem" }}>
        <h2 style={{ fontFamily:SERIF, fontSize:"clamp(2.1rem,6.6vw,2.7rem)", fontWeight:700,
                     color:ink, margin:0, letterSpacing:"-0.02em", lineHeight:1.12 }}>
          What you currently believe
          {live.length > 0 && (
            <span style={{ ...MONO, fontSize:"1.02rem", fontWeight:800, color:"#fff",
                           background:warm, borderRadius:999, padding:"0.22rem 0.72rem",
                           letterSpacing:"0.12em", marginLeft:"0.8rem",
                           verticalAlign:"middle", whiteSpace:"nowrap" }}>
              {live.length} OPEN
            </span>
          )}
        </h2>
        {retired.length > 0 && (
          <button onClick={() => setShowRetired(v => !v)}
            style={{ background:"none", border:`1.5px solid ${sage}55`, borderRadius:999,
                     padding:"0.55rem 1.15rem", color:sage, fontSize:"1.05rem", fontWeight:700,
                     cursor:"pointer", fontFamily:"inherit", minHeight:44 }}>
            {showRetired ? "Hide" : "Show"} the {retired.length} you have closed
          </button>
        )}
      </div>
      {/* The one sentence that separates this page from every other score
          screen is implied by the whole design and said nowhere else, so Pi
          says it, once, above the stack. It is the panel's thesis and the
          project's name in the same breath. */}
      {live.length > 0 && (
        <div style={{ marginBottom:"1.4rem", maxWidth:720 }}>
          <PiSays id="mis-panel-thesis" dark={darkMode} mark markCol={warm} autoSpeak={false}
            text="I am not marking the answer. I am looking for what caused it.">
            <span style={{ fontSize:"clamp(1.1rem,3.3vw,1.22rem)", color:ink2,
                           lineHeight:1.62 }}>
              I am not marking the answer.{" "}
              <b style={{ color:ink }}>I am looking for what caused it.</b>
            </span>
          </PiSays>
        </div>
      )}
      {children}
    </div>
  )

  // The state nearly every reader meets first, and for a while the only one
  // the page has. A dashed rectangle around a paragraph said the right thing
  // in the wrong register: it reads as a slot waiting to be filled, when what
  // it is actually describing is the rule that decides what ever gets in. The
  // rule has two halves, so it is set as two, with the panel built the way
  // every other panel in the app is built rather than as a placeholder.
  if (live.length === 0 && retired.length === 0) {
    const NEVER = ["being slow", "opening a hint", "an ordinary miss next door"]
    return (
      <Shell>
        <style>{`
          .mp-why { display:grid; grid-template-columns:1fr; gap:0; }
          .mp-why > :first-child { border-bottom:1px solid ${bdr}; }
          @media (min-width:720px) {
            .mp-why { grid-template-columns:1fr 1fr; }
            .mp-why > :first-child { border-bottom:none; border-right:1px solid ${bdr}; }
          }
        `}</style>
        <div style={{ borderRadius:24, border:`1px solid ${bdr}`, overflow:"hidden",
                      background:card,
                      boxShadow: darkMode ? "none" : "0 12px 34px rgba(26,24,20,0.06)" }}>
          <div style={{ padding:"2rem 1.7rem 1.7rem", textAlign:"center",
                        background: darkMode ? `linear-gradient(160deg, ${sage}1a, ${card} 72%)`
                                             : `linear-gradient(160deg, ${sage}12, ${card} 72%)` }}>
            <KausMark color={sageT} size={2.9} style={{ marginBottom:"1rem" }} />
            <div style={{ fontFamily:SERIF, fontSize:"clamp(1.42rem,4.4vw,1.85rem)",
                          fontWeight:700, color:ink, lineHeight:1.3, letterSpacing:"-0.02em",
                          maxWidth:620, margin:"0 auto 0.7rem" }}>
              Nothing here yet, and that is the honest state{" "}
              <span style={{ color:sageT, fontStyle:"italic" }}>rather than a compliment.</span>
            </div>
            <div style={{ fontSize:"1.1rem", color:ink2, lineHeight:1.6, maxWidth:580,
                          margin:"0 auto" }}>
              Every wrong option in Kaus is a named mistake rather than a plausible-looking
              number, so the one you pick says what you were thinking and not merely that you
              were wrong.
            </div>
          </div>
          <div className="mp-why" style={{ borderTop:`1px solid ${bdr}` }}>
            <div style={{ padding:"1.3rem 1.5rem 1.4rem",
                          background: darkMode ? `${sage}0e` : `${sage}09` }}>
              <div style={{ ...MONO, fontSize:"0.87rem", fontWeight:800, letterSpacing:"0.15em",
                            textTransform:"uppercase", color:sageT, marginBottom:"0.75rem" }}>
                what never lands here
              </div>
              {NEVER.map(t => (
                <div key={t} style={{ display:"flex", alignItems:"baseline", gap:"0.6rem",
                                      marginBottom:"0.45rem" }}>
                  <span aria-hidden="true" style={{ width:6, height:6, borderRadius:999,
                                                    background:sage, flex:"0 0 auto",
                                                    transform:"translateY(-0.25em)" }} />
                  <span style={{ fontSize:"1.06rem", color:ink, lineHeight:1.5 }}>{t}</span>
                </div>
              ))}
            </div>
            <div style={{ padding:"1.3rem 1.5rem 1.4rem",
                          background: darkMode ? `${warm}12` : `${warm}0b` }}>
              <div style={{ ...MONO, fontSize:"0.87rem", fontWeight:800, letterSpacing:"0.15em",
                            textTransform:"uppercase", color:warmT, marginBottom:"0.75rem" }}>
                what does
              </div>
              <div style={{ fontSize:"1.06rem", color:ink, lineHeight:1.6 }}>
                Choosing the option that{" "}
                <b style={{ color:warmT }}>one particular idea, and nothing else</b>, would
                make you choose. That pick names the idea, and the idea gets a card here.
              </div>
            </div>
          </div>
        </div>
      </Shell>
    )
  }

  // Two things on these cards were being said rather than shown. The claim
  // and the line that breaks it are one sentence disagreeing with another,
  // which two paragraphs separated by a label do not show. And the skill a
  // belief drags down was a chip, which is a name, when the page one screen
  // up already knows where that skill sits and how far down it is dragged.
  //
  // The correction on every one of these cards turns on one expression, and
  // set in the same ink at the same weight as the words around it that
  // expression has to be found by reading carefully, which is exactly what
  // somebody who already holds the wrong belief will not do. Every bracket,
  // equation and signed root in the text is lifted onto its own tinted chip.
  // Nothing is rewritten: the sentence is the sentence, the maths inside it
  // just stops hiding in it.
  // The chipper is shared: one copy in Panel.jsx, used here, in Repair and in
  // ReadTheMistake. This file carried a second copy that had drifted, with an
  // extra operator guard whose character class left out the not-equal sign, so
  // "x≠0", "x≠3" and "x≠7" were the only three expressions in the whole
  // catalogue that this page refused to chip.
  // A correction is authored as a chain and was printed as a paragraph.
  // Measured over the catalogue, 184 of the 204 run to two or three sentences
  // and the order is not decoration: the first says what is actually the case,
  // the last says what that does to the move the reader just made. Run
  // together as prose the second arrives as more of the first, and the part
  // that is about the reader is the part that gets skimmed.
  //
  // Splitting on a capital letter after the full stop was the obvious rule and
  // the wrong one: a correction's second sentence very often opens on the
  // mathematics, so "n² + n + 41 survives forty straight checks" was read as a
  // continuation and the chain stayed a wall. The split is on the stop itself,
  // with the handful of abbreviations that end in one stitched back.
  const SENTENCES = t => {
    const raw = String(t || "").split(/(?<=[.!?])\s+/)
    const out = []
    for (const piece of raw) {
      const prev = out[out.length - 1]
      if (prev && /\b(e\.g|i\.e|etc|vs|approx|no)\.$/i.test(prev)) {
        out[out.length - 1] = `${prev} ${piece}`
      } else out.push(piece)
    }
    return out.map(x => x.trim()).filter(Boolean)
  }

  // Pi opens the card. At the bottom, under four blocks of reading, is the
  // one place a provocation cannot work. He keeps score, says so out loud,
  // and bets against the reader, because wanting to prove somebody wrong is
  // the only engine on this page that does not need discipline to start. The
  // short form is what a closed card shows, so even a stack being scrolled
  // past is talking to the reader rather than filing them.
  const tauntFor = (b, { fading, hits, need }) => {
    const days = b.lastHit
      ? Math.floor((Date.now() - new Date(b.lastHit)) / 86400000) : null
    if (b.heldAgain > 0) return {
      mood: "challenge",
      tag: "it came back",
      short: "You beat this one and it came back. Bold.",
      say: "You closed this one. You shook my hand on it. And here it is again. I am not even annoyed, I am impressed: it takes real commitment to come back to a mistake you had already beaten.",
      line: <>You closed this one. You shook my hand on it. And here it is again. I am not
        annoyed, I am <b style={{ color:ink }}>impressed</b>: it takes commitment to come back
        to a mistake you had already beaten.</> }
    if (fading) {
      const more = Math.ceil((need.more || 0))
      return {
        mood: "thinking",
        tag: "nearly dead",
        short: more > 0 ? `${more} clean answer${more === 1 ? "" : "s"} from being gone.`
                        : "One clean day from being gone.",
        say: more > 0
          ? `This one is nearly dead. ${more} more clean answer${more === 1 ? "" : "s"} and it stops being yours. Do not get sentimental about it now.`
          : "This one is nearly dead. One more clean day and it stops being yours. Do not get sentimental about it now.",
        line: <>Nearly dead. {more > 0
          ? <><b style={{ color:ink }}>{more} more clean answer{more === 1 ? "" : "s"}</b> and it
            stops being yours.</>
          : <><b style={{ color:ink }}>One more clean day</b> and it stops being yours.</>}
          {" "}Do not get sentimental about it now.</> }
    }
    if (hits >= 3) return {
      mood: "challenge",
      tag: "this is a habit now",
      short: `${hits} times. I have stopped calling this an accident.`,
      say: `${hits} times. At this point I am not tracking a slip, I am tracking a preference. I will keep putting this in front of you until one of us gets bored, and it is not going to be me.`,
      line: <><b style={{ color:ink }}>{hits} times.</b> At this point I am not tracking a slip,
        I am tracking a preference. I will keep putting this in front of you until one of us
        gets bored, and <b style={{ color:ink }}>it is not going to be me</b>.</> }
    if (hits === 2) return {
      mood: "challenge",
      tag: "twice, and I am counting",
      short: "Twice. My money is on a third. Go on, cost me.",
      say: "Twice. Once is a slip, three times is a position, and this is the gap in between. My money is on a third. Go on, cost me.",
      line: <><b style={{ color:ink }}>Twice.</b> Once is a slip, three times is a position, and
        this is the gap in between. My money is on a third.{" "}
        <b style={{ color:ink }}>Go on, cost me.</b></> }
    if (days !== null && days <= 1) return {
      mood: "thinking",
      tag: "still warm",
      short: "You thought this an hour ago. It is still in there.",
      say: "Today. Whatever you were thinking when you picked that, you were thinking it an hour ago, which means it is still in there. Catch it while it is warm.",
      line: <><b style={{ color:ink }}>Today.</b> Whatever you were thinking when you picked
        that, you were thinking it an hour ago, which means it is still in there. Catch it
        while it is warm.</> }
    return {
      mood: "idle",
      tag: "once, so far",
      short: "Once so far. I am writing it down anyway.",
      say: "Once, so far. I am writing it down anyway. Either it never happens again and I look paranoid, or it does, and then we both know what this is.",
      line: <><b style={{ color:ink }}>Once, so far.</b> I am writing it down anyway. Either it
        never happens again and I look paranoid, or it does, and then we both know what this
        is.</> }
  }

  const Row = ({ b, i, key }) => {
    const m = getMisconception(b.id)
    if (!m) return null
    // A belief can only be argued with if some question in the bank actually
    // offers it. Every belief in the catalogue does today, but offering a
    // control that opens an empty panel is the kind of thing that survives a
    // refactor for months, so it is checked rather than assumed.
    const canDispute = getTrapQuestions(b.id).length > 0
    const isRetired = b.status === "retired"
    const fading = b.status === "fading"
    const col = isRetired ? sage : fading ? sand : warm
    const expanded = isRetired || b.id === effOpen
    const need = b.progress?.needs || {}
    const hits = Math.max(1, b.hits || 0)
    const rk = m.skill && skillRank ? skillRank[m.skill] : null
    const tn = isRetired ? null : tauntFor(b, { fading, hits, need })
    return (
      <motion.div key={key} initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }}
        transition={{ delay: Math.min(i, 6) * 0.06 }}
        onClick={!isRetired && !expanded ? () => setOpenId(b.id) : undefined}
        style={{ position:"relative", overflow:"hidden", background:card,
                 cursor: !isRetired && !expanded ? "pointer" : "default",
                 border:`1.5px solid ${col}${isRetired ? "33" : expanded ? "66" : "3a"}`,
                 borderLeft:`${expanded ? 8 : 4}px ${fading ? "dashed" : "solid"} ${col}`,
                 borderRadius:18,
                 padding: expanded ? "1.4rem 1.5rem 1.45rem" : "1.05rem 1.3rem 1.1rem",
                 marginBottom: expanded ? "3.2rem" : "1.5rem",
                 opacity: isRetired ? 0.72 : 1,
                 transition:"padding 0.2s",
                 boxShadow: isRetired || !expanded ? "none"
                   : darkMode ? `0 14px 38px ${col}22` : `0 14px 36px ${col}18` }}>

        {/* Counted, so a stack reads as a list of separate things. */}
        <div aria-hidden="true"
          style={{ position:"absolute", top:-16, right:8, fontFamily:SERIF,
                   fontSize: expanded ? "5.2rem" : "3.4rem", fontWeight:800, lineHeight:1,
                   color:col, opacity: darkMode ? 0.14 : 0.09, pointerEvents:"none" }}>
          {String(i + 1).padStart(2, "0")}
        </div>

        <div style={{ position:"relative", display:"flex", alignItems:"center", gap:"0.55rem",
                      flexWrap:"wrap", marginBottom:"0.9rem", paddingRight:"3.4rem" }}>
          {/* A closed card wears Pi's verdict instead of the state name, so
              a stack of three reads as three different situations at a
              glance rather than three identical labels. */}
          <span style={{ ...MONO, fontSize:"1.02rem", fontWeight:800, letterSpacing:"0.14em",
                         textTransform:"uppercase", color:"#fff", background:col,
                         borderRadius:999, padding:"0.3rem 0.85rem" }}>
            {isRetired ? "closed"
              : !expanded ? tn.tag
              : fading ? "on the way out" : "you still think this"}
          </span>

          {!isRetired && (
            <span style={{ display:"inline-flex", alignItems:"center", gap:"0.45rem" }}>
              <span style={{ display:"inline-flex", gap:3, alignItems:"center" }}>
                {Array.from({ length: Math.min(hits, 6) }).map((_, k) => (
                  <span key={k} style={{ width:7, height:7, borderRadius:"50%", background:col }} />
                ))}
              </span>
              <span style={{ ...MONO, fontSize:"0.98rem", color:ink2 }}>
                {hits > 6 ? `${hits} times` : `${hits} time${hits === 1 ? "" : "s"}`}
                {" · "}{ago(b.lastHit)}
              </span>
            </span>
          )}
          {isRetired && (
            <span style={{ ...MONO, fontSize:"0.98rem", color:ink2 }}>
              {b.disputesWon > 0 && b.lastDispute && b.lastDispute.won
                ? <>closed {ago(b.retiredAt)} · you argued for it</>
                : <>closed {ago(b.retiredAt)}</>}
            </span>
          )}
          {/* A belief contested and not shaken is a different object from
              one simply kept getting wrong, and the card does not flatten
              the two into the same dot count. */}
          {!isRetired && b.disputesLost > 0 && (
            <span style={{ ...MONO, fontSize:"1.02rem", fontWeight:700, color:col,
                           border:`1.5px solid ${col}66`, borderRadius:999,
                           padding:"0.18rem 0.6rem" }}>
              {b.disputesLost === 1 ? "you argued, it held"
                : `you argued ${b.disputesLost} times, it held`}
            </span>
          )}
          {b.heldAgain > 0 && !isRetired && (
            <span style={{ ...MONO, fontSize:"1.02rem", fontWeight:700, color:sand,
                           border:`1.5px solid ${sand}66`, borderRadius:999,
                           padding:"0.18rem 0.6rem" }}>
              came back after closing
            </span>
          )}
        </div>

        {/* Pi goes first. */}
        {!isRetired && expanded && (
          <div style={{ position:"relative", marginBottom:"1.15rem", borderRadius:14,
                        background: darkMode ? `${col}16` : `${col}0d`,
                        border:`1.5px solid ${col}33`,
                        padding:"0.95rem 1.1rem 1rem" }}>
            <PiSays id={`b-${b.id}`} text={tn.say} mood={tn.mood} dark={darkMode}
              mark markCol={col}>
              <span style={{ fontSize:"clamp(1.16rem,3.5vw,1.32rem)", color:ink2,
                             lineHeight:1.6 }}>{tn.line}</span>
            </PiSays>
          </div>
        )}

        {/* The claim, set as the quotation it is, on its own tinted ground so
            it is plainly a thing being held up rather than page text.
            The ground is the WRONG colour rather than the card's, because the
            correction underneath carries the card's colour and the two were
            ending up near enough in weight and hue that the eye had to read
            both to find out which was which. Every other place in this app
            that puts a wrong thing beside a right one marks them in red and
            green; this one now does too. */}
        <div style={{ position:"relative", display:"flex", gap:"0.5rem",
                      alignItems:"flex-start", borderRadius:"0 14px 14px 0",
                      borderLeft: isRetired ? "none" : `4px solid ${bad}`,
                      background: isRetired ? "transparent"
                        : (darkMode ? `${bad}16` : `${bad}0d`),
                      padding: isRetired ? 0 : "0.8rem 1rem 0.85rem 0.85rem" }}>
          <span aria-hidden="true"
            style={{ fontFamily:SERIF, fontSize:"2.7rem", fontWeight:800,
                     color: isRetired ? col : bad,
                     lineHeight:0.78, flexShrink:0, opacity:0.5 }}>&ldquo;</span>
          <div style={{ fontFamily:SERIF, fontSize:"clamp(1.34rem,4.6vw,1.6rem)",
                        fontWeight:700, color:ink, lineHeight:1.42, minWidth:0,
                        textDecoration: isRetired ? "line-through" : "none" }}>
            {isRetired ? m.you : chipMaths(m.you, col, darkMode)}
          </div>
        </div>

        {/* The collapsed state. Everything a reader needs to decide
            whether to open this one and nothing else: the claim above, and
            one line saying what opening it gets them. */}
        {!isRetired && !expanded && (
          <div style={{ position:"relative", marginTop:"1rem", display:"flex",
                        alignItems:"center", gap:"0.9rem", flexWrap:"wrap" }}>
            <span style={{ display:"inline-flex", alignItems:"center", gap:"0.6rem",
                           minWidth:0, flex:"1 1 260px" }}>
              <span aria-hidden="true" style={{ flexShrink:0, width:26, height:26,
                borderRadius:8, display:"grid", placeItems:"center", ...MONO,
                fontSize:"1rem", fontWeight:800, color:col,
                background: darkMode ? `${col}22` : `${col}14`,
                border:`1px solid ${col}44` }}>{"\u03c0"}</span>
              <span style={{ fontSize:"1.12rem", color:ink2, lineHeight:1.5,
                             fontStyle:"italic", minWidth:0 }}>{tn.short}</span>
            </span>
            <button onClick={() => setOpenId(b.id)}
              style={{ display:"inline-flex", alignItems:"center", gap:"0.55rem",
                       background:"none", border:`1.5px solid ${col}66`, borderRadius:999,
                       padding:"0.5rem 1.05rem", minHeight:44, cursor:"pointer",
                       fontFamily:"inherit", color:col, ...MONO, fontSize:"1rem",
                       fontWeight:800, letterSpacing:"0.08em", whiteSpace:"nowrap" }}>
              open it →
            </button>
          </div>
        )}

        {expanded && (
          <>
          {!isRetired && (
            <>
              {/* The hinge. A label over a paragraph only says the two
                  blocks are related; a badge sitting ON the line between them
                  says they disagree, which is the only thing a misconception
                  card is about. Same connector language as the consequence
                  chains in the chapters. */}
              <div style={{ position:"relative", display:"flex", alignItems:"center",
                            gap:"0.7rem", margin:"1rem 0 0.75rem" }}>
                <span style={{ flex:1, height:1.5, background:`${col}3a`, borderRadius:1 }} />
                <span style={{ ...MONO, fontSize:"0.95rem", fontWeight:800, letterSpacing:"0.18em",
                               textTransform:"uppercase", color:"#fff", background:col,
                               borderRadius:999, padding:"0.22rem 0.85rem", flexShrink:0 }}>
                  but
                </span>
                <span style={{ flex:1, height:1.5, background:`${col}3a`, borderRadius:1 }} />
              </div>
              {/* The correction is the payload of the whole card, so it gets
                  the ground and the rail the claim above it has, one step
                  larger, with the maths inside it lifted out, and its steps
                  numbered where there is more than one of them. */}
              <div style={{ position:"relative", borderRadius:"0 14px 14px 0",
                            borderLeft:`4px solid ${col}`,
                            background: darkMode ? `${col}10` : `${col}09`,
                            padding:"0.9rem 1.05rem 0.95rem 0.95rem" }}>
                {(() => {
                  const parts = SENTENCES(m.but)
                  if (parts.length < 2) {
                    return (
                      <div style={{ fontSize:"clamp(1.24rem,3.9vw,1.36rem)", color:ink,
                                    lineHeight:1.68 }}>
                        {chipMaths(m.but, col, darkMode)}
                      </div>
                    )
                  }
                  return (
                    <div style={{ display:"grid", gap:"0.75rem" }}>
                      {parts.map((part, i) => {
                        const last = i === parts.length - 1
                        return (
                          <div key={i} style={{ display:"flex", gap:"0.8rem",
                                                alignItems:"flex-start" }}>
                            <span aria-hidden="true" style={{ flexShrink:0, width:26, height:26,
                              borderRadius:9, display:"grid", placeItems:"center", ...MONO,
                              fontSize:"0.88rem", fontWeight:800, color:"#fff", marginTop:"0.15rem",
                              background: last ? col : ink2 }}>
                              {i + 1}
                            </span>
                            <span style={{ fontSize:"clamp(1.2rem,3.7vw,1.32rem)", color:ink,
                                           lineHeight:1.6, minWidth:0,
                                           fontWeight: last ? 700 : 400 }}>
                              {chipMaths(part, col, darkMode)}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )
                })()}
              </div>
            </>
          )}

          {/* Where the belief is costing the reader, drawn. A chip that
              names a skill and stops says less than that skill placed on the
              same ladder the page above draws it on, with its place in the
              ranking, which makes "drags down" a measurement and not a
              verb. */}
          {!isRetired && rk && (
            <div style={{ position:"relative", marginTop:"1.05rem", borderRadius:13,
                          border:`1.5px solid ${bdr}`, padding:"0.7rem 0.9rem 0.8rem",
                          background: darkMode ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.015)" }}>
              <div style={{ display:"flex", alignItems:"baseline", justifyContent:"space-between",
                            gap:"0.6rem", flexWrap:"wrap", marginBottom:"0.45rem" }}>
                <span style={{ ...MONO, fontSize:"0.92rem", fontWeight:800, letterSpacing:"0.16em",
                               textTransform:"uppercase", color:ink2 }}>
                  what it is costing you
                </span>
                <span style={{ ...MONO, fontSize:"1.02rem", color:ink2 }}>
                  <b style={{ color:ink }}>{rk.rank}</b> of {rk.total} on the shape
                </span>
              </div>
              <div style={{ display:"flex", alignItems:"center", gap:"0.7rem", flexWrap:"wrap" }}>
                <span style={{ fontFamily:SERIF, fontSize:"1.42rem", fontWeight:800, color:ink,
                               lineHeight:1.2, minWidth:0 }}>{rk.label}</span>
                <span style={{ fontFamily:SERIF, fontSize:"1.72rem", fontWeight:800, color:col,
                               lineHeight:1.1, letterSpacing:"-0.02em" }}>{rk.rating}</span>
              </div>
              <div style={{ position:"relative", height:7, borderRadius:4, marginTop:"0.5rem",
                            background: darkMode ? "#241f18" : "#ece4d6", overflow:"hidden" }}>
                <div style={{ position:"absolute", left:0, top:0, bottom:0, borderRadius:4,
                              width:`${Math.max(3, Math.min(100, ((rk.total - rk.rank + 1) / rk.total) * 100))}%`,
                              background:col }} />
              </div>
            </div>
          )}

          {/* The repair is the first door. "Take it apart" sends the reader
              to the slide the idea was built on, which is the right second
              step and a strange first one: it drops them into a chapter
              without the thing they came here about. The repair opens with
              this belief, what it makes them do, a machine, and a retest. */}
          {!isRetired && onOpenRepair && (
            <div style={{ position:"relative", marginTop:"1.05rem" }}>
              <motion.button whileHover={{ y:-2, boxShadow:`0 12px 30px ${col}55` }}
                whileTap={{ scale:0.97 }} onClick={() => onOpenRepair(b.id)}
                style={{ background:col, border:"none", borderRadius:13,
                         padding:"0.85rem 1.4rem", color:"#fff", fontWeight:800,
                         fontSize:"1.14rem", cursor:"pointer", fontFamily:"inherit",
                         minHeight:52, boxShadow:`0 6px 22px ${col}4a` }}>
                Open the repair →
              </motion.button>
            </div>
          )}

          {/* A button, a chapter name and a sentence describing the slide,
              all on one wrapping row, arrive as a single run-on string with no
              way to tell which part is the name and which is the description.
              They are three different things, so they go on three lines inside
              a block that says what the block is. */}
          {!isRetired && m.fix && (
            <div style={{ position:"relative", marginTop:"1.05rem", borderRadius:13,
                          border:`1.5px solid ${bdr}`, padding:"0.75rem 0.95rem 0.85rem",
                          background: darkMode ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.015)" }}>
              <div style={{ ...MONO, fontSize:"0.84rem", fontWeight:800, letterSpacing:"0.16em",
                            textTransform:"uppercase", color:ink2, marginBottom:"0.5rem" }}>
                where this is taught
              </div>
              <div style={{ fontFamily:SERIF, fontSize:"1.2rem", fontWeight:700, color:ink,
                            lineHeight:1.3, marginBottom:"0.3rem" }}>
                {MODULE_NAME[m.fix.mod] || `Module ${m.fix.mod}`}
              </div>
              {/* Measured: 198 of the 203 of these open in lower case, because
                  every one of them was written to follow "Read the slide" on
                  the same line and finish that sentence. Given a line of its
                  own it reads as a sentence with its opening missing, so the
                  arrow supplies what the old layout used to: inside that
                  chapter, this is the slide. */}
              <div style={{ display:"flex", gap:"0.5rem", alignItems:"flex-start" }}>
                <span aria-hidden="true" style={{ ...MONO, color:col, flexShrink:0,
                                                  fontSize:"1rem", lineHeight:1.6 }}>
                  &#8627;
                </span>
                <span style={{ fontSize:"1.06rem", color:ink2, lineHeight:1.55,
                               fontStyle:"italic", minWidth:0 }}>
                  {m.fix.what}
                </span>
              </div>
              {onOpenFix && (
                <motion.button whileHover={{ y:-2, boxShadow:`0 10px 26px ${col}55` }}
                  whileTap={{ scale:0.97 }}
                  onClick={() => onOpenFix(m.fix)}
                  style={{ marginTop:"0.75rem",
                           background:"none", border:`1.5px solid ${col}77`, borderRadius:12,
                           padding:"0.6rem 1.1rem", color:textSafe(col, darkMode), fontWeight:700,
                           minHeight:46, fontSize:"1.04rem", cursor:"pointer",
                           fontFamily:"inherit" }}>
                  Read the slide →
                </motion.button>
              )}
            </div>
          )}

          {/* The third control, and the only one that does not involve
              Kaus's opinion at all. "Take it apart" sends the reader to a
              slide, and the dispute control sends them to a question Kaus
              picked. This one sends them to a number line with nothing on
              it, where they draw what the belief says should be true and
              arithmetic either agrees or does not. Offered only where a
              trial has actually been written, because a button that leads to
              an empty page is worse than no button. */}
          {!isRetired && onPutToWork && CLAIM_IDS.includes(b.id) && (
            <div style={{ marginTop:"1.1rem", display:"inline-flex", marginRight:"0.7rem" }}>
              <button onClick={() => onPutToWork(b.id)}
                style={{ background:"none", border:`1.5px dashed ${col}77`, borderRadius:11,
                         padding:"0.6rem 1.05rem", color:col, fontWeight:700, minHeight:44,
                         fontSize:"1.06rem", cursor:"pointer", fontFamily:"inherit" }}>
                Put it to work on a real one →
              </button>
            </div>
          )}

          {/* The reply. Deliberately the quieter of the two controls: taking
              the belief apart in the chapter is the thing most readers should
              do, and arguing is for the reader who has actually read the
              sentence and does not recognise themselves in it. It costs
              nothing to offer and it is the only control on this page that
              can make Kaus wrong. */}
          {!isRetired && canDispute && (
            <div style={{ position:"relative", marginTop:"1.1rem",
                          display: disputing === b.id ? "block" : "inline-flex" }}>
              {/* The button stays rather than removing itself on click,
                  which would drop keyboard focus on the floor. It says what
                  it did, and closes the panel again if pressed a second
                  time. */}
              <button onClick={() => setDisputing(d => (d === b.id ? null : b.id))}
                aria-expanded={disputing === b.id}
                style={{ background:"none",
                         border:`1.5px ${disputing === b.id ? "solid" : "dashed"} ${col}77`,
                         borderRadius:11, padding:"0.5rem 0.95rem", color:col, fontWeight:700,
                         fontSize:"1.04rem", cursor:"pointer", fontFamily:"inherit" }}>
                {disputing === b.id ? "Never mind" : "This is not what I think"}
              </button>
              <AnimatePresence>
                {disputing === b.id && (
                  <SettleIt key={b.id} misId={b.id} col={col} dark={darkMode} ink={ink} ink2={ink2}
                    card={card} bdr={bdr} mono={MONO} serif={SERIF} tried={b.disputes || 0}
                    avoid={b.hitQids || []}
                    onDone={() => { setDisputing(null); setTick(t => t + 1) }} />
                )}
              </AnimatePresence>
            </div>
          )}

          {!isRetired && fading && (
            <div style={{ position:"relative", marginTop:"0.9rem", borderRadius:11,
                          border:`1.5px dashed ${sand}66`, padding:"0.6rem 0.85rem",
                          ...MONO, fontSize:"1rem", color:ink2, lineHeight:1.6 }}>
              To close it: {need.more > 0 ? `${Math.ceil(need.more)} more clean answer${Math.ceil(need.more) === 1 ? "" : "s"} on questions that offer it` : "enough clean answers"}
              {need.days > 0 ? `, on ${need.days} more day${need.days === 1 ? "" : "s"}` : ""}
              {need.settle ? ", and one of them a few days after the last slip" : ""}.
            </div>
          )}
          </>
        )}
      </motion.div>
    )
  }


  const quiet = {
    background:"none", border:`1.5px solid ${bdr}`, borderRadius:999,
    padding:"0.45rem 0.95rem", color:ink2, fontSize:"1rem", fontWeight:600,
    cursor:"pointer", fontFamily:"inherit",
  }

  return (
    <Shell>
      {/* The idea under this panel is the most unusual thing in the whole
          project, and four lines of grey body text is how a reader is made
          to scroll past their own mind. It leads, at the size the idea is
          worth. */}
      <div style={{ fontFamily:SERIF, fontSize:"clamp(1.45rem,4.6vw,1.9rem)", fontWeight:700,
                    color:ink, lineHeight:1.3, letterSpacing:"-0.015em",
                    marginBottom:"0.7rem", maxWidth:760 }}>
        Kaus does not keep a record of your mistakes. It keeps a record of your reasons.
      </div>
      <div style={{ fontSize:"clamp(1.14rem,3.4vw,1.26rem)", color:ink2, lineHeight:1.7,
                    marginBottom:"1.6rem", maxWidth:760 }}>
        Every wrong option in this app is a{" "}
        <b style={{ color:ink }}>named idea, written down before you ever saw it</b>. So
        choosing one is not a miss, it is a statement: you picked the answer that only makes
        sense if you think this. Nothing below was inferred from a low score, and nothing was
        guessed at. Each line is a sentence you acted on, and you will either recognise
        yourself in it or want to argue with it. Both of those are the point, and only one
        page in this app lets you prove Kaus wrong.
      </div>

      {/* Naming the skill each belief corrupts and stopping there is a
          label, not a finding. Given the ranking from the page above, there
          is exactly one thing here that nobody else can say: whether the
          dents in that shape have a reason sitting underneath them. Pi says
          that and nothing else, in writing, with no auto-speech, because a
          page about the reader's own mistakes should not start talking at
          them. It appears only when there is a real link to report, and the
          wording follows the data rather than flattering it. */}
      {(() => {
        if (!live.length) return null
        const hits = []
        for (const b of live) {
          const m = getMisconception(b.id)
          const r = m && m.skill && skillRank ? skillRank[m.skill] : null
          if (r) hits.push(r)
        }
        let msg = null
        if (!hits.length && skillRank) {
          msg = <>Not one of these has reached the shape above yet. A belief only moves a
            rating once it has cost you enough answers to be noticed, so this page sees it
            first, and by some distance.</>
        } else if (hits.length) {
          hits.sort((a, b2) => b2.rank - a.rank)     // weakest point first
          const w = hits[0]
          const others = [...new Set(hits.slice(1).map(h => h.label))]
          const where = w.rank === w.total
            ? <>is the point closest to the centre up there, and one of the reasons is sitting
                  right here</>
            : w.rank > w.total / 2
              ? <>sits in the weaker half of the shape above, and this is part of what holds
                  it there</>
              : <>is one of your stronger points up there, which is the part worth noticing: a
                  belief can live perfectly well inside a skill you are otherwise good at</>
          msg = <><b style={{ color: ink }}>{w.label}</b> {where}.
            {others.length > 0 && <> The rest of what is open here{" "}
              {others.length === 1 ? <>sits under <b style={{ color: ink }}>{others[0]}</b></>
                : <>is spread across <b style={{ color: ink }}>{others.length}</b> other
                    points</>}.</>}</>
        }
        if (!msg) return null
        return (
          <div style={{ display: "flex", alignItems: "flex-start", gap: "1.45rem",
                        flexWrap: "wrap", marginBottom: "1.5rem",
                        padding: "1.15rem 1.3rem 1.2rem",
                        borderRadius: 16, border: `1.5px solid ${warm}55`,
                        background: darkMode ? `${warm}12` : `${warm}09` }}>
            {/* the sprite draws its thought dots outside its own box, so it
                gets a column of its own rather than a flex gap to fight
                over */}
            <div style={{ flexShrink: 0, width: 60, marginTop: "-0.2rem" }}>
              <Coach mood="thinking" size={56} showBubble={false} autoSpeak={false}
                dark={darkMode} />
            </div>
            <div style={{ flex: "1 1 240px", minWidth: 0 }}>
              <div style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800,
                            letterSpacing: "0.16em", textTransform: "uppercase", color: warm,
                            marginBottom: "0.45rem" }}>
                what this says about the shape
              </div>
              <div style={{ fontSize: "clamp(1.16rem,3.4vw,1.28rem)", color:ink2,
                            lineHeight: 1.65 }}>{msg}</div>
              {/* The skills under fire, named with their place in the
                  ranking rather than left inside the sentence. Two chips
                  answer which two to work on without anybody having to hold
                  the paragraph in their head. */}
              {hits.length > 0 && (
                <div style={{ display:"flex", flexWrap:"wrap", gap:"0.45rem",
                              marginTop:"0.75rem" }}>
                  {[...new Map(hits.map(h => [h.label, h])).values()].map(h => (
                    <span key={h.label} style={{ display:"inline-flex", alignItems:"baseline",
                      gap:"0.5rem", border:`1.5px solid ${warm}55`, borderRadius:999,
                      background: darkMode ? `${warm}14` : `${warm}0b`,
                      padding:"0.3rem 0.85rem" }}>
                      <b style={{ fontSize:"1.04rem", color:ink, fontWeight:700 }}>{h.label}</b>
                      <span style={{ ...MONO, fontSize:"1rem", color:ink2 }}>
                        {h.rank} of {h.total} · {h.rating}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )
      })()}

      {live.map((b, i) => Row({ b, i, key: b.id }))}

      {showRetired && retired.length > 0 && (
        <div style={{ marginTop:"1.4rem" }}>
          <div style={{ ...MONO, fontSize:"1.02rem", fontWeight:800,
                        letterSpacing:"0.14em", textTransform:"uppercase", color:sage,
                        marginBottom:"0.7rem" }}>
            Closed
          </div>
          {/* The ghost numerals continue the count here rather than
              restarting at 01, which would show two 01s and two 02s on an
              expanded page. */}
          {retired.map((b, i) => Row({ b, i: live.length + i, key: b.id }))}
        </div>
      )}

      {/* The account note says outright that signing in costs the reader
          nothing, that its only purpose is to make the thing they are
          already using work better, and WHY that is so. An account asked for
          without a reason reads as a toll gate, and a reader who suspects a
          toll gate stops believing the rest of the page. So: what it is for,
          what it does not ask, what happens without it, and a way to make it
          go away for good. It appears only once there are three open
          threads, when losing them would actually cost something. */}
      {/* The whole note waits for a real `onCreateAccount` handler.
          SkillsPage does not pass one, because accounts do not exist yet,
          and without the guard the page spends two paragraphs making the
          case for signing in and then offers exactly one button, "No
          thanks". Making an argument and withholding the thing it argues for
          is worse than saying nothing. */}
      {live.length >= 3 && !noteHidden && onCreateAccount && (
        <div style={{ marginTop:"1.4rem", background: darkMode ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.02)",
                      border:`1.5px solid ${bdr}`, borderRadius:14, padding:"1.15rem 1.3rem" }}>
          <div style={{ fontFamily:SERIF, fontSize:"1.36rem", fontWeight:700,
                        color:ink, lineHeight:1.4, marginBottom:"0.55rem" }}>
            This map lives in this browser, and nowhere else.
          </div>

          <div style={{ fontSize:"1.15rem", color:ink2, lineHeight:1.7, marginBottom:"0.6rem" }}>
            An account would carry it, and carrying it is the only thing an account does here.
            There is nothing to set up and nothing to pay, no plan to choose, no verification to
            sit through, and no part of Kaus that opens only once you have one. Nothing on this
            page is shared with anyone, and nothing is sold to anyone, because none of it is
            worth anything to anyone but you.
          </div>

          <div style={{ fontSize:"1.15rem", color:ink2, lineHeight:1.7 }}>
            The reason it is worth offering at all: this page is the one part of Kaus that gets
            better the longer you use it. The chapters read the same on your first visit and your
            fiftieth. These {live.length} open threads do not. They were built out of what you
            actually did, they are what lets the next session start somewhere useful instead of
            somewhere random, and they are exactly what a cleared browser destroys and a second
            device never sees.
          </div>

          <div style={{ display:"flex", alignItems:"center", gap:"0.7rem", flexWrap:"wrap",
                        marginTop:"0.95rem" }}>
            {onCreateAccount && (
              <motion.button whileHover={{ y:-2, boxShadow:`0 10px 24px ${sage}55` }}
                whileTap={{ scale:0.97 }} onClick={onCreateAccount}
                style={{ background:sage, border:"none", borderRadius:12, padding:"0.68rem 1.15rem",
                         color:"#fff", fontWeight:800, fontSize:"1.08rem", cursor:"pointer",
                         fontFamily:"inherit", boxShadow:`0 5px 18px ${sage}44` }}>
                Keep this across devices
              </motion.button>
            )}
            <button onClick={hideNote} style={quiet}>No thanks, and do not ask again</button>
          </div>
        </div>
      )}

      {/* There is no control here for deleting the record. The record is not
          a liability the reader needs an escape hatch from: it is the single
          most valuable thing this app holds about them, and the only copy. A
          control whose whole function is to destroy it, sitting one tap
          under the last card, is a trap dressed as a courtesy. What stands
          in its place is the one sentence worth saying about it. */}
      <div style={{ marginTop:"2rem", padding:"1.15rem 1.3rem 1.2rem", borderRadius:16,
                    border:`1.5px solid ${bdr}`,
                    background: darkMode ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.015)" }}>
        <div style={{ ...MONO, fontSize:"0.95rem", fontWeight:800, letterSpacing:"0.15em",
                      textTransform:"uppercase", color:sage, marginBottom:"0.45rem" }}>
          why nothing here is ever deleted
        </div>
        <div style={{ fontSize:"clamp(1.1rem,3.2vw,1.2rem)", color:ink2, lineHeight:1.68 }}>
          <b style={{ color:ink }}>Getting past a trap once is not the same as having stopped
          believing the thing that set it.</b> So nothing is removed the moment you answer it
          correctly. A cause goes quiet on its own, after enough clean answers, spread over
          enough separate days, with one of them well after the last slip. That is also why
          this record is kept on your device and shown to nobody: it is only useful if it is
          allowed to be unflattering.
        </div>
      </div>
    </Shell>
  )
}
