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
import { L as tr, markItalian, isIt, chName as chNameOf } from "./lang"
import { useEffect, useMemo, useRef, useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { getMisconception, beliefExists, beliefsFailed, beliefSpine, offeredBy, tagForOption } from "./misconceptions"
import { getBeliefs, recordPick, settleDispute } from "./useMisconceptions"
import { getTrapQuestions, hasTrapFor, ensureChaptersForBeliefs } from "./questionPool"
import { getRepair } from "./repairs"
import { tQ, tOpt, tField, tViz } from "./poolIt"
import { useBeliefText } from "./useBeliefText"
import { CHAPTERS, CAT_COLOR, chapterOf } from "./skillChapters"
import PracticeVisual from "./PracticeVisual"
import { PiSays } from "./Coach"
import { useSounds } from "./useSounds"
import BackPill from "./BackPill"
import Panel, { chipMaths } from "./Panel"
import KausMark from "./KausMark"
import { textSafe } from "./PlayCard"
import { whiteOn } from "./textSafe"
import SignLine from "./repairs/SignLine"
import ParabolaLab from "./repairs/ParabolaLab"
import VietaLab from "./repairs/VietaLab"

const MONO = { fontFamily: "'DM Mono',monospace" }
const SERIF = "'Fraunces',serif"
// The three rooms every cause opens into, in the order they are walked. Named
// here once because the index card and the stepper inside both print them and
// they must never drift apart.
const ROOMS = ["the cause", "the machine", "prove it"]
// The same, in Italian.
const ROOMS_IT = [markItalian("la causa"), markItalian("la macchina"), markItalian("dimostralo")]

function ago(iso) {
  if (!iso) return ""
  const d = Math.floor((Date.now() - new Date(iso)) / 86400000)
  if (d <= 0) return tr("today", "oggi")
  if (d === 1) return tr("yesterday", "ieri")
  if (d < 30) return tr(`${d} days ago`, `${d} giorni fa`)
  if (d < 60) return tr("last month", "il mese scorso")
  return tr(`${Math.round(d / 30)} months ago`, `${Math.round(d / 30)} mesi fa`)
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

  // Every cause in this file carries its sentence, so the chapters of the
  // beliefs stored in this browser are fetched once on arrival.
  let myBeliefIds = []
  try { myBeliefIds = (getBeliefs() || []).map(b => b.id) } catch { myBeliefIds = [] }
  useBeliefText(myBeliefIds)
  const [tick, setTick] = useState(0)
  const [sel, setSel] = useState(openId)
  const [act, setAct] = useState(1)
  // ONE PRESS, ONE ACT. The clamp below stops an overshoot landing on a
  // screen that does not exist; this stops a double tap spending two acts
  // and walking the reader past one they never saw. The lock is a ref, so
  // it is set before the second press can arrive, and it is released by the
  // effect that fires once the new act is actually on screen.
  const actMoving = useRef(false)
  useEffect(() => { actMoving.current = false }, [act])
  // The chapters that hold the questions for the cause being read. Only
  // those are fetched, and `poolTick` is what tells the memo below to look
  // again once they have arrived: the cause can also be chosen by the
  // caller (openId), where there is no click to await on.
  const [poolTick, setPoolTick] = useState(0)
  useEffect(() => {
    if (!sel) return
    let alive = true
    ensureChaptersForBeliefs([sel]).then(() => { if (alive) setPoolTick(t => t + 1) }).catch(() => {})
    return () => { alive = false }
  }, [sel])

  // A NEW ACT IS NOT A NEW PAGE. Sending the window to zero on every act
  // put the heading and the quote back on screen and the act's own first
  // line below the fold: on a 375 by 667 phone the retest opened on a
  // question with every option out of sight, and the first thing it asked
  // of a reader who had just pressed "prove it" was to go looking. A new
  // cause still starts at the top, because the quote is the point of it.
  // An act starts at the stepper, which keeps the three steps on screen
  // and puts the act under them.
  const railRef = useRef(null)
  useEffect(() => {
    if (act === 1) { try { window.scrollTo({ top: 0, behavior: "auto" }) } catch {} ; return }
    const el = railRef.current
    if (!el) return
    const r = requestAnimationFrame(() => {
      const top = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY) - 12)
      try { window.scrollTo({ top, behavior: "auto" }) } catch {}
    })
    return () => cancelAnimationFrame(r)
  }, [sel, act])

  const all = useMemo(() => {
    let bs = []
    try { bs = getBeliefs() } catch {}
    return bs.filter(b => beliefExists(b.id))
  }, [tick])
  const live = all.filter(b => b.status !== "retired")
  const closed = all.filter(b => b.status === "retired")

  const entry = sel ? all.find(b => b.id === sel) : null
  const mis = sel ? getMisconception(sel) : null
  const rep = sel ? getRepair(sel) : null
  const traps = useMemo(() => (sel ? trapsFor(sel) : []), [sel, poolTick])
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
    // THE CARDS ARE THE SENTENCES, so until the sentences are here there
    // are no cards to draw. Every CauseCard opens by reading its belief's
    // own wording and the chapter inside it, and when the catalogue became
    // one file per chapter this page started rendering those cards from
    // nothing: pressing "take them apart" on a home page whose sentences
    // had not landed, or had failed, threw straight into the root boundary,
    // which then told the reader a new version of the site had gone up.
    // Measured by blocking the belief chunks and pressing the button.
    //
    // All or none, deliberately. The counts in the band above come from the
    // record and are right from the first frame; the groups below count
    // cards. Drawing the cards that happen to have arrived would put two
    // different numbers for the same thing on one screen, and the wordings
    // for one reader are one or two files that arrive together anyway.
    const wordingsHere = all.every(b => !!getMisconception(b.id))
    const wordingFailed = (() => {
      try { return beliefsFailed(all.map(b => b.id)) } catch { return false }
    })()
    const GROUPS = [
      // "Open causes" and "closed causes" are the filing cabinet's words.
      // These are the reader's: one group is still standing, the other is
      // already beaten.
      { one: tr("still standing", "ancora in piedi"), many: tr("still standing", "ancora in piedi"), list: live, col: warm, closed: false },
      { one: tr("already beaten", "già battuta"), many: tr("already beaten", "già battute"), list: closed, col: sage, closed: true },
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
            <BackPill onClick={goHome} hue={warm} dark={darkMode} style={{ minHeight: 44 }}>{tr(<>
              Home
            </>, <>Home</>)}</BackPill>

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
                  {/* THE SAME FACTS, WITHOUT THE CHARGE SHEET.
                      "The file on you", "caught in the act", "every one of
                      these taken apart": this page was written in the
                      language of surveillance, and a reader who opens it is
                      told that somebody has been keeping a record of their
                      failures. The facts here are the most encouraging ones
                      in the whole app, because an idea that is nearly right
                      is a thing you can finish, and the page should sound
                      like that. */}{tr(<>
                  what you are about to beat
                </>, <>quello che stai per battere</>)}</div>
                <h1 style={{ fontFamily: SERIF, fontSize: "clamp(2.1rem,6.4vw,3.05rem)",
                             fontWeight: 700, color: ink, margin: "0 0 0.9rem",
                             letterSpacing: "-0.028em", lineHeight: 1.06 }}>
                  {live.length === 1 ? tr("One idea,", "Un'idea,") : tr(`${live.length || "No"} ideas,`, live.length ? `${live.length} idee,` : "Nessuna idea,")}{tr(<><br />
                  <span style={{ color: warmT, fontStyle: "italic" }}>each one nearly right.</span></>, <><br /><span style={{ color: warmT, fontStyle: "italic" }}>ognuna quasi giusta.</span></>)}
                </h1>
                <div style={{ fontSize: "clamp(1.1rem,3.2vw,1.22rem)", color: ink2,
                              lineHeight: 1.65, maxWidth: 620 }}>
                  {/* The third sentence used to list the three rooms, which
                      every card below then printed as three chips of its
                      own. Said twice on one screen, once as prose and once
                      as the thing itself. The prose goes. */}{tr(<>
                  None of these is a question you got wrong. Each one is{" "}
                  <b style={{ color: ink }}>a rule you worked out yourself</b> that holds
                  almost everywhere, and <b style={{ color: ink }}>stops holding in exactly
                  one place</b>.
                </>, <>Nessuna di queste è una domanda che hai sbagliato. Ognuna è <b style={{ color: ink }}>una regola che ti sei costruito da solo</b> che vale quasi ovunque, e <b style={{ color: ink }}>smette di valere in un punto preciso</b>.</>)}</div>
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
          ) : !wordingsHere ? (
            <WordingsOnTheWay count={all.length} failed={wordingFailed}
              where={causeChapters(all.map(b => b.id))} card={card}
              bdr={bdr} ink={ink} ink2={ink2} warm={warm} warmT={warmT} dark={darkMode} />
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
                      onOpen={async () => {
                        // Fetched before the card opens, so the first frame
                        // of the file already has its questions.
                        try { await ensureChaptersForBeliefs([b.id]) } catch {}
                        setSel(b.id); setAct(1)
                      }} />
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
  const chName = (CHAPTERS[ch] && chNameOf(CHAPTERS[ch], ch, true)) || ""
  const STEPS = acts === 3
    ? [[tr("the cause", "la causa"), 1], [tr("the machine", "la macchina"), 2], [tr("prove it", "dimostralo"), 3]]
    : [[tr("the cause", "la causa"), 1], [tr("prove it", "dimostralo"), 3]]

  return (
    <div style={{ maxWidth: 940, margin: "0 auto", padding: "1.5rem 1.1rem 4rem" }}>
      <BackPill onClick={() => { setSel(null); setAct(1) }} hue={warm} dark={darkMode}
        style={{ minHeight: 44 }}>{tr(<>
        The file
      </>, <>Il fascicolo</>)}</BackPill>

      <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap",
                    margin: "1.3rem 0 0.7rem" }}>
        <span style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.13em",
                       textTransform: "uppercase", color: "#fff", background: whiteOn(col),
                       borderRadius: 999, padding: "0.26rem 0.75rem" }}>
          {entry.status === "retired" ? tr(`beaten ${ago(entry.retiredAt)}`, `battuta ${ago(entry.retiredAt)}`)
            : tr(`spotted ${hits === 1 ? "once" : hits === 2 ? "twice" : hits + " times"}`, `vista ${hits === 1 ? "una volta" : hits === 2 ? "due volte" : hits + " volte"}`)
              + tr(` · last ${ago(entry.lastHit)}`, ` · ultima volta ${ago(entry.lastHit)}`)}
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
      <div ref={railRef}
           style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "1.8rem" }}>
        {STEPS.map(([label, n], i) => {
          const on = act === n
          return (
            <button key={n} onClick={() => setAct(n)}
              style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem",
                       background: on ? whiteOn(col) : "none", color: on ? "#fff" : ink2,
                       border: `1.5px solid ${on ? col : bdr}`, borderRadius: 999,
                       padding: "0.5rem 1rem", minHeight: 44, cursor: "pointer",
                       fontFamily: "inherit", ...MONO, fontSize: "0.98rem", fontWeight: 800,
                       letterSpacing: "0.06em" }}>
              {/* THE STEP NUMBER IS PART OF THE LABEL, SO IT HAS TO BE READ.
                  It was faded to 0.75 on the lit chip and 0.6 on the others,
                  which measured 3.26:1 and 3.1:1 against their own fills. On
                  a fill tuned so that white just clears 4.5, ANY fade on the
                  white fails, so the lit chip carries its number at full
                  strength and the mono face is what keeps it a number rather
                  than a word. 0.8 is 5.09:1 for the chips that are off. */}
              <span style={{ opacity: on ? 1 : 0.8 }}>{String(i + 1).padStart(2, "0")}</span>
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
              id={sel} entry={entry} onSettled={() => setTick(t => t + 1)}
              card={card} sage={sage} bad={bad} dark={darkMode}
              onOpenFix={onOpenFix && (fix => onOpenFix({ ...fix, fromRepair: sel }))} />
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
                     fontSize: "1.04rem", cursor: "pointer", fontFamily: "inherit" }}>{tr(<>
            ← back a step
          </>, <>← indietro di un passo</>)}</button>
        )}
        {act < 3 && (
          <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}
            // CLAMPED AT THE LAST ACT. Measured: three presses of this
            // button inside one tick took `act` to 4, no `act === n` branch
            // matched, and the screen collapsed from 862 characters to 195
            // with nothing lit and no way forward. React has not
            // re-rendered yet when the second press of a double tap
            // arrives, so `act < 3` on the button cannot be the guard.
            onClick={() => {
              if (actMoving.current) return
              actMoving.current = true
              setAct(a => (a >= 3 ? 3 : (a === 1 && acts === 2 ? 3 : a + 1)))
            }}
            style={{ background: whiteOn(col), border: "none", borderRadius: 12,
                     padding: "0.78rem 1.35rem", color: "#fff", fontWeight: 800, minHeight: 48,
                     fontSize: "1.1rem", cursor: "pointer", fontFamily: "inherit",
                     boxShadow: `0 5px 18px ${col}3a` }}>
            {act === 1 && acts === 3 ? tr("Take it apart yourself →", "Smontala tu →") : tr("Prove it →", "Dimostralo →")}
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
  // THREE NUMBERS IN A COLUMN IS A RECEIPT, NOT A STANDING.
  // They were three rows: a label, a grey note, and a big figure on the
  // right in a colour of its own. Simone: this panel has to look a great
  // deal better. He is right, and the reason it did not is a thing the old
  // version got wrong rather than a matter of taste: the three numbers are
  // not three of a kind. Beaten and still standing are the two halves of
  // ONE quantity, the ideas on this file, and the third is evidence, which
  // is a different unit entirely and was being printed as if it were a
  // third kind of idea.
  // So the two halves are drawn as what they are, one bar with two ends,
  // and the colours stop being decoration: sage is the part that is done
  // and warm is the part that is not, which is the same pairing the rest
  // of the file already uses. The evidence goes underneath, in one line,
  // in the quietest voice on the card, because it is the reason to believe
  // the other two and not a score.
  const total = Math.max(1, open + closed)
  const pct = Math.round((closed / total) * 100)
  const half = (n, label, col, on) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: "0.45rem" }}>
        <span style={{ fontFamily: SERIF, fontSize: "2.3rem", fontWeight: 700,
                       color: on ? col : ink2, opacity: on ? 1 : 0.4, lineHeight: 1,
                       letterSpacing: "-0.04em", fontVariantNumeric: "tabular-nums" }}>
          {n}
        </span>
        <span style={{ fontSize: "1.01rem", fontWeight: 700, color: on ? ink : ink2,
                       lineHeight: 1.2 }}>
          {label}
        </span>
      </div>
    </div>
  )
  return (
    <div style={{ background: card, border: `1px solid ${bdr}`, borderRadius: 20,
                  padding: "1.05rem 1.15rem 1.1rem",
                  boxShadow: dark ? "none" : "0 12px 32px rgba(26,24,20,0.07)" }}>
      <div style={{ ...MONO, fontSize: "max(12.4px, 0.84rem)", fontWeight: 800, letterSpacing: "0.16em",
                    textTransform: "uppercase", color: ink2, marginBottom: "0.8rem" }}>{tr(<>
        where you stand
      </>, <>a che punto sei</>)}</div>

      <div style={{ display: "flex", alignItems: "flex-end",
                    justifyContent: "space-between", gap: "1rem", marginBottom: "0.7rem" }}>
        {half(closed, tr("beaten", closed === 1 ? "battuta" : "battute"), sageT, closed > 0)}
        {half(open, open === 1 ? tr("still standing", "ancora in piedi") : tr("still standing", "ancora in piedi"), warmT, open > 0)}
      </div>

      {/* One bar, two ends, and the width is the fact. */}
      <div style={{ display: "flex", height: 10, borderRadius: 999, overflow: "hidden",
                    background: `${ink2}1f`, gap: 2 }}>
        {closed > 0 && (
          <div style={{ width: `${pct}%`, background: sageT, borderRadius: 999 }} />
        )}
        {open > 0 && (
          <div style={{ flex: 1, background: warmT, borderRadius: 999, opacity: 0.85 }} />
        )}
      </div>

      <div style={{ ...MONO, fontSize: "max(12.4px, 0.86rem)", color: ink2, lineHeight: 1.5,
                    marginTop: "0.65rem" }}>
        {caught === 0
          ? tr("nothing has named one of these yet", "finora nessuna risposta ne ha indicata una")
          : <><span style={{ color: sandT, fontWeight: 800 }}>{caught}</span>{" "}
              {caught === 1 ? tr("answer of yours named one of them", "risposta tua ne ha indicata una") : tr("answers of yours named one of them", "risposte tue ne hanno indicata una")}</>}
      </div>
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
               // THE PAGE WAS ONE COLOUR FROM TOP TO BOTTOM.
               // Every card wore the state colour: warm for the group
               // headed "still standing", sage for the group headed
               // "already beaten". Inside a group that is the same colour
               // on every card, which is a lot of paint spent saying what
               // the heading above the group has already said, and it left
               // a page about four different parts of mathematics looking
               // like one long warning.
               // The rail now carries the CHAPTER, which is the only thing
               // that actually differs from card to card, and the project
               // already gives each discipline a colour on the home grid.
               // The state keeps the one mark it needs: a struck sentence
               // and a beaten badge, which no colour was doing anyway.
               background: dark ? `linear-gradient(145deg, ${catC}1c, ${card} 62%)`
                                : `linear-gradient(145deg, ${catC}12, ${card} 62%)`,
               borderTop: `1.5px solid ${catC}3a`, borderRight: `1.5px solid ${catC}3a`, borderBottom: `1.5px solid ${catC}3a`, borderLeft: `6px solid ${catC}`,
               borderRadius: 18, padding: "1.05rem 1.2rem 1.15rem",
               boxShadow: dark ? "none" : "0 6px 20px rgba(26,24,20,0.05)" }}>

      {/* THE WHOLE CARD WAS ONE COLOUR AND SO NOTHING ON IT WAS FIRST.
          Simone: they are nice but the writing is not clear, because it is
          all coloured the same. Measured on the card he was looking at:
          the ordinal, the chapter chip, the seven tally marks, the words
          "spotted 3 times", the three room chips and the way in were all
          the state colour, and the only thing NOT wearing it was the
          sentence, which is the card.
          The colour budget is now three: the rail says open or beaten, the
          chapter chip says which part of mathematics, and the way in is
          the one thing to press. Everything else is ink or the quiet ink,
          which is what metadata is. */}
      <div style={{ display: "flex", alignItems: "center", gap: "0.55rem", flexWrap: "wrap" }}>
        <span style={{ ...MONO, fontSize: "max(12.4px, 0.88rem)", fontWeight: 800, color: ink2,
                       opacity: 0.6, letterSpacing: "0.04em" }}>
          {String(ord).padStart(2, "0")}
        </span>
        {chName && (
          <span style={{ ...MONO, fontSize: "max(12.4px, 0.86rem)", fontWeight: 700, color: catT,
                         background: "transparent",
                         border: `1px solid ${catC}59`, borderRadius: 999,
                         padding: "0.18rem 0.6rem", whiteSpace: "nowrap" }}>
            {chName}
          </span>
        )}
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4,
                       marginLeft: "auto" }}>
          {Array.from({ length: marks }).map((_, k) => (
            <span key={k} aria-hidden="true"
              style={{ width: 4, height: 13, borderRadius: 2, background: catC,
                       opacity: 0.5 }} />
          ))}
          <span style={{ ...MONO, fontSize: "max(12.4px, 0.84rem)", fontWeight: 700, color: ink2,
                         marginLeft: 4, whiteSpace: "nowrap" }}>
            {closed ? tr(`beaten ${ago(b.retiredAt)}`, `battuta ${ago(b.retiredAt)}`)
              : tr(`spotted ${hits === 1 ? "once" : hits === 2 ? "twice" : hits + " times"}`, `vista ${hits === 1 ? "una volta" : hits === 2 ? "due volte" : hits + " volte"}`)}
          </span>
        </span>
      </div>

      <div style={{ fontFamily: SERIF, fontSize: "clamp(1.24rem,3.9vw,1.42rem)", fontWeight: 700,
                    color: ink, lineHeight: 1.34, letterSpacing: "-0.014em",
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
        {(acts === 3 ? tr(ROOMS, ROOMS_IT) : tr(ROOMS, ROOMS_IT).filter(r => r !== "the machine"))
          .map((room, k) => (
          <span key={room} style={{ ...MONO, fontSize: "max(12.4px, 0.8rem)", fontWeight: 700,
                                    color: ink2, background: "transparent",
                                    border: `1px solid ${bdr}`, borderRadius: 999,
                                    padding: "0.16rem 0.55rem", whiteSpace: "nowrap" }}>
            <span style={{ color: ink2, fontWeight: 800, opacity: 0.7 }}>{k + 1}</span>
            &nbsp;{room}
          </span>
        ))}
      </div>

      <div className="rf-go" style={{ alignSelf: "flex-start", fontFamily: SERIF,
                                      fontSize: "1.02rem", fontWeight: 800, color: catT,
                                      letterSpacing: "-0.01em", borderRadius: 999,
                                      border: `1.5px solid ${catC}77`,
                                      background: dark ? `${catC}26` : `${catC}14`,
                                      padding: "0.42rem 0.95rem", marginTop: "0.1rem" }}>
        {/* A BEATEN IDEA IS NOT SOMETHING TO TAKE APART. The same
            label sat on both groups, so the page offered the identical
            move on a sentence that is still costing the reader something
            and on one they have already closed. */}
        {closed ? <>{tr(<>Read it back &rarr;</>, <>Rileggila →</>)}</> : <>{tr(<>Take it apart &rarr;</>, <>Smontala →</>)}</>}
      </div>
    </motion.button>
  )
}

// ── the empty file ───────────────────────────────────────────────────────────
// The state almost every reader sees first, and it used to be one dashed
// rectangle holding a paragraph. The two panels split the paragraph along the
// line it was already drawing: the things that never open a cause, and the one
// thing that does.
// What this page says while the wordings are still coming, what it says once
// they are not coming, and what it says when neither has happened for long
// enough that waiting is no longer an answer. Three states because there are
// three facts: `failed` is the loader reporting a chapter that came back with
// nothing, and the timer only covers the case it cannot report on. The first
// version called it a failure on the timer alone, which on a slow connection
// said the wording had not arrived while it was still on its way.
// Which chapters the causes belong to is in the spine, which is resident and
// has not gone anywhere, so this card names them. The sentences are the only
// part that travels by chapter, and a card that can still say something true
// about the file is worth more than one that only apologises for it.
function causeChapters(ids) {
  const ns = [...new Set((ids || []).map(id => {
    const r = (() => { try { return beliefSpine(id) } catch { return null } })()
    return r && r.mod
  }).filter(Boolean))]
  const names = ns.map(n => (CHAPTERS[n] && chNameOf(CHAPTERS[n], n))).filter(Boolean)
  if (!names.length) return ""
  if (names.length === 1) return tr(`All of them in ${names[0]}.`, `Tutte in ${names[0]}.`)
  if (names.length === 2) return tr(`In ${names[0]} and ${names[1]}.`, `In ${names[0]} e ${names[1]}.`)
  if (names.length === 3) return tr(`In ${names[0]}, ${names[1]} and ${names[2]}.`, `In ${names[0]}, ${names[1]} e ${names[2]}.`)
  return names.length === 1 ? tr(`All of it in one chapter.`, `Tutto in un capitolo.`) : tr(`Across ${names.length} chapters.`, `In ${names.length} capitoli.`)
}

function WordingsOnTheWay({ count, failed, where, card, bdr, ink, ink2, warm, warmT, dark }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 8000)
    return () => clearTimeout(t)
  }, [])
  const stuck = failed || slow
  return (
    <div style={{ borderRadius: 24, border: `1px solid ${bdr}`, overflow: "hidden",
                  background: card, maxWidth: 560,
                  boxShadow: dark ? "none" : "0 12px 34px rgba(26,24,20,0.06)" }}>
      <div style={{ padding: "1.8rem 1.7rem" }}>
        <div style={{ ...MONO, fontSize: "max(12.4px, 0.8rem)", fontWeight: 800, letterSpacing: "0.15em",
                      textTransform: "uppercase", color: warmT, marginBottom: "0.6rem" }}
             role="status" aria-live="polite">
          {failed ? tr("the wording did not arrive", "le parole non sono arrivate")
            : slow ? tr("this is taking too long", "ci sta mettendo troppo")
            : tr("opening the file", "apro il fascicolo")}
        </div>
        <div style={{ fontFamily: SERIF, fontSize: "1.5rem", fontWeight: 700, color: ink,
                      lineHeight: 1.25, marginBottom: where ? "0.35rem" : "0.6rem" }}>
          {count === 1 ? tr("One cause is in here.", "Qui dentro c'è una causa.") : tr(`${count} causes are in here.`, `Qui dentro ci sono ${count} cause.`)}
        </div>
        {/* The detail at reading size, under the fact, not inside it. */}
        {where ? (
          <div style={{ fontSize: "1.02rem", color: ink2, lineHeight: 1.5,
                        marginBottom: "0.6rem" }}>{where}</div>
        ) : null}
        <div style={{ fontSize: "1.06rem", color: ink2, lineHeight: 1.65 }}>
          {failed
            ? tr(`What did not come down is the sentence that goes with each one, which
               is a separate file. The record itself is here and safe, and reloading
               the page gets the rest.`, `Quello che non è arrivato è la frase che accompagna ciascuna, che sta in un file a parte. Il registro invece è qui e al sicuro, e ricaricando la pagina arriva il resto.`)
            : slow
            ? tr(`The sentence that goes with each one is a separate file and it is still
               not here. The record itself is here and safe, and reloading the page is
               the quickest way through it.`, `La frase che accompagna ciascuna sta in un file a parte e non è ancora arrivata. Il registro invece è qui e al sicuro, e ricaricare la pagina è il modo più veloce per sbloccarla.`)
            : tr("Each one is a sentence, and the sentences are on their way.", "Ognuna è una frase, e le frasi stanno arrivando.")}
        </div>
        {stuck && (
          <button type="button" onClick={() => window.location.reload()}
            style={{ ...MONO, marginTop: "1.1rem", fontSize: "0.95rem", fontWeight: 700,
                     letterSpacing: "0.04em", padding: "0.7rem 1.15rem", borderRadius: 11,
                     minHeight: 44, cursor: "pointer", border: `2px solid ${warm}`,
                     background: dark ? warm : whiteOn(warm),
                     color: dark ? "#14110c" : "#ffffff" }}>{tr(<>
            Reload the page
          </>, <>Ricarica la pagina</>)}</button>
        )}
      </div>
    </div>
  )
}

function EmptyFile({ card, bdr, ink, ink2, paper, warm, sage, warmT, sageT, dark }) {
  const NEVER = [tr("being slow", "essere lento"), tr("using a hint", "usare un suggerimento"), tr("an ordinary miss", "un errore qualunque")]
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
                      maxWidth: 620, margin: "0 auto 0.7rem" }}>{tr(<>
          The file is empty, and that is the honest state{" "}
          <span style={{ color: sageT, fontStyle: "italic" }}>rather than a compliment.</span></>, <>Il fascicolo è vuoto, e questo è lo stato onesto delle cose <span style={{ color: sageT, fontStyle: "italic" }}>più che un complimento.</span></>)}
        </div>
        <div style={{ fontSize: "1.1rem", color: ink2, lineHeight: 1.6, maxWidth: 560,
                      margin: "0 auto" }}>{tr(<>
          Nothing has named a step in your reasoning yet, which is not the same as nothing
          having gone wrong.
        </>, <>Finora niente ha indicato un passo del tuo ragionamento, che non è la stessa cosa del fatto che niente sia andato storto.</>)}</div>
      </div>

      <div className="rf-why" style={{ borderTop: `1px solid ${bdr}` }}>
        <div style={{ padding: "1.3rem 1.5rem 1.4rem",
                      background: dark ? `${sage}0e` : `${sage}09` }}>
          <div style={{ ...MONO, fontSize:"max(12.4px, 0.87rem)", fontWeight: 800, letterSpacing: "0.15em",
                        textTransform: "uppercase", color: sageT, marginBottom: "0.75rem" }}>{tr(<>
            what never opens one
          </>, <>cosa non ne apre mai uno</>)}</div>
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
          <div style={{ ...MONO, fontSize:"max(12.4px, 0.87rem)", fontWeight: 800, letterSpacing: "0.15em",
                        textTransform: "uppercase", color: warmT, marginBottom: "0.75rem" }}>{tr(<>
            what does
          </>, <>cosa invece lo apre</>)}</div>
          <div style={{ fontSize: "1.06rem", color: ink, lineHeight: 1.6 }}>{tr(<>
            Choosing an option that{" "}
            <b style={{ color: warmT }}>nothing except one particular idea</b> would make you
            choose. That pick names the idea, and the idea gets a file.
          </>, <>Scegliere un'opzione che <b style={{ color: warmT }}>niente tranne un'idea precisa</b> ti farebbe scegliere. Quella scelta dà un nome all'idea, e l'idea riceve un fascicolo.</>)}</div>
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

function ActOne({ mis, rep, traps, col, ink, ink2, bdr, card, sage, bad, dark, onOpenFix,
                 id, entry, onSettled }) {
  // Open only when the reader asks for it. The sentence is the subject of
  // this act, so the place to say "that is not mine" is here, under it, and
  // not on a screen they have to go and find.
  const [arguing, setArguing] = useState(false)
  // The gentlest question in the pool, so the reader looks at the step
  // rather than blaming the question, AND one from the belief's own
  // chapter when there is one. Measured on "the number sitting on its own
  // is the root": the gentlest question in the bank that offers that trap
  // was a three-dimensional ray meeting a floor, which is a true instance
  // of the same slip and a baffling thing to show somebody who has just
  // read a sentence about quadratics. Same chapter first, gentlest within
  // it, and the old behaviour as the fallback.
  //
  // WHICH CHAPTER A QUESTION IS IN IS q.mod, NOT chapterOf(q.skill). Those
  // two disagree for the nine tags asked in two chapters, and the test used
  // to be written on the skill alone, which got this backwards both ways.
  // Fifteen beliefs had no trap whose SKILL was filed under their home
  // chapter even though the trap itself sat in that chapter, so the filter
  // emptied and the fallback handed over whatever was gentlest anywhere. Six
  // more passed the test on the skill while the question came from somewhere
  // else: "examples count as proof" is taken apart in chapter 19 and was
  // answered with Euclid's primes from chapter 20, with three counterexample
  // questions from chapter 19 itself waiting unused. The question's own
  // chapter is the first rung now, the skill's chapter the second, and the
  // gentlest anywhere is still the floor.
  const home = mis.fix && mis.fix.mod
  const q = (() => {
    if (!traps.length) return null
    if (home) {
      const here = traps.filter(t => t && t.mod === home)
      if (here.length) return here[here.length - 1]
      const mine = traps.filter(t => t && t.skill && chapterOf(t.skill) === home)
      if (mine.length) return mine[mine.length - 1]
    }
    return traps[traps.length - 1]
  })()
  const Block = (props) => <Panel card={card} dark={dark} {...props} />
  return (
    <div>
      {/* THE WRONG STEP AND THE TRUE ONE ARE A PAIR, SO THEY STAND AS A PAIR.
          Stacked, the reader meets the mistake, scrolls, and meets the
          correction four hundred pixels later with the mistake no longer on
          screen, which is exactly the comparison the page exists to make.
          Side by side the two are read in one movement of the eye, and the
          whole act is a screen shorter. Under 760 they stack, because two
          columns on a phone are two slivers. */}
      <div style={{ display: "grid", gap: "1rem", marginBottom: "1.5rem",
                    gridTemplateColumns: "repeat(auto-fit,minmax(min(330px, 100%),1fr))",
                    alignItems: "start" }}>
      {rep && rep.chain && (
        <Block flush label={tr("what it makes you do", "cosa ti fa fare")} col={bad} mark="✕">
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

      <Block flush label={tr("what is actually true", "cosa è vero davvero")} col={sage} mark="✓">
        <div style={{ fontSize: "clamp(1.16rem,3.5vw,1.3rem)", color: ink, lineHeight: 1.68 }}>
          {chipMaths(mis.but, sage, dark)}
        </div>
        {rep && rep.watch && !restates(rep.watch, mis.but) && (
          <div style={{ marginTop: "1rem", paddingTop: "0.9rem",
                        borderTop: `1px dashed ${sage}55`, display: "flex", gap: "0.7rem",
                        alignItems: "flex-start" }}>
            {tr(<><span style={{ ...MONO, fontSize: "max(12.4px, 0.82rem)", fontWeight: 800, letterSpacing: "0.14em",
                           textTransform: "uppercase", color: sage, flexShrink: 0,
                           paddingTop: "0.2rem" }}>
              carry this
            </span>
            <span style={{ fontFamily: SERIF, fontSize: "clamp(1.16rem,3.5vw,1.3rem)",
                           fontWeight: 700, color: ink, lineHeight: 1.5, minWidth: 0 }}>
              {rep.watch}
            </span></>, <><span style={{ ...MONO, fontSize: "max(12.4px, 0.82rem)", fontWeight: 800, letterSpacing: "0.14em",
                           textTransform: "uppercase", color: sage, flexShrink: 0,
                           paddingTop: "0.2rem" }}>portati via questo</span><span style={{ fontFamily: SERIF, fontSize: "clamp(1.16rem,3.5vw,1.3rem)",
                           fontWeight: 700, color: ink, lineHeight: 1.5, minWidth: 0 }}>{rep.watch}</span></>)}
          </div>
        )}
      </Block>
      </div>

      {q && (
        <Block label={tr("what it does to a real question", "cosa fa a una domanda vera")} col={col} mark="?">
          {/* THE QUESTION BEFORE THE PICTURE. The drawing was on top, so a
              reader met a graph with no idea what was being asked of it and
              had to come back to it after reading the question. */}
          <div style={{ fontFamily: SERIF, fontSize: "clamp(1.2rem,3.8vw,1.38rem)", fontWeight: 700,
                        color: ink, lineHeight: 1.45, marginBottom: "1rem" }}>
            {tQ(q)}
          </div>
          {/* The two answers as two columns rather than two rows with their
              values flung to the right margin: a comparison belongs beside
              itself, and a number eight hundred pixels from its own label is
              not beside anything. */}
          <div style={{ display: "grid", gap: "0.7rem", marginBottom: "1rem",
                        gridTemplateColumns: "repeat(auto-fit,minmax(min(220px, 100%),1fr))" }}>
            {[[bad, "✕", tr("what this belief answers", "cosa risponde questa convinzione"), tOpt(q, q.trapOption)],
              [sage, "✓", tr("what is true", "cosa è vero"), tOpt(q, q.options[q.correct])]].map(([c, mark, label, val]) => (
              <div key={label} style={{ borderRadius: 13, border: `1.5px solid ${c}55`,
                                        background: dark ? `${c}18` : `${c}0d`,
                                        padding: "0.8rem 0.95rem 0.85rem" }}>
                <span style={{ display: "flex", alignItems: "center", gap: "0.55rem" }}>
                  <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: 7,
                    display: "grid", placeItems: "center", flexShrink: 0, background: c,
                    color: "#fff", ...MONO, fontSize: "max(12.4px, 0.84rem)", fontWeight: 800 }}>{mark}</span>
                  <span style={{ ...MONO, fontSize: "max(12.4px, 0.78rem)", fontWeight: 800,
                                 letterSpacing: "0.12em", textTransform: "uppercase", color: c }}>
                    {label}
                  </span>
                </span>
                <div style={{ ...MONO, fontSize: "clamp(1.2rem,3.6vw,1.44rem)", fontWeight: 800,
                              color: ink, marginTop: "0.5rem", overflowWrap: "anywhere" }}>
                  {val}
                </div>
              </div>
            ))}
          </div>
          {/* and the drawing last, at a size that supports the question
              instead of dominating the panel */}
          {(q.visual || q.viz) && (
            <div style={{ maxWidth: 520, margin: "0 auto 0.9rem" }}>
              <PracticeVisual tag={q.visual} viz={tViz(q)} dark={dark} seed={q.skill || q.q} />
            </div>
          )}
          {traps.length > 1 && (
            <div style={{ ...MONO, fontSize: "1rem", color: ink2, marginTop: "0.9rem" }}>
              {tr(<>the same step is waiting in {traps.length - 1} other{" "}
              {traps.length - 1 === 1 ? "question" : "questions"} in the bank</>,
                traps.length - 1 === 1 ? "lo stesso passo ti aspetta in un'altra domanda della banca"
                  : `lo stesso passo ti aspetta in altre ${traps.length - 1} domande della banca`)}
            </div>
          )}
        </Block>
      )}

      {/* TWO MOVES, AND THEY ARE NOT THE SAME KIND OF MOVE. The first is
          the constructive one and stays first. The second is the one the
          end of every session promises and that nothing on this page
          offered: a reader who has just read a sentence attributed to them
          and does not recognise it can say so here. It is drawn quieter and
          dashed, because disagreeing should be available rather than
          suggested, and it only appears when there is a question in the
          bank able to settle the argument. A belief already closed is not
          argued with: there is nothing left to take off the list. */}
      <div style={{ display: "flex", gap: "0.7rem", flexWrap: "wrap", alignItems: "center" }}>
        {mis.fix && onOpenFix && (
          <button onClick={() => onOpenFix(mis.fix)}
            style={{ display: "inline-flex", alignItems: "center", gap: "0.55rem",
                     background: dark ? `${col}1a` : `${col}0e`,
                     border: `1.5px solid ${col}66`, borderRadius: 12,
                     padding: "0.72rem 1.2rem", color: textSafe(col, dark), fontWeight: 700,
                     minHeight: 46, fontSize: "1.04rem", cursor: "pointer",
                     fontFamily: "inherit" }}>{tr(<>
            Read the slide this comes from{" "}
            <span aria-hidden="true" style={{ ...MONO }}>&rarr;</span></>, <>Leggi la slide da cui viene <span aria-hidden="true" style={{ ...MONO }}>→</span></>)}
          </button>
        )}
        {id && entry && entry.status !== "retired" && traps.length > 0 && (
          <button type="button" onClick={() => setArguing(v => !v)}
            aria-expanded={arguing}
            style={{ background: "none",
                     border: `1.5px ${arguing ? "solid" : "dashed"} ${col}77`,
                     borderRadius: 12, padding: "0.72rem 1.2rem",
                     color: textSafe(col, dark), fontWeight: 700, minHeight: 46,
                     fontSize: "1.04rem", cursor: "pointer", fontFamily: "inherit" }}>
            {arguing ? tr("Never mind", "Lascia stare") : tr("This is not what I think", "Non è quello che penso")}
          </button>
        )}
      </div>
      <AnimatePresence>
        {arguing && (
          <SettleIt key={id} misId={id} col={col} dark={dark} ink={ink} ink2={ink2}
            card={card} bdr={bdr} tried={entry ? entry.disputes || 0 : 0}
            avoid={(entry && entry.hitQids) || []} never={q ? q.q : null}
            onDone={() => { setArguing(false); onSettled && onSettled() }} />
        )}
      </AnimatePresence>
    </div>
  )
}

// ── SETTLE IT: the fast path, which had no door ──────────────────────────────
// THE APP PROMISED THIS TWICE AND OFFERED IT NOWHERE. The summary at the end
// of every session that caught a belief says, in these words, that closing one
// the ordinary way takes several clean answers across days, and that "if you
// read that back and it is simply not what you think, the map lets you say so
// and settle it in a single question". The map did not. `settleDispute` in
// useMisconceptions.js is complete and carefully argued, the questions that
// offer each trap are indexed, and the panel below was written for the
// beliefs page that is no longer mounted. A reader who disagreed was sent to
// a screen with nothing on it to disagree with.
//
// So this is the same panel, in this file, with the same contract. Nothing
// about the model changed: the rules it runs on are in the long note above
// `settleDispute`, and the short version is that a dispute is not an absence.
// The reader states the sentence is not theirs, and is handed the hardest
// question in the bank that offers exactly that trap, with no hint, having
// already said what the answer should be. Winning retires the belief on that
// one act. Walking into the trap after claiming not to hold it lands as a
// full-weight hit. Being wrong some OTHER way settles nothing and says so,
// which is the whole reason `trap` is passed separately.
// `never` is the question this page is ALREADY showing with its answer on it.
// `avoid` is a preference: questions that have caught the reader are set
// aside, and if setting them aside empties the pool they come back, because a
// belief offered by one question must still be arguable. `never` is not a
// preference. Handing back the item whose answer is printed a few hundred
// pixels up this same page would let somebody close a belief by reading, and
// the whole justification for settling in one answer is that the answer was
// an act.
function SettleIt({ misId, col, dark, ink, ink2, card, bdr, tried = 0, avoid = [], never = null, onDone }) {
  // The questions that have already caught this belief are set aside first:
  // the head of the list is usually the one that raised it a minute ago, and
  // handing that back lets somebody close a belief from short-term memory.
  // Some beliefs are offered by exactly one question in the bank, so when
  // setting those aside empties the pool the full list comes back rather than
  // the argument becoming impossible to have.
  // The questions already seen, joined into one string, so that the memo has
  // a dependency it can compare. `avoid` is an array built fresh by the
  // caller on every render, so listing it directly would rebuild the pool
  // every time; its contents are what matter and avoidKey is its contents.
  // The array itself is still what gets passed in, untouched, because a
  // question's text is free to contain any character including the one
  // joined on.
  const avoidKey = avoid.join("|")
  const pool = useMemo(() => {
    const mcq = (list) => list.filter(q => q && (!q.type || q.type === "mcq")
      && Array.isArray(q.options) && q.options.length > 1)
    const allowed = (list) => list.filter(q => !never || q.q !== never)
    const fresh = allowed(mcq(getTrapQuestions(misId, { exclude: avoid })))
    return fresh.length ? fresh : allowed(mcq(getTrapQuestions(misId)))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- avoidKey IS avoid
  }, [misId, avoidKey, never])
  // Hardest first, but a second argument about the same belief must not be
  // the same question again: answering from memory would settle nothing.
  // Each new dispute steps one further down the list and wraps.
  const [idx] = useState(() => (pool.length ? tried % pool.length : 0))
  const [q] = useState(() => pool.length ? pool[idx] : null)
  const [t0] = useState(() => Date.now())
  const sounds = useSounds()   // at the top: there is an early return below
  const [picked, setPicked] = useState(null)
  // A ref, not the state: two taps inside one React batch both read the same
  // render's `picked` and both go through, which on a loss is two
  // full-weight hits for one argument.
  const locked = useRef(false)
  const timer = useRef(null)
  const headRef = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  // The control that opens this panel stays, but focus has to come here or a
  // keyboard reader is left at the top of the page after asking for it.
  useEffect(() => { headRef.current && headRef.current.focus() }, [])
  // THE DISPUTE DEALT ITS OPTIONS IN SOURCE ORDER. The correct answer is the
  // first option in 410 of the 528 questions in the bank, so a reader who
  // pressed A settled better than three disputes in four while holding no
  // position at all, and a dispute is the one place in the project where a
  // stated position is recorded against a belief. Practice deals its options
  // in dealOptions and the retest further down shuffles its own; this third
  // path was the one left out. `picked` stays an index into q.options, so
  // the trap check and the win check below are untouched, and the letter
  // beside a tile comes from where it sits on screen.
  const dealt = useMemo(() => {
    const a = q ? q.options.map((t, k) => ({ t, k })) : []
    for (let j = a.length - 1; j > 0; j--) {
      const r = Math.floor(Math.random() * (j + 1));
      [a[j], a[r]] = [a[r], a[j]]
    }
    return a
  }, [q])
  // NO QUESTION TO ARGUE WITH IS AN ANSWER, NOT A DEAD END. A hundred and
  // fifty-four of the three hundred and thirty beliefs are offered by exactly
  // one question in the whole bank, and for those that one question is the
  // one printed above with its answer beside it. Settling against it would be
  // settling from the page rather than from the reader, so the argument is
  // refused and the reason is given. Hiding the control instead would have
  // been worse: the end of every session tells the reader this exists, and
  // half of them would arrive and find nothing.
  if (!q) {
    return (
      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
        exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.3 }}
        style={{ overflow: "hidden" }}>
        <div style={{ marginTop: "1rem", border: `1.5px dashed ${col}77`, borderRadius: 16,
                      padding: "1rem 1.15rem", maxWidth: 640, background: dark ? `${col}0d` : `${col}08` }}>
          <div ref={headRef} tabIndex={-1} role="heading" aria-level={3}
               style={{ ...MONO, fontSize: "max(12.4px, 0.86rem)", fontWeight: 800, letterSpacing: "0.15em",
                        textTransform: "uppercase", color: textSafe(col, dark),
                        marginBottom: "0.5rem", outline: "none" }}>{tr(<>
            not in one answer, not for this one
          </>, <>non con una risposta, non per questa</>)}</div>
          <div style={{ fontSize: "1.08rem", color: ink2, lineHeight: 1.65 }}>{tr(<>
            One question in the bank offers this step, and it is the one above with its
            answer already on it. Settling against that would be settling from the page
            rather than from you, which is the one thing this model does not accept
            anywhere. The ordinary way is still open, and prove it is the room where it
            starts.
          </>, <>Nella banca c'è una sola domanda che propone questo passo, ed è quella qui sopra, con la risposta già scritta. Decidere su quella vorrebbe dire decidere dalla pagina e non da te, che è l'unica cosa che questo modello non accetta da nessuna parte. La strada normale resta aperta, e dimostralo è la stanza da cui parte.</>)}</div>
        </div>
      </motion.div>
    )
  }
  const done = picked !== null
  const won = done && picked === q.correct
  const trapped = done && (q.trapOptions || [q.trapOption]).includes(q.options[picked])

  function choose(i) {
    if (locked.current || done) return
    locked.current = true
    setPicked(i)
    // THE MOST CHARGED ANSWER IN THE PROJECT WAS SILENT. This is the screen
    // where the reader has said "this is not what I think" and is given the
    // hardest question in the bank that offers that exact trap, hint
    // withheld, one answer. Winning it retires the belief on the spot.
    // Nothing made a sound either way, and the only thing that moved was
    // the colour of a tile. Simone: "se risponde bene festeggialo e se
    // risponde male correggilo, ma almeno fagli sentire che non è solo".
    try { i === q.correct ? sounds.correct() : sounds.wrong() } catch {}
    const r = settleDispute({
      id: misId,
      correct: i === q.correct,
      // Whether the option chosen is the one encoding THIS belief. A list,
      // because one question can encode a belief in more than one option.
      trap: (q.trapOptions || [q.trapOption]).includes(q.options[i]),
      ms: Date.now() - t0,
      qid: q.q,
    })
    timer.current = setTimeout(() => onDone && onDone(r && r.won), 4600)
  }

  // Which question is actually being offered, rather than always claiming it
  // is the hardest, because a second argument steps past the hardest.
  const hardness = pool.length === 1 ? tr("the only question I have that offers it", "l'unica domanda che ho che la propone")
    : idx > 0 ? tr("the next one down, since you have had the hardest", "la successiva, visto che la più difficile l'hai già avuta")
    : q.difficulty >= 3 ? tr("the hardest one I have", "la più difficile che ho")
    : q.difficulty === 2 ? tr("a real one", "una vera")
    : tr("one that offers it squarely", "una che la propone senza giri di parole")
  const chapterName = (CHAPTERS[q.mod] && chNameOf(CHAPTERS[q.mod], q.mod)) || tr(`Chapter ${q.mod}`, `Capitolo ${q.mod}`)

  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.3 }}
      style={{ overflow: "hidden" }}>
      <div style={{ marginTop: "1rem", border: `2px solid ${col}`, borderRadius: 16,
                    background: dark ? `${col}10` : `${col}08`, overflow: "hidden",
                    maxWidth: 640 }}>
        <div style={{ background: whiteOn(col), padding: "0.55rem 1.1rem", display: "flex",
                      alignItems: "center", gap: "0.7rem", flexWrap: "wrap" }}>
          {tr(<><span ref={headRef} tabIndex={-1} role="heading" aria-level={3}
            style={{ ...MONO, fontSize: "0.9rem", fontWeight: 800, letterSpacing: "0.16em",
                     textTransform: "uppercase", color: "#fff", outline: "none" }}>
            settle it
          </span>
          <span style={{ ...MONO, fontSize: "0.92rem", color: "#fff", opacity: 0.85 }}>
            one answer · no hint
          </span></>, <><span ref={headRef} tabIndex={-1} role="heading" aria-level={3}
            style={{ ...MONO, fontSize: "0.9rem", fontWeight: 800, letterSpacing: "0.16em",
                     textTransform: "uppercase", color: "#fff", outline: "none" }}>chiudiamola</span><span style={{ ...MONO, fontSize: "0.92rem", color: "#fff", opacity: 0.85 }}>una risposta · niente suggerimenti</span></>)}
        </div>

        <div style={{ padding: "1rem 1.15rem 1.2rem" }}>
          {!done && (
            <div style={{ fontSize: "1.1rem", color: ink2, lineHeight: 1.6,
                          marginBottom: "0.9rem" }}>{tr(<>
              Then take {hardness}. If this is not your belief, it will not catch you.
            </>, <>Allora prendi {hardness}. Se questa non è la tua convinzione, non ti prenderà.</>)}</div>
          )}

          <div style={{ ...MONO, fontSize: "0.9rem", fontWeight: 800, letterSpacing: "0.12em",
                        textTransform: "uppercase", color: textSafe(col, dark),
                        marginBottom: "0.45rem" }}>
            {chapterName}
          </div>
          <div style={{ fontFamily: SERIF, fontSize: "1.32rem", fontWeight: 700, color: ink,
                        lineHeight: 1.45, marginBottom: "0.95rem" }}>
            {tQ(q)}
          </div>

          <div style={{ display: "grid", gap: "0.5rem" }}>
            {dealt.map(({ t: opt, k }, pos) => {
              const isRight = k === q.correct
              const chosen = picked === k
              const show = done && (chosen || isRight)
              const good = "#2D5A4E", badc = "#b5442f"
              const bg = !show ? card : isRight ? (dark ? `${good}26` : `${good}14`)
                                                : (dark ? `${badc}26` : `${badc}14`)
              const bc = !show ? bdr : isRight ? good : badc
              return (
                <motion.button key={k} whileHover={done ? {} : { x: 3 }}
                  whileTap={done ? {} : { scale: 0.99 }}
                  onClick={() => choose(k)} disabled={done}
                  style={{ textAlign: "left", background: bg, border: `1.5px solid ${bc}`,
                           borderRadius: 11, padding: "0.7rem 0.95rem", color: ink,
                           fontSize: "1.14rem", fontFamily: "inherit", minHeight: 46,
                           cursor: done ? "default" : "pointer",
                           opacity: done && !show ? 0.42 : 1,
                           display: "flex", alignItems: "center", gap: "0.7rem" }}>
                  <span style={{ ...MONO, fontSize: "0.9rem", fontWeight: 800, color: bc,
                                 flexShrink: 0 }}>
                    {show ? (isRight ? "\u2713" : "\u2717") : String.fromCharCode(65 + pos)}
                  </span>
                  <span style={{ minWidth: 0 }}>{tOpt(q, opt)}</span>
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
                  in front of them. */}
              <PiSays dark={dark} mark markCol={col} speakNow
                text={won
                  ? tr("You were right and I was wrong. I will take that off the list, and I will remember you argued for it.", "Avevi ragione tu e avevo torto io. La tolgo dalla lista, e mi ricorderò che l'hai difesa.")
                  : trapped
                  ? tr("It caught you. I would rather be told I am wrong and be proved right than never be told at all, so do that again whenever you think it.", "Ti ha preso. Preferisco sentirmi dire che sbaglio e avere ragione piuttosto che non sentirmelo dire mai, quindi rifallo ogni volta che lo pensi.")
                  : tr("Wrong, but not by the thing we were arguing about. That question got you a different way, so the argument is still open.", "Sbagliata, ma non per la cosa su cui stavamo discutendo. Quella domanda ti ha preso in un altro modo, quindi la discussione è ancora aperta.")}>
                <span style={{ fontSize: "1.1rem", lineHeight: 1.6, color: ink }}>
                  {won
                    ? <>{tr(<>You were right and I was wrong. I will take that off the list, and
                      I will remember <b style={{ color: ink }}>you argued for it</b>.</>, <>Avevi ragione tu e avevo torto io. La tolgo dalla lista, e mi ricorderò <b style={{ color: ink }}>che l'hai difesa</b>.</>)}</>
                    : trapped
                    ? <>{tr(<>It caught you. I would rather be told I am wrong and be proved
                      right than <b style={{ color: ink }}>never be told at all</b>, so do
                      that again whenever you think it.</>, <>Ti ha preso. Preferisco sentirmi dire che sbaglio e avere ragione piuttosto che <b style={{ color: ink }}>non sentirmelo dire mai</b>, quindi rifallo ogni volta che lo pensi.</>)}</>
                    : <>{tr(<>Wrong, but <b style={{ color: ink }}>not by the thing we were
                      arguing about</b>. That question got you a different way, so the
                      argument is still open.</>, <>Sbagliata, ma <b style={{ color: ink }}>non per la cosa su cui stavamo discutendo</b>. Quella domanda ti ha preso in un altro modo, quindi la discussione è ancora aperta.</>)}</>}
                </span>
              </PiSays>
            </motion.div>
          )}
        </div>
      </div>
    </motion.div>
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
                    borderTop: `1.5px solid ${warm}3a`, borderRight: `1.5px solid ${warm}3a`, borderBottom: `1.5px solid ${warm}3a`, borderLeft: `5px solid ${warm}`,
                    background: dark ? `linear-gradient(152deg, ${warm}22, ${card} 58%)`
                                     : `linear-gradient(152deg, ${warm}18, ${card} 58%)`,
                    padding: "0.9rem 1.2rem 1rem" }}>
        <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: 8, flexShrink: 0,
          background: whiteOn(warm), color: "#fff", display: "grid", placeItems: "center", ...MONO,
          fontSize: "max(12.4px, 0.86rem)", fontWeight: 800, marginTop: "0.18rem" }}>2</span>
        <div style={{ minWidth: 0 }}>
          <div style={{ ...MONO, fontSize: "0.92rem", fontWeight: 800, letterSpacing: "0.15em",
                        textTransform: "uppercase", color: textSafe(warm, dark),
                        marginBottom: "0.4rem" }}>{tr(<>
            take it apart yourself
          </>, <>smontala tu</>)}</div>
          <div style={{ fontSize: "clamp(1.1rem,3.3vw,1.22rem)", color: ink2, lineHeight: 1.6 }}>{tr(<>
            Every number below is computed from where you put your hands. There is{" "}
            <b style={{ color: ink }}>one task</b>, and it cannot be finished while the belief
            above is still being used.
          </>, <>Ogni numero qui sotto è calcolato da dove metti le mani. C'è <b style={{ color: ink }}>un solo compito</b>, e non si può portare a termine finché la convinzione qui sopra è ancora in uso.</>)}</div>
        </div>
      </div>
      {m.kind === "signline" && (
        <SignLine expr={m.expr} factors={m.factors} task={m.task} domain={m.domain} {...common} />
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
  const sounds3 = useSounds()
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
  // Same lock as the acts above, for the same reason: one press, one
  // question. Released by the effect on `i` further down.
  const moving = useRef(false)
  useEffect(() => { moving.current = false }, [i])
  const [picked, setPicked] = useState(null)
  const [score, setScore] = useState({ right: 0, total: 0 })
  // One entry per question answered, so the row of dots at the top can say
  // how the retest is actually going instead of only how far through it is.
  const [marks, setMarks] = useState([])
  const locked = useRef(false)
  const q = pool[i] || null

  // THE NEXT QUESTION IS NOT WHERE THE LAST ANSWER WAS. "Next" is pressed at
  // the foot of an explanation, five hundred pixels down the page, and the
  // question that arrives is laid out from the top of the panel, so the
  // reader was left looking at three options with the question itself above
  // the top of the screen. Measured at 375 by 667: prompt at minus 559.
  // Each question, and the closing card, starts at the top of itself.
  const boxRef = useRef(null)
  useEffect(() => {
    if (i === 0) return
    const el = boxRef.current
    if (!el) return
    const r = requestAnimationFrame(() => {
      const top = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY) - 12)
      try { window.scrollTo({ top, behavior: "auto" }) } catch {}
    })
    return () => cancelAnimationFrame(r)
  }, [i])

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
    // THE RETEST ANSWERED IN SILENCE TOO. This is the third act of the
    // repair file, the questions that decide whether the belief is really
    // gone, and the only thing that happened on an answer was a tile
    // changing colour.
    try { correct ? sounds3.correct() : sounds3.wrong() } catch {}
    setPicked(opt)
    setScore(s => ({ right: s.right + (correct ? 1 : 0), total: s.total + 1 }))
    setMarks(m => [...m, correct])
    try {
      recordPick({ offered: offeredBy(q), picked: correct ? null : tagForOption(q, opt.t),
                   correct, qid: q.q })
      if (onChanged) onChanged()
    } catch {}
  }
  // i === pool.length is the finished state, so the clamp stops there: a
  // second press of Next inside the same tick used to take i past the end
  // of the pool and skip a question nobody answered.
  const next = () => {
    if (moving.current) return
    moving.current = true
    locked.current = false
    setPicked(null)
    setI(k => Math.min(k + 1, pool.length))
  }

  // AN EMPTY POOL HAS TWO CAUSES AND THEY ARE NOT THE SAME SENTENCE. The
  // bank is one file per chapter now, so a pool can be empty because no
  // question in the bank offers this belief as an option, which is a gap and
  // is what the line below was written for, or because the chapter that
  // holds those questions did not come down, which is a download and saying
  // "a gap in the bank" about it would be inventing a fact about the
  // project. `hasTrapFor` answers the first question from the resident
  // index, without fetching anything, so the two can be told apart.
  if (!pool.length) {
    const inTheBank = (() => { try { return hasTrapFor(id) } catch { return false } })()
    return (
      <div style={{ borderRadius: 16, border: `1.5px dashed ${bdr}`, background: card,
                    padding: "1.3rem 1.4rem", fontSize: "1.16rem", color: ink2,
                    lineHeight: 1.7 }}>
        {inTheBank ? (
          <>{tr(<>
            The questions that offer this one as an option are in the bank, and the file
            holding them has not come down. Nothing of yours is lost and nothing is wrong
            with the cause. Reloading the page gets them.
            </>, <>Le domande che propongono questa come opzione sono nella banca, e il file che le contiene non è ancora arrivato. Non hai perso niente e la causa non ha nessun problema. Ricaricando la pagina arrivano.</>)}<div style={{ marginTop: "1rem" }}>
              <button type="button" onClick={() => window.location.reload()}
                style={{ ...MONO, fontSize: "0.95rem", fontWeight: 700, letterSpacing: "0.04em",
                         padding: "0.68rem 1.1rem", borderRadius: 11, minHeight: 44,
                         cursor: "pointer", border: `2px solid ${warm}`,
                         background: dark ? warm : whiteOn(warm),
                         color: dark ? "#14110c" : "#ffffff" }}>{tr(<>
                Reload the page
              </>, <>Ricarica la pagina</>)}</button>
            </div>
          </>
        ) : (
          <>{tr(<>
            No question in the bank offers this one as an option any more, so there is nothing
            honest to retest it with. That is a gap in the bank rather than a verdict on you.
          </>, <>Nella banca nessuna domanda propone più questa come opzione, quindi non c'è niente di onesto con cui rimetterla alla prova. È un buco della banca, non un giudizio su di te.</>)}</>
        )}
      </div>
    )
  }

  if (i >= pool.length) {
    const clean = score.right === score.total
    return (
      <div ref={boxRef}>
        <div style={{ borderRadius: 18, border: `2px solid ${clean ? sage : warm}`,
                      background: dark ? `${clean ? sage : warm}18` : `${clean ? sage : warm}0d`,
                      padding: "1.3rem 1.4rem 1.4rem" }}>
          <div style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.16em",
                        textTransform: "uppercase", color: clean ? sage : warm,
                        marginBottom: "0.5rem" }}>
            {tr(<>{score.right} of {score.total} clean
          </>, <>{score.right} su {score.total} pulite</>)}</div>
          <div style={{ fontFamily: SERIF, fontSize: "clamp(1.3rem,4.2vw,1.6rem)", fontWeight: 700,
                        color: ink, lineHeight: 1.35, marginBottom: "0.7rem" }}>
            {clean ? tr("Nothing caught you this time.", "Questa volta non ti ha preso niente.")
              : tr("It is still in there, and now there is a date on it.", "È ancora lì dentro, e adesso ha una data.")}
          </div>
          <div style={{ fontSize: "clamp(1.1rem,3.3vw,1.22rem)", color: ink2, lineHeight: 1.7 }}>
            {clean
              ? <>{tr(<>That is real evidence and it has been recorded, but one good run is not a
                  closure: a cause only goes quiet after enough clean answers, spread over
                  separate days, with one of them well after the last slip. Come back
                  tomorrow and it will be closer.</>, <>È una prova vera ed è stata registrata, ma un buon giro non basta a chiuderla: una causa si spegne solo dopo abbastanza risposte pulite, distribuite su giorni diversi, con una di queste ben dopo l'ultimo scivolone. Torna domani e sarà più vicina.</>)}</>
              : <>{tr(<>A wrong tagged pick here counts exactly as it would in practice, so the
                  cause has been raised again rather than quietly forgiven. That is the only
                  way the record stays worth reading.</>, <>Una scelta sbagliata etichettata qui conta esattamente come conterebbe in pratica, quindi la causa è stata rialzata invece che perdonata in silenzio. È l'unico modo perché il registro valga la pena di essere letto.</>)}</>}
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
    <div ref={boxRef}>
      <Panel label={tr(`question ${i + 1} of ${pool.length}`, `domanda ${i + 1} di ${pool.length}`)} col={warm} mark={i + 1}
        right={dots} card={card} dark={dark}>
        <div style={{ ...MONO, fontSize: "max(12.4px, 0.88rem)", color: ink2, marginBottom: "0.9rem" }}>{tr(<>
          This counts, exactly as practice does.
        </>, <>Questa conta, esattamente come la pratica.</>)}</div>
        {(q.visual || q.viz) && (
          <div style={{ marginBottom: "1rem" }}>
            <PracticeVisual tag={q.visual} viz={tViz(q)} dark={dark} seed={q.skill || q.q} />
          </div>
        )}
        <div style={{ fontFamily: SERIF, fontSize: "clamp(1.26rem,4vw,1.5rem)", fontWeight: 700,
                      color: ink, lineHeight: 1.4, marginBottom: "1.1rem" }}>
          {chipMaths(tQ(q), warm, dark)}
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
                         borderTop: `1.5px solid ${show ? c : `${warm}3a`}`, borderRight: `1.5px solid ${show ? c : `${warm}3a`}`, borderBottom: `1.5px solid ${show ? c : `${warm}3a`}`,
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
                  {tOpt(q, o.t)}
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
                  {right ? tr("clean", "pulita") : tr("that was the one", "era proprio quella")}
                </div>
                <div style={{ fontSize: "clamp(1.12rem,3.3vw,1.24rem)", color: ink,
                              lineHeight: 1.68 }}>
                  {chipMaths(typeof q.explanation === "string"
                    ? tField(q, "explanation").replace(/<[^>]+>/g, "") : "", right ? sage : bad, dark)}
                </div>
              </div>
              <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} onClick={next}
                style={{ background: whiteOn(warm), border: "none", borderRadius: 13,
                         padding: "0.8rem 1.4rem", color: "#fff", fontWeight: 800,
                         minHeight: 50, fontSize: "1.12rem", cursor: "pointer",
                         fontFamily: "inherit" }}>
                {i + 1 < pool.length ? tr("Next →", "Avanti →") : tr("See where that leaves it →", "Guarda dove la lascia →")}
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </Panel>
    </div>
  )
}
