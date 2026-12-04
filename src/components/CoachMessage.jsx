import { useEffect, useRef, useId } from "react"
import { L, isIt, markItalian } from "./lang"
import { skillLabel as sharedSkillLabel } from "./skillLabel"
import { textSafe } from "./PlayCard"
import { whiteOn } from "./textSafe"
import { getMsg, pickFresh } from "./Coach"
import { createPortal } from "react-dom"
import { motion } from "framer-motion"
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
  "lhopital-rule": "L’Hôpital’s rule",
  "eulers-formula": "Euler’s formula",
}
function skillLabel(skill) {
  if (!skill) return null
  if (isIt()) return sharedSkillLabel(skill)
  if (SKILL_LABEL_OVERRIDES[skill]) return SKILL_LABEL_OVERRIDES[skill]
  const words = skill.split("-")
  return words[0].charAt(0).toUpperCase() + words[0].slice(1) + (words.length > 1 ? " " + words.slice(1).join(" ") : "")
}

// A tag follows a line that has ALREADY delivered the verdict, so a tag that
// delivers it again reads as a stammer: "Nailed it. No notes. Factoring.
// Exactly right." Two of the five used to do exactly that. Each one here
// adds a different fact instead, about what was retained, how fast it went,
// or how hard the tag's own topic usually is.
const CORRECT_TOPIC_TAGS = [
  (t) => `${t}. That one is yours now, and understanding is the kind that keeps.`,
  (t) => `${t} is sticking, which is how a method quietly turns into an instinct.`,
  (t) => `${t}: it did not even slow you down.`,
  (t) => `${t}, holding up across different questions, which is the only test that counts.`,
  (t) => `${t}: it catches most people once, and it has now had its turn at you.`,
]
// A wrong-answer tag is one clause that names the topic rather than the
// feeling. Consolation, plus an instruction to read something already on
// the screen, is several sentences saying nothing: the reveal below does
// the teaching, so a tag that only points at it carries no information.
// The labels are skill slugs turned into noun phrases, so anything that
// makes one the object of a verb comes out crooked ("That one was solving
// by roots."). Every tag here is a colon, a comma or an apposition, which
// reads whatever part of speech the label happens to be.
// Two of these were the label with a full stop after it. "Factoring,
// then." and "Factoring again." name the topic and stop, which leaves the
// tag doing the one job the comment above says it must not do: taking up
// room beside a verdict without adding to it. Each now says something
// about the topic itself, true of it in general, since a pooled tag cannot
// know which question was missed.
const WRONG_TOPIC_TAGS = [
  (t) => `${t}: the kind you get back by redoing one, not by rereading three.`,
  (t) => `${t}, which is a skill rather than a fact, so it comes back with use.`,
  (t) => `${t}: worth a second pass while the wrong version is still warm.`,
  (t) => `${t} is where the careful readers pull ahead of the quick ones.`,
  // THE ONE THAT COLLIDED. Three of the fifteen generic miss lines are
  // already "nearly everybody misses it here", and this said the same
  // thing a second time in the same bubble: "No. Most people arrive at
  // exactly that the first time, including the ones who end up good at
  // this. Special angles: everybody who is good at this was wrong about it
  // first." A tag follows a line that has already been said; it has to add.
  (t) => `${t}: the mistake in it is more interesting than the answer.`,
]
// BLOCKING ONLY THE LAST INDEX IS NOT ENOUGH ON A POOL OF FIVE. Driven
// through a practice run in a browser, answering to miss: the same wrong tag,
// "the kind you get back by redoing one, not by rereading three", came back
// on the second wrong answer of the run. Five lines drawn once per answer
// repeat 63% of the time within four draws when only the previous index is
// blocked. pickFresh keeps a memory of all but two of the pool, so a tag
// cannot return until three others have been spent and two choices are always
// still free. Same five lines, same wording.
// The same tags in Italian, index for index.
const CORRECT_TOPIC_TAGS_IT = [
  (t) => `${t}. Questa adesso è tua, e il capire è il tipo di cosa che resta.`,
  (t) => `${t}: sta mettendo radici, ed è così che un metodo diventa piano piano un istinto.`,
  (t) => `${t}: non ti ha neanche rallentato.`,
  (t) => `${t}, che regge su domande diverse, l'unica prova che conta.`,
  (t) => `${t}: di solito inganna quasi tutti almeno una volta, e con te non ci è riuscita.`,
]
const WRONG_TOPIC_TAGS_IT = [
  (t) => `${t}: si recupera rifacendone una, non rileggendone tre.`,
  (t) => `${t}, che è un'abilità e non un fatto, quindi torna con l'uso.`,
  (t) => `${t}: vale un secondo passaggio finché la versione sbagliata è ancora calda.`,
  (t) => `${t}: è qui che chi legge con attenzione supera chi va veloce.`,
  (t) => `${t}: l'errore che c'è dentro è più interessante della risposta.`,
]
// A tag is drawn in English, so the draw keeps one memory, and said in the
// reader's language.
function tagIn(pool, poolIt, fn, label) {
  const i = pool.indexOf(fn)
  return L(fn(label), i >= 0 && poolIt[i] ? poolIt[i](label) : null)
}
// The verdict and its tag are one sentence to Pi, so in Italian the whole of
// it is marked as Italian, not only the half that came from a pool.
function joined(text, tag) {
  const t = `${text} ${tag}`
  return isIt() ? markItalian(t) : t
}
function pickCorrectTag(label) {
  return tagIn(CORRECT_TOPIC_TAGS, CORRECT_TOPIC_TAGS_IT, pickFresh(CORRECT_TOPIC_TAGS, "tag:correct"), label)
}
function pickWrongTag(label) {
  return tagIn(WRONG_TOPIC_TAGS, WRONG_TOPIC_TAGS_IT, pickFresh(WRONG_TOPIC_TAGS, "tag:wrong"), label)
}

// streak: the streak count AFTER this correct answer (so callers pass the
// updated value, not the pre-answer one). skill: the just-answered
// question's `.skill` tag, if any. It lets the line name the actual topic
// instead of being interchangeable with the reaction to any other question.
export function getCorrectMsg(streak = 0, skill = null) {
  const pool = streak >= 8 ? "correctStreak8" : streak >= 5 ? "correctStreak5" : streak >= 3 ? "correctStreak3" : "correct"
  let text = getMsg(pool)
  const label = skillLabel(skill)
  if (label) text = joined(text, pickCorrectTag(label))
  // THE LINE IS SAID ONCE, BY THE THING THAT SHOWS IT.
  //
  // This used to hand the line to coachSay as well as return it, and the
  // only caller passes what it returns straight to a <Coach message=...
  // autoSpeak> in the reveal panel. So both channels fired: measured on one
  // answer in the built app, Pi's exclamation and his chime played twice,
  // about 150ms apart, and the voice started the same sentence twice. The
  // panel's own Coach is the one that has the line on screen, so it is the
  // one that sounds and speaks it.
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
  if (label) text = joined(text, pickWrongTag(label))
  // Same as getCorrectMsg above: the reveal panel's Coach says this line
  // and plays the reaction, and this used to do both as well.
  return { text, sub: "" }
}

// THE BETWEEN-SLIDE LINE IS WRITTEN, NOT SPOKEN, AND THAT IS DELIBERATE.
//
// It used to be spoken, and the Continue button that produced it moved the
// reader on 1.1 seconds later. Moving on silences the voice, as it should,
// so a line that takes four or five seconds to say was cut off after one
// word, on every single transition, and what the reader heard was Pi
// starting a sentence and dying. Starting a sentence you have already
// decided to interrupt is worse than saying nothing.
//
// Nothing is lost by writing it. The line is a beat, not information, and
// the slide being arrived at has its own opening line, which does get
// spoken, in full, the moment it is on screen.
export function getBetweenMsg() {
  return getMsg("between")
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
//
// THE PATTERN IS BUILT PER CALL AND NOT ONCE AT MODULE LEVEL. A regular
// expression with the g flag carries a cursor, `lastIndex`, and writing to
// it is writing to shared state from inside a render. Resetting the cursor
// at the top of the loop made it correct, but correct by remembering to,
// which is the kind of thing that survives until somebody adds an early
// return above the reset. One allocation per call buys a function that
// cannot be made wrong from the outside.
// EXPORTED, because a second screen now prints the same strings. The
// fixture's review shows every explanation of the ten at the end, and
// rendering them as plain children printed "<strong>3</strong>" on the page,
// in full, as text. Any screen that shows a string out of the bank has to go
// through this one function, which is what the note above means by "every
// string the kit prints".
export function RichText({ children }) {
  if (typeof children !== "string") return children ?? null
  const re = /<strong>([\s\S]*?)<\/strong>/g
  const out = []
  let last = 0, m, key = 0
  while ((m = re.exec(children)) !== null) {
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

// ── The chain ────────────────────────────────────────────────────────────
// No numbered boxes. A number tells a reader nothing that the order of the
// lines was not already telling them, and a column of numbered tiles makes
// every argument look like an assembly manual rather than like somebody
// thinking. This is the shape `_EXPLANATION_STANDARD.md` Round 57 settled
// on for the Learn slides, brought over so a reveal in practice and a
// reveal in a chapter are the same object: one rail, a hollow dot per
// line, a filled dot on the last, and weight on the last line because
// that is where the answer lands.
function ExSteps({ steps, accent, ink, ink2, card, dark }) {
  return (
    <div style={{ display:"flex", flexDirection:"column" }}>
      {steps.map((t, i) => {
        const last = i === steps.length - 1
        return (
          <motion.div key={i} initial={{ opacity:0, x:-6 }} animate={{ opacity:1, x:0 }}
            transition={{ delay:0.1 + i * 0.09, duration:0.32 }}
            style={{ display:"flex", gap:"0.85rem", alignItems:"flex-start",
                     position:"relative", paddingBottom: last ? 0 : "0.72rem" }}>
            <span aria-hidden="true" style={{ position:"relative", width:13, flexShrink:0,
                                              marginTop:"0.52rem" }}>
              {/* the rail only runs BETWEEN dots, so the chain has a first
                  link and a last one instead of trailing off the bottom */}
              {!last && (
                <span style={{ position:"absolute", left:5.5, top:13, bottom:-13, width:2,
                               background:`${accent}3d`, borderRadius:1 }}/>
              )}
              <span style={{ display:"block", width:13, height:13, borderRadius:"50%",
                             border:`2px solid ${accent}`,
                             background: last ? accent : (dark ? card : "#fff") }}/>
            </span>
            <span style={{ flex:1, minWidth:0, fontSize:"1.22rem", color:ink, lineHeight:1.62,
                           fontWeight: last ? 600 : 400 }}>
              <RichText>{t}</RichText>
            </span>
          </motion.div>
        )
      })}
    </div>
  )
}

// ── The readings ─────────────────────────────────────────────────────────
// What you take off the problem before any work starts, one line each.
//
// This used to be a three-column tile: a boxed term, a verb phrase, and a
// trailing grey fragment, all on one row. Read aloud it came out as a
// database record ("Product +6. Rules out mixed signs. The pair has to
// match.") rather than as a person noticing something, and with no `color`
// on an item the whole block came out grey, which is the one hue in the
// palette that means nothing at all.
//
// A reading is now ONE sentence. `read` carries it, continuing straight on
// from the term, so the term stays inside the sentence that gives it its
// meaning instead of being lifted out of it. All 370 readings in the
// project were rewritten into that shape in one pass, so there is no
// `does`/`note` fallback here: an item without a `read` is a bug to fix in
// the question, not a shape to render around.
function ExFacts({ facts, accent, ink, ink2, card, dark }) {
  const HUE = dark
    ? { warm:"#d4703a", sage:"#5fa98a", sand:"#c9a227", blue:"#6fa8cf", plum:"#a884cf" }
    : { warm:"#c8602a", sage:"#2d5a4e", sand:"#a8893e", blue:"#2f6d96", plum:"#7d55ab" }
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:"0.62rem" }}>
      {facts.map((f, i) => {
        const c = HUE[f.color] || accent
        return (
          <motion.div key={i} initial={{ opacity:0, y:4 }} animate={{ opacity:1, y:0 }}
            transition={{ delay:0.1 + i * 0.08, duration:0.3 }}
            style={{ display:"flex", gap:"0.7rem", alignItems:"flex-start" }}>
            <span aria-hidden="true" style={{ width:7, height:7, borderRadius:"50%",
                                              background:c, flexShrink:0, marginTop:"0.62rem" }}/>
            <span style={{ flex:1, minWidth:0, fontSize:"1.22rem", color:ink, lineHeight:1.6 }}>
              <span style={{ fontFamily:"'DM Mono',monospace", fontWeight:800,
                             color:textSafe(c, dark),
                             borderBottom:`2.5px solid ${c}61`,
                             padding:"0 0.06em 0.06em" }}>
                <RichText>{f.term}</RichText>
              </span>{" "}
              <RichText>{f.read}</RichText>
            </span>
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
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"clamp(1.35rem,4.6vw,1.72rem)",
                    fontWeight:800, color:ink, letterSpacing:"0.01em", lineHeight:1.4 }}>
        <RichText>{formula}</RichText>
      </div>
      {caption && (
        <div style={{ fontSize:"1.12rem", color:ink2, lineHeight:1.55, marginTop:"0.4rem" }}>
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
      <div style={{ minWidth:0 }}>
        <div style={{ display:"flex", alignItems:"center", gap:"0.55rem",
                      marginBottom:"0.3rem", fontFamily:"'DM Mono',monospace",
                      fontSize:"0.95rem", fontWeight:800, letterSpacing:"0.13em",
                      textTransform:"uppercase", color:textSafe(accent, dark) }}>
          <span aria-hidden="true" style={{ width:22, height:3, borderRadius:2, flexShrink:0,
                                            background:textSafe(accent, dark) }}/>
          <RichText>{label || L("Watch out", "Attenzione")}</RichText>
        </div>
        <div style={{ fontSize:"1.2rem", color:ink2, lineHeight:1.62 }}>
          <RichText>{text}</RichText>
        </div>
      </div>
    </motion.div>
  )
}

// ── A named beat ─────────────────────────────────────────────────────────
// Every piece of the reasoning arrives under a heading that says what kind
// of thing it is, on a rail in its own colour. An unlabelled block of rows
// leaves the reader to work out whether they are looking at observations,
// at a derivation or at a warning, and a block that never says reads as a
// summary table of everything that mattered rather than as somebody
// talking them through it.
function Beat({ icon, label, accent, children, ink2, dark }) {
  return (
    <div style={{ borderLeft:`3px solid ${accent}59`, paddingLeft:"1.05rem" }}>
      {/* ONE EYEBROW SHAPE FOR THE WHOLE PANEL. Each beat used to open
          with its own emoji, a magnifier, a set square, a mortarboard, so a
          screen that already carries four accent colours also carried four
          pictures drawn in four styles by four different people. The rule
          in the hue is the mark the rest of the project uses for an
          eyebrow, and `icon` is still accepted for a caller that has a
          reason to pass one. */}
      <div style={{ display:"flex", alignItems:"center", gap:"0.55rem", marginBottom:"0.5rem" }}>
        <span aria-hidden="true" style={{ width:22, height:3, borderRadius:2, flexShrink:0,
                                          background:textSafe(accent, dark) }}/>
        {icon && <span aria-hidden="true" style={{ fontSize:"1.02rem", fontWeight:800,
                                                   lineHeight:1, color:textSafe(accent, dark) }}>{icon}</span>}
        {/* Every accent in this file goes through textSafe before it is
            used as TEXT. A hue picked to be legible on paper is not
            automatically legible on a tinted panel of its own colour,
            which is where most of these labels sit. */}
        <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.98rem", fontWeight:800,
                       letterSpacing:"0.15em", textTransform:"uppercase", color:textSafe(accent, dark) }}>
          {label}
        </span>
      </div>
      {children}
    </div>
  )
}

// Renders whatever pieces a question's `how` carries. A question with no
// `how` falls back to its paragraph.
//
// The order is the order the question DECLARED, not a fixed one. The old
// renderer always put the parallel readings before the chain, whatever the
// data said, so a question whose readings are the two branches a derivation
// splits into ("k = 6 gives...", "k = −6 gives...") printed its branches
// before the derivation that produced them, which is the argument backwards.
// Object keys preserve insertion order in JS, so the data already knew.
//
// Every question in the bank carries a `how`, so that fallback does not
// fire today. It stays because `explanation` is not dead text: it is the
// prose each `how` was derived from, and it is what the block degrades to
// if a `how` is ever removed. Keep the two saying the same thing.
function HowBlock({ how, explanation, accent, ink, ink2, card, dark, read }) {
  if (!how) {
    return explanation ? (
      <div style={{ ...read, fontSize:"1.3rem", color:ink, lineHeight:1.78 }}>
        <RichText>{explanation}</RichText>
      </div>
    ) : null
  }
  // Four jobs, four colours, and none of them grey. Blue is what you read
  // off the problem before any work starts, sage is the argument, sand is
  // what it reduces to, which is the colour THE POINT wears because both
  // are things worth keeping, and warm is the thing to be careful of.
  const blueHue = dark ? "#6fa8cf" : "#2f6d96"
  const sandHue = dark ? "#c9a227" : "#a8893e"
  const warmHue = dark ? "#d4703a" : "#c8602a"
  const pieces = []
  for (const key of Object.keys(how)) {
    if (key === "facts" && how.facts?.length) {
      pieces.push(
        <Beat key="f" label={L("What to notice", "Cosa notare")} accent={blueHue} ink2={ink2} dark={dark}>
          <ExFacts facts={how.facts} accent={blueHue} ink={ink} ink2={ink2} card={card} dark={dark}/>
        </Beat>)
    } else if (key === "steps" && how.steps?.length) {
      pieces.push(
        <Beat key="s" label={L("How it follows", "Come ne segue")} accent={accent} ink2={ink2} dark={dark}>
          <ExSteps steps={how.steps} accent={accent} ink={ink} ink2={ink2} card={card} dark={dark}/>
        </Beat>)
    }
  }
  if (how.formula) {
    pieces.push(
      <Beat key="m" icon="∴" label={L("What it all comes down to", "A cosa si riduce tutto")} accent={sandHue} ink2={ink2} dark={dark}>
        <ExFormula formula={how.formula} caption={how.caption} accent={sandHue}
                   ink={ink} ink2={ink2} dark={dark}/>
      </Beat>)
  }
  if (how.note) {
    pieces.push(
      <ExNote key="n" label={how.note.label} text={how.note.text} accent={warmHue}
              ink={ink} ink2={ink2} dark={dark}/>)
  }
  if (!pieces.length) return null
  return <div style={{ ...read, display:"flex", flexDirection:"column", gap:"1.15rem" }}>{pieces}</div>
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
// It is a full page, not a drawer. A drawer capped at 80vh over a dimmed
// slide forced every block in here to be set small enough to fit, which is
// the one thing a reveal cannot afford: it is the part of a drill that
// teaches. Covering the slide costs nothing, because the slide is already
// inert and dimmed behind it, and Continue stays at the end of the
// reading rather than in the corner of a window.
// SPOKEN, THE VERDICT IS ITS FIRST SENTENCE AND NOTHING MORE.
// The pool lines run to seventy-odd characters because they are written to
// be READ, and they stay that length in the bubble. Said out loud in front
// of the diagnosis they push one reaction past twenty seconds, which is
// longer than any reader waits before pressing Continue, so Pi would be cut
// off mid-diagnosis nearly every time. The first sentence is the verdict
// itself ("No.", "Not quite.", median ten characters) and it is all the
// voice needs before the thing worth hearing.
function verdictOnly(line) {
  const t = String(line || "").trim()
  const m = t.match(/^[^.!?]*[.!?]/)
  return m ? m[0] : t
}

export function CoachBanner({ correct, msg, explanation, how, point, answerWas, dark, onContinue, ratingEvent, championMove, belief, fromChapter = null }) {
  const ink    = dark ? "#e8e0d4" : "#1a1814"
  const ink2   = dark ? "#9e9080" : "#4a4540"
  const paper  = dark ? "#171410" : "#fffdf8"
  const bdr    = dark ? "#2a2620" : "#e2dace"
  const sage   = dark ? "#5fa98a" : "#2d5a4e"
  const warm   = dark ? "#d4703a" : "#c8602a"
  const sand   = dark ? "#c9a227" : "#a8893e"
  const plum   = dark ? "#a884cf" : "#7d55ab"
  const col    = correct ? sage : warm

  // ── The page underneath goes quiet while this is open ──────────────────
  // The reveal used to be a card that floated over a live page: the
  // question and its options were still clickable behind it, the wheel
  // still scrolled them, and a tab key walked straight into them. That
  // reads as a notification rather than as the answer, and it is the one
  // moment in a session when nothing else should be competing. The panel
  // is portalled to document.body, so marking the app root `inert` takes
  // the whole page out of pointer, keyboard and assistive-tech reach at
  // once without touching the panel itself.
  const contRef = useRef(null)
  // ── THE VERDICT IS SAID OUT LOUD ────────────────────────────────────────
  // This panel is already a modal in every way that matters: it is
  // portalled to the body, it covers the page, and the app root is marked
  // inert while it is open. What it never said was that it IS one, and
  // where focus lands. Focus goes to Continue on purpose, so a keyboard
  // reader can press Enter and move on without hunting for the button; the
  // cost was that a screen reader then announced "Continue, button" and
  // nothing else, at the one moment in a session when the answer is the
  // whole point. The dialog now carries the verdict as its name and the
  // button points at the same line as its description, so the verdict is
  // read on arrival without moving the focus off the way out.
  const verdictId = useId()
  // The keydown listener below is installed once, so it cannot close over
  // onContinue directly: a session rebuilds that function on every render
  // and the listener would keep calling the first one for ever.
  const contFn = useRef(onContinue)
  useEffect(() => { contFn.current = onContinue }, [onContinue])
  useEffect(() => {
    const root = document.getElementById("root")
    const de = document.documentElement, bd = document.body
    const prev = { de: de.style.overflow, bd: bd.style.overflow, touch: bd.style.touchAction }
    de.style.overflow = "hidden"
    bd.style.overflow = "hidden"
    // Without this a touch drag still scrolls the page on iOS, where
    // overflow:hidden on the body is not enough on its own.
    bd.style.touchAction = "none"
    // Re-entrancy: if the attribute was already there, something else owns
    // it and this must not be the one to take it away again.
    const owned = root && !root.hasAttribute("inert")
    if (owned) root.setAttribute("inert", "")
    // Focus lands on Continue, so Enter carries straight on and a screen
    // reader starts inside the panel rather than wherever the click left it.
    const t = setTimeout(() => { try { contRef.current?.focus({ preventScroll:true }) } catch {} }, 60)
    // AND ESCAPE IS THE SAME KEY AS CONTINUE. The three other dialogs in
    // the app close on Escape, and a reader who has learnt that pressed it
    // here and got nothing: Tab is trapped inside the panel, which is the
    // modal doing its job, so Escape was the one habit left with no answer.
    // There is nothing to cancel here, the reveal is a step in the session
    // rather than something opened by mistake, so Escape does what the only
    // way out does. The handler reads the latest onContinue through a ref,
    // because this effect runs once and that prop is rebuilt every render.
    const k = e => { if (e.key === "Escape") { e.preventDefault(); contFn.current?.() } }
    window.addEventListener("keydown", k)
    return () => {
      window.removeEventListener("keydown", k)
      clearTimeout(t)
      de.style.overflow = prev.de
      bd.style.overflow = prev.bd
      bd.style.touchAction = prev.touch
      if (owned) root.removeAttribute("inert")
    }
  }, [])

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
    <>
    {/* The slide stays visible, as the thing just answered, and stops
        being a surface: dimmed and softened so the panel is the only
        lit object, and absorbing every click so nothing underneath can
        be hit through it. It does not dismiss on click, because the
        reveal is a step in the session and Continue is how it ends. */}
    <motion.div aria-hidden="true"
      initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
      transition={{ duration:0.22 }}
      onMouseDown={e => e.preventDefault()}
      style={{ position:"fixed", inset:0, zIndex:199,
               background: dark ? "rgba(8,7,6,0.58)" : "rgba(26,23,20,0.34)",
               backdropFilter:"blur(2.5px)", WebkitBackdropFilter:"blur(2.5px)" }}/>
    <motion.div
      initial={{ y:24, opacity:0 }}
      animate={{ y:0, opacity:1 }}
      exit={{ y:24, opacity:0 }}
      transition={{ duration:0.26, ease:[0.16, 0.84, 0.3, 1] }}
      // THE REVEAL IS A PAGE, NOT A DRAWER.
      //
      // It used to be a sheet pinned to the bottom of the window with
      // maxHeight 80vh. Everything the reveal has to say, the point, what
      // to notice, why a non-zero reading matters, the line to carry
      // forward, had to be squeezed into four fifths of the screen on top
      // of a page it was covering, so every one of those blocks was set
      // small to make it fit. Reported as exactly that: the writing is
      // tiny because there is no room for it.
      //
      // Full height instead. The page underneath is already inert and
      // dimmed, so nothing is lost by covering it, and the explanation
      // gets a whole screen with a normal reading measure and body type
      // the size it is everywhere else in the app.
      role="dialog" aria-modal="true" aria-labelledby={verdictId}
      style={{ position:"fixed", inset:0,
               width:"100%", maxWidth:"100%",
               boxSizing:"border-box", overflowX:"hidden",
               background:paper,
               borderTop:`4px solid ${col}`,
               boxShadow:"0 -14px 40px rgba(0,0,0,0.18)",
               // No bottom padding: the Continue strip below is sticky at
               // bottom:0, which is the scrollport's PADDING edge, so 2rem
               // here left a 32px band under the button where the text went
               // on scrolling in plain view. The strip carries that space
               // itself now and reaches the real bottom of the panel.
               padding:"1.4rem clamp(0.85rem,3vw,1.5rem) 0", zIndex:200,
               overflowY:"auto" }}>
      <div style={{ maxWidth:880, margin:"0 auto" }}>

        {/* Read, never drawn: the bubble below already says this in the
            coach's own words and a second heading would be furniture. */}
        <h2 id={verdictId} style={{ position:"absolute", width:1, height:1, margin:-1,
          padding:0, overflow:"hidden", clip:"rect(0 0 0 0)", clipPath:"inset(50%)",
          whiteSpace:"nowrap", border:0 }}>
          {correct ? L("Correct.", "Giusto.") : L("Not quite.", "Non proprio.")}{msg ? ` ${msg}` : ""}
        </h2>

        {/* The coach's reaction. The bubble carries its own label, so
            nothing else here repeats the verdict. */}
        <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between",
                      gap:"0.9rem", flexWrap:"wrap", marginBottom:"1rem" }}>
          <div style={{ minWidth:0, flex:"1 1 300px" }}>
            {/* THE BUBBLE WAS 380 PIXELS WIDE IN AN 880 PIXEL COLUMN, so the
                coach spoke into the left third of the panel and the rest of
                the row was empty paper with a rating chip floating at the
                far end of it. The line is the first thing read after an
                answer and it should use the measure the rest of the panel
                uses. */}
            {/* PI SAYS THE DIAGNOSIS, THE PANEL PRINTS IT.
                The bubble carries the verdict and the block below carries
                the named belief, so a reader who cannot hear is given
                everything. What the VOICE does, and a page on its own
                cannot, is put the two together in one breath at the moment
                of the miss: the verdict, and then the thought that
                produced it, read back in the reader's own words. That is
                the whole difference between a tutor and a book. If no
                belief was named, there is nothing extra to say and he
                reads the verdict alone. */}
            {/* THREE SENTENCES: see below. */}
            {/* THREE SENTENCES, HANDED OVER AS THREE. Joined with spaces
                  this was a string that exists only at this moment, built
                  from whichever verdict was drawn and whichever belief was
                  named, so it could never have a recording: the most-heard
                  line in the app, the one that lands the instant somebody is
                  wrong, was the one always read by the browser engine.
                  As a list each part is looked up on its own, and all three
                  are recorded: the verdicts' opening sentences, this fixed
                  connector, and all 369 beliefs. */}
            <Coach announce={false} mood={correct?"correct":"wrong"} message={msg} dark={dark} size={36}
              say={[
                // THE VERDICT, ALWAYS, AND NEVER THE TAG AFTER IT.
                // getCorrectMsg and getWrongMsg both end their line with a
                // tag naming the skill: "Factoring: it did not even slow you
                // down." That tag is built at the moment of the answer out of
                // one of five templates and one of a hundred and
                // seventy-eight skill names, so the sentence it makes exists
                // only then and can never have a recording. Spoken whole,
                // every correct answer in the app was read by the browser
                // engine; the panel prints the tag either way, two lines
                // under this one, which is where the project's own note
                // above says it belongs.
                verdictOnly(msg),
                ...(!correct && belief && belief.you
                      ? [L("What you were going on was this.", "Ecco su cosa ti stavi basando."), belief.you]
                      : []),
              ]}
              bubbleWidth={640} autoSpeak={true} showBubble={true}/>
          </div>
          {/* ── THE ONE REWARD ON THIS SCREEN, DRESSED LIKE ONE ──────────
              Simone, on the whole app: do the readers enjoy it, are they
              excited, are they glued to it the way Brilliant's are. This is
              where that question is decided, because it is the only place a
              right answer pays, and it was paying in a 12.8px grey-green
              pill reading "Factoring +23 · PB". The number is the reward, so
              it is set at reading size and it arrives on a spring; "PB" is
              the single most rewarding fact this app ever has to report, so
              it is said in words on a filled badge rather than abbreviated
              into two letters nobody has been taught.
              A loss gets the same furniture and none of the celebration: it
              fades in, it does not bounce, and it says what it says. The
              screen is not allowed to be pleased about it. */}
          {ratingEvent && (() => {
            const up  = ratingEvent.delta >= 0
            const hue = up ? sage : warm
            const best = up && ratingEvent.isPersonalBest
            const ink = textSafe(hue, dark)
            return (
              <motion.div
                initial={up ? { opacity:0, scale:0.84, y:6 } : { opacity:0 }}
                animate={{ opacity:1, scale:1, y:0 }}
                transition={up ? { type:"spring", stiffness:430, damping:17, delay:0.14 }
                               : { duration:0.3, delay:0.1 }}
                // Never wider than the column: "Disequazioni di secondo
                // grado di base +23" is 363px on a 320px phone, so the name
                // gives way (with an ellipsis) and the number always shows.
                style={{ display:"inline-flex", alignItems:"center", gap:"0.5rem",
                         flexShrink:1, minWidth:0, maxWidth:"100%", marginTop:"0.3rem",
                         padding:"0.3rem 0.4rem 0.3rem 0.72rem", borderRadius:999,
                         border:`1.5px solid ${hue}${best ? "aa" : "55"}`,
                         background:`${hue}${best ? "1f" : "14"}` }}>
                {/* WHICH RATING. This is the rating for the ONE SKILL the
                    question tested, and it moves in twenties. The summary at
                    the end of the run shows the overall rating, which moves
                    in ones. Printing both as "rating" meant a reader was told
                    "−25 rating" three times and then "RATING 997 · −3", and
                    the only way to read that is as the screen contradicting
                    itself. The skill's name is what separates them, and it is
                    the more useful thing to say anyway: it names what moved. */}
                <span title={skillLabel(ratingEvent.skill) || undefined}
                      style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.8rem)",
                               fontWeight:800, color:ink, letterSpacing:"0.03em",
                               minWidth:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                  {skillLabel(ratingEvent.skill) || L("rating", "valutazione")}
                </span>
                {/* A real minus, not a hyphen. Every other number in this
                    project that goes below zero is set with U+2212, and a
                    JavaScript number prints a hyphen, so the sign is written
                    rather than inherited. */}
                <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.08rem",
                               fontWeight:800, color:ink, lineHeight:1, flexShrink:0,
                               letterSpacing:"-0.01em" }}>
                  {up ? "+" : "\u2212"}{Math.abs(ratingEvent.delta)}
                </span>
                {best && (
                  <motion.span
                    initial={{ opacity:0, scale:0.7 }} animate={{ opacity:1, scale:1 }}
                    transition={{ type:"spring", stiffness:420, damping:16, delay:0.42 }}
                    style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.72rem)",
                             fontWeight:800, letterSpacing:"0.11em", textTransform:"uppercase",
                             color:"#fffdf8", background:whiteOn(hue), borderRadius:999,
                             padding:"0.22rem 0.56rem", whiteSpace:"nowrap" }}>
                    {L("best yet", "record")}
                  </motion.span>
                )}
                {!best && <span style={{ width:"0.22rem" }} aria-hidden="true" />}
              </motion.div>
            )
          })()}
        </div>

        {/* THE ONE THING A MIXED RUN CAN GIVE BACK THAT A CHAPTER CANNOT.
            Cross-Training takes the heading off every question on purpose,
            and working out what kind of question it is is the whole
            exercise. The moment the answer is in, that exercise is over,
            and the name of the chapter it came from is the answer to the
            question the reader was actually asked. It never appears in a
            chapter's own practice, where it would say nothing. */}
        {fromChapter && (
          <div style={{ display:"flex", alignItems:"center", gap:"0.6rem",
                        margin:"0 0 1rem" }}>
            <span aria-hidden="true" style={{ width:22, height:3, borderRadius:2,
                                              background:textSafe(sand, dark), flexShrink:0 }}/>
            <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.86rem)", fontWeight:800,
                           letterSpacing:"0.14em", textTransform:"uppercase",
                           color:textSafe(sand, dark) }}>
              {L("That one was", "Veniva da")} {fromChapter}
            </span>
          </div>
        )}

        {/* The one fact a reader who got it wrong needs before any prose. */}
        {!correct && answerWas != null && String(answerWas).length > 0 && (
          <div style={{ display:"flex", alignItems:"baseline", gap:"0.6rem", flexWrap:"wrap",
                        margin:"0 0 1rem", padding:"0.85rem 0",
                        borderTop:`1px solid ${bdr}`, borderBottom:`1px solid ${bdr}` }}>
            <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.84rem)", fontWeight:800,
                           letterSpacing:"0.14em", textTransform:"uppercase", color:ink2 }}>
              {L("The answer was", "La risposta era")}
            </span>
            <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.12rem", fontWeight:800,
                           color:textSafe(sage, dark), borderBottom:`2.5px solid ${sage}59`,
                           lineHeight:1.35 }}>
              {String(answerWas)}
            </span>
          </div>
        )}

        {/* THE IDEA THAT PRODUCED THE ANSWER, IN THE READER'S OWN VOICE.
            The home page promises, in the present tense, that a wrong
            answer here is not marked and moved past: you are shown the
            idea of yours that produced it. The machinery for that has
            existed for months, every wrong option in the bank tagged and
            every belief named, and at the moment of the miss it showed none
            of it.
            The named belief surfaced on the summary screen at the end of
            sixteen questions, which is a ledger, and on the home page the
            next day, which is a reminder. Neither of those is the moment.
            The moment is now, while the thought that produced the answer
            is still in the room, and it goes ABOVE the explanation because
            a reader who is about to be told the right answer should first
            be told what they were actually doing.

            It is set as a quotation, in the first person, because that is
            what it is: Kaus reading the reader's own reasoning back to
            them.

            AND IT STOPS THERE. The belief's own `but` field used to be
            printed under the quotation as a refutation. Read down one
            wrong answer with it in place: the but corrected the mistake,
            then THE POINT corrected it, then HOW IT FOLLOWS worked it
            through, then WHAT CANCELLING LOSES named it again, then NEXT
            TIME said it once more. Five corrections of one thought on one
            screen, four of them already written per question by the
            chapter that knows the question best. The thing that was
            missing at this moment was never another correction, it was
            the diagnosis, and that is this block's whole job. */}
        {!correct && belief && belief.you && (
          <motion.div initial={{ opacity:0, y:-4 }} animate={{ opacity:1, y:0 }}
            transition={{ delay:0.05 }}
            style={{ marginBottom:"1.5rem", borderLeft:`4px solid ${warm}`,
                     paddingLeft:"1rem" }}>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.78rem)", fontWeight:800,
                          letterSpacing:"0.14em", textTransform:"uppercase",
                          color:textSafe(warm, dark), marginBottom:"0.45rem" }}>
              {L("What you were going on", "Su cosa ti basavi")}
            </div>
            <div style={{ fontFamily:"'Fraunces',serif", fontStyle:"italic", fontWeight:500,
                          fontSize:"clamp(1.1rem,3.6vw,1.26rem)", color:ink, lineHeight:1.5,
                          marginBottom:"0.4rem" }}>
              {belief.you}
            </div>
          </motion.div>
        )}

        {/* THE POINT: the sentence worth keeping, and the one thing on the
            panel that should survive the session. It is shown on a wrong
            answer too, because the reader who just got it wrong is the one
            who most needs the conclusion stated outright before any
            working. A question with no `point` skips the block rather than
            showing an empty frame.

            It used to be a faintly tinted box with a 0.92rem label, set at
            the same weight as the three beats under it, so the one line
            worth keeping looked like a fourth section. It is a card now:
            its own surface, a filled banner carrying the ∴ that is Kaus's
            own mark, and the sentence at a size nothing else on the panel
            comes near. */}
        {point && (
          <motion.div initial={{ opacity:0, y:-4 }} animate={{ opacity:1, y:0 }}
            transition={{ delay:0.08 }}
            // THE BANNER WAS A SLAB. A filled tab in deepened sand, stuck
            // to the top left corner with one rounded corner, is the
            // heaviest object on a panel whose job is to be read, and it
            // fought every other accent on the screen. The card keeps its
            // own surface, because this is the one line worth carrying
            // away, and the label goes back to the eyebrow the rest of the
            // project uses: a short rule in the hue, the mark, and the
            // words, all inside the card's own padding.
            style={{ position:"relative", overflow:"hidden", borderRadius:18,
                     marginBottom:"1.5rem", border:`1px solid ${sand}4d`,
                     background: dark
                       ? `linear-gradient(118deg, ${sand}24, ${sand}0e 76%)`
                       : `linear-gradient(118deg, ${sand}1c, ${sand}08 76%)`,
                     boxShadow: dark ? "none" : `0 6px 20px ${sand}1f`,
                     padding:"1.15rem 1.35rem 1.3rem" }}>
            <div style={{ display:"flex", alignItems:"center", gap:"0.6rem",
                          marginBottom:"0.65rem" }}>
              <span aria-hidden="true" style={{ width:22, height:3, borderRadius:2,
                                                background:textSafe(sand, dark), flexShrink:0 }}/>
              <span aria-hidden="true" style={{ fontSize:"1.02rem", fontWeight:800,
                                                lineHeight:1, color:textSafe(sand, dark) }}>∴</span>
              <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.86rem)", fontWeight:800,
                             letterSpacing:"0.17em", textTransform:"uppercase",
                             color:textSafe(sand, dark) }}>
                {L("What it comes down to", "A cosa si riduce")}
              </span>
            </div>
            <div style={{ ...READ, fontFamily:"'Fraunces',serif",
                          fontSize:"clamp(1.3rem,5vw,1.62rem)",
                          fontWeight:700, color:ink, lineHeight:1.44,
                          letterSpacing:"-0.012em" }}>
              <RichText>{point}</RichText>
            </div>
          </motion.div>
        )}

        {/* The reasoning. Each piece arrives under its own heading and in
            its own colour, inside HowBlock: this wrapper carries only the
            emphasis rule, because a single "How it follows" header over
            everything was what made three different kinds of thing read as
            one undifferentiated table. */}
        {(how || explanation) && (
          <div className="mcq-explain" style={{ marginBottom:"1.4rem" }}>
            {/* An emphasis keeps its place in the sentence rather than being
                lifted out into a pill that breaks the line carrying it. It
                used to take a thick coloured underline to do that, which read
                as a correction mark scrawled under the words. Colour does the
                same job and does not sit on the baseline of the next line. */}
            <style>{`.mcq-explain strong { font-family:'DM Mono',monospace; font-weight:800; color:${textSafe(sage, dark)}; }`}</style>
            <HowBlock how={how} explanation={explanation} accent={sage}
              ink={ink} ink2={ink2} card={paper} dark={dark} read={READ}/>
          </div>
        )}

        {/* What to do with this the next time it turns up, which is the
            only part of a worked answer that is worth anything away from
            this particular question. */}
        {championMove && (
          <div className="mcq-next"
               style={{ borderLeft:`3px solid ${plum}59`, paddingLeft:"1.05rem", marginBottom:"1.4rem" }}>
            {/* This block sits OUTSIDE .mcq-explain, so a <strong> inside a
                Next time used to render as plain bold and the one line worth
                carrying away looked like the rest of the paragraph. It gets
                the same treatment the reasoning gets, in its own hue: the
                rule you keep is marked, the setup around it is not. */}
            <style>{`.mcq-next strong { font-family:'DM Mono',monospace; font-weight:800; color:${textSafe(plum, dark)}; border-bottom:2.5px solid ${plum}59; padding:0 0.06em 0.06em; }`}</style>
            <div style={{ display:"flex", alignItems:"center", gap:"0.55rem", marginBottom:"0.5rem" }}>
              <span aria-hidden="true" style={{ width:22, height:3, borderRadius:2, flexShrink:0,
                                                background:textSafe(plum, dark) }}/>
              <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.9rem", fontWeight:800,
                             letterSpacing:"0.15em", textTransform:"uppercase",
                             color:textSafe(plum, dark) }}>
                {L("Next time", "La prossima volta")}
              </span>
            </div>
            <div style={{ ...READ, fontSize:"1.28rem", color:ink, lineHeight:1.72 }}>
              <RichText>{championMove}</RichText>
            </div>
          </div>
        )}


        {/* Sticky, because the reveal is now a full page and a long one
            scrolls. Measured on a 620px-tall laptop: Continue sat at 843px,
            below the fold, so finishing a question meant scrolling to find
            the way out. It rides the bottom of the screen instead, with the
            paper behind it so the text does not run underneath. */}
        {/* A 62% stop left the top 38% of this strip see-through, so a line
            of the explanation sat half-painted behind the button every time
            the panel was long enough to scroll. The fade is a thin band
            inside the top padding now, above the button and not across it,
            and the rest is solid paper. */}
        <div style={{ position:"sticky", bottom:0, paddingTop:"1.15rem", paddingBottom:"1.15rem",
                      background:`linear-gradient(to top, ${paper} 86%, transparent)` }}>
        <motion.button whileHover={{ y:-1 }} whileTap={{ scale:0.985 }}
          onClick={onContinue} ref={contRef} aria-describedby={verdictId}
          // White at 16.6px on raw warm is 4.07:1. The fill is the deepened
          // hue, where the same white clears, and the glow underneath keeps
          // the raw one so the button is the same colour object it was.
          style={{ width:"100%", background:textSafe(col, dark), border:"none", borderRadius:13,
                   padding:"0.9rem 1.8rem", color:"#fff", fontSize:"1.04rem",
                   fontWeight:800, cursor:"pointer", letterSpacing:"0.01em",
                   boxShadow:`0 6px 18px ${col}45` }}>
          {L("Continue →", "Continua →")}
        </motion.button>
        </div>
      </div>
    </motion.div>
    </>,
    document.body
  )
}
