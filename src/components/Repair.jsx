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
import { CHAPTERS } from "./skillChapters"
import PracticeVisual from "./PracticeVisual"
import Coach, { PiSays } from "./Coach"
import BackPill from "./BackPill"
import SignLine from "./repairs/SignLine"
import ParabolaLab from "./repairs/ParabolaLab"
import VietaLab from "./repairs/VietaLab"

const MONO = { fontFamily: "'DM Mono',monospace" }
const SERIF = "'Fraunces',serif"

function ago(iso) {
  if (!iso) return ""
  const d = Math.floor((Date.now() - new Date(iso)) / 86400000)
  if (d <= 0) return "today"
  if (d === 1) return "yesterday"
  if (d < 30) return `${d} days ago`
  if (d < 60) return "last month"
  return `${Math.round(d / 30)} months ago`
}

// Pull the maths out of a sentence and set it on its own chip. Same rule the
// beliefs panel uses: nothing is rewritten, the expressions just stop hiding
// inside the prose.
const MATHY = /((?:\([^()]{1,26}\)|\b[a-z])(?:[²³ⁿ]|\^\d)?(?:\s*(?:[−+\-±×⋅=≠<>≤≥]|\/)\s*(?:\([^()]{1,26}\)|[−+]?\d+(?:\.\d+)?[a-z]*|[a-z]+)(?:[²³ⁿ]|\^\d)?)+|\([^()]{1,26}\)(?:[²³ⁿ]|\^\d)?)/g
const isMath = m => /[\d²³ⁿ()]/.test(m) && /[−+\-=×\/≤≥<>()]/.test(m)
function chipMaths(txt, col, dark) {
  if (typeof txt !== "string") return txt
  const out = []
  let last = 0, mm
  MATHY.lastIndex = 0
  while ((mm = MATHY.exec(txt)) !== null) {
    if (!isMath(mm[0])) continue
    if (mm.index > last) out.push(txt.slice(last, mm.index))
    out.push(
      <span key={mm.index} style={{ display: "inline-block", ...MONO, fontWeight: 800, color: col,
        whiteSpace: "nowrap", background: dark ? `${col}24` : `${col}14`,
        border: `1px solid ${col}55`, borderRadius: 7, padding: "0.04em 0.4em",
        margin: "0 0.08em", lineHeight: 1.35 }}>{mm[0]}</span>)
    last = mm.index + mm[0].length
  }
  if (last < txt.length) out.push(txt.slice(last))
  return out.length ? out : txt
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
  if (!entry || !mis) {
    return (
      <div style={{ maxWidth: 940, margin: "0 auto", padding: "1.5rem 1.1rem 4rem" }}>
        <BackPill onClick={goHome} hue={warm} dark={darkMode} style={{ minHeight: 44 }}>
          Home
        </BackPill>

        <div style={{ ...MONO, fontSize: "1rem", fontWeight: 800, letterSpacing: "0.18em",
                      textTransform: "uppercase", color: warm, margin: "1.4rem 0 0.5rem" }}>
          the file Pi keeps on you
        </div>
        <h1 style={{ fontFamily: SERIF, fontSize: "clamp(2.1rem,7vw,3rem)", fontWeight: 700,
                     color: ink, margin: "0 0 0.9rem", letterSpacing: "-0.025em",
                     lineHeight: 1.08 }}>
          Every one of these,<br />
          <span style={{ color: warm, fontStyle: "italic" }}>taken apart.</span>
        </h1>
        <div style={{ fontSize: "clamp(1.14rem,3.4vw,1.28rem)", color: ink2, lineHeight: 1.7,
                      maxWidth: 740, marginBottom: "1.6rem" }}>
          A cause is not a question you got wrong. It is{" "}
          <b style={{ color: ink }}>a step in the way you reason</b>, caught in the act, and
          every one of them opens into the same three rooms: the cause and what it makes you
          do, a machine where you can watch it fail with your own hands, and a retest with
          real questions that counts.
        </div>

        {all.length === 0 ? (
          <div style={{ borderRadius: 18, border: `1.5px dashed ${bdr}`, background: card,
                        padding: "1.5rem 1.6rem" }}>
            <div style={{ fontFamily: SERIF, fontSize: "1.35rem", fontWeight: 700, color: ink,
                          lineHeight: 1.5, marginBottom: "0.6rem" }}>
              The file is empty, and that is the honest state rather than a compliment.
            </div>
            <div style={{ fontSize: "1.18rem", color: ink2, lineHeight: 1.7 }}>
              Nothing lands here for being slow, for using a hint, or for an ordinary miss.
              Only one thing opens a cause: choosing an option that nothing except a
              particular idea would make you choose.
            </div>
          </div>
        ) : (
          <>
            {[["open causes", live, warm], ["closed causes", closed, sage]].map(([label, list, col]) =>
              list.length === 0 ? null : (
                <div key={label} style={{ marginBottom: "2rem" }}>
                  <div style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800,
                                letterSpacing: "0.16em", textTransform: "uppercase", color: col,
                                marginBottom: "0.8rem" }}>
                    {list.length} {label}
                  </div>
                  <div style={{ display: "grid", gap: "1rem" }}>
                    {list.map((b, i) => {
                      const m = getMisconception(b.id)
                      const r = getRepair(b.id)
                      const ch = m.fix && m.fix.mod
                      const chName = (CHAPTERS[ch] && CHAPTERS[ch].short) || null
                      const hits = Math.max(1, b.hits || 0)
                      return (
                        <motion.button key={b.id} initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: Math.min(i, 6) * 0.05 }}
                          whileHover={{ y: -2 }}
                          onClick={() => { setSel(b.id); setAct(1) }}
                          style={{ textAlign: "left", width: "100%", cursor: "pointer",
                                   fontFamily: "inherit", background: card,
                                   border: `1.5px solid ${col}44`, borderLeft: `6px solid ${col}`,
                                   borderRadius: 18, padding: "1.1rem 1.25rem 1.2rem",
                                   opacity: label === "closed" ? 0.8 : 1 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem",
                                        flexWrap: "wrap", marginBottom: "0.6rem" }}>
                            <span style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800,
                                           letterSpacing: "0.12em", textTransform: "uppercase",
                                           color: "#fff", background: col, borderRadius: 999,
                                           padding: "0.24rem 0.7rem" }}>
                              {label === "closed" ? `closed ${ago(b.retiredAt)}`
                                : `caught ${hits} ${hits === 1 ? "time" : "times"}`}
                            </span>
                            {chName && (
                              <span style={{ ...MONO, fontSize: "0.92rem", color: ink2 }}>
                                {chName}
                              </span>
                            )}
                            <span style={{ ...MONO, fontSize: "0.88rem", color: ink2,
                                           marginLeft: "auto", whiteSpace: "nowrap" }}>
                              {r && r.machine ? "3 acts" : "2 acts"}
                            </span>
                          </div>
                          <div style={{ fontFamily: SERIF,
                                        fontSize: "clamp(1.18rem,3.8vw,1.36rem)", fontWeight: 700,
                                        color: ink, lineHeight: 1.4,
                                        textDecoration: label === "closed" ? "line-through" : "none" }}>
                            {m.you}
                          </div>
                          <div style={{ ...MONO, fontSize: "1rem", fontWeight: 800, color: col,
                                        marginTop: "0.7rem" }}>
                            open the repair →
                          </div>
                        </motion.button>
                      )
                    })}
                  </div>
                </div>
              ))}
          </>
        )}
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

// ── act one ──────────────────────────────────────────────────────────────────
function ActOne({ mis, rep, traps, col, ink, ink2, bdr, card, sage, bad, dark, onOpenFix }) {
  // the gentlest question in the pool, so the reader looks at the step rather
  // than blaming the question
  const q = traps.length ? traps[traps.length - 1] : null
  const Block = ({ label, lcol, children, flat }) => (
    <div style={{ marginBottom: "1.6rem" }}>
      <div style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.16em",
                    textTransform: "uppercase", color: lcol, marginBottom: "0.6rem" }}>
        {label}
      </div>
      {flat ? children : (
        <div style={{ borderRadius: 16, border: `1.5px solid ${bdr}`, background: card,
                      padding: "1.1rem 1.25rem 1.2rem" }}>
          {children}
        </div>
      )}
    </div>
  )
  return (
    <div>
      {rep && rep.chain && (
        <Block label="what it makes you do" lcol={bad}>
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

      <Block label="what is actually true" lcol={sage}>
        <div style={{ fontSize: "clamp(1.16rem,3.5vw,1.3rem)", color: ink, lineHeight: 1.68 }}>
          {chipMaths(mis.but, sage, dark)}
        </div>
        {rep && rep.watch && (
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
        <Block label="what it does to a real question" lcol={col}>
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
          style={{ background: "none", border: `1.5px dashed ${col}88`, borderRadius: 12,
                   padding: "0.7rem 1.15rem", color: col, fontWeight: 700, minHeight: 46,
                   fontSize: "1.04rem", cursor: "pointer", fontFamily: "inherit" }}>
          Read the slide this comes from →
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
      <div style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.16em",
                    textTransform: "uppercase", color: warm, marginBottom: "0.6rem" }}>
        now take it apart yourself
      </div>
      <div style={{ fontSize: "clamp(1.12rem,3.4vw,1.26rem)", color: ink2, lineHeight: 1.65,
                    marginBottom: "1.4rem", maxWidth: 760 }}>
        Nothing in here is a picture of the rule. Every number is computed from where you put
        your hands, so you are not being shown that the rule holds, you are{" "}
        <b style={{ color: ink }}>watching it hold</b>. There is one task. It cannot be
        finished while the belief above is still being used.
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
  return (
    <div>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between",
                    gap: "0.6rem", flexWrap: "wrap", marginBottom: "0.8rem" }}>
        <span style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.16em",
                       textTransform: "uppercase", color: warm }}>
          question {i + 1} of {pool.length}
        </span>
        <span style={{ ...MONO, fontSize: "0.95rem", color: ink2 }}>
          this counts, exactly as practice does
        </span>
      </div>

      <div style={{ borderRadius: 18, border: `1.5px solid ${bdr}`, background: card,
                    padding: "1.2rem 1.3rem 1.3rem" }}>
        {(q.visual || q.viz) && (
          <div style={{ marginBottom: "1rem" }}>
            <PracticeVisual tag={q.visual} viz={q.viz} dark={dark} seed={q.skill || q.q} />
          </div>
        )}
        <div style={{ fontFamily: SERIF, fontSize: "clamp(1.26rem,4vw,1.5rem)", fontWeight: 700,
                      color: ink, lineHeight: 1.4, marginBottom: "1.1rem" }}>
          {q.q}
        </div>
        <div style={{ display: "grid", gap: "0.7rem" }}>
          {shuffled.map((o, n) => {
            const isRight = o.k === q.correct
            const chosen = done && picked.k === o.k
            const show = done && (chosen || isRight)
            const c = !show ? bdr : isRight ? sage : bad
            return (
              <button key={o.k} onClick={() => choose(o)} disabled={done}
                style={{ textAlign: "left", border: `2px solid ${c}`, borderRadius: 14,
                         padding: "1rem 1.1rem", minHeight: 62,
                         cursor: done ? "default" : "pointer", fontFamily: "inherit",
                         background: !show ? (dark ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.014)")
                           : isRight ? (dark ? `${sage}22` : `${sage}12`)
                                     : (dark ? `${bad}22` : `${bad}12`),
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
                               lineHeight: 1.5, minWidth: 0 }}>
                  {o.t}
                </span>
              </button>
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
      </div>
    </div>
  )
}
