// CatchMe.jsx: the claim, tested, before the reader is asked to believe it.
//
// WHAT WAS WRONG WITH THE PAGE WITHOUT IT. The opening essay spends three
// thousand words arguing that a wrong answer has a cause and that this app
// goes and gets it, and then it ends on "it goes and gets the cause" and a
// button. Every word of that is an assertion. The reader has no way to
// check any of it without signing up for the whole project first, which is
// exactly the trade every other site on the internet asks for.
//
// This is the check. One question, four answers, and whichever one is
// pressed the page names the idea behind it in a sentence. It takes about
// ten seconds and it proves the only thing the essay cannot: that there is
// a real mechanism under the claim.
//
// WHY THIS QUESTION. It is not algebra. A visitor who last did mathematics
// at sixteen can have an opinion about an earthquake, which means the demo
// works on the people the essay is trying to reach rather than only on the
// ones already convinced. It also catches a lot of people who are good at
// mathematics, and being caught by it feels interesting rather than
// humiliating, which is the whole tone of the project in one interaction.
//
// NOTHING HERE IS WRITTEN FOR THIS PAGE. The question is one of the 352 in
// the practice bank, copied from questionPool.js (chapter 10, the skill
// log-scale-applications), with the same options and the same tags. The
// sentences are read live out of misconceptions.js, so the demo cannot
// drift away from what the app would actually say. The pool itself is a
// 560 KB chunk that the landing page must never load, which is why the
// question is written out here and the sentences are not.
//
// TWO OF THE THREE WRONG ANSWERS CARRY THE SAME IDEA. That is not a defect
// in the demo and it is not hidden: it is the best single illustration of
// what the model is for. The answer is the symptom.
//
// THE CATALOGUE IS FETCHED, NOT IMPORTED. misconceptions.js is 200 KB of
// sentences and the landing page needs two of them. Imported at the top it
// would ride in the entry chunk, which every first visit downloads before
// it can draw a word, to carry 328 sentences nobody on this page will read.
// So it arrives on its own: an observer starts the fetch when this section
// comes within six hundred pixels of the viewport, which on a nine-screen
// essay is long before the reader gets here, and pressing an option starts
// it too in case it has not. Until it lands the sentences are simply not
// there yet, and the one state that can show is the button going down.
import { useState, useEffect, useRef } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { textSafe } from "./PlayCard"
import { SITE_COUNTS } from "./siteCounts"

const SERIF = "'Fraunces',serif"
const MONO = "'DM Mono',monospace"

// THE QUESTION, AND EXACTLY WHAT WAS DONE TO IT.
//
// It is the log-scale question from PRACTICE_QUESTIONS[10], with the same
// four answers and the same three tags. Three things are not verbatim, and
// an earlier version of this comment claimed only one of them was, which is
// the sort of small lie that makes a careful reader stop trusting the large
// claims further down.
//
//   the stem    the bank asks "Richter 7 vs Richter 5: energy ratio?",
//               which is written for somebody already inside a chapter on
//               logarithms. Here it has to work on a visitor who has read
//               three thousand words and no mathematics, so it is a
//               sentence rather than a heading.
//   "~1000×"    written out as "about 1000×", because a tilde is a symbol
//               this page has not earned and some readers do not read.
//   the order   the bank shuffles at runtime; a fixed list with the true
//               answer first would give it away.
//
// Nothing else moved: not the numbers, not which answer is right, and not
// which idea sits behind each wrong one.
const ASK = "An earthquake at Richter 7, against one at Richter 5. How much more energy comes out?"
const OPTIONS = [
  { t: "100×", mis: "amplitude-read-as-energy" },
  { t: "about 1000×", right: true },
  // THE ECHO IS WRITTEN OUT, NOT INFERRED.
  //
  // 10× and 100× carry the same tag, and an earlier version of this panel
  // printed the catalogue sentence under both and added "the same idea as
  // 100×". The sentence ends "so two points is a hundred times bigger",
  // which predicts 100 and not 10, so under the 10× answer it read as a
  // sentence that does not explain the answer it is sitting under. What is
  // actually going on is better than that and is now said: one idea, ten
  // per point, counted twice or counted once. A reader who sees that has
  // seen the whole argument for the model.
  { t: "10×", mis: "amplitude-read-as-energy",
    echo: "the same idea as 100×, counted once instead of twice" },
  { t: "2×", mis: "richter-is-linear" },
]

export default function CatchMe({ ink, ink2, bdr, warm, sage, sand, dark }) {
  const [picked, setPicked] = useState(null)
  const [shown, setShown] = useState(false)
  // The catalogue, once it has arrived. Held as a function in a one-element
  // array so useState does not call it.
  const [mis, setMis] = useState(null)
  const box = useRef(null)
  const asked = useRef(false)

  function fetchCatalogue() {
    if (asked.current) return
    asked.current = true
    import("./misconceptions").then(m => setMis([m.getMisconception])).catch(() => {
      asked.current = false
    })
  }
  useEffect(() => {
    const el = box.current
    if (!el || typeof IntersectionObserver !== "function") { fetchCatalogue(); return }
    const io = new IntersectionObserver(es => {
      if (es.some(e => e.isIntersecting)) { fetchCatalogue(); io.disconnect() }
    }, { rootMargin: "600px" })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  const getMisconception = id => (mis ? mis[0](id) : null)
  const warmT = textSafe(warm, dark)
  const sageT = textSafe(sage, dark)
  const sandT = textSafe(sand, dark)
  const open = shown || picked !== null
  const chose = picked === null ? null : OPTIONS[picked]
  const caught = chose && !chose.right ? getMisconception(chose.mis) : null

  const card = {
    position: "relative", borderRadius: 18, border: `2px solid ${sand}3d`,
    background: dark ? "rgba(168,137,62,0.07)" : "rgba(168,137,62,0.06)",
    padding: "clamp(1.1rem, 3.6vw, 1.6rem)", margin: "1.6rem 0 2rem",
  }
  const eyebrow = {
    fontFamily: MONO, fontSize: "max(12.4px, 0.8rem)", fontWeight: 700, letterSpacing: "0.16em",
    textTransform: "uppercase", color: sandT, marginBottom: "0.6rem",
  }
  const body = { fontSize: "clamp(1.04rem, 3.3vw, 1.14rem)", color: ink, lineHeight: 1.68, margin: 0 }

  function optionStyle(o, i) {
    const isPicked = picked === i
    const col = o.right ? sage : warm
    const colT = o.right ? sageT : warmT
    return {
      cursor: open ? "default" : "pointer", textAlign: "left", width: "100%",
      borderRadius: 13, padding: "0.8rem 1rem",
      fontFamily: MONO, fontSize: "1.05rem", fontWeight: 700, letterSpacing: "0.02em",
      border: `2px solid ${open ? (isPicked ? col : bdr) : bdr}`,
      background: open
        ? (isPicked ? `${col}1a` : "transparent")
        : (dark ? "rgba(255,255,255,0.03)" : "#ffffffcc"),
      color: open && !isPicked ? ink2 : (open ? colT : ink),
      transition: "border-color .18s, background .18s, color .18s",
    }
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }} transition={{ duration: 0.55, ease: "easeOut" }}
      aria-label="Test the claim" ref={box} style={card}>

      <div style={eyebrow}>Before you believe any of that</div>
      <h2 style={{ fontFamily: SERIF, fontSize: "clamp(1.45rem, 4.8vw, 1.95rem)",
        fontWeight: 700, letterSpacing: "-0.02em", color: ink, lineHeight: 1.22,
        margin: "0 0 0.7rem", textWrap: "balance" }}>
        {ASK}
      </h2>
      <p style={{ ...body, color: ink2, marginBottom: "1.1rem" }}>
        Pick one. Nothing is scored, nothing is saved, and the point of this is not
        whether you get it right.
      </p>

      <div style={{ display: "grid", gap: "0.55rem",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(140px, 100%), 1fr))" }}>
        {OPTIONS.map((o, i) => (
          // aria-disabled and not disabled: a disabled button leaves the
          // tab order, so answering with the keyboard threw focus to the
          // top of the document at the exact moment the reveal appeared
          // underneath. The press is refused in the handler instead.
          <motion.button key={o.t} type="button" aria-disabled={open || undefined}
            whileHover={open ? {} : { y: -2 }} whileTap={open ? {} : { scale: 0.99 }}
            onClick={() => { if (open) return; fetchCatalogue(); setPicked(i) }}
            style={optionStyle(o, i)}>
            {o.t}
          </motion.button>
        ))}
      </div>

      {!open && (
        <button type="button" onClick={() => { fetchCatalogue(); setShown(true) }}
          style={{ marginTop: "0.8rem", cursor: "pointer", border: "none", background: "none",
            padding: 0, fontFamily: MONO, fontSize: "max(12.4px, 0.86rem)", color: ink2,
            textDecoration: "underline", textUnderlineOffset: "3px" }}>
          or just show me what each one means
        </button>
      )}

      {/* The one moment the fetch can be visible: pressed before it landed.
          It says what it is waiting for rather than showing a spinner. */}
      {open && !mis && (
        <p style={{ ...body, marginTop: "1.1rem", color: ink2 }} aria-live="polite">
          Reading the catalogue of named ideas.
        </p>
      )}

      <AnimatePresence>
        {open && mis && (
          <motion.div
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
            aria-live="polite"
            style={{ marginTop: "1.3rem" }}>

            {/* What was picked, if anything was. */}
            {caught && (
              <div style={{ borderLeft: `4px solid ${warm}`, borderRadius: "0 14px 14px 0",
                padding: "0.9rem 1.1rem 1rem 1.15rem", marginBottom: "1.1rem",
                background: dark ? "rgba(200,96,42,0.12)" : "rgba(200,96,42,0.08)" }}>
                <div style={{ ...eyebrow, color: warmT, marginBottom: "0.45rem" }}>
                  Not a slip. A sentence you were acting on
                </div>
                <p style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 500,
                  fontSize: "clamp(1.16rem, 4vw, 1.4rem)", color: ink, lineHeight: 1.45,
                  margin: chose.echo ? "0 0 0.35rem" : "0 0 0.7rem" }}>
                  {caught.you}
                </p>
                {/* THE PERSON WHO NEEDS THIS LINE IS THE ONE WHO PICKED THE
                    ECHO. The catalogue sentence ends "so two points is a
                    hundred times bigger", which is not the number they
                    chose, and without this line it reads as an explanation
                    that does not explain. The list below carries the same
                    note on the other answer; this is the half that was
                    missing, and it is the half that is being read. */}
                {chose.echo && (
                  <div style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.8rem)", fontWeight: 700,
                    letterSpacing: "0.06em", textTransform: "uppercase", color: sandT,
                    margin: "0 0 0.7rem" }}>
                    {chose.echo}
                  </div>
                )}
                <p style={{ ...body }}>{caught.but}</p>
              </div>
            )}
            {chose && chose.right && (
              <p style={{ ...body, marginBottom: "1.1rem" }}>
                <strong style={{ color: sageT, fontWeight: 700 }}>Right, about a thousand
                times.</strong> Which means the useful half of this is the other three:
                each one is produced by a particular idea, and the app names it rather than
                marking the answer.
              </p>
            )}
            {picked === null && (
              <p style={{ ...body, marginBottom: "1.1rem" }}>
                Nothing picked, so here is all of it at once. Every answer below the true
                one is attached to the idea that produces it.
              </p>
            )}

            {/* Every option, and what it carries. */}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.7rem" }}>
              {OPTIONS.map((o, i) => {
                if (caught && picked === i) return null
                const m = o.mis ? getMisconception(o.mis) : null
                const col = o.right ? sage : warm
                const colT = o.right ? sageT : warmT
                return (
                  <div key={o.t} style={{ display: "flex", gap: "0.75rem", alignItems: "flex-start" }}>
                    <span style={{ flexShrink: 0, marginTop: "0.15rem", borderRadius: 8,
                      padding: "0.22rem 0.5rem", fontFamily: MONO, fontSize: "max(12.4px, 0.82rem)",
                      fontWeight: 800, color: colT, background: `${col}18`,
                      border: `1px solid ${col}40`, whiteSpace: "nowrap" }}>
                      {o.t}
                    </span>
                    <span style={{ minWidth: 0 }}>
                      {o.right ? (
                        <span style={{ fontSize: "1.02rem", color: ink2, lineHeight: 1.6 }}>
                          the true one, and the only answer here with no idea attached to it
                        </span>
                      ) : (
                        <>
                          <span style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 500,
                            fontSize: "clamp(1.04rem, 3.4vw, 1.14rem)", color: ink,
                            lineHeight: 1.5 }}>
                            {m ? m.you : ""}
                          </span>
                          {o.echo && (
                            <span style={{ display: "block", marginTop: "0.25rem",
                              fontFamily: MONO, fontSize: "max(12.4px, 0.76rem)", letterSpacing: "0.06em",
                              textTransform: "uppercase", color: sandT, fontWeight: 700 }}>
                              {o.echo}
                            </span>
                          )}
                        </>
                      )}
                    </span>
                  </div>
                )
              })}
            </div>

            {/* TWO NUMBERS THAT HAVE TO BE RECOUNTED TOGETHER. They are
                written out rather than derived, because deriving 826 means
                loading the 560 KB question bank onto the landing page to
                print one integer. The count is in the comment at the top
                of tools/og.html, which carries the same two numbers on the
                social card, and the README quotes them as well. Change the
                bank and all three move at once. */}
            <p style={{ ...body, marginTop: "1.2rem", color: ink2 }}>
              None of those sentences was written for this page.{" "}
              <strong style={{ color: ink, fontWeight: 700 }}>Nearly every wrong answer in
              the practice bank carries the idea that produces it: {SITE_COUNTS.taggedWrongOptions} of
              {" "}{SITE_COUNTS.wrongOptions}, and {SITE_COUNTS.beliefs} ideas with names.</strong>{" "}
              Two of the three above come from one idea, ten per point, counted twice or
              counted once, which is the whole argument in a line.{" "}
              <strong style={{ color: ink, fontWeight: 700 }}>The answer is the symptom,
              and two symptoms can have one cause.</strong>
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  )
}
