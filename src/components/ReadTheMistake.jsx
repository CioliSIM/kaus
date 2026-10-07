import { motion, AnimatePresence } from "framer-motion"
import { useEffect, useRef, useState } from "react"
import { getDiagnosisItem } from "./Module"
import { getMisconception } from "./misconceptions"
import { getLiveBeliefs, recordDiagnosis } from "./useMisconceptions"
import { PiSays } from "./Coach"
import Panel, { chipMaths } from "./Panel"
import PracticeVisual from "./PracticeVisual"
import { textSafe } from "./PlayCard"

// ── ReadTheMistake ───────────────────────────────────────────────────────────
// Every question in this project, in every chapter, asks the same thing of
// the learner: produce the right answer. That is the whole assessment
// vocabulary of this field, and it is narrow. Of everything surveyed, only
// two mechanics anywhere ask a learner for something else, and both are
// classroom activities that need a second student in the room.
//
// This asks for a diagnosis. Here is a question, here is the answer
// somebody gave, and here are three beliefs, one of which produced it.
// Naming the wrong idea is a different act from avoiding it: the mistake
// has to be picked up and looked at rather than stepped round, and it is
// the one thing that can be done with a misconception to show it is no
// longer held from the inside.
//
// It costs nothing in new content, which is the point. The bank already
// maps every wrong option to a named belief, so this reads the map that
// grading uses and turns one row of it into a question. And it is pointed,
// by default, at the beliefs the learner is currently holding: being shown
// your own mistake with somebody else's name on it is the cheapest way to
// start seeing it from the outside.
//
// The evidence it produces is deliberately the weakest in the model. A
// correct diagnosis clears at the assisted weight and can never retire a
// belief on its own, because the mathematics was never asked for. A wrong
// diagnosis creates nothing at all: failing to name a belief is not the
// same as holding it, and only an act impossible without holding one may
// create one.

const SERIF = "'Fraunces',serif"
const MONO  = { fontFamily: "'DM Mono',monospace" }

export default function ReadTheMistake({ darkMode, onOpenFix, onStoreChanged }) {
  const ink  = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"
  const card = darkMode ? "#161410" : "#ffffff"
  const warm = darkMode ? "#d4703a" : "#c8602a"
  const sage = darkMode ? "#4e9e7e" : "#2D5A4E"
  const bad  = darkMode ? "#d1604b" : "#b5442f"
  const sand = darkMode ? "#c9a227" : "#a8893e"
  const sandT = textSafe(sand, darkMode)

  const [seen, setSeen] = useState([])
  const [item, setItem] = useState(null)
  const [picked, setPicked] = useState(null)
  const [round, setRound] = useState(0)
  const [score, setScore] = useState({ right: 0, total: 0 })
  // A ref rather than the state, because two taps inside one React batch
  // both read the same render's `picked`, which scores one answer twice and
  // makes the header read "1 of 2 named" after a single choice.
  const locked = useRef(false)
  // And a second one for advancing, cleared once the new question has
  // actually rendered. Without it, two taps on "another one" burn two items
  // and mark one as seen that nobody ever saw.
  const advancing = useRef(false)
  useEffect(() => { advancing.current = false }, [round])

  function next() {
    if (advancing.current) return
    advancing.current = true
    const held = getLiveBeliefs().map(b => b.id)
    const it = getDiagnosisItem({ prefer: held, exclude: seen })
    setItem(it)
    setPicked(null)
    if (it) setSeen(s => [...s, it.key].slice(-40))
    setRound(r => r + 1)
    locked.current = false
  }

  function choose(id) {
    if (locked.current || picked || !item) return
    locked.current = true
    setPicked(id)
    const right = id === item.id
    setScore(s => ({ right: s.right + (right ? 1 : 0), total: s.total + 1 }))
    if (right) {
      const r = recordDiagnosis({ id, correct: true, qid: item.question })
      // Tell the beliefs panel above that the shared model has moved, so a
      // belief cleared here stops claiming to be held up there.
      if (r && onStoreChanged) onStoreChanged()
    }
  }

  // The closed and the open state write their own headings. The invitation
  // needs a whole block to make its case and the drill needs a scoreboard
  // beside the title, and a shared heading component serving both ends up
  // serving neither. What they do share is the rule: ONE TITLE, in both
  // states, so the drill never looks like a different feature once it
  // opens.

  // ── the closed state ───────────────────────────────────────────────────────
  // The most unusual thing on the page must not be announced in a heading
  // and two grey paragraphs. Almost nothing in this field asks a learner to
  // name a wrong idea rather than avoid one, so the invitation says so and
  // shows the three parts of the drill before asking for the click.
  if (!item) {
    const PARTS = [
      { n: "01", k: "a question", v: "an ordinary one, out of the same bank you practise on" },
      { n: "02", k: "an answer", v: "wrong, and given by somebody who had a reason for it" },
      { n: "03", k: "three beliefs", v: "one of them is the reason. Name it." },
    ]
    return (
      <div style={{ marginBottom:"2.5rem" }}>
        <div style={{ borderRadius:22, border:`1.5px solid ${warm}55`,
                      borderLeft:`8px solid ${warm}`,
                      padding:"clamp(1.4rem,4vw,2.2rem) clamp(1.3rem,4vw,2.2rem)",
                      background: darkMode
                        ? `linear-gradient(150deg, ${warm}16, rgba(255,255,255,0.015))`
                        : `linear-gradient(150deg, ${warm}0e, rgba(0,0,0,0.012))` }}>
          <div style={{ display:"flex", alignItems:"baseline", justifyContent:"space-between",
                        flexWrap:"wrap", gap:"0.7rem", marginBottom:"0.5rem" }}>
            <span style={{ ...MONO, fontSize:"1rem", fontWeight:800, letterSpacing:"0.16em",
                           textTransform:"uppercase", color:warm }}>
              the one question in Kaus that is not about you
            </span>
            {score.total > 0 && (
              <span style={{ ...MONO, fontSize:"1.02rem", fontWeight:800, color:"#fff",
                             background:warm, borderRadius:999, padding:"0.22rem 0.72rem",
                             letterSpacing:"0.1em", whiteSpace:"nowrap" }}>
                {score.right} OF {score.total} NAMED
              </span>
            )}
          </div>
          <h2 style={{ fontFamily:SERIF, fontSize:"clamp(2.1rem,6.6vw,2.8rem)", fontWeight:700,
                       color:ink, margin:"0 0 0.7rem", letterSpacing:"-0.02em",
                       lineHeight:1.1 }}>
            Read the mistake
          </h2>
          <div style={{ fontFamily:SERIF, fontSize:"clamp(1.42rem,4.4vw,1.85rem)",
                        fontWeight:700, color:ink, lineHeight:1.3, letterSpacing:"-0.015em",
                        marginBottom:"0.75rem", maxWidth:760 }}>
            Every other question in this app asks you for the right answer. This one asks you
            to name somebody else's wrong one.
          </div>
          <div style={{ fontSize:"clamp(1.14rem,3.4vw,1.26rem)", color:ink2, lineHeight:1.7,
                        marginBottom:"1.4rem", maxWidth:760 }}>
            Avoiding a mistake and <b style={{ color:ink }}>recognising</b> one are not the
            same skill, and only the second proves you are looking at the idea from outside
            rather than standing inside it. So this drill hands you the idea and asks for its
            name, and it leans, deliberately, toward whatever is still open on your own list.
          </div>

          <div style={{ display:"grid", gap:"0.8rem", marginBottom:"1.6rem",
                        gridTemplateColumns:"repeat(auto-fit,minmax(215px,1fr))" }}>
            {PARTS.map(p => (
              <div key={p.n} style={{ borderRadius:15, border:`1.5px solid ${warm}44`,
                                      background: darkMode ? "rgba(255,255,255,0.03)"
                                                           : "rgba(255,255,255,0.55)",
                                      padding:"1rem 1.1rem 1.1rem" }}>
                <div style={{ ...MONO, fontSize:"1.6rem", fontWeight:800, color:warm,
                              lineHeight:1, opacity:0.45, marginBottom:"0.45rem" }}>
                  {p.n}
                </div>
                <div style={{ ...MONO, fontSize:"1rem", fontWeight:800, letterSpacing:"0.13em",
                              textTransform:"uppercase", color:warm, marginBottom:"0.35rem" }}>
                  {p.k}
                </div>
                <div style={{ fontSize:"1.1rem", color:ink2, lineHeight:1.55 }}>{p.v}</div>
              </div>
            ))}
          </div>

          <motion.button whileHover={{ y:-2, boxShadow:`0 12px 30px ${warm}55` }}
            whileTap={{ scale:0.97 }} onClick={next}
            style={{ background:warm, border:"none", borderRadius:14,
                     padding:"0.95rem 1.7rem", color:"#fff", fontWeight:800,
                     fontSize:"clamp(1.14rem,3.4vw,1.28rem)", cursor:"pointer",
                     fontFamily:"inherit", minHeight:54,
                     boxShadow:`0 6px 22px ${warm}4a` }}>
            {score.total > 0 ? "Another one →" : "Show me one →"}
          </motion.button>
        </div>
      </div>
    )
  }

  const truth = getMisconception(item.id)
  const done = picked !== null
  const right = done && picked === item.id

  // Pi runs the drill. Being handed somebody else's wrong answer and three
  // suspects is a game, and a silent form deals it out like paperwork.
  const brief = !done
    ? (score.total === 0
        ? { mood:"challenge",
            say: "Three ideas. One of them produced that answer, and the other two are not obviously innocent. Go on, name the guilty one.",
            line: <>Three ideas. <b style={{ color:ink }}>One of them produced that answer</b>,
              and the other two are not obviously innocent. Go on, name the guilty one.</> }
        : score.right === score.total
          ? { mood:"challenge",
              say: `${score.right} out of ${score.total}. I would like it on the record that I have been choosing gently. This one less so.`,
              line: <><b style={{ color:ink }}>{score.right} out of {score.total}.</b> I would
                like it on the record that I have been choosing gently. This one less so.</> }
          : { mood:"thinking",
              say: "Another one. Reading a wrong answer backwards is harder than getting it right, which is exactly why it is worth the minute.",
              line: <>Another one. Reading a wrong answer backwards is harder than getting it
                right, which is <b style={{ color:ink }}>exactly why it is worth the
                minute</b>.</> })
    : right
      ? { mood:"correct",
          say: "Named it. That is the part that transfers: you can only dodge an idea you can recognise, and you just recognised one with somebody else's name on it.",
          line: <><b style={{ color:sage }}>Named it.</b> That is the part that transfers. You
            can only dodge an idea you can recognise, and you just recognised one with
            somebody else's name on it.</> }
      : { mood:"idle",
          say: "Not that one. Read the two of them again side by side. The difference between them is the whole lesson, and it is worth more than the answer was.",
          line: <><b style={{ color:bad }}>Not that one.</b> Read the two of them again, side by
            side. The difference between them is the whole lesson, and it is worth more than
            the answer was.</> }


  return (
    <div style={{ marginBottom:"2.5rem" }}>
      <div style={{ display:"flex", alignItems:"baseline", justifyContent:"space-between",
                    flexWrap:"wrap", gap:"0.7rem", marginBottom:"0.9rem" }}>
        <h2 style={{ fontFamily:SERIF, fontSize:"clamp(2rem,6.2vw,2.6rem)", fontWeight:700,
                     color:ink, margin:0, letterSpacing:"-0.02em", lineHeight:1.1 }}>
          Read the mistake
        </h2>
        {score.total > 0 && (
          <span style={{ ...MONO, fontSize:"1.02rem", fontWeight:800, color:"#fff",
                         background:warm, borderRadius:999, padding:"0.26rem 0.8rem",
                         letterSpacing:"0.1em", whiteSpace:"nowrap" }}>
            {score.right} OF {score.total} NAMED
          </span>
        )}
      </div>

      <motion.div key={round} initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }}
        style={{ background:card, border:`1.5px solid ${bdr}`, borderLeft:`8px solid ${warm}`,
                 borderRadius:20, padding:"clamp(1.3rem,3.5vw,1.9rem) clamp(1.3rem,3.5vw,1.8rem)" }}>

        <div style={{ marginBottom:"1.4rem", borderRadius:14,
                      background: darkMode ? `${warm}14` : `${warm}0b`,
                      border:`1.5px solid ${warm}33`, padding:"0.95rem 1.1rem 1rem" }}>
          <PiSays id={`rtm-${round}-${done ? "v" : "q"}`} text={brief.say} mood={brief.mood}
            dark={darkMode} mark markCol={warm}>
            <span style={{ fontSize:"clamp(1.16rem,3.5vw,1.3rem)", color:ink2,
                           lineHeight:1.6 }}>{brief.line}</span>
          </PiSays>
        </div>

        {/* The question had no container at all: it sat between two captions
            on bare paper, so the one sentence the whole drill turns on read as
            a subheading rather than as the question. The three steps are now
            three panels in the colour of what they are, the maths inside the
            question is set on its own chips the way the chapters set it, and
            the instruction that used to be a caption is the heading of the
            block that answers it. */}
        <Panel label="the question" col={sand} mark="1" card={card} dark={darkMode}>
          {(item.visual || item.viz) && (
            <div style={{ marginBottom:"1rem" }}>
              <PracticeVisual tag={item.visual} viz={item.viz} dark={darkMode}
                seed={item.skill || item.key} />
            </div>
          )}
          <div style={{ fontFamily:SERIF, fontSize:"clamp(1.42rem,4.4vw,1.72rem)", fontWeight:700,
                        color:ink, lineHeight:1.4 }}>
            {chipMaths(item.question, sandT, darkMode)}
          </div>
        </Panel>

        <Panel label="what they answered" col={bad} mark="✕" card={card} dark={darkMode}>
          <div style={{ ...MONO, fontSize:"clamp(1.34rem,4.4vw,1.68rem)", fontWeight:800,
                        color:ink, overflowWrap:"anywhere", letterSpacing:"-0.01em" }}>
            {item.wrong}
          </div>
          <div style={{ fontSize:"1.05rem", color:ink2, lineHeight:1.55, marginTop:"0.5rem" }}>
            Not a slip. Somebody worked that out, and one of the three below is what
            they were working from.
          </div>
        </Panel>

        <div style={{ display:"flex", alignItems:"center", gap:"0.65rem", flexWrap:"wrap",
                      marginBottom:"0.85rem" }}>
          <span aria-hidden="true" style={{ width:24, height:24, borderRadius:8, flexShrink:0,
            background:warm, color:"#fff", display:"grid", placeItems:"center", ...MONO,
            fontSize:"0.86rem", fontWeight:800 }}>3</span>
          <span style={{ fontFamily:SERIF, fontSize:"clamp(1.24rem,3.8vw,1.46rem)",
                         fontWeight:700, color:ink, letterSpacing:"-0.015em" }}>
            Which idea did that?
          </span>
        </div>

        <div style={{ display:"grid", gap:"0.75rem" }}>
          {item.choices.map((id, ci) => {
            const m = getMisconception(id)
            if (!m) return null
            const isTruth = id === item.id
            const chosen = picked === id
            const show = done && (chosen || isTruth)
            const col = !show ? bdr : isTruth ? sage : bad
            return (
              <motion.button key={id} whileHover={done ? {} : { x:3 }}
                whileTap={done ? {} : { scale:0.995 }}
                onClick={() => choose(id)} disabled={done}
                style={{ textAlign:"left", borderRadius:14,
                         border:`1.5px solid ${show ? col : `${warm}3a`}`,
                         borderLeft:`5px solid ${show ? col : warm}`,
                         padding:"1.05rem 1.15rem", minHeight:64,
                         cursor: done ? "default" : "pointer",
                         background: !show
                           ? (darkMode ? `linear-gradient(135deg, ${warm}1a, ${card} 60%)`
                                       : `linear-gradient(135deg, ${warm}12, ${card} 60%)`)
                           : isTruth ? (darkMode ? `${sage}26` : `${sage}16`)
                                     : (darkMode ? `${bad}26` : `${bad}16`),
                         boxShadow: show || darkMode ? "none" : `0 4px 14px ${warm}14`,
                         opacity: done && !show ? 0.4 : 1,
                         display:"flex", gap:"0.75rem", alignItems:"flex-start",
                         fontFamily:"inherit" }}>
                <span style={{ ...MONO, fontSize:"1.08rem", fontWeight:800,
                               color: show ? "#fff" : warm,
                               background: show ? col : (darkMode ? `${warm}1e` : `${warm}12`),
                               border: `1.5px solid ${show ? col : `${warm}66`}`, borderRadius:9,
                               width:30, height:30, display:"grid", placeItems:"center",
                               flexShrink:0, lineHeight:1 }}>
                  {show ? (isTruth ? "\u2713" : "\u2715") : "ABC"[ci]}
                </span>
                <span style={{ fontSize:"clamp(1.18rem,3.4vw,1.3rem)", color:ink,
                               lineHeight:1.52, minWidth:0, fontWeight:600 }}>
                  {m.you}
                </span>
              </motion.button>
            )
          })}
        </div>

        <AnimatePresence mode="wait">
          {done && (
            <motion.div key={`v${round}`} initial={{ opacity:0, y:8 }} animate={{ opacity:1, y:0 }}
              exit={{ opacity:0, y:-6 }} role="status" aria-live="polite"
              style={{ marginTop:"1.2rem" }}>
              {/* The drill opened a question, showed a wrong answer to it, and
                  then never said what the right one was. Knowing it would have
                  given nothing away before the pick, since the task is to name
                  the IDEA rather than to solve, but after the pick its absence
                  leaves the reader holding a question nobody finished. The two
                  are set side by side in the same cross and tick this app uses
                  everywhere an answer is judged. */}
              {item.correctAnswer != null && (
                <div style={{ display:"grid", gap:"0.6rem", marginBottom:"1rem" }}>
                  {[[bad, "✕", "the answer they gave", item.wrong],
                    [sage, "✓", "the answer that is right", item.correctAnswer]].map(
                    ([c, glyph, label, val]) => (
                    <div key={label} style={{ display:"flex", alignItems:"center", gap:"0.8rem",
                                              flexWrap:"wrap", borderRadius:13,
                                              border:`1.5px solid ${c}3a`,
                                              borderLeft:`5px solid ${c}`,
                                              background: darkMode
                                                ? `linear-gradient(135deg, ${c}24, ${card} 62%)`
                                                : `linear-gradient(135deg, ${c}18, ${card} 62%)`,
                                              padding:"0.72rem 0.95rem" }}>
                      <span aria-hidden="true" style={{ width:24, height:24, borderRadius:8,
                        display:"grid", placeItems:"center", flexShrink:0, background:c,
                        color:"#fff", ...MONO, fontSize:"0.86rem", fontWeight:800 }}>{glyph}</span>
                      <span style={{ ...MONO, fontSize:"0.84rem", fontWeight:800,
                                     letterSpacing:"0.13em", textTransform:"uppercase",
                                     color:textSafe(c, darkMode) }}>
                        {label}
                      </span>
                      <span style={{ ...MONO, fontSize:"clamp(1.12rem,3.4vw,1.28rem)",
                                     fontWeight:800, color:ink, marginLeft:"auto",
                                     textAlign:"right", overflowWrap:"anywhere" }}>
                        {val}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* No mark on this one. The tick directly above it already means
                  "this is the right answer", and a second tick two lines later
                  means something else, which is one tick too many for a page
                  whose whole job is telling a wrong thing from a right one. */}
              <Panel label="and here is what breaks it" col={sage}
                card={card} dark={darkMode}>
                <div style={{ fontSize:"clamp(1.18rem,3.5vw,1.3rem)", color:ink,
                              lineHeight:1.68 }}>
                  {chipMaths(truth.but, textSafe(sage, darkMode), darkMode)}
                </div>
              </Panel>
              <div style={{ display:"flex", gap:"0.7rem", flexWrap:"wrap",
                            alignItems:"center" }}>
                <motion.button whileHover={{ y:-2 }} whileTap={{ scale:0.97 }} onClick={next}
                  style={{ background:warm, border:"none", borderRadius:13,
                           padding:"0.85rem 1.45rem", color:"#fff", fontWeight:800,
                           minHeight:50, fontSize:"1.16rem", cursor:"pointer",
                           fontFamily:"inherit" }}>
                  Another one →
                </motion.button>
                {onOpenFix && truth.fix && (
                  <button onClick={() => onOpenFix(truth.fix)}
                    style={{ background:"none", border:`1.5px solid ${warm}77`,
                             borderRadius:12, padding:"0.66rem 1.1rem", color:warm,
                             fontWeight:700, fontSize:"1.06rem", cursor:"pointer",
                             fontFamily:"inherit" }}>
                    Take that one apart
                  </button>
                )}
                <button onClick={() => { setItem(null); setPicked(null) }}
                  style={{ background:"none", border:"none", color:ink2, fontWeight:700,
                           fontSize:"1.04rem", cursor:"pointer", fontFamily:"inherit" }}>
                  stop here
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {done && (
        <div style={{ marginTop:"0.9rem" }}>
          <PiSays dark={darkMode} mark
            text={right
              ? "You named it. That is the one thing you can do with a wrong idea that proves you are outside it."
              : "Read those two sentences again side by side. The gap between them is the whole lesson, and it is smaller than it looks."}>
            <span style={{ fontSize:"1.1rem", lineHeight:1.6, color:ink }}>
              {right
                ? <>You named it. That is the one thing you can do with a wrong idea that
                  proves you are <b style={{ color:ink }}>outside</b> it.</>
                : <>Read those two sentences again side by side. The gap between them is the
                  whole lesson, and it is <b style={{ color:ink }}>smaller than it looks</b>.</>}
            </span>
          </PiSays>
        </div>
      )}
    </div>
  )
}
