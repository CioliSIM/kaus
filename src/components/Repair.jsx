// Repair.jsx: the page that takes a named belief apart.
//
// Evidence about a reader's own reasoning is worth nothing in a doorway and
// quite a lot in a room they chose to walk into, so the home page keeps the
// hook and this page keeps the file.
//
// Every cause is repaired in three acts, and the order is not decoration:
//
//   1  THE CAUSE       the belief, the reasoning it produces step by step,
//                      the correction, and a real question out of the bank
//                      with the option this belief hands the reader marked
//                      on it. Built at run time from the bank and the
//                      catalogue, so it needs no per-belief authoring.
//   2  THE MACHINE     a playground configured with this belief's own
//                      numbers, with one task in it that cannot be finished
//                      while still holding the belief. Authored per belief
//                      in repairs.js, and a belief with no entry there gets
//                      two acts instead of three.
//   3  PROVE IT        up to three more questions from the bank that offer
//                      this belief, answered here, feeding the real model. A
//                      clean answer is evidence; a wrong tagged pick raises
//                      the belief again, exactly as it would in practice.
//                      Nothing about this page is a sandbox.
import { useEffect, useMemo, useRef, useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { getMisconception, offeredBy, tagForOption } from "./misconceptions"
import { getBeliefs, recordPick } from "./useMisconceptions"
import { getTrapQuestions } from "./Module"
import { getRepair } from "./repairs"
import { CHAPTERS, CAT_COLOR } from "./skillChapters"
import PracticeVisual from "./PracticeVisual"
import Coach, { PiSays } from "./Coach"
import BackPill from "./BackPill"
import Panel, { chipMaths } from "./Panel"
import KausMark from "./KausMark"
import { textSafe } from "./PlayCard"
import SignLine from "./repairs/SignLine"
import ParabolaLab from "./repairs/ParabolaLab"
import VietaLab from "./repairs/VietaLab"

const MONO = { fontFamily: "'DM Mono',monospace" }
const SERIF = "'Fraunces',serif"
// The three rooms every cause opens into, in the order they are walked. Named
// here once because the index card and the stepper inside both print them and
// they must never drift apart.
const ROOMS = ["the cause", "the machine", "prove it"]

function ago(iso) {
  if (!iso) return ""
  const d = Math.floor((Date.now() - new Date(iso)) / 86400000)
  if (d <= 0) return "today"
  if (d === 1) return "yesterday"
  if (d < 30) return `${d} days ago`
  if (d < 60) return "last month"
  return `${Math.round(d / 30)} months ago`
}

// Questions this belief can be caught by. mcq only, because act three asks
// the reader to choose an option and a numeric-entry question has none.
// Sorted hardest first by getTrapQuestions, which is what lets act one take
// the last entry and act three take the first few.
function trapsFor(id) {
  try {
    return getTrapQuestions(id).filter(q => q && (!q.type || q.type === "mcq")
      && Array.isArray(q.options) && q.options[q.correct] != null && q.trapOption)
  } catch { return [] }
}

export default function Repair({ darkMode = false, goHome, openId = null, onOpenFix = null,
                                 onStoreChanged = null }) {
  const ink = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr = darkMode ? "#2a2620" : "#ddd5c8"
  const card = darkMode ? "#161410" : "#ffffff"
  const warm = darkMode ? "#d4703a" : "#c8602a"
  const sage = darkMode ? "#4a8070" : "#2d5a4e"
  const sand = darkMode ? "#c9a227" : "#a8893e"
  const bad = darkMode ? "#cf6a5e" : "#a3362c"
  const paper = darkMode ? "#0f0e0c" : "#f9f6f0"
  // An accent mixed for a fill is too light to carry text on paper, so the
  // text forms of the three are taken once here and used wherever an accent
  // becomes a word rather than a background.
  const warmT = textSafe(warm, darkMode)
  const sageT = textSafe(sage, darkMode)
  const sandT = textSafe(sand, darkMode)

  const [tick, setTick] = useState(0)
  const [sel, setSel] = useState(openId)
  const [act, setAct] = useState(1)

  useEffect(() => { try { window.scrollTo({ top: 0, behavior: "auto" }) } catch {} }, [sel, act])

  const all = useMemo(() => {
    let bs = []
    try { bs = getBeliefs() } catch {}
    return bs.filter(b => getMisconception(b.id))
  }, [tick])
  const live = all.filter(b => b.status !== "retired")
  const closed = all.filter(b => b.status === "retired")

  const entry = sel ? all.find(b => b.id === sel) : null
  const mis = sel ? getMisconception(sel) : null
  const rep = sel ? getRepair(sel) : null
  const traps = useMemo(() => (sel ? trapsFor(sel) : []), [sel])
  const acts = rep && rep.machine ? 3 : 2

  // ── the index ──────────────────────────────────────────────────────────────
  // What the reader lands on when the file is opened with no cause chosen.
  //
  // A plain list is the wrong shape for this page. Four identical cards say the
  // same thing about a cause caught once and a cause caught six times, and that
  // difference is the reason a file is kept at all. So the band at the top
  // carries the counts at a size that can be read before anything is clicked,
  // every card carries its own tally, its own chapter and its own weight, and
  // the cards sit in a grid that uses the width a wide screen actually has.
  if (!entry || !mis) {
    const caught = all.reduce((n, b) => n + Math.max(1, b.hits || 0), 0)
    const GROUPS = [
      { one: "open cause", many: "open causes", list: live, col: warm, closed: false },
      { one: "closed cause", many: "closed causes", list: closed, col: sage, closed: true },
    ]
    return (
      <div>
        <style>{`
          .rf-head { display:grid; grid-template-columns:1fr; gap:1.5rem; align-items:start; }
          @media (min-width:900px) { .rf-head { grid-template-columns:1fr 302px; gap:2.4rem; } }
          .rf-grid { display:grid; grid-template-columns:1fr; gap:1.1rem; }
          @media (min-width:1000px) { .rf-grid { grid-template-columns:1fr 1fr; } }
          .rf-why { display:grid; grid-template-columns:1fr; gap:0; }
          .rf-why > :first-child { border-bottom:1px solid ${bdr}; }
          @media (min-width:720px) {
            .rf-why { grid-template-columns:1fr 1fr; }
            .rf-why > :first-child { border-bottom:none; border-right:1px solid ${bdr}; }
          }
          .rf-card .rf-go { transition:transform 0.18s ease; }
          .rf-card:hover .rf-go { transform:translateX(5px); }
          @media (prefers-reduced-motion:reduce) {
            .rf-card .rf-go { transition:none; }
          }
        `}</style>

        {/* The band. The page had none, and a heading sitting on bare paper with
            nine hundred pixels of nothing to its right reads as an unfinished
            screen rather than a quiet one. The wash is the one the home page
            uses behind its own title, so arriving here is a move within one
            place instead of a jump to another. */}
        <div style={{ position: "relative", overflow: "hidden",
                      borderBottom: `1px solid ${bdr}`,
                      background: darkMode
                        ? `radial-gradient(1100px 440px at 10% -12%, ${warm}30, transparent 68%),
                           radial-gradient(820px 380px at 86% 4%, ${sand}22, transparent 66%),
                           ${paper}`
                        : `radial-gradient(1100px 440px at 10% -12%, ${warm}2e, transparent 68%),
                           radial-gradient(820px 380px at 86% 4%, ${sand}1e, transparent 66%),
                           ${paper}` }}>
          <div style={{ maxWidth: 1060, margin: "0 auto", padding: "1.5rem 1.1rem 2.4rem" }}>
            <BackPill onClick={goHome} hue={warm} dark={darkMode} style={{ minHeight: 44 }}>
              Home
            </BackPill>

            <div className="rf-head" style={{ marginTop: "1.5rem" }}>
              <div>
                <div style={{ ...MONO, display: "flex", alignItems: "center", gap: "0.5rem",
                              fontSize: "0.97rem", fontWeight: 800, letterSpacing: "0.17em",
                              textTransform: "uppercase", color: warmT,
                              marginBottom: "0.6rem" }}>
                  <KausMark color={warmT} size={0.9} />
                  {/* The same label as the card this page opens from, and for
                      the same reason: naming the keeper makes the record read
                      as somebody's opinion of the reader rather than as what
                      the record says. */}
                  the file on you
                </div>
                <h1 style={{ fontFamily: SERIF, fontSize: "clamp(2.1rem,6.4vw,3.05rem)",
                             fontWeight: 700, color: ink, margin: "0 0 0.9rem",
                             letterSpacing: "-0.028em", lineHeight: 1.06 }}>
                  Every one of these,<br />
                  <span style={{ color: warmT, fontStyle: "italic" }}>taken apart.</span>
                </h1>
                <div style={{ fontSize: "clamp(1.1rem,3.2vw,1.22rem)", color: ink2,
                              lineHeight: 1.65, maxWidth: 620 }}>
                  A cause is not a question you got wrong. It is{" "}
                  <b style={{ color: ink }}>a step in the way you reason</b>, caught in the
                  act, and every one of them opens into the same three rooms: the cause and
                  what it makes you do, a machine where you can watch it fail with your own
                  hands, and a retest with real questions that counts.
                </div>
              </div>

              <FileTally open={live.length} closed={closed.length} caught={caught}
                card={card} bdr={bdr} ink={ink} ink2={ink2}
                warmT={warmT} sageT={sageT} sandT={sandT} dark={darkMode} />
            </div>
          </div>
        </div>

        <div style={{ maxWidth: 1060, margin: "0 auto", padding: "2.1rem 1.1rem 4rem" }}>
          {all.length === 0 ? (
            <EmptyFile card={card} bdr={bdr} ink={ink} ink2={ink2} paper={paper}
              warm={warm} sage={sage} warmT={warmT} sageT={sageT} dark={darkMode} />
          ) : (
            GROUPS.map(g => g.list.length === 0 ? null : (
              <div key={g.many} style={{ marginBottom: "2.4rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.65rem",
                              marginBottom: "1.05rem" }}>
                  <span style={{ fontFamily: SERIF, fontSize: "1.7rem", fontWeight: 700,
                                 color: textSafe(g.col, darkMode), lineHeight: 1,
                                 letterSpacing: "-0.03em" }}>
                    {g.list.length}
                  </span>
                  <span style={{ ...MONO, fontSize: "0.93rem", fontWeight: 800,
                                 letterSpacing: "0.16em", textTransform: "uppercase",
                                 color: textSafe(g.col, darkMode) }}>
                    {g.list.length === 1 ? g.one : g.many}
                  </span>
                  <span aria-hidden="true"
                    style={{ flex: 1, height: 1, background: bdr, minWidth: 20 }} />
                </div>
                <div className="rf-grid">
                  {g.list.map((b, i) => (
                    <CauseCard key={b.id} b={b} m={getMisconception(b.id)} r={getRepair(b.id)}
                      ord={i + 1} col={g.col} colT={textSafe(g.col, darkMode)} closed={g.closed}
                      card={card} bdr={bdr} ink={ink} ink2={ink2} sand={sand}
                      dark={darkMode} delay={Math.min(i, 6) * 0.05}
                      onOpen={() => { setSel(b.id); setAct(1) }} />
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    )
  }

  // ── one cause ───────────────────────────────────────────────────────────────
  const col = entry.status === "retired" ? sage : warm
  const hits = Math.max(1, entry.hits || 0)
  const ch = mis.fix && mis.fix.mod
  const chName = (CHAPTERS[ch] && CHAPTERS[ch].short) || ""
  const STEPS = acts === 3
    ? [["the cause", 1], ["the machine", 2], ["prove it", 3]]
    : [["the cause", 1], ["prove it", 3]]

  return (
    <div style={{ maxWidth: 940, margin: "0 auto", padding: "1.5rem 1.1rem 4rem" }}>
      <BackPill onClick={() => { setSel(null); setAct(1) }} hue={warm} dark={darkMode}
        style={{ minHeight: 44 }}>
        The file
      </BackPill>

      <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap",
                    margin: "1.3rem 0 0.7rem" }}>
        <span style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.13em",
                       textTransform: "uppercase", color: "#fff", background: col,
                       borderRadius: 999, padding: "0.26rem 0.75rem" }}>
          {entry.status === "retired" ? `closed ${ago(entry.retiredAt)}`
            : `caught ${hits} ${hits === 1 ? "time" : "times"} · last ${ago(entry.lastHit)}`}
        </span>
        {chName && (
          <span style={{ ...MONO, fontSize: "0.95rem", color: ink2 }}>{chName}</span>
        )}
      </div>

      <h1 style={{ fontFamily: SERIF, fontSize: "clamp(1.5rem,5vw,2.1rem)", fontWeight: 700,
                   color: ink, margin: "0 0 1.2rem", letterSpacing: "-0.02em", lineHeight: 1.26 }}>
        &ldquo;{mis.you}&rdquo;
      </h1>

      {/* the stepper */}
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "1.8rem" }}>
        {STEPS.map(([label, n], i) => {
          const on = act === n
          return (
            <button key={n} onClick={() => setAct(n)}
              style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem",
                       background: on ? col : "none", color: on ? "#fff" : ink2,
                       border: `1.5px solid ${on ? col : bdr}`, borderRadius: 999,
                       padding: "0.5rem 1rem", minHeight: 44, cursor: "pointer",
                       fontFamily: "inherit", ...MONO, fontSize: "0.98rem", fontWeight: 800,
                       letterSpacing: "0.06em" }}>
              <span style={{ opacity: on ? 0.75 : 0.6 }}>{String(i + 1).padStart(2, "0")}</span>
              {label}
            </button>
          )
        })}
      </div>

      <AnimatePresence mode="wait">
        {act === 1 && (
          <motion.div key="a1" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}>
            <ActOne mis={mis} rep={rep} traps={traps} col={col} ink={ink} ink2={ink2} bdr={bdr}
              card={card} sage={sage} bad={bad} dark={darkMode} onOpenFix={onOpenFix} />
          </motion.div>
        )}
        {act === 2 && rep && rep.machine && (
          <motion.div key="a2" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}>
            <ActTwo rep={rep} ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm}
              sage={sage} bad={bad} dark={darkMode} />
          </motion.div>
        )}
        {act === 3 && (
          <motion.div key="a3" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}>
            <ActThree id={sel} traps={traps} entry={entry} ink={ink} ink2={ink2} bdr={bdr}
              card={card} warm={warm} sage={sage} bad={bad} dark={darkMode}
              onChanged={() => { setTick(t => t + 1); if (onStoreChanged) onStoreChanged() }} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* the way on */}
      <div style={{ display: "flex", gap: "0.7rem", flexWrap: "wrap", marginTop: "2.2rem",
                    paddingTop: "1.2rem", borderTop: `1px solid ${bdr}` }}>
        {act > 1 && (
          <button onClick={() => setAct(a => (a === 3 && acts === 2 ? 1 : a - 1))}
            style={{ background: "none", border: `1.5px solid ${bdr}`, borderRadius: 12,
                     padding: "0.7rem 1.15rem", color: ink2, fontWeight: 700, minHeight: 46,
                     fontSize: "1.04rem", cursor: "pointer", fontFamily: "inherit" }}>
            ← back a step
          </button>
        )}
        {act < 3 && (
          <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}
            onClick={() => setAct(a => (a === 1 && acts === 2 ? 3 : a + 1))}
            style={{ background: col, border: "none", borderRadius: 12,
                     padding: "0.78rem 1.35rem", color: "#fff", fontWeight: 800, minHeight: 48,
                     fontSize: "1.1rem", cursor: "pointer", fontFamily: "inherit",
                     boxShadow: `0 5px 18px ${col}3a` }}>
            {act === 1 && acts === 3 ? "Take it apart yourself →" : "Prove it →"}
          </motion.button>
        )}
      </div>
    </div>
  )
}

// ── the tally ────────────────────────────────────────────────────────────────
// Three numbers, set large. The page used to carry them as one mono line of
// uppercase at the size of a caption, which left the single most informative
// thing on the screen looking like a label on something else.
function FileTally({ open, closed, caught, card, bdr, ink, ink2, warmT, sageT, sandT, dark }) {
  const rows = [
    ["open causes", open, warmT, "still shaping answers"],
    ["closed for good", closed, sageT, "cleared across separate days"],
    ["times caught", caught, sandT, "picks that named one of them"],
  ]
  return (
    <div style={{ background: card, border: `1px solid ${bdr}`, borderRadius: 20,
                  padding: "1.05rem 1.15rem 0.55rem",
                  boxShadow: dark ? "none" : "0 12px 32px rgba(26,24,20,0.07)" }}>
      <div style={{ ...MONO, fontSize: "0.84rem", fontWeight: 800, letterSpacing: "0.16em",
                    textTransform: "uppercase", color: ink2, marginBottom: "0.35rem" }}>
        the tally
      </div>
      {rows.map(([label, n, col, note], i) => (
        <div key={label} style={{ display: "flex", alignItems: "center", gap: "0.9rem",
                                  padding: "0.72rem 0",
                                  borderTop: i ? `1px solid ${bdr}` : "none" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: "1.01rem", fontWeight: 700, color: ink, lineHeight: 1.3 }}>
              {label}
            </div>
            <div style={{ fontSize: "0.9rem", color: ink2, lineHeight: 1.45 }}>{note}</div>
          </div>
          <div style={{ fontFamily: SERIF, fontSize: "2.1rem", fontWeight: 700,
                        color: n ? col : ink2, opacity: n ? 1 : 0.45,
                        lineHeight: 1, letterSpacing: "-0.035em",
                        fontVariantNumeric: "tabular-nums" }}>
            {n}
          </div>
        </div>
      ))}
    </div>
  )
}

// ── one card in the index ────────────────────────────────────────────────────
// The sentence is the card. Everything else on it answers a question the reader
// would otherwise have to open the cause to ask: which chapter it came out of,
// how often it has been caught, and whether there is a machine inside or only
// the reading and the retest.
function CauseCard({ b, m, r, ord, col, colT, closed, card, bdr, ink, ink2, sand,
                     dark, delay, onOpen }) {
  const hits = Math.max(1, b.hits || 0)
  const ch = m.fix && m.fix.mod
  const chapter = CHAPTERS[ch] || null
  const chName = (chapter && chapter.short) || null
  // The chapter wears its own category colour, the one the chapter grid on the
  // home page already gives it, so a file of four causes out of four different
  // parts of mathematics looks like four different parts of mathematics. The
  // state colour stays on the rail and the tally, where it belongs: category is
  // a property of the chapter, open or closed is a property of this cause.
  const catC = (chapter && CAT_COLOR[chapter.cat]) || sand
  const catT = textSafe(catC, dark)
  const acts = r && r.machine ? 3 : 2
  const marks = Math.min(hits, 7)
  return (
    <motion.button className="rf-card" initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }} transition={{ delay }} whileHover={{ y: -3 }}
      onClick={onOpen}
      style={{ textAlign: "left", width: "100%", cursor: "pointer", fontFamily: "inherit",
               display: "flex", flexDirection: "column", gap: "0.75rem",
               background: dark ? `linear-gradient(145deg, ${col}1c, ${card} 62%)`
                                : `linear-gradient(145deg, ${col}14, ${card} 62%)`,
               border: `1.5px solid ${col}3a`, borderLeft: `6px solid ${col}`,
               borderRadius: 18, padding: "1.05rem 1.2rem 1.15rem",
               boxShadow: dark ? "none" : "0 6px 20px rgba(26,24,20,0.05)" }}>

      {/* the spine: where it came from and what is inside it */}
      <div style={{ display: "flex", alignItems: "center", gap: "0.55rem", flexWrap: "wrap" }}>
        <span style={{ ...MONO, fontSize: "0.9rem", fontWeight: 800, color: colT,
                       opacity: 0.75, letterSpacing: "0.04em" }}>
          {String(ord).padStart(2, "0")}
        </span>
        {chName && (
          <span style={{ ...MONO, fontSize: "0.86rem", fontWeight: 700, color: catT,
                         background: dark ? `${catC}26` : `${catC}18`,
                         border: `1px solid ${catC}44`, borderRadius: 999,
                         padding: "0.18rem 0.6rem", whiteSpace: "nowrap" }}>
            {chName}
          </span>
        )}
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4,
                       marginLeft: "auto" }}>
          {Array.from({ length: marks }).map((_, k) => (
            <span key={k} aria-hidden="true"
              style={{ width: 5, height: 14, borderRadius: 2, background: col }} />
          ))}
          <span style={{ ...MONO, fontSize: "0.85rem", fontWeight: 800, color: colT,
                         marginLeft: 4, whiteSpace: "nowrap" }}>
            {closed ? `closed ${ago(b.retiredAt)}`
              : `caught ${hits} ${hits === 1 ? "time" : "times"}`}
          </span>
        </span>
      </div>

      <div style={{ fontFamily: SERIF, fontSize: "clamp(1.16rem,3.6vw,1.3rem)", fontWeight: 700,
                    color: ink, lineHeight: 1.38, letterSpacing: "-0.012em",
                    textDecoration: closed ? "line-through" : "none",
                    textDecorationColor: closed ? `${col}88` : undefined,
                    opacity: closed ? 0.82 : 1 }}>
        {m.you}
      </div>

      {/* What is actually behind the card, named. "3 acts · machine" was the
          file's own vocabulary printed at a reader who has not opened one
          yet, and "open the repair" does not say what a repair IS. The three
          rooms say it in three words each, which is also the only honest
          preview this page is allowed to give: it can say what happens, not
          what any cause claims. */}
      <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap",
                    marginTop: "auto", paddingTop: "0.3rem" }}>
        {(acts === 3 ? ROOMS : ROOMS.filter(r => r !== "the machine"))
          .map((room, k) => (
          <span key={room} style={{ ...MONO, fontSize: "0.8rem", fontWeight: 700,
                                    color: ink2, background: dark ? `${col}18` : `${col}0d`,
                                    border: `1px solid ${col}33`, borderRadius: 999,
                                    padding: "0.16rem 0.55rem", whiteSpace: "nowrap" }}>
            <span style={{ color: colT, fontWeight: 800 }}>{k + 1}</span>&nbsp;{room}
          </span>
        ))}
      </div>

      <div className="rf-go" style={{ fontFamily: SERIF, fontSize: "1.02rem", fontWeight: 800,
                                      color: colT, letterSpacing: "-0.01em",
                                      paddingTop: "0.15rem" }}>
        Take it apart &rarr;
      </div>
    </motion.button>
  )
}

// ── the empty file ───────────────────────────────────────────────────────────
// The state almost every reader sees first, and it used to be one dashed
// rectangle holding a paragraph. The two panels split the paragraph along the
// line it was already drawing: the things that never open a cause, and the one
// thing that does.
function EmptyFile({ card, bdr, ink, ink2, paper, warm, sage, warmT, sageT, dark }) {
  const NEVER = ["being slow", "using a hint", "an ordinary miss"]
  return (
    <div style={{ borderRadius: 24, border: `1px solid ${bdr}`, overflow: "hidden",
                  background: card,
                  boxShadow: dark ? "none" : "0 12px 34px rgba(26,24,20,0.06)" }}>
      <div style={{ padding: "2rem 1.7rem 1.7rem", textAlign: "center",
                    background: dark
                      ? `linear-gradient(160deg, ${sage}1a, ${card} 72%)`
                      : `linear-gradient(160deg, ${sage}12, ${card} 72%)` }}>
        <KausMark color={sageT} size={2.9} style={{ marginBottom: "1rem" }} />
        <div style={{ fontFamily: SERIF, fontSize: "clamp(1.42rem,4.4vw,1.85rem)",
                      fontWeight: 700, color: ink, lineHeight: 1.3, letterSpacing: "-0.02em",
                      maxWidth: 620, margin: "0 auto 0.7rem" }}>
          The file is empty, and that is the honest state{" "}
          <span style={{ color: sageT, fontStyle: "italic" }}>rather than a compliment.</span>
        </div>
        <div style={{ fontSize: "1.1rem", color: ink2, lineHeight: 1.6, maxWidth: 560,
                      margin: "0 auto" }}>
          Nothing has named a step in your reasoning yet, which is not the same as nothing
          having gone wrong.
        </div>
      </div>

      <div className="rf-why" style={{ borderTop: `1px solid ${bdr}` }}>
        <div style={{ padding: "1.3rem 1.5rem 1.4rem",
                      background: dark ? `${sage}0e` : `${sage}09` }}>
          <div style={{ ...MONO, fontSize: "0.87rem", fontWeight: 800, letterSpacing: "0.15em",
                        textTransform: "uppercase", color: sageT, marginBottom: "0.75rem" }}>
            what never opens one
          </div>
          {NEVER.map(t => (
            <div key={t} style={{ display: "flex", alignItems: "baseline", gap: "0.6rem",
                                  marginBottom: "0.45rem" }}>
              <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 999,
                                                background: sage, flex: "0 0 auto",
                                                transform: "translateY(-0.25em)" }} />
              <span style={{ fontSize: "1.06rem", color: ink, lineHeight: 1.5 }}>{t}</span>
            </div>
          ))}
        </div>
        <div style={{ padding: "1.3rem 1.5rem 1.4rem",
                      background: dark ? `${warm}12` : `${warm}0b` }}>
          <div style={{ ...MONO, fontSize: "0.87rem", fontWeight: 800, letterSpacing: "0.15em",
                        textTransform: "uppercase", color: warmT, marginBottom: "0.75rem" }}>
            what does
          </div>
          <div style={{ fontSize: "1.06rem", color: ink, lineHeight: 1.6 }}>
            Choosing an option that{" "}
            <b style={{ color: warmT }}>nothing except one particular idea</b> would make you
            choose. That pick names the idea, and the idea gets a file.
          </div>
        </div>
      </div>
    </div>
  )
}

// ── act one ──────────────────────────────────────────────────────────────────
// Two sentences say the same thing when nearly every word of the shorter is
// in the longer. Measured across the catalogue, twenty of the twenty-five
// beliefs that carry a short form are restating the correction printed
// directly above it, word for word in places, which is the page telling the
// reader the same thing twice and trusting them less each time. The five that
// genuinely add something still print.
const SAY = t => String(t || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ")
  .split(/\s+/).filter(Boolean)
function restates(short, long) {
  const A = SAY(short), B = new Set(SAY(long))
  if (A.length < 3 || A.length > 28 || !B.size) return false
  return A.filter(w => B.has(w)).length / A.length >= 0.8
}

function ActOne({ mis, rep, traps, col, ink, ink2, bdr, card, sage, bad, dark, onOpenFix }) {
  // the gentlest question in the pool, so the reader looks at the step rather
  // than blaming the question
  const q = traps.length ? traps[traps.length - 1] : null
  const Block = (props) => <Panel card={card} dark={dark} {...props} />
  return (
    <div>
      {rep && rep.chain && (
        <Block label="what it makes you do" col={bad} mark="✕">
          <div style={{ display: "grid", gap: "0.85rem" }}>
            {rep.chain.map((step, i) => (
              <div key={i} style={{ display: "flex", gap: "0.85rem", alignItems: "flex-start" }}>
                <span style={{ flexShrink: 0, width: 30, height: 30, borderRadius: 10,
                  display: "grid", placeItems: "center", ...MONO, fontSize: "0.95rem",
                  fontWeight: 800, color: "#fff",
                  background: i === rep.chain.length - 1 ? bad : ink2 }}>
                  {i + 1}
                </span>
                <span style={{ fontSize: "clamp(1.12rem,3.3vw,1.24rem)", color: ink,
                               lineHeight: 1.6, minWidth: 0,
                               fontWeight: i === rep.chain.length - 1 ? 700 : 400 }}>
                  {chipMaths(step, i === rep.chain.length - 1 ? bad : ink2, dark)}
                </span>
              </div>
            ))}
          </div>
        </Block>
      )}

      <Block label="what is actually true" col={sage} mark="✓">
        <div style={{ fontSize: "clamp(1.16rem,3.5vw,1.3rem)", color: ink, lineHeight: 1.68 }}>
          {chipMaths(mis.but, sage, dark)}
        </div>
        {rep && rep.watch && !restates(rep.watch, mis.but) && (
          <div style={{ marginTop: "1rem", paddingTop: "0.9rem",
                        borderTop: `1px dashed ${sage}55`, display: "flex", gap: "0.7rem",
                        alignItems: "flex-start" }}>
            <span style={{ ...MONO, fontSize: "0.82rem", fontWeight: 800, letterSpacing: "0.14em",
                           textTransform: "uppercase", color: sage, flexShrink: 0,
                           paddingTop: "0.2rem" }}>
              carry this
            </span>
            <span style={{ fontFamily: SERIF, fontSize: "clamp(1.16rem,3.5vw,1.3rem)",
                           fontWeight: 700, color: ink, lineHeight: 1.5, minWidth: 0 }}>
              {rep.watch}
            </span>
          </div>
        )}
      </Block>

      {q && (
        <Block label="what it does to a real question" col={col} mark="?">
          {(q.visual || q.viz) && (
            <div style={{ marginBottom: "1rem" }}>
              <PracticeVisual tag={q.visual} viz={q.viz} dark={dark} seed={q.skill || q.q} />
            </div>
          )}
          <div style={{ fontFamily: SERIF, fontSize: "clamp(1.2rem,3.8vw,1.38rem)", fontWeight: 700,
                        color: ink, lineHeight: 1.45, marginBottom: "1rem" }}>
            {q.q}
          </div>
          <div style={{ display: "grid", gap: "0.7rem" }}>
            {[[bad, "✕", "what this belief answers", q.trapOption],
              [sage, "✓", "what is true", q.options[q.correct]]].map(([c, mark, label, val]) => (
              <div key={label} style={{ display: "flex", alignItems: "center", gap: "0.8rem",
                                        flexWrap: "wrap", borderRadius: 13,
                                        border: `1.5px solid ${c}55`,
                                        background: dark ? `${c}18` : `${c}0d`,
                                        padding: "0.75rem 0.95rem" }}>
                <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: 8,
                  display: "grid", placeItems: "center", flexShrink: 0, background: c,
                  color: "#fff", ...MONO, fontSize: "0.9rem", fontWeight: 800 }}>{mark}</span>
                <span style={{ ...MONO, fontSize: "0.86rem", fontWeight: 800,
                               letterSpacing: "0.13em", textTransform: "uppercase", color: c }}>
                  {label}
                </span>
                <span style={{ ...MONO, fontSize: "clamp(1.12rem,3.4vw,1.3rem)", fontWeight: 800,
                               color: ink, marginLeft: "auto", textAlign: "right",
                               overflowWrap: "anywhere" }}>
                  {val}
                </span>
              </div>
            ))}
          </div>
          {traps.length > 1 && (
            <div style={{ ...MONO, fontSize: "1rem", color: ink2, marginTop: "0.9rem" }}>
              the same step is waiting in {traps.length - 1} other{" "}
              {traps.length - 1 === 1 ? "question" : "questions"} in the bank
            </div>
          )}
        </Block>
      )}

      {mis.fix && onOpenFix && (
        <button onClick={() => onOpenFix(mis.fix)}
          style={{ display: "inline-flex", alignItems: "center", gap: "0.55rem",
                   background: dark ? `${col}1a` : `${col}0e`,
                   border: `1.5px solid ${col}66`, borderRadius: 12,
                   padding: "0.72rem 1.2rem", color: textSafe(col, dark), fontWeight: 700,
                   minHeight: 46, fontSize: "1.04rem", cursor: "pointer",
                   fontFamily: "inherit" }}>
          Read the slide this comes from
          <span aria-hidden="true" style={{ ...MONO }}>&rarr;</span>
        </button>
      )}
    </div>
  )
}

// ── act two ──────────────────────────────────────────────────────────────────
function ActTwo({ rep, ink, ink2, bdr, card, warm, sage, bad, dark }) {
  const m = rep.machine
  const common = { dark, ink, ink2, bdr, card, warm, sage, bad }
  return (
    <div>
      {/* What stood here was four sentences of position before a single thing
          had been touched, two of them about what this room is NOT. A reader
          who has clicked into a room marked "the machine" does not need to be
          told it is not a picture; they need to be told what to do. So the
          claim that earns its place is the one the reader can check by doing
          the task, and it is one line, in the same banner the panels on the
          other two acts use. */}
      <div style={{ display: "flex", alignItems: "flex-start", gap: "0.75rem",
                    borderRadius: 16, marginBottom: "1.4rem",
                    border: `1.5px solid ${warm}3a`, borderLeft: `5px solid ${warm}`,
                    background: dark ? `linear-gradient(152deg, ${warm}22, ${card} 58%)`
                                     : `linear-gradient(152deg, ${warm}18, ${card} 58%)`,
                    padding: "0.9rem 1.2rem 1rem" }}>
        <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: 8, flexShrink: 0,
          background: warm, color: "#fff", display: "grid", placeItems: "center", ...MONO,
          fontSize: "0.86rem", fontWeight: 800, marginTop: "0.18rem" }}>2</span>
        <div style={{ minWidth: 0 }}>
          <div style={{ ...MONO, fontSize: "0.92rem", fontWeight: 800, letterSpacing: "0.15em",
                        textTransform: "uppercase", color: textSafe(warm, dark),
                        marginBottom: "0.4rem" }}>
            take it apart yourself
          </div>
          <div style={{ fontSize: "clamp(1.1rem,3.3vw,1.22rem)", color: ink2, lineHeight: 1.6 }}>
            Every number below is computed from where you put your hands. There is{" "}
            <b style={{ color: ink }}>one task</b>, and it cannot be finished while the belief
            above is still being used.
          </div>
        </div>
      </div>
      {m.kind === "signline" && (
        <SignLine expr={m.expr} factors={m.factors} task={m.task} {...common} />
      )}
      {m.kind === "parabola" && (
        <ParabolaLab start={m.start} sliders={m.sliders} region={m.region} task={m.task}
          {...common} />
      )}
      {m.kind === "vieta" && (
        <VietaLab start={m.start} withA={m.withA} task={m.task} {...common} />
      )}
    </div>
  )
}

// ── act three ────────────────────────────────────────────────────────────────
// Real questions, real evidence. A clean answer here is worth exactly what
// a clean answer in practice is worth, and a wrong tagged pick raises the
// belief again, because a retest that cannot go badly is not a test.
function ActThree({ id, traps, entry, ink, ink2, bdr, card, warm, sage, bad, dark, onChanged }) {
  const pool = useMemo(() => {
    const seen = new Set()
    const out = []
    // hardest first here, deliberately: act one already used the gentlest
    for (const q of traps) {
      if (seen.has(q.q)) continue
      seen.add(q.q)
      out.push(q)
      if (out.length >= 3) break
    }
    return out
  }, [traps])

  const [i, setI] = useState(0)
  const [picked, setPicked] = useState(null)
  const [score, setScore] = useState({ right: 0, total: 0 })
  // One entry per question answered, so the row of dots at the top can say
  // how the retest is actually going instead of only how far through it is.
  const [marks, setMarks] = useState([])
  const locked = useRef(false)
  const q = pool[i] || null

  const shuffled = useMemo(() => {
    if (!q) return []
    const a = q.options.map((t, k) => ({ t, k }))
    for (let j = a.length - 1; j > 0; j--) {
      const r = Math.floor(Math.random() * (j + 1));
      [a[j], a[r]] = [a[r], a[j]]
    }
    return a
  }, [q, i])

  const choose = opt => {
    if (locked.current || picked !== null || !q) return
    locked.current = true
    const correct = opt.k === q.correct
    setPicked(opt)
    setScore(s => ({ right: s.right + (correct ? 1 : 0), total: s.total + 1 }))
    setMarks(m => [...m, correct])
    try {
      recordPick({ offered: offeredBy(q), picked: correct ? null : tagForOption(q, opt.t),
                   correct, qid: q.q })
      if (onChanged) onChanged()
    } catch {}
  }
  const next = () => { locked.current = false; setPicked(null); setI(k => k + 1) }

  if (!pool.length) {
    return (
      <div style={{ borderRadius: 16, border: `1.5px dashed ${bdr}`, background: card,
                    padding: "1.3rem 1.4rem", fontSize: "1.16rem", color: ink2,
                    lineHeight: 1.7 }}>
        No question in the bank offers this one as an option any more, so there is nothing
        honest to retest it with. That is a gap in the bank rather than a verdict on you.
      </div>
    )
  }

  if (i >= pool.length) {
    const clean = score.right === score.total
    return (
      <div>
        <div style={{ borderRadius: 18, border: `2px solid ${clean ? sage : warm}`,
                      background: dark ? `${clean ? sage : warm}18` : `${clean ? sage : warm}0d`,
                      padding: "1.3rem 1.4rem 1.4rem" }}>
          <div style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.16em",
                        textTransform: "uppercase", color: clean ? sage : warm,
                        marginBottom: "0.5rem" }}>
            {score.right} of {score.total} clean
          </div>
          <div style={{ fontFamily: SERIF, fontSize: "clamp(1.3rem,4.2vw,1.6rem)", fontWeight: 700,
                        color: ink, lineHeight: 1.35, marginBottom: "0.7rem" }}>
            {clean ? "Nothing caught you this time."
              : "It is still in there, and now there is a date on it."}
          </div>
          <div style={{ fontSize: "clamp(1.1rem,3.3vw,1.22rem)", color: ink2, lineHeight: 1.7 }}>
            {clean
              ? <>That is real evidence and it has been recorded, but one good run is not a
                  closure: a cause only goes quiet after enough clean answers, spread over
                  separate days, with one of them well after the last slip. Come back
                  tomorrow and it will be closer.</>
              : <>A wrong tagged pick here counts exactly as it would in practice, so the
                  cause has been raised again rather than quietly forgiven. That is the only
                  way the record stays worth reading.</>}
          </div>
        </div>
      </div>
    )
  }

  const done = picked !== null
  const right = done && picked.k === q.correct
  // The retest was a bare white box with three flat rows in it, which is a
  // thinner version of a screen this app already does well. It is now built
  // like the rest of the file: the panel states what it is, the row of dots
  // says how the retest is going rather than only how far through it is, and
  // the maths inside the question is set on its own chips the way act one
  // sets it, so the expression can be found without reading the sentence.
  const dots = (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
      {pool.map((_, k) => {
        const m = marks[k]
        const here = k === i
        return (
          <span key={k} aria-hidden="true"
            style={{ width: here ? 20 : 9, height: 9, borderRadius: 999,
                     background: m === true ? sage : m === false ? bad
                       : here ? warm : (dark ? `${warm}33` : `${warm}2e`) }}/>
        )
      })}
    </span>
  )
  return (
    <div>
      <Panel label={`question ${i + 1} of ${pool.length}`} col={warm} mark={i + 1}
        right={dots} card={card} dark={dark}>
        <div style={{ ...MONO, fontSize: "0.88rem", color: ink2, marginBottom: "0.9rem" }}>
          This counts, exactly as practice does.
        </div>
        {(q.visual || q.viz) && (
          <div style={{ marginBottom: "1rem" }}>
            <PracticeVisual tag={q.visual} viz={q.viz} dark={dark} seed={q.skill || q.q} />
          </div>
        )}
        <div style={{ fontFamily: SERIF, fontSize: "clamp(1.26rem,4vw,1.5rem)", fontWeight: 700,
                      color: ink, lineHeight: 1.4, marginBottom: "1.1rem" }}>
          {chipMaths(q.q, warm, dark)}
        </div>
        <div style={{ display: "grid", gap: "0.7rem" }}>
          {shuffled.map((o, n) => {
            const isRight = o.k === q.correct
            const chosen = done && picked.k === o.k
            const show = done && (chosen || isRight)
            const c = !show ? bdr : isRight ? sage : bad
            return (
              // Unanswered, an option is a card with a rail down its edge and a
              // wash under it, the way every option this app has ever offered
              // is drawn. A flat outlined row reads as a form field, and a
              // form field is not something anybody wants to press.
              <motion.button key={o.k} onClick={() => choose(o)} disabled={done}
                whileHover={done ? {} : { y: -2 }} whileTap={done ? {} : { scale: 0.99 }}
                style={{ textAlign: "left", borderRadius: 14,
                         border: `1.5px solid ${show ? c : `${warm}3a`}`,
                         borderLeft: `5px solid ${show ? c : warm}`,
                         padding: "1rem 1.1rem", minHeight: 62,
                         cursor: done ? "default" : "pointer", fontFamily: "inherit",
                         background: !show
                           ? (dark ? `linear-gradient(135deg, ${warm}1a, ${card} 60%)`
                                   : `linear-gradient(135deg, ${warm}12, ${card} 60%)`)
                           : isRight ? (dark ? `${sage}26` : `${sage}16`)
                                     : (dark ? `${bad}26` : `${bad}16`),
                         boxShadow: show || dark ? "none" : `0 4px 14px ${warm}14`,
                         opacity: done && !show ? 0.4 : 1,
                         display: "flex", gap: "0.8rem", alignItems: "center" }}>
                <span style={{ ...MONO, fontSize: "1.05rem", fontWeight: 800,
                               color: show ? "#fff" : warm,
                               background: show ? c : (dark ? `${warm}1e` : `${warm}12`),
                               border: `1.5px solid ${show ? c : `${warm}66`}`, borderRadius: 9,
                               width: 30, height: 30, display: "grid", placeItems: "center",
                               flexShrink: 0, lineHeight: 1 }}>
                  {show ? (isRight ? "✓" : "✕") : "ABCD"[n]}
                </span>
                <span style={{ fontSize: "clamp(1.14rem,3.4vw,1.26rem)", color: ink,
                               lineHeight: 1.5, minWidth: 0, fontWeight: 600 }}>
                  {o.t}
                </span>
              </motion.button>
            )
          })}
        </div>

        <AnimatePresence>
          {done && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              style={{ marginTop: "1.2rem" }}>
              <div style={{ borderRadius: "0 14px 14px 0",
                            borderLeft: `5px solid ${right ? sage : bad}`,
                            background: dark ? `${right ? sage : bad}14` : `${right ? sage : bad}0b`,
                            padding: "0.9rem 1.1rem 0.95rem 1rem", marginBottom: "1rem" }}>
                <div style={{ ...MONO, fontSize: "0.9rem", fontWeight: 800,
                              letterSpacing: "0.15em", textTransform: "uppercase",
                              color: right ? sage : bad, marginBottom: "0.45rem" }}>
                  {right ? "clean" : "that was the one"}
                </div>
                <div style={{ fontSize: "clamp(1.12rem,3.3vw,1.24rem)", color: ink,
                              lineHeight: 1.68 }}>
                  {chipMaths(typeof q.explanation === "string"
                    ? q.explanation.replace(/<[^>]+>/g, "") : "", right ? sage : bad, dark)}
                </div>
              </div>
              <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} onClick={next}
                style={{ background: warm, border: "none", borderRadius: 13,
                         padding: "0.8rem 1.4rem", color: "#fff", fontWeight: 800,
                         minHeight: 50, fontSize: "1.12rem", cursor: "pointer",
                         fontFamily: "inherit" }}>
                {i + 1 < pool.length ? "Next →" : "See where that leaves it →"}
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </Panel>
    </div>
  )
}
