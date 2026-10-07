import { coachSay } from "./CoachOverlay"
import { getMsg } from "./Coach"
import { createPortal } from "react-dom"
import { motion, AnimatePresence } from "framer-motion"
import Coach from "./Coach"

// ── Topic-aware tail clauses ────────────────────────────────────────────────
// The base MESSAGES pools in Coach.jsx vary PHRASING (never the exact same
// line twice in a row), but on their own they still cannot tell two
// questions apart: "Yes. That's exactly it." reads identically whether the
// question was about the converse or about AM-GM. A real teacher does not
// say the literal same thing about two different exercises, so the line
// takes a short, grammar-safe tail clause naming the skill just practiced,
// drawn from its own small anti-repeat pool, whenever the question carries
// a `skill` tag. Every question in PRACTICE_QUESTIONS (Module.jsx) carries
// one today; a question added without a tag falls back to the base line
// alone.
//
// The label always LEADS its clause rather than being folded into a
// sentence ("You've got the {label} down"), because the skill slugs, nearly
// two hundred of them, are a mix of singular nouns, plural nouns and full
// verb phrases ("completing-the-square"), and a leading determiner ("the",
// "a") reads fine on some and ungrammatically on others. A label followed
// by a full stop, a comma or a colon reads naturally whatever part of
// speech the label happens to be.
const SKILL_LABEL_OVERRIDES = {
  "am-gm-inequality": "AM-GM inequality",
  "gcd": "GCD",
  "lcm": "LCM",
  "3d-distance": "3D distance",
  "3d-midpoint": "3D midpoint",
  "lhopital-rule": "L'Hopital's rule",
  "eulers-formula": "Euler's formula",
}
function skillLabel(skill) {
  if (!skill) return null
  if (SKILL_LABEL_OVERRIDES[skill]) return SKILL_LABEL_OVERRIDES[skill]
  const words = skill.split("-")
  return words[0].charAt(0).toUpperCase() + words[0].slice(1) + (words.length > 1 ? " " + words.slice(1).join(" ") : "")
}

const CORRECT_TOPIC_TAGS = [
  (t) => `${t}. That one's yours now.`,
  (t) => `${t}, and clean.`,
  (t) => `${t} is sticking.`,
  (t) => `${t}. Exactly right.`,
  (t) => `${t}: didn't even slow you down.`,
]
// A wrong-answer tag is one clause that names the topic rather than the
// feeling. Consolation, plus an instruction to read something already on
// the screen, is several sentences saying nothing: the reveal below does
// the teaching, so a tag that only points at it carries no information.
// The labels are skill slugs turned into noun phrases, so anything that
// makes one the object of a verb comes out crooked ("That one was solving
// by roots."). Every tag here is a colon, a comma or an apposition, which
// reads whatever part of speech the label happens to be.
const WRONG_TOPIC_TAGS = [
  (t) => `${t}: one more look.`,
  (t) => `${t}, then.`,
  (t) => `${t}: worth a second pass.`,
  (t) => `${t} again.`,
]
let _lastCorrectTagIdx = -1
function pickCorrectTag(label) {
  const pool = CORRECT_TOPIC_TAGS
  let idx, attempts = 0
  do { idx = Math.floor(Math.random() * pool.length); attempts++ } while (idx === _lastCorrectTagIdx && attempts < 8)
  _lastCorrectTagIdx = idx
  return pool[idx](label)
}
let _lastWrongTagIdx = -1
function pickWrongTag(label) {
  const pool = WRONG_TOPIC_TAGS
  let idx, attempts = 0
  do { idx = Math.floor(Math.random() * pool.length); attempts++ } while (idx === _lastWrongTagIdx && attempts < 8)
  _lastWrongTagIdx = idx
  return pool[idx](label)
}

// streak: the streak count AFTER this correct answer (so callers pass the
// updated value, not the pre-answer one). skill: the just-answered
// question's `.skill` tag, if any. It lets the line name the actual topic
// instead of being interchangeable with the reaction to any other question.
export function getCorrectMsg(streak = 0, skill = null) {
  const pool = streak >= 8 ? "correctStreak8" : streak >= 5 ? "correctStreak5" : streak >= 3 ? "correctStreak3" : "correct"
  let text = getMsg(pool)
  const label = skillLabel(skill)
  if (label) text = `${text} ${pickCorrectTag(label)}`
  coachSay("correct", text)
  return { text, sub: "" }
}

// livesLeft: lives remaining AFTER this wrong answer. On the last life the
// line acknowledges the stakes instead of repeating a generic miss, still
// with no pressure or guilt, just an honest nudge to slow down. skill: see
// getCorrectMsg above.
export function getWrongMsg(livesLeft = null, skill = null) {
  const pool = livesLeft === 1 ? "wrongLastLife" : "wrong"
  let text = getMsg(pool)
  const label = skillLabel(skill)
  if (label) text = `${text} ${pickWrongTag(label)}`
  coachSay("wrong", text)
  return { text, sub: "" }
}

export function getBetweenMsg() {
  const text = getMsg("between")
  coachSay("idle", text)
  return text
}

// Every practice explanation marks its load-bearing value with <strong>,
// exactly as the Learn slides do. A Learn slide's explanation is JSX, but a
// practice question's is a plain string in the bank, so React escapes it
// and the reader is shown "the number whose square is 9 is
// <strong>3</strong>" literally. Such a string compiles and renders
// cleanly, so only looking at the rendered page catches it.
//
// Deliberately NOT dangerouslySetInnerHTML. These strings are full of
// mathematics: the bank already contains inequalities such as "-2 < x < 2",
// and an HTML parser would swallow that as a tag. This recognises the exact
// pair <strong>...</strong> and nothing else, so every other angle bracket
// stays a character the reader sees.
//
// Every string the kit prints goes through RichText, a fact's `does`, a
// `formula` and a note's `label` included, so a <strong> added to the bank
// later cannot leak out raw.
const STRONG_RE = /<strong>([\s\S]*?)<\/strong>/g
function RichText({ children }) {
  if (typeof children !== "string") return children ?? null
  const out = []
  let last = 0, m, key = 0
  STRONG_RE.lastIndex = 0
  while ((m = STRONG_RE.exec(children)) !== null) {
    if (m.index > last) out.push(children.slice(last, m.index))
    out.push(<strong key={key++}>{m[1]}</strong>)
    last = m.index + m[0].length
  }
  if (!out.length) return children
  if (last < children.length) out.push(children.slice(last))
  return out
}


// ── The explanation kit, for practice ────────────────────────────────────────
// The fix for a wall of undifferentiated reasoning is structural, not
// typographic. `_EXPLANATION_STANDARD.md` gives the Learn slides four
// pieces to build an explanation out of, and practice had none of them: one
// paragraph, four to six lines long, with at most a single value marked in
// it. A reader cannot see the argument's joints in that, so there is
// nothing to hold on to and nothing to come back to.
//
// A question's reasoning is therefore data here, not prose. `how` carries
// one to three of these pieces, never more, and which ones depends on what
// the reasoning actually is. A sequential argument gets STEPS. Two or three
// things contrasted in parallel get FACTS. The one expression it all
// reduces to gets FORMULA. The trap gets NOTE. An explanation that is
// genuinely one true sentence stays one true sentence, in `explanation`,
// and gets none of this.

function ExSteps({ steps, accent, ink, ink2, card, dark }) {
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:"0.72rem" }}>
      {steps.map((t, i) => (
        <motion.div key={i} initial={{ opacity:0, x:-6 }} animate={{ opacity:1, x:0 }}
          transition={{ delay:0.1 + i * 0.09, duration:0.32 }}
          style={{ display:"flex", gap:"0.75rem", alignItems:"flex-start" }}>
          <span style={{ width:28, height:28, flexShrink:0, borderRadius:9, marginTop:"0.1rem",
                         background:`${accent}26`, border:`1.5px solid ${accent}6b`, color:accent,
                         fontFamily:"'DM Mono',monospace", fontSize:"0.92rem", fontWeight:800,
                         display:"flex", alignItems:"center", justifyContent:"center" }}>
            {i + 1}
          </span>
          <span style={{ flex:1, minWidth:0, fontSize:"1.1rem", color:ink, lineHeight:1.62 }}>
            <RichText>{t}</RichText>
          </span>
        </motion.div>
      ))}
    </div>
  )
}

// With the block accent already sage, an item marked `sage` to flag it as
// the odd one out is indistinguishable from its neighbours. A row with no
// colour of its own takes the neutral grey instead, so a colour on a row
// means something.
function ExFacts({ facts, accent, ink, ink2, card, dark }) {
  const HUE = dark
    ? { warm:"#d4703a", sage:"#5fa98a", sand:"#c9a227", none:"#9e9080" }
    : { warm:"#c8602a", sage:"#2d5a4e", sand:"#a8893e", none:"#4a4540" }
  return (
    <div style={{ display:"grid", gap:"0.5rem" }}>
      {facts.map((f, i) => {
        const c = HUE[f.color] || HUE.none
        return (
          <motion.div key={i} initial={{ opacity:0, y:4 }} animate={{ opacity:1, y:0 }}
            transition={{ delay:0.1 + i * 0.08, duration:0.3 }}
            style={{ display:"flex", gap:"0.85rem", alignItems:"baseline", flexWrap:"wrap",
                     padding:"0.75rem 0.95rem", borderRadius:13,
                     background: dark ? `${c}1e` : `${c}14`, border:`1.5px solid ${c}4a`,
                     borderLeft:`5px solid ${c}` }}>
            {/* the term is the thing being talked about, so it is a chip and
                not a word: three rows of plain text in three greys was the
                whole problem with this block */}
            <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.06rem", fontWeight:800,
                           color:c, flexShrink:0, background: dark ? `${c}22` : `${c}1a`,
                           border:`1px solid ${c}4a`, borderRadius:9,
                           padding:"0.18rem 0.6rem" }}><RichText>{f.term}</RichText></span>
            <span style={{ fontSize:"1.14rem", color:ink, fontWeight:700 }}><RichText>{f.does}</RichText></span>
            {f.note && (
              <span style={{ fontSize:"1.06rem", color:ink2, lineHeight:1.55 }}>
                <RichText>{f.note}</RichText>
              </span>
            )}
          </motion.div>
        )
      })}
    </div>
  )
}

function ExFormula({ formula, caption, accent, ink, ink2, dark }) {
  return (
    <motion.div initial={{ opacity:0, scale:0.985 }} animate={{ opacity:1, scale:1 }}
      transition={{ delay:0.14, duration:0.3 }}
      style={{ textAlign:"center", padding:"0.85rem 1rem 0.75rem", borderRadius:12,
               background: dark ? `${accent}16` : `${accent}0f`,
               border:`1px dashed ${accent}66` }}>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"clamp(1.1rem,4.2vw,1.3rem)",
                    fontWeight:800, color:ink, letterSpacing:"0.01em", lineHeight:1.4 }}>
        <RichText>{formula}</RichText>
      </div>
      {caption && (
        <div style={{ fontSize:"0.98rem", color:ink2, lineHeight:1.55, marginTop:"0.4rem" }}>
          <RichText>{caption}</RichText>
        </div>
      )}
    </motion.div>
  )
}

function ExNote({ label, text, accent, ink, ink2, dark }) {
  return (
    <motion.div initial={{ opacity:0 }} animate={{ opacity:1 }} transition={{ delay:0.2 }}
      style={{ display:"flex", gap:"0.65rem", alignItems:"flex-start",
               padding:"0.6rem 0.85rem", borderRadius:10,
               background: dark ? `${accent}12` : `${accent}0b`,
               borderLeft:`3px solid ${accent}` }}>
      <span style={{ fontSize:"0.92rem", lineHeight:1.6, flexShrink:0 }}>⚑</span>
      <div style={{ minWidth:0 }}>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.88rem", fontWeight:800,
                      letterSpacing:"0.13em", textTransform:"uppercase", color:accent,
                      marginBottom:"0.3rem" }}>
          <RichText>{label || "Watch out"}</RichText>
        </div>
        <div style={{ fontSize:"1.02rem", color:ink2, lineHeight:1.62 }}>
          <RichText>{text}</RichText>
        </div>
      </div>
    </motion.div>
  )
}

// Renders whatever pieces a question's `how` carries, in the one order that
// always reads: the parallel picture, then the argument, then what it reduces
// to, then the trap. A question with no `how` falls back to its paragraph.
//
// Every question in the bank carries a `how`, so that fallback does not
// fire today. It stays because `explanation` is not dead text: it is the
// prose each `how` was derived from, and it is what the block degrades to
// if a `how` is ever removed. Keep the two saying the same thing.
function HowBlock({ how, explanation, accent, ink, ink2, card, dark, read }) {
  if (!how) {
    return explanation ? (
      <div style={{ ...read, fontSize:"1.14rem", color:ink, lineHeight:1.78 }}>
        <RichText>{explanation}</RichText>
      </div>
    ) : null
  }
  const pieces = []
  if (how.facts?.length) pieces.push(<ExFacts key="f" facts={how.facts} accent={accent} ink={ink} ink2={ink2} card={card} dark={dark}/>)
  if (how.steps?.length) pieces.push(<ExSteps key="s" steps={how.steps} accent={accent} ink={ink} ink2={ink2} card={card} dark={dark}/>)
  // Sage is the argument, sand is what is worth keeping (the same colour THE
  // POINT wears), warm is the thing to be careful of. Three pieces in one
  // block never end up looking like three of the same thing.
  const sandHue = dark ? "#c9a227" : "#a8893e"
  const warmHue = dark ? "#d4703a" : "#c8602a"
  if (how.formula) pieces.push(<ExFormula key="m" formula={how.formula} caption={how.caption} accent={sandHue} ink={ink} ink2={ink2} dark={dark}/>)
  if (how.note) pieces.push(<ExNote key="n" label={how.note.label} text={how.note.text} accent={warmHue} ink={ink} ink2={ink2} dark={dark}/>)
  if (!pieces.length) return null
  return <div style={{ ...read, display:"flex", flexDirection:"column", gap:"0.85rem" }}>{pieces}</div>
}

// ── The reveal ───────────────────────────────────────────────────────────────
// Every Learn slide in all 22 modules follows `_EXPLANATION_STANDARD.md`
// and one order: the coach's reaction, then THE POINT at heading size, then
// HOW IT FOLLOWS underneath it, on quiet paper, with the load-bearing
// values underlined in place rather than chopped out into pills. The reveal
// here is built to the same shape, and avoids three faults that a
// saturated, Duolingo-style answer sheet has:
//   the colour    a saturated fill is the loudest thing on screen, so the
//                 eye lands on the panel instead of on the sentence. Paper
//                 instead, with the verdict carried by the coloured rule
//                 across the top and by the coach's own bubble label.
//   the entrance  220px of spring is the panel announcing itself. 16px and
//                 a fade: it arrives, it does not perform.
//   the bubble    a rounded cream blob with a thought-cloud emoji reads as
//                 a decoration wrapped around text, and the text loses. The
//                 explanation is the thing to read, so it is simply set, at
//                 size, on the page.
//
// It stays fixed to the bottom of the viewport, which earns its keep in a
// drill: the answer and Continue are always one look away, with no
// scrolling between the reader and the next question.
export function CoachBanner({ correct, msg, explanation, how, point, answerWas, dark, onContinue, ratingEvent, championMove }) {
  const ink    = dark ? "#e8e0d4" : "#1a1814"
  const ink2   = dark ? "#9e9080" : "#4a4540"
  const paper  = dark ? "#171410" : "#fffdf8"
  const bdr    = dark ? "#2a2620" : "#e2dace"
  const sage   = dark ? "#5fa98a" : "#2d5a4e"
  const warm   = dark ? "#d4703a" : "#c8602a"
  const sand   = dark ? "#c9a227" : "#a8893e"
  const plum   = dark ? "#a884cf" : "#7d55ab"
  const col    = correct ? sage : warm

  // A flat column of left-aligned text running the panel's full width lands
  // well past the sixty to seventy-five characters a line where the eye
  // stops having to hunt for the next line. Most of the layout below
  // follows from capping that measure.
  //
  //   RAIL     a heading alone does not say that the reasoning BELONGS to
  //            the point above it, so both read as competing blocks. A
  //            coloured rail down the side makes the second an aside to
  //            the first.
  //   VERDICT  a separate verdict word next to the coach's bubble is
  //            orphaned, because the bubble's own eyebrow already says the
  //            same thing and the rule across the top of the panel carries
  //            the colour anyway. There is deliberately none.
  //   ANSWER   on a wrong answer the panel covers the options, so a reader
  //            can be told at length why an answer was right without ever
  //            being told which one it was. It comes first for that reason.
  // `ch` is the width of a zero, which in a proportional face is wider than
  // the average character, so a 62ch cap measures out nearer eighty on
  // screen. 56ch lands in the sixties, which is where it belongs.
  const READ = { maxWidth: "56ch" }

  return createPortal(
    <motion.div
      initial={{ y:16, opacity:0 }}
      animate={{ y:0, opacity:1 }}
      exit={{ y:16, opacity:0 }}
      transition={{ duration:0.28, ease:[0.16, 0.84, 0.3, 1] }}
      // A sheet pinned left:0 right:0 across the whole window, holding a
      // narrower column of content in the middle, leaves hundreds of pixels
      // of blank paper doing nothing down each side of a wide screen. This
      // is a panel instead, as wide as the content it holds, with its top
      // corners rounded so it reads as something that slid up rather than
      // as a wall that fell.
      // Centred with left:0 right:0 and margin auto, NOT with a translateX:
      // framer-motion animates this element on y, so motion owns the
      // transform property and a translateX written here is overwritten the
      // moment the entrance animation runs, which leaves the panel sitting
      // half off the right edge of the screen.
      style={{ position:"fixed", bottom:0, left:0, right:0,
               width:"min(960px, calc(100% - 1.6rem))", maxWidth:"100%",
               boxSizing:"border-box", margin:"0 auto", overflowX:"hidden",
               background:paper,
               borderTop:`4px solid ${col}`,
               borderLeft:`1px solid ${col}2e`, borderRight:`1px solid ${col}2e`,
               borderRadius:"22px 22px 0 0",
               boxShadow:"0 -14px 40px rgba(0,0,0,0.18)",
               padding:"1.25rem clamp(0.85rem,3vw,1.5rem) 1.4rem", zIndex:200,
               maxHeight:"80vh", overflowY:"auto" }}>
      <div style={{ maxWidth:880, margin:"0 auto" }}>

        {/* The coach's reaction. The bubble carries its own label, so
            nothing else here repeats the verdict. */}
        <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between",
                      gap:"0.9rem", flexWrap:"wrap", marginBottom:"1rem" }}>
          <div style={{ minWidth:0, flex:"1 1 300px" }}>
            <Coach mood={correct?"correct":"wrong"} message={msg} dark={dark} size={36}
              autoSpeak={true} showBubble={true}/>
          </div>
          {ratingEvent && (
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.8rem", fontWeight:800,
                          color: ratingEvent.delta >= 0 ? sage : warm,
                          border:`1.5px solid ${(ratingEvent.delta >= 0 ? sage : warm)}55`,
                          background: `${(ratingEvent.delta >= 0 ? sage : warm)}14`,
                          padding:"0.28rem 0.68rem", borderRadius:999, flexShrink:0,
                          marginTop:"0.3rem" }}>
              {ratingEvent.delta >= 0 ? "+" : ""}{ratingEvent.delta} rating
              {ratingEvent.isPersonalBest ? " · PB" : ""}
            </div>
          )}
        </div>

        {/* The one fact a reader who got it wrong needs before any prose. */}
        {!correct && answerWas != null && String(answerWas).length > 0 && (
          <div style={{ display:"flex", alignItems:"baseline", gap:"0.6rem", flexWrap:"wrap",
                        margin:"0 0 1rem", padding:"0.85rem 0",
                        borderTop:`1px solid ${bdr}`, borderBottom:`1px solid ${bdr}` }}>
            <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.74rem", fontWeight:800,
                           letterSpacing:"0.14em", textTransform:"uppercase", color:ink2 }}>
              The answer was
            </span>
            <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.12rem", fontWeight:800,
                           color:sage, borderBottom:`2.5px solid ${sage}59`, lineHeight:1.35 }}>
              {String(answerWas)}
            </span>
          </div>
        )}

        {/* THE POINT: the sentence worth keeping, first and largest, and
            shown on a wrong answer too. A question with no `point` skips
            the block rather than showing an empty frame. */}
        {point && (
          <motion.div initial={{ opacity:0, y:-4 }} animate={{ opacity:1, y:0 }}
            transition={{ delay:0.08 }}
            style={{ padding:"0.95rem 1.2rem 1.05rem", borderRadius:14, marginBottom:"1.1rem",
                     border:`1.5px solid ${sand}66`, borderLeft:`4px solid ${sand}`,
                     background: dark ? `${sand}16` : `${sand}0e` }}>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.92rem", fontWeight:800,
                          letterSpacing:"0.15em", textTransform:"uppercase", color:sand,
                          marginBottom:"0.4rem" }}>
              The point
            </div>
            <div style={{ ...READ, fontFamily:"'Fraunces',serif",
                          fontSize:"clamp(1.16rem,4.2vw,1.34rem)",
                          fontWeight:700, color:ink, lineHeight:1.48 }}>
              <RichText>{point}</RichText>
            </div>
          </motion.div>
        )}

        {(how || explanation) && (
          <div className="mcq-explain"
            style={{ borderLeft:`3px solid ${sage}4d`, paddingLeft:"1.05rem", marginBottom:"1.1rem" }}>
            {/* An emphasis keeps its place in the sentence rather than being
                lifted out into a pill that breaks the line carrying it. It
                used to take a thick coloured underline to do that, which read
                as a correction mark scrawled under the words. Colour does the
                same job and does not sit on the baseline of the next line. */}
            <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:${sage}; }`}</style>
            <div style={{ display:"flex", alignItems:"center", gap:"0.4rem", marginBottom:"0.45rem" }}>
              <span style={{ fontSize:"0.95rem" }}>📐</span>
              <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.92rem", fontWeight:800,
                             letterSpacing:"0.15em", textTransform:"uppercase", color:sage }}>
                How it follows
              </span>
            </div>
            <HowBlock how={how} explanation={explanation} accent={sage}
              ink={ink} ink2={ink2} card={paper} dark={dark} read={READ}/>
          </div>
        )}

        {championMove && (
          <div style={{ borderLeft:`3px solid ${plum}4d`, paddingLeft:"1.05rem", marginBottom:"1.2rem" }}>
            <div style={{ display:"flex", alignItems:"center", gap:"0.4rem", marginBottom:"0.4rem" }}>
              <span style={{ fontSize:"0.95rem" }}>🥋</span>
              <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.92rem", fontWeight:800,
                             letterSpacing:"0.15em", textTransform:"uppercase", color:plum }}>
                The champion move
              </span>
            </div>
            <div style={{ ...READ, fontSize:"1.06rem", color:ink2, lineHeight:1.72 }}>
              <RichText>{championMove}</RichText>
            </div>
          </div>
        )}

        <motion.button whileHover={{ y:-1 }} whileTap={{ scale:0.985 }}
          onClick={onContinue}
          style={{ width:"100%", background:col, border:"none", borderRadius:13,
                   padding:"0.9rem 1.8rem", color:"#fff", fontSize:"1.04rem",
                   fontWeight:800, cursor:"pointer", letterSpacing:"0.01em",
                   boxShadow:`0 6px 18px ${col}45` }}>
          Continue →
        </motion.button>
      </div>
    </motion.div>,
    document.body
  )
}
