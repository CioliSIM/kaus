import { useState, useEffect, useMemo, useRef, useCallback, Component } from "react"
import { tQ, tQText, tOpt, tOptOf, tField, tFieldOf, tHow, tViz, tPoint } from "./poolIt"
import { L, chName } from "./lang"
import { motion, AnimatePresence } from "framer-motion"
import { useSounds } from "./useSounds"
import { savePracticeResult, touchStreak } from "./useProgress"
import { CoachBanner, RichText, getCorrectMsg, getWrongMsg } from "./CoachMessage"
import Coach, { getMsg, PiSays, setCoachChapter, stopSpeaking } from "./Coach"
// The answered states paint the option's own words in the verdict hue, and
// a hue chosen as a fill is not automatically legible as type on a wash of
// itself: the wrong option measured 3.65:1 at 19.5px on its own tint.
import { textSafe } from "./PlayCard"
import { ctaStyle } from "./cta"
import { mutedText } from "./textSafe"
// Cross-Training hides which chapter a question came from, because working
// that out IS the exercise. Once the answer is in, the exercise is over and
// the name is the most satisfying thing the panel can hand back.
import { chapterMeta } from "./skillChapters"
import { setCoachOverlayVisible } from "./CoachOverlay"
import { carryOver } from "./kausStorage"
import { hashFor } from "./routes"
import Glyph from "./glyphs"
import { scrollPageToTop } from "./pageTop"
import { recordAnswer, checkAchievements, getOverallRating, rankForPoints, RANKS, matchupFor, ACH_IT, RANK_BLURB_IT } from "./useSkillRating"
// The stopwatch for one question, and the one place that decides whether a
// reading counts as a time. See answerClock.js: it runs only while the page
// is visible, so switching tabs mid-question costs nothing.
import { makeAnswerClock, sayMs } from "./answerClock"
// The match: what is kept, and the words for saying a result. The rules of a
// match are enforced here in the session; matches.js holds the record and the
// reasoning behind all of it.
import { saveMatch, sayHow, sayMargin } from "./matches"
// The diary counts the volume of a run as well as the chapter work: see
// trainingLog.js. It is counts only, never which question or which answer.
import { noteAnswers, noteFixture } from "./trainingLog"
import { skillLabel } from "./skillLabel"
// The second layer of the learner model. The skill rating above learns HOW
// GOOD you are; this learns WHAT YOU BELIEVE, from the one piece of
// evidence this app throws away at grading time: which wrong option you
// chose. See misconceptions.js for why that is worth anything here and
// nowhere else.
import { recordPick, isHeld } from "./useMisconceptions"
import { recordIdeas } from "./useEarnedIdeas"
import { markSeen } from "./useQuestionMemory"
import { offeredBy, tagForOption, getMisconception } from "./misconceptions"
import { useBeliefText } from "./useBeliefText"
import PracticeVisual, { maskAnswerLabels } from "./PracticeVisual"
import AskBlock from "./AskBlock"
import { checkNumeric, numeralText } from "./checkNumeric"
import { storageTrouble } from "./storageHealth"
import { track, bandFor } from "./measure"

// ── Error boundary: keeps a single render error (an audio glitch
//    or a malformed question) from blanking the whole screen ──
class PracticeErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { hasError: false } }
  static getDerivedStateFromError() { return { hasError: true } }
  componentDidCatch(error) { console.error("Practice session error:", error) }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ textAlign:"center", padding:"4rem 2rem", maxWidth:480, margin:"0 auto" }}>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.4rem", marginBottom:"1rem" }}>
            {L("Something went wrong displaying your results.", "Qualcosa è andato storto nel mostrare i risultati.")}
          </div>
          <button onClick={this.props.onRecover}
            style={{ background:"#c8602a", border:"none", borderRadius:10,
                     padding:"0.8rem 2rem", color:"#fff", fontSize:"1rem",
                     fontWeight:700, cursor:"pointer" }}>
            {L("Back to chapter", "Torna al capitolo")}
          </button>
        </div>
      )
    }
    return this.props.children
  }
}


// Career rank moves purely from the live overall Elo rating the per-skill
// cards already show (getOverallRating(), driven entirely by recordAnswer()
// on each question), so there is no separate award to compute here, just a
// before/after snapshot for the results screen. A separate ever-rising
// "points" total would be a second scale for what should feel like one
// system, plus a session-end bonus with no visible connection to how the
// session actually went.

// ── Live adaptive difficulty ──────────────────────────────────────────────────
// The pool handed in (see getDefaultQuestions/getQuestionsForModules in
// Module.jsx) is already weakness-biased but deliberately NOT sorted by
// difficulty. This is where the "gets harder while the run goes well,
// eases off right after a miss" behaviour lives, picking one question at a
// time out of what is left as the session happens, instead of baking a
// fixed easy-to-hard ramp in before the first question is even shown.
// Prefers an exact match on `targetDifficulty`; when the remaining pool
// has none at that exact level it tries the closest available difficulty
// first (+1, then -1, then +2, then -2, and so on) so the ramp still feels
// smooth instead of jumping straight from easy to hard just because the
// exact middle tier ran out. Ties are broken randomly so two runs of the
// same session do not feel identical.
function pickFromPool(pool, targetDifficulty) {
  if (!pool || pool.length === 0) return null
  const offsets = [0, 1, -1, 2, -2, 3, -3, 4, -4]
  for (const off of offsets) {
    const d = targetDifficulty + off
    const candidates = pool.filter(q => (q?.difficulty || 1) === d)
    if (candidates.length > 0) return candidates[Math.floor(Math.random() * candidates.length)]
  }
  // Unreachable in practice, since the offsets above cover every difficulty
  // from 1 to 3 twice over, but a pool with questions left in it should
  // never fail to produce a next question over an unexpected difficulty
  // value.
  return pool[Math.floor(Math.random() * pool.length)]
}

const P = (dark) => ({
  ink:  dark ? "#e8e0d4" : "#1a1814",
  ink2: dark ? "#9e9080" : "#4a4540",
  bg2:  dark ? "#181510" : "#f2ede4",
  bdr:  dark ? "#2a2620" : "#ddd5c8",
  card: dark ? "#1a1714" : "#ffffff",
  warm: dark ? "#d4703a" : "#c8602a", warmT: dark ? "#d97f4f" : "#a74e1d",
  sage: dark ? "#4a8070" : "#2d5a4e", sageT: dark ? "#5b9a8a" : "#2d5a4e",
  sand: dark ? "#b89848" : "#a8893e", sandT: dark ? "#b89848" : "#786024",
  // The hue as a FILLED SURFACE, the third job beside the hue and its
  // text-safe partner. On a dark page warm and warmT are the same value,
  // because the colour that reads as type against black is the brighter one,
  // and that is exactly the colour white cannot be read on. One value for
  // both themes: a filled button is its own surface and has no reason to
  // follow the page. Dark enough to hold white at 90%, the faintest the app
  // ever sets it.
  warmF: "#ab5224", sageF: "#2d5a4e", sandF: "#816930",
})

// ── Lives ─────────────────────────────────────────────────────────────────────
// `shake` flips true then false briefly whenever a life is lost, so the
// whole row flinches. A small physical acknowledgment of the miss, like a
// scoreboard buzzer, instead of the hearts silently blinking out.
function Lives({ lives, max = 3, shake, warm = "#c8602a", gone = "#ddd5c8" }) {
  return (
    <motion.div
      animate={shake ? { x:[0,-6,6,-4,4,0] } : { x:0 }}
      transition={{ duration:0.4 }}
      style={{ display:"flex", gap:"0.3rem" }}>
      {Array.from({ length: max }).map((_, i) => (
        <motion.span key={i} aria-hidden="true"
          // A spent life still has to be countable at a glance: the outline
          // is already drawn in the border colour, so fading it as far as
          // the emoji used to be faded left three marks where only two
          // could be seen.
          animate={{ scale: i < lives ? 1 : 0.8, opacity: i < lives ? 1 : 0.85 }}
          transition={{ type:"spring", stiffness:300 }}
          style={{ lineHeight:0, display:"grid", placeItems:"center" }}>
          <Glyph id={i < lives ? "life" : "lifeOut"} col={i < lives ? warm : gone} size={20}/>
        </motion.span>
      ))}
    </motion.div>
  )
}

// ── Combo / streak label ─────────────────────────────────────────────────────
// The "feels like a sport" layer: a live-updating label and icon that
// escalates with the current correct-answer streak, so a good run reads as
// momentum building rather than a number ticking up.
function ComboLabel({ streak, dark }) {
  const pal = P(dark)
  if (streak < 2) return null
  const tier = streak >= 8
    ? { label:L("Unstoppable", "Inarrestabile"), icon:"⚡", col:pal.warm }
    : streak >= 5
    ? { label:L("On fire", "In fiamme"),     icon:"🔥", col:pal.warm }
    : { label:L("In the zone", "Concentrato"), icon:"✨", col:pal.sand }
  return (
    <motion.div key={streak}
      initial={{ scale:0.5, opacity:0, y:6 }}
      animate={{ scale:1, opacity:1, y:0 }}
      transition={{ type:"spring", stiffness:420, damping:16 }}
      style={{ display:"flex", alignItems:"center", gap:"0.32rem",
               fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.84rem)", fontWeight:700,
               color:tier.col, letterSpacing:"0.06em", whiteSpace:"nowrap" }}>
      {/* THE WORDS ARE THE FLAVOUR, THE MULTIPLIER IS THE INFORMATION.
          Measured with the longest label, "⚡ Unstoppable · 12×", the
          lives-and-counter group needs 310px of its card. It has 248 at
          320px, 288 at 360 and 303 at 375, so on those three the badge
          pushed the question counter out of the card and, at 320, gave the
          whole practice screen a horizontal scrollbar. At 390 it fitted in
          318 of 318, which is not fitting, it is landing on the line.
          Below 420px the tier keeps its icon and its multiplier and drops
          the two words, which costs nothing: the icon already says which
          tier it is and the number is the thing that is climbing. */}
      <span>{tier.icon}</span>
      <span><span className="kaus-combo-word">{tier.label} · </span>{streak}×</span>
    </motion.div>
  )
}

// ── Difficulty badge ──────────────────────────────────────────────────────────
// Makes the progressive-difficulty ramp visible rather than only felt:
// three dots fill in as the question gets harder, echoing a workout's
// increasing weight plates.
function DifficultyBadge({ difficulty, dark, skill }) {
  const pal = P(dark)
  const d = difficulty || 1
  // Two jobs, two colours. The dots are a FILL and keep the accent at full
  // strength; the word is TYPE and takes the T variant, which is what the
  // accents' own contrast pass produced. They were sharing one value, so in
  // the dark theme the word EASY was printed in the bare sage and measured
  // 3.92 against the card.
  const cfg = d >= 3 ? { label:L("Hard", "Difficile"), col:pal.warm, colT:pal.warmT }
            : d === 2 ? { label:L("Medium", "Media"), col:pal.sand, colT:pal.sandT }
            : { label:L("Easy", "Facile"), col:pal.sage, colT:pal.sageT }
  // WHAT THE WORD COULD NOT SAY. "Medium" is a fact about the question and
  // about nobody in particular: the same question is a formality for one
  // reader and a reach for another, and the engine has always known which,
  // because it rates the question and the reader on one scale and pays out
  // on the gap. The dots keep the tier, which is what the ramp is made of,
  // and the numbers beside them say whose question this is.
  // A reader with no rating on this skill yet reads 1000, which is true:
  // that is exactly what the engine assumes about them.
  const m = skill ? matchupFor(skill, d) : null
  return (
    // What "1000 v 980" means, said in full for a pointer that rests on it
    // and for a screen reader, which otherwise hears two bare numbers.
    <div style={{ display:"flex", alignItems:"center", gap:"0.28rem", minWidth:0 }}
      title={m ? L(`Your rating ${m.you} against this question's ${m.it}`, `Il tuo rating ${m.you} contro il ${m.it} di questa domanda`) : undefined}
      aria-label={m ? L(`Your rating ${m.you} against this question's ${m.it}: ${m.read}`, `Il tuo rating ${m.you} contro il ${m.it} di questa domanda: ${m.read}`) : undefined}>
      {[1,2,3].map(i => (
        <span key={i} style={{ width:8, height:8, borderRadius:"50%", flexShrink:0,
          background: i<=d ? cfg.col : pal.bdr, display:"inline-block" }}/>
      ))}
      {/* No uppercase transform on this one: it turns the "v" between the
          two ratings into a roman numeral. The word after it keeps the
          small caps, because that one is a label. */}
      <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.82rem)", fontWeight:800,
                     color:cfg.colT, letterSpacing:"0.08em",
                     textTransform: m ? "none" : "uppercase",
                     marginLeft:"0.35rem", whiteSpace:"nowrap" }}>
        {m ? <>{m.you} v {m.it}</> : cfg.label}
      </span>
      {m && (
        <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.82rem)", fontWeight:800,
                       color:pal.ink2, letterSpacing:"0.08em", textTransform:"uppercase",
                       marginLeft:"0.3rem", whiteSpace:"nowrap" }}>
          · {m.read}
        </span>
      )}
    </div>
  )
}

// ── Floating point popup ──────────────────────────────────────────────────────
// A brief "+N pts" that rises and fades next to the points readout on
// every correct answer, the same "reward pinged right where the eye
// already is" trick that makes a workout app or a game feel good.
function PointPopup({ pop, dark }) {
  const pal = P(dark)
  if (!pop) return null
  return (
    <span style={{ position:"relative", display:"inline-block", width:0, height:0 }}>
      <motion.span key={pop.key}
        initial={{ opacity:0, y:4, scale:0.85 }}
        animate={{ opacity:[0,1,1,0], y:-22, scale:1 }}
        transition={{ duration:1.05, times:[0,0.15,0.7,1] }}
        // The label hangs to the LEFT of this zero-width anchor, which no
        // row can run out of. Hanging it right escapes the edge of a 390px
        // screen once the scoreboard is allowed to wrap: fine in the middle
        // of a row, twenty four pixels of horizontal overflow at the end of
        // one.
        style={{ position:"absolute", right:6, bottom:0, whiteSpace:"nowrap",
                 fontFamily:"'DM Mono',monospace", fontWeight:700, fontSize:"max(12.4px, 0.8rem)",
                 color:pal.sageT, pointerEvents:"none" }}>
        +{pop.amount} {L("pts", "punti")}{pop.combo ? ` · combo` : ""}
      </motion.span>
    </span>
  )
}

// ── XP bar ────────────────────────────────────────────────────────────────────
function XPBar({ xp, maxXp, dark }) {
  const pal = P(dark)
  const pct = Math.min(100, Math.round((xp / maxXp) * 100))
  return (
    <div style={{ display:"flex", alignItems:"center", gap:"0.6rem", flex:"1 1 160px", minWidth:140 }}>
      {/* The label and the number are 0.78rem and 1.02rem. At 0.56rem, nine
          pixels, a monospaced digit is not reliably readable. */}
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.78rem)", fontWeight:800,
                    letterSpacing:"0.1em", color:pal.sandT }}>{L("PTS", "PUNTI")}</div>
      <div style={{ flex:1, height:11, background:pal.bdr, borderRadius:6, overflow:"hidden" }}>
        <motion.div animate={{ width:`${pct}%` }} transition={{ duration:0.5, ease:"easeOut" }}
          style={{ height:"100%", background:pal.sand, borderRadius:6 }}/>
      </div>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.02rem", fontWeight:800, color:pal.ink }}>
        {/* THE DENOMINATOR IS DIMMED BY COLOUR, NOT BY A FADE. An
            opacity on top of a text colour is two dimmings stacked: 0.55
            put "/216" at 3.95:1 and "/16" in the scoreboard at 2.85:1,
            and the total is what tells a reader how long the session is.
            mutedText is the grey that was computed to stay over 4.6:1 on
            the darkest surface this app sets type on, so it reads a clear
            step quieter than the number beside it and is still a number. */}
        {xp}<span style={{ color:mutedText(dark) }}>/{maxXp}</span>
      </div>
    </div>
  )
}

// ── Option button ─────────────────────────────────────────────────────────────
// Taller and bolder than a quiz form button, with a rounder card feel and a
// coloured left-edge accent bar carrying the same state colour the border
// does: the chunky game-tile detail that makes the control read as
// something to press.
function OptionBtn({ label, letter, onClick, state, dark }) {
  const pal = P(dark)
  // At rest the card carries the sand edge the rest of the practice
  // furniture uses, and the text is the full ink rather than ink2. White on
  // cream with a neutral border and a neutral left bar makes the most
  // important control on the page the least visible thing on it.
  let bg = pal.card, brd = pal.bdr, col = pal.ink, fw = 600, accent = pal.sand
  if (state === "correct") { bg = dark?"#0d2b1f":"#e8f5ef"; brd=pal.sage; col=textSafe(pal.sage, dark); fw=700; accent=pal.sage }
  if (state === "wrong")   { bg = dark?"#2b150d":"#fdf0ec"; brd=pal.warm; col=textSafe(pal.warm, dark); fw=700; accent=pal.warm }
  if (state === "reveal")  { bg = dark?"#0d2b1f":"#e8f5ef"; brd=pal.sage; col=textSafe(pal.sage, dark); fw=700; accent=pal.sage }
  // ── A FOURTH STATE, FOR THE MATCH, WHICH SAYS NOTHING ──────────────────
  // In a match the reader is told nothing until the end, so the option they
  // chose has to be visibly chosen and must not be green or orange. It wears
  // the sand the furniture wears, it keeps its own letter instead of taking a
  // tick or a cross, and the three it was chosen over go quiet beside it.
  // Without this, locking an answer with the "correct" state would have
  // announced the verdict with a colour.
  if (state === "locked") { bg = dark?"#24201a":"#f4efe4"; brd=pal.sand; col=pal.ink; fw=700; accent=pal.sand }
  if (state === "passed") { bg = pal.card; brd=pal.bdr; col=pal.ink2; fw=600; accent=pal.bdr }

  return (
    <motion.button
      whileHover={!state ? { scale:1.02, x:4 } : {}}
      whileTap={!state ? { scale:0.96 } : {}}
      animate={
        state === "correct" ? { scale:[1,1.1,0.98,1.02,1], x:0 } :
        state === "wrong"   ? { x:[0,-10,10,-8,8,-3,0] } :
        { scale:1, x:0 }
      }
      transition={
        state === "correct" ? { duration:0.5, ease:"easeOut" } :
        state === "wrong"   ? { duration:0.45 } : {}
      }
      onClick={!state ? onClick : undefined}
      style={{ background:bg, borderTop: `2px solid ${brd}`, borderRight: `2px solid ${brd}`, borderBottom: `2px solid ${brd}`, borderLeft:`6px solid ${accent}`,
               borderRadius:16, padding:"1.1rem 1.35rem", textAlign:"left", color:col,
               fontSize:"1.22rem", fontWeight:fw, cursor:state?"default":"pointer",
               transition:"all 0.18s", fontFamily:"inherit", minHeight:68,
               boxShadow: state ? "none" : (dark ? "0 3px 12px rgba(0,0,0,0.26)" : "0 3px 12px rgba(60,40,20,0.07)"),
               display:"flex", alignItems:"center", gap:"1rem", width:"100%" }}>
      {/* The letter is a chip the size of a tap target, carrying the state
          colour, so the three options look like three things to press. At
          12px grey in a 24px slot it reads as a bullet instead. */}
      <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.02rem", fontWeight:800,
                     width:36, height:36, flexShrink:0, borderRadius:11,
                     background: state ? `${accent}22` : `${pal.sand}1f`,
                     border:`1.5px solid ${state ? accent : pal.sand}55`,
                     color: state ? accent : pal.sandT,
                     display:"inline-flex", alignItems:"center", justifyContent:"center" }}>
        {state==="correct"||state==="reveal" ? "✓" : state==="wrong" ? "✗" : letter}
      </span>
      <span style={{ minWidth:0 }}>{label}</span>
    </motion.button>
  )
}



// ── Completion screen ─────────────────────────────────────────────────────────
// Two small pools rather than new entries in Coach.jsx's shared ones: those
// are keyed by mood and every existing pool for a finished session is written
// to congratulate. A round that went badly needs its own voice, and it is a
// short one.
// ── Pi at the door ────────────────────────────────────────────────────────────
// Pi speaks when an answer lands right, when one lands wrong, and when a
// run ends. Without this, the one moment with no line is the moment the
// reader arrives, which is exactly when a room feels empty.
//
// Four pools, not one, because the line has to know something. Arriving
// with no history, arriving mid-chapter, arriving on a run aimed at the
// reader's own beliefs and arriving on a long run are four different
// situations, and a single friendly greeting across all four is the kind
// of filler this project keeps deleting.
const OPENERS = {
  first: [
    // "Nothing here goes on a record" was flatly untrue, and the site says
    // so itself: the Cross-Training card promises "every answer still lands
    // on its own chapter's rating, nothing here is off the record", and the
    // training card promises "none of this was set by you, it is read off
    // your answers". The first thing the coach said to a new reader
    // contradicted both. What is actually true is the reassuring part: a
    // wrong answer is read rather than marked.
    "Right. Nobody is timing this, and a wrong one is read rather than marked.",
    "First one of these. You are allowed to be wrong out loud in here.",
    "No warm-up. The first question is a real one.",
  ],
  beliefs: [
    "These are aimed at you specifically. I picked them off what you have been getting wrong.",
    "Six, and every one of them is pointed at something you have actually done.",
    "This run is not a sample. It is your own list, handed back.",
  ],
  long: [
    "Long one. Pace yourself and read the question twice.",
    "Settle in. This run has some distance in it.",
    "A long set. The ones in the middle are where people stop reading properly.",
  ],
  back: [
    "Back for more. Fine by me.",
    "Let us see what stuck.",
    "Same chair, new questions.",
    "Go on then.",
  ],
}
// The same lines in Italian, index for index (lang.js, L).
const OPENERS_IT = {
  first: [
    "Bene. Nessuno ti cronometra, e una risposta sbagliata qui viene letta, non segnata.",
    "La prima di queste. Qui dentro puoi sbagliare ad alta voce.",
    "Niente riscaldamento. La prima domanda è già una domanda vera.",
  ],
  beliefs: [
    "Queste sono mirate su di te. Le ho scelte in base a dove hai sbagliato finora.",
    "Sei, e ognuna punta a qualcosa che hai fatto davvero.",
    "Questo giro non è un campione. È la tua lista, che ti torna indietro.",
  ],
  long: [
    "Giro lungo. Prenditi il tuo ritmo e leggi la domanda due volte.",
    "Mettiti comodo. Questo giro ha un po' di strada da fare.",
    "Un giro lungo. È a metà che si smette di leggere con attenzione.",
  ],
  back: [
    "Di nuovo qui. Mi sta bene.",
    "Vediamo cosa è rimasto.",
    "Stessa sedia, domande nuove.",
    "Forza, allora.",
  ],
}

const RUNS_KEY = carryOver("delta_practice_runs_v1", "kaus_practice_runs_v1")

// ── What this run is actually about ──────────────────────────────────
// The situational opener above knows whether this is a first run or a long
// one, which is about the reader. It knows nothing about the subject, so
// every chapter opened with the same four or five sentences and the reader
// walked into sixteen questions with no idea what they were being asked to
// do. These lines say what the chapter's questions are really testing, in
// the chapter's own terms, which is also a last chance to say: this is not
// an arithmetic test. One per chapter, keyed 1:1 with the module list.
const CHAPTER_OPEN = {
  1:  "Everything here comes back to two questions: where does the curve cross, and which way does it open. Answer those two and a parabola has nothing left to hide. A question that feels like arithmetic usually means one of them got skipped.",
  2:  "None of these are calculations. Each one asks the same thing in a different coat: where does this expression fall on the side you want, and how do you know before you plot a single point.",
  3:  "Two equations in the same room already know something neither of them knows alone. The work below is spotting which of the two is cheaper to lean on.",
  4:  "A root and a factor are one fact written twice, which is the quiet joke at the centre of this chapter. Most of the work is noticing which of the two you have been handed.",
  5:  "Reading a function rather than evaluating it: what it will take, what it hands back, and what it flatly refuses to do.",
  6:  "The number of a term matters far less than the rule that made it. Find the rule and the arithmetic looks after itself, all the way out to the millionth term.",
  7:  "A limit is not a value you reach, it is the value everything nearby agrees on. Two thousand years of argument sit behind that sentence, and almost every slip here is a reach.",
  8:  "The circle is the whole subject. When an identity looks like something to memorise, go and find where it lives on the circle instead: it is always there, and once you have found it you stop needing to remember it.",
  9:  "Every shape here is an equation and every equation is a shape, which is one of the best ideas anybody has ever had. The work is picking which of the two is easier to argue with.",
  10: "A logarithm is a question, not an operation: what power does this. Read every one of these that way and the rules stop needing to be remembered.",
  11: "Counting fails in exactly two places: something counted twice, or something counted that was never there. Every question below is one of those two in a disguise.",
  12: "The hard part is never the fraction. It is deciding what the whole is, so name it out loud before anything else.",
  13: "A complex number is a turn and a length. When one of these looks like algebra, try reading it as a movement and watch the difficulty drain out of it.",
  14: "Nothing here is measured. Every answer has to come out of something already proved, and that restriction is two and a half thousand years old.",
  15: "Whole numbers only, and that restriction is the tool. What a number cannot be is usually the quickest route to what it is.",
  16: "One question asked at different speeds: what a pound later is worth now. Every formula in this chapter is that sentence with the dates filled in.",
  17: "A curve here is a journey and not a shape. When you are stuck, stop looking at the picture and ask what the point is doing at that moment.",
  18: "Direction does most of the work. Before computing anything, ask which way the thing is pointing, and half of these answer themselves.",
  19: "No answer here is worth anything without its reason. The reason is the answer, and that is the oldest rule in the subject.",
  20: "These reward noticing rather than grinding. If you find yourself calculating a lot, there is a shortcut you have not spotted yet, and it is usually one line long.",
  21: "A derivative is a rate. Everything that moves is secretly doing this, and the rules are bookkeeping on top of that one idea.",
  22: "Adding up endlessly many endlessly small things, which has no business working and does. Keep asking what is being accumulated and the technique follows.",
}
// A mixed run belongs to no chapter, so it gets the one line that is true of
// all of them.
const MIXED_OPEN = "These come from several chapters at once, which is the point: the first job on every question is working out what kind of question it is."
// AND A CROSS RUN DOES NOT GET IT, BECAUSE IT HAS ALREADY BEEN SAID.
// Every one of the three CROSS_OPENERS says exactly this ("nothing here
// tells you which chapter a question came from, that is the exercise"),
// so a mixed run opened with the same fact twice, in two sizes, for twelve
// lines of phone before the first question. The belief run keeps it: its
// own opener is about where the questions came from, which is a different
// thing from what they are made of.
// ── AND A MATCH SAYS THE RULES OUT LOUD, ONCE, BEFORE THE FIRST QUESTION ───
// A reader who has only ever played practice runs arrives expecting three
// lives, two hints and a coach after every answer, and none of those are
// here. Finding that out by answering wrongly and being told nothing is the
// one way this screen could feel like a trick. So it is stated plainly, and
// the last sentence is the important one: the whole review is still coming.
const MATCH_OPEN = "Ten questions, no hints, no lives, and I will not tell you how you are doing until the end. Everything I would have said after each answer is still coming, all at once, when the ten are done."
const CHAPTER_OPEN_IT = {
  1:  "Qui tutto torna a due domande: dove la curva taglia l'asse, e da che parte si apre. Rispondi a queste due e a una parabola non resta niente da nascondere. Una domanda che sembra aritmetica di solito vuol dire che una delle due è stata saltata.",
  2:  "Nessuna di queste è un calcolo. Ognuna chiede la stessa cosa con un vestito diverso: dove cade questa espressione dal lato che vuoi, e come lo sai prima di disegnare un solo punto.",
  3:  "Due equazioni nella stessa stanza sanno già qualcosa che nessuna delle due sa da sola. Il lavoro qui sotto è capire su quale delle due conviene appoggiarsi.",
  4:  "Una radice e un fattore sono lo stesso fatto scritto due volte, ed è lo scherzo silenzioso al centro di questo capitolo. Quasi tutto il lavoro è accorgersi quale dei due ti è stato dato.",
  5:  "Leggere una funzione invece di calcolarla: cosa accetta, cosa restituisce, e cosa si rifiuta del tutto di fare.",
  6:  "La posizione di un termine conta molto meno della regola che l'ha prodotto. Trova la regola e l'aritmetica si sistema da sola, fino al milionesimo termine.",
  7:  "Un limite non è un valore che raggiungi, è il valore su cui tutto quello che sta vicino è d'accordo. Dietro questa frase ci sono duemila anni di discussioni, e quasi ogni errore qui nasce dal volerlo raggiungere.",
  8:  "La circonferenza è tutta la materia. Quando un'identità sembra qualcosa da imparare a memoria, vai a cercare dove vive sulla circonferenza: c'è sempre, e una volta trovata non hai più bisogno di ricordarla.",
  9:  "Ogni figura qui è un'equazione e ogni equazione è una figura, ed è una delle idee migliori che qualcuno abbia mai avuto. Il lavoro è scegliere con quale delle due è più facile ragionare.",
  10: "Un logaritmo è una domanda, non un'operazione: a quale potenza. Leggile tutte così e le regole smettono di dover essere ricordate.",
  11: "Contare sbaglia in due punti soltanto: qualcosa contato due volte, o qualcosa contato che non c'era. Ogni domanda qui sotto è una di queste due, travestita.",
  12: "La parte difficile non è mai la frazione. È decidere qual è il tutto, quindi dillo ad alta voce prima di ogni altra cosa.",
  13: "Un numero complesso è una rotazione e una lunghezza. Quando uno di questi sembra algebra, prova a leggerlo come un movimento e guarda la difficoltà sparire.",
  14: "Qui non si misura niente. Ogni risposta deve venire da qualcosa già dimostrato, e questa regola ha duemilacinquecento anni.",
  15: "Solo numeri interi, e proprio questa restrizione è lo strumento. Quello che un numero non può essere è di solito la via più rapida per capire cosa è.",
  16: "Una sola domanda posta a velocità diverse: quanto vale oggi un euro che arriva domani. Ogni formula di questo capitolo è quella frase con le date inserite.",
  17: "Qui una curva è un viaggio, non una forma. Quando sei bloccato, smetti di guardare il disegno e chiediti cosa sta facendo il punto in quel momento.",
  18: "La direzione fa quasi tutto il lavoro. Prima di calcolare qualsiasi cosa, chiediti dove punta, e metà di queste si risolvono da sole.",
  19: "Qui nessuna risposta vale qualcosa senza la sua ragione. La ragione è la risposta, ed è la regola più antica della materia.",
  20: "Queste premiano chi nota, non chi macina conti. Se ti ritrovi a calcolare molto, c'è una scorciatoia che non hai ancora visto, e di solito è lunga una riga.",
  21: "Una derivata è un tasso di variazione. Tutto quello che si muove lo fa in segreto, e le regole sono contabilità sopra quest'unica idea.",
  22: "Sommare infinite cose infinitamente piccole, che non avrebbe alcun diritto di funzionare e invece funziona. Continua a chiederti cosa si sta accumulando e la tecnica viene da sé.",
}
const OPEN_IT = {
  mixed: "Queste vengono da più capitoli insieme, ed è proprio questo il punto: il primo compito, su ogni domanda, è capire che tipo di domanda è.",
  match: "Dieci domande, niente suggerimenti, niente vite, e non ti dirò come stai andando fino alla fine. Tutto quello che ti avrei detto dopo ogni risposta arriva comunque, tutto insieme, quando le dieci sono finite.",
}
function chapterOpenerFor(moduleN, kind) {
  if (kind === "match") return L(MATCH_OPEN, OPEN_IT.match)
  if (kind === "cross") return null
  if (moduleN == null) return L(MIXED_OPEN, OPEN_IT.mixed)
  return CHAPTER_OPEN[moduleN] ? L(CHAPTER_OPEN[moduleN], CHAPTER_OPEN_IT[moduleN]) : null
}


function openerFor(n, moduleN, kind) {
  let seen = 0
  try { seen = Number(localStorage.getItem(RUNS_KEY) || 0) } catch {}
  try { localStorage.setItem(RUNS_KEY, String(seen + 1)) } catch {}
  // A match's own greeting, and it does not depend on how many runs the
  // reader has had: the first sentence of a match is always the same because
  // the rules of a match are always the same. MATCH_OPEN carries them, and
  // this is the line above it, so it is short on purpose.
  if (kind === "match") {
    const i = Math.floor(Math.random() * MATCH_OPENERS.length)
    return L(MATCH_OPENERS[i], MATCH_OPENERS_IT[i])
  }
  const key = seen === 0 ? "first"
    : kind === "cross" ? "cross"
    : moduleN == null ? "beliefs"
    : n >= 12 ? "long"
    : "back"
  const pool = key === "cross" ? CROSS_OPENERS : OPENERS[key]
  const poolIt = key === "cross" ? CROSS_OPENERS_IT : OPENERS_IT[key]
  const i = Math.floor(Math.random() * pool.length)
  return L(pool[i], poolIt[i])
}

// CROSS-TRAINING HAD NO LINES OF ITS OWN AND BORROWED THE BELIEF RUN'S.
// `moduleN` is null for both, so from the second run onwards a mixed
// session opened with "These are aimed at you specifically, I picked them
// off what you have been getting wrong", which describes a different thing
// entirely. A mixed run has its own fact to state, and it is the whole
// point of the section: nothing above the question says which tool it wants.
// AND THEN ALL THREE OF THEM SAID IT. The note above is right that a mixed
// run has its own fact to state, and the first version stated it three
// times: no labels, work out what kind it is, decide which tool it needs.
// Three lines, one sentence. A mixed run has three separate things true of
// it, so each line now carries one: what is hidden, what that costs, and
// what a chapter was quietly doing for you all along.
// Three ways of saying the same thing: you asked for this, and that is the
// difference between a match and a test. Nothing here wishes the reader luck
// or tells them to relax, which would both suggest there is something to be
// nervous about.
const MATCH_OPENERS = [
  "You asked to be put on. Here it is.",
  "Right. This is the one that counts.",
  "You trained for this one, so let us see it.",
]
const CROSS_OPENERS = [
  "Nothing here tells you which chapter a question came from. That is the exercise.",
  "Every one of these would be easy in the room it came from.",
  "In a chapter you are handed the method along with the question. Not in here.",
]
const MATCH_OPENERS_IT = [
  "Hai chiesto di scendere in campo. Eccoci.",
  "Bene. Questa è quella che conta.",
  "Ti sei allenato per questa, quindi vediamola.",
]
const CROSS_OPENERS_IT = [
  "Qui niente ti dice da quale capitolo viene una domanda. È questo l'esercizio.",
  "Ognuna di queste sarebbe facile nella stanza da cui viene.",
  "In un capitolo ti danno il metodo insieme alla domanda. Qui no.",
]

// MIXED_ROUND IS DRAWN AT RANDOM ANYWHERE FROM 34% TO 69%, so a line in it
// cannot name a ratio. "Half and half. The half you missed is the half with
// something in it." was true at 50% and false across most of a thirty-five
// point band: it landed on a 5-of-8 run and told the reader they had got half.
// Same fault the chapter praise pools had in r404, on the one screen every
// session ends on. The replacement says what holds anywhere in the band.
const MIXED_ROUND = [
  "Some landed, some did not. That is what practice looks like from the inside.",
  "Enough landed to show the method is in there, and the misses show where it is not yet.",
  "A mixed round, which is where the work is. A clean one teaches you nothing you did not already have.",
]
const ROUGH_ROUND = [
  "That one bit. The explanations are the part that pays, and you read every one of them.",
  "Rough round, and none of it is lost: the misses are what the next one gets built out of.",
  "Not the run you wanted. Run it again soon, while the explanations are still fresh.",
]
const MIXED_ROUND_IT = [
  "Alcune sono andate, altre no. È così che sembra l'allenamento visto da dentro.",
  "Ne sono andate abbastanza da mostrare che il metodo c'è, e gli errori mostrano dove ancora manca.",
  "Un giro misto, ed è lì che c'è il lavoro. Uno perfetto non ti insegna niente che non avessi già.",
]
const ROUGH_ROUND_IT = [
  "Questo giro è stato tosto. Le spiegazioni sono la parte che ripaga, e le hai lette tutte.",
  "Giro duro, e non è perso niente: gli errori sono il materiale con cui si costruisce il prossimo.",
  "Non il giro che volevi. Rifallo presto, finché le spiegazioni sono ancora fresche.",
]
let _lastPick = null
function pick(pool, poolIt) {
  let i, v, n = 0
  do { i = Math.floor(Math.random() * pool.length); v = pool[i]; n++ } while (v === _lastPick && n < 6)
  _lastPick = v
  return L(v, poolIt && poolIt[i])
}

function CompletionScreen({ score, total, dark, onDone, onRetry = null, ratingEvents = [], timeEvents = [], newAchievements = [], pointsEvent = null, doneLabel = L("Back to the chapter", "Torna al capitolo"), beliefEvents = [], earnedPoints = [], onKeepIdeas = null, stoppedEarly = false, ofTotal = 0, bestWin = null, boss = null, odds = null, matchResult = null, review = null }) {
  // The sentences outlive the session that produced them. Written once, on
  // the frame this screen first appears, so leaving by any route (the
  // button, the back arrow, closing the tab) still keeps them.
  useEffect(() => { onKeepIdeas && onKeepIdeas() }, [])
  // ── THE RESULT STARTS AT THE TOP OF THE RESULT ───────────────────────────
  // Nothing in this file ever reset the scroll, so a run that ended on the
  // sixteenth question ended with the reader still parked wherever that
  // question had put them: measured on a phone, the chapter header was
  // thirty-six pixels above the viewport and the first line of the result
  // began a hundred and seventy-one pixels down, under a band of nothing.
  // scrollPageToTop is this project's single scroll authority and is built
  // for exactly this case: it holds the top while the page is still growing
  // and lets go once the height has settled, which matters here because a
  // match review is seven thousand pixels that arrive in pieces.
  useEffect(() => { try { scrollPageToTop() } catch {} }, [])
  // How the run went, as one of four words. The score itself is the
  // reader's; whether runs are being finished at all is the site's problem.
  useEffect(() => { track("practice_finished", { band: bandFor(score, total) }) }, [])
  const pal   = P(dark)
  const pct   = Math.round(score / total * 100)
  const { levelUp } = useSounds()

  const tierUps = ratingEvents.filter(e => e.tierChanged)
  const personalBests = ratingEvents.filter(e => e.isPersonalBest && !e.tierChanged)
  const rankedUp = pointsEvent?.rankedUp
  // An upset is news too: a run can take a question it was not expected to
  // take and change no tier and set no personal best, and that run used to
  // end with nothing said about the one thing in it worth saying.
  const upset = bestWin && bestWin.expected <= 0.42 ? bestWin : null
  // The underdog record is worth printing only when there was a run's worth
  // of it. One question rated above you is a question, not a record.
  const under = odds && odds.under >= 2 ? odds : null
  // A QUICKEST YET IS A RESULT AND BELONGS ON THIS SCREEN. The rating says
  // whether the reader can do a thing; a time says whether they own it, and
  // beating their own best on a skill is the one of the two that an athlete
  // would tell somebody about. Only skills that already HAD a time to beat
  // reach this list, so the first clean answer on a skill never announces
  // itself as a record. At most three, newest first, for the same reason the
  // lists above are capped: a screen that lists eight records is a screen
  // nobody reads to the end.
  const quickest = timeEvents.slice(-3).reverse()
  // ── THE SPLITS OF A FIXTURE ─────────────────────────────────────────────
  // The clock ran on every question and the end screen had the total and
  // nothing else, which is a race time with the splits thrown away. The
  // longest one is named because it is the only one that tells the reader
  // something they did not already know: where the ten minutes went.
  // Nothing is scolded for being long. A question that took two minutes and
  // came out right is the best-spent two minutes in the run, and the line
  // under the splits says so in those words.
  const splits = (Array.isArray(review) ? review : []).filter(r => typeof r.ms === "number" && r.ms > 0)
  // AND IT IS ONLY NAMED WHEN THERE IS SOMETHING TO NAME. Every set of ten
  // numbers has a largest one, and saying "the longest was 2.7s" about a run
  // where every question took between two and three seconds is a sentence
  // that sounds like a finding and is arithmetic. Seen on a screenshot of a
  // run answered quickly, where it read as a reproach for nothing.
  // So it has to stand out twice over: at least double the middle of the
  // run, and long enough in absolute terms that the reader would remember
  // sitting there. Below either bar the splits stay in the margin, where a
  // reader can find them, and nothing is said about them.
  const LONGEST_OVER_MEDIAN = 2
  const LONGEST_AT_LEAST_MS = 20000
  const longest = (() => {
    if (splits.length < 4) return null
    const sorted = splits.map(r => r.ms).sort((a, b) => a - b)
    const mid = sorted.length % 2
      ? sorted[(sorted.length - 1) / 2]
      : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
    const top = splits.reduce((a, b) => (b.ms > a.ms ? b : a))
    if (top.ms < LONGEST_AT_LEAST_MS) return null
    if (mid > 0 && top.ms < mid * LONGEST_OVER_MEDIAN) return null
    return top
  })()
  const hasMilestones = tierUps.length > 0 || personalBests.length > 0 || quickest.length > 0 || newAchievements.length > 0 || rankedUp || !!upset || !!boss

  useEffect(() => {
    if (pct >= 70 || hasMilestones) {
      try { levelUp() } catch (e) { console.warn("levelUp sound failed:", e) }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <motion.div initial={{ opacity:0, scale:0.95 }} animate={{ opacity:1, scale:1 }}
      transition={{ type:"spring", stiffness:80 }}
      // FOUR REM AT THE TOP AND TWO AT THE SIDES WERE DESKTOP NUMBERS. On a
      // phone that is fifty-six pixels of nothing above a result the reader
      // has just earned, and a side gutter of twenty-eight where the rest of
      // this site uses sixteen. Nobody saw the top band until the screen
      // started scrolling itself to the top. Both clamp now: a laptop keeps
      // what it had, a phone gets the air of a phone.
      style={{ textAlign:"center",
               padding:"clamp(1.4rem, 4vw, 4rem) clamp(16px, 4vw, 2rem)",
               maxWidth:480, margin:"0 auto" }}>

      {/* THE ONE PLACE A LOST RUN HAS TO BE ADMITTED. Every screen below
          this line reports what the session taught Kaus, and in a private
          window or a browser out of room none of it was written: the
          ratings, the beliefs and the chapter's progress were all computed
          and then dropped. Saying so here is the difference between a site
          that is honest about its one storage arrangement and one that
          congratulates a reader on a record it did not keep. It appears
          only when a write has actually failed. */}
      {storageTrouble() && (
        <div style={{ textAlign:"left", marginBottom:"1.6rem", borderLeft:`4px solid ${pal.warm}`,
                      paddingLeft:"1rem", fontSize:"1.08rem", color:pal.ink, lineHeight:1.65 }}>
          {L(<><strong>This browser would not save it.</strong> The run was graded, but nothing from
          it was written down: this happens in a private window and when a browser is out of
          room. Your record is in the training ground, under “Moving to another machine”, where
          you can take a copy of whatever is still there.</>,
          <><strong>Questo browser non l'ha salvato.</strong> Il giro è stato valutato, ma niente
          è stato scritto: succede in una finestra privata e quando il browser ha finito lo
          spazio. Il tuo registro è nel campo di allenamento, sotto “Passare a un altro dispositivo”,
          dove puoi fare una copia di quello che c'è ancora.</>)}
        </div>
      )}

      {/* The reaction reads the score. Without that, a 0/3 round ends with
          Pi mid-celebration under a banner reading NAILED IT, which is the
          emptiest kind of coach line there is and worse than saying
          nothing, because it proves nobody is reading. Not punishing
          either: a bad round is where the explanations do their work, and
          the line says so. */}
      <div style={{ display:"flex", justifyContent:"center", marginBottom:"1rem" }}>
        <Coach mood={pct >= 70 ? "celebrate" : pct >= 34 ? "idle" : "thinking"}
               dark={dark} size={110}
               message={pct === 100 ? getMsg("celebrate")
                      : pct >= 70  ? getMsg("levelUp")
                      : pct >= 34  ? pick(MIXED_ROUND, MIXED_ROUND_IT)
                                   : pick(ROUGH_ROUND, ROUGH_ROUND_IT)}/>
      </div>
      <h2 style={{ fontFamily:"'Fraunces',serif", fontSize:"2rem", fontWeight:400,
                   color:pal.ink, marginBottom:"0.5rem" }}>
        {/* A MATCH IS REPORTED AS A RESULT AND NOT AS A MARK. The three lines
            the training run uses are about what the run taught, which is the
            right thing to say about training and the wrong thing to say
            about a fixture: a result is a result, and the reader is the one
            who decides what to make of it. sayHow is in matches.js with the
            four words it can say, and none of them is a pass or a fail. */}
        {matchResult ? sayHow(matchResult)
          : pct===100 ? L("Nothing got past you.", "Non ti è sfuggito niente.") : pct>=70 ? L("That held up.", "Ha tenuto.") : L("This is the kind that teaches.", "Questo è il tipo di giro che insegna.")}
      </h2>
      {/* ── THE SCORELINE ─────────────────────────────────────────────────
          Read as a scoreline, "7 of 10", and never as a percentage: seventy
          per cent is a mark on a test, seven of ten is a result. The clock
          sits beside it because a result with a time on it is a result, and
          one without is half of one. It was never on screen during the
          match and it is not a target now. */}
      {matchResult && (
        <motion.div initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }}
          style={{ margin:"0 auto 1.4rem", maxWidth:420 }}>
          {/* "7 of 10" WITH REAL SPACES IN IT. The three parts were adjacent
              inline elements with the gap drawn by a margin, which looks
              right and reads wrong: there is no whitespace between them in
              the document, so a screen reader announces the headline result
              of a match as "sevenof10". The margin still does the spacing
              for the eye; the two spaces are there for everybody who is
              being read to. */}
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"3rem", fontWeight:800,
                        color:pal.ink, lineHeight:1 }}>
            {matchResult.score}{" "}
            <span style={{ color:pal.ink2, fontSize:"1.6rem",
              fontWeight:700, margin:"0 0.15rem" }}>of</span>{" "}
            {matchResult.total}
          </div>
          {/* ── AND WHAT THE TEN WERE WORTH ──────────────────────────────
              The line that turns a scoreline into a result. Every question
              carried odds before it was asked, and summed they are what the
              reader was expected to take; the margin between that and what
              they did take is the only reading of an afternoon that means
              the same thing to a beginner and to somebody three months in.
              It is printed as "5.4 of 10", with the decimal, because it IS
              a fraction: rounding it to five would be claiming a precision
              the sum of ten probabilities does not have, and hiding the one
              detail that shows it was computed rather than chosen. */}
          {typeof matchResult.exp === "number" && (
            <div style={{ marginTop:"0.7rem" }}>
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"1rem",
                            fontWeight:700, color:pal.ink2 }}>
                {L(<>the odds gave you {matchResult.exp.toFixed(1)} of {matchResult.total}</>, <>le probabilità ti davano {matchResult.exp.toFixed(1)} su {matchResult.total}</>)}
              </div>
              <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.12rem",
                            color:pal.ink, marginTop:"0.2rem", lineHeight:1.4 }}>
                {sayMargin(matchResult)}
              </div>
            </div>
          )}
          {matchResult.ms != null && (
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"1rem", fontWeight:700,
                          color:pal.ink2, marginTop:"0.5rem" }}>
              {sayMs(matchResult.ms)} {L("on the clock", "di tempo")}
            </div>
          )}
          {matchResult.unsaved && (
            <div style={{ fontSize:"0.98rem", color:pal.ink2, marginTop:"0.5rem", lineHeight:1.5 }}>
              {L("This browser would not keep the result, so it is not in your record.", "Questo browser non ha tenuto il risultato, quindi non è nel tuo registro.")}
            </div>
          )}
        </motion.div>
      )}
      {/* A RUN THAT ENDED ON THE LIVES HAS TO SAY SO. The chapter promises
          sixteen questions and three lives, and a reader who loses the three
          early saw a summary headed "2/5" with nothing anywhere explaining
          where the other eleven went. Five is what they answered, so the
          score is right; what was missing is the sentence that makes it make
          sense. It is also the reader this whole project is built for, the
          one holding something that keeps costing them the same answer, so
          the line says where the run stopped and that the rest is still
          there, and it does not scold. */}
      {stoppedEarly && ofTotal > total && (
        <div style={{ fontSize:"1.08rem", color:pal.ink2, lineHeight:1.6,
                      maxWidth:"34rem", margin:"0 auto 1.3rem" }}>
          {L(<>The three lives ran out at question {total} of {ofTotal}. The rest of the
          set is still there, and the run below is what it found out in the meantime.</>,
          <>Le tre vite sono finite alla domanda {total} di {ofTotal}. Il resto della
          serie è ancora lì, e qui sotto c'è quello che il giro ha scoperto nel frattempo.</>)}
        </div>
      )}
      {/* ── THE CAUSE COMES BEFORE THE SCORE ──────────────────────────────
          These two blocks, what the reader understood and what the session
          found out about how they think, used to be the LAST things on this
          screen, under the score, under the accuracy, under the rating
          delta and under the achievement badges. Read in order, a rough
          round went: a number, a percentage, a minus sign, two trophies,
          and only then the three named ideas the reader is actually
          holding. That is a scoreboard with the findings in the footnotes,
          and this project says, in its own words on the home page, that it
          does not grade the result, it goes and gets the cause. So the
          cause goes first. The numbers are still here, directly below, and
          they are still true; they are simply no longer the headline of a
          session whose whole purpose was to find out what you were
          thinking. */}
      {/* ── What was understood, not what was scored ──────────────────────────
          A session that ends with three numbers and a rating delta ends
          with what it DID to the model, which is not what the person came
          for. Every question in the bank already carries a `point`, the one
          sentence saying what the question is actually about, and that
          sentence otherwise appears once under the answer and is then gone.
          So the run ends with them collected. Nothing here is generated and
          nothing is congratulation: it is the set of claims this person was
          able to act on correctly in the last few minutes, in the order
          they met them, which is a better thing to leave with than a
          score. */}
      {earnedPoints.length > 0 && (
        <motion.div initial={{ opacity:0, y:12 }} animate={{ opacity:1, y:0 }}
          transition={{ delay:0.3 }}
          style={{ width:"100%", maxWidth:520, margin:"0 auto 1.6rem", textAlign:"left" }}>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.84rem)", fontWeight:800,
                        letterSpacing:"0.14em", textTransform:"uppercase", color:pal.ink2,
                        marginBottom:"0.6rem" }}>
            {earnedPoints.length === 1 ? L("The idea you got right", "L'idea che hai capito")
              : L(`The ${earnedPoints.length} ideas you got right`, `Le ${earnedPoints.length} idee che hai capito`)}
          </div>
          {earnedPoints.map((e, i) => (
            <div key={i} style={{ display:"flex", gap:"0.6rem", alignItems:"flex-start",
                                  borderLeft:`3px solid ${pal.sage}`, borderRadius:"0 8px 8px 0",
                                  background: dark ? "rgba(78,158,126,0.08)" : "rgba(45,90,78,0.05)",
                                  padding:"0.6rem 0.8rem", marginBottom:"0.4rem" }}>
              <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.8rem)", fontWeight:800,
                             color:pal.sage, flexShrink:0, lineHeight:1.6 }}>
                {String(i + 1).padStart(2, "0")}
              </span>
              <span style={{ fontFamily:"'Fraunces',serif", fontSize:"1rem", fontWeight:600,
                             color:pal.ink, lineHeight:1.5, minWidth:0 }}>
                {tPoint(e.point)}
              </span>
            </div>
          ))}
        </motion.div>
      )}

      {/* The belief model otherwise has nowhere to show itself except a
          page reached from one link named after something else, so in
          practice nobody meets it. This is the moment it means something:
          the answers are still in the reader's head, and what the model
          concluded from them can be checked against what they remember
          thinking. It renders only when the session had something to say,
          and it never grades: the claim in the reader's own voice, and the
          one line that breaks it. */}
      {(() => {
        const acted = []
        const past  = []
        for (const e of beliefEvents) {
          if (e.kind === "acted") { if (!acted.includes(e.id)) acted.push(e.id) }
          else if (!past.includes(e.id)) past.push(e.id)
        }
        // A clean answer only counts as news about a belief the reader is
        // actually holding. Getting past a trap that was never yours is not
        // an event, and saying so would be the kind of empty congratulation
        // this project keeps deleting.
        const cleared = past.filter(id => !acted.includes(id) && isHeld(id))
        if (!acted.length && !cleared.length) return null
        return (
          <motion.div initial={{ opacity:0, y:12 }} animate={{ opacity:1, y:0 }}
            transition={{ delay:0.35 }}
            style={{ width:"100%", maxWidth:520, margin:"0 auto 1.6rem", textAlign:"left" }}>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.84rem)", fontWeight:800,
                          letterSpacing:"0.14em", textTransform:"uppercase", color:pal.ink2,
                          marginBottom:"0.6rem" }}>
              {L("What this session told Kaus", "Cosa ha detto a Kaus questo giro")}
            </div>

            {acted.map(id => {
              const m = getMisconception(id)
              if (!m) return null
              return (
                <div key={`act-${id}`} style={{
                  background: dark ? "rgba(212,112,58,0.10)" : "rgba(200,96,42,0.06)",
                  borderTop: `1px solid ${pal.warm}55`, borderRight: `1px solid ${pal.warm}55`, borderBottom: `1px solid ${pal.warm}55`, borderLeft:`4px solid ${pal.warm}`,
                  borderRadius:10, padding:"0.8rem 0.95rem", marginBottom:"0.5rem" }}>
                  <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.12rem", fontWeight:700,
                                color:pal.ink, lineHeight:1.4, marginBottom:"0.3rem" }}>
                    {m.you}
                  </div>
                  <div style={{ fontSize:"1.02rem", color:pal.ink2, lineHeight:1.55 }}>
                    {m.but}
                  </div>
                </div>
              )
            })}

            {cleared.length > 0 && (
              <div style={{ fontSize:"1.02rem", color:pal.ink2, lineHeight:1.55,
                            marginTop: acted.length ? "0.6rem" : 0 }}>
                {cleared.length === 1
                  ? L("One answer went clean past a trap you are still holding.", "Una risposta ha superato senza errori una trappola in cui ancora credi.")
                  : L(`${cleared.length} ${cleared.length === 1 ? "answer" : "answers"} went clean past traps you are still holding.`, `${cleared.length} risposte hanno superato senza errori trappole in cui ancora credi.`)}
              </div>
            )}

            {/* IT WAS A SENTENCE WHERE A DOOR BELONGED. "The whole map is on
                your skills page" is true and a reader who has just been told
                which idea caught them cannot act on it: there was nothing to
                press, and the beliefs view is three taps away behind a link
                named after something else. Simone, on exactly this: the false
                beliefs and the reasoning behind them are the best thing here
                and the reader never even reaches them.
                So the line is the button, and it lands on the beliefs view
                itself rather than on the skills page's front door. The hash
                is built by routes.js, which is the only file in this project
                allowed to know what one looks like, and App.jsx turns it into
                a screen the same way it does for a pasted link. */}
            {acted.length > 0 && (
            <motion.button type="button"
              whileHover={{ y:-2 }} whileTap={{ y:0, scale:0.99 }}
              onClick={() => { try { window.location.hash = hashFor("skills", { skillsView:"beliefs" }) } catch {} }}
              style={{ marginTop:"0.9rem", width:"100%", minHeight:48, cursor:"pointer",
                       borderRadius:12, border:`1.5px solid ${pal.warm}66`,
                       background: dark ? "rgba(212,112,58,0.12)" : "rgba(200,96,42,0.08)",
                       color: pal.ink, fontFamily:"'Fraunces',serif", fontSize:"1.1rem",
                       fontWeight:700, letterSpacing:"-0.01em" }}>
              {acted.length === 1 ? L("Take this one apart", "Smontala") : L("Take these apart", "Smontale")} <span aria-hidden="true">&rarr;</span>
            </motion.button>
            )}
            {/* And when the only news is a trap gone clean past, there is
                nothing to take apart, so the old sentence stands. */}
            {acted.length === 0 && (
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", color:pal.ink2,
                            marginTop:"0.8rem", opacity:0.85 }}>
                {L("The whole map is on your skills page.", "La mappa completa è nella pagina delle abilità.")}
              </div>
            )}
            {/* AND THIS SITS UNDER THE DOOR, NOT OVER IT. The rules for
                closing a belief the slow way are five lines, and a reader
                who has just read which idea caught them and wants to go and
                take it apart should not have to read a paragraph about
                three-day waiting periods to find the way through. */}
            {/* The fast path, one line, and it belongs here rather than
                only on the map, because this is the moment a disagreement
                is actually felt. With only the slow path, a reader who has
                just been told they believe something and disagrees has
                nothing to do but wait three days. */}
            {/* The small paragraph about closing a belief the slow way, which
                sat here in grey under the door, is gone: Simone asked for the
                small print that nobody reads to go, and the repair file it
                leads to explains it where it matters. */}

          </motion.div>
        )
      })()}

      {/* ── THE WHOLE REVIEW, WHICH IS THE PROMISE THE MATCH MADE ─────────
          The opener says, in these words, that everything the coach would
          have said after each answer is still coming, all at once. This is
          that. A match with no review would be a scoreline, and a scoreline
          is the thing this project exists to be the opposite of.

          ALL TEN, IN ORDER, AND NOT ONLY THE MISSES. A reader who got seven
          wants to see the seven as well: a right answer that was a guess
          and a right answer that was known look identical from the inside,
          and the only way to tell them apart is to read the question again
          knowing it was right.

          The misses carry their explanation inline and the hits are one
          line each, which is what keeps this readable on a phone: ten
          expanded explanations is a page nobody reaches the end of, and
          most readers miss two or three. The belief, where the miss walked
          into a named one, is the same sentence the panel would have shown
          at the time, and it is already in the block above as well: there
          it is the finding, here it is beside the question that produced
          it, which is the one place a reader can check it against what
          they were actually thinking. */}
      {Array.isArray(review) && review.length > 0 && (
        <motion.div initial={{ opacity:0, y:12 }} animate={{ opacity:1, y:0 }}
          transition={{ delay:0.35 }}
          style={{ width:"100%", maxWidth:560, margin:"0 auto 1.6rem", textAlign:"left" }}>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.84rem)", fontWeight:800,
                        letterSpacing:"0.14em", textTransform:"uppercase", color:pal.ink2,
                        marginBottom:"0.7rem" }}>
            {L(<>The {review.length}, one by one</>, <>Le {review.length}, una per una</>)}
          </div>
          {/* WHERE THE TIME WENT, said once, above the list. The whole run
              carries a duration on the scoreline and a reader cannot do
              anything with a total: the question that took a quarter of the
              match is the one worth looking at again, and it is named here
              whether it came out right or wrong. A long question answered
              correctly is the best-spent stretch of the run, and the second
              half of this sentence says exactly that rather than leaving a
              number to be read as a reproach. */}
          {longest && (
            <p style={{ fontSize:"0.98rem", color:pal.ink2, lineHeight:1.6,
                        margin:"-0.2rem 0 0.7rem" }}>
              {L(<>The longest of the {review.length} was {sayMs(longest.ms)}, and it came
              out {longest.correct ? "right" : "wrong"}.</>, <>La più lunga delle {review.length} è stata di {sayMs(longest.ms)}, ed è
              venuta {longest.correct ? "giusta" : "sbagliata"}.</>)}{" "}
              {longest.correct
                ? L("Time spent on a question you then get right is the best-spent time in a run.", "Il tempo speso su una domanda che poi azzecchi è il tempo speso meglio in un giro.")
                : L("That is the one to look at again below, not because it was slow but because it was both.", "È quella da riguardare qui sotto, non perché sia stata lenta ma perché è stata entrambe le cose.")}
            </p>
          )}
          {review.map((r, i) => (
            <div key={`rv${i}`} style={{
              display:"flex", gap:"0.7rem", alignItems:"flex-start",
              borderLeft:`3px solid ${r.correct ? pal.sage : pal.warm}`,
              borderRadius:"0 8px 8px 0",
              background: r.correct
                ? (dark ? "rgba(95,169,138,0.07)" : "rgba(45,90,78,0.04)")
                : (dark ? "rgba(212,112,58,0.10)" : "rgba(200,96,42,0.06)"),
              padding:"0.7rem 0.9rem", marginBottom:"0.45rem" }}>
              {/* The number, the verdict and the split, in one column down
                  the left, which is how a results sheet is read: you run
                  your eye down the margin and stop where something is
                  interesting. The verdict is a glyph AND a colour, never a
                  colour alone. */}
              <span aria-hidden="true" style={{ fontFamily:"'DM Mono',monospace",
                fontSize:"0.95rem", fontWeight:800, flexShrink:0, lineHeight:1.5,
                display:"flex", flexDirection:"column", alignItems:"center", gap:"0.1rem",
                color: r.correct ? textSafe(pal.sage, dark) : textSafe(pal.warm, dark) }}>
                <span>{i + 1}{r.correct ? " ✓" : " ✗"}</span>
                {typeof r.ms === "number" && r.ms > 0 && (
                  <span style={{ fontSize:"max(12.4px, 0.76rem)", fontWeight:700, color:pal.ink2,
                                 whiteSpace:"nowrap" }}>{sayMs(r.ms)}</span>
                )}
              </span>
              <div style={{ minWidth:0 }}>
                {/* The question is read as a question and not as a heading,
                    so it keeps the serif the questions themselves wear. */}
                <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.02rem",
                              fontWeight:600, color:pal.ink, lineHeight:1.45 }}>
                  {tQText(r.q)}
                </div>
                {!r.correct && (
                  <>
                    {/* WHAT THEY CHOSE, BESIDE WHAT IT WAS. Neither on its
                        own is any use half an hour after the fact: the
                        answer alone leaves the reader guessing at what they
                        pressed, and the pick alone does not say what the
                        right one was. */}
                    <div style={{ fontSize:"0.95rem", color:pal.ink2, lineHeight:1.55,
                                  marginTop:"0.35rem" }}>
                      {r.chose != null && <>{L("You said", "Hai detto")} <strong style={{ color:textSafe(pal.warm, dark) }}>{tOptOf(r.q, r.chose)}</strong>. </>}
                      {r.was != null && <>{L("It was", "Era")} <strong style={{ color:textSafe(pal.sage, dark) }}>{tOptOf(r.q, r.was)}</strong>.</>}
                    </div>
                    {r.explanation && (
                      <div style={{ fontSize:"1rem", color:pal.ink, lineHeight:1.6,
                                    marginTop:"0.4rem" }}>
                        {/* THROUGH RichText, NOT AS PLAIN CHILDREN. The bank
                            writes emphasis as <strong>…</strong> inside its
                            explanation strings, and the verdict panel has
                            always run them through a parser that recognises
                            exactly that pair and nothing else. This block
                            printed them raw, so the review of a fixture
                            showed "<strong>3</strong>" on the page, in full,
                            as text. Found on a screenshot. */}
                        <RichText>{tFieldOf(r.q, "explanation", r.explanation)}</RichText>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
        </motion.div>
      )}

      {/* SCORE / ACCURACY / RATING, three across, and the three words are
          the whole point of the strip. At 320px the strip has 216px to give
          and ACCURACY alone needs 79 of a tile's 72, so the word was being
          clipped by the strip's own overflow:hidden. The type floor says the
          label cannot shrink to fit, so below 400px the three tiles stack
          instead, each the full width of the strip, and the divider turns
          from a right border into a bottom one. See index.css. */}
      <div className="kaus-scoretiles"
           style={{ display:"flex", gap:0, justifyContent:"center",
                    border:`1.5px solid ${pal.warmT}33`, borderRadius:18, overflow:"hidden",
                    background:`linear-gradient(150deg, ${pal.warmT}14 0%, ${pal.card} 70%)`,
                    boxShadow:`0 10px 26px ${pal.warmT}14`,
                    maxWidth:460, margin:"1.6rem auto" }}>
        {(() => {
          // Score and Accuracy describe the session itself; Rating is the
          // one number that carries forward, the same live overall Elo
          // rating that determines rank (see useSkillRating.js). Like a
          // real chess rating it can go down on a rough session rather than
          // ever-climbing, so the change is shown with an explicit sign and
          // a small dip never reads as a rendering bug.
          //
          // THE NUMBER IS THE RATING AND THE CHANGE IS THE LABEL, which is
          // the way round it should always have been. The tile used to show
          // the CHANGE under the word "Rating", so a session that moved two
          // skills up and three down printed a large "0" over the word
          // RATING, directly above two cards reading "personal best, 1000 →
          // 1023" and "1023 → 1044". Both were true, the overall barely
          // moved while one skill climbed, and a reader can only read them
          // as the screen contradicting itself. Now the tile says what the
          // rating IS, in the same units as the cards under it, and the
          // label carries what the session did to it.
          const delta = pointsEvent?.delta ?? 0
          const now = pointsEvent?.ratingAfter
          const sign = delta > 0 ? `+${delta}` : delta < 0 ? `\u2212${Math.abs(delta)}` : ""
          const tiles = [{l:L("Score", "Punteggio"),v:`${score}/${total}`},{l:L("Accuracy", "Precisione"),v:`${pct}%`}]
          tiles.push(Number.isFinite(now)
            ? { l: sign ? `${"Rating"} ${sign}` : "Rating", v: `${now}` }
            : { l: "Rating", v: `${delta > 0 ? "+" : ""}${delta}` })
          return tiles
        })().map(({l,v},i,arr)=>(
          <div key={l} style={{ flex:1, padding:"1.15rem 0.8rem",
                                borderRight:i<arr.length-1?`1px solid ${pal.warmT}26`:"none",
                                textAlign:"center" }}>
            <div style={{ fontFamily:"'Fraunces',serif", fontSize:"clamp(1.9rem,6.4vw,2.3rem)",
                          fontWeight:600, color:pal.warmT, lineHeight:1,
                          fontVariantNumeric:"tabular-nums" }}>{v}</div>
            {/* These three words name the three numbers on the whole summary
                screen, and they were set at 0.48rem, under eight pixels,
                which is smaller than anything else the reader is given. A
                label for a number nobody can read is not a label. */}
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.84rem)",
                          color:pal.ink2, textTransform:"uppercase",
                          letterSpacing:"0.14em", marginTop:"0.3rem" }}>{l}</div>
          </div>
        ))}
      </div>

      {/* Milestones: the moments that make a session memorable rather than
          just a percentage. This is the closest thing here to a personal
          record in a weight room, a number never hit before. */}
      {hasMilestones && (
        <motion.div initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }}
          transition={{ delay:0.3 }}
          style={{ maxWidth:460, margin:"0 auto 1.6rem", textAlign:"left" }}>
          {rankedUp && (
            <div style={{
              display:"flex", alignItems:"center", gap:"0.7rem",
              background: dark ? "#20140a" : "#fff3e6",
              border:`1.5px solid ${pointsEvent.rank.color}`, borderRadius:14,
              padding:"0.95rem 1.1rem", marginBottom:"0.6rem" }}>
              <span style={{ fontSize:"1.75rem", flexShrink:0 }}>{pointsEvent.rank.icon}</span>
              <div>
                <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.1rem", color:pal.ink, fontWeight:700, lineHeight:1.3 }}>
                  {L("New rank", "Nuovo grado")}: {pointsEvent.rankAfter}
                </div>
                <div style={{ fontSize:"1.02rem", color:pal.ink2, lineHeight:1.5, marginTop:"0.15rem" }}>{L(pointsEvent.rank.blurb, RANK_BLURB_IT[pointsEvent.rank.name])}</div>
              </div>
            </div>
          )}
          {tierUps.map((e,i) => (
            <div key={`tier-${i}`} style={{
              display:"flex", alignItems:"center", gap:"0.7rem",
              background: dark ? "#2b2410" : "#fdf6e3",
              border:`1px solid ${pal.sand}`, borderRadius:14,
              padding:"0.95rem 1.1rem", marginBottom:"0.6rem" }}>
              <span style={{ fontSize:"1.75rem", flexShrink:0 }}>🎖️</span>
              <div>
                <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.1rem", fontWeight:700, color:pal.ink, lineHeight:1.3 }}>
                  {skillLabel(e.skill)}: {e.tierBefore} → {e.tierAfter}
                </div>
                <div style={{ fontSize:"1.02rem", color:pal.ink2, lineHeight:1.5, marginTop:"0.15rem" }}>{L("Tier up: new ground.", "Livello su: terreno nuovo.")}</div>
              </div>
            </div>
          ))}
          {personalBests.map((e,i) => (
            <div key={`pb-${i}`} style={{
              display:"flex", alignItems:"center", gap:"0.7rem",
              background: dark ? "#0d2b1f" : "#e8f5ef",
              border:`1px solid ${pal.sage}`, borderRadius:14,
              padding:"0.95rem 1.1rem", marginBottom:"0.6rem" }}>
              <span style={{ fontSize:"1.75rem", flexShrink:0 }}>📈</span>
              <div>
                <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.1rem", fontWeight:700, color:pal.ink, lineHeight:1.3 }}>
                  {skillLabel(e.skill)}: {L("personal best", "record personale")}
                </div>
                {/* THE ARROW WAS READ AS WHERE THE SKILL ENDED UP, and it
                    is not: ratingBefore and ratingAfter belong to the ONE
                    answer that set the best, so a later wrong answer on the
                    same skill leaves the card printing a rating the reader
                    no longer has. Measured on a real run: Factoring went
                    1000 → 1023 on question 3, fell to 996 on question 4,
                    and this card still said "Rating 1000 → 1023" with the
                    same arrow the tier-up card above it uses for a finishing
                    state. The best itself never falls, so naming the number
                    as the best is true whatever the rest of the run does. */}
                <div style={{ fontSize:"1.02rem", color:pal.ink2, lineHeight:1.5, marginTop:"0.15rem" }}>
                  {L(<>A new best of {e.ratingAfter}, up from {e.ratingBefore}</>, <>Nuovo record: {e.ratingAfter}, da {e.ratingBefore}</>)}
                </div>
              </div>
            </div>
          ))}
          {/* THE CLOCK. Nothing in this app is ever failed for being slow and
              there is no countdown anywhere in it, so the only time a reader
              is ever shown is one of their own that got beaten. `was` is
              printed beside it because a record means nothing without the
              thing it replaced: "6.4s, and your best on it was 9.1s" is a
              result, while "6.4s" on its own is a number. */}
          {quickest.map((e, i) => (
            <div key={`t${i}`} style={{
              display:"flex", alignItems:"center", gap:"0.7rem",
              background: dark ? "#11252b" : "#e8f4f6",
              border:`1px solid ${pal.sage}`, borderRadius:14,
              padding:"0.95rem 1.1rem", marginBottom:"0.6rem" }}>
              <span style={{ fontSize:"1.75rem", flexShrink:0 }}>⏱️</span>
              <div>
                <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.1rem", fontWeight:700, color:pal.ink, lineHeight:1.3 }}>
                  {L("Quickest yet", "La più rapida finora")}: {skillLabel(e.skill)}
                </div>
                <div style={{ fontSize:"1.02rem", color:pal.ink2, lineHeight:1.5, marginTop:"0.15rem" }}>
                  {sayMs(e.ms)}{e.was ? L(<>, and your best on it was {sayMs(e.was)}.</>, <>, e il tuo record lì era {sayMs(e.was)}.</>) : "."}
                </div>
              </div>
            </div>
          ))}
          {/* HOW THE LAST ONE WENT. Every run ends on the weakest skill it
              covers, rated above the reader, and announced as such before it
              is asked. Whatever happened to it is the thing this screen is
              for: taken, lost, or never reached because the lives ran out
              first. The last of the three is the usual one, and it is the
              only line here that is also a reason to come back. */}
          {boss && (
            <div style={{
              display:"flex", alignItems:"center", gap:"0.7rem",
              background: dark ? "#2b1a12" : "#fdefe6",
              border:`1px solid ${pal.warm}`, borderRadius:14,
              padding:"0.95rem 1.1rem", marginBottom:"0.6rem" }}>
              <span style={{ fontSize:"1.75rem", flexShrink:0 }}>🥊</span>
              <div>
                <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.1rem", fontWeight:700, color:pal.ink, lineHeight:1.3 }}>
                  {boss.state === "won" ? L("You took the last one", "Hai preso l'ultima")
                    : boss.state === "beaten" ? L("The last one took you", "L'ultima ha preso te")
                    : L("You never got to the last one", "Non sei arrivato all'ultima")}
                </div>
                <div style={{ fontSize:"1.02rem", color:pal.ink2, lineHeight:1.5, marginTop:"0.15rem" }}>
                  {boss.state === "won"
                    ? L(<>{skillLabel(boss.skill)} was the weakest thing in this run, rated above you, and you took it anyway.</>,
                        <>{skillLabel(boss.skill)} era il punto più debole di questo giro, valutato sopra di te, e l'hai presa lo stesso.</>)
                    : boss.state === "beaten"
                    ? L(<>{skillLabel(boss.skill)}, rated above you. That is the one to come back for.</>,
                        <>{skillLabel(boss.skill)}, valutata sopra di te. È quella per cui tornare.</>)
                    : L(<>It was {skillLabel(boss.skill)}, your weakest here. The lives ran out first.</>,
                        <>Era {skillLabel(boss.skill)}, il tuo punto più debole qui. Le vite sono finite prima.</>)}
                </div>
              </div>
            </div>
          )}
          {/* THE BEST WIN OF THE RUN. Every question carries a rating and so
              does the reader, so every answer was a match with odds on it,
              and the engine has always known them. This names the one the
              reader was least likely to take. The odds are printed as one
              in n, because "you were 0.17 to take that" is a number nobody
              reads as a result. */}
          {(upset || under) && (
            <div style={{
              display:"flex", alignItems:"center", gap:"0.7rem",
              background: dark ? "#2a2208" : "#fdf6e3",
              border:`1px solid ${pal.sand}`, borderRadius:14,
              padding:"0.95rem 1.1rem", marginBottom:"0.6rem" }}>
              {/* NOT THE GLOVE, WHICH THE CARD ABOVE THIS ONE WEARS. Two
                  cards in a row under one icon read as one card that broke
                  in half. The last one is the fight; this is the odds. */}
              <span style={{ fontSize:"1.75rem", flexShrink:0 }}>🎲</span>
              <div>
                <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.1rem", fontWeight:700, color:pal.ink, lineHeight:1.3 }}>
                  {upset ? L("Best win of the run", "La vittoria migliore del giro") : L("You were the underdog", "Partivi sfavorito")}
                </div>
                {upset && (
                  <div style={{ fontSize:"1.02rem", color:pal.ink2, lineHeight:1.5, marginTop:"0.15rem" }}>
                    {L(<>A question rated {upset.it} against your {upset.you}, about one in{" "}
                    {Math.max(2, Math.round(1 / Math.max(0.01, upset.expected)))}.</>,
                    <>Una domanda valutata {upset.it} contro il tuo {upset.you}, circa una su{" "}
                    {Math.max(2, Math.round(1 / Math.max(0.01, upset.expected)))}.</>)}
                  </div>
                )}
                {/* THE RECORD, WHICH IS THE PART THAT MAKES A SCORE A RESULT.
                    Rated above you is exactly what an expected score under a
                    half means, so the sentence is the arithmetic rather than
                    a reading of it. */}
                {under && (
                  <div style={{ fontSize:"1.02rem", color:pal.ink2, lineHeight:1.5, marginTop:"0.15rem" }}>
                    {L(<>{under.under} questions in this run were rated above you.</>, <>{under.under} domande di questo giro erano valutate sopra di te.</>)}{" "}
                    {under.underWon === 0 ? L("You took none of them.", "Non ne hai presa nessuna.")
                      : under.underWon === under.under ? L("You took every one.", "Le hai prese tutte.")
                      : L(<>You took {under.underWon}.</>, <>Ne hai prese {under.underWon}.</>)}
                  </div>
                )}
              </div>
            </div>
          )}
          {/* THE ONE PURPLE THING IN THE WHOLE APP WAS HERE. This card was
              #f5e8fd inside a #9a6fc7 border, a hue that appears nowhere
              else in a palette of cream, warm, sage and gold, and the first
              practice run anybody finishes ends on it. The two cards above
              it already use the house pair (gold for a tier, sage for a
              personal best), so this one takes the third house accent and
              the three stay as tellable apart as they were. */}
          {newAchievements.map((a,i) => (
            <div key={`ach-${i}`} style={{
              display:"flex", alignItems:"center", gap:"0.7rem",
              background: dark ? "#2b1a12" : "#fdefe6",
              border:`1px solid ${pal.warm}`, borderRadius:14,
              padding:"0.95rem 1.1rem", marginBottom:"0.6rem" }}>
              <span style={{ fontSize:"1.75rem", flexShrink:0 }}>{a.icon}</span>
              <div>
                <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.1rem", fontWeight:700, color:pal.ink, lineHeight:1.3 }}>
                  {L("Achievement unlocked", "Traguardo sbloccato")}: {L(a.name, ACH_IT[a.id] && ACH_IT[a.id][0])}
                </div>
                <div style={{ fontSize:"1.02rem", color:pal.ink2, lineHeight:1.5, marginTop:"0.15rem" }}>{L(a.desc, ACH_IT[a.id] && ACH_IT[a.id][1])}</div>
              </div>
            </div>
          ))}
        </motion.div>
      )}



      {/* THE SCREEN SAYS THE REST OF THE SET IS STILL THERE, SO IT HAS TO
          OFFER IT. A run that ends on the third question leaves a reader
          wanting one thing, which is another go, and the only button here
          used to be "Back to the chapter": pressed, it lands on slide one
          of the lesson, which is not where somebody who just lost three
          lives at question 3 of 16 wants to be. The retry does exist, two
          screens away behind the PRACTICE tab, and two screens away is the
          same as not existing. It is offered here instead, and only when
          the lives are what ended the run: a set finished to the end needs
          no second button beside the door. */}
      {/* AND THE ONE THEY WANT IS THE FILLED ONE. The second go was the
          outlined button beside a solid "back to the chapter", which paints
          the way out as the thing to do after losing three lives at
          question 3 of 16. The emphasis follows the want: another run is
          the filled button whenever it is offered, and the door is still
          right beside it. A run played to the end has no second button, so
          the door is filled again there, which is what it is. */}
      {/* AND A SET PLAYED TO THE END NEEDS IT TOO, WHICH IS A REVERSAL.
          The note above says a finished set needs no second button beside
          the door, and that was right while the question was tidiness. The
          question Simone is asking now is whether anybody wants to keep
          going: "si divertono gli utenti, sono entusiasti, incollati allo
          schermo". At the moment of most appetite in the whole app, the
          instant sixteen questions have been finished, the only thing on
          offer was a way out. The pool holds five hundred and forty-two
          questions and a second run draws different ones, so another go is
          a true offer and not a nudge.
          The emphasis does not change: whoever lost three lives wants
          another run and gets it filled, whoever finished the set is done
          and gets the door filled, with the second go beside it, quiet. */}
      {/* THE HOUSE BUTTONS, AND A ROW THAT FILLS THE WIDTH. Two hand-rolled
          pills of different widths centred on a phone read as leftovers;
          the same two at full width, side by side where there is room,
          read as the two ways out of the screen. */}
      <div style={{ display:"flex", flexWrap:"wrap", gap:"0.7rem", justifyContent:"center",
                    maxWidth:460, margin:"0 auto" }}>
        {stoppedEarly && onRetry && (
          <motion.button whileHover={{ y:-2 }} whileTap={{ scale:0.97 }}
            onClick={onRetry}
            style={{ ...ctaStyle(pal.warm, { dark, size:"lg" }), flex:"1 1 12rem" }}>
            {L("Another run at it", "Un altro giro")} &rarr;
          </motion.button>
        )}
        <motion.button whileHover={{ y:-2 }} whileTap={{ scale:0.97 }}
          onClick={onDone}
          style={{ ...ctaStyle(pal.warm, { dark, size:"lg", kind: stoppedEarly && onRetry ? "ghost" : "solid" }),
                   flex:"1 1 12rem" }}>
          {doneLabel}
        </motion.button>
        {!stoppedEarly && onRetry && (
          <motion.button whileHover={{ y:-2 }} whileTap={{ scale:0.97 }}
            onClick={onRetry}
            style={{ ...ctaStyle(pal.warm, { dark, size:"lg", kind:"ghost" }), flex:"1 1 12rem" }}>
            {L("Another run at it", "Un altro giro")}
          </motion.button>
        )}
      </div>
    </motion.div>
  )
}

// ── Main ──────────────────────────────────────────────────────────────────────
// ── Answering without the options ────────────────────────────────────────────
// Every one of the 345 practice questions is multiple choice, and that is
// not an accident: the belief model is built out of distractors, and a
// question with nothing to pick has nothing to diagnose. It is still true
// that a short list of options hands the reader elimination, and a learner
// who can only recognise an answer has been let off something.
//
// So the options are not removed, they are made optional. On a question
// whose options are all plain numbers, the reader may cover them and type
// instead. What they type is matched back to the options, so a typed wrong
// answer that happens to BE one of the traps is graded exactly as picking
// that trap would be, belief and all. A typed answer that matches nothing
// is simply wrong and raises no belief, because inventing a number nobody
// offered is not evidence for any particular idea.
//
// Blind mode is per question and never forced. Nothing about the scoring
// changes: the same answer, typed or picked, does the same thing. The three
// pieces below are written out separately and each one is checked against
// the whole bank.
//
// `numeralText`, in checkNumeric.js, is the one place in the whole app that
// decides what the characters of a typed number mean, and the gate here,
// the reader below it and the Learn slides all go through it. A gate and a
// parser that disagree break the mode: a gate accepting "10,000" as a plain
// number while the parser turns it into 10 marks the right answer wrong on
// the 4-digit-PIN question and marks 10 right. There used to be three
// readers of that in this project, two of them in this file; there is one
// now, and its reasoning lives beside it.
// A question whose options are one number wearing the SAME unit is
// answerable in figures too: "80°", "€8,954", "14.1%". The unit has to be
// identical on every option, so a bare number can never be ambiguous, and
// the reader may type it with the unit or without.
//
// Anchored and validated, not coerced: Number() would happily read "1e3"
// and "0x10", neither of which is an answer anybody means to type.
const BLIND_UNIT = /^([$£€]?)([+-]?\d+(?:\.\d+)?)(%|°|cm²|cm|m²|m|km|units?|pts?)?$/
function blindParts(text) {
  return numeralText(text).match(BLIND_UNIT)
}
// Exported so the count of questions you may type instead of pick is
// COUNTED rather than typed into the README: that number sat at 168 of 352
// while the bank had grown past both. tools/counts.mjs calls this.
export function blindable(q) {
  if (!(q && q.type === "mcq" && Array.isArray(q.options) && q.options.length >= 3)) return false
  const parts = q.options.map(blindParts)
  if (parts.some(p => !p)) return false
  return new Set(parts.map(p => p[1])).size === 1
      && new Set(parts.map(p => p[3] || "")).size === 1
}
// The unit every option of a blindable question wears, or "" when they are
// bare numbers. Only used to tell the reader they may leave it off.
function blindUnit(q) {
  const p = blindParts(q.options[0])
  return p ? (p[1] || p[3] || "") : ""
}
function blindValue(text) {
  const p = blindParts(text)
  return p ? Number(p[2]) : NaN
}

// ── WHAT A PERSON ACTUALLY TYPES ────────────────────────────────────────────
// The regex above is a GATE, and it reads the options, which are printed by
// one hand and all look alike. Reading what the reader types is a different
// job, and holding it to the same shape was marking right answers wrong.
//
// Counted over the bank, on the 166 questions that offer this mode: 23 of
// them rejected the correct answer written as a plain fraction, 18 rejected
// it with the leading zero left off a decimal, and 2 rejected a euro sign
// written after the number instead of before it. The one that settles the
// argument is "sin(30°) =", whose options are 0.5, 0.577, 0.866 and 1: a
// half is how that value is written in every textbook the subject has, and
// typing it cost a life and taxed the rating, with no string existing that
// the question would have taken other than the decimal it printed.
//
// Nothing about the GRADE is loosened. This only turns the reader's text
// into a number; which option that number is, and whether two options are
// too close to tell apart, stays blindMatch's decision on the same 0.005.
// A fraction over zero reads as nothing rather than as infinity, a sign may
// sit on either half, and a currency mark on both sides at once is somebody
// mashing keys and not an answer. "1e3" and "0x10" are still refused, for
// the reason written above the gate.
const BLIND_TYPED =
  /^([$£€]?)([+-]?(?:\d+(?:\.\d*)?|\.\d+))(?:\/([+-]?(?:\d+(?:\.\d*)?|\.\d+)))?([$£€]|%|°|cm²|cm|m²|m|km|units?|pts?)?$/
function typedValue(text) {
  const m = numeralText(text).match(BLIND_TYPED)
  if (!m) return NaN
  if (m[1] && m[4] && /[$£€]/.test(m[4])) return NaN
  const num = Number(m[2])
  if (!Number.isFinite(num)) return NaN
  if (m[3] == null) return num
  const den = Number(m[3])
  if (!Number.isFinite(den) || den === 0) return NaN
  return num / den
}
// Which option the typed answer IS, or -1.
//
// It takes the NEAREST option, on an ABSOLUTE tolerance, and refuses to
// guess when two options are both inside it. Taking the first option
// within a RELATIVE tolerance of 0.002 is wider than 1 for any
// three-figure number: on "$1000 at 10% compounded for 3 years" the
// options are 1300, 1330 and 1331, so typing 1331, which is exactly right,
// lands on 1330 and costs a life, and no string exists that the question
// would accept. Checked across the bank: no two options of any question
// that offers this mode are within 0.005 of each other, and every correct
// answer resolves to itself.
// ── THE ANSWER WAS THE FIRST OPTION 64% OF THE TIME ─────────────────────
// Counted over the bank: 226 of the 353 multiple choices had `correct: 0`.
// Nothing shuffled them, so a reader who always pressed A scored 64% while
// knowing nothing, and the rating this app keeps would have believed it.
// The Learn side already deals its options; this is the same thing for
// Practice, done once when the session's pool is built so a question does
// not rearrange itself under the reader between renders.
//
// Only `options` and `correct` move. `why` is keyed by the option's TEXT,
// every other index in this file is an index into the array as rendered,
// and a question whose options are not an array is handed back untouched.
function dealOptions(qq) {
  if (!qq || qq.type !== "mcq" || !Array.isArray(qq.options) || qq.options.length < 2) return qq
  if (!Number.isInteger(qq.correct) || qq.correct < 0 || qq.correct >= qq.options.length) return qq
  const idx = qq.options.map((_, i) => i)
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const t = idx[i]; idx[i] = idx[j]; idx[j] = t
  }
  return { ...qq, options: idx.map(i => qq.options[i]), correct: idx.indexOf(qq.correct) }
}

const BLIND_TOL = 0.005
function blindMatch(q, text) {
  // The reader's side goes through typedValue, the options' side through
  // blindValue: a generous reader and a strict gate, on purpose.
  const v = typedValue(text)
  if (!Number.isFinite(v)) return -1
  let best = -1, bestD = Infinity, secondD = Infinity
  for (let i = 0; i < q.options.length; i++) {
    const o = blindValue(q.options[i])
    if (!Number.isFinite(o)) continue
    const d = Math.abs(v - o)
    if (d < bestD) { secondD = bestD; bestD = d; best = i }
    else if (d < secondD) { secondD = d }
  }
  if (best < 0 || bestD > BLIND_TOL) return -1
  if (secondD <= BLIND_TOL) return -1
  return best
}

export default function PracticeSession({ questions, moduleN, dark, onDone, onRetry = null, doneLabel, kind }) {
  // ── THE MATCH IS THIS SAME SESSION UNDER FOUR RULES ─────────────────────
  // Not a second screen. The project already decided this once, for the
  // training card's run: "a second kind of session would be a second thing to
  // maintain and a second thing for a reader to learn". A match is the same
  // room with the help taken out of it, and every one of the four rules below
  // reads `isMatch` at the one place it applies, so the ordinary run cannot
  // drift away from the match or the match from the run.
  //
  //   no hint. hintsLeft is forced to zero, so the control never renders and
  //     useHint refuses even if something else called it;
  //   no lives. The life is not spent, so `outOfLives` can never end a match
  //     early, and the hearts are not drawn, because a row of three hearts
  //     that cannot be lost is furniture;
  //   nothing is revealed. No verdict panel, no coach line, no sound that
  //     differs between right and wrong, no streak label, no points
  //     animation, no moving XP bar. Every one of those is a tell: a reader
  //     who hears the correct chime knows the answer before the next
  //     question, which is the opposite of what a match measures;
  //   and it is clocked end to end, with the clock nowhere on screen.
  const isMatch = kind === "match"
  // A run beginning, with the chapter it belongs to. Paired with
  // practice_finished, these two say how many runs are abandoned halfway,
  // which no other number in the project can.
  useEffect(() => { track("practice_started", { at: Number(moduleN) }) }, [])
  // So that an off-script aside from Pi is about the subject in front of
  // the reader. Cleared on the way out: a mixed round belongs to nothing.
  useEffect(() => { setCoachChapter(moduleN ?? null); return () => setCoachChapter(null) }, [moduleN])
  // EVERY BELIEF THIS RUN CAN CATCH, FETCHED BEFORE THE FIRST ANSWER. The
  // catalogue's sentences arrive one chapter at a time now, and the one
  // moment they must already be here is the moment of a miss: the panel
  // names the idea that produced the answer while the thought is still in
  // the room, and it cannot wait on a file. The questions dealt for this run
  // say exactly which beliefs are reachable, so nothing else is fetched.
  useBeliefText(useMemo(() => {
    const ids = new Set()
    for (const q of (questions || [])) for (const id of offeredBy(q)) ids.add(id)
    return [...ids]
  }, [questions]))
  const pal    = P(dark)
  const sounds = useSounds()
  const inputRef = useRef(null)
  // The scoreboard card. An advance scrolls to this rather than to the
  // document top; see holdTop below.
  const hudRef = useRef(null)

  // Home and the module both swap this component in where the page was, so
  // the window keeps whatever scroll position the reader had and a run can
  // open halfway down its own first question. Reset here rather than at
  // each call site, so every door into practice behaves the same.
  //
  // One scrollTo is not enough, and that is the whole reason this is a loop.
  // A single call lands correctly and then anything that moves afterwards
  // can take the reader back down: a card measuring itself, an entry
  // animation, a web font arriving and relaying the question, the keyboard
  // opening on a phone. So the top is HELD until the document height has
  // stopped changing, the same rule the app uses between screens. It gives
  // way the moment the reader scrolls on purpose, because a page that
  // fights a deliberate scroll is worse than one that starts in the wrong
  // place: a wheel has to travel 120px before it counts, so the tail of the
  // flick that pressed the button does not cancel it, while a touch or a
  // key does so at once.
  //
  // AND THE TOP OF WHAT. Scrolling to the document top puts the chapter
  // header back on screen on every single question: the CHAPTERS pill, the
  // chapter's name and the LEARN/PRACTICE tabs, 168px of chrome the reader
  // read once and is not coming back to. Measured on a 375x667 phone, the
  // stack above the first answer tile was 348px of header and gaps before
  // the question card even started, and the first option landed at 740,
  // seventy-three pixels below the fold, on ALL SIXTEEN questions. On a
  // 320x720 it was nine of them. So an advance holds the SCOREBOARD at the
  // top instead, which is where a run actually starts: lives, counter and
  // points stay in view, the header is one flick away, and the first answer
  // comes up at about 530 on that same phone. Arriving at a run still holds
  // the document top, because the opening address from Pi sits above the
  // scoreboard and is only shown on the first question.
  const holdTop = useCallback((ms = 1400, anchor = null) => {
    if (typeof window === "undefined") return () => {}
    let raf = 0, lastH = -1, stable = 0, wheeled = 0, done = false
    const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now())
    const born = now()
    const stop = () => {
      if (done) return
      done = true
      cancelAnimationFrame(raf)
      window.removeEventListener("wheel", onWheel)
      window.removeEventListener("touchstart", stop)
      window.removeEventListener("keydown", stop)
    }
    const onWheel = (e) => {
      wheeled += Math.abs((e && e.deltaY) || 0)
      if (wheeled > 120) stop()
    }
    const put = () => {
      if (done) return
      // Recomputed every frame, not once: the thing being anchored is still
      // settling while this runs, which is the whole reason for the loop.
      let top = 0
      const el = anchor && anchor.current
      if (el) {
        try { top = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY) - 12) }
        catch { top = 0 }
      }
      try { window.scrollTo({ top, left: 0, behavior: "instant" }) }
      catch { try { window.scrollTo(0, top) } catch {} }
      try { if (document.scrollingElement) document.scrollingElement.scrollTop = top } catch {}
      const h = document.documentElement.scrollHeight
      if (h === lastH) stable++
      else { lastH = h; stable = 0 }
      const settled = stable >= 8 && now() - born > 350
      if (!settled && now() - born < ms) raf = requestAnimationFrame(put)
      else stop()
    }
    window.addEventListener("wheel", onWheel, { passive: true })
    window.addEventListener("touchstart", stop, { passive: true, once: true })
    window.addEventListener("keydown", stop, { once: true })
    put()
    return stop
  }, [])

  useEffect(() => holdTop(1800), [holdTop])

  const [opener] = useState(() => openerFor(questions.length, moduleN, kind))
  const chapterOpen = chapterOpenerFor(moduleN, kind)


  // Live adaptive engine state. `pool` holds the questions not yet shown,
  // kept in a ref since it mutates on every pick without needing its own
  // re-render, and starts as a COPY of the incoming prop so this component
  // never mutates what the caller passed in. `askedQuestions` is the
  // ordered list of questions actually shown so far: its length is the
  // current position, while questions.length is still the fixed session
  // total. Lazily initialized so the very first question is picked before
  // the first paint instead of showing one empty frame.
  //
  // Every question is tagged with a stable `__pid`, its position in THIS
  // session's original array, the moment the pool is built, and every
  // removal and comparison goes through that id instead of object
  // identity. Reference equality (`x !== next`) is fragile: anything
  // upstream that clones a question object would silently break the dedup
  // and let the same content resurface, and an id cannot be fooled by two
  // objects that happen to look alike or by one that gets copied along the
  // way.
  // THE FIRST QUESTION CAME BACK AS THE SIXTEENTH, and the cause was this
  // initialiser writing a ref. It used to pick `first`, assign the rest to
  // poolRef.current as a SIDE EFFECT, and return [first]. React calls a
  // useState initialiser twice under StrictMode and keeps one result, so the
  // two invocations each picked their own `first` and each overwrote the ref:
  // the state kept one invocation's opening question while the pool had only
  // the OTHER invocation's question removed. The question React kept was
  // therefore still sitting in the pool, and a sixteen question run drew it
  // again at the end. Measured on chapter 1: a clean 16/16 run reported
  // "the 15 ideas you got right", because the repeat collapsed against
  // itself in the earned-ideas list.
  //
  // The initialiser is a pure function of `questions` now: it returns the
  // opening question AND the pool it was taken from, as one value, so
  // whichever invocation React keeps, the two halves can never disagree.
  // poolRef is then seeded from that value, once, by the lazy-ref pattern.
  // It is only dev that double-invokes, so nothing a reader has run was
  // wrong, and the rule it broke is the one that stops a render from
  // depending on how many times it happens to run.
  // THE LAST ONE IS HELD BACK. chapterPool marks one question __boss: the
  // weakest skill these terrains ask about, at the rating the reader is
  // least likely to beat. The adaptive picker draws at random out of what
  // is left, so the only way that question is the LAST one is to keep it
  // out of the pool entirely and serve it when the pool runs dry.
  //
  // AND THE FIRST ONE IS CHOSEN THE SAME WAY, AT THE OTHER END. chapterPool
  // marks one question __warm: the reader's strongest measured skill among
  // the ones in front of them, at the question they are most likely to take.
  // It has to be honoured here or it is not a warm-up at all: pickFromPool
  // draws at random from everything at difficulty 1, so a marked question
  // left in the pool opens the run about one time in sixteen. Measured on a
  // chapter run before this line existed: the warm-up was the first question
  // in two runs out of twenty.
  const [opening] = useState(() => {
    const dealt = questions.map((qq, i) => ({ ...dealOptions(qq), __pid: i }))
    const boss = dealt.find(x => x.__boss) || null
    const initialPool = dealt.filter(x => !x.__boss)
    const warm = initialPool.find(x => x.__warm) || null
    const first = warm || pickFromPool(initialPool, 1)
    return { boss, first, warm,
             rest: first ? initialPool.filter(x => x.__pid !== first.__pid) : initialPool }
  })
  const bossRef = useRef(null)
  if (bossRef.current === null) bossRef.current = opening.boss
  // Three states and they are all worth saying at the end: the last one was
  // taken, the last one took you, or the run ended before you ever met it.
  // The third is the one a run usually earns, and it is the reason to come
  // back, so it is the one the old screen most needed to say.
  const [bossState, setBossState] = useState(() => opening.boss
    ? { state:"unreached", skill: opening.boss.__bossSkill || opening.boss.skill }
    : null)
  const poolRef = useRef(null)
  if (poolRef.current === null) poolRef.current = opening.rest
  const [askedQuestions, setAskedQuestions] = useState(() => opening.first ? [opening.first] : [])

  // Pressing Continue swaps the next question into the same place, so the
  // window keeps whatever position the explanation panel left it at, and a
  // long explanation leaves the reader looking at the middle of a question
  // they have not read the start of. The mount scroll above only covers
  // arriving at a run. Keyed on how many questions have been asked, so it
  // fires once per advance and on no other state change.
  const asked = askedQuestions.length
  useEffect(() => {
    if (asked <= 1) return
    return holdTop(1200, hudRef)
  }, [asked, holdTop])
  const [targetDifficulty, setTargetDifficulty] = useState(1)

  const [optStates, setOptStates] = useState({})
  // Blind mode: false while the options are on show, true once the reader
  // has covered them and is typing.
  const [blind, setBlind] = useState(false)
  const [blindVal, setBlindVal] = useState("")
  const [feedback, setFeedback]   = useState(null)   // null until answered
  const [inputVal, setInputVal]   = useState("")
  const [lives, setLives]         = useState(3)
  const [xp, setXp]               = useState(0)
  const [score, setScore]         = useState(0)
  const [done, setDone]           = useState(false)
  const [sessionRatingEvents, setSessionRatingEvents] = useState([])
  // The quickest clean answers this run produced on skills that already had
  // a time to beat. A record, in the sense a runner means it.
  const [sessionTimeEvents, setSessionTimeEvents] = useState([])
  // THE MATCH CLOCK, which is a different clock from the per-question one:
  // it runs from the first question to the last answer, pausing while the
  // page is hidden exactly as the other one does, and it is never shown on
  // screen. Nothing is timed out, nothing is hurried; the duration is kept
  // because a result with a time beside it is a result and one without is
  // half of one. Started lazily so that a run which is not a match never
  // attaches a listener it has no use for.
  // EVERY QUESTION OF A MATCH, WITH WHAT THE READER CHOSE. The match says no
  // more than "answer in" at the time, and the promise it makes in its own
  // opener is that the whole review arrives at the end, all at once. That
  // review cannot be reconstructed afterwards: the picked option, and
  // therefore the belief behind the pick, is only known at the moment of the
  // answer. So it is written down as it happens.
  //
  // IT IS KEPT IN MEMORY AND NEVER STORED. matches.js keeps a scoreline, a
  // date and a duration and nothing else, on purpose: a file of which
  // questions somebody got wrong three months ago is a file about a person.
  const [matchLog, setMatchLog] = useState([])
  // ── WHAT THE TEN WERE WORTH BEFORE THEY WERE ANSWERED ────────────────────
  // THE NUMBER THAT MAKES A SCORELINE MEAN SOMETHING. Seven of ten says
  // nothing on its own: against a chapter the reader owns it is a bad
  // afternoon, and against one they have just started it is the best result
  // they have ever had. Sport has known this forever, which is why a draw
  // away at a stronger side is a good result and a draw at home to a weaker
  // one is not.
  //
  // Every question in this app already carries a rating and so does the
  // reader, and matchupFor has been computing the odds on every one of them
  // all along to decide what an answer is worth. Summed over the ten, those
  // odds ARE the expected scoreline. Nothing is invented here: it is the
  // same logistic the rating step pays out on, read once per question at the
  // moment that question is asked.
  //
  // READ BEFORE THE ANSWER IS RECORDED, which is the whole trick. The rating
  // moves on every answer, so the expectation for question five has to be
  // the one that was true when question five was asked. Taken afterwards it
  // would be the expectation of a reader who already knew how the first four
  // went, which is not an expectation at all.
  const [expectedScore, setExpectedScore] = useState(0)
  // ── WHO YOU ARE PLAYING, SAID BEFORE THE FIRST QUESTION ─────────────────
  // A fixture that opens straight onto question one has no occasion to it.
  // In every sport the first thing anybody knows about a game is who is on
  // the other side, and here the other side is a number the app has had all
  // along: the ten questions carry ratings, the reader carries one, and the
  // gap between them is the whole reason a result is worth keeping.
  //
  // Computed once, from the pack as it was dealt, so the line on screen and
  // the expectation added up at the end come from the same ten questions.
  // Null for a reader the engine cannot rate, which is anybody on their
  // first visit, and then the fixture simply opens on its rules.
  const [facing] = useState(() => {
    if (!isMatch) return null
    try {
      const rows = (questions || []).map(qq => {
        try { return qq.skill ? matchupFor(qq.skill, qq.difficulty || 2) : null } catch { return null }
      }).filter(Boolean)
      if (rows.length < 3) return null
      const avg = a => Math.round(a.reduce((t, v) => t + v, 0) / a.length)
      return { them: avg(rows.map(r => r.it)), you: avg(rows.map(r => r.you)), n: rows.length }
    } catch { return null }
  })
  const [matchResult, setMatchResult] = useState(null)
  const matchClockRef = useRef(null)
  useEffect(() => {
    if (!isMatch) return
    matchClockRef.current = makeAnswerClock().start()
    return () => { try { matchClockRef.current?.detach() } catch {} }
  }, [isMatch])
  // The least likely win of this run, read BEFORE the answer is recorded,
  // because recording it is what moves the rating the odds were against.
  const [bestWin, setBestWin] = useState(null)
  // THE RUN AS A MATCH RECORD. Every question carries a rating and so does
  // the reader, so each answer was a favourite or an underdog before it was
  // right or wrong, and the engine knew which. Counting the underdogs costs
  // one comparison per answer and turns a score into a result: four of
  // sixteen right reads as a bad run, four of sixteen with five of them
  // rated above you reads as what it was. Read BEFORE the answer is
  // recorded, for the same reason bestWin is.
  const [oddsRec, setOddsRec] = useState({ under: 0, underWon: 0 })
  // What the belief model learned during THIS session, so the completion
  // screen can say it while the answers are still fresh.
  const [sessionBeliefs, setSessionBeliefs] = useState([])
  // The one-sentence idea behind every question answered right this run.
  // Every question in the bank already carries a `point`: the thing the
  // question is actually about, written as a claim rather than a procedure.
  // Collecting them makes a session end with what was understood rather
  // than only with what was scored, and it costs nothing to author.
  const [earnedPoints, setEarnedPoints] = useState([])
  const [currentStreak, setCurrentStreak] = useState(0)
  const [sessionNewAchievements, setSessionNewAchievements] = useState([])
  const [pointsEvent, setPointsEvent] = useState(null)
  const [livesShake, setLivesShake] = useState(false)
  const [pointPop, setPointPop] = useState(null)
  const lastAnswerWrongRef = useRef(false)
  // Hint budget: a WHOLE-SESSION cap of 2 uses, never per-question and
  // never reset mid-session. hintRevealedForCurrent tracks only whether the
  // CURRENT question's hint has already been paid for, so re-reading an
  // already-revealed hint is free and never double-charges.
  const [hintsUsed, setHintsUsed] = useState(0)
  const [hintRevealedForCurrent, setHintRevealedForCurrent] = useState(false)
  // Snapshot of the live overall rating at the moment this session opened,
  // compared against the same read at session end to show how much the
  // session moved the one real number, the way a chess site shows a rating
  // delta after a match. It can be negative: a rough session is allowed to
  // cost a few points, exactly as a loss would.
  const ratingAtStartRef = useRef(getOverallRating())
  // Per-module tally, {[moduleNumber]: {correct, total}}. In an ordinary
  // single-module session every question shares the same effective module
  // (its own `.mod` if set, else the session's `moduleN`), so this ends up
  // with exactly one entry. In a Cross-Training session spanning several
  // chapters each question carries its own `.mod` (see
  // getQuestionsForModules in Module.jsx), so this splits into one entry
  // per chapter represented, which lets XP and each chapter's own
  // completion figure land on the RIGHT chapter rather than on whichever
  // one the session happened to be about.
  const tallyRef = useRef({})

  // Points scale with difficulty, so a Hard question is worth meaningfully
  // more than an Easy one and the live ramp also reads as the reward
  // getting bigger as the challenge does. maxXp sums each question's base
  // value; combo bonuses sit on top and are not counted toward the bar, so
  // the bar fills exactly at 100% on a clean run.
  function baseXpFor(question) { return 6 + (question?.difficulty || 1) * 4 }
  // maxXp sums over the FULL original questions prop: the total set and the
  // total possible points do not change, only the order they are shown in.
  const maxXp = questions.reduce((sum, question) => sum + baseXpFor(question), 0)
  const q = askedQuestions[askedQuestions.length - 1]

  // Hide the floating Coach overlay during Practice; the session has its
  // own dedicated Coach banner at the bottom.
  useEffect(() => {
    setCoachOverlayVisible(false)
    return () => setCoachOverlayVisible(true)
  }, [])

  // Reset per-question state when the question changes, keyed on
  // askedQuestions.length rather than an index into the original array.
  // hintRevealedForCurrent resets here too, since a new question means the
  // already-shown guard for hints should reset; hintsUsed itself is NOT
  // touched here, because it is a whole-session budget.
  //
  // clockRef times the current question. It replaced a bare
  // `Date.now() - shownAt`, which kept running while the reader was in
  // another tab: a question left open over lunch was recorded as a
  // forty-minute answer, and that reading went into the belief layer as
  // "answered very slowly, so closer to not knowing" when the truth was that
  // nobody was looking at it. This one accrues visible time only.
  //
  // Two things read it, and they read it for different reasons. The belief
  // layer uses it as a modulation of evidence a pick has already produced: a
  // fast wrong answer is a belief held with confidence, a slow one is closer
  // to not knowing, and it never creates an entry on its own. The rating
  // engine stores it as a DURATION, beside the rating and never inside it.
  const clockRef = useRef(null)
  if (clockRef.current === null) clockRef.current = makeAnswerClock().start()
  // A listener on the document outlives the screen that wanted it, so it is
  // taken off when the session goes.
  useEffect(() => () => { try { clockRef.current?.detach() } catch {} }, [])

  // ── ONE PRESS, ONE ANSWER ────────────────────────────────────────────────
  // Every gate in here was `if (feedback) return`, and `feedback` is state:
  // it is not true until React has re-rendered. Two presses inside that
  // window therefore both passed. Measured by pressing one option three
  // times in the same tick: three answers were registered, three lives
  // spent, and the session ended on question one. A human cannot tap twice
  // in 16ms, but the panel this answer opens is a whole screen of content,
  // and on a phone that commit is slow enough for an ordinary double tap at
  // 150ms to land inside it. Same story for Continue, where the second
  // press drew a second question and skipped one unanswered.
  //
  // A ref is set synchronously, so the second press sees it however fast it
  // arrives. Both are cleared by the per-question reset below, which is the
  // one place that knows a new question is on screen.
  const answeredRef = useRef(false)
  const movingRef = useRef(false)
  // WHICH QUESTION THE VERDICT ON SCREEN BELONGS TO, and which question is
  // on screen now. Both are refs because the check below has to survive a
  // stale closure: see the note in continueNext.
  const askedCountRef = useRef(0)
  const verdictForRef = useRef(-1)
  // The question card itself, so a new question can be handed the focus.
  const cardRef = useRef(null)

  useEffect(() => {
    setOptStates({})
    setFeedback(null)
    setInputVal("")
    setBlind(false)
    setBlindVal("")
    setHintRevealedForCurrent(false)
    answeredRef.current = false
    movingRef.current = false
    askedCountRef.current = askedQuestions.length
    try { clockRef.current?.start() } catch {}
    // preventScroll matters more than it looks. Focusing an input scrolls it
    // into view, and this effect has just sent the window back to the top of
    // the new question: without the flag the browser undoes that a frame
    // later and the reader lands mid-question, below the prompt they were
    // meant to read first.
    // AND WHERE THE READER IS, NOT ONLY WHERE THE PAGE IS. A typed question
    // takes the focus into its box, which is right, and that was the whole
    // of it: on a multiple choice, which is most of the bank, the verdict
    // panel closed, the next question arrived and focus fell back to the
    // body. A keyboard reader's next Tab then started from the top of the
    // window again, and a screen reader was told nothing at all about the
    // question that had just replaced the one it was reading. Sixteen times
    // a run. So the card takes it instead: tabIndex -1 means it is not in
    // the tab order and can still be focused from here, and a reader landing
    // on it is read the question, the mode and the difficulty before the
    // options, which is the order the card was built in.
    // AND IT HAS TO WAIT FOR THE PANEL TO FINISH LEAVING. The verdict marks
    // the app root `inert` while it is open, and an inert subtree cannot
    // take focus at all, so one attempt at eighty milliseconds was spent
    // against a root that was still inert: the call did nothing, the panel
    // then unmounted, its Continue button went with it, and focus landed on
    // the body after all. The exit runs about a quarter of a second, and a
    // slow frame makes that longer, so this tries a few times and stops at
    // the first one that lands.
    const tries = [80, 220, 420, 700]
    const timers = tries.map(ms => setTimeout(() => {
      try {
        if (document.getElementById("root")?.hasAttribute("inert")) return
        const want = inputRef.current || cardRef.current
        if (!want) return
        if (want.contains(document.activeElement) || want === document.activeElement) return
        want.focus({ preventScroll: true })
      } catch {}
    }, ms))
    return () => timers.forEach(clearTimeout)
  }, [askedQuestions.length])

  function registerAnswer(correct, explanation, pickedIndex = null) {
    // Remembered here rather than when the question appears, so closing the
    // tab on question two does not mark the rest as met.
    try { markSeen(q) } catch { /* storage is never load-bearing */ }
    if (feedback || answeredRef.current) return
    answeredRef.current = true
    // READ ONCE, AT THE TOP, AND BEFORE ANYTHING ELSE RUNS. The clock is
    // stopped here and the number is carried down through this function by
    // value, so the two things that consume it, the belief layer and the
    // rating engine, cannot be handed two different durations because one of
    // them happened to be further down the function.
    let answerMs = null
    try { answerMs = clockRef.current?.stop() ?? null } catch {}
    // Streak and lives have to be known before XP is computed, since the
    // combo bonus below depends on the *new* streak, not the one before
    // this answer. Computed here too so Pi's reaction can reference what
    // just happened (a streak, a last life) instead of a random line.
    const nextStreak = correct ? currentStreak + 1 : 0
    const nextLives  = correct ? lives : lives - 1
    const coach = correct ? getCorrectMsg(nextStreak, q?.skill) : getWrongMsg(nextLives, q?.skill)
    const justRecoveredFromWrong = correct && lastAnswerWrongRef.current
    if (correct) {
      // IN A MATCH THE SOUND IS THE SAME EITHER WAY. The correct chime and
      // the wrong thud are the loudest tell in the app: a reader who hears
      // one knows the verdict before the next question arrives, and a match
      // that tells you how you are doing while you play it is a practice run
      // with the panel switched off.
      if (isMatch) { try { sounds.click() } catch {} } else sounds.correct()
      setScore(s => s + 1)
      if (q && q.point) {
        // `mod` is attached by the pool builders and is undefined in an
        // ordinary single-chapter session, so without this fallback every
        // idea earned that way is filed with no chapter at all. The session
        // knows which chapter it is.
        const earned = { point: q.point, skill: q.skill, mod: q.mod ?? moduleN ?? null }
        setEarnedPoints(list =>
          list.some(e => e.point === q.point) ? list : [...list, earned])
        // Written down here rather than only when the completion screen
        // mounts. A learner who leaves on question four keeps their rating,
        // their seen-question memory and their belief events, and would
        // otherwise lose every sentence they had understood. recordIdeas
        // skips what it already holds, so calling it per answer is
        // idempotent.
        try { recordIdeas([earned]) } catch {}
      }
      const base = baseXpFor(q)
      const comboBonus = nextStreak >= 8 ? 6 : nextStreak >= 5 ? 4 : nextStreak >= 2 ? 2 : 0
      const gained = base + comboBonus
      // The points are still earned and still counted; what a match does not
      // do is animate them, because a figure that moves only on a right
      // answer is the verdict written in another alphabet.
      setXp(x => x + gained)
      if (!isMatch) setPointPop({ amount: gained, combo: comboBonus > 0, key: `${askedQuestions.length}-${Date.now()}` })
    } else {
      if (isMatch) { try { sounds.click() } catch {} } else sounds.wrong()
      // THE LIFE IS NOT SPENT IN A MATCH, and this is the rule the whole
      // exercise rests on. A run that ends on the third mistake cannot
      // produce a result, and the result is the only thing a match is for.
      if (!isMatch) {
        setLives(l => l - 1)
        setLivesShake(true)
        setTimeout(() => setLivesShake(false), 450)
      }
    }
    lastAnswerWrongRef.current = !correct
    setCurrentStreak(nextStreak)

    // Live adaptive difficulty: climbs on a correct STREAK, not on every
    // single correct answer, so two, four, six in a row bump it rather than
    // one, two, three, and it eases back down immediately on any miss.
    // Capped to the 1-3 range pickFromPool understands.
    if (correct) {
      if (nextStreak > 0 && nextStreak % 2 === 0) {
        setTargetDifficulty(d => Math.min(3, d + 1))
      }
    } else {
      setTargetDifficulty(d => Math.max(1, d - 1))
    }

    const effMod = q?.mod ?? moduleN
    if (effMod != null) {
      const t = tallyRef.current[effMod] || { correct:0, total:0 }
      t.total += 1
      if (correct) t.correct += 1
      tallyRef.current[effMod] = t
    }

    // Update the atomic skill rating for this question, if it is tagged.
    // An untagged question simply skips rating: no crash, no effect, just
    // no skill tracking for that one item. Wrapped defensively because
    // localStorage can throw (quota, private browsing restrictions), and
    // that should never block the core answer-feedback flow.
    //
    // The belief layer sits beside the skill layer and is never merged with
    // it, in its own try, so that a storage failure here cannot take down
    // the rating update below it or the feedback the learner is waiting
    // for.
    // Hoisted out of the try below because the feedback panel needs it:
    // the named belief behind the option that was actually picked is shown
    // at the moment of the miss now, not only on the summary screen at the
    // end of the session. See the block in CoachMessage.jsx.
    let pickedBelief = null
    try {
      const offered = offeredBy(q)
      const picked = (!correct && pickedIndex != null && q?.options)
        ? tagForOption(q, q.options[pickedIndex]) : null
      pickedBelief = picked
      if (offered.length || picked) {
        recordPick({
          offered, picked, correct,
          ms: answerMs,
          hint: hintRevealedForCurrent,
          qid: q?.__pid || q?.q || null,
        })
        // Kept alongside, for the completion screen: what this session put
        // on the map, and what it chipped away at. Recorded AFTER recordPick
        // so "still holding" on the summary reflects the answer just given.
        setSessionBeliefs(evts => {
          const add = []
          if (picked) add.push({ id: picked, kind: "acted" })
          if (correct) for (const id of offered) add.push({ id, kind: "past" })
          return add.length ? [...evts, ...add] : evts
        })
      }
    } catch {}

    // A day with answers in it is a day of training, whether or not the
    // run is ever finished and scored. See updateStreak in useProgress.
    try { touchStreak() } catch {}
    // And the diary counts it as work. One answer, whatever it was worth.
    try { noteAnswers(1) } catch {}

    // The match's own notebook. Appended for every answer, in order, and the
    // belief is the one that was already looked up above rather than a second
    // lookup that could disagree with the first.
    if (isMatch) {
      setMatchLog(log => [...log, {
        q: q?.q || "",
        skill: q?.skill || null,
        correct,
        // THE SPLIT. How long this one question took, right or wrong, which
        // is a different quantity from the TIME kept in the rating store:
        // that one is only ever a clean answer and is held against the
        // reader's own best, while this is simply where the minutes went.
        // Runners read a race off its splits and nobody throws away the
        // slow kilometre, so a wrong answer carries its duration here even
        // though isTimeable refuses it as a record.
        ms: answerMs,
        chose: (pickedIndex != null && Array.isArray(q?.options)) ? q.options[pickedIndex] : null,
        was: (Array.isArray(q?.options) && Number.isInteger(q?.correct)) ? q.options[q.correct]
             : (q?.answer != null ? String(q.answer) : null),
        explanation: q?.explanation || null,
        belief: pickedBelief || null,
      }])
    }

    if (q?.__boss) {
      setBossState({ state: correct ? "won" : "beaten",
                     skill: q.__bossSkill || q.skill })
    }
    let ratingEvent = null
    if (q?.skill) {
      try {
        const m = matchupFor(q.skill, q.difficulty || 2)
        if (m.expected < 0.5) {
          setOddsRec(r => ({ under: r.under + 1,
                             underWon: r.underWon + (correct ? 1 : 0) }))
        }
        if (correct) {
          setBestWin(prev => (!prev || m.expected < prev.expected) ? m : prev)
        }
        // The odds on this question, banked before recordAnswer below moves
        // the rating they were computed from.
        if (isMatch) setExpectedScore(e => e + m.expected)
        // The chip this feeds says which skill moved, so the skill has to
        // travel with the numbers. Without it the chip reads "−25 rating"
        // beside a summary screen reading "RATING 997 · −3", and the two
        // are different measurements wearing one word.
        ratingEvent = { ...recordAnswer(q.skill, q.difficulty || 2, correct,
                          { ms: answerMs, hint: hintRevealedForCurrent }), skill: q.skill }
        if (ratingEvent.isPersonalBest || ratingEvent.tierChanged) {
          setSessionRatingEvents(evts => [...evts, { skill: q.skill, ...ratingEvent }])
        }
        // A QUICKEST YET IS ITS OWN EVENT AND NOT A RATING EVENT. They are
        // kept in separate lists because they are separate facts and the end
        // screen says them in separate words: one is "you beat somebody
        // better than you", the other is "you have never done that this
        // fast". Collapsing them into one list made a run that set a time
        // print a rating chip with no rating movement on it.
        if (ratingEvent.isQuickest) {
          setSessionTimeEvents(evts => [...evts, {
            skill: q.skill, ms: ratingEvent.ms, was: ratingEvent.previousBestMs }])
        }
      } catch (e) {
        console.warn("Skill rating update failed:", e)
        ratingEvent = null
      }
    } else if (isMatch) {
      // AN UNTAGGED QUESTION STILL COUNTS TOWARD THE TEN, so it still has to
      // contribute an expectation or the expected scoreline would be summed
      // over nine questions and printed beside a result out of ten. Half is
      // the honest figure for a question the engine has no odds on, and it
      // is the same assumption getMatchQuestions makes when it picks them.
      setExpectedScore(e => e + 0.5)
    }

    // Check for newly-unlocked achievements. A perfect session can only be
    // judged once the session ends, so that flag is checked separately in
    // continueNext(). Wrapped defensively so an achievement-system issue
    // can never block the actual answer from registering: the core flow
    // always wins over the reward layer.
    try {
      const newlyUnlocked = checkAchievements({
        correct,
        isPersonalBest: ratingEvent?.isPersonalBest || false,
        currentStreak: nextStreak,
        isPerfectSession: false,
        justRecoveredFromWrong,
      })
      if (newlyUnlocked.length > 0) {
        setSessionNewAchievements(prev => [...prev, ...newlyUnlocked])
      }
    } catch (e) {
      console.warn("Achievement check failed:", e)
    }

    // NEXT TIME is the transferable move: not how this question was solved
    // but what to do when its family turns up again. It used to be shown
    // only after a wrong answer, on the theory that a better player's move
    // lands hardest right after the sting. That withheld it from exactly
    // the reader it is worth most to: somebody who got the answer by the
    // long road and has no idea a short one exists. It shows either way.
    const championMove = q?.championMove ? tField(q, "championMove") : null

    // `point` is the sentence worth keeping, and it shows on a wrong answer
    // too, which is the order the Learn slides use. Read off the question
    // here rather than threaded through registerAnswer's signature, which
    // four call sites would all have had to grow.
    //
    // `answerWas` exists because the feedback panel covers the options, so
    // a reader who got it wrong would otherwise be told at length why an
    // answer was right without ever being told which one it was.
    const answerWas = !correct
      ? (Array.isArray(q?.options) && Number.isInteger(q?.correct) ? tOpt(q, q.options[q.correct])
         : (q?.answer != null ? q.answer : null))
      : null
    // The belief is looked up here rather than carried as an id, so a tag
    // that no longer has an entry simply yields null and the panel drops
    // the block instead of printing an empty quotation.
    let belief = null
    try { belief = pickedBelief ? getMisconception(pickedBelief) : null } catch { belief = null }
    verdictForRef.current = askedCountRef.current
    setFeedback({ correct, explanation: (q && explanation === q.explanation) ? tField(q, "explanation") : explanation,
                  how: q?.how ? tHow(q) : null, point: q?.point ? tField(q, "point") : null, answerWas,
                  msg: coach.text, sub: coach.sub, ratingEvent, championMove, belief,
                  // Only in a mixed run, and only once the pick is made.
                  fromChapter: (kind === "cross" && q?.mod)
                    ? (chName(chapterMeta(q.mod), q.mod) || null) : null })
  }

  // MCQ
  // A typed answer is graded as whichever option it turns out to be.
  // Matching nothing is wrong and tags nothing, which is the honest
  // reading: a number nobody offered is not evidence for a named belief.
  function handleBlind() {
    if (feedback || answeredRef.current || !blindVal.trim()) return
    const i = blindMatch(q, blindVal)
    if (i >= 0) { handleMCQ(i); return }
    sounds.click()
    // A typed answer that matches no option is wrong, and in an ordinary run
    // the right one is lit up so the reader can see what it was. In a match
    // nothing is revealed, so every tile simply goes quiet.
    setOptStates(isMatch
      ? Object.fromEntries(q.options.map((_, k) => [k, "passed"]))
      : { [q.correct]: "reveal" })
    registerAnswer(false, q.explanation, null)
  }

  function handleMCQ(i) {
    if (feedback || answeredRef.current) return
    // No click of its own: the press already ticks through the app-wide
    // listener in sfx.js, and the verdict chime follows at once. Three
    // sounds for one tap was a rattle.
    const correct = i === q.correct
    // In a match the chosen tile is marked chosen and the others go quiet.
    // Nothing here may say which one was right: the old line below set the
    // correct option to "reveal", which drew a green tick on the answer.
    const states = isMatch
      ? Object.fromEntries(q.options.map((_, k) => [k, k === i ? "locked" : "passed"]))
      : { [i]: correct ? "correct" : "wrong" }
    if (!isMatch && !correct) states[q.correct] = "reveal"
    setOptStates(states)
    registerAnswer(correct, q.explanation, i)
  }

  // Numeric
  // Graded here. See checkNumeric.js for why no server call sits in front
  // of this.
  function handleNum() {
    if (!inputVal.trim() || feedback || answeredRef.current) return
    let ok = false
    try { ok = checkNumeric(inputVal, q.answer) } catch { ok = false }
    registerAnswer(ok, q.explanation)
  }

  // Draws the next question from what is left in poolRef.current, biased
  // toward the current targetDifficulty (see pickFromPool above), removes
  // it from the remaining pool and appends it to askedQuestions. This is
  // what makes difficulty move live, question by question, instead of the
  // session order being decided once up front.
  function pickNext() {
    // The held-back last question, once there is nothing else left to ask.
    if (poolRef.current.length === 0 && bossRef.current) {
      const boss = bossRef.current
      bossRef.current = null
      setAskedQuestions(aq => [...aq, boss])
      return
    }
    const next = pickFromPool(poolRef.current, targetDifficulty)
    if (!next) return // pool exhausted; lengths match, so never expected
    poolRef.current = poolRef.current.filter(x => x.__pid !== next.__pid)
    setAskedQuestions(aq => [...aq, next])
  }

  function useHint() {
    if (isMatch) return
    if (hintRevealedForCurrent || hintsUsed >= 2) return
    setHintsUsed(h => h + 1)
    setHintRevealedForCurrent(true)
  }

  // Continue after feedback
  function continueNext() {
    if (movingRef.current) return
    // AND THE PANEL IS STILL THERE AFTER IT HAS GONE. movingRef stops two
    // presses inside one render, and it is cleared by the per-question
    // reset the moment the next question mounts. The verdict panel does not
    // leave on that frame: AnimatePresence plays it out over about a
    // quarter of a second, and for that quarter of a second its Continue
    // button and its Escape key are still live, pointing at a continueNext
    // whose guard has just been let go. Measured: two presses sixty
    // milliseconds apart, by mouse, by Enter or by Escape, drew a second
    // question and skipped one the reader never saw, and the end screen
    // still counted it, so the run read 15 of 16 with nothing wrong.
    // READING `feedback` HERE DOES NOT WORK, and it is worth saying why so
    // nobody tries it again: AnimatePresence renders the leaving panel with
    // the props it had when it left, so the onContinue it is still holding
    // is the closure from the render where feedback was set. It is truthy
    // in there for ever. The two refs below are the live values whatever
    // closure asks for them: the verdict on screen was raised for question
    // n, and if the session has already moved to n+1 then this press is the
    // second half of a double press and belongs to a question that is gone.
    if (verdictForRef.current !== askedCountRef.current) return
    movingRef.current = true
    // THE ONE BUTTON IN THE APP THAT MADE NO SOUND. Every control inside a
    // chapter ticks, because Module wires one listener over the whole
    // chapter; this panel is portalled to the body, outside it, so the
    // press that ends a question was the only silent one in a run.
    // Now that sfx.js listens on the whole document, the portalled panel
    // ticks like everything else, and a second click here doubled it.
    // AND THE LINE BELONGED TO THE ANSWER, NOT TO WHAT COMES AFTER IT.
    // Pi reads the verdict and, when a belief was named, the thought
    // underneath it, which can run ten seconds or more. Measured: on every
    // question of a run he was still talking about the answer just given
    // while the NEXT question was already on screen, because nothing here
    // closed the line. Moving on closes it, exactly as leaving a slide
    // does inside a chapter.
    try { stopSpeaking() } catch {}
    const isLast    = askedQuestions.length >= questions.length
    // `lives` and `score` here already reflect the update from
    // registerAnswer (setLives/setScore ran when the answer was submitted,
    // well before Continue is clicked), so neither needs adjusting here.
    const outOfLives = lives <= 0

    if (isLast || outOfLives) {
      // Save once PER CHAPTER represented in this session (see tallyRef
      // above) instead of once for a single moduleN: a Cross-Training
      // session touches several chapters and each one needs its own
      // correct/total, not the session's aggregate score attributed to just
      // one of them.
      //
      // savePracticeResult's return value is not displayed. Shown as a
      // separate "XP gained" reward it is computed from this module's
      // best-score percentage, a different formula from the rating delta
      // below, for what reads as the same moment. The call still runs for
      // what it is actually for: updating this module's saved best score
      // and attempt count.
      const tallyKeys = Object.keys(tallyRef.current)
      if (tallyKeys.length > 0) {
        for (const k of tallyKeys) {
          const t = tallyRef.current[k]
          savePracticeResult(Number(k), t.correct, t.total)
        }
      } else if (moduleN != null) {
        // Safety net: every question should resolve an effective module
        // (its own .mod or this session's moduleN), so tallyRef should
        // never be empty here. Falls back to a single call rather than
        // silently saving nothing if it somehow is.
        savePracticeResult(moduleN, score, questions.length)
      }

      // ── THE RESULT OF A MATCH, WRITTEN DOWN ─────────────────────────────
      // Here and nowhere else: a match that ends is a match that happened,
      // and a reader who closes the tab on question seven has not played
      // one. The clock is stopped first, so the duration is the match and
      // not the match plus however long the end screen was open.
      //
      // `score` and `askedQuestions.length` are both already final by the
      // time this runs: setScore ran when the last answer was submitted,
      // well before this Continue was pressed. The same reasoning the
      // comment above lives by.
      if (isMatch) {
        let ms = null
        try { ms = matchClockRef.current?.stop() ?? null } catch {}
        let saved = null
        try { saved = saveMatch({ n: moduleN, score, total: askedQuestions.length, ms,
                                  exp: expectedScore }) } catch {}
        // The screen is given the result whether or not the store accepted
        // it. A blocked localStorage is a reason to lose the record, never a
        // reason to refuse to tell the reader how they did.
        setMatchResult(saved || { n: moduleN, score, total: askedQuestions.length, ms,
                                  exp: Math.round(expectedScore * 10) / 10,
                                  at: new Date().toISOString(), unsaved: true })
        // Counted in the same coarse way a run is, and only when one was
        // actually played to the end. See the note on fixture_played in
        // measure.js for why this row is the one worth having.
        try { track("fixture_played", { at: Number(moduleN), band: bandFor(score, askedQuestions.length) }) } catch {}
        try { noteFixture() } catch {}
      }

      // Career rank: compare the live overall rating now against the
      // snapshot taken when this session opened. Every question already
      // moved the underlying per-skill ratings via recordAnswer() above, so
      // this just reads the same number before and after and is never a
      // separate award. Only an upward rank move is celebrated, the same
      // rule per-skill tiers follow in useSkillRating.js, because dropping
      // a rank after a rough session should never be shown as an
      // achievement. Wrapped defensively so a rating-read issue can never
      // block the session from ending.
      try {
        const before = ratingAtStartRef.current
        const after = getOverallRating()
        const rankBefore = rankForPoints(before)
        const rankAfter = rankForPoints(after)
        const idxBefore = RANKS.indexOf(rankBefore)
        const idxAfter = RANKS.indexOf(rankAfter)
        setPointsEvent({
          ratingBefore: before,
          ratingAfter: after,
          delta: Math.round(after - before),
          rankBefore: rankBefore.name,
          rankAfter: rankAfter.name,
          rankedUp: idxAfter > idxBefore,
          rank: rankAfter,
        })
      } catch (e) {
        console.warn("Rating update failed:", e)
      }

      // A perfect session is only knowable once it is over, so it is
      // checked here rather than per answer. Wrapped defensively so it can
      // never block the session from completing.
      if (isLast && score === questions.length) {
        try {
          const newlyUnlocked = checkAchievements({
            correct: true, isPersonalBest:false, currentStreak,
            isPerfectSession: true, justRecoveredFromWrong:false,
          })
          if (newlyUnlocked.length > 0) {
            setSessionNewAchievements(prev => [...prev, ...newlyUnlocked])
          }
        } catch (e) {
          console.warn("Achievement check failed:", e)
        }
      }
      setDone(true)
      return
    }
    pickNext()
  }

  if (done) {
    return (
      <PracticeErrorBoundary onRecover={onDone}>
        <CompletionScreen score={score} total={askedQuestions.length} earnedPoints={earnedPoints}
          stoppedEarly={lives <= 0} ofTotal={questions.length}
          onKeepIdeas={() => { try { recordIdeas(earnedPoints) } catch {} }}
          dark={dark} onDone={onDone} onRetry={onRetry}
          ratingEvents={sessionRatingEvents}
          timeEvents={sessionTimeEvents}
          matchResult={matchResult}
          review={isMatch ? matchLog : null}
          bestWin={bestWin}
          odds={oddsRec}
          boss={bossState}
          newAchievements={sessionNewAchievements}
          pointsEvent={pointsEvent}
          beliefEvents={sessionBeliefs}
          {...(doneLabel ? { doneLabel } : {})} />
      </PracticeErrorBoundary>
    )
  }

  // Defensive: with the lazy init above this should never be empty once the
  // session has started, but the pool could run dry a beat before `done`
  // catches up. Never render a broken screen.
  if (!q) return null

  const hintsLeft = isMatch ? 0 : Math.max(0, 2 - hintsUsed)
  const questionsShown = askedQuestions.length

  return (
    <div style={{ maxWidth:880, margin:"0 auto", paddingBottom:140 }}>

      {/* Pi at the door. One line, spoken once, and it knows which of four
          situations the reader is in. It sits above the scoreboard because
          the first thing in a room should be the person in it. */}
      {/* ── THE TEAM SHEET ───────────────────────────────────────────────
          Before the first question of a fixture, who is on the other side.
          It is one line and it is two numbers the app has always had: what
          these ten are rated and what the reader is rated on the things they
          ask about. Nothing in sport starts without this, and a set of ten
          questions that simply begins is a worksheet.
          It also does a job at the other end: the result screen says what
          the odds gave the reader, and a reader who was never told the odds
          before playing reads that as the app marking its own homework. */}
      {isMatch && facing && questionsShown === 1 && !feedback && (
        <motion.div initial={{ opacity:0, y:-8 }} animate={{ opacity:1, y:0 }}
          transition={{ duration:0.45, delay:0.1 }}
          style={{ display:"flex", alignItems:"center", justifyContent:"center",
                   gap:"0.9rem", flexWrap:"wrap", marginBottom:"0.8rem",
                   padding:"0.7rem 0.9rem", borderRadius:16,
                   background: dark ? "rgba(201,162,39,0.12)" : "rgba(168,137,62,0.08)",
                   border:`1.5px solid ${pal.sand}3d` }}>
          <span style={{ textAlign:"center" }}>
            <span style={{ display:"block", fontFamily:"'DM Mono',monospace",
                           fontSize:"max(12.4px, 0.72rem)", fontWeight:800, letterSpacing:"0.14em",
                           textTransform:"uppercase", color:pal.ink2 }}>{L("You", "Tu")}</span>
            <span style={{ display:"block", fontFamily:"'DM Mono',monospace",
                           fontSize:"1.5rem", fontWeight:800, color:pal.ink,
                           lineHeight:1.1 }}>{facing.you}</span>
          </span>
          <span aria-hidden="true" style={{ fontFamily:"'DM Mono',monospace",
                 fontSize:"0.9rem", fontWeight:800, color:pal.ink2,
                 letterSpacing:"0.1em" }}>v</span>
          <span style={{ textAlign:"center" }}>
            <span style={{ display:"block", fontFamily:"'DM Mono',monospace",
                           fontSize:"max(12.4px, 0.72rem)", fontWeight:800, letterSpacing:"0.14em",
                           textTransform:"uppercase", color:pal.ink2 }}>{L("These ten", "Queste dieci")}</span>
            <span style={{ display:"block", fontFamily:"'DM Mono',monospace",
                           fontSize:"1.5rem", fontWeight:800, color:textSafe(pal.sand, dark),
                           lineHeight:1.1 }}>{facing.them}</span>
          </span>
          <span style={{ flexBasis:"100%", textAlign:"center", fontSize:"0.96rem",
                         color:pal.ink2, lineHeight:1.5 }}>
            {facing.them > facing.you + 40
              ? L("They are rated above you. Nobody expects all ten.", "Sono valutate sopra di te. Nessuno si aspetta tutte e dieci.")
              : facing.them < facing.you - 40
              ? L("You are rated above them, which is its own kind of pressure.", "Sei valutato sopra di loro, che è una pressione tutta sua.")
              : L("An even ten.", "Dieci alla pari.")}
          </span>
        </motion.div>
      )}
      {/* ── THE COACH READS LIKE THE COACH IN THE CHAPTERS NOW ──────────
          Simone, 30 November: the lines in practice and in cross
          training are "scritti piccolissimi" and sit in "caselle verdi
          orrende", and they should look like the coach in the Learn
          slides, which we worked on.
          He was right and the numbers say by how much. A Learn slide
          sets Pi at 1.22rem to 1.3rem, line height 1.6 to 1.78, in full
          ink, against the paper, with a single rule down the left. This
          strip set him at 0.98rem, in the MUTED ink, inside a tinted
          box with a border on all four sides and a 16px radius. Two
          different objects, and the smaller one was carrying the more
          important sentence.
          Worse in cross training, where chapterOpenerFor returns null:
          the only line on the screen, the one that says what the whole
          exercise is, was wearing the style written for a throwaway
          greeting.
          So the box goes and the chapter's own shape arrives: one rule
          down the left, the paper behind it, and the sentence set at
          reading size. */}
      {questionsShown === 1 && !feedback && (
        <motion.div initial={{ opacity:0, y:-8 }} animate={{ opacity:1, y:0 }}
          transition={{ duration:0.45 }}
          style={{ marginBottom:"1.15rem" }}>
          {/* TWO SENTENCES, HANDED OVER AS TWO. They used to be joined with
              a space into one string, which is what made this, the first
              line of every session, the one line with no recording: the
              audio file is named after the words, and nothing was ever
              recorded under the greeting and the chapter line joined
              together. See `then` in PiSays. */}
          <PiSays text={opener} then={chapterOpen || null}
            mood="idle" dark={dark} size={46} speakNow id="practice-open" bubble
            markCol={textSafe(isMatch ? pal.sand : pal.sage, dark)}>
            {/* MEASURED, THEN TIGHTENED. Both lines were 1.12rem at 1.6 and
                1.65, which on a phone is nine lines and 293px of the screen
                before the reader has seen a single question. Neither line is
                cut, because both are worth reading: they are set a step
                closer together instead, which is what a short spoken address
                looks like rather than two paragraphs. */}
            {/* THE TWO LINES WERE THE SAME SIZE, THE SAME COLOUR AND ALMOST
                THE SAME WEIGHT, so nine lines of text arrived as one block
                with no way in. They are not the same thing. The first is a
                greeting and knows only which of four situations the reader
                is in; the second is the only sentence in the app that says
                what THIS chapter's questions are really testing. The
                greeting is a quiet opening line now, and the chapter's own
                line is the one set at reading size in full ink. */}
            {/* WHICHEVER LINE IS THE ONLY ONE IS THE ONE SET AT READING
                SIZE. With a chapter line under it the greeting is genuinely
                the smaller thing and is set as such. Without one, as in
                cross training and in a match, the greeting IS the address
                and gets the full treatment rather than inheriting the
                quiet one by accident. */}
            <span className="prac-open-greet" style={{ display:"block",
                           fontSize: chapterOpen ? "1rem" : "1.2rem",
                           color: chapterOpen ? pal.ink2 : pal.ink,
                           fontFamily: chapterOpen ? "inherit" : "'Fraunces',serif",
                           fontWeight: chapterOpen ? 500 : 400, lineHeight: 1.5 }}>
              {opener}
            </span>
            {/* THE ONE LINE THAT SAYS WHAT THIS CHAPTER'S QUESTIONS ARE
                  REALLY TESTING, and on a phone it was ten lines of it. At
                  1.24rem and a 1.62 line height in a 268px column the
                  greeting and this together pushed the first question 730px
                  down, so a reader arriving in practice met Pi and had to
                  scroll to find out there was a question at all. The words
                  are worth every one of those lines, so none of them is cut:
                  the setting tightens instead, to 1.12rem at 1.48, which is
                  still the largest type in the strip and still reads as
                  somebody speaking. Desktop keeps 1.24 at 1.62. */}
            {chapterOpen && (
              <span className="prac-open-line"
                    style={{ display:"block", marginTop:"0.4rem", fontSize:"1.2rem",
                             fontFamily:"'Fraunces',serif", lineHeight:1.5,
                             color:pal.ink, fontWeight:400 }}>
                {chapterOpen}
              </span>
            )}
          </PiSays>
        </motion.div>
      )}

      {/* Header: a soft pill HUD instead of bare text on the page, like a
          game's stat bar rather than a form's status line. */}
      {/* The row wraps, with a row gap, so the scoreboard reflows onto two
          lines instead of losing its last item. At a readable size for
          every number in it, an unwrapped row is wider than a 390px phone
          and the counter falls off the right edge. */}
      {/* WHAT WRAPS, AND WHERE IT LANDS, IS DECIDED HERE INSTEAD OF BY THE
          WIDTH. Five items in one wrapping row put the question counter,
          which is the one number that says where the reader is, alone on a
          second line: measured at 430 it fell to the far left under the
          hearts, at 390 and 360 it sat beside the hint count, and at 768 it
          was back on the first row. Three different places for the same
          number on four common screens.
          Two groups instead. The first is WHERE YOU ARE, lives and the
          counter, held together and pushed to the two ends of their row. The
          second is WHAT YOU HAVE, the points bar and the hints. On a phone
          they are two deliberate rows; from 560px up they are one. */}
      <div ref={hudRef}
           style={{ display:"flex", alignItems:"center", gap:"0.6rem 0.9rem",
                    rowGap:"0.55rem", flexWrap:"wrap",
                    background:pal.card, border:`1px solid ${pal.bdr}`,
                    borderRadius:18, padding:"0.75rem 1rem",
                    boxShadow: dark ? "0 2px 10px rgba(0,0,0,0.25)" : "0 2px 10px rgba(60,40,20,0.06)",
                    marginBottom:"1rem" }}>
        {/* flexWrap on both halves of the scoreboard, for the reader who
            turns text size up without zooming the page: at double, the
            hearts, the streak and the question count together are wider
            than a phone, and the pieces inside them are nowrap on purpose,
            so without this the row ran past the right edge and took the
            page's sideways scroll with it. At every ordinary size nothing
            wraps and nothing moves. */}
        <div style={{ display:"flex", alignItems:"center", gap:"0.75rem",
                      flexWrap:"wrap", rowGap:"0.35rem",
                      flex:"1 1 160px", minWidth:150 }}>
          {/* THREE HEARTS THAT CANNOT BE LOST ARE FURNITURE, and a streak
              label is the verdict again: it appears only on a right answer,
              so a reader watching it knows how the last question went. Both
              are out of a match, and in their place one word saying which
              kind of run this is. */}
          {isMatch ? (
            <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.9rem",
                           fontWeight:800, letterSpacing:"0.12em",
                           textTransform:"uppercase", color:pal.sandT,
                           whiteSpace:"nowrap" }}>{L("Fixture", "Partita")}</span>
          ) : (
            <>
              <Lives lives={lives} shake={livesShake}
                warm={pal.warmT || pal.warm} gone={pal.bdr}/>
              <AnimatePresence mode="wait">
                <ComboLabel streak={currentStreak} dark={dark}/>
              </AnimatePresence>
            </>
          )}
          <div style={{ marginLeft:"auto", fontFamily:"'DM Mono',monospace",
                        fontSize:"1.02rem", fontWeight:800,
                        color:pal.ink2, whiteSpace:"nowrap" }}>
            {questionsShown}<span style={{ color:mutedText(dark) }}>/{questions.length}</span>
          </div>
        </div>
        <div style={{ display:"flex", alignItems:"center", gap:"0.9rem",
                      flexWrap:"wrap", rowGap:"0.35rem",
                      flex:"1 1 200px", minWidth:180 }}>
          {/* AND THE POINTS BAR IS A TELL TOO. It only ever moves forward,
              and only on a right answer, so a reader with one eye on it is
              being told the verdict in a different alphabet. The points are
              still earned; they are added up out of sight and shown on the
              screen at the end with everything else. */}
          {!isMatch && <XPBar xp={xp} maxXp={maxXp} dark={dark}/>}
          {!isMatch && <PointPopup pop={pointPop} dark={dark}/>}
          {/* The hint count carries its own quiet label, so it stops being a
              bare digit floating in a bar. In a match there are none, and a
              counter reading zero is worse than no counter: it invites the
              reader to look for the control that would spend one. */}
          {!isMatch && <div style={{ display:"flex", alignItems:"center", gap:"0.4rem",
                        fontFamily:"'DM Mono',monospace", fontSize:"1.02rem", fontWeight:800,
                        color:pal.sandT, whiteSpace:"nowrap" }}>
            <span aria-hidden="true" style={{ lineHeight:0, display:"grid", placeItems:"center" }}>
              <Glyph id="hint" col={pal.sandT} size={19}/>
            </span>
            <span>{hintsLeft}</span>
            {/* The fade put this at 3.48:1. The smaller size and the lighter
                weight already say it is the label and not the count. */}
            <span style={{ fontSize:"max(12.4px, 0.84rem)", fontWeight:700, letterSpacing:"0.06em" }}>{L("left", "rimasti")}</span>
          </div>}
        </div>

        {/* Progress bar. It belongs to the scoreboard and used to float 24px
            under it as a full-width grey rule with 32px of nothing below,
            which read as a divider between two sections rather than as this
            card's own measure, and on the first question put 37px of empty
            page between the reader and the thing they came for. It is inside
            the card now, across the foot of it. */}
        <div style={{ flex:"1 1 100%", height:5, background:pal.bdr, borderRadius:3,
                      overflow:"hidden", marginTop:"0.1rem", position:"relative" }}>
          {/* THE LAST SLOT, WHEN SOMETHING IS WAITING IN IT. The run ends on
              the weakest skill it covers and says so in words when it gets
              there, which is one question of warning. The measure already
              shows how far along the run is, so the one place that can show
              the ending COMING is the far end of it: the final slot is
              tinted from the first question on, and the fill swallows it
              when the reader arrives. No tint when there is no last one,
              which is any reader without a record. */}
          {bossState && (
            <div style={{ position:"absolute", top:0, right:0, bottom:0,
                          width:`${100 / Math.max(1, questions.length)}%`,
                          background:`${pal.warm}59`, borderRadius:3 }}/>
          )}
          {/* AND THE FIRST SLOT, FOR THE SAME REASON AT THE OTHER END. The
              run now opens on the strongest skill it asks about, which is
              the warm-up a session is supposed to have, and the two ends of
              the measure are what make it read as a shape rather than as a
              queue. In the sage rather than the warm: the far end is the
              thing to come back for and the near end is the thing you
              already own, and they are not the same kind of slot.
              It is swallowed by the fill the moment the reader moves on,
              which is exactly right: a warm-up stops being news. */}
          {opening.warm && (
            <div style={{ position:"absolute", top:0, left:0, bottom:0,
                          width:`${100 / Math.max(1, questions.length)}%`,
                          background:`${pal.sage}59`, borderRadius:3 }}/>
          )}
          <motion.div animate={{ width:`${((questionsShown-1)/questions.length)*100}%` }}
            transition={{ duration:0.4 }}
            /* position:relative so the fill paints OVER the tinted last
               slot rather than under it: an absolutely positioned sibling
               paints above an in-flow one, and the tint would otherwise sit
               on top of the finished measure as a pale stripe. */
            style={{ height:"100%", background:pal.warm, borderRadius:3,
                     position:"relative" }}/>
        </div>
      </div>

      {/* Question.
          The card slides in from +40px and out to -40px, which for the length
          of the transition makes the page wider than the viewport: on a 360px
          phone that is a horizontal scrollbar flashing on every question.
          overflow-x:clip contains the travel without making this a scroll
          container, and clip (unlike hidden) leaves the y axis visible, so
          nothing below is cut off. */}
      <div style={{ overflowX:"clip", overflowY:"visible" }}>
      <AnimatePresence mode="wait">
        <motion.div key={questionsShown}
          initial={{ opacity:0, x:40 }} animate={{ opacity:1, x:0 }}
          exit={{ opacity:0, x:-40 }} transition={{ duration:0.22 }}>

          {/* ONE CARD IS THE QUESTION, AND THE QUESTION IS AT THE TOP OF IT.
              What was here before was four loose things stacked on the page
              background with nothing holding them together: a picture, a
              line of small caps, the ask, and then the options. Nothing on
              the screen said where the question stopped and the answering
              began, which is what Simone read as "non si capisce dove e
              posta la domanda".
              Two changes, and they are the same change. The ask, its mode
              label and its picture are now inside one card; the options sit
              on the page under it. A card you read, tiles you press.
              And the ask comes BEFORE the picture. Measured at 390, the old
              order put a parabola on screen at 720px and the sentence that
              says what to do with it at 986px, 142px under the fold: the
              reader met the drawing before knowing what was being asked of
              it. A picture answers a question, so the question goes first. */}
          {/* tabIndex -1 keeps the card out of the tab order and lets the
              per-question reset above put the focus on it. outline none
              because this focus is never asked for by a reader pressing
              Tab: a ring would appear around the whole card on arrival,
              every question, for a press nobody made. */}
          <div ref={cardRef} tabIndex={-1}
               style={{ borderRadius:20, border:`1.5px solid ${pal.bdr}`,
                        background:pal.card, overflow:"hidden", outline:"none",
                        boxShadow: dark ? "none" : "0 4px 18px rgba(60,40,20,0.05)",
                        padding:"0.95rem 0.95rem 0.95rem", marginBottom:"1rem" }}>
            {/* The mode and the difficulty on one line. "Choose the correct
                answer" was 25 characters of letter-spaced caps and took two
                lines on a phone, directly under the difficulty dots; the
                label only has to say which KIND of answer is wanted. */}
            {/* ── THE LAST ONE ───────────────────────────────────────────
                Announced before it is asked, because a boss nobody is told
                about is just another question. What it says is the truth
                about how it was picked: the weakest skill this run covers,
                at the rating this reader is least likely to beat. In both
                run types now, a chapter's own and a mixed one, and only for
                a reader with a record, because chapterPool marks nothing
                otherwise. */}
            {q.__boss && (
              <div style={{ display:"flex", alignItems:"center", gap:"0.5rem", flexWrap:"wrap",
                            marginBottom:"0.55rem", padding:"0.45rem 0.7rem", borderRadius:10,
                            border:`1.5px solid ${pal.warm}`,
                            background: dark ? `${pal.warm}1c` : `${pal.warm}0d` }}>
                <span style={{ fontSize:"1.05rem" }} aria-hidden="true">🥊</span>
                <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.82rem)", fontWeight:800,
                               letterSpacing:"0.12em", textTransform:"uppercase",
                               color:pal.warmT }}>
                  {L("The last one", "L'ultima")}
                </span>
                <span style={{ fontSize:"0.95rem", color:pal.ink, lineHeight:1.5, minWidth:0 }}>
                  {skillLabel(q.__bossSkill || q.skill)}{L(", your weakest here, and rated above you.", ", il tuo punto più debole qui, e valutata sopra di te.")}
                </span>
              </div>
            )}
            {/* WRAPPING, SINCE THE RIGHT-HAND SIDE GREW. "CHOOSE ONE" beside
                "1023 v 1420 · A REACH" is wider than a 390 card, and the
                badge sets nowrap on its own parts, so what happened instead
                of a wrap was a clip: the verdict lost its last letters off
                the edge of the card. The row wraps now and the badge drops
                to its own line when it has to. */}
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between",
                          marginBottom:"0.5rem", gap:"0.3rem 0.6rem", flexWrap:"wrap" }}>
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.88rem)", fontWeight:800,
                            letterSpacing:"0.13em", textTransform:"uppercase",
                            color:pal.sandT, whiteSpace:"nowrap" }}>
                {q.type !== "mcq" ? L("Type it", "Scrivila")
                  : !blind ? L("Choose one", "Scegline una")
                  : feedback ? L("You typed it", "L'hai scritta")
                  : L("Options covered", "Opzioni coperte")}
              </div>
              <DifficultyBadge difficulty={q.difficulty} dark={dark} skill={q.skill}/>
            </div>

            {/* The row above already says what kind of answer is wanted, so
                AskBlock's own eyebrow would be a second label stacked on
                the first: two lines of small caps before the reader reaches
                a single word of the question. */}
            <AskBlock node={tQ(q)} given={q.given} col={pal.warmT || pal.warm} dark={dark} label=""/>

            {/* qText and revealed are what let the picture hold back a label
                that would answer the question: see maskAnswerLabels. */}
            {/* FULL BLEED INSIDE THE CARD. Sat inside the card's padding the
                picture lost 30px of width, and every word inside it is drawn
                in viewBox units, so a narrower box is smaller type: the tick
                numbers went from 11.2 to 10.3 rendered pixels the moment the
                card appeared around them. It reaches the card's own edges
                instead, which is both the width it had before and the way a
                figure wants to sit in a card. */}
            {/* AND THE BAND IS THE CARD'S WIDTH, NOT THE DRAWING'S. Capped at
                320 tall, the figure keeps its own shape and is narrower than
                a desktop card, and it sat at the left with the band ending
                where it did and the rest of the card white. The tint is on a
                full-width band now and the figure centres in it. */}
            <div style={{ margin:"0.95rem -0.95rem -0.95rem",
                          background: dark ? "linear-gradient(160deg,#1c1712,#161310)" : "linear-gradient(160deg,#fcf9f3,#f0eade)" }}>
            <PracticeVisual tag={q.visual} masked dark={dark} seed={q.skill || q.q}
                            viz={tViz({ ...q, viz: maskAnswerLabels(q.viz, q.q, !!feedback,
                                                                    q.options ? q.options[q.correct] : "") })}
                            bare style={{ margin:"0 auto", width:"100%",
                                          maxWidth:512, borderRadius:0, background:"transparent",
                                          // ON A DESKTOP THE PICTURE PUSHED THE ANSWERS OFF
                                          // THE SCREEN. Full bleed across an 860px card it
                                          // was 516px tall, and the first option landed at
                                          // 1095 in a 900px window: the reader had to scroll
                                          // to answer. The height stops at 320.
                                          maxHeight:320 }}/>
            </div>
          </div>

          {/* THE TWO OPTIONAL TOOLS, ON ONE LINE, AND NOT IN THE WAY.
              These were two dashed boxes stacked between the question and
              the answers, 110px of furniture that a reader meets before
              reaching a single option, and both read as fields to fill in
              rather than as things you may ignore. They are one quiet row
              now, under the question card and above the options, and they
              are plainly optional: smaller than the options, no fill, and
              they wrap instead of stacking. */}
          {!feedback && (
            (q.hint && !hintRevealedForCurrent && hintsLeft > 0) ||
            (q.type === "mcq" && !blind && blindable(q))
          ) && (
            <div style={{ display:"flex", flexWrap:"wrap", alignItems:"center",
                          gap:"0.5rem", marginBottom:"0.95rem" }}>
              {/* Hint: a whole-SESSION budget of 2 uses (see hintsUsed
                  above), never per-question. Re-reading an already-revealed
                  hint is free; the button itself disappears for good once
                  the session-wide budget is spent. */}
              {q.hint && !hintRevealedForCurrent && hintsLeft > 0 && (
                <motion.button whileHover={{ y:-1 }} whileTap={{ scale:0.98 }}
                  onClick={useHint}
                  style={{ display:"inline-flex", alignItems:"center", gap:"0.45rem",
                           minHeight:44, background:"none",
                           border:`1.5px dashed ${pal.sand}99`, borderRadius:999,
                           padding:"0.4rem 0.9rem", color:pal.sandT, fontSize:"0.98rem",
                           fontWeight:700, cursor:"pointer", fontFamily:"inherit" }}>
                  <span aria-hidden="true">&#128161;</span>
                  <span>{L("Hint", "Suggerimento")}</span>
                  <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.8rem)", fontWeight:800,
                                 background: dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.06)",
                                 padding:"0.12rem 0.4rem", borderRadius:6 }}>
                    {hintsLeft}
                  </span>
                </motion.button>
              )}

              {/* The offer, only where a typed answer can be matched back to
                  an option, and only before anything has been answered. */}
              {q.type === "mcq" && !blind && blindable(q) && (
                <motion.button whileHover={{ y:-1 }} whileTap={{ scale:0.98 }}
                  onClick={() => { setBlind(true); setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 60) }}
                  style={{ display:"inline-flex", alignItems:"center", minHeight:44,
                           background:"none", border:`1.5px dashed ${pal.sage}77`, borderRadius:999,
                           padding:"0.4rem 0.9rem", color:pal.sageT || pal.sage,
                           fontWeight:700, fontSize:"0.98rem", cursor:"pointer",
                           fontFamily:"inherit" }}>
                  {L("Cover the options", "Copri le opzioni")}
                </motion.button>
              )}
            </div>
          )}

          {/* A HINT IS ONE LINE, NOT A SCENE. Coach with its own bubble put
              Pi on a line of his own and the sentence in a second box
              inside this one: two frames, 240px of screen and a left bar
              twice, for two lines of text. It is the same strip the opener
              uses, which is the shape this app's coach already has
              everywhere else. */}
          {!feedback && q.hint && hintRevealedForCurrent && (
            <motion.div initial={{ opacity:0, y:6 }} animate={{ opacity:1, y:0 }}
              style={{ marginBottom:"1.15rem" }}>
              <PiSays text={typeof q.hint === "string" ? tField(q, "hint") : ""} mood="idle" dark={dark} bubble
                      size={44} speakNow id={`hint-${questionsShown}`} markCol={textSafe(pal.sage, dark)}>
                <span style={{ display:"block", fontSize:"1.18rem", lineHeight:1.55,
                               fontFamily:"'Fraunces',serif", color:pal.ink, fontWeight:400 }}>
                  {tField(q, "hint")}
                </span>
              </PiSays>
            </motion.div>
          )}

          {q.type === "mcq" && blind && !feedback && (
            <div style={{ marginBottom:"0.6rem" }}>
              <div style={{ display:"flex", gap:"0.7rem" }}>
                {/* A placeholder is not a name: it is a fallback some
                    assistive technology reads and all of it loses the moment
                    a digit is typed. The box where the whole answer goes
                    says what it is either way. */}
                <input ref={inputRef} value={blindVal}
                  aria-label={L("Your answer, in figures", "La tua risposta, in cifre")}
                  onChange={e => setBlindVal(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleBlind()}
                  placeholder={blindUnit(q) ? L(`Your answer, in figures (the ${blindUnit(q)} is optional)`, `La tua risposta, in cifre (${blindUnit(q)} facoltativo)`) : L("Your answer, in figures", "La tua risposta, in cifre")}
                  style={{ flex:"1 1 0",minWidth:0, padding:"0.85rem 1.2rem", borderRadius:12,
                           border:`1.5px solid ${pal.sage}`, background:pal.bg2,
                           color:pal.ink, fontSize:"1.05rem",
                           fontFamily:"'DM Mono',monospace", outline:"none" }}/>
                <motion.button whileHover={{ scale:1.04 }} whileTap={{ scale:0.96 }}
                  onClick={handleBlind}
                  style={{ background:pal.sageF, border:"none", borderRadius:12,
                           padding:"0.85rem 1.6rem", color:"#fff", fontSize:"1rem",
                           fontWeight:700, cursor:"pointer" }}>
                  {L("Check", "Verifica")}
                </motion.button>
              </div>
              <button onClick={() => { setBlind(false); setBlindVal("") }}
                // Underlined, so it reads as the way back it is rather than
                // as a grey caption under the box.
                style={{ background:"none", border:"none", padding:"0.6rem 0 0",
                         color:pal.ink2, fontSize:"1.02rem", cursor:"pointer",
                         textDecoration:"underline", textUnderlineOffset:"3px",
                         fontFamily:"inherit" }}>
                {L("Show me the options instead", "Mostrami invece le opzioni")}
              </button>
            </div>
          )}

          {q.type === "mcq" && (!blind || feedback) && (
            <div style={{ display:"flex", flexDirection:"column", gap:"0.7rem" }}>
              {q.options.map((opt, i) => (
                <OptionBtn key={i} label={tOpt(q, opt)} letter={String.fromCharCode(65+i)}
                  onClick={() => handleMCQ(i)}
                  state={optStates[i] ?? null}
                  dark={dark}/>
              ))}
            </div>
          )}

          {/* ── IN A MATCH, THE ONLY THING THAT HAPPENS IS THAT YOU MOVE ON ──
              One row, in the flow of the page rather than over it, saying
              that the answer is in and offering the way forward. It says
              nothing about the answer, which is the rule. Focus goes to the
              way forward so that Enter moves on, the same courtesy the
              verdict panel does in an ordinary run; the difference is that
              the page behind is not made inert, so the reader can still read
              back the question they just answered, which is exactly what a
              person does between questions.
              The last one says so, because "Next" on the last question of a
              match is a button that lies about what is behind it. */}
          {isMatch && feedback && (
            <motion.div initial={{ opacity:0, y:6 }} animate={{ opacity:1, y:0 }}
              style={{ display:"flex", alignItems:"center", justifyContent:"space-between",
                       gap:"0.8rem", flexWrap:"wrap", marginTop:"1rem",
                       background: dark ? "rgba(168,137,62,0.12)" : "rgba(168,137,62,0.08)",
                       borderTop:`1.5px solid ${pal.sand}3d`, borderRight:`1.5px solid ${pal.sand}3d`,
                       borderBottom:`1.5px solid ${pal.sand}3d`, borderLeft:`4px solid ${pal.sand}`,
                       borderRadius:16, padding:"0.75rem 0.9rem" }}>
              <span style={{ fontSize:"1.04rem", color:pal.ink2, minWidth:0 }}>
                {L("Answer in. You will see how it went at the end.", "Risposta data. Vedrai com'è andata alla fine.")}
              </span>
              <motion.button whileHover={{ scale:1.03 }} whileTap={{ scale:0.97 }}
                autoFocus onClick={continueNext}
                style={{ background:pal.warmF, border:"none", borderRadius:12,
                         padding:"0.8rem 1.4rem", color:"#fff", fontSize:"1rem",
                         fontWeight:700, cursor:"pointer", minHeight:44,
                         fontFamily:"inherit", whiteSpace:"nowrap" }}>
                {askedQuestions.length >= questions.length ? L("See the result →", "Vedi il risultato →") : L("Next →", "Avanti →")}
              </motion.button>
            </motion.div>
          )}

          {q.type === "num" && (
            <div style={{ display:"flex", gap:"0.7rem" }}>
              <input ref={inputRef} value={inputVal}
                aria-label={L("Type your answer", "Scrivi la tua risposta")}
                onChange={e => setInputVal(e.target.value)}
                onKeyDown={e => e.key==="Enter" && !feedback && handleNum()}
                disabled={!!feedback}
                placeholder={L("Type your answer", "Scrivi la tua risposta")}
                style={{ flex:"1 1 0",minWidth:0, padding:"0.85rem 1.2rem", borderRadius:12,
                         // THE BORDER WAS THE VERDICT. Sage for right, warm
                         // for wrong, on the box the reader had just typed
                         // into: in a match that is the answer given away by
                         // a colour. In a match it goes to the sand every
                         // locked control wears.
                         border:`1.5px solid ${feedback ? (isMatch ? pal.sand : (feedback.correct?pal.sage:pal.warm)) : pal.bdr}`,
                         background:pal.bg2, color:pal.ink, fontSize:"1.05rem",
                         fontFamily:"'DM Mono',monospace", outline:"none",
                         transition:"border-color 0.2s" }}/>
              {!feedback && (
                <motion.button whileHover={{ scale:1.04 }} whileTap={{ scale:0.96 }}
                  onClick={handleNum}
                  style={{ background:pal.warmF, border:"none", borderRadius:12,
                           padding:"0.85rem 1.6rem", color:"#fff", fontSize:"1rem",
                           fontWeight:700, cursor:"pointer" }}>
                  {L("Check", "Verifica")}
                </motion.button>
              )}
            </div>
          )}

        </motion.div>
      </AnimatePresence>
      </div>

      {/* Coach banner. NOT IN A MATCH: there is no verdict to show, so there
          is nothing that needs to cover the page, and the reader moves on
          with the row under the options instead. This panel is a modal with
          focus handling, an inert page behind it and an Escape route, all of
          which exist because it carries the answer; a match carries none and
          would be putting a modal on screen to say nothing. */}
      <AnimatePresence>
        {feedback && !isMatch && (
          <CoachBanner
            correct={feedback.correct}
            msg={feedback.msg}
            explanation={feedback.explanation}
            how={feedback.how}
            point={feedback.point}
            answerWas={feedback.answerWas}
            dark={dark}
            onContinue={continueNext}
            ratingEvent={feedback.ratingEvent}
            championMove={feedback.championMove}
            belief={feedback.belief}
            fromChapter={feedback.fromChapter}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
