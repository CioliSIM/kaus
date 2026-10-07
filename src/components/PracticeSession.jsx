import { useState, useEffect, useRef, Component } from "react"
import { createPortal } from "react-dom"
import { motion, AnimatePresence } from "framer-motion"
import { useSounds } from "./useSounds"
import { savePracticeResult } from "./useProgress"
import { CoachBanner, getCorrectMsg, getWrongMsg } from "./CoachMessage"
import Coach, { getMsg, PiSays } from "./Coach"
import { setCoachOverlayVisible } from "./CoachOverlay"
import { carryOver } from "./kausStorage"
import { recordAnswer, checkAchievements, getOverallRating, rankForPoints, RANKS } from "./useSkillRating"
// The second layer of the learner model. The skill rating above learns HOW
// GOOD you are; this learns WHAT YOU BELIEVE, from the one piece of
// evidence this app throws away at grading time: which wrong option you
// chose. See misconceptions.js for why that is worth anything here and
// nowhere else.
import { recordPick, isHeld } from "./useMisconceptions"
import { recordIdeas } from "./useEarnedIdeas"
import { markSeen } from "./useQuestionMemory"
import { offeredBy, tagForOption, getMisconception } from "./misconceptions"
import PracticeVisual from "./PracticeVisual"
import AskBlock from "./AskBlock"
import { checkNumeric } from "./checkNumeric"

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
            Something went wrong displaying your results.
          </div>
          <button onClick={this.props.onRecover}
            style={{ background:"#c8602a", border:"none", borderRadius:10,
                     padding:"0.8rem 2rem", color:"#fff", fontSize:"1rem",
                     fontWeight:700, cursor:"pointer" }}>
            Back to chapter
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

// Parse a number that may be written as a simple fraction ("1/2") or
// a plain decimal ("0.5"). parseFloat alone stops at the "/" character
// and silently returns the wrong value, so fractions need special handling.
function parseFraction(s) {
  const str = s.trim()
  const fracMatch = str.match(/^(-?\d+(?:\.\d+)?)\s*\/\s*(-?\d+(?:\.\d+)?)$/)
  if (fracMatch) {
    const num = parseFloat(fracMatch[1])
    const den = parseFloat(fracMatch[2])
    if (den !== 0) return num / den
  }
  return parseFloat(str)
}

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
  warm: dark ? "#d4703a" : "#c8602a", warmT: dark ? "#d4703a" : "#b3541f",
  sage: dark ? "#4a8070" : "#2d5a4e", sageT: dark ? "#569182" : "#2d5a4e",
  sand: dark ? "#b89848" : "#a8893e", sandT: dark ? "#b89848" : "#7f6626",
})

// ── Lives ─────────────────────────────────────────────────────────────────────
// `shake` flips true then false briefly whenever a life is lost, so the
// whole row flinches. A small physical acknowledgment of the miss, like a
// scoreboard buzzer, instead of the hearts silently blinking out.
function Lives({ lives, max = 3, shake }) {
  return (
    <motion.div
      animate={shake ? { x:[0,-6,6,-4,4,0] } : { x:0 }}
      transition={{ duration:0.4 }}
      style={{ display:"flex", gap:"0.3rem" }}>
      {Array.from({ length: max }).map((_, i) => (
        <motion.span key={i}
          animate={{ scale: i < lives ? 1 : 0.7, opacity: i < lives ? 1 : 0.25 }}
          transition={{ type:"spring", stiffness:300 }}
          style={{ fontSize:"1.2rem" }}>
          {i < lives ? "❤️" : "🖤"}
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
    ? { label:"Unstoppable", icon:"⚡", col:pal.warm }
    : streak >= 5
    ? { label:"On fire",     icon:"🔥", col:pal.warm }
    : { label:"In the zone", icon:"✨", col:pal.sand }
  return (
    <motion.div key={streak}
      initial={{ scale:0.5, opacity:0, y:6 }}
      animate={{ scale:1, opacity:1, y:0 }}
      transition={{ type:"spring", stiffness:420, damping:16 }}
      style={{ display:"flex", alignItems:"center", gap:"0.32rem",
               fontFamily:"'DM Mono',monospace", fontSize:"0.66rem", fontWeight:700,
               color:tier.col, letterSpacing:"0.06em", whiteSpace:"nowrap" }}>
      <span>{tier.icon}</span><span>{tier.label} · {streak}×</span>
    </motion.div>
  )
}

// ── Difficulty badge ──────────────────────────────────────────────────────────
// Makes the progressive-difficulty ramp visible rather than only felt:
// three dots fill in as the question gets harder, echoing a workout's
// increasing weight plates.
function DifficultyBadge({ difficulty, dark }) {
  const pal = P(dark)
  const d = difficulty || 1
  const cfg = d >= 3 ? { label:"Hard", col:pal.warm }
            : d === 2 ? { label:"Medium", col:pal.sand }
            : { label:"Easy", col:pal.sage }
  return (
    <div style={{ display:"flex", alignItems:"center", gap:"0.28rem" }}>
      {[1,2,3].map(i => (
        <span key={i} style={{ width:8, height:8, borderRadius:"50%",
          background: i<=d ? cfg.col : pal.bdr, display:"inline-block" }}/>
      ))}
      <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.82rem", fontWeight:800,
                     color:cfg.col, letterSpacing:"0.12em", textTransform:"uppercase",
                     marginLeft:"0.3rem" }}>
        {cfg.label}
      </span>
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
                 fontFamily:"'DM Mono',monospace", fontWeight:700, fontSize:"0.8rem",
                 color:pal.sageT, pointerEvents:"none" }}>
        +{pop.amount} pts{pop.combo ? ` · combo` : ""}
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
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.78rem", fontWeight:800,
                    letterSpacing:"0.1em", color:pal.sandT }}>PTS</div>
      <div style={{ flex:1, height:11, background:pal.bdr, borderRadius:6, overflow:"hidden" }}>
        <motion.div animate={{ width:`${pct}%` }} transition={{ duration:0.5, ease:"easeOut" }}
          style={{ height:"100%", background:pal.sand, borderRadius:6 }}/>
      </div>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.02rem", fontWeight:800, color:pal.ink }}>
        {xp}<span style={{ opacity:0.55 }}>/{maxXp}</span>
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
  if (state === "correct") { bg = dark?"#0d2b1f":"#e8f5ef"; brd=pal.sage; col=pal.sage; fw=700; accent=pal.sage }
  if (state === "wrong")   { bg = dark?"#2b150d":"#fdf0ec"; brd=pal.warm; col=pal.warm; accent=pal.warm }
  if (state === "reveal")  { bg = dark?"#0d2b1f":"#e8f5ef"; brd=pal.sage; col=pal.sage; fw=700; accent=pal.sage }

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
      style={{ background:bg, border:`2px solid ${brd}`, borderLeft:`6px solid ${accent}`,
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
    "Right. Nobody is timing this and nothing here goes on a record.",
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

const RUNS_KEY = carryOver("delta_practice_runs_v1", "kaus_practice_runs_v1")

function openerFor(n, moduleN) {
  let seen = 0
  try { seen = Number(localStorage.getItem(RUNS_KEY) || 0) } catch {}
  try { localStorage.setItem(RUNS_KEY, String(seen + 1)) } catch {}
  const pool = seen === 0 ? OPENERS.first
    : moduleN == null ? OPENERS.beliefs
    : n >= 12 ? OPENERS.long
    : OPENERS.back
  return pool[Math.floor(Math.random() * pool.length)]
}

const MIXED_ROUND = [
  "Some landed, some did not. That is what practice actually looks like.",
  "Half and half. The half you missed is the half worth rereading.",
  "A mixed round. Nothing wrong with that, it is where the work is.",
]
const ROUGH_ROUND = [
  "That one bit. The explanations are the part that pays, and you read them.",
  "Rough round. None of it is lost: the misses are what the next one is built from.",
  "Not the run you wanted. Come back to this chapter before you move on.",
]
let _lastPick = null
function pick(pool) {
  let v, n = 0
  do { v = pool[Math.floor(Math.random() * pool.length)]; n++ } while (v === _lastPick && n < 6)
  _lastPick = v
  return v
}

function CompletionScreen({ score, total, dark, onDone, ratingEvents = [], newAchievements = [], pointsEvent = null, doneLabel = "Back to module", beliefEvents = [], earnedPoints = [], onKeepIdeas = null }) {
  // The sentences outlive the session that produced them. Written once, on
  // the frame this screen first appears, so leaving by any route (the
  // button, the back arrow, closing the tab) still keeps them.
  useEffect(() => { onKeepIdeas && onKeepIdeas() }, [])
  const pal   = P(dark)
  const pct   = Math.round(score / total * 100)
  const { levelUp } = useSounds()

  const tierUps = ratingEvents.filter(e => e.tierChanged)
  const personalBests = ratingEvents.filter(e => e.isPersonalBest && !e.tierChanged)
  const rankedUp = pointsEvent?.rankedUp
  const hasMilestones = tierUps.length > 0 || personalBests.length > 0 || newAchievements.length > 0 || rankedUp

  useEffect(() => {
    if (pct >= 70 || hasMilestones) {
      try { levelUp() } catch (e) { console.warn("levelUp sound failed:", e) }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function skillLabel(id) {
    if (!id) return "Unknown skill"
    return id.split("-").map(w => w[0].toUpperCase()+w.slice(1)).join(" ")
  }

  return (
    <motion.div initial={{ opacity:0, scale:0.95 }} animate={{ opacity:1, scale:1 }}
      transition={{ type:"spring", stiffness:80 }}
      style={{ textAlign:"center", padding:"4rem 2rem", maxWidth:480, margin:"0 auto" }}>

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
                      : pct >= 34  ? pick(MIXED_ROUND)
                                   : pick(ROUGH_ROUND)}/>
      </div>
      <h2 style={{ fontFamily:"'Fraunces',serif", fontSize:"2rem", fontWeight:400,
                   color:pal.ink, marginBottom:"0.5rem" }}>
        {pct===100 ? "Perfect score." : pct>=70 ? "Strong performance." : "Keep training."}
      </h2>
      <div style={{ display:"flex", gap:0, justifyContent:"center",
                    border:`1px solid ${pal.bdr}`, borderRadius:14, overflow:"hidden",
                    maxWidth:420, margin:"1.5rem auto" }}>
        {(() => {
          // Score and Accuracy describe the session itself; Rating is the
          // one number that carries forward, the same live overall Elo
          // rating that determines rank (see useSkillRating.js). Like a
          // real chess rating it can be negative on a rough session rather
          // than ever-climbing, so it is shown with an explicit sign either
          // way and a small dip never reads as a rendering bug.
          const delta = pointsEvent?.delta ?? 0
          const tiles = [{l:"Score",v:`${score}/${total}`},{l:"Accuracy",v:`${pct}%`}]
          tiles.push({ l:"Rating", v:`${delta > 0 ? "+" : ""}${delta}` })
          return tiles
        })().map(({l,v},i,arr)=>(
          <div key={l} style={{ flex:1, padding:"1rem",
                                borderRight:i<arr.length-1?`1px solid ${pal.bdr}`:"none",
                                textAlign:"center" }}>
            <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.5rem",
                          color:pal.warmT, lineHeight:1 }}>{v}</div>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.48rem",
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
          style={{ maxWidth:380, margin:"0 auto 1.6rem", textAlign:"left" }}>
          {rankedUp && (
            <div style={{
              display:"flex", alignItems:"center", gap:"0.7rem",
              background: dark ? "#20140a" : "#fff3e6",
              border:`1.5px solid ${pointsEvent.rank.color}`, borderRadius:10,
              padding:"0.8rem 1rem", marginBottom:"0.5rem" }}>
              <span style={{ fontSize:"1.5rem" }}>{pointsEvent.rank.icon}</span>
              <div>
                <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1rem", color:pal.ink, fontWeight:600 }}>
                  New rank: {pointsEvent.rankAfter}
                </div>
                <div style={{ fontSize:"0.74rem", color:pal.ink2 }}>{pointsEvent.rank.blurb}</div>
              </div>
            </div>
          )}
          {tierUps.map((e,i) => (
            <div key={`tier-${i}`} style={{
              display:"flex", alignItems:"center", gap:"0.7rem",
              background: dark ? "#2b2410" : "#fdf6e3",
              border:`1px solid ${pal.sand}`, borderRadius:10,
              padding:"0.7rem 1rem", marginBottom:"0.5rem" }}>
              <span style={{ fontSize:"1.3rem" }}>🎖️</span>
              <div>
                <div style={{ fontFamily:"'Fraunces',serif", fontSize:"0.95rem", color:pal.ink }}>
                  {skillLabel(e.skill)}: {e.tierBefore} → {e.tierAfter}
                </div>
                <div style={{ fontSize:"0.74rem", color:pal.ink2 }}>Tier up: new ground.</div>
              </div>
            </div>
          ))}
          {personalBests.map((e,i) => (
            <div key={`pb-${i}`} style={{
              display:"flex", alignItems:"center", gap:"0.7rem",
              background: dark ? "#0d2b1f" : "#e8f5ef",
              border:`1px solid ${pal.sage}`, borderRadius:10,
              padding:"0.7rem 1rem", marginBottom:"0.5rem" }}>
              <span style={{ fontSize:"1.3rem" }}>📈</span>
              <div>
                <div style={{ fontFamily:"'Fraunces',serif", fontSize:"0.95rem", color:pal.ink }}>
                  {skillLabel(e.skill)}: personal best
                </div>
                <div style={{ fontSize:"0.74rem", color:pal.ink2 }}>
                  Rating {e.ratingBefore} → {e.ratingAfter}
                </div>
              </div>
            </div>
          ))}
          {newAchievements.map((a,i) => (
            <div key={`ach-${i}`} style={{
              display:"flex", alignItems:"center", gap:"0.7rem",
              background: dark ? "#2b1530" : "#f5e8fd",
              border:`1px solid #9a6fc7`, borderRadius:10,
              padding:"0.7rem 1rem", marginBottom:"0.5rem" }}>
              <span style={{ fontSize:"1.3rem" }}>{a.icon}</span>
              <div>
                <div style={{ fontFamily:"'Fraunces',serif", fontSize:"0.95rem", color:pal.ink }}>
                  Achievement unlocked: {a.name}
                </div>
                <div style={{ fontSize:"0.74rem", color:pal.ink2 }}>{a.desc}</div>
              </div>
            </div>
          ))}
        </motion.div>
      )}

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
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.72rem", fontWeight:800,
                        letterSpacing:"0.14em", textTransform:"uppercase", color:pal.ink2,
                        marginBottom:"0.6rem" }}>
            {earnedPoints.length === 1 ? "The idea you got right"
              : `The ${earnedPoints.length} ideas you got right`}
          </div>
          {earnedPoints.map((e, i) => (
            <div key={i} style={{ display:"flex", gap:"0.6rem", alignItems:"flex-start",
                                  borderLeft:`3px solid ${pal.sage}`, borderRadius:"0 8px 8px 0",
                                  background: dark ? "rgba(78,158,126,0.08)" : "rgba(45,90,78,0.05)",
                                  padding:"0.6rem 0.8rem", marginBottom:"0.4rem" }}>
              <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.8rem", fontWeight:800,
                             color:pal.sage, flexShrink:0, lineHeight:1.6 }}>
                {String(i + 1).padStart(2, "0")}
              </span>
              <span style={{ fontFamily:"'Fraunces',serif", fontSize:"1rem", fontWeight:600,
                             color:pal.ink, lineHeight:1.5, minWidth:0 }}>
                {e.point}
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
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.72rem", fontWeight:800,
                          letterSpacing:"0.14em", textTransform:"uppercase", color:pal.ink2,
                          marginBottom:"0.6rem" }}>
              What this session told Kaus
            </div>

            {acted.map(id => {
              const m = getMisconception(id)
              if (!m) return null
              return (
                <div key={`act-${id}`} style={{
                  background: dark ? "rgba(212,112,58,0.10)" : "rgba(200,96,42,0.06)",
                  border:`1px solid ${pal.warm}55`, borderLeft:`4px solid ${pal.warm}`,
                  borderRadius:10, padding:"0.8rem 0.95rem", marginBottom:"0.5rem" }}>
                  <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.02rem", fontWeight:700,
                                color:pal.ink, lineHeight:1.4, marginBottom:"0.3rem" }}>
                    {m.you}
                  </div>
                  <div style={{ fontSize:"0.92rem", color:pal.ink2, lineHeight:1.55 }}>
                    {m.but}
                  </div>
                </div>
              )
            })}

            {cleared.length > 0 && (
              <div style={{ fontSize:"0.92rem", color:pal.ink2, lineHeight:1.55,
                            marginTop: acted.length ? "0.6rem" : 0 }}>
                {cleared.length === 1
                  ? "One answer went clean past a trap you are still holding."
                  : `${cleared.length} answers went clean past traps you are still holding.`}
              </div>
            )}

            {/* The fast path, one line, and it belongs here rather than
                only on the map, because this is the moment a disagreement
                is actually felt. With only the slow path, a reader who has
                just been told they believe something and disagrees has
                nothing to do but wait three days. */}
            {acted.length > 0 && (
              <div style={{ fontSize:"0.92rem", color:pal.ink2, lineHeight:1.55,
                            marginTop:"0.6rem" }}>
                {/* Said once, and said as a shape rather than a count.
                    "Three clean answers across three days" is not right:
                    clean answers are worth a whole one each, ordinary ones
                    less, and the last of them has to land at least three
                    days after the slip. */}
                Closing one the ordinary way takes several clean answers, on different
                days, ending at least three days after the slip. If you read that back
                and it is simply not what you think, the map lets you say so and settle
                it in a single question.
              </div>
            )}

            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.76rem", color:pal.ink2,
                          marginTop:"0.8rem", opacity:0.85 }}>
              The whole map is on your skills page.
            </div>
          </motion.div>
        )
      })()}

      <motion.button whileHover={{ scale:1.04 }} whileTap={{ scale:0.96 }}
        onClick={onDone}
        style={{ background:pal.warm, border:"none", borderRadius:12,
                 padding:"0.9rem 2.2rem", color:"#fff", fontSize:"1rem",
                 fontWeight:700, cursor:"pointer",
                 boxShadow:"0 6px 20px rgba(200,96,42,0.3)" }}>
        {doneLabel}
      </motion.button>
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
// `blindNormal` is the one place a number is read, and both the gate and
// the parser go through it, because a gate and a parser that disagree
// break the mode: a gate accepting "10,000" as a plain number while the
// parser turns it into 10 marks the right answer wrong on the 4-digit-PIN
// question and marks 10 right. A comma with exactly three digits after it
// is a group separator and goes; any comma still standing is a decimal
// point, so both "10,000" and "1,5" read the way they were written.
function blindNormal(text) {
  return String(text)
    .replace(/[−–—]/g, "-")
    .replace(/\s+/g, "")
    .replace(/,(?=\d{3}(?:\D|$))/g, "")
    .replace(",", ".")
}
// A question whose options are one number wearing the SAME unit is
// answerable in figures too: "80°", "€8,954", "14.1%". The unit has to be
// identical on every option, so a bare number can never be ambiguous, and
// the reader may type it with the unit or without.
//
// Anchored and validated, not coerced: Number() would happily read "1e3"
// and "0x10", neither of which is an answer anybody means to type.
const BLIND_UNIT = /^([$£€]?)([+-]?\d+(?:\.\d+)?)(%|°|cm²|cm|m²|m|km|units?|pts?)?$/
function blindParts(text) {
  return blindNormal(text).match(BLIND_UNIT)
}
function blindable(q) {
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
const BLIND_TOL = 0.005
function blindMatch(q, text) {
  const v = blindValue(text)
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

export default function PracticeSession({ questions, moduleN, dark, onDone, doneLabel }) {
  const pal    = P(dark)
  const sounds = useSounds()
  const inputRef = useRef(null)

  // Home and the module both swap this component in where the page was, so
  // the window keeps whatever scroll position the reader had and a run can
  // open halfway down its own first question. Reset here rather than at
  // each call site, so every door into practice behaves the same.
  useEffect(() => {
    try { window.scrollTo({ top: 0, behavior: "auto" }) } catch {}
  }, [])

  const [opener] = useState(() => openerFor(questions.length, moduleN))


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
  const poolRef = useRef(null)
  const [askedQuestions, setAskedQuestions] = useState(() => {
    const initialPool = questions.map((qq, i) => ({ ...qq, __pid: i }))
    const first = pickFromPool(initialPool, 1)
    poolRef.current = first ? initialPool.filter(x => x.__pid !== first.__pid) : initialPool
    return first ? [first] : []
  })

  // Pressing Continue swaps the next question into the same place, so the
  // window keeps whatever position the explanation panel left it at, and a
  // long explanation leaves the reader looking at the middle of a question
  // they have not read the start of. The mount scroll above only covers
  // arriving at a run. Keyed on how many questions have been asked, so it
  // fires once per advance and on no other state change.
  const asked = askedQuestions.length
  useEffect(() => {
    if (asked <= 1) return
    try { window.scrollTo({ top: 0, behavior: "smooth" }) } catch {}
  }, [asked])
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
  // shownAtRef records when the current question came on screen. It is read
  // only as a modulation of evidence a pick has already produced: a fast
  // wrong answer is a belief held with confidence, a slow one is closer to
  // not knowing. It never creates an entry on its own.
  const shownAtRef = useRef(Date.now())

  useEffect(() => {
    setOptStates({})
    setFeedback(null)
    setInputVal("")
    setBlind(false)
    setBlindVal("")
    setHintRevealedForCurrent(false)
    shownAtRef.current = Date.now()
    setTimeout(() => inputRef.current?.focus(), 80)
  }, [askedQuestions.length])

  function registerAnswer(correct, explanation, pickedIndex = null) {
    // Remembered here rather than when the question appears, so closing the
    // tab on question two does not mark the rest as met.
    try { markSeen(q) } catch { /* storage is never load-bearing */ }
    if (feedback) return
    // Streak and lives have to be known before XP is computed, since the
    // combo bonus below depends on the *new* streak, not the one before
    // this answer. Computed here too so Pi's reaction can reference what
    // just happened (a streak, a last life) instead of a random line.
    const nextStreak = correct ? currentStreak + 1 : 0
    const nextLives  = correct ? lives : lives - 1
    const coach = correct ? getCorrectMsg(nextStreak, q?.skill) : getWrongMsg(nextLives, q?.skill)
    const justRecoveredFromWrong = correct && lastAnswerWrongRef.current
    if (correct) {
      sounds.correct()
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
      setXp(x => x + gained)
      setPointPop({ amount: gained, combo: comboBonus > 0, key: `${askedQuestions.length}-${Date.now()}` })
    } else {
      sounds.wrong()
      setLives(l => l - 1)
      setLivesShake(true)
      setTimeout(() => setLivesShake(false), 450)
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
    try {
      const offered = offeredBy(q)
      const picked = (!correct && pickedIndex != null && q?.options)
        ? tagForOption(q, q.options[pickedIndex]) : null
      if (offered.length || picked) {
        recordPick({
          offered, picked, correct,
          ms: Date.now() - shownAtRef.current,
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

    let ratingEvent = null
    if (q?.skill) {
      try {
        ratingEvent = recordAnswer(q.skill, q.difficulty || 2, correct)
        if (ratingEvent.isPersonalBest || ratingEvent.tierChanged) {
          setSessionRatingEvents(evts => [...evts, { skill: q.skill, ...ratingEvent }])
        }
      } catch (e) {
        console.warn("Skill rating update failed:", e)
        ratingEvent = null
      }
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

    // The Champion Move is an elegant alternative path to the answer, shown
    // only on a wrong answer. Right after the sting of getting it wrong is
    // when a better player's move lands hardest and sticks longest.
    const championMove = !correct ? q?.championMove : null

    // `point` is the sentence worth keeping, and it shows on a wrong answer
    // too, which is the order the Learn slides use. Read off the question
    // here rather than threaded through registerAnswer's signature, which
    // four call sites would all have had to grow.
    //
    // `answerWas` exists because the feedback panel covers the options, so
    // a reader who got it wrong would otherwise be told at length why an
    // answer was right without ever being told which one it was.
    const answerWas = !correct
      ? (Array.isArray(q?.options) && Number.isInteger(q?.correct) ? q.options[q.correct]
         : (q?.answer != null ? q.answer : null))
      : null
    setFeedback({ correct, explanation, how: q?.how || null, point: q?.point || null, answerWas,
                  msg: coach.text, sub: coach.sub, ratingEvent, championMove })
  }

  // MCQ
  // A typed answer is graded as whichever option it turns out to be.
  // Matching nothing is wrong and tags nothing, which is the honest
  // reading: a number nobody offered is not evidence for a named belief.
  function handleBlind() {
    if (feedback || !blindVal.trim()) return
    const i = blindMatch(q, blindVal)
    if (i >= 0) { handleMCQ(i); return }
    sounds.click()
    setOptStates({ [q.correct]: "reveal" })
    registerAnswer(false, q.explanation, null)
  }

  function handleMCQ(i) {
    if (feedback) return
    sounds.click()
    const correct = i === q.correct
    const states  = { [i]: correct ? "correct" : "wrong" }
    if (!correct) states[q.correct] = "reveal"
    setOptStates(states)
    registerAnswer(correct, q.explanation, i)
  }

  // Numeric
  // Graded here. See checkNumeric.js for why no server call sits in front
  // of this.
  function handleNum() {
    if (!inputVal.trim() || feedback) return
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
    const next = pickFromPool(poolRef.current, targetDifficulty)
    if (!next) return // pool exhausted; lengths match, so never expected
    poolRef.current = poolRef.current.filter(x => x.__pid !== next.__pid)
    setAskedQuestions(aq => [...aq, next])
  }

  function useHint() {
    if (hintRevealedForCurrent || hintsUsed >= 2) return
    setHintsUsed(h => h + 1)
    setHintRevealedForCurrent(true)
  }

  // Continue after feedback
  function continueNext() {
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
          onKeepIdeas={() => { try { recordIdeas(earnedPoints) } catch {} }}
          dark={dark} onDone={onDone}
          ratingEvents={sessionRatingEvents}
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

  const hintsLeft = Math.max(0, 2 - hintsUsed)
  const questionsShown = askedQuestions.length

  return (
    <div style={{ maxWidth:880, margin:"0 auto", paddingBottom:140 }}>

      {/* Pi at the door. One line, spoken once, and it knows which of four
          situations the reader is in. It sits above the scoreboard because
          the first thing in a room should be the person in it. */}
      {questionsShown === 1 && !feedback && (
        <motion.div initial={{ opacity:0, y:-8 }} animate={{ opacity:1, y:0 }}
          transition={{ duration:0.45 }}
          style={{ marginBottom:"1.2rem", padding:"0.75rem 1rem 0.75rem 0.85rem",
                   background: dark ? "rgba(45,90,78,0.14)" : "rgba(45,90,78,0.07)",
                   border:`1.5px solid ${pal.sage}3d`, borderLeft:`4px solid ${pal.sage}`,
                   borderRadius:16 }}>
          <PiSays text={opener} mood="idle" dark={dark} size={46} speakNow id="practice-open"
            markCol={pal.sage}>
            <span style={{ fontSize:"1.12rem", lineHeight:1.6, color:pal.ink, fontWeight:600 }}>
              {opener}
            </span>
          </PiSays>
        </motion.div>
      )}

      {/* Header: a soft pill HUD instead of bare text on the page, like a
          game's stat bar rather than a form's status line. */}
      {/* The row wraps, with a row gap, so the scoreboard reflows onto two
          lines instead of losing its last item. At a readable size for
          every number in it, an unwrapped row is wider than a 390px phone
          and the counter falls off the right edge. */}
      <div style={{ display:"flex", alignItems:"center", gap:"0.9rem", rowGap:"0.55rem",
                    flexWrap:"wrap",
                    background:pal.card, border:`1px solid ${pal.bdr}`,
                    borderRadius:18, padding:"0.75rem 1rem",
                    boxShadow: dark ? "0 2px 10px rgba(0,0,0,0.25)" : "0 2px 10px rgba(60,40,20,0.06)",
                    marginBottom:"1.5rem" }}>
        <Lives lives={lives} shake={livesShake}/>
        <AnimatePresence mode="wait">
          <ComboLabel streak={currentStreak} dark={dark}/>
        </AnimatePresence>
        <XPBar xp={xp} maxXp={maxXp} dark={dark}/>
        <PointPopup pop={pointPop} dark={dark}/>
        {/* These two carry their own quiet labels, so the hint count and
            the question counter stop being bare digits floating in a bar.
            At 0.6rem, nine pixels on a laptop, a number the reader is meant
            to act on is smaller than the body text around it. */}
        <div style={{ display:"flex", alignItems:"center", gap:"0.4rem",
                      fontFamily:"'DM Mono',monospace", fontSize:"1.02rem", fontWeight:800,
                      color:pal.sandT, whiteSpace:"nowrap" }}>
          <span style={{ fontSize:"1.1rem" }}>💡</span>
          <span>{hintsLeft}</span>
          <span style={{ fontSize:"0.76rem", fontWeight:700, opacity:0.75, letterSpacing:"0.06em" }}>left</span>
        </div>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.02rem", fontWeight:800,
                      color:pal.ink2, whiteSpace:"nowrap" }}>
          {questionsShown}<span style={{ opacity:0.55 }}>/{questions.length}</span>
        </div>
      </div>

      {/* Progress bar */}
      <div style={{ height:5, background:pal.bdr, borderRadius:3, overflow:"hidden", marginBottom:"2rem" }}>
        <motion.div animate={{ width:`${((questionsShown-1)/questions.length)*100}%` }}
          transition={{ duration:0.4 }}
          style={{ height:"100%", background:pal.warm, borderRadius:3 }}/>
      </div>

      {/* Question */}
      <AnimatePresence mode="wait">
        <motion.div key={questionsShown}
          initial={{ opacity:0, x:40 }} animate={{ opacity:1, x:0 }}
          exit={{ opacity:0, x:-40 }} transition={{ duration:0.22 }}>

          <PracticeVisual tag={q.visual} viz={q.viz} dark={dark} seed={q.skill || q.q}/>

          {/* The set-up is separated from the ask, figures and expressions
              are picked out in mono and in the accent colour, and the
              instruction above is legible rather than the 0.54rem that is
              smaller than anything else on the page. Same treatment the
              Learn challenges get. */}
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between",
                        marginBottom:"0.7rem", gap:"0.6rem" }}>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.92rem", fontWeight:800,
                          letterSpacing:"0.14em", textTransform:"uppercase",
                          color:pal.sandT }}>
              {q.type !== "mcq" ? "Type your answer"
                : !blind ? "Choose the correct answer"
                : feedback ? "You typed it"
                : "Type it, the options are covered"}
            </div>
            <DifficultyBadge difficulty={q.difficulty} dark={dark}/>
          </div>

          <div style={{ marginBottom:"1.2rem" }}>
            {/* The row above already says "choose the correct answer", so
                AskBlock's own eyebrow would be a second label stacked on
                the first: two lines of small caps before the reader reaches
                a single word of the question. */}
            <AskBlock node={q.q} col={pal.warmT || pal.warm} dark={dark} label={null}/>
          </div>

          {/* Hint: a whole-SESSION budget of 2 uses (see hintsUsed above),
              never per-question. Re-reading an already-revealed hint is
              free; the button itself disappears for good once the
              session-wide budget is spent. */}
          {!feedback && q.hint && (
            hintRevealedForCurrent ? (
              <motion.div initial={{ opacity:0, y:6 }} animate={{ opacity:1, y:0 }}
                style={{ marginBottom:"1.2rem", background: dark?"rgba(45,90,78,0.12)":"rgba(45,90,78,0.06)",
                         border:`1.5px solid ${pal.sage}`, borderRadius:14, padding:"0.6rem 0.9rem" }}>
                <Coach mood="idle" message={q.hint} size={36} showBubble={true} autoSpeak dark={dark}/>
              </motion.div>
            ) : hintsLeft > 0 && (
              <motion.button whileHover={{ scale:1.03 }} whileTap={{ scale:0.97 }}
                onClick={useHint}
                style={{ display:"flex", alignItems:"center", gap:"0.5rem",
                         background:"none", border:`1.5px dashed ${pal.sand}`, borderRadius:12,
                         padding:"0.7rem 1.15rem", color:pal.sandT, fontSize:"1.04rem", fontWeight:700,
                         cursor:"pointer", fontFamily:"inherit", marginBottom:"1.2rem" }}>
                <span>💡 Ask Pi for a hint</span>
                <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.84rem", fontWeight:800,
                               background: dark?"rgba(255,255,255,0.08)":"rgba(0,0,0,0.06)",
                               padding:"0.15rem 0.45rem", borderRadius:6 }}>
                  {hintsLeft} left
                </span>
              </motion.button>
            )
          )}

          {/* The offer, only where a typed answer can be matched back to an
              option, and only before anything has been answered. */}
          {q.type === "mcq" && !feedback && !blind && blindable(q) && (
            <button onClick={() => { setBlind(true); setTimeout(() => inputRef.current?.focus(), 60) }}
              style={{ background:"none", border:`1.5px dashed ${pal.sage}88`, borderRadius:11,
                       padding:"0.66rem 1.1rem", marginBottom:"0.9rem", color:pal.sage,
                       fontWeight:700, fontSize:"1.04rem", cursor:"pointer",
                       fontFamily:"inherit" }}>
              Cover the options and type it
            </button>
          )}

          {q.type === "mcq" && blind && !feedback && (
            <div style={{ marginBottom:"0.6rem" }}>
              <div style={{ display:"flex", gap:"0.7rem" }}>
                <input ref={inputRef} value={blindVal}
                  onChange={e => setBlindVal(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleBlind()}
                  placeholder={blindUnit(q) ? `Your answer, in figures (the ${blindUnit(q)} is optional)` : "Your answer, in figures"}
                  style={{ flex:1, padding:"0.85rem 1.2rem", borderRadius:12,
                           border:`1.5px solid ${pal.sage}`, background:pal.bg2,
                           color:pal.ink, fontSize:"1.05rem",
                           fontFamily:"'DM Mono',monospace", outline:"none" }}/>
                <motion.button whileHover={{ scale:1.04 }} whileTap={{ scale:0.96 }}
                  onClick={handleBlind}
                  style={{ background:pal.sage, border:"none", borderRadius:12,
                           padding:"0.85rem 1.6rem", color:"#fff", fontSize:"1rem",
                           fontWeight:700, cursor:"pointer" }}>
                  Check
                </motion.button>
              </div>
              <button onClick={() => { setBlind(false); setBlindVal("") }}
                style={{ background:"none", border:"none", padding:"0.55rem 0 0",
                         color:pal.ink2, fontSize:"0.98rem", cursor:"pointer",
                         fontFamily:"inherit" }}>
                show me the options instead
              </button>
            </div>
          )}

          {q.type === "mcq" && (!blind || feedback) && (
            <div style={{ display:"flex", flexDirection:"column", gap:"0.7rem" }}>
              {q.options.map((opt, i) => (
                <OptionBtn key={i} label={opt} letter={String.fromCharCode(65+i)}
                  onClick={() => handleMCQ(i)}
                  state={optStates[i] ?? null}
                  dark={dark}/>
              ))}
            </div>
          )}

          {q.type === "num" && (
            <div style={{ display:"flex", gap:"0.7rem" }}>
              <input ref={inputRef} value={inputVal}
                onChange={e => setInputVal(e.target.value)}
                onKeyDown={e => e.key==="Enter" && !feedback && handleNum()}
                disabled={!!feedback}
                placeholder="Type your answer…"
                style={{ flex:1, padding:"0.85rem 1.2rem", borderRadius:12,
                         border:`1.5px solid ${feedback ? (feedback.correct?pal.sage:pal.warm) : pal.bdr}`,
                         background:pal.bg2, color:pal.ink, fontSize:"1.05rem",
                         fontFamily:"'DM Mono',monospace", outline:"none",
                         transition:"border-color 0.2s" }}/>
              {!feedback && (
                <motion.button whileHover={{ scale:1.04 }} whileTap={{ scale:0.96 }}
                  onClick={handleNum}
                  style={{ background:pal.warm, border:"none", borderRadius:12,
                           padding:"0.85rem 1.6rem", color:"#fff", fontSize:"1rem",
                           fontWeight:700, cursor:"pointer" }}>
                  Check
                </motion.button>
              )}
            </div>
          )}

        </motion.div>
      </AnimatePresence>

      {/* Coach banner */}
      <AnimatePresence>
        {feedback && (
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
          />
        )}
      </AnimatePresence>
    </div>
  )
}
