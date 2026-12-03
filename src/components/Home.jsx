import { useState, useEffect, useRef, useMemo, Suspense } from "react"
import LangSwitch from "./LangSwitch"
import { L, L as tr, chName, catName, isIt, markItalian } from "./lang"
import { motion, AnimatePresence } from "framer-motion"
import { getProgress, getPctForModule, getModuleStats, onboardingInviteDue, dismissOnboardingPrompt} from "./useProgress"
import { getRecommendation } from "./recommend"
import { getRankProgress, getOverallRating, rankForPoints, getAllSkills, RANKS, dueSkills, RANK_BLURB_IT } from "./useSkillRating"
import KausMark from "./KausMark"
import Glyph from "./glyphs"
// React.lazy with one retry and a last-resort reload. See lazyRetry.js.
import lazyRetry from "./lazyRetry"
// THE SEASON IS NO LONGER ON THIS PAGE. seasonRead.js and Season.jsx are
// untouched and nothing about a season was ever stored, so bringing it back
// is one import and one line. Simone, looking at the strip on the home:
// «non mi piace, al momento lo ritengo inutile e lo devi rimuovere».
// THE SESSION FOR TODAY. todayPick.js chooses the three things out of the
// record and says why each is there; Today.jsx is how they look; trainingLog
// is the diary that answers "what did I actually do this week".
import Today from "./Today"
import { todaySheet, newSheet } from "./todayPick"
import { lastDays, weekBefore, totals, sessionsIn, streakFrom, usualSession } from "./trainingLog"
// A session only ever appears after a press, and it carries the whole
// practice runner and its figures with it. Held statically it would ride in
// the entry bundle, so the landing page would pay for a screen most visits
// never reach. The dynamic import lands in the same chunk graph as the
// question pool fetched by the two handlers below, so a session arrives in
// one round trip rather than two.
const PracticeSession = lazyRetry(() => import("./PracticeSession"))
import { ModuleCard, textSafe } from "./PlayCard"
import { whiteOn } from "./textSafe"
import { ctaStyle } from "./cta"
import { startChapter } from "./startPick"
import { skillLabel } from "./skillLabel"
import { glide } from "./pageTop"
import MindProfile from "./MindProfile"
import { groupByChapter, CHAPTER_SIZE, CHAPTERS, chapterOf, CHAPTER_ORDER, chapterColor } from "./skillChapters"
import { getLiveBeliefs, dueBeliefs } from "./useMisconceptions"
// beliefSpine went with chaptersOpen, the retired count that walked the
// spine on every render of this page. The import stayed behind it for one
// round, which is how a module stays in a bundle for nothing.
import { getMisconception, beliefExists } from "./misconceptions"
import { mergeDue } from "./reviewSchedule"
import { useBeliefText } from "./useBeliefText"
import { saveRecord, readRecord, writeRecord } from "./record"
import { storageTrouble, onStorageChange, persistedNow, readPersisted, recordSavedAt, daysSinceSaved } from "./storageHealth"
import BackPill from "./BackPill"
import PiArrival from "./PiArrival"
import { ShareCardAction } from "./BeliefShare"
import VoicesPanel from "./VoicesPanel"
import { Btn, Dial, rankBandOf, RunTerms } from "./ui"
import { track, MEASURING, EVENTS, EVENTS_IT, EVENT_COUNT_WORD, EVENT_COUNT_WORD_IT, measurementOff, setMeasurementOff } from "./measure"
import { ModuleMotif } from "./moduleMotif"

// The Formspree endpoint the feedback box at the bottom of the page posts
// to. Emptied out, the form still works: it tells the visitor it is not
// connected yet instead of silently losing the message.
// What record.js says when a file will not go back in, in Italian.
const WHY_IT = {
  "That file is not readable as a record.": "Quel file non si può leggere come registro.",
  "That file was not written by Kaus.": "Quel file non l'ha scritto Kaus.",
  "That record is empty.": "Quel registro è vuoto.",
  "There is nothing in that file Kaus can use.": "In quel file non c'è niente che Kaus possa usare.",
}
const FEEDBACK_ENDPOINT = "https://formspree.io/f/mkjnwkbo"

// Darkens a hex colour by a fraction (0-1), to lift module-title contrast
// against the light card background. The Algebra, Geometry, Discrete and
// Foundations title colours (orange, purple, tan, brown) are too bright to
// read on a light card; Analysis and Applied already clear it and are left
// untouched. A plain RGB scale-down rather than a proper HSL step is enough
// here, because every module colour is a mid-tone and not near-black or
// near-white.
function darken(hex, amt) {
  const n = parseInt(hex.slice(1), 16)
  const r = Math.max(0, Math.round(((n >> 16) & 255) * (1 - amt)))
  const g = Math.max(0, Math.round(((n >> 8) & 255) * (1 - amt)))
  const b = Math.max(0, Math.round((n & 255) * (1 - amt)))
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`
}

const MODULES = [
  { n:1,  name:"Quadratic Equations",    cat:"Algebra",     color:"#c8602a", icon:"⚡",
    desc:"Parabolas, the discriminant, the quadratic formula. Where algebra meets geometry." },
  { n:2,  name:"Quadratic Inequalities", cat:"Algebra",     color:"#c8602a", icon:"⚖️",
    desc:"When does a parabola sit above zero? Sign charts and the logic of intervals." },
  { n:3,  name:"Systems of Equations",   cat:"Algebra",     color:"#c8602a", icon:"🔗",
    desc:"Substitution, elimination, the determinant. Whether an answer exists at all, decided before you go looking." },
  { n:4,  name:"Polynomials",            cat:"Algebra",     color:"#c8602a", icon:"🌊",
    desc:"The factor theorem, roots, the candidate list. And how a polynomial imitates any smooth curve closely enough to pass for it." },
  { n:5,  name:"Function Analysis",      cat:"Analysis",    color:"#2d5a4e", icon:"🔍",
    desc:"Domain, range, composition, inverses, symmetry and asymptotes. The anatomy of any function." },
  { n:6,  name:"Sequences",             cat:"Analysis",    color:"#2d5a4e", icon:"🔁",
    desc:"Arithmetic, geometric, Fibonacci. Convergence and the sum of infinite series." },
  { n:7,  name:"Limits",                cat:"Analysis",    color:"#2d5a4e", icon:"🎯",
    desc:"0/0 and what it hides. The foundation of all calculus: approached, never reached." },
  { n:8,  name:"Trigonometry",          cat:"Geometry",    color:"#7b6fb0", icon:"🌀",
    desc:"The unit circle, identities, Euler’s formula. Why every wave there is, is built out of sines." },
  { n:9,  name:"Analytic Geometry 2D",  cat:"Geometry",    color:"#7b6fb0", icon:"📍",
    desc:"Lines, circles, conics. Descartes’s idea that turned geometry into algebra." },
  { n:10, name:"Logarithms & Exp",      cat:"Analysis",    color:"#2d5a4e", icon:"📉",
    desc:"Compound interest, radioactive decay, the number e. Exponential growth made precise." },
  { n:11, name:"Combinatorics",         cat:"Discrete",    color:"#a8893e", icon:"🧩",
    desc:"Permutations, combinations, arrangements. Binomial theorem, Tartaglia’s triangle, and the wonders of counting." },
  { n:12, name:"Probability",           cat:"Discrete",    color:"#a8893e", icon:"🎲",
    desc:"Long-run frequency, conditional probability, Bayes’ theorem, expected value. Three problems whose obvious answers are all wrong." },
  { n:13, name:"Complex Numbers",       cat:"Algebra",     color:"#c8602a", icon:"🌌",
    desc:"√(−1), and why inventing it was not cheating. The complex plane, Euler’s formula, De Moivre." },
  { n:14, name:"Euclidean Geometry",    cat:"Geometry",    color:"#7b6fb0", icon:"📏",
    desc:"Euclid’s five axioms, triangle theorems, circle theorems. 2,300 years of pure logic." },
  { n:15, name:"Number Theory",         cat:"Discrete",    color:"#a8893e", icon:"🔑",
    desc:"Primes, modular arithmetic, Fermat’s little theorem, RSA. And questions a child can ask that nobody has answered." },
  { n:16, name:"Financial Math",        cat:"Applied",     color:"#4a7a9b", icon:"💵",
    desc:"Compound interest, present value, the Rule of 72. Mathematics that affects every life." },
  { n:17, name:"Parametric Equations",  cat:"Geometry",    color:"#7b6fb0", icon:"🌐",
    desc:"Curves as moving points. The cycloid, Lissajous figures, and the curves no y = f(x) can hold." },
  { n:18, name:"Analytic Geometry 3D",  cat:"Geometry",    color:"#7b6fb0", icon:"🧊",
    desc:"Vectors, dot product, cross product, planes in space. Three dimensions, infinite directions." },
  { n:19, name:"Mathematical Proofs",   cat:"Foundations", color:"#8b5e3c", icon:"🧠",
    desc:"Direct, contradiction, contrapositive, induction. How to argue so clearly no one can doubt you." },
  { n:20, name:"Olympiad Mathematics",   cat:"Foundations", color:"#8b5e3c", icon:"🏆",
    desc:"Invariants, AM-GM, angle chasing, remainders, pigeonhole. The techniques behind competition mathematics." },
  { n:21, name:"Derivatives",           cat:"Analysis",    color:"#2d5a4e", icon:"📈",
    desc:"Newton’s plague-year insight. The slope at a point, the rules, the theorems, and eˣ." },
  { n:22, name:"Integrals",             cat:"Analysis",    color:"#2d5a4e", icon:"🧮",
    desc:"Area, accumulation, the Fundamental Theorem. And the integrals symmetry answers before any algebra starts." },
]

// ── Chapter hooks ────────────────────────────────────────────────────────────
// `desc` in MODULES names the subject the way a contents page would, which
// is correct and gives nobody a reason to tap the card. A HOOK goes into
// that slot on the card instead: one line naming the single most surprising
// thing waiting inside, or the thing the reader will actually do on the
// first screen, phrased so the only way to close the loop is to open the
// chapter. Keyed by module number, 1:1 with MODULES, so the module list
// itself does not change and `desc` stays exactly as it is.
//
// Each hook marks one load-bearing phrase, and `ModuleCard` paints that
// phrase in that module's own colour, so no two cards highlight the same
// words in the same hue. One highlight per hook, and it falls on the claim
// that surprises: the part that would not appear in an ordinary description
// of the topic, never the setup leading into it and never a trailing
// fragment. Read the highlighted words alone and they must still be a
// statement someone could disagree with, so the setup stays plain and the
// payoff is what gets painted.
const HOOKS = {
  1:  <>Drag one parabola until it just grazes the axis, and watch <strong>Δ land on exactly zero</strong>.</>,
  2:  <>Above zero here, below it there: <strong>a whole inequality solved without testing a single number</strong>.</>,
  3:  <>Two lines, one crossing point. Three ways to find it, and <strong>one of them never fails</strong>.</>,
  4:  <>Guess a single root, and <strong>the whole polynomial comes apart in your hands</strong>.</>,
  5:  <>Given nothing but a formula, <strong>sketch the curve before a computer could</strong>.</>,
  6:  <>Add infinitely many numbers and <strong>still land on a finite one</strong>. Here is exactly when that works.</>,
  7:  <>0/0 looks like a dead end. <strong>It is the door every bit of calculus walks through.</strong></>,
  8:  <>Every wave you have ever seen is <strong>one point going round one circle</strong>.</>,
  9:  <>Descartes turned shapes into equations, and here <strong>a whole circle becomes three numbers</strong>.</>,
  10: <>Savings, radioactivity and epidemics <strong>all bend along the same curve</strong>.</>,
  11: <>Shuffle a deck and you almost certainly made <strong>an order no human has ever seen</strong>.</>,
  12: <>Three puzzles that fooled professional mathematicians. <strong>You will get one wrong too.</strong></>,
  13: <>√(−1) sounds impossible, and <strong>it is running your phone’s signal right now</strong>.</>,
  14: <>Five assumptions, written 2,300 years ago. <strong>Everything else is proved from them.</strong></>,
  15: <>Primes look random, and <strong>every message you send hides behind them</strong>.</>,
  16: <>The rate they quoted you is not what you pay: <strong>a loan always costs more than its own number</strong>.</>,
  17: <>Some curves can never be y = f(x), so <strong>you stop drawing and let the point move</strong>.</>,
  18: <>Multiply two arrows in space and <strong>out comes a third one perpendicular to both</strong>.</>,
  19: <>Assume the opposite, watch it break, and <strong>you have proved the original</strong>.</>,
  20: <>Find the one thing that never changes, and <strong>the puzzle solves itself</strong>.</>,
  21: <>Newton asked for the slope at a single point: <strong>no width at all, and still a slope</strong>.</>,
  22: <>Slice a curve into infinitely thin strips and the area comes out <strong>exact, not approximate</strong>.</>,
}

// The same twenty-two in Italian.
const HOOKS_IT = {
  1:  <>Trascina una parabola finché non sfiora appena l'asse, e guarda <strong>Δ fermarsi esattamente a zero</strong>.</>,
  2:  <>Sopra lo zero qui, sotto là: <strong>una disequazione intera risolta senza provare un solo numero</strong>.</>,
  3:  <>Due rette, un punto d'incontro. Tre modi per trovarlo, e <strong>uno non sbaglia mai</strong>.</>,
  4:  <>Indovina una sola radice, e <strong>tutto il polinomio si smonta fra le tue mani</strong>.</>,
  5:  <>Con in mano solo una formula, <strong>disegna la curva prima che ci riesca un computer</strong>.</>,
  6:  <>Somma infiniti numeri e <strong>arriva comunque a un numero finito</strong>. Ecco esattamente quando funziona.</>,
  7:  <>0/0 sembra un vicolo cieco. <strong>È la porta da cui passa tutta l'analisi.</strong></>,
  8:  <>Ogni onda che hai mai visto è <strong>un punto che gira su una circonferenza</strong>.</>,
  9:  <>Cartesio trasformò le figure in equazioni, e qui <strong>un intero cerchio diventa tre numeri</strong>.</>,
  10: <>Risparmi, radioattività ed epidemie <strong>si piegano tutti lungo la stessa curva</strong>.</>,
  11: <>Mescoli un mazzo e quasi certamente hai creato <strong>un ordine che nessun essere umano ha mai visto</strong>.</>,
  12: <>Tre rompicapi che hanno ingannato matematici di professione. <strong>Ne sbaglierai uno anche tu.</strong></>,
  13: <>√(−1) sembra impossibile, e <strong>sta facendo funzionare il segnale del tuo telefono adesso</strong>.</>,
  14: <>Cinque ipotesi, scritte 2.300 anni fa. <strong>Tutto il resto si dimostra a partire da loro.</strong></>,
  15: <>I numeri primi sembrano casuali, e <strong>ogni messaggio che mandi si nasconde dietro di loro</strong>.</>,
  16: <>Il tasso che ti propongono non è quello che paghi: <strong>un prestito costa sempre più del suo stesso numero</strong>.</>,
  17: <>Certe curve non potranno mai essere y = f(x), quindi <strong>smetti di disegnare e lasci muovere il punto</strong>.</>,
  18: <>Moltiplica due frecce nello spazio e <strong>ne esce una terza perpendicolare a entrambe</strong>.</>,
  19: <>Supponi il contrario, guardalo crollare, e <strong>hai dimostrato l'originale</strong>.</>,
  20: <>Trova l'unica cosa che non cambia mai, e <strong>il rompicapo si risolve da solo</strong>.</>,
  21: <>Newton chiese la pendenza in un solo punto: <strong>nessuna larghezza, eppure una pendenza</strong>.</>,
  22: <>Taglia una curva in strisce infinitamente sottili e l'area viene <strong>esatta, non approssimata</strong>.</>,
}

// Every category carries an icon, a name and one line about it.
//
// That line used to be a syllabus heading: "Equations, structures, and the
// rules that govern them", "Shapes, space, and the logic of form". Six of
// those in a row tell a reader nothing they could not have guessed from the
// word above them, and a reader choosing where to spend an evening is not
// choosing between definitions. Every chapter in this project opens by
// saying the surprising thing rather than naming the topic, and these are
// the six doors into those chapters, so they do the same: one claim each,
// the one that makes the discipline worth an evening.
// TWO LINES EACH, AND NEITHER OF THEM A CONTENTS PAGE.
// The first version of this banner opened with a list of what is inside the
// discipline, set small and coloured above the claim. It was accurate and it
// was dead: a reader who has just scrolled past the chapter grid can see
// what is inside, and naming it again in six point mono is a table of
// contents introducing a table of contents. Simone: "levala, e inutile,
// preferisco piuttosto due righe di testo un po piu carine... che pero sia
// interessante ma riguardi proprio quella sezione in particolare."
//
// So: a claim about the discipline, and then the turn, the thing that makes
// the claim worth having read. The turn carries the discipline's colour, the
// same way the hero line and every coach panel put the colour on the half
// that does the work. Each pair is about THAT discipline and could not be
// moved to any of the other five.
// The six families the chapter grid is cut into. A description used to
// hang off each one; see the note where the heading is rendered for why
// there is nothing here now but a name and a glyph.
// `id` keys the drawn mark in glyphs.jsx. The emoji that used to sit here
// are gone from all three places that showed them: the discipline heading
// over each row of chapters, the Cross-Training terrain table, and the
// legend above it. They were the same six system emoji the onboarding used
// until the round that drew them properly, and leaving them on the home
// page meant a stranger met the borrowed version first.

const CATS = [
  { id:"algebra",     name:"Algebra" },
  { id:"analysis",    name:"Analysis" },
  { id:"geometry",    name:"Geometry" },
  { id:"discrete",    name:"Discrete" },
  { id:"applied",     name:"Applied" },
  { id:"foundations", name:"Foundations" },
]

// The twenty-two line drawings moved to moduleMotif.jsx, so the chapter's
// opening page can draw its own diagram without importing the home page.
// See the note at the top of that file.

// ── "Up next" engine ─────────────────────────────────────────────────────────
function latestActivity(s) {
  return [s.lastSlideAt, s.lastPracticed, s.lastVisited].filter(Boolean).sort().pop() || null
}



// `recommended` is the chapter list the onboarding answers produce, in the
// order that track puts them. Something already in progress always wins:
// a recommendation is for somebody who has not started, and abandoning an
// open chapter to honour a questionnaire would be the wrong kind of
// obedient. It only decides WHERE TO BEGIN, which is exactly what the
// invite promises and what, until now, nothing delivered.
// What the suggestion says about itself, so a reader can tell WHY this
// chapter: the one they left, the next of their season, more of the
// discipline they keep coming back to, or one of the best ways in.
function nextEyebrow(u, going) {
  if (!u || u.kind === "mastered") return ""
  if (u.kind === "continue") return going
  if (u.fromProfile) return L("Next in your season", "La prossima della tua stagione")
  if (u.why === "more" && u.cat) return L(`More ${u.cat}, where you have been`, `Ancora ${catName(u.cat)}, dove sei già stato`)
  return L("A good place to start", "Un buon punto di partenza")
}

function pickUpNext(modules, recommended = []) {
  let best = null, bestTime = null
  for (const m of modules) {
    const s = getModuleStats(m.n)
    if (s.learnCompleted || !s.introSeen) continue
    const t = latestActivity(s)
    if (!t) continue
    if (!bestTime || t > bestTime) { bestTime = t; best = { mod: m, stats: s } }
  }
  if (best) return { ...best, kind: "continue" }
  for (const n of recommended) {
    const m = modules.find(x => x.n === n)
    if (m && !getModuleStats(m.n).introSeen)
      return { mod: m, stats: getModuleStats(m.n), kind: "start", fromProfile: true }
  }
  // No plan yet: decided by the reader, not by catalogue order. See startPick.js.
  const pick = startChapter()
  const next = pick && modules.find(m => m.n === pick.n)
  if (next) return { mod: next, stats: getModuleStats(next.n), kind: "start", why: pick.why, cat: pick.cat }
  return { kind: "mastered" }
}

// ── Training snapshot ────────────────────────────────────────────────────────
// A compact dashboard beside the hero text: rank, streak and the count of
// tracked skills, at the top of the fold, so the page reads as a training
// app from the first screen rather than putting anything resembling a
// dashboard six paragraphs down.
// ── Rank ridge ────────────────────────────────────────────────────────────
// The nine ranks drawn as a rising skyline, filled up to the one you hold.
// It replaces the giant translucent emoji that used to sit in this card's
// corner: that watermark was decoration with text running over it, and it
// said nothing. This says the one thing the card never said anywhere, which
// is how far the whole run goes. The bar below it measures the distance
// inside a single step; this measures the step inside the staircase.
function RankRidge({ idx, total, color, bdr, ink2 }) {
  const H = 18
  return (
    <div style={{ marginTop: "0.7rem" }}>
      <div aria-hidden="true"
        style={{ display: "flex", alignItems: "flex-end", gap: 4, height: H }}>
        {Array.from({ length: total }, (_, i) => {
          // Heights climb across the row, so the shape itself says the
          // later ranks are the taller jumps.
          const h = 4 + Math.round((i / (total - 1)) * (H - 4))
          const done = i < idx, here = i === idx
          // Every rank owns a colour already, and the ridge was drawn in one
          // of them: the colour of wherever you happen to be standing,
          // repeated nine times at three opacities. It is the nine hues now,
          // each bar in its own, which makes the staircase a thing worth
          // looking at and says something the old one could not: the ranks
          // ahead are not more of this, they are their own colours, and you
          // can see them coming.
          //
          // THAT CLAIM WAS FALSE OF FOUR OF THEM UNTIL THE TABLE WAS FIXED.
          // Rank 3 and rank 9 were the same hex, rank 2 and rank 8 were one
          // gold worn twice, and rank 5 and rank 6 were two blues a
          // deuteranope could not separate at all. The measurement, and the
          // ladder that came out of it, are in useSkillRating.js; the probe
          // that holds it is ux/rankhues.mjs.
          const c = (RANKS[i] && RANKS[i].color) || color
          return (
            <div key={i} style={{
              flex: 1, height: h, borderRadius: 2,
              background: here ? c : done ? `${c}9e` : `${c}33`,
              boxShadow: here ? `0 0 0 1.5px ${c}40, 0 2px 8px ${c}55` : "none",
            }}/>
          )
        })}
      </div>
      <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.8rem)",
                    letterSpacing: "0.1em", textTransform: "uppercase",
                    color: ink2, fontWeight: 700, marginTop: "0.45rem" }}>
        {L(`Rank ${idx + 1} of ${total}`, `Grado ${idx + 1} di ${total}`)}
      </div>
    </div>
  )
}

// THE CARD HAS NOTHING TO PRESS, AND THAT IS THE POINT OF IT.
// It used to end with the page's main button and, under that, a panel
// headed "Asking to be seen again" offering six questions that were due.
// Simone: take the queue out, and the button too, we have the others now.
// He is right on both. The four doors and the side rail above already send
// a reader to the chapters, so the button was a third door to the same
// room; and the card's own first line says "none of this was set by you,
// it is read off your answers", which a panel asking you to do something
// flatly contradicts. What is left is one object that does one thing:
// shows you where you stand. The column it lives in now ends within twenty
// pixels of the column of text beside it, which is the balance Simone
// asked for, and it came from taking things out rather than adding any.
// ── WHAT COMES BACK TODAY ────────────────────────────────────────────────────
// The one line on this page that is about TIME rather than about standing.
//
// Everything else here answers "where am I": the rank, the shape, the open
// beliefs, the twenty-two doors. None of them answers the question somebody
// opening Kaus for the fourth Tuesday in a row is actually asking, which is
// "is there anything I should do today". Without an answer to that, coming
// back is something the reader has to organise for themselves, and the
// record quietly rots while they read the chapters they already know.
//
// There was a panel on the training card that tried this once and it was
// removed at Simone's request, rightly: it was a second queue with its own
// explanation sitting beside two that already existed. This is deliberately
// not that. It is one row, it says a number and a reason, it opens the same
// kind of session the belief card opens, and when the diary is empty it is
// not on the page at all. Nothing on the home page moves when there is
// nothing due.
//
// The queue it counts is reviewSchedule's diary merged with the two older
// queues, so a reader whose record predates the diary still gets a sensible
// answer on the first day. See mergeDue in reviewSchedule.js.
function DueToday({ onStart, busy, ink, ink2, bdr, card, warm, darkMode }) {
  let list = []
  try {
    const beliefs = dueBeliefs({ includeRechecks: true }).filter(b => beliefExists(b.id))
    let skills = []
    try { skills = dueSkills() } catch {}
    list = mergeDue({ beliefs, skills })
  } catch { list = [] }
  if (!list.length) return null
  const n = list.length
  const warmT = textSafe(warm, darkMode)
  const WORDS = ["no", "One", "Two", "Three", "Four", "Five", "Six", "Seven",
    "Eight", "Nine", "Ten", "Eleven", "Twelve"]
  const word = (k) => WORDS[k] || String(k)
  // WHAT IS DUE, NOT JUST HOW MANY. "Five things" is a number nobody can
  // picture. The two halves of the model have names the rest of the page
  // already uses, so the line says how many of each: ideas that caught you
  // before, and skills that have gone quiet.
  const ideas = list.filter(x => x.kind === "belief").length
  const rusty = n - ideas
  const parts = []
  if (ideas) parts.push(L(`${word(ideas).toLowerCase()} idea${ideas === 1 ? "" : "s"} that caught you before`,
    ideas === 1 ? "un'idea che ti ha già preso" : `${ideas} idee che ti hanno già preso`))
  if (rusty) parts.push(L(`${word(rusty).toLowerCase()} skill${rusty === 1 ? "" : "s"} going quiet`,
    rusty === 1 ? "un'abilità che si sta facendo silenziosa" : `${rusty} abilità che si stanno facendo silenziose`))
  const what = parts.join(", ")
  const top = list[0]
  const late = (top.overdueDays || 0) >= 1
  return (
    <motion.div initial={{ opacity:0, y:12 }} animate={{ opacity:1, y:0 }} transition={{ delay:0.2 }}
      // THE QUIET VERSION OF THIS ROW DID NOT WORK. A hairline, a small
      // label and a pill, in a column that already holds the training
      // card: Simone, on seeing it, "esteticamente e davvero brutto, devi
      // darci colore e renderlo piu importante e di valore altrimenti non
      // lo leggera o capira nessuno". It is the one thing on this page
      // with a date on it, so it is now built like the cards around it: a
      // coloured edge along the top, its own tinted paper, the count as a
      // figure rather than as a word in a sentence, and one filled button
      // across the foot.
      style={{ position:"relative", overflow:"hidden", width:"100%", boxSizing:"border-box",
               background: darkMode ? `${warm}1f` : `${warm}14`,
               border:`1px solid ${warm}${darkMode ? "4d" : "3d"}`, borderRadius:16,
               padding:"1.15rem 1.15rem 1.2rem",
               boxShadow:`0 4px 18px ${warm}1f` }}>
      <div aria-hidden="true" style={{ position:"absolute", top:0, left:0, right:0, height:4,
                                       background:warm }}/>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.78rem)",
                    letterSpacing:"0.2em", textTransform:"uppercase",
                    color:warmT, fontWeight:800, marginBottom:"0.7rem" }}>
        {L("Back today", "Di nuovo oggi")}
      </div>
      <div style={{ display:"flex", alignItems:"baseline", gap:"0.6rem", flexWrap:"wrap" }}>
        <div style={{ fontFamily:"'Fraunces',serif", fontSize:"2.6rem", fontWeight:800,
                      color:warmT, lineHeight:1, letterSpacing:"-0.02em" }}>{n}</div>
        <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.3rem", fontWeight:700,
                      color:ink, lineHeight:1.25, minWidth:0, flex:"1 1 140px" }}>
          {n === 1 ? tr("thing worth meeting again", "cosa che vale la pena rivedere") : tr("things worth meeting again", "cose che vale la pena rivedere")}
        </div>
      </div>
      <div style={{ fontSize:"0.95rem", color:ink2, lineHeight:1.5, marginTop:"0.5rem" }}>
        {what}
        {late ? L(`, the oldest waiting ${top.overdueDays} day${top.overdueDays === 1 ? "" : "s"}`,
          top.overdueDays === 1 ? ", la più vecchia aspetta da un giorno" : `, la più vecchia aspetta da ${top.overdueDays} giorni`) : ""}.
      </div>
      <button onClick={onStart} disabled={busy}
        aria-label={L(`Answer six questions on the ${n} ${n === 1 ? "thing" : "things"} due today`,
          n === 1 ? "Rispondi a sei domande sulla cosa da rivedere oggi" : `Rispondi a sei domande sulle ${n} cose da rivedere oggi`)}
        // whiteOn() deepens the FILL until white type clears on it. It is
        // not a text colour: painting the label with it puts the accent on
        // the accent, which is how the first draft of this came out
        // unreadable.
        style={{ ...ctaStyle(warm, { wide:true }), marginTop:"1rem",
                 background: busy ? `${warm}33` : whiteOn(warm),
                 color: busy ? warmT : "#fff", cursor: busy ? "default" : "pointer" }}>
        {busy ? tr("Getting them", "Le preparo") : <>{tr(<>Six questions <span aria-hidden="true">→</span></>, <>Sei domande <span aria-hidden="true">→</span></>)}</>}
      </button>
    </motion.div>
  )
}

// `compact` is the training ground's version: the card stands beside the
// day's work there, and the sentence that explains the card and the one that
// explains the rating are the front page's job, so they go and the card is
// the height of what it is reporting.
function TrainingSnapshot({ ink, ink2, bdr, card, warm, sand, darkMode, compact = false }) {
  // An accent used as TEXT needs more separation from the paper than the
  // same accent used as a fill. textSafe() returns it untouched when it
  // already clears 4.5:1 and deepens it only when it does not.
  const { rank, next, pct, into, span } = getRankProgress()
  const rankT = textSafe(rank.color, darkMode)
  const warmT = textSafe(warm, darkMode)
  const idx = RANKS.findIndex(r => r.name === rank.name)
  const prog = getProgress()
  // ── THE RUN OF DAYS, COUNTED FROM THE DIARY ──────────────────────────────
  // There were two streaks in this app and the one on screen was the weaker
  // of them. useProgress keeps a number it only ever increments, written
  // forward on an active day, and a number that is only incremented cannot be
  // checked against anything: if it is wrong there is no way to find out. The
  // diary holds the days themselves, so the run can be counted backwards from
  // today and read twice to see whether it agrees with itself. It also counts
  // the right days: reading slides keeps it alive, where the stored one is
  // only touched when a practice run is scored.
  //
  // The cost of the change, stated plainly: a reader's displayed run restarts
  // at the day the diary began, because the diary cannot know about days it
  // was not there for, and inventing them would be the one thing a training
  // record must never do. Nothing now reads prog.streak.
  const dayStreak = (() => { try { return streakFrom() } catch { return 0 } })()
  // The count of skills being watched, not the overall rating: the mind card
  // below already shows that number at the centre of the shape it is the
  // average of, so printing it here too would be one fact stated twice.
  const skillCount = Object.keys(getAllSkills()).length
  // Zero skills means zero evidence, and a rating with no evidence behind it
  // is not a measurement, it is a starting value. The band begins at 900 and
  // every account begins at 1000, so a reader who has answered nothing was
  // being shown a bar two thirds of the way to the second rank. The number
  // was not wrong; calling it progress was. Until the first skill is rated
  // the bar reads empty and says why.
  const rated = skillCount > 0
  const away = next ? Math.max(0, span - into) : 0
  return (
    <motion.div initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }} transition={{ delay:0.15 }}
      style={{ position:"relative", overflow:"hidden",
               // Flat, not a wash. A gradient from the rank colour into the
               // paper puts every row of this card on a slightly different
               // background, which is why the top of it always read as
               // slightly dirty. The colour now arrives as one edge.
               background: card,
               border:`1.5px solid ${rank.color}38`, borderRadius:20,
               padding: compact ? "1.25rem 1.35rem" : "1.5rem 1.6rem", width:"100%",
               maxWidth: compact ? "none" : 560, boxSizing:"border-box",
               boxShadow:`0 14px 38px ${rank.color}22` }}>
      {/* The card's identity, as an edge rather than a tint. */}
      {/* A FLAT BAR ACROSS A 20px CORNER IS A SMUDGE. It was 4px of solid
          rank colour, square-ended, clipped by the card's radius, so each
          end came to a tapering wedge that read as a line slipped out from
          under the card rather than as the card's own edge. At rank one the
          colour is a grey, which made the whole top of the card look dirty.
          Same device, following the corner it sits in, and fading out. */}
      <div aria-hidden="true" style={{ position:"absolute", top:0, left:0, right:0, height:3,
                    borderRadius:"20px 20px 0 0",
                    background:`linear-gradient(90deg, ${rank.color}, ${rank.color}22)` }}/>

      {/* Four zones, in the order a reader needs them: what this card is,
          who you are now, how far the next rank is, and what you have
          going. Then the one thing you can actually do. */}
      <div style={{ position:"relative", fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.88rem)",
                    letterSpacing:"0.18em", textTransform:"uppercase", color:rankT,
                    fontWeight:800, marginBottom: compact ? "1rem" : "0.5rem" }}>
        {L("Your training card", "La tua scheda di allenamento")}
      </div>
      {/* One line, and it says what the card is FOR rather than listing
          what is printed on it. The reader can see what is printed on it. */}
      {!compact && (
      <div style={{ position:"relative", fontSize:"1.06rem", color:ink2, lineHeight:1.5,
                    marginBottom:"1.2rem" }}>
        {L(<>None of this was set by you.{" "}
        <strong style={{ color:ink }}>It is read off your answers.</strong></>,
           <>Niente di questo l'hai deciso tu.{" "}
        <strong style={{ color:ink }}>Viene letto dalle tue risposte.</strong></>)}
      </div>
      )}

      {/* Zone 1: who you are right now, and where that sits in the whole run. */}
      <div style={{ position:"relative", display:"flex", alignItems:"center", gap:"0.95rem" }}>
        <div style={{ position:"relative", width:62, height:62, flexShrink:0 }}>
          <motion.div aria-hidden="true"
            animate={{ scale:[1, 1.16, 1], opacity:[0.5, 0, 0.5] }}
            transition={{ duration:2.6, repeat:Infinity, ease:"easeInOut" }}
            style={{ position:"absolute", inset:0, borderRadius:"50%",
                     border:`1.5px solid ${rank.color}` }}/>
          {/* How far into this rank you are, drawn as a ring round the
              badge. The card already carried the number twice, as a bar and
              as a count of points, and the badge itself said nothing at all
              beyond which rank you hold. One conic sweep turns it into the
              most colourful object on the card and the most informative. */}
          <div aria-hidden="true" style={{ position:"absolute", inset:-5, borderRadius:"50%",
                        background:`conic-gradient(from -90deg, ${rank.color} ${rated ? pct : 0}%, ${rank.color}1f 0)`,
                        WebkitMask:"radial-gradient(circle, transparent 60%, #000 61%)",
                        mask:"radial-gradient(circle, transparent 60%, #000 61%)" }}/>
          <div style={{ position:"relative", width:62, height:62, borderRadius:"50%",
                        background:`${rank.color}1c`,
                        border:`1.5px solid ${rank.color}45`, display:"flex", alignItems:"center",
                        justifyContent:"center", fontSize:"1.9rem", lineHeight:1,
                        boxShadow:`inset 0 0 14px ${rank.color}1f` }}>
            {rank.icon}
          </div>
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.78rem)", letterSpacing:"0.14em",
                        textTransform:"uppercase", color:ink2, fontWeight:700,
                        marginBottom:"0.15rem" }}>
            {L("Current rank", "Grado attuale")}
          </div>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.55rem", fontWeight:700, color:ink,
                        lineHeight:1.12, letterSpacing:"-0.01em" }}>
            {rank.name}
          </div>
          {/* The blurb belongs to the name, so it sits under the name. On
              its own line across the card it described nothing in
              particular, and a reader could not tell whether it was the
              rank they hold or the one they are heading for. */}
          <div style={{ fontFamily:"'Fraunces',serif", fontStyle:"italic", fontSize:"0.98rem",
                        color:ink2, lineHeight:1.35, marginTop:"0.22rem" }}>
            {L(rank.blurb, RANK_BLURB_IT[rank.name])}
          </div>
        </div>
      </div>
      <RankRidge idx={Math.max(0, idx)} total={RANKS.length} color={rank.color}
                 bdr={bdr} ink2={ink2}/>

      {/* Zone 2: how far the next rank is. The bar arrives labelled on both
          ends and carries exactly one number underneath, because the bar is
          already the percentage and printing it again beside the bar was
          the same fact twice. */}
      {next ? (
        <div style={{ position:"relative", padding:"0.9rem 0.95rem", borderRadius:14,
                      border:`1.5px solid ${rank.color}3d`, background:`${rank.color}0d`,
                      marginTop:"1.1rem", marginBottom:"1rem" }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline",
                        gap:"0.6rem", marginBottom:"0.55rem" }}>
            <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.78rem)", letterSpacing:"0.12em",
                           textTransform:"uppercase", color:ink2, fontWeight:700 }}>
              {L("Next rank", "Prossimo grado")}
            </span>
            {/* In the NEXT rank's colour, not this one's. The line names
                the rank you are climbing towards, and the bar under it ends
                in that same hue, so the two agree about where it goes. */}
            <span style={{ fontFamily:"'Fraunces',serif", fontSize:"1.08rem", fontWeight:700,
                           color:textSafe(next.color, darkMode), lineHeight:1.1 }}>
              {next.name}
            </span>
          </div>
          <div style={{ height:9, background:bdr, borderRadius:5, overflow:"hidden" }}>
            <motion.div initial={{ width:0 }} animate={{ width:`${rated ? pct : 0}%` }}
              transition={{ duration:0.9, ease:"easeOut", delay:0.5 }}
              style={{ height:"100%", borderRadius:5,
                       background:`linear-gradient(90deg, ${rank.color}, ${next.color})` }}/>
          </div>
          {rated ? (
            <>
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.92rem", color:ink2,
                            marginTop:"0.5rem", lineHeight:1.3 }}>
                {tr(<><strong style={{ color:ink, fontSize:"1.05rem" }}>{away}</strong> rating points away
              </>, <><strong style={{ color:ink, fontSize:"1.05rem" }}>{away}</strong> punti di rating di distanza</>)}</div>
              {/* The card named a unit nobody had been told the meaning of.
                  One line, and it is a chain rather than a rule: answering
                  moves the number, how hard the question was decides how
                  far, so the way up is harder questions and not more of
                  the same ones. */}
              {!compact && (
              <div style={{ fontSize:"0.92rem", color:ink2, lineHeight:1.42, marginTop:"0.5rem",
                            paddingTop:"0.5rem", borderTop:`1px solid ${rank.color}2e` }}>
                {L("Every answer moves it. Harder questions move it further.", "Ogni risposta lo muove. Le domande più difficili lo muovono di più.")}
              </div>
              )}
            </>
          ) : (
            <div style={{ fontSize:"0.92rem", color:ink2, lineHeight:1.42, marginTop:"0.55rem" }}>
              <strong style={{ color:ink }}>{L("Not rated yet.", "Non ancora valutato.")}</strong>{" "}
              {L("The first question you answer puts a number here.", "La prima domanda a cui rispondi mette un numero qui.")}
            </div>
          )}
        </div>
      ) : (
        <div style={{ position:"relative", fontFamily:"'DM Mono',monospace", fontSize:"0.92rem",
                      color:rankT, fontWeight:700, marginTop:"1.1rem", marginBottom:"1rem" }}>
          {L("Highest rank reached", "Grado più alto raggiunto")}
        </div>
      )}

      {/* Zone 3: what you have going. Two stats in two colours; identical
          grey twins read as one thing split in half rather than as two
          different facts. The emoji that used to sit above each number are
          gone: they cost a line of height each, the labels had to wrap
          around them, and the card already carries one emoji that means
          something, which is the rank's own. */}
      {/* Two counters that both read nought are not a record, they are a
          scoreboard for a match that has not started. They arrive with the
          first answer, like everything else on this card. */}
      {(dayStreak > 0 || skillCount > 0) && (
      <div style={{ position:"relative", display:"flex", gap:"0.7rem" }}>
        {[
          // "1 days in a row" is not English, and one is the number this
          // tile shows on the day anybody first sees it.
          { key:"streak", col:warm, val: dayStreak,
            label: dayStreak === 1 ? tr("day in a row", "giorno di fila") : tr("days in a row", "giorni di fila"),
            pulse: dayStreak >= 3 },
          { key:"skills", col:sand, val: skillCount, label:tr("skills rated", "abilità valutate"), pulse:false },
        ].map(({ key, col, val, label, pulse }) => (
          <div key={key} style={{ position:"relative", flex:1, minWidth:0, borderRadius:14,
                                  textAlign:"center", border:`1.5px solid ${col}45`,
                                  background:`${col}12`, padding:"0.75rem 0.5rem 0.8rem" }}>
            {/* The streak's liveliness used to be a bouncing flame. It is
                now the tile itself breathing, which costs no height. */}
            {pulse && (
              <motion.div aria-hidden="true"
                animate={{ opacity:[0, 0.5, 0] }}
                transition={{ duration:2.4, repeat:Infinity, ease:"easeInOut" }}
                style={{ position:"absolute", inset:-1.5, borderRadius:14,
                         border:`1.5px solid ${col}`, pointerEvents:"none" }}/>
            )}
            <div style={{ position:"relative", fontFamily:"'Fraunces',serif", fontSize:"2rem",
                          fontWeight:800, color:textSafe(col, darkMode), lineHeight:1.02 }}>
              {val}
            </div>
            <div style={{ position:"relative", fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.8rem)",
                          color:ink2, letterSpacing:"0.04em", textTransform:"uppercase",
                          marginTop:"0.3rem", lineHeight:1.3 }}>
              {label}
            </div>
          </div>
        ))}
      </div>
      )}

      {/* The invite to the three questions used to live here, under the
          one button on this card. It is gone to the top of the chapter
          grid, where somebody is actually looking at twenty-two chapters
          and wondering which one is theirs. Two requests in a card whose
          job is to start a session was one too many, and it is also what
          kept the account offer from ever having a place to stand. */}
    </motion.div>
  )
}

// ── Hurdle track ──────────────────────────────────────────────────────────
// The training metaphor drawn rather than described: a brain running a
// hurdle course where every hurdle is a mathematical symbol. Inline SVG
// plus framer motion, no external assets, built as plain coordinate arrays
// so the jumps land exactly on each hurdle and the "cleared" ring pulses in
// step. Runner, bars, symbols and rings all share the SAME keyframe and
// `times` arrays, so nothing can drift out of sync with anything else.
//
// What the lap says, and each one is a claim Kaus also makes in words
// elsewhere:
//
//   1. WHAT YOU CLEAR BECOMES WHAT YOU STAND ON. A cleared hurdle does not
//      vanish and it does not fly up onto a trophy shelf. The bar tips
//      forward about its own right foot and lies flat as the surface of a
//      step, and the runner lands on it. By the flag the lane is a
//      staircase built out of the four things that were in the way, and
//      the runner is standing on top of it. A symbol parked on a rail is
//      inert: it says "collected". A step under the feet is load-bearing:
//      the fourth jump is only possible because the first three are
//      underneath it. That is the same claim the Sequences coach makes in
//      words, that a step cannot exist until the one under it does.
//   2. THE COURSE RISES. Each hurdle stands one step higher than the last,
//      so the fourth jump starts from ground the first three built. The
//      staircase carries that on its own, which is why the bars themselves
//      only climb gently: two things encoding one idea is one too many.
//   3. ONE IS CLIPPED. At the third hurdle the brain comes up short, knocks
//      the bar, is thrown back, sits on the step below for a beat, takes it
//      again from further out with a deeper crouch, and clears it higher
//      than any of the others. The failed attempt is the most interesting
//      thing in the lap rather than an interruption of it.

const TRACK_START = 16, TRACK_END = 326, GAP = 22, FLAG_X = 360
const MISS_INDEX = 2
// The runner stands ON the ground line rather than straddling it, so he
// never sits inside the stone of his own step.
const LIFT = 17

// Four hurdles, climbing gently. The staircase now carries most of the
// "it gets harder" meaning, so the bars themselves no longer have to climb
// steeply: two things encoding one idea is one thing too many.
const HURDLES = [
  { x:58,  symbol:"√", height:30, rise:22 },
  { x:132, symbol:"Σ", height:36, rise:25 },
  { x:206, symbol:"π", height:42, rise:28 },
  { x:280, symbol:"∞", height:48, rise:31 },
]
const G0 = 176                       // the ground before anything is cleared
// ground[i] is the surface hurdle i stands on; ground[i+1] is the step its
// own bar becomes, and therefore what the runner lands on.
const GROUND = HURDLES.reduce((a, h) => [...a, a[a.length - 1] - h.rise], [G0])
const STEP_X0 = HURDLES.map(h => h.x + 18)
const STEP_X1 = HURDLES.map((h, i) => i < HURDLES.length - 1 ? HURDLES[i + 1].x + 18 : FLAG_X)
const LANE_X0 = TRACK_START - 4
const TOP_G = GROUND[GROUND.length - 1]
const BASE_Y = G0 + 10               // where the stone of the staircase ends


// The ground directly under any x, which is what the shadow rides on and
// what the lane is drawn along.
function groundAt(x) {
  for (let i = HURDLES.length - 1; i >= 0; i--) if (x >= STEP_X0[i]) return GROUND[i + 1]
  return G0
}

// The lane is a staircase, so "how much is behind the runner" is a length
// along a polyline and not a fraction of the width. Measured properly, or
// the fill drifts ahead of the runner at every riser.
const LANE_PTS = (() => {
  const p = [[LANE_X0, G0]]
  HURDLES.forEach((h, i) => { p.push([STEP_X0[i], GROUND[i]], [STEP_X0[i], GROUND[i + 1]]) })
  p.push([STEP_X1[HURDLES.length - 1], TOP_G])
  return p
})()
const LANE_D = LANE_PTS.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ")
const LANE_SEG = LANE_PTS.slice(1).map(([x, y], i) => {
  const [px, py] = LANE_PTS[i]
  return Math.hypot(x - px, y - py)
})
const LANE_TOTAL = LANE_SEG.reduce((a, b) => a + b, 0)
function lenAt(x) {
  let acc = 0
  for (let i = 1; i < LANE_PTS.length; i++) {
    const [px] = LANE_PTS[i - 1], [cx] = LANE_PTS[i]
    if (cx === px) { if (x >= cx) acc += LANE_SEG[i - 1]; continue }   // a riser
    if (x <= px) break
    acc += LANE_SEG[i - 1] * Math.min(1, (x - px) / (cx - px))
    if (x < cx) break
  }
  return Math.min(1, Math.max(0, acc / LANE_TOTAL))
}

function buildRunPath() {
  const xs = [], ys = [], rotate = [], scaleX = [], scaleY = [], weight = []
  let grow = 1
  const push = (x, g, r, sx, sy, w) => {
    xs.push(x); ys.push(g - LIFT); rotate.push(r)
    scaleX.push(sx * grow); scaleY.push(sy * grow); weight.push(w)
  }
  push(TRACK_START, G0, 0, 1, 1, 0)
  push(TRACK_START, G0, 0, 1, 1, 0.45)
  const clearIdx = [], takeoffIdx = []
  let missAt = null
  HURDLES.forEach((h, i) => {
    const gB = GROUND[i], gA = GROUND[i + 1]
    const cost = Math.min(1, Math.max(0, (h.height - 30) / 18))
    const apexG = gB - h.height - 8
    push(h.x - GAP - 24, gB - 2, 0, 1, 1, 0.62 - cost * 0.14)
    const crouchY = 0.90 - cost * 0.07
    const crouchW = 0.42 + cost * 0.30
    const lean    = -(17 + cost * 7)
    const landW   = 0.42 + cost * 0.26
    if (i === MISS_INDEX) {
      push(h.x - GAP,      gB,                   -8,  1.10, crouchY, crouchW)
      push(h.x - 14,       gB - h.height + 7,    -10, 0.98, 1.02,    0.62)
      missAt = xs.length - 1
      push(h.x - GAP - 16, gB,                    30, 1.18, 0.82,    0.40)
      push(h.x - GAP - 16, gB,                    0,  1.00, 1.00,    0.95)
      takeoffIdx.push(xs.length)
      push(h.x - GAP - 2,  gB,                   -12, 1.18, crouchY - 0.05, crouchW + 0.12)
      push(h.x,            apexG - 10,       lean - 6, 0.90, 1.14,   0.95)
      clearIdx.push(xs.length - 1)
      grow += 0.04
      push(h.x + GAP,      gA,                     6,  1.14, 0.86,   landW)
    } else {
      takeoffIdx.push(xs.length)
      push(h.x - GAP, gB,     -8,   1.10, crouchY, crouchW)
      push(h.x,       apexG,  lean, 0.92, 1.12,    0.90)
      clearIdx.push(xs.length - 1)
      grow += 0.04
      push(h.x + GAP, gA,      6,   1.14, 0.86,    landW)
    }
    push(h.x + GAP + 18, gA - 2, 0, 1, 1, 0.40 + cost * 0.22)
  })
  // A real pause at the top: the finished staircase is the point of the
  // whole lap, so it is held long enough to be read before it resets.
  push(TRACK_END, TOP_G, 0, 1, 1, 0.75)
  push(TRACK_END, TOP_G, 0, 1, 1, 0.45)
  push(TRACK_END, TOP_G, 0, 1, 1, 2.0)
  push(TRACK_END, TOP_G, 0, 1, 1, 0.5)
  const total = weight.reduce((a, b) => a + b, 0)
  let acc = 0
  const times = weight.map(w => { acc += w; return Math.min(1, acc / total) })
  return { xs, ys, rotate, scaleX, scaleY, times, clearIdx, takeoffIdx, missAt }
}

function HurdleTrack({ ink, ink2, bdr, card, warm, sage, sand, darkMode }) {
  const warmT = textSafe(warm, darkMode)
  const { xs, ys, rotate, scaleX, scaleY, times, clearIdx, takeoffIdx, missAt } = buildRunPath()
  const colors = [warm, sage, sand, warm]
  const N = xs.length
  const EASE = times.slice(1).map(() => "easeInOut")
  // GRAVITY, NOT A FLOAT.
  // Every segment carried the same easeInOut, and easeInOut decelerates at
  // BOTH ends of a segment. So the brain slowed on its way up to the apex,
  // and then slowed again on its way down from it, which is the one thing
  // falling never does: it hung at the top of each hurdle and drifted to the
  // ground. A jump has two halves with opposite curves. The rise is thrown
  // and bleeds off speed into the apex; the fall starts at nothing and
  // gathers all the way to the landing. `ease[i]` governs the move from
  // keyframe i to keyframe i+1, and each leap is laid down as three frames
  // in a row (crouch, apex, land), so the two indices are known exactly.
  takeoffIdx.forEach((t, i) => {
    const apex = clearIdx[i]
    if (t < EASE.length)    EASE[t]    = "easeOut"
    if (apex < EASE.length) EASE[apex] = "easeIn"
  })
  const RUN = { duration:11, times, ease:EASE, repeat:Infinity, repeatType:"loop" }
  // Everything fades out on the last keyframe and in on the first, so the
  // loop seam is a breath and not a jump cut.
  const runnerOpacity = times.map((_, i) => (i === 0 || i === N - 1) ? 0 : 1)
  const finishPulse = times.map((_, i) => i === N - 4 ? 1 : 0)
  const laneRun = xs.map(lenAt)
  const LANE_ALPHA = darkMode ? 0.92 : 0.85
  const laneFade = times.map((_, i) => (i === 0 || i === N - 1) ? 0 : LANE_ALPHA)
  // The shadow rides the staircase, not a constant floor.
  const gUnder = xs.map(groundAt)
  const TOP_Y = Math.min(...ys)
  const shadowT = ys.map((y, i) => Math.min(1, Math.max(0, (y - TOP_Y) / (gUnder[i] - LIFT - TOP_Y))))
  // One stone, not four tinted blocks: the staircase is a single mass and
  // only the treads are coloured.
  // AND IT WAS SO FAINT THE STAIRCASE WAS NOT THERE. At 0.10 of a fill
  // that is itself a gradient to transparent, the three steps the run has
  // built read as white on white, so the picture was four hurdles floating
  // in a row over one orange ledge, which is the opposite of what it is
  // for: the whole claim is that each cleared hurdle BECOMES the step the
  // next one is taken from.
  const STONE = darkMode ? 0.26 : 0.17

  return (
    <motion.div initial={{ opacity:0, y:18 }} animate={{ opacity:1, y:0 }} transition={{ delay:0.4 }}
      // ONE WIDTH FOR THE THREE CARDS IN THIS COLUMN. They were 560, 340
      // and 400, which on a desktop is invisible because the column is
      // narrower than all three, and on a stacked layout is three boxes
      // with three different left edges down one page.
      style={{ position:"relative", overflow:"hidden", width:"100%", maxWidth:560,
               background: darkMode
                 ? `linear-gradient(160deg, ${warm}14, ${card} 65%)`
                 : `linear-gradient(160deg, ${warm}0c, ${card} 65%)`,
               border:`1.5px solid ${warm}30`, borderRadius:22,
               padding:"1.3rem 1.2rem 1rem", boxShadow:`0 12px 32px ${warm}20` }}>
      {/* Soft colour wash echoing the two blurred blobs behind the hero
          text on the left, so this card reads as part of the same scene
          rather than a plain boxed widget dropped beside it. */}
      <div aria-hidden="true" style={{ position:"absolute", top:-70, right:-70, width:180, height:180,
                    borderRadius:"50%", background:sage, opacity:darkMode?0.16:0.09,
                    filter:"blur(50px)", pointerEvents:"none" }}/>
      <div style={{ position:"relative", display:"flex", alignItems:"center", gap:"0.65rem", marginBottom:"0.9rem" }}>
        <div style={{ width:34, height:34, borderRadius:"50%", background:`${warm}22`,
          border:`1.5px solid ${warm}55`, display:"flex", alignItems:"center",
          justifyContent:"center", fontSize:"1.05rem", flexShrink:0 }}>🧠</div>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.88rem)", letterSpacing:"0.16em",
          fontWeight:800, textTransform:"uppercase", color:warmT }}>{L("Mind, in motion", "La mente, in movimento")}</div>
      </div>

      {/* DECORATION, AND IT WAS BEING READ ALOUD. The only unlabelled
          picture left on the site, and the four symbols drifting through it
          are real <text> nodes, so a screen reader announced "root sigma pi
          infinity" in the middle of a card whose heading and sentence
          already say what it is. There is nothing here to describe that the
          words beside it do not: it is hidden from the reading order rather
          than given an invented caption. */}
      <svg viewBox="0 0 380 196" aria-hidden="true" focusable="false"
        style={{ position:"relative", width:"100%", height:"auto", display:"block" }}>
        <defs>
          <radialGradient id="stGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={warm} stopOpacity={darkMode ? 0.20 : 0.12}/>
            <stop offset="55%" stopColor={warm} stopOpacity={darkMode ? 0.07 : 0.04}/>
            <stop offset="100%" stopColor={warm} stopOpacity="0"/>
          </radialGradient>
          <linearGradient id="stGloss" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff" stopOpacity="0.55"/>
            <stop offset="100%" stopColor="#fff" stopOpacity="0"/>
          </linearGradient>
          <linearGradient id="stStone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={ink} stopOpacity="1"/>
            <stop offset="55%" stopColor={ink} stopOpacity="0.34"/>
            <stop offset="100%" stopColor={ink} stopOpacity="0"/>
          </linearGradient>
          <linearGradient id="stLane" gradientUnits="userSpaceOnUse" x1={TRACK_START} y1="0" x2={TRACK_END} y2="0">
            <stop offset="0%" stopColor={warm}/><stop offset="52%" stopColor={sage}/><stop offset="100%" stopColor={sand}/>
          </linearGradient>
        </defs>
        <ellipse cx="192" cy="146" rx="215" ry="128" fill="url(#stGlow)"/>

        {/* The staircase, one slab per cleared hurdle. Each appears at the
            instant its own bar is cleared and stays for the rest of the lap:
            the ground the run is standing on is the ground the run built.
            All four share one neutral fill so they read as a single block of
            stone that the coloured treads sit on top of. */}
        <motion.rect x={LANE_X0} y={G0} width={STEP_X0[0] - LANE_X0} height={BASE_Y - G0}
          fill="url(#stStone)" initial={{ opacity:0 }}
          animate={{ opacity: times.map((_, ti) => (ti === 0 || ti === N - 1) ? 0 : STONE) }}
          transition={RUN}/>
        {HURDLES.map((h, i) => {
          const lit = times.map((_, ti) => (ti >= clearIdx[i] && ti < N - 1) ? 1 : 0)
          return (
            <motion.rect key={`slab-${i}`} x={STEP_X0[i]} y={GROUND[i + 1]}
              width={STEP_X1[i] - STEP_X0[i]} height={BASE_Y - GROUND[i + 1]}
              fill="url(#stStone)" initial={{ opacity:0 }}
              animate={{ opacity: lit.map(v => v * STONE) }} transition={RUN}/>
          )
        })}

        {/* The lane: a staircase outline, then the coloured part the run has
            actually covered, revealed along the same polyline. */}
        <path d={LANE_D} fill="none" stroke={bdr} strokeWidth="5" strokeLinecap="round"
          strokeLinejoin="round" opacity={darkMode ? 0.5 : 0.75}/>
        <motion.path d={LANE_D} fill="none" stroke="url(#stLane)" strokeWidth="5"
          strokeLinecap="round" strokeLinejoin="round"
          initial={{ pathLength: laneRun[0], opacity: laneFade[0] }}
          animate={{ pathLength: laneRun, opacity: laneFade }} transition={RUN}/>

        <motion.ellipse initial={{ cx:xs[0], cy:gUnder[0] + 2, rx:7 + shadowT[0] * 8,
            opacity:(darkMode ? 0.16 : 0.22) * (0.3 + shadowT[0] * 0.7) }}
          ry="3" fill="#000"
          animate={{ cx:xs, cy:gUnder.map(g => g + 2), rx:shadowT.map(t => 7 + t * 8),
            opacity:shadowT.map(t => (darkMode ? 0.16 : 0.22) * (0.3 + t * 0.7)) }}
          transition={RUN}/>

        {HURDLES.map((h, i) => {
          const gB = GROUND[i], gA = GROUND[i + 1]
          const apexIdx = clearIdx[i]
          const pulse = times.map((_, ti) => ti === apexIdx ? 1 : 0)
          const puff  = times.map((_, ti) => ti === takeoffIdx[i] ? 1 : 0)
          const color = colors[i]
          const colorT = textSafe(color, darkMode)
          const isMiss = i === MISS_INDEX
          const hitShake = times.map((_, ti) =>
            !isMiss || missAt == null ? 0 : ti === missAt ? 6 : ti === missAt + 1 ? -3.5 : 0)
          const hitFlash = times.map((_, ti) => (isMiss && missAt != null && ti === missAt) ? 1 : 0)
          const hitTilt = times.map((_, ti) =>
            !isMiss || missAt == null ? 0 : ti === missAt ? 7 : ti === missAt + 1 ? -3 : 0)
          // The bar: standing across the lane until it is cleared, then laid
          // flat as the surface of the step. Same keyframe track as the
          // runner, so the step is finished at the exact frame it is landed on.
          const barX = times.map((_, ti) => ti <= apexIdx ? h.x - 18 : STEP_X0[i])
          const barY = times.map((_, ti) => ti <= apexIdx ? gB - h.height : gA - 3)
          const barW = times.map((_, ti) => ti <= apexIdx ? 36 : STEP_X1[i] - STEP_X0[i])
          const barOp = times.map((_, ti) => ti === 0 ? 0 : 1)
          // The legs hold the bar up and have nothing to do once it is down.
          const legOp = times.map((_, ti) => (ti === 0 || ti > apexIdx) ? 0 : 1)
          // The symbol travels with the bar and is left engraved in the face
          // of the step, just under its own nosing, where the runner's feet
          // can never cover it.
          const symX  = times.map((_, ti) => ti <= apexIdx ? h.x : STEP_X0[i] + 20)
          const symY  = times.map((_, ti) => ti <= apexIdx ? gB - h.height / 2 + 6 : gA + 18)
          const symSc = times.map((_, ti) => ti <= apexIdx ? 1 : 0.84)
          const symOp = times.map((_, ti) =>
            ti === 0 ? 0 : ti < apexIdx ? 0.34 : ti === apexIdx ? 1 : ti === N - 1 ? 0 : 0.72)
          return (
            <g key={h.x}>
              <motion.ellipse cx={h.x} cy={gB + 4} rx="17" ry="3.2" fill="#000"
                initial={{ opacity:0 }}
                animate={{ opacity: legOp.map(v => v * (darkMode ? 0.24 : 0.11)) }} transition={RUN}/>
              <motion.ellipse cx={h.x - GAP - 6} cy={gB + 3} ry="3.4" fill={ink2}
                initial={{ rx:3, opacity:0 }}
                animate={{ rx: puff.map(v => 3 + v * (9 + h.height * 0.3)),
                           opacity: puff.map(v => v * (darkMode ? 0.34 : 0.26)) }} transition={RUN}/>
              <motion.circle cx={h.x} cy={gB - h.height} r="20" fill="none" stroke={color} strokeWidth="2.5"
                initial={{ scale:0, opacity:0 }}
                animate={{ scale:pulse, opacity:pulse.map(v => v * 0.55) }} transition={RUN}/>
              <motion.circle cx={h.x} cy={gB - h.height} r="28" fill="none" stroke={color} strokeWidth="1.4"
                initial={{ scale:0, opacity:0 }}
                animate={{ scale:pulse, opacity:pulse.map(v => v * 0.28) }} transition={RUN}/>
              {isMiss && (
                <motion.circle cx={h.x} cy={gB - h.height} r="38" fill="none" stroke={color} strokeWidth="1.2"
                  initial={{ scale:0, opacity:0 }}
                  animate={{ scale:pulse, opacity:pulse.map(v => v * 0.2) }} transition={RUN}/>
              )}
              <motion.text x={h.x + 22} y={gB - h.height - 20} textAnchor="middle" fontSize="14"
                initial={{ opacity:0, scale:0.6 }}
                animate={{ opacity:pulse, scale:pulse.map(v => 0.6 + v * 0.6) }} transition={RUN}>✨</motion.text>

              <motion.g initial={{ x:0, rotate:0 }} animate={{ x:hitShake, rotate:hitTilt }}
                transition={RUN}
                style={{ transformBox:"view-box", transformOrigin:`${h.x}px ${gB}px` }}>
                <motion.rect x={h.x - 17} y={gB - 3} width="6" height="7" rx="1.5" fill={color}
                  initial={{ opacity:0 }} animate={{ opacity:legOp }} transition={RUN}/>
                <motion.rect x={h.x + 11} y={gB - 3} width="6" height="7" rx="1.5" fill={color}
                  initial={{ opacity:0 }} animate={{ opacity:legOp }} transition={RUN}/>
                <motion.line x1={h.x - 14} y1={gB} x2={h.x - 14} y2={gB - h.height - 2}
                  stroke={color} strokeWidth="3.4" strokeLinecap="round"
                  initial={{ opacity:0 }} animate={{ opacity:legOp }} transition={RUN}/>
                <motion.line x1={h.x + 14} y1={gB} x2={h.x + 14} y2={gB - h.height - 2}
                  stroke={color} strokeWidth="3.4" strokeLinecap="round"
                  initial={{ opacity:0 }} animate={{ opacity:legOp }} transition={RUN}/>
                <motion.rect height="7" rx="3.5" fill={color}
                  initial={{ x:barX[0], y:barY[0], width:barW[0], opacity:0 }}
                  animate={{ x:barX, y:barY, width:barW, opacity:barOp }} transition={RUN}/>
                <motion.rect height="7" rx="3.5" fill="url(#stGloss)"
                  initial={{ x:barX[0], y:barY[0], width:barW[0], opacity:0 }}
                  animate={{ x:barX, y:barY, width:barW, opacity:barOp }} transition={RUN}/>
              </motion.g>

              {isMiss && [-52, -8, 36].map((deg, k) => {
                const rad = (deg - 90) * Math.PI / 180
                const bx = h.x + 5, by = gB - h.height - 1
                const len = k === 1 ? 19 : 15
                return (
                  <motion.line key={`clip-${k}`} x1={bx + Math.cos(rad) * 4} y1={by + Math.sin(rad) * 4}
                    x2={bx + Math.cos(rad) * len} y2={by + Math.sin(rad) * len}
                    stroke={color} strokeWidth="3" strokeLinecap="round"
                    initial={{ opacity:0 }} animate={{ opacity:hitFlash }} transition={RUN}/>
                )
              })}

              <motion.text textAnchor="middle" fontFamily="'DM Mono',monospace"
                fontSize="17" fontWeight="800" fill={colorT}
                initial={{ x:symX[0], y:symY[0], opacity:0, scale:symSc[0] }}
                animate={{ x:symX, y:symY, opacity:symOp, scale:symSc }} transition={RUN}
                style={{ transformBox:"fill-box", transformOrigin:"center" }}>{h.symbol}</motion.text>
            </g>
          )
        })}

        {/* The flag is at the top of the staircase, because that is where the
            lap now ends. */}
        <motion.circle cx={TRACK_END} cy={TOP_G - LIFT} r="20" fill="none" stroke={sand} strokeWidth="2.5"
          initial={{ scale:0, opacity:0 }}
          animate={{ scale:finishPulse, opacity:finishPulse.map(v => v * 0.55) }} transition={RUN}/>
        <line x1={FLAG_X} y1={TOP_G + 4} x2={FLAG_X} y2={TOP_G - 40}
          stroke={ink2} strokeWidth="2.2" strokeLinecap="round"/>
        <rect x={FLAG_X} y={TOP_G - 40} width="12" height="12" fill={card} stroke={ink2} strokeWidth="1"/>
        {[0,1,2].flatMap(r => [0,1,2].map(c => (
          (r + c) % 2 === 0 ? (
            <motion.rect key={`f-${r}-${c}`} x={FLAG_X + c * 4} y={TOP_G - 40 + r * 4}
              width="4" height="4" fill={ink} initial={{ opacity:1 }}
              animate={{ opacity:[1, 0.5, 1] }}
              transition={{ duration:1.8, repeat:Infinity, ease:"easeInOut", delay:c * 0.12 }}/>
          ) : null
        )))}

        <motion.g initial={{ x:xs[0], y:ys[0], rotate:rotate[0], scaleX:scaleX[0], scaleY:scaleY[0], opacity:0 }}
          animate={{ x:xs, y:ys, rotate, scaleX, scaleY, opacity:runnerOpacity }} transition={RUN}
          style={{ filter:`drop-shadow(0 4px 6px ${warm}55)` }}>
          <text x="0" y="0" textAnchor="middle" dominantBaseline="middle" fontSize="34">🧠</text>
        </motion.g>
      </svg>

      <div style={{ position:"relative", fontFamily:"'Fraunces',serif", fontWeight:700,
        fontSize:"1.3rem", color:ink, textAlign:"center", lineHeight:1.4, margin:"0.9rem 0.4rem 1.2rem",
        letterSpacing:"-0.015em" }}>
        {L("Every hurdle you clear becomes the step you clear the next one from.",
           "Ogni ostacolo che superi diventa il gradino da cui superi il prossimo.")}
      </div>

      {/* THE LEGEND IS GONE, AND THAT IS THE IMPROVEMENT.
          Under the picture there was a heading, "what you are looking at",
          and three medallioned rows explaining that the runner is you, that
          a hurdle is the work and that what you clear stays cleared. A
          drawing that needs a key is a drawing that has not landed, and
          three slogans under it do not fix that, they announce it. The
          picture already says all three: the runner runs, each bar he
          clears lies down as the step he climbs next, and he ends the lap
          standing on all four. One line under it is the most it should ever
          have had. */}
    </motion.div>
  )
}

// ── "How training works" ─────────────────────────────────────────────────────
// Three systems, one card each, in plain readable prose rather than tiny
// captions. The coach has a card here again, because a reader who has just
// been greeted by him still wants the one-paragraph answer to "what is he
// for", and a card is the right place for that answer. What the card must
// not be is the INTRODUCTION: that happens on its own, in the corner, the
// moment the page settles. See PiArrival.jsx. Each card carries an accent rail down its left edge, a ringed
// icon tile, a one-line ANSWER set larger than the body and marked off with
// a rail of its own so it reads as the answer rather than as the first line
// of the paragraph, and the paragraph underneath as support. `n` is a
// label, not a count: three systems that run at the same time are not an
// order, so a numeral in the corner would be decoration wearing the costume
// of information.
function InfoCard({ icon, accent, title, lead, beats, kicker, children, card, bdr, ink, ink2,
                    extra, n, dark = false, delay = 0 }) {
  return (
    <motion.div initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }} transition={{ delay }}
      whileHover={{ y:-3 }}
      style={{ position:"relative", overflow:"hidden", flex:"1 1 300px",
               background:`linear-gradient(160deg, ${accent}14, ${card} 60%)`,
               borderTop: `1.5px solid ${accent}40`, borderRight: `1.5px solid ${accent}40`, borderBottom: `1.5px solid ${accent}40`, borderLeft:`5px solid ${accent}`,
               borderRadius:18, padding:"1.05rem 1.2rem 1.15rem" }}>
      {/* The header was 50px of tile beside a 1.44rem title over its own
          rule, which is a card's worth of furniture before a word of the
          card is read. Everything in it is a step smaller and the rule sits
          closer, so three cards in a column lose most of a screen. */}
      <div style={{ position:"relative", display:"flex", alignItems:"center", gap:"0.7rem",
                    paddingBottom:"0.6rem", marginBottom:"0.7rem",
                    borderBottom:`1px solid ${accent}33` }}>
        <div style={{ width:42, height:42, borderRadius:13, background:`${accent}22`,
                      border:`1.5px solid ${accent}55`, display:"flex", alignItems:"center",
                      justifyContent:"center", fontSize:"1.26rem", flexShrink:0, lineHeight:1,
                      boxShadow:`inset 0 0 0 3px ${accent}12` }}>
          {icon}
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.78rem)", letterSpacing:"0.14em",
                        // The accent DEEPENED, not raw. 12px at weight 800
                        // needs 4.5:1, and raw warm measures 3.77 against
                        // this paper while raw sand measures 3.08. Both
                        // failed, on three cards, since the day they were
                        // written.
                        textTransform:"uppercase", color:textSafe(accent, dark), fontWeight:800,
                        marginBottom:"0.14rem" }}>
            {n}
          </div>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.32rem", fontWeight:700, color:ink,
                        lineHeight:1.14, letterSpacing:"-0.012em" }}>
            {title}
          </div>
        </div>
      </div>
      {lead && (
        <div style={{ position:"relative", display:"flex", gap:"0.6rem", alignItems:"flex-start",
                      marginBottom:"0.65rem" }}>
          <span aria-hidden="true" style={{ flexShrink:0, width:3.5, alignSelf:"stretch",
            borderRadius:2, background:accent, marginTop:"0.28rem", minHeight:"1.2rem" }} />
          <div style={{ fontSize:"1.26rem", color:ink, lineHeight:1.36 }}>{lead}</div>
        </div>
      )}
      {/* The body used to be one paragraph per card, which on a phone is six
          or seven lines of flat prose under a lead that has already made the
          claim. Where the content is a list, and on all three cards it was,
          it is broken into one beat per block.

          The dots are gone. A coloured dot at the head of three consecutive
          blocks reads as a divider between them rather than as a bullet in
          front of each, and the space between the blocks was already saying
          everything the dots were. */}
      {beats && (
        <div style={{ position:"relative", display:"flex", flexDirection:"column",
                      gap:"0.58rem" }}>
          {beats.map((b, i) => (
            <div key={i} style={{ fontSize:"1.17rem", color:ink, lineHeight:1.55 }}>{b}</div>
          ))}
        </div>
      )}
      {children && (
        <div style={{ position:"relative", fontSize:"1.06rem", color:ink2, lineHeight:1.6 }}>
          {children}
        </div>
      )}
      {/* The one line on the card worth carrying away, on its own rule.
          Buried as the last clause of the paragraph it read as more of the
          same, and on every one of these three cards it was the best
          sentence in the card. */}
      {kicker && (
        <div style={{ position:"relative", marginTop:"0.85rem", paddingTop:"0.7rem",
                      borderTop:`1px solid ${accent}3a`, fontSize:"1.17rem", color:ink,
                      lineHeight:1.5 }}>
          {kicker}
        </div>
      )}
      {extra}
    </motion.div>
  )
}

// ── A LONG SECTION, FOLDED ON A PHONE ────────────────────────────────────
//
// Measured on a 390px screen before this existed: the home page was 24,734
// pixels tall, twenty nine phone screens, and a reader had to scroll NINE
// of them through prose before reaching a chapter they could open. Simone:
// "sul telefono si vede a schermate giganti, devi scorrere tantissimo",
// and he is right, and he also said what the answer is not: shrinking the
// phone down to the desktop layout, where nothing can be read.
//
// So this is the middle. Nothing is deleted and nothing is reworded. On a
// narrow screen a long section opens folded: its first screenful is there,
// it fades out, and one press gives the rest. On a wide screen it does not
// exist at all and the section renders exactly as it did.
//
// It is a fold and not a toggle in the chrome: the reader is not asked to
// configure anything, they are shown the top of something and offered the
// rest of it.
// (VoiceSection stood here, a chooser for Pi's voice at the foot of the page.
// Simone has chosen the voice and every fixed line is recorded in it, so the
// choice is gone from everywhere: here, beside the speaker in a chapter, and
// beside a line Pi says. See getBestVoice in Coach.jsx for what the engine
// is asked for on the few lines that cannot be recorded.)

// ── THE THREE QUESTIONS, OFFERED AND NOT IMPOSED ─────────────────────────
//
// They used to stand in front of the first chapter anybody pressed. That is
// the fault Simone reported: a press that opens something else. They are
// still worth asking, because the level, the field and the goal are what
// every recommendation in the app is built on, so they move here, onto the
// page the reader is already on, where taking them is a choice and leaving
// them costs nothing.
//
// It appears only for a reader who has not answered, it can be sent away,
// and once sent away it does not come back for a fortnight. That is the
// same machinery the old gate used; what has changed is that it no longer
// has a door behind it.
// ── THE FRONT DOOR ──────────────────────────────────────────────────────
// The most important thing on the front page, and for a long time it was
// dressed as the least: a white box of three lines between the claim and the
// football paragraph, "What this place is" over a button. Simone: it is the
// part of the page that matters most, it is wedged between one sentence and
// the next, and the people who see it are mostly people coming BACK. He is
// right on all three counts. A first visit meets the four intro cards, so
// whoever reads this page has usually been inside already, and telling them
// what the place is a second time is a leaflet handed to somebody holding a
// key.
// So the card now has a room of its own: the right-hand column beside the
// name on a desktop, the full width under the claim on a phone, and it is
// built for the reader who is returning. It shows where they left off, in
// that chapter's own colour and drawing, what they have behind them, and
// the door back in. A stranger gets the same frame with the three facts a
// stranger needs instead.
// The id stays on it: the bar at the top of the window appears when this
// card has left the screen, and goes when it comes back.
function FrontDoor({ known, asks, onEnter, upNext, onOpen, visited, streak, rated,
                     ink, ink2, bdr, card, darkMode }) {
  const warmT = darkMode ? "#d4703a" : "#c8602a"
  const sageT = darkMode ? "#7fa88f" : "#4a7c59"
  const [hover, setHover] = useState(0)
  const m = known && upNext && upNext.kind !== "mastered" ? upNext.mod : null
  const going = upNext && upNext.kind === "continue"
  const col = (m && m.color) || warmT
  const colT = textSafe(col, darkMode)
  // Only what is true and not zero. A strip of noughts is not a welcome.
  const facts = known ? [
    visited > 0 && { n: visited, of: "/ 22", label: visited === 1 ? L("chapter opened", "capitolo aperto") : L("chapters opened", "capitoli aperti") },
    streak >= 2 && { n: streak, label: L("days in a row", "giorni di fila") },
    rated > 0 && { n: rated, label: rated === 1 ? L("skill rated", "abilità valutata") : L("skills rated", "abilità valutate") },
  ].filter(Boolean) : []
  // JUST ARRIVED IS NOT "WELCOME BACK". A reader who has answered the three
  // questions a minute ago is known, so this card shows their season, but
  // they have opened nothing yet and have never been away. Simone sends
  // every new reader here after the questions, so this is the first thing
  // most of them see, and it greets them as what they are: about to start.
  const fresh = known && !visited
  const chip = {
    position:"absolute", top:14, left:14, padding:"0.32rem 0.7rem", borderRadius:999,
    background: darkMode ? "rgba(17,15,12,0.55)" : "rgba(255,253,248,0.9)",
    color: darkMode ? "#fffdf8" : (m ? colT : warmT),
    fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.78rem)", fontWeight:800,
    letterSpacing:"0.16em", textTransform:"uppercase",
    boxShadow:"0 2px 8px rgba(0,0,0,0.08)",
  }
  return (
    <motion.section id="kaus-door" aria-label={fresh ? L("Your season", "La tua stagione") : known ? L("Welcome back", "Bentornato") : L("New here", "Sei nuovo qui")}
      initial={{ opacity:0, y:14 }} animate={{ opacity:1, y:0 }}
      transition={{ duration:0.5, delay:0.2, ease:[0.22,0.61,0.36,1] }}
      style={{ position:"relative", borderRadius:22, overflow:"hidden", background:card,
               border:`1.5px solid ${col}45`,
               boxShadow: darkMode ? `0 18px 44px rgba(0,0,0,0.45)` : `0 18px 44px ${col}24, 0 2px 6px ${col}14` }}>
      {/* THE PICTURE AT THE TOP. For somebody coming back it is the chapter
          they were in, drawn in its own colour, the same band the chapter's
          card in the catalogue carries, so the two are visibly one place. For
          a stranger it is the four symbols of the hurdle track climbing from
          warm to sage. */}
      <div aria-hidden="true" style={{ position:"relative", height:"clamp(96px, 13vw, 120px)", overflow:"hidden",
        background: m
          ? `linear-gradient(135deg, ${col}c4 0%, ${col} 68%, ${darken(col, 0.2)} 100%)`
          : `linear-gradient(120deg, ${warmT} 0%, ${darken(warmT, 0.05)} 35%, ${sageT} 100%)` }}>
        {m ? <ModuleMotif n={m.n} tint="rgba(255,255,255,0.55)" fade={1}/> : (
          <svg aria-hidden="true" viewBox="0 0 400 120" preserveAspectRatio="xMidYMid slice"
               style={{ position:"absolute", inset:0, width:"100%", height:"100%" }}>
            <path d="M0 104 H110 V82 H200 V60 H290 V38 H400" fill="none"
                  stroke="rgba(255,255,255,0.42)" strokeWidth="3" strokeLinejoin="round"/>
            {[["\u221a", 70, 94], ["\u03a3", 160, 72], ["\u03c0", 250, 50], ["\u221e", 340, 28]].map(([t, x, y], i) => (
              <text key={i} x={x} y={y} textAnchor="middle" fontFamily="Fraunces, Georgia, serif"
                    fontSize="26" fontWeight="700" fill={`rgba(255,255,255,${0.5 + i * 0.12})`}>{t}</text>
            ))}
          </svg>
        )}
        <span style={chip}>{fresh ? L("Your season", "La tua stagione") : known ? L("Welcome back", "Bentornato") : L("New here", "Sei nuovo qui")}</span>
        {/* Which part of the subject the chapter below belongs to, in the
            band's own corner, so the picture is labelled. */}
        {m && m.cat && (
          <span style={{ ...chip, top:"auto", left:"auto", right:14, bottom:12,
                         display:"inline-flex", alignItems:"center", gap:"0.4rem",
                         letterSpacing:"0.12em" }}>
            <Glyph id={String(m.cat).toLowerCase()} col={darkMode ? "#fffdf8" : colT} size={14}/>
            {catName(m.cat)}
          </span>
        )}
      </div>

      <div style={{ padding:"clamp(1.15rem, 3vw, 1.5rem) clamp(1.15rem, 3vw, 1.55rem) clamp(1.2rem, 3vw, 1.5rem)" }}>
        {known ? (
          <>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.8rem)",
                          letterSpacing:"0.16em", textTransform:"uppercase", fontWeight:800,
                          color:colT, marginBottom:"0.45rem" }}>
              {m ? (fresh && upNext.fromProfile ? L("First in your season", "La prima della tua stagione") : nextEyebrow(upNext, L("Where you left off", "Dove eri rimasto"))) : L("Every chapter walked through", "Ogni capitolo percorso")}
            </div>
            <div style={{ fontFamily:"'Fraunces',serif", fontSize:"clamp(1.6rem, 5vw, 2.05rem)",
                          fontWeight:700, color:ink, lineHeight:1.1, letterSpacing:"-0.022em",
                          marginBottom:"0.55rem" }}>
              {m ? chName(m, m.n) : L("Now the match is the training.", "Adesso l'allenamento è la partita.")}
            </div>
            <div style={{ fontSize:"1.06rem", color:ink2, lineHeight:1.55 }}>
              {m ? (L(HOOKS[m.n], HOOKS_IT[m.n]) || m.desc)
                 : L("Questions from every chapter, with nothing on the screen saying which idea they want.",
                     "Domande da ogni capitolo, senza niente sullo schermo che dica quale idea vogliono.")}
            </div>
            {/* THE RECORD, DRAWN. It was a row of two or three numbers between
                hairlines, which is a receipt. The twenty-two chapters are a
                strip now, in catalogue order, each opened one filled in its
                discipline's colour, so "2 of 22" is something you see rather
                than read; the numbers sit under it as two quiet chips. */}
            {known && (
              <div style={{ marginTop:"1.15rem", padding:"0.85rem 0.9rem 0.8rem", borderRadius:14,
                            background: darkMode ? "rgba(255,255,255,0.03)" : "#faf6ef",
                            border:`1px solid ${bdr}` }}>
                <div aria-hidden="true" style={{ display:"flex", gap:3, alignItems:"flex-end", height:22 }}>
                  {CHAPTER_ORDER.map((n, i) => {
                    let st = {}
                    try { st = getModuleStats(n) || {} } catch {}
                    const on = !!(st.introSeen || st.visited)
                    const here = m && m.n === n
                    const c = chapterColor(n)
                    return (
                      <span key={n} title={CHAPTERS[n] && chName(CHAPTERS[n], n)}
                        style={{ flex:1, borderRadius:3,
                                 height: here ? 22 : on ? (st.learnCompleted ? 18 : 14) : 8,
                                 background: on ? c : here ? "transparent" : (darkMode ? "#3a342b" : "#e6ddcf"),
                                 border: here ? `2px solid ${c}` : "none", boxSizing:"border-box",
                                 transition:"height 0.3s" }}/>
                    )
                  })}
                </div>
                <div style={{ display:"flex", flexWrap:"wrap", alignItems:"baseline", gap:"0.35rem 0.9rem",
                              marginTop:"0.65rem" }}>
                  <span style={{ fontSize:"0.98rem", color:ink, lineHeight:1.35 }}>
                    <strong style={{ fontFamily:"'Fraunces',serif", fontSize:"1.25rem" }}>{visited}</strong>
                    <span style={{ color:ink2 }}>{L(" of 22 chapters opened", " capitoli aperti su 22")}</span>
                  </span>
                  {facts.filter(f => !f.of).map((f, i) => (
                    <span key={i} style={{ marginLeft: i === 0 ? "auto" : 0, fontFamily:"'DM Mono',monospace",
                                           fontSize:"max(12.4px, 0.78rem)", fontWeight:700, color:colT,
                                           background:`${col}14`, border:`1px solid ${col}38`,
                                           borderRadius:999, padding:"0.22rem 0.6rem", whiteSpace:"nowrap" }}>
                      {f.n} {f.label}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            {/* Three lines, not a paragraph. Each answers a different question
                a stranger is actually asking, in the order they ask it: what
                is this, what happens when I get something wrong, and what does
                it cost me. */}
            <div style={{ fontFamily:"'Fraunces',serif", fontSize:"clamp(1.45rem, 4.6vw, 1.8rem)",
                          fontWeight:700, color:ink, lineHeight:1.18, letterSpacing:"-0.02em",
                          marginBottom:"0.6rem" }}>
              {L(<>Twenty-two chapters of mathematics you{" "}
              <span style={{ color:warmT }}>work rather than read</span>.</>,
                 <>Ventidue capitoli di matematica che{" "}
              <span style={{ color:warmT }}>si fanno invece di leggerli</span>.</>)}
            </div>
            <div style={{ fontSize:"1.08rem", color:ink, lineHeight:1.55 }}>
              {L(<>Get one wrong and Pi names{" "}
              <strong style={{ color:sageT, fontWeight:700 }}>the idea behind the mistake</strong>,
              rather than marking it.</>,
                 <>Sbagli e Pi dà un nome{" "}
              <strong style={{ color:sageT, fontWeight:700 }}>all'idea dietro l'errore</strong>,
              invece di segnartelo.</>)}
            </div>
            <div style={{ fontSize:"0.98rem", color:ink2, lineHeight:1.5, marginTop:"0.45rem" }}>
              {L("Free. No account, nothing to install.", "Gratis. Nessun account, niente da installare.")}
            </div>
          </>
        )}

        {/* ONE DOOR, AND IT LEADS TO THE TRAINING GROUND. For somebody
            coming back there is a second, quieter one beside it that skips
            the training ground and goes straight into the chapter named
            above, because that is very often the only thing they came for. */}
        <button type="button" onClick={onEnter}
          onMouseEnter={() => setHover(1)} onMouseLeave={() => setHover(0)}
          style={{ ...ctaStyle(warmT, { wide:true, size:"lg", dark:darkMode }), marginTop:"1.2rem",
                   transform: hover === 1 ? "translateY(-1px)" : "none",
                   boxShadow: hover === 1 ? `0 12px 26px ${warmT}4d` : `0 8px 20px ${warmT}3d` }}>
          {known && !fresh ? L("Back to training", "Torna ad allenarti") : L("Start training", "Inizia ad allenarti")}
          <span aria-hidden="true" style={{ display:"inline-block", transition:"transform 0.2s",
                 transform: hover === 1 ? "translateX(4px)" : "none" }}>{"\u2192"}</span>
        </button>
        {m && onOpen && (
          <button type="button" onClick={() => onOpen(m.n)}
            onMouseEnter={() => setHover(2)} onMouseLeave={() => setHover(0)}
            style={{ ...ctaStyle(colT, { kind:"ghost", wide:true, dark:darkMode }), marginTop:"0.6rem",
                     background: hover === 2 ? `${col}14` : (darkMode ? "transparent" : "#fffdf8") }}>
            {going ? L("Straight back into ", "Torna dritto in ") : L("Straight into ", "Dritto in ")}{chName(m, m.n, true) || m.name}
          </button>
        )}
        {/* SAID BEFORE THE PRESS, NOT DISCOVERED AFTER IT. The questions are
            asked once, and not at all for somebody who has already walked
            past them, so the line is there only when it is true. */}
        {asks && (
          <div style={{ marginTop:"0.7rem", fontSize:"0.98rem", lineHeight:1.5, color:ink2, textAlign:"center",
                        textWrap:"balance" }}>
            {L("Three questions on the way in, so the order is yours.", "Tre domande all'ingresso, così l'ordine è il tuo.")}
          </div>
        )}
      </div>
    </motion.section>
  )
}

// ── THE THREE QUESTIONS, AS A CARD WORTH ITS SPACE ──────────────────────
// It stood in the left half of the training ground's top row as an eyebrow,
// two sentences and two buttons, and the row is as tall as the training card
// beside it, so the lower half of it was empty paper. Simone saw the hole.
// It now shows what it is offering: the three questions themselves, each
// with its number and its colour as the questions screen draws them, and
// the buttons sit at the foot of the card where the hole was.
// The kickers and titles are the ones in QUESTIONS in Onboarding.jsx. They
// are written out here rather than imported because that file is loaded
// only when somebody opens the questions.
const OFFER_QS_IT = [
  ["Dove si ferma", "Dove smette di essere facile?"],
  ["Cosa vuoi", "In cosa vuoi diventare bravo davvero?"],
  ["Per cosa", "E per cosa ti stai allenando?"],
]
const OFFER_QS = [
  ["Where it stops", "Where does it stop being easy?"],
  ["What you want", "What do you most want to get properly good at?"],
  ["What for", "And what are you training for?"],
]
function OnboardingOffer({ ink, ink2, bdr, card, warm, darkMode, onOpen, onGone }) {
  const [gone, setGone] = useState(false)
  const due = (() => { try { return onboardingInviteDue() } catch { return false } })()
  if (gone || !due) return null
  const warmT = textSafe(warm, darkMode)
  const hues = [warmT, darkMode ? "#7fa88f" : "#2d5a4e", textSafe(darkMode ? "#b89848" : "#a8893e", darkMode)]
  return (
    <div style={{ height:"100%", boxSizing:"border-box", display:"flex", flexDirection:"column",
                  padding:"1.2rem 1.3rem 1.25rem", borderRadius:18,
                  background:`linear-gradient(150deg, ${warmT}${darkMode ? "22" : "12"} 0%, ${card} 60%)`,
                  border:`1.5px solid ${warmT}40`, boxShadow:`0 10px 28px ${warmT}14` }}>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.8rem)", letterSpacing:"0.16em",
                    textTransform:"uppercase", color:warmT, fontWeight:800, marginBottom:"0.5rem" }}>
        {L("Three questions", "Tre domande")}
      </div>
      <p style={{ margin:"0 0 1rem", fontSize:"1.06rem", lineHeight:1.55, color:ink }}>
        {L("Where you are, what you are drawn to, and what you want out of this. Everything this page suggests afterwards is then aimed at you rather than at nobody.",
           "Dove sei, cosa ti attira, e cosa vuoi ottenere. Tutto quello che questa pagina ti suggerisce dopo sarà pensato per te, non per nessuno.")}
      </p>
      <div style={{ display:"flex", flexDirection:"column", gap:"0.55rem", marginBottom:"1.15rem" }}>
        {OFFER_QS.map(([kick0, title0], i) => { const [kick, title] = L([kick0, title0], OFFER_QS_IT[i]); return (
          <div key={i} style={{ display:"flex", alignItems:"center", gap:"0.7rem" }}>
            <span aria-hidden="true"
                  style={{ width:30, height:30, borderRadius:9, flexShrink:0, display:"grid",
                           placeItems:"center", background:hues[i], color:"#fffdf8",
                           fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.8rem)", fontWeight:800,
                           boxShadow:`0 3px 8px ${hues[i]}40` }}>
              {String(i + 1).padStart(2, "0")}
            </span>
            <span style={{ minWidth:0, lineHeight:1.3 }}>
              <span style={{ fontFamily:"'Fraunces',serif", fontStyle:"italic", fontWeight:600,
                             color:hues[i], fontSize:"1rem", marginRight:"0.45rem" }}>{kick}</span>
              <span style={{ color:ink2, fontSize:"0.98rem" }}>{title}</span>
            </span>
          </div>
        ) })}
      </div>
      <div style={{ display:"flex", gap:"0.8rem", flexWrap:"wrap", alignItems:"center", marginTop:"auto" }}>
        <button onClick={onOpen} style={{ ...ctaStyle(warmT, { dark:darkMode }), flex:"1 1 10rem" }}>
          {L("Answer them", "Rispondi")} &rarr;
        </button>
        {/* NO "NOT NOW". The questions cannot be walked past anywhere
            (Simone: it takes a minute), so the card stays until they are
            answered. */}
      </div>
    </div>
  )
}

function FoldOnPhone({ children, more = "Read the rest", ink, ink2, bdr, card, darkMode, height = 300,
                      className, sec }) {
  const [narrow, setNarrow] = useState(() => {
    try { return window.matchMedia("(max-width: 700px)").matches } catch { return false }
  })
  const [open, setOpen] = useState(false)
  useEffect(() => {
    let mq
    try { mq = window.matchMedia("(max-width: 700px)") } catch { return }
    const f = e => setNarrow(e.matches)
    mq.addEventListener ? mq.addEventListener("change", f) : mq.addListener(f)
    return () => { mq.removeEventListener ? mq.removeEventListener("change", f) : mq.removeListener(f) }
  }, [])
  // THE CLASS HAS TO SURVIVE BOTH SHAPES. The home column orders its
  // sections on a phone, and a section that is a fold has to carry the same
  // class whether it is currently folded or opened out, or it jumps in the
  // order the moment somebody presses "read the rest".
  // NO MORE FOLDS. Simone, reading the front page on his phone: rather than
  // "read the whole thing" buttons to press, show everything on a phone too.
  // A fold hides the writing a reader came for behind a control they have to
  // notice, and on a page read top to bottom with a thumb it is one more
  // thing to stop for. Every section is whole now on every width; what keeps
  // a long page easy to move through is the section strip in the bar at the
  // top (see LandingBar). The component stays as the one place to change
  // this back, and everything below the return is kept for that.
  const FOLDS = false
  if (!FOLDS || !narrow || open) {
    // `sec` names the section for the strip in the bar at the top.
    return (className || sec)
      ? <div className={className} data-sec={sec} style={sec ? { scrollMarginTop:132 } : undefined}>{children}</div>
      : children
  }
  return (
    <div className={className}>
      <div style={{ position:"relative", maxHeight:height, overflow:"hidden" }}>
        {children}
        {/* The fade is the paper, not a grey: a grey band over cream reads
            as a bug on the one screen this exists for.
            THREE STOPS, NOT TWO. A straight ramp is still a third
            transparent twenty pixels from the bottom, so whatever the cut
             happened to land on showed through it: on the home page it was
            the top edge of the card below the opening paragraphs, a faint
            rounded sliver hanging over the "read the rest" line that read
            as a rendering fault rather than as a page continuing. Reaching
            full paper at 82% of a taller fade leaves the last stretch
            genuinely opaque, and nothing peeks. */}
        <div aria-hidden="true" style={{ position:"absolute", left:0, right:0, bottom:0, height:120,
          background:`linear-gradient(to bottom, ${darkMode ? "rgba(26,23,20,0)" : "rgba(250,247,240,0)"} 0%, ${darkMode ? "rgba(26,23,20,0.75)" : "rgba(250,247,240,0.75)"} 48%, ${darkMode ? "#1a1714" : "#faf7f0"} 80%)` }}/>
      </div>
      {/* A PILL, NOT A CAPTION. Five of these on the front page were small
          grey capitals under a hairline, and a reader scrolling past read
          them as section labels rather than as something to press. Centred,
          outlined and in the house button's serif, they read as the door to
          the rest of the section they close. */}
      <div style={{ display:"flex", justifyContent:"center", marginTop:"0.2rem", marginBottom:"2.2rem" }}>
        <button onClick={() => setOpen(true)}
          style={{ display:"inline-flex", alignItems:"center", gap:"0.5rem", minHeight:46,
                   padding:"0 1.2rem", borderRadius:999, cursor:"pointer",
                   background: darkMode ? "transparent" : "#fffdf8", border:`1.5px solid ${bdr}`,
                   color:ink, fontFamily:"'Fraunces',serif", fontSize:"1rem", fontWeight:700,
                   boxShadow: darkMode ? "none" : "0 3px 10px rgba(60,40,20,0.06)" }}>
          {more} <span aria-hidden="true" style={{ color:ink2 }}>↓</span>
        </button>
      </div>
    </div>
  )
}

function HowItWorks({ darkMode, ink, ink2, bdr, card, warm, sage, sand }) {
  // An accent used as TEXT needs more separation from the paper than the
  // same accent used as a fill. textSafe() returns it untouched when it
  // already clears 4.5:1 and deepens it only when it does not.
  const warmT = textSafe(warm, darkMode), sageT = textSafe(sage, darkMode)
  const { rank, next, into, span } = getRankProgress()

  return (
    <div style={{ marginBottom:"3rem" }}>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.92rem", letterSpacing:"0.18em",
                    textTransform:"uppercase", color:textSafe(sand, darkMode), fontWeight:800,
                    marginBottom:"0.55rem" }}>
        {L("Under the hood", "Sotto il cofano")}
      </div>
      <div style={{ fontFamily:"'Fraunces',serif", fontSize:"clamp(1.9rem,5.4vw,2.15rem)",
                    fontWeight:700, color:ink, letterSpacing:"-0.018em", lineHeight:1.1,
                    marginBottom:"0.6rem" }}>
        {L("How training works", "Come funziona l'allenamento")}
      </div>
      {/* The standfirst of the section, set like one: the serif, a size up
          from body, full ink. The three nouns in it wear the three colours
          the three cards below are drawn in, so the sentence and the row
          under it are visibly the same three things in the same order
          before a word of either is read. Nothing is added to say so.

          The hand-drawn stroke under "a name" is gone. It is the mark this
          page keeps for the one claim in the hero, and spending it a second
          time two screens later makes it decoration. */}
      <div style={{ fontFamily:"'Fraunces',serif", fontSize:"clamp(1.24rem,4.2vw,1.42rem)",
                    color:ink, marginBottom:"1.7rem", maxWidth:"52ch", lineHeight:1.52 }}>
        {L(<>Three things run behind every chapter you open, and they are not three scores. The{" "}
        <strong style={{ color:warmT, fontWeight:700 }}>coach</strong> watches, the{" "}
        <strong style={{ color:sageT, fontWeight:700 }}>rating</strong> measures what you can do
        today, and a{" "}
        <strong style={{ color:textSafe(rank.color, darkMode), fontWeight:700 }}>rank</strong> is
        only a name for where the rating has got to.</>,
        <>Dietro ogni capitolo che apri lavorano tre cose, e non sono tre punteggi. Il{" "}
        <strong style={{ color:warmT, fontWeight:700 }}>coach</strong> osserva, il{" "}
        <strong style={{ color:sageT, fontWeight:700 }}>rating</strong> misura cosa sai fare
        oggi, e il{" "}
        <strong style={{ color:textSafe(rank.color, darkMode), fontWeight:700 }}>grado</strong> è
        solo il nome di dove è arrivato il rating.</>)}
      </div>
      <div style={{ display:"flex", gap:"1.1rem", flexWrap:"wrap" }}>
        {/* The row follows the sentence above it: the voice, the
            measurement, then the name the measurement earns. Warm for the
            coach, sage for the rating, the rank's own colour for the rank,
            so the three are told apart before a word of any of them is
            read, and the only one that is not a warm colour is the only one
            of the three that is a number. */}
        <InfoCard icon="🎓" accent={warm} n={L("The coach", "Il coach")} title={L("Pi, your coach", "Pi, il tuo coach")} dark={darkMode}
          card={card} bdr={bdr} ink={ink} ink2={ink2}
          lead={L(<>A companion, <strong style={{ color:warmT }}>not a marker</strong>.</>,
                  <>Un compagno, <strong style={{ color:warmT }}>non un correttore</strong>.</>)}
          beats={[
            L(<>A hint when you stall.</>, <>Un indizio quando ti blocchi.</>),
            L(<>A worked explanation when you ask for one.</>, <>Una spiegazione svolta quando la chiedi.</>),
            L(<>Silence while you are flowing.</>, <>Silenzio mentre fili liscio.</>),
          ]}
          kicker={L(<>Never grades you, never lectures, and not above saying so when the same
            mistake turns up a <strong style={{ color:warmT }}>third time</strong>. Mostly he is
            there to point at the good part, which is the whole difference between a subject you
            get through and one you fall for.</>,
            <>Non ti dà voti, non ti fa la predica, e non si trattiene dal dirtelo quando lo stesso
            errore torna per la <strong style={{ color:warmT }}>terza volta</strong>. Soprattutto
            è lì per indicarti la parte bella, che è tutta la differenza fra una materia che
            sopporti e una di cui ti innamori.</>)}/>

        {/* The swing is not a flat +32 either way. It depends on the
            question's own rating and on how many answers the skill already
            has, and a symmetric move only happens when the two ratings are
            level, so the beats describe the match rather than quoting a
            fixed number. */}
        <InfoCard icon="🎯" accent={sage} n={L("Your rating", "Il tuo rating")} title={L("One rating per skill", "Un rating per ogni abilità")} dark={darkMode}
          card={card} bdr={bdr} ink={ink} ink2={ink2} delay={0.06}
          lead={L(<>It goes <strong style={{ color:sageT }}>down as well as up</strong>.</>,
                  <>Scende <strong style={{ color:sageT }}>come sale</strong>.</>)}
          beats={[
            L(<>Every skill starts at <strong style={{ color:ink }}>1000</strong>, and every practice
              question carries a rating of its own, so answering one is a match against it.</>,
              <>Ogni abilità parte da <strong style={{ color:ink }}>1000</strong>, e ogni domanda di
              pratica ha un rating suo, quindi rispondere è una partita contro di lei.</>),
            L(<>Beat something above your level and the number{" "}
              <strong style={{ color:ink }}>jumps</strong>. Lose to something below it and it falls
              just as hard.</>,
              <>Batti qualcosa sopra il tuo livello e il numero{" "}
              <strong style={{ color:ink }}>salta</strong>. Perdi contro qualcosa sotto e scende
              altrettanto forte.</>),
            L(<>Beat what you were always going to beat and it barely moves, because that proved
              very little.</>,
              <>Batti quello che avresti battuto comunque e si muove appena, perché hai dimostrato
              molto poco.</>),
          ]}
          />

        {/* This card is the same shape as the one beside it: one icon, one
            title, one paragraph, and no progress ring of its own. An icon,
            a donut and prose fighting for one 300px card is what made the
            figure read as badly placed, and the ring then repeated itself
            in the prose underneath. Progress towards the next rank is
            stated here once, as points banked.
            Rank is driven by the same per-skill rating shown everywhere
            else rather than by a separate career-points total that only
            ever climbed, so it is genuinely one system and, like a real
            rating, it can dip on a rough day rather than only climb. */}
        <InfoCard icon={rank.icon} accent={rank.color} n={L("Your rank", "Il tuo grado")} title={rank.name} dark={darkMode}
          card={card} bdr={bdr} ink={ink} ink2={ink2} delay={0.12}
          lead={next
            ? L(<><strong style={{ color:textSafe(rank.color, darkMode) }}>Nine ranks</strong>, First
              Principles up to Grandmaster.</>,
              <><strong style={{ color:textSafe(rank.color, darkMode) }}>Nove gradi</strong>, da First
              Principles a Grandmaster.</>)
            : L(<><strong style={{ color:textSafe(rank.color, darkMode) }}>Grandmaster</strong>, the
              top of the scale.</>,
              <><strong style={{ color:textSafe(rank.color, darkMode) }}>Grandmaster</strong>, il
              gradino più alto.</>)}
          beats={next
            ? [L(<>Each one is a threshold on the rating below, so a rank is never a second score.</>,
                 <>Ognuno è una soglia sul rating qui sotto, quindi un grado non è mai un secondo punteggio.</>),
               L(<>You are at <strong style={{ color:ink }}>{rank.name}</strong> now,{" "}
                 <strong style={{ color:ink }}>{into}</strong> points into the{" "}
                 <strong style={{ color:ink }}>{span}</strong> that reach{" "}
                 <strong style={{ color:ink }}>{next.name}</strong>.</>,
                 <>Adesso sei <strong style={{ color:ink }}>{rank.name}</strong>,{" "}
                 a <strong style={{ color:ink }}>{into}</strong> punti dei{" "}
                 <strong style={{ color:ink }}>{span}</strong> che portano a{" "}
                 <strong style={{ color:ink }}>{next.name}</strong>.</>)]
            : [L(<>Each one is a threshold on the rating below, so a rank is never a second score.</>,
                 <>Ognuno è una soglia sul rating qui sotto, quindi un grado non è mai un secondo punteggio.</>),
               L(<>There is no tenth rank.</>, <>Un decimo grado non esiste.</>)]}
          kicker={L(<>It can go backwards. A rank you hold is a rating you are{" "}
            <strong style={{ color:textSafe(rank.color, darkMode) }}>still holding</strong>, not a
            badge you were handed once.</>,
            <>Può tornare indietro. Un grado che hai è un rating che{" "}
            <strong style={{ color:textSafe(rank.color, darkMode) }}>stai ancora tenendo</strong>, non
            una medaglia ricevuta una volta per tutte.</>)}/>
      </div>
    </div>
  )
}

// ── The confrontation ────────────────────────────────────────────────────────
// The home card shows no evidence: no question out of the bank, no wrong
// option, no verdict set beside the right one. Showing somebody a mistake
// is the right move at the wrong address, so it happens in Repair.jsx,
// which is the room built for it. What is left on this page is the hook.

// What this card is for, and why it took four tries to get right.
//
// It used to show no evidence at all: no question, no wrong option, nothing a
// cause actually says. The reasoning was that showing somebody a mistake is
// the right move at the wrong address and belongs in Repair. The result was a
// panel made entirely of commentary on a record the reader had never been
// shown: "three causes", "the cluster is the cheap part", "one chapter takes
// two off the file". Every word of that is meaningless until you know what a
// cause IS, and nothing on the page said. Read start to finish it did not
// explain what it was for.
//
// So the card shows the causes themselves, in the reader's own words, one per
// row, under one sentence saying where they came from. The rows are the
// evidence and the explanation at once: nothing on the card describes a thing
// that is not on the card.
//
// A later version led with ONE of them quoted at 1.9rem beside a panel whose
// first row was that same sentence again, which is how a badge reading
// "quoted" came to exist. Both are gone. See the branch below.
const COUNT_WORD = { 1: "One", 2: "Two", 3: "Three", 4: "Four", 5: "Five", 6: "Six",
                     7: "Seven", 8: "Eight" }
const countWord = k => COUNT_WORD[k] || String(k)
// `agoWord` and `timesWord` lived here, phrasing an age and a hit count for
// the row that used to carry them. The row is gone, so they are too: a
// helper nobody calls is a promise that the thing it formats is on the
// screen somewhere.


// What fills the gap while the practice runner arrives. One line in the
// page's own voice rather than a spinner, because the wait is a fetch and
// not a computation, and a spinner on a fast connection is a flash of
// something that says nothing.
function SessionLoading({ dark }) {
  return (
    <div role="status" aria-live="polite"
      style={{ padding:"3rem 0", textAlign:"center", fontFamily:"'DM Mono',monospace",
               fontSize:"1rem", letterSpacing:"0.08em", textTransform:"uppercase",
               color: dark ? "#8a7b6c" : "#837c75" }}>
      {L("Dealing the questions", "Distribuisco le domande")}
    </div>
  )
}

// The line a start wears when the questions behind it did not come down.
// One sentence, the cure, and nothing else: the card it sits in has already
// said what the run is for, and a reader who pressed a button and got
// nothing needs to know it was the network and not them.
function DidNotCome({ ink2, warm, darkMode }) {
  return (
    <div role="status" style={{ marginTop: "0.7rem", fontSize: "0.98rem", lineHeight: 1.55,
                                color: ink2, maxWidth: "40ch" }}>
      {tr(<><b style={{ color: textSafe(warm, darkMode), fontWeight: 800 }}>Those questions did not
      come down.</b>{" "}Nothing of yours is lost. Reloading the page gets them.
    </>, <><b style={{ color: textSafe(warm, darkMode), fontWeight: 800 }}>Quelle domande non sono arrivate.</b> Non hai perso niente. Ricaricando la pagina arrivano.</>)}</div>
  )
}

function BeliefCard({ openSkills, onStartCase, onPutToWork, onOpenRepair, rustyCount = 0, poolBusy, poolFailed, ink, ink2, bdr, card, warm, sage, darkMode }) {
  let due = [], withRechecks = []
  try { due = dueBeliefs() } catch {}
  try { withRechecks = dueBeliefs({ includeRechecks: true }) } catch {}
  // A belief whose id has since been renamed or dropped from the catalogue
  // has no sentence to quote. Filtering here stops the card counting it in
  // the CAUSES badge and then falling through to the empty state, which
  // announced open causes and said nothing was open directly underneath.
  const live = due.filter(b => beliefExists(b.id))
  // A belief closed weeks ago is not something currently believed, so it is
  // never listed under this heading. It is still a reason to train, so it
  // can still start a run.
  const rechecks = withRechecks.filter(b => b.status === "retired" && beliefExists(b.id))
  // WHETHER THERE IS A FILE, WHICH IS NOT THE SAME QUESTION AS WHETHER ITS
  // SENTENCES HAVE ARRIVED. This was `getMisconception(live[0].id)`, so a
  // reader with two open causes whose chapter file was still on the wire,
  // or had failed, fell through to the other branch of this card and was
  // told "Nothing has landed here yet" with two things sitting in the
  // file. Nothing inside the branch prints a sentence any more: it is a
  // count, a chapter total and an age, all of which are resident. So the
  // question to ask is the resident one.
  const top = live.length > 0
  // THREE THINGS THIS CARD TRIED AND DOES NOT DO ANY MORE, so that the
  // fourth attempt is not made a fifth time:
  //   three facts about the file, a count of open causes, a count of the
  //   chapters they touch and the age of the oldest, which were still being
  //   computed on every render of this page long after the rows that
  //   printed them came out. One of them walked the belief spine and one
  //   read Date.now() during render, for nothing;
  //   the three sentences themselves, which Simone turned down because a
  //   door should not empty itself out;
  //   the three skills they corrupt, computed here from the spine, which
  //   he turned down as a line that nags rather than tells.
  // What the card carries instead is one paragraph and one door.
  // Not the orange. Every chapter card on this page is orange, the hero is
  // orange, and a panel in the same hue as everything around it has to
  // shout to be seen. Ochre is still in the family and still warm, and it
  // is the colour of a record rather than of an alarm, which is what this
  // is: a ledger of things left open, not a warning light.
  const col = live.length ? (darkMode ? "#c9a227" : "#a8893e") : sage

  // AND THIS ONE WAITS TOO. Same reason as the shape card above it: an
  // empty file explaining that it is empty is the third zero in a row on a
  // page somebody has just opened. It has everything to say the moment one
  // wrong answer has a name on it, and nothing to say before.
  if (live.length === 0 && rechecks.length === 0 && rustyCount === 0) return null

  // Severity as a colour is gone in full: `heat`, the ochre it never used,
  // and `bad`. I kept `bad` on the last pass with a comment saying the
  // empty-file branch below still read it. It does not, and did not: the
  // lint run said so and a search of the whole component confirmed it. A
  // comment asserting that something is used is not evidence that it is.

  // The three doors, held as a value because the card's two states put them
  // in different places: beside the voice in the open file, and under the
  // paragraph when there is nothing on file yet.
  const actions = (
    <div style={{ display: "flex", gap: "0.7rem", flexWrap: "wrap", alignItems: "center" }}>
      {/* The one door that leads to the whole thing: every cause, why it
          caught the reader, the machine that takes it apart, and the retest. */}
      {onOpenRepair && (live.length > 0 || rechecks.length > 0) && (
        <motion.button whileHover={{ y: -3, boxShadow: `0 16px 38px ${col}66` }}
          whileTap={{ scale: 0.97 }} onClick={() => onOpenRepair(null)}
          style={{ display: "inline-flex", alignItems: "center", gap: "0.75rem",
                   background: `linear-gradient(135deg, ${col}, ${col}d0)`, border: "none",
                   borderRadius: 14, padding: "0.95rem 1.6rem", color: "#fff", fontWeight: 800,
                   fontSize: "clamp(1.14rem,3.4vw,1.26rem)", cursor: "pointer",
                   fontFamily: "'Fraunces',serif", letterSpacing: "-0.01em",
                   boxShadow: `0 8px 26px ${col}55`, minHeight: 56 }}>
          {live.length > 0 ? tr("Take them apart", "Smontale") : tr("Open the file", "Apri il fascicolo")}
          <motion.span aria-hidden="true" animate={{ x: [0, 4, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
            style={{ fontFamily: "'DM Mono',monospace", fontSize: "1.1rem" }}>&rarr;</motion.span>
        </motion.button>
      )}
      {/* Three doors were drawn as one filled button and two outlines of
          identical weight, so the eye had to read all three labels to find
          out that they are not three equal choices. They are a door, a
          shortcut and a side road, and they are now drawn that way: filled,
          outlined, and plain text. The long third label was also the only
          one without an arrow, which is what pushed it onto a line of its
          own and left the card looking unfinished. */}
      {(live.length > 0 || rechecks.length > 0 || rustyCount > 0) && onStartCase && (
        <button onClick={onStartCase} disabled={poolBusy} aria-busy={poolBusy || undefined}
          style={{ background: "none", border: `1.5px solid ${col}77`, borderRadius: 12,
                   padding: "0.7rem 1.15rem", color: textSafe(col, darkMode), fontWeight: 700,
                   fontSize: "1.02rem", cursor: poolBusy ? "default" : "pointer", fontFamily: "inherit",
                   minHeight: 46, whiteSpace: "nowrap", opacity: poolBusy ? 0.65 : 1 }}>
          {poolBusy ? tr("Dealing the questions\u2026", "Preparo le domande…")
            : live.length > 0 ? tr("Six questions instead \u2192", "Piuttosto, sei domande →")
            : rechecks.length > 0 ? tr("Six questions, one is a recheck \u2192", "Sei domande, una è un ricontrollo →")
            : tr("Six questions, on what has gone quiet \u2192", "Sei domande, su ciò che si è fatto silenzioso →")}
        </button>
      )}
      {poolFailed && <DidNotCome ink2={ink2} warm={warm} darkMode={darkMode} />}
      {/* The map had a button here and two more in the card directly above
          this one, which is how a third door ends up leading somewhere the
          reader can already reach without leaving the screen. It is gone from
          the open file. It stays in the empty state, where there is no file to
          open and the map is the only thing left to look at. */}
      {!live.length && (
        <button onClick={openSkills}
          style={{ background: "none", border: `1.5px solid ${col}77`, borderRadius: 12,
                   padding: "0.7rem 1.15rem", color: textSafe(col, darkMode), fontWeight: 700,
                   fontSize: "1.02rem", cursor: "pointer", fontFamily: "inherit",
                   minHeight: 46, whiteSpace: "nowrap" }}>
          {(rechecks.length || rustyCount) ? tr("Open the map \u2192", "Apri la mappa →") : tr("See how the map works \u2192", "Guarda come funziona la mappa →")}
        </button>
      )}
    </div>
  )

  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
      style={{ position: "relative", overflow: "hidden",
               // This is a record, not an alarm. A full-strength wash
               // across the whole panel made it the loudest thing on a page
               // of warm cards and left the rows inside it fighting their
               // own background for attention, which is backwards: the rows
               // are the content and the panel is the folder they sit in.
               // The colour is spent in three places instead, where it
               // carries meaning: the rail down the side, the count, and
               // the one button that opens the thing.
               // Flat, not a gradient. A wash that starts tinted and fades
               // to paper puts a diagonal edge across the panel that belongs
               // to nothing in it, and every card inside then sits on a
               // slightly different background from its neighbour.
               background: top ? (darkMode ? `${col}16` : `${col}0e`) : card,
               borderTop: `1.5px solid ${top ? `${col}3a` : bdr}`, borderRight: `1.5px solid ${top ? `${col}3a` : bdr}`, borderBottom: `1.5px solid ${top ? `${col}3a` : bdr}`,
               borderLeft: `${top ? 7 : 6}px solid ${col}`, borderRadius: 22,
               padding: top ? "clamp(1.3rem,3.4vw,1.9rem) clamp(1.3rem,3.4vw,1.9rem) clamp(1.4rem,3.4vw,1.8rem)"
                            : "1.3rem 1.4rem 1.35rem",
               marginBottom: "1.6rem",
               boxShadow: top && !darkMode ? "0 12px 34px rgba(26,24,20,0.07)" : "none" }}>

      {top ? (
        // ── the open file ──────────────────────────────────────────────────
        // One column of stacked paragraphs is what this was, and a stack of
        // paragraphs has no object in it: nothing on the card was a THING,
        // so nothing could carry weight, colour or a number. It is two
        // columns now. The left one is the voice, which is all this page is
        // allowed to say before the reader walks through the door. The right
        // one is the file itself, drawn as a file: a tab, a saturated header
        // with the count in it, one ruled row per cause in the colour of the
        // part of mathematics it came out of, and the four facts underneath
        // as numbers rather than as a sentence with separators in it.
        // ── the open file ──────────────────────────────────────────────────
        // One column, one list, one sentence.
        //
        // It was two columns: a quoted sentence set at 1.9rem on the left and
        // a second panel on the right whose first row was THE SAME SENTENCE,
        // with a badge reading "quoted" trying to explain the duplication
        // away. Around them were four separate explanations (a pill, a
        // paragraph about what a named idea is, the panel's own intro line,
        // and a caption under the buttons) and two aggregate numbers that
        // every row already carried. A reader arriving at that had to work
        // out what they were looking at before they could decide whether
        // they wanted it, which is backwards for a panel whose whole job is
        // to be decided about in three seconds.
        //
        // What a reader needs here is small: what these are, how many, and
        // one way in. The list is the evidence and the explanation at once,
        // because the rows are the sentences, so the quote is gone and
        // nothing is said twice.
        <div>
          {/* The heading.

              It used to read "the file on you" over a count, which named a
              metaphor and not a subject: a reader learned that there is a
              file and that it has three things in it, and nothing about
              what the three things ARE. The heading now says exactly that,
              in the grammar the rest of this project uses for a heading, a
              statement and a turn, and the count is inside the sentence
              where it belongs rather than in a badge beside it. */}
          <div style={{ display: "flex", alignItems: "center", gap: "0.7rem",
                        marginBottom: "0.85rem" }}>
            {/* Edges of paper, thickening with the file. */}
            {tr(<><span aria-hidden="true" style={{ display: "inline-flex", alignItems: "flex-end",
                                              gap: 3, height: 18 }}>
              {[0, 1, 2, 3].map(k => (
                <span key={k} style={{ width: 4, borderRadius: 2, background: col,
                  height: 7 + k * 3.4,
                  opacity: k < Math.min(4, live.length) ? 0.95 : 0.22 }} />
              ))}
            </span>
            <span style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.95rem",
                           fontWeight: 800, letterSpacing: "0.18em",
                           textTransform: "uppercase", color: textSafe(col, darkMode) }}>
              caught in your own answers
            </span>
            <span aria-hidden="true" style={{ flex: 1, height: 1, minWidth: 14,
              background: `linear-gradient(90deg, ${col}44, ${col}00)` }}/></>, <><span aria-hidden="true" style={{ display: "inline-flex", alignItems: "flex-end",
                                              gap: 3, height: 18 }}>{[0, 1, 2, 3].map(k => (
                <span key={k} style={{ width: 4, borderRadius: 2, background: col,
                  height: 7 + k * 3.4,
                  opacity: k < Math.min(4, live.length) ? 0.95 : 0.22 }} />
              ))}</span><span style={{ fontFamily: "'DM Mono',monospace", fontSize: "0.95rem",
                           fontWeight: 800, letterSpacing: "0.18em",
                           textTransform: "uppercase", color: textSafe(col, darkMode) }}>colte nelle tue stesse risposte</span><span aria-hidden="true" style={{ flex: 1, height: 1, minWidth: 14,
              background: `linear-gradient(90deg, ${col}44, ${col}00)` }}/></>)}
          </div>

          <h2 style={{ fontFamily: "'Fraunces',serif", fontWeight: 500, color: ink,
                       fontSize: "clamp(2rem,6vw,2.75rem)", lineHeight: 1.05,
                       letterSpacing: "-0.028em", margin: "0 0 0.85rem" }}>
            {live.length === 1 ? tr("One thing you believe", "Una cosa che credi") : L(`${countWord(live.length)} things you believe`, `${live.length} cose che credi`)}<br />
            <span style={{ color: textSafe(col, darkMode), fontStyle: "italic" }}>
              {L(<>that {live.length === 1 ? "is" : "are"} not true.</>, live.length === 1 ? "e che non è vera." : "e che non sono vere.")}
            </span>
          </h2>

          {/* One short paragraph, and then the file stays shut.

              The three causes used to be listed here in full, each in its
              own card, with a strip naming the pattern underneath. That is
              a detail page printed on a home page: a reader scrolling past
              had to read nine lines of other people's sentences before
              reaching anything they could act on, and the page already has
              twenty-two chapters below it wanting the same attention.

              What belongs out here is what the thing is, why it is worth
              opening, and one fact interesting enough to make somebody
              open it. Everything else is one click away, in the room built
              to hold it. */}
          <div style={{ fontSize: "clamp(1.1rem,3vw,1.24rem)", color: ink2,
                        lineHeight: 1.6, maxWidth: "56ch", marginBottom: "0.9rem" }}>
            {/* THE THREE STEPS WERE RIGHT AND THE BULLETS WERE NOT.
                Simone: those three concepts belong in one piece of text,
                a numbered structure here is irritating. He is right about
                the form: a list is for things a reader has to compare or
                count, and these are three moments of one walk, which is a
                sentence. The second complaint went with it, and it was
                harder to hear and also correct: the line naming the three
                skills these are costing was a fact about the reader
                dropped at the end of a card about a door, and it read as
                a nag rather than as a reason.
                What is left is one paragraph that says what the sentences
                are and what happens if you open one, and then the door. */}{tr(<>
            Not a slip and not a bad day. Each one is a wrong option{" "}
            <b style={{ color: ink, fontWeight: 700 }}>you chose on purpose</b>, so it is a
            thought you were having, and Kaus has written it down in the words you were
            having it in.
          </>, <>Non è una svista e non è una giornata storta. Ognuna è un'opzione sbagliata <b style={{ color: ink, fontWeight: 700 }}>che hai scelto apposta</b>, quindi è un pensiero che stavi facendo, e Kaus l'ha scritto con le stesse parole con cui lo pensavi.</>)}</div>

          {/* Prose, as asked, but not fourteen lines of it in one block: a
              paragraph break is not a bullet. The first half says what
              these are, the second says what happens if you open one, and
              the break is exactly where the subject changes. */}
          <div style={{ fontSize: "clamp(1.1rem,3vw,1.24rem)", color: ink2,
                        lineHeight: 1.6, maxWidth: "56ch", marginBottom: "1.35rem" }}>{tr(<>
            Open one and you get where it came from, the place the rule you were using
            stops holding, with the mathematics in your hands rather than on a page, and
            then a retest that counts: three right answers, on three different days, and{" "}
            <b style={{ color: ink, fontWeight: 700 }}>it is off your file for good</b>.
          </>, <>Aprine una e scopri da dove viene e il punto in cui la regola che usavi smette di valere, con la matematica in mano invece che su una pagina, e poi una verifica che conta: tre risposte giuste, in tre giorni diversi, e <b style={{ color: ink, fontWeight: 700 }}>esce dal tuo fascicolo per sempre</b>.</>)}</div>

          {/* One button, and it is the door this card is about.

              It carried two: this one, and "six questions, no reading",
              which starts the quick drill. Both were tried as cards with a
              paragraph each, then as short buttons with a legend under
              them, then as two labels long enough to say what the click
              does. Every version had the same fault, and it was not the
              wording: a card whose subject is the causes still open offers
              one obvious thing to do with them, and a second button beside
              it of nearly equal weight asks the reader to compare two
              journeys before they have decided to take either.

              The drill has not gone anywhere. It belongs to the state with
              nothing open, where there is no file to take apart and six
              questions is the only move on the table, and that is where it
              is offered now. With causes on file: one door. */}
          <div style={{ display: "flex", gap: "0.7rem", flexWrap: "wrap",
                        alignItems: "center" }}>
            {onOpenRepair && (
              <motion.button type="button" onClick={() => onOpenRepair(null)}
                whileHover={{ y: -3, boxShadow: `0 16px 34px ${col}5e` }}
                whileTap={{ scale: 0.97 }}
                style={{ display: "inline-flex", alignItems: "center", gap: "0.7rem",
                         // The deepened ochre, not the raw one: white on
                         // #a8893e measures 3.3:1, which only passes
                         // because the label is large and bold. The
                         // deepened value clears 6:1 and looks richer.
                         // Solid for the same reason as the training
                         // button: the pale end of a ramp decides the
                         // contrast, not the dark one.
                         background: textSafe(col, darkMode),
                         border: "none", borderRadius: 14, padding: "0.9rem 1.5rem",
                         color: "#fff", fontWeight: 800, fontFamily: "'Fraunces',serif",
                         fontSize: "clamp(1.1rem,3.2vw,1.2rem)", letterSpacing: "-0.01em",
                         cursor: "pointer", minHeight: 54,
                         boxShadow: `0 8px 24px ${col}4d` }}>
                {/* THE ARROW WAS A FLEX CHILD AND THE LABEL WRAPPED.
                    Measured at 390: the label needs about 290px and the
                    button gives it 280, so it broke onto two lines and the
                    arrow, being its own column, stayed pinned to the right
                    edge level with the first one. It reads as a rendering
                    fault. The arrow belongs to the last word of the label,
                    so it goes inside the label. */}
                <span style={{ minWidth: 0 }}>
                  {live.length > 1 ? tr("Take them apart, then retest", "Smontale, poi rimettile alla prova")
                                   : tr("Take it apart, then retest", "Smontala, poi rimettila alla prova")}{" "}
                  <motion.span aria-hidden="true" style={{ display: "inline-block",
                      fontFamily: "'DM Mono',monospace", fontSize: "1.05rem" }}
                    animate={{ x: [0, 4, 0] }}
                    transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}>
                    &rarr;
                  </motion.span>
                </span>
              </motion.button>
            )}
            {/* The second way in: the same beliefs, on the map, beside
                everything else that is known about this reader. It opens the
                map ON the beliefs rather than on the chapters, because that
                is what the words on it say. */}
            {openSkills && (
              <Btn weight="soft" hue={col} onClick={() => openSkills("beliefs")}>
                {L("See them on the map →", "Vedile sulla mappa →")}
              </Btn>
            )}
            {/* The third way: out of the app altogether. A list of
                sentences somebody is acting on is the only thing this site
                produces that a stranger would stop to read, so the card is
                offered where the beliefs are, and it is drawn here on the
                device rather than anywhere else. It appears only when
                there is something real to put on it. */}
            <ShareCardAction render={openCard => (
              <Btn weight="soft" hue={col} onClick={openCard}>
                {L("Make a card of these →", "Fanne una scheda →")}
              </Btn>
            )}/>
          </div>
        </div>

      ) : (
        <>
          {/* The heading tells the two empty states apart instead of
              restating the card's status, which printed the same sentence
              twice: once as a heading and again as the first clause of
              every branch below it, and read as a report on a file that
              does not exist yet. Each branch starts at the consequence. */}
          <div style={{ fontFamily: "'Fraunces',serif", fontSize: "clamp(1.3rem,4.4vw,1.55rem)",
                        fontWeight: 700, color: ink, letterSpacing: "-0.01em",
                        marginBottom: "0.7rem" }}>
            {rechecks.length > 0 ? tr("No open causes", "Nessuna causa aperta") : tr("Nothing has landed here yet", "Qui non è ancora arrivato niente")}
          </div>
          <div style={{ fontSize: "1.12rem", color: ink2, lineHeight: 1.7,
                        marginBottom: "1rem" }}>
            {/* "Nothing has landed here yet" is the wrong sentence for
                somebody who landed several and closed all of them, which is
                the opposite situation and a better one. The branches below
                tell the two apart. */}
            {rechecks.length === 0 && rustyCount > 0 ? (
              <>What has gone quiet is on the other side of the model:{" "}
                {L(<>{rustyCount === 1 ? "a skill that" : `${rustyCount} skills that`}{" "}
                nothing has asked in a while, and a rating nobody tests is a rating that
                slowly stops being about you.</>,
                <>{rustyCount === 1 ? "un'abilità su cui" : `${rustyCount} abilità su cui`} niente
                fa domande da un po', e un rating che nessuno mette alla prova è un rating che
                pian piano smette di parlare di te.</>)}</>
            ) : rechecks.length > 0 ? (
              L(<>{rechecks.length === 1
                ? "One thing you closed has been closed a while"
                : `${rechecks.length} things you closed have been closed a while`}, and a map
                that only ever closes things is the kind that quietly overclaims. Worth
                putting back on the table to see whether it stayed shut.</>,
                <>{rechecks.length === 1
                ? "Una cosa che hai chiuso è chiusa da un po'"
                : `${rechecks.length} cose che hai chiuso sono chiuse da un po'`}, e una mappa
                che chiude soltanto è il tipo di mappa che, in silenzio, promette più di quanto sa.
                Vale la pena rimetterle sul tavolo e vedere se sono rimaste chiuse.</>)
            ) : (
              <>{tr(<>Every wrong option in Kaus is a named mistake rather than a plausible-looking
                number, so picking one says what you were thinking and not just that you were
                wrong. That is the only way a cause lands here, and an empty card is the
                honest state rather than a compliment.</>, <>Ogni opzione sbagliata in Kaus è un errore con un nome, non un numero dall'aria plausibile, quindi sceglierne una dice cosa stavi pensando e non solo che hai sbagliato. È l'unico modo in cui una causa arriva qui, e una scheda vuota è lo stato onesto delle cose, non un complimento.</>)}</>
            )}
          </div>
        </>
      )}

      {!top && actions}
    </motion.div>
  )
}


// ── readTheShape ─────────────────────────────────────────────────────────────
// What the figure on the home page is saying, in two chapter names. A
// chapter's number is the mean of its skills weighted by how many answers
// each one rests on, so one lucky answer in a fresh skill cannot make a
// chapter look strong, and a chapter with fewer than four answers in total
// is not reported at all rather than reported with a shrug.
function readTheShape(skills, ids) {
  const byCh = new Map()
  for (const id of ids) {
    const ch = chapterOf(id)
    if (!ch) continue
    const s = skills[id]
    const a = s.attempts || 0
    if (!a) continue
    const e = byCh.get(ch) || { w: 0, sum: 0, answers: 0 }
    e.w += a; e.sum += (s.rating || 1000) * a; e.answers += a
    byCh.set(ch, e)
  }
  const rows = [...byCh.entries()]
    .filter(([, e]) => e.answers >= 4)
    .map(([ch, e]) => ({ ch, rating: Math.round(e.sum / e.w), answers: e.answers,
                         icon: (CHAPTERS[ch] && CHAPTERS[ch].icon) || null,
                         name: (CHAPTERS[ch] && chName(CHAPTERS[ch], ch, true)) || L(`Chapter ${ch}`, `Capitolo ${ch}`) }))
    .sort((a, b) => b.rating - a.rating)
  return { best: rows[0] || null, worst: rows.length > 1 ? rows[rows.length - 1] : null }
}

function MindCard({ openSkills, ink, ink2, bdr, card, warm, sage, sand, darkMode }) {
  const warmT = textSafe(warm, darkMode), sandT = textSafe(sand, darkMode)
  const sageT = textSafe(sage, darkMode)
  const skills = getAllSkills()
  const ids = Object.keys(skills)
  const overall = getOverallRating()
  // THE READER WEARS A RANK, A SKILL WEARS A TIER. This card named the
  // overall rating with the skill ladder, so at 1000 it read "Novice" while
  // the training card higher up the same page read "First Principles" off
  // the same number. See rankBandOf in ui.jsx.
  const tier = rankForPoints(overall)
  const tierT = textSafe(tier.color, darkMode)
  const attempts = ids.reduce((n, id) => n + (skills[id].attempts || 0), 0)
  const empty = ids.length === 0
  // A CARD THAT EXISTS ONLY TO SAY YOU HAVE DONE NOTHING IS NOT HONESTY,
  // IT IS AN APOLOGY, AND IT IS THE SECOND THING A NEW VISITOR MET.
  // Read in order, the home page handed somebody who had just arrived a
  // training card of zeros, then this card saying nothing was measured,
  // then the belief card saying nothing had landed, then a counter reading
  // nought chapters opened and nought finished. Four blocks and two
  // screens of being told, in four different ways, that they had not
  // started yet, before a single chapter came into view. Nothing is lost
  // by waiting: the moment one question is answered this card appears,
  // which makes it something that arrives rather than something that was
  // standing there empty.
  if (empty) return null
  // Naming the single skill that is holding the rest back is the deficit
  // framing the skills page has stopped using, and for the same reason:
  // with 193 skill tags the lowest number is nearly always the one with a
  // single answer behind it. This card reports coverage and the
  // chapter-level readings instead, which is the honest headline and also
  // the one that makes somebody want to open it.
  const groups = groupByChapter(ids)
  const chapters = [...groups.keys()].filter(n => n > 0).length
  // The same three bands the chapter panel uses, so the card shows how much
  // of this is actually known rather than only how much exists. A single
  // answer moves a rating furthest while a skill has fewer than four behind
  // it, so under four a number is a coin toss, and eight is the point at
  // which the skills page will believe one.
  const band = { real: 0, half: 0, thin: 0 }
  ids.forEach(id => {
    const n = skills[id].attempts || 0
    if (n >= 8) band.real++; else if (n >= 4) band.half++; else band.thin++
  })
  const reach = [...groups.keys()].filter(n => n > 0)
    .reduce((a, n) => a + (CHAPTER_SIZE[n] || 0), 0)

  return (
    <motion.div initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }}
      transition={{ duration:0.55 }}
      style={{ position:"relative", overflow:"hidden", borderRadius:24,
               border:`1px solid ${bdr}`, marginBottom:"2.8rem", maxWidth:1020,
               background:darkMode ? `linear-gradient(120deg, ${warm}14, ${sage}0c)`
                                   : `linear-gradient(120deg, ${warm}0e, ${sage}08)` }}>
      {/* Measured before changing it: stretching the figure column so the
          two halves end on the same line only moves the empty space from
          under the figure to inside its own border. Centred, the slack is
          split above and below it and the figure sits opposite the middle
          of the column it belongs to, which is what it should do. */}
      <style>{`
        .dmind { display:grid; grid-template-columns:1fr; gap:0; align-items:center; }
        @media (min-width:780px) { .dmind { grid-template-columns:1fr 1.05fr; } }
        .dmind > * { min-width:0; }
      `}</style>
      <div className="dmind">
        <div style={{ padding:"1.7rem 1.7rem 1.5rem" }}>
          {/* This column is the reading rather than an explanation of how
              the figure works: where the reader is strongest, where
              thinnest, and how much of the map is still dark. Three
              paragraphs about the mechanic with no chapter ever named
              leaves the shape beside it as decoration, so the mechanic is
              one line. */}
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.92rem",
                        letterSpacing:"0.13em", textTransform:"uppercase", color:sandT,
                        fontWeight:800, marginBottom:"0.85rem" }}>
            {/* "redrawn on every answer" moved into the sentence under the
                heading: it is a fact about the line, and the heading below
                now needs the word "answers" for itself. */}
            {empty ? tr("Nothing measured yet", "Ancora niente di misurato") : tr("Your analysis", "La tua analisi")}
          </div>
          {/* A real heading. This page ran 12,000 pixels with three of
              them in it, so anybody navigating by heading met the hero,
              one card, and nothing else. */}
          <h2 style={{ margin:"0 0 0.95rem", fontFamily:"'Fraunces',serif",
                       fontSize:"clamp(1.75rem,5.6vw,2.5rem)",
                       fontWeight:400, color:ink, lineHeight:1.12,
                       letterSpacing:"-0.022em" }}>
            {/* Five words, and the colour on the two that matter.

                "and nobody else’s" was tried here and taken out: it says
                a personal measurement is personal, which the reader has
                already assumed, and it says it as a negation, which is
                the weakest way to claim anything. What is worth saying is
                not that the shape is yours but WHERE IT CAME FROM: nobody
                assigned it and no test set it, it is the residue of every
                answer the reader has given. That carries "it is yours"
                far better, because it is positive and it names the
                evidence.

                nowrap holds "your answers" together, and the hard space
                before "make." keeps the verb with its subject, so a title
                that needs two lines breaks after "The shape" rather than
                stranding "make." on a line of its own. */}
            {empty
              ? L(<>The shape{" "}
                  <span style={{ color:warmT, whiteSpace:"nowrap" }}>your answers</span>
                  {"\u00a0will\u00a0make."}</>,
                  <>La forma che{" "}
                  <span style={{ color:warmT, whiteSpace:"nowrap" }}>le tue risposte</span>
                  {"\u00a0disegneranno."}</>)
              : L(<>The shape{" "}
                  <span style={{ color:warmT, whiteSpace:"nowrap" }}>your answers</span>
                  {"\u00a0make."}</>,
                  <>La forma che{" "}
                  <span style={{ color:warmT, whiteSpace:"nowrap" }}>le tue risposte</span>
                  {"\u00a0disegnano."}</>)}
          </h2>
          {empty ? (
            <div style={{ fontSize:"1.24rem", fontWeight:500, color:ink, lineHeight:1.62,
                          marginBottom:"1.2rem" }}>{tr(<>
              One rating per chapter, and one line across the whole of it that moves every
              time you answer anything. Right now{" "}
              <strong style={{ color:ink, fontWeight:700 }}>there is no line, because a line
              needs two answers</strong>, and that is what nothing looks like.
            </>, <>Un rating per capitolo, e una linea su tutti insieme che si muove ogni volta che rispondi a qualcosa. Per ora <strong style={{ color:ink, fontWeight:700 }}>non c'è nessuna linea, perché a una linea servono due risposte</strong>, ed è così che appare il niente.</>)}</div>
          ) : (() => {
            const read = readTheShape(skills, ids)
            const untouched = Math.max(0, 22 - chapters)
            // `c` is the fill and `t` the same hue deepened for the words on
            // top of it: warm set as small uppercase on its own tint measures
            // under the contrast bar, and the row label is the smallest type
            // on the card.
            const ROWS = [
              read.best && { c: sage, t: sageT, k: L("Strongest", "Il più forte"), ic: read.best.icon,
                v: read.best.name, n: read.best.rating,
                why: L(`${read.best.answers} ${read.best.answers === 1 ? "answer" : "answers"} behind it.`,
                  read.best.answers === 1 ? "Una risposta alle spalle." : `${read.best.answers} risposte alle spalle.`) },
              read.worst && read.worst.ch !== read.best?.ch && { c: warm, t: warmT,
                k: tr("Thinnest of the measured", "Il più sottile tra i misurati"), ic: read.worst.icon,
                v: read.worst.name, n: read.worst.rating,
                why: L(`${read.best.rating - read.worst.rating} points below your strongest, on ${read.worst.answers} ${read.worst.answers === 1 ? "answer" : "answers"}.`,
                  `${read.best.rating - read.worst.rating} punti sotto il tuo più forte, su ${read.worst.answers} ${read.worst.answers === 1 ? "risposta" : "risposte"}.`) },
              // THE LABEL SAID "NEVER OPENED" AND IT WAS NOT TRUE.
              // `chapters` counts the chapters that have a RATING, which is
              // to say the ones with a practice answer in them. Opening a
              // chapter and reading it end to end records no answer, so a
              // reader who had opened twenty-one of the twenty-two and
              // practised in three was told, on this card, that nineteen
              // had never been opened, forty pixels under a strip saying
              // twenty-one were. Measured, not opened, and the line
              // underneath now says which of the two it means.
              untouched > 0 && { c: sand, t: sandT, k: tr("No rating yet", "Ancora senza rating"),
                v: L(`${untouched} chapter${untouched === 1 ? "" : "s"}`, untouched === 1 ? "1 capitolo" : `${untouched} capitoli`), n: null,
                why: L(`Opened or not, no practice answer has landed in ${untouched === 1 ? "it" : "them"} yet, so there is no rating at all rather than a low one.`,
                  `Aperti o no, lì non è ancora arrivata nessuna risposta di pratica, quindi non c'è proprio un rating, non uno basso.`) },
            ].filter(Boolean)
            return (
              <div style={{ marginBottom:"1.25rem" }}>
                {/* THE CARD LEADS WITH THE READING, NOT WITH THE MECHANIC.
                    It used to open by explaining what the line is and that
                    it is redrawn on every answer, which is a sentence about
                    the instrument. The reader can see the instrument. What
                    they cannot see without being told is what it currently
                    SAYS about them, so that is the first thing said, in one
                    sentence, with the dial beside it. */}
                <div style={{ display:"flex", alignItems:"center", gap:"1rem",
                              marginBottom:"1rem", flexWrap:"wrap" }}>
                  <Dial rating={overall} band={rankBandOf(overall)} delta={0} size={84}/>
                  <div style={{ minWidth:200, flex:1 }}>
                    <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.5rem",
                                  color:ink, lineHeight:1.15 }}>{tier.name}</div>
                    <div style={{ fontSize:"1.12rem", color:ink, lineHeight:1.5,
                                  marginTop:"0.3rem" }}>
                      {read.best && read.worst && read.worst.ch !== read.best.ch
                        ? <>{tr(<>{read.best.name} carries the figure, {read.worst.name} is the
                            short arm, and {read.best.rating - read.worst.rating} points
                            separate them.</>, <>{read.best.name} regge la figura, {read.worst.name} è il braccio corto, e li separano {read.best.rating - read.worst.rating} punti.</>)}</>
                        : read.best
                          // ARMS AND A FIGURE, NOT A POINT. The line above
                          // this one, for a reader with two chapters, says
                          // one "carries the figure" and the other "is the
                          // short arm". With one chapter the figure is one
                          // arm, which is what the mind panel itself says
                          // ("One arm so far"), so this said the wrong thing
                          // about the drawing and in a second metaphor.
                          ? <>{tr(<>{read.best.name} is the whole figure so far. A second chapter
                              turns one arm into a shape.</>, <>{read.best.name} è tutta la figura, per ora. Un secondo capitolo trasforma un braccio in una forma.</>)}</>
                          : <>{tr(<>Two answers and this starts to have a shape.</>, <>Due risposte e questa comincia ad avere una forma.</>)}</>}
                    </div>
                  </div>
                </div>
                <div style={{ display:"grid", gap:"0.7rem" }}>
                  {ROWS.map(r => (
                    <div key={r.k} style={{ display:"flex", gap:"0.7rem", alignItems:"flex-start",
                                            padding:"0.8rem 1rem", borderRadius:14,
                                            // Flat, like the panel above: a
                                            // diagonal fade across a 440px
                                            // row leaves its right half a
                                            // different colour from its
                                            // left for no reason anybody
                                            // can read.
                                            // 4.40 against the 4.5 the label
                                            // needs, measured on the warm row
                                            // with the stops composited. The
                                            // deepened hue is guaranteed
                                            // against the paper, so the way to
                                            // clear it is to take a point off
                                            // the wash, not to darken the word
                                            // further.
                                            background: darkMode ? `${r.c}1c` : `${r.c}0f`,
                                            borderTop: `1px solid ${r.c}33`, borderRight: `1px solid ${r.c}33`, borderBottom: `1px solid ${r.c}33`,
                                            borderLeft:`5px solid ${r.c}` }}>
                      <div style={{ minWidth:0, flex:1 }}>
                        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.9rem",
                                      fontWeight:800, letterSpacing:"0.13em",
                                      textTransform:"uppercase", color:r.t }}>{r.k}</div>
                        {/* The chapter's own icon, the same one it wears in
                            the grid below and on every card on this page,
                            so a reading is recognisably about a chapter the
                            reader has already met rather than a name in a
                            box. */}
                        <div style={{ display:"flex", alignItems:"baseline", gap:"0.5rem",
                                      flexWrap:"wrap", marginTop:"0.14rem" }}>
                          {r.ic && <span aria-hidden="true"
                            style={{ fontSize:"1.15rem" }}>{r.ic}</span>}
                          <span style={{ fontFamily:"'Fraunces',serif", fontSize:"1.42rem",
                                         fontWeight:800, color:ink }}>{r.v}</span>
                          {r.n != null && (
                            <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"1.2rem",
                                           fontWeight:800, color:r.t }}>{r.n}</span>
                          )}
                        </div>
                        {/* The bar puts the number on the same fixed window
                            every row uses, which is what makes "strongest"
                            and "thinnest" visibly different rather than
                            only labelled. Without it the number is a figure
                            rather than a position. */}
                        {r.n != null && (
                          <div style={{ position:"relative", height:9, borderRadius:999,
                                        marginTop:"0.5rem", overflow:"hidden",
                                        background: darkMode ? `${r.c}2e` : `${r.c}24` }}>
                            <motion.div initial={{ width:0 }}
                              animate={{ width:`${Math.max(4, Math.min(100,
                                ((r.n - 850) / (1600 - 850)) * 100))}%` }}
                              transition={{ duration:0.8, ease:"easeOut" }}
                              style={{ position:"absolute", left:0, top:0, bottom:0,
                                       borderRadius:999, background:r.c }} />
                          </div>
                        )}
                        <div style={{ fontSize:"1.18rem", color:ink, lineHeight:1.5,
                                      marginTop:"0.5rem" }}>{r.why}</div>
                      </div>
                    </div>
                  ))}
                </div>
                {/* The three coverage bands as one honest line, rather than
                    a legend grid of small print under what it describes. */}
                {/* "1 are getting there" was on screen for weeks. Every
                    count here agrees with its own verb now, and the line
                    says the three bands rather than arguing for them. */}
                <div style={{ fontSize:"1.18rem", color:ink, lineHeight:1.58,
                              marginTop:"1rem" }}>
                  {L(<>A rating is only as honest as the answers under it.{" "}
                  <b style={{ color:sageT }}>{band.real}</b>{" "}
                  {band.real === 1 ? "skill is" : "skills are"} settled,{" "}
                  <b style={{ color:sandT }}>{band.half}</b>{" "}
                  {band.half === 1 ? "is" : "are"} getting there, and{" "}
                  <b style={{ color:warmT }}>{band.thin}</b>{" "}
                  {band.thin === 1 ? "still rests" : "still rest"} on fewer than four answers.</>,
                  <>Un rating è onesto quanto le risposte che ha sotto.{" "}
                  <b style={{ color:sageT }}>{band.real}</b>{" "}
                  {band.real === 1 ? "abilità è assestata" : "abilità sono assestate"},{" "}
                  <b style={{ color:sandT }}>{band.half}</b>{" "}
                  {band.half === 1 ? "ci sta arrivando" : "ci stanno arrivando"}, e{" "}
                  <b style={{ color:warmT }}>{band.thin}</b>{" "}
                  {band.thin === 1 ? "poggia ancora" : "poggiano ancora"} su meno di quattro risposte.</>)}
                </div>
              </div>
            )
          })()}
          <motion.button whileHover={{ y:-2, scale:1.02 }} whileTap={{ scale:0.97 }}
            onClick={openSkills}
            // 18.4px at weight 800 falls a quarter of a pixel short of
            // the size where bold text may drop to 3:1, so this label is
            // held to 4.5 and white on raw warm is 3.77.
            style={{ background:textSafe(warm, darkMode), border:"none", borderRadius:14,
                     padding:"0.95rem 1.8rem", color:"#fff",
                     fontFamily:"'Fraunces',serif", fontSize:"1.15rem", fontWeight:800,
                     cursor:"pointer", boxShadow:`0 8px 22px ${warm}44` }}>
            {empty ? tr("See how it works →", "Guarda come funziona →") : tr("Open the map →", "Apri la mappa →")}
          </motion.button>

        </div>

        {/* THE ONLY WAY INTO THE SKILLS MAP FROM HERE WAS A MOUSE CLICK.
            Every other card on this page opens through a real button; this
            one carried a bare onClick on its wrapper and nothing inside it
            was focusable, so a keyboard reached the whole home page except
            this one door. It is a button now, with a name that says what is
            behind it and whether there is anything in it yet. */}
        <motion.div whileHover={{ scale:1.02 }}
          transition={{ type:"spring", stiffness:260, damping:22 }}
          role="button" tabIndex={0}
          aria-label={empty
            ? tr("Open your skills map. Nothing measured in it yet.", "Apri la mappa delle tue abilità. Non c'è ancora niente di misurato.")
            : tr("Open your skills map", "Apri la mappa delle tue abilità")}
          onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openSkills()}}}
          onClick={openSkills}
          style={{ padding:"0 1.4rem 1.6rem", cursor:"pointer", outlineOffset:3 }}>
          {empty ? (
            <div style={{ textAlign:"center", padding:"1.5rem 0" }}>
              <div style={{ fontSize:"3rem", lineHeight:1 }}>🧠</div>
              {/* Named even while empty, so the reader knows what the
                  space is being held for rather than meeting a shrug. */}
              <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.14rem", fontWeight:700,
                            color:ink, marginTop:"0.75rem", lineHeight:1.25 }}>{tr(<>
                Your rating,{" "}
                <span style={{ color:warmT, whiteSpace:"nowrap" }}>answer by answer</span></>, <>Il tuo rating, <span style={{ color:warmT, whiteSpace:"nowrap" }}>risposta dopo risposta</span></>)}
              </div>
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.88rem)", color:ink2,
                            marginTop:"0.4rem" }}>{tr(<>nothing to draw yet</>, <>ancora niente da disegnare</>)}</div>
            </div>
          ) : (
            <>
              {/* A chart of what has already been answered is a chart of
                  work already done. What belongs on a front page is
                  something that can be compared with itself a week later,
                  which is what MindProfile draws. */}
              {/* Not a wireframe polygon over the answered skills, and not
                  a ring of every skill tag: neither can show movement, and
                  movement is the only thing worth putting here. */}
              {/* MindProfile draws the overall rating replayed answer by
                  answer with the tier lines across it. A picture of how
                  much of the app exists is a fact about Kaus rather than
                  about the reader, and it cannot be compared with itself a
                  week later. This one changes shape when the reader trains,
                  and it keeps the change. */}
              {/* The two captions are the panel's own footer rather than
                  loose page text, so the figure and the two things it
                  cannot say are one object. */}
              <div style={{ borderRadius:20, border:`1.5px solid ${bdr}`,
                            overflow:"hidden",
                            background:darkMode ? "rgba(255,255,255,0.025)"
                                                : "rgba(255,255,255,0.62)",
                            boxShadow:darkMode ? "none" : "0 14px 34px rgba(26,24,20,0.08)" }}>
                {/* The figure had no name. The heading in the left
                    column says what the picture IS, "the shape your
                    answers make", and this says what it is OF. Same warm
                    on the coloured phrase as that heading, deliberately:
                    the two are one claim continuing, the answers on the
                    left and the mind they add up to on the right. */}
                {/* The panel says what the picture is OF. It was called
                    "your mathematical mind", which is the name of the other
                    half of the analysis: the one bar per chapter that says
                    what you are good at. This is one line, the rating, with
                    every answer you have ever given behind it, and calling
                    it a mind promised a reader something it does not draw. */}
                <div style={{ padding:"1.05rem 1.15rem 0",
                              fontFamily:"'Fraunces',serif", fontSize:"1.14rem",
                              fontWeight:700, color:ink, lineHeight:1.25,
                              letterSpacing:"-0.012em" }}>{tr(<>
                  Your rating,{" "}
                  <span style={{ color:warmT, whiteSpace:"nowrap" }}>answer by answer</span></>, <>Il tuo rating, <span style={{ color:warmT, whiteSpace:"nowrap" }}>risposta dopo risposta</span></>)}
                </div>
                <div style={{ padding:"0.7rem 1.15rem 0.9rem" }}>
                  <MindProfile dark={darkMode} compact />
                </div>
                {/* The two small captions that sat here are gone. "Every
                    answer moves this line" is a fact the line itself makes
                    obvious, and the chapter count is already on the card
                    above and on the map. A chart with nothing printed under
                    it reads as a chart; one with a strip of small grey type
                    under it reads as a form. */}
              </div>
            </>
          )}
        </motion.div>
      </div>
    </motion.div>
  )
}

// ── the skills that have gone quiet ──────────────────────────────────────────
// "Lowest point on your shape" and "was better at this three weeks ago" are
// two different complaints, and only the second one is news. The rating
// engine already decays an unpractised skill toward a resting value and
// already keeps the best each skill ever reached, so the drop between the
// two is computable.
//
// The thresholds are deliberately conservative: four answers before the
// number is worth quoting at all, a fortnight of silence before silence
// means anything, and a drop big enough to be a real gap rather than
// rounding.
// ONE DEFINITION OF GOING STALE, NOT TWO. The arithmetic that used to live
// here now lives in useSkillRating as dueSkills(), beside the decay and the
// bestRating it reads, and this is the same call with the harsher numbers
// that the word "rusty" means on this page: a fortnight of silence and
// twenty-five points gone, rather than the eight days and twelve points
// that put a skill on the day's queue. Verified against the arithmetic it
// replaces on random records: same skills out, same drops in the same
// sequence. The one difference is that two skills which have lost exactly
// the same number of points now fall in a fixed order (the longer silence
// first) instead of in whatever order the stored object happened to list
// them, which is a tie the old sort left to chance.
function rustySkills({ min = 4, minDrop = 25, minIdleDays = 14 } = {}) {
  return dueSkills({ minAttempts: min, minDrop, minIdleDays })
}

// A skill is only worth naming as the weak one if there are enough answers
// behind its number to mean anything. With 193 skill tags the plain minimum
// is nearly always a skill answered once, and sending a reader to grind
// that is sending them to chase a coin toss. Four answers is the same floor
// the skills page uses before it ranks anything.
function weakestReal(min = 4) {
  const sk = getAllSkills()
  const ids = Object.keys(sk).filter(id => (sk[id].attempts || 0) >= min)
  if (!ids.length) return null
  const id = ids.reduce((a, b) => (sk[b].rating < sk[a].rating ? b : a))
  return { skillId: id, rating: sk[id].rating, attempts: sk[id].attempts || 0 }
}



// ── What Pi says when he arrives ──────────────────────────────────
// PiArrival.jsx owns the arrival: the flight in, the timing, the drifting,
// the bubble, the way out. It holds no opinion about the reader because it
// has no access to one. This page does, so this page writes the script.
//
// THE CHARACTER, since every line below is bound by it.
//
// Pi is a coach, which is not a teacher and not a cheerleader. He stands
// beside you and watches you work. He has been here a long time and has
// watched everybody make the same mistakes, so nothing you do surprises
// him and nothing you do disappoints him either. He is amused by
// mathematics and mildly amused by his own situation, which is that he
// lives in a web page and has no weekends.
//
// How he talks:
//   SHORT. The way somebody talks standing next to you, not the way a
//     product writes at you. Four lines of eight words beat one of forty.
//   DRY AND WARM. Understated. He never exclaims and he never flatters.
//     "Nice work" is not something he says; the reason it was right is.
//   SPECIFIC. He never says keep going without saying at what.
//   HONEST. If there is nothing worth saying he says that instead of
//     inventing encouragement.
//   DELIGHTED, occasionally, about mathematics itself, for no reason.
//
// What he never does: introduce himself twice, repeat a line, nag, or
// speak when nothing has happened.
//
// THE PLAN, visit by visit. This is the part that decides whether somebody
// gets tired of him, and the answer is variety plus memory: he opens
// differently depending on the hour, how long it has been, and how often
// you come, and then he says exactly one true thing read off the record.
//
//   first ever ...... four short lines: surprise, name, what he does, an
//                     invitation with a joke in it
//   second ever ..... he says outright that he remembers, then one thing
//   long absence .... he counts the days, because he would
//   twice in a day .. he notices
//   late or early ... he notices that too, and admits he is also up
//   on a streak ..... he mentions it once and refuses to make a fuss
//   ordinary day .... one of a dozen openers, never the same twice running
//
// Every return visit ends on one TRUE THING, picked in order of how much
// it is worth saying: a belief one answer from closing beats a belief that
// keeps catching them, which beats a skill going quiet, which beats the
// lowest number on the board. None of it is a greeting dressed up as an
// observation, and when the record has nothing in it he says so.
const PI_KEY = "kaus.pi.v1"

// A pool that never hands back the line it handed back last time. Stored
// per pool name, because a reader who sees "There you are" twice running
// has met a script, not a character. With a dozen openers and four or five
// phrasings for every observation, somebody who comes every day for a
// fortnight should not hear the same sentence twice.
// REPETITION IS WHAT KILLS A COMPANION.
//
// This used to remember one line back, which with a pool of three means the
// reader hears the same sentence every other visit and the whole character
// collapses into a recording. It now remembers the last THREE for each slot
// and refuses them, and the pools below are six to twenty lines deep rather
// than three, so a sentence has to wait a long time before it comes round
// again. With a pool of n and a memory of three the expected gap between
// repeats is roughly n visits instead of two.
function pick(name, pool) {
  const key = PI_KEY + ".seen." + name
  let seen = []
  try { seen = JSON.parse(localStorage.getItem(key)) || [] } catch {}
  const fresh = pool.filter(x => !seen.includes(x))
  const from = fresh.length ? fresh : pool
  const out = from[Math.floor(Math.random() * from.length)]
  try {
    localStorage.setItem(key, JSON.stringify([out, ...seen].slice(0, Math.min(3, pool.length - 1))))
  } catch {}
  return out
}

const OPENERS = [
  ["Back. I had nothing on.", "idle"],
  ["There you are.", "correct"],
  ["Oh good, you.", "correct"],
  ["Right. Where were we.", "thinking"],
  ["You again. Good.", "correct"],
  ["Hello. I have had thoughts. Most of them about parabolas.", "thinking"],
  ["Good, you are here. It gets quiet.", "idle"],
  ["I was not waiting by the door.", "idle"],
  ["You came. I will pretend I was busy.", "correct"],
  ["I was in the middle of wondering about something. It can keep.", "thinking"],
  ["Ah. The thinking starts again.", "correct"],
  ["I like this part. The bit before you decide what to look at.", "thinking"],
  ["You have that look. The one that means a question is coming.", "challenge"],
  ["Here we are. Nothing here is urgent, which is the best thing about it.", "idle"],
  ["I have been turning something over. You first, though.", "thinking"],
  ["Good timing. I was getting ideas on my own, which is dangerous.", "challenge"],
]

// THE LINES PI SAYS ON THE HOME PAGE, one per chapter.
//
// This table has been wrong four times and every version failed differently,
// which is why the reasons are kept. A nature fact, "throw anything and the
// path is the same shape every time": «è orrendo e inutile, perché
// realisticamente dice qualcosa che all'utente non interessa niente». A
// complaint about school, "you were handed the formula in forty minutes and
// nobody said where it came from": «ma a me che me ne frega». Al-Khwarizmi
// and his six cases: «non è interessante». And then the fourth, which had
// the right fact and the wrong length, the dish and the headlight and the
// solar cooker being one curve: «è un ottimo messaggio da trovare dentro il
// capitolo, ma qui nella home voglio che tu scherzi con l'utente, che lo
// intrattieni, non che lo annoi con queste cose».
//
// So the rule, and it applies to this table and to nothing else in the
// project: ON THE HOME PAGE PI IS FUNNY. One sentence. The surprise at the
// end, the joke carried by the fact rather than bolted onto it, and the
// reader left wanting the chapter instead of feeling they have already had
// it. Anything that needs a paragraph to land belongs on a slide, where
// there is room to earn it. Nothing here runs past about 130 characters,
// which is two lines in the bubble on a phone.
//
// AND THE FIFTH VERSION KEPT THE FOURTH'S FIRST LINE. The rule above was
// written and the dish, the headlight and the solar cooker were left
// sitting in row 1 regardless: the one line in the table he had quoted back
// at me was the one line that was never rewritten. Simone, finding it again
// weeks later: "non mi piace, non interessa all'utente, non lo coinvolgi ne
// diverti così, devi scherzare e fare messaggi migliori". Row 1 is now the
// joke that was buried at the end of it, said on its own, and rows 7, 8 and
// 17 were rewritten in the same pass because they were the three left that
// carried a fact and no joke at all: a question a child can ask, a wave
// that was one point going round a circle, and a curve that refuses to be
// written down. Facts, truly told, and not funny once.
const PI_HOOKS = {
  1:  "Every shot you have ever missed flew a flawless parabola. The curve was never the problem. Your aim is not on the syllabus.",
  2:  "No bridge was ever built to be exactly strong enough. Nor was your chair. That spare bit is a less-than sign.",
  3:  "Your phone is solving four equations against four satellites right now, purely to locate your sofa. You are welcome.",
  4:  "Nobody will ever find the formula for the fifth degree. Two twenty-somethings proved it, so you can stop looking.",
  5:  "A vending machine, a recipe, a spell checker: one input, one output, no excuses. The most pedantic idea in mathematics.",
  6:  "Add up infinitely many numbers and get an ordinary one. The Greeks spent two thousand years refusing to believe it.",
  7:  "Calculus stands on a point nothing ever reaches. It was used for two hundred years before anybody could say what it meant.",
  8:  "Sound, light and your wifi are one point going round one circle. You have been watching a circle from the side your whole life.",
  9:  "Descartes got the idea watching a fly cross his ceiling, in bed. The best work anybody has done lying down.",
  10: "Logarithms once gave astronomers years of their lives back. You get the same from one button, ungratefully.",
  11: "A combination lock is not a combination. Order matters on those dials, so the name on the box is wrong.",
  12: "A columnist got the three-door puzzle right in 1990 and a thousand PhDs wrote in to correct her. You would have too.",
  13: "They called \u221a\u22121 impossible for three centuries and then used it anyway. It is holding your phone signal up right now.",
  14: "For two thousand years people tried to prove Euclid\u2019s fifth rule. They all failed, and the failure runs the universe.",
  15: "Primes look completely random. Your bank is betting your money that nobody finds the pattern. Sleep well.",
  16: "The rate they quote you is never the rate you pay. It is legal, it is printed, and they are counting on you not checking.",
  17: "Mathematicians argued over one curve so bitterly they nicknamed it the Helen of Geometers. Several friendships did not survive it.",
  18: "Multiply two arrows in space and a third jumps out sideways. Every screw you have ever turned knew this already.",
  19: "Hippasus proved \u221a2 is not a fraction and his school allegedly threw him in the sea. Mathematics has calmed down. Slightly.",
  20: "Four professional number theorists spent six hours on one olympiad problem and solved none of it. A teenager did.",
  21: "Newton and Leibniz both got here first, depending who you ask, and spent their lives arguing about who posted first.",
  22: "Archimedes found the area under a curve by slicing it, two thousand years early, and a Roman soldier killed him mid-diagram.",
}

// ── WHAT HE IS ACTUALLY FOR ─────────────────────────────────────────────
// A companion who only ever comments on your statistics is a dashboard with
// a face. These are the lines that are about the THINKING rather than about
// the reader's record: short, true, and never about a formula. One of them
// lands on roughly a third of visits, in place of a sign-off, because the
// thing worth being infectious about here is the pleasure of working
// something out, not the ability to recite a rule.
// THE TWENTY APHORISMS ARE GONE. This list held two different kinds of
// line. One is a fact: 412412 divides by seven, eleven and thirteen; a bee
// tiles in hexagons and nobody told it; Gauss kept a diary and published
// almost none of it. Those are checkable, surprising, and worth the second
// they take. The other kind was advice about thinking, twenty of them:
// being stuck is the first half of understanding, a pattern you spotted
// yourself is worth ten you were shown, curiosity is a habit and it is
// trainable. Simone, on one of these arriving unprompted: "non mi fa capire
// niente, non mi motiva, ne mi affascina o incuriosisce, e buttata li a
// caso."
// He is right, and the reason is structural rather than a matter of
// wording. A fact lands on its own. A sentiment about learning only means
// something when it is said about something the reader has just done, and
// these fire at random on a page where nothing has been done yet, so they
// arrive as a motivational poster taped to a wall. If a line of that kind
// is worth keeping it belongs inside the slide where it has been earned.
const WONDER = [
  // THE OTHER HALF OF THIS POOL IS NOT ADVICE. The twenty lines above are
  // all about how to think, which is the right subject and the wrong
  // diet: twenty of them in a row and the companion becomes a man who
  // only ever says wise things. These are the ones that are simply
  // astonishing, with nothing asked of the reader at all, because being
  // interesting is a thing you do before you are useful.
  "Pick any two whole numbers at random. The chance they share no factor is six over pi squared. Nobody expects pi to be anywhere near that question.",
  // THE DECK OF CARDS WAS TOLD FOUR TIMES ON THIS SCREEN, and this one was
  // also the only claim in any of the pools that is not safely true: 52! is
  // 8 times 10 to the 67, and estimates of the atoms in this galaxy run from
  // 10 to the 67 up to 10 to the 68, so it is the same number and the
  // comparison turns on whose estimate you pick. The other three tellings
  // say atoms in the EARTH, which is 10 to the 50 and is safe by seventeen
  // orders of magnitude, so the fact keeps its best home and this slot takes
  // something the reader can do with a strip of paper.
  "Give a strip of paper a half twist and join the ends. It has one side and one edge now. Cut it straight down the middle and it does not come apart, it comes out as one longer loop.",
  "A sheet of paper folded forty-two times would reach the moon. That is only doubling, done patiently.",
  "Twenty-three people in a room, and two of them probably share a birthday. Twenty-three. I still do not quite believe it.",
  "Zero arrived thousands of years after addition did. People counted, traded and built for a very long time without it.",
  "Euler kept working for seventeen years after he went blind. He did it in his head, and his output went up.",
  "The shortest path between two cities is a curve. Straight is a local idea.",
  "Nobody has ever found a formula that hands you the primes. Two thousand years of looking, and the looking built half of number theory.",
  "There are exactly as many even numbers as there are numbers. Pair them off one by one and neither side ever runs out.",
  "A clay tablet from 1800 BC gets Pythagoras right. English from a thousand years ago needs translating. That does not.",
  "Light takes the fastest route, not the shortest one. Set that down as an equation and you get the law of refraction for free.",
  "Four colours are enough for any map ever drawn. The proof needed a computer, and mathematicians argued about that for years.",
  "The number of ways to line up fifteen people is bigger than the number of seconds since the pyramids were built.",
  // TEN MORE OF THEM, because the mentor's whole effect is that you do not
  // know what he is going to say. Thirteen marvels against twenty pieces of
  // advice meant the advice came round twice as often as the thing people
  // actually stay for.
  "A bee builds in hexagons because it is the cheapest way to tile a floor. Nobody told the bee, and it took us until 1999 to prove the bee was right.",
  "The story goes that Gauss was nine when a teacher set the class to adding every number up to a hundred. He had it in seconds, and the teacher never fully recovered.",
  "There is a number so large that writing it out would not fit inside the universe, and somebody used it in a real proof.",
  "Ramanujan was a clerk in Madras who posted his notebooks to Cambridge. Some of what was in them took fifty years to prove, and some of it is still being worked out.",
  "Every even number anybody has ever checked is two primes added together. Nobody has managed to prove it must be. The question is nearly three hundred years old.",
  "You cannot comb a hairy ball flat. There is always a parting somewhere, and that is a theorem rather than an opinion.",
  "Put thirteen cards face down and guess the order. One chance in six billion. Now remember that a full deck has fifty-two.",
  "The Greeks proved there is no largest prime, and the proof is four lines long. Nobody has needed to improve it in 2,300 years.",
  "Probability starts with two Frenchmen writing letters to each other about a gambling problem. That is the entire origin story.",
  "A map of the world cannot be flat and true at the same time. Every map you have ever seen is lying about something, and it has no choice.",
]

const CLOSERS = [
  "Go on then.",
  "Pick something.",
  "I will be here.",
  "Off you go.",
  "Your move.",
]
// The same, in Italian, line for line.
const OPENERS_IT = [
  ["Eccoti. Non avevo niente da fare.", "idle"],
  ["Eccoti qua.", "correct"],
  ["Ah bene, sei tu.", "correct"],
  ["Allora. Dove eravamo rimasti.", "thinking"],
  ["Ancora tu. Bene.", "correct"],
  ["Ciao. Ho avuto dei pensieri. Quasi tutti sulle parabole.", "thinking"],
  ["Bene, sei qui. Diventa silenzioso, altrimenti.", "idle"],
  ["Non ti stavo aspettando dietro la porta.", "idle"],
  ["Sei venuto. Farò finta di essere stato impegnato.", "correct"],
  ["Stavo giusto chiedendomi una cosa. Può aspettare.", "thinking"],
  ["Ah. Si ricomincia a pensare.", "correct"],
  ["Mi piace questo momento. Quello prima che tu decida cosa guardare.", "thinking"],
  ["Hai quella faccia. Quella che vuol dire che sta arrivando una domanda.", "challenge"],
  ["Eccoci. Qui niente è urgente, ed è la cosa più bella.", "idle"],
  ["Stavo rimuginando su una cosa. Prima tu, però.", "thinking"],
  ["Giusto in tempo. Stavo avendo idee da solo, ed è pericoloso.", "challenge"],
]
const CLOSERS_IT = [
  "Forza.",
  "Scegli qualcosa.",
  "Io sono qui.",
  "Vai pure.",
  "Tocca a te.",
]

// ── PI IN ITALIAN ────────────────────────────────────────────────────────────
const PI_HOOKS_IT = {
  1:  "Ogni tiro che hai sbagliato ha disegnato una parabola perfetta. Il problema non è mai stata la curva. La tua mira non è nel programma.",
  2:  "Nessun ponte è mai stato costruito forte esattamente quanto basta. Nemmeno la tua sedia. Quel margine in più è un segno di minore.",
  3:  "Il tuo telefono sta risolvendo quattro equazioni con quattro satelliti in questo momento, solo per trovare il tuo divano. Prego.",
  4:  "Nessuno troverà mai la formula per il quinto grado. L'hanno dimostrato due ventenni, quindi puoi smettere di cercarla.",
  5:  "Un distributore automatico, una ricetta, un correttore ortografico: un ingresso, un'uscita, nessuna scusa. L'idea più pignola della matematica.",
  6:  "Somma infiniti numeri e ottieni un numero normale. I greci si sono rifiutati di crederci per duemila anni.",
  7:  "L'analisi poggia su un punto che niente raggiunge mai. È stata usata per duecento anni prima che qualcuno sapesse dire cosa significasse.",
  8:  "Il suono, la luce e il tuo wifi sono un punto che gira su una circonferenza. Hai guardato un cerchio di profilo per tutta la vita.",
  9:  "Cartesio ebbe l'idea guardando una mosca attraversare il soffitto, a letto. Il miglior lavoro mai fatto da sdraiati.",
  10: "I logaritmi un tempo restituirono agli astronomi anni di vita. Tu ottieni lo stesso da un tasto, senza nemmeno un grazie.",
  11: "Un lucchetto a combinazione non usa una combinazione. Su quelle rotelle l'ordine conta, quindi il nome sulla scatola è sbagliato.",
  12: "Nel 1990 una giornalista risolse giusto il problema delle tre porte, e mille dottori di ricerca le scrissero per correggerla. Anche tu l'avresti fatto.",
  13: "Per tre secoli hanno chiamato \u221a\u22121 impossibile, e poi l'hanno usato lo stesso. In questo momento tiene in piedi il segnale del tuo telefono.",
  14: "Per duemila anni si è provato a dimostrare il quinto postulato di Euclide. Hanno fallito tutti, e quel fallimento fa funzionare l'universo.",
  15: "I numeri primi sembrano del tutto casuali. La tua banca scommette i tuoi soldi che nessuno ne trovi lo schema. Dormi sereno.",
  16: "Il tasso che ti propongono non è mai quello che paghi. È legale, è stampato, e contano sul fatto che tu non controlli.",
  17: "I matematici litigarono così aspramente su una curva da soprannominarla l'Elena dei geometri. Qualche amicizia non è sopravvissuta.",
  18: "Moltiplica due frecce nello spazio e ne salta fuori una terza di lato. Ogni vite che hai mai girato lo sapeva già.",
  19: "Ippaso dimostrò che \u221a2 non è una frazione, e si dice che la sua scuola lo gettò in mare. La matematica si è calmata. Un po'.",
  20: "Quattro teorici dei numeri professionisti passarono sei ore su un problema delle olimpiadi senza risolverlo. Ci riuscì un ragazzino.",
  21: "Newton e Leibniz sono arrivati qui per primi, dipende a chi chiedi, e hanno passato la vita a litigare su chi l'avesse pubblicato prima.",
  22: "Archimede trovò l'area sotto una curva affettandola, con duemila anni di anticipo, e un soldato romano lo uccise a metà disegno.",
}
const WONDER_IT = [
  "Prendi due numeri interi a caso. La probabilità che non abbiano fattori in comune è sei su pi greco al quadrato. Nessuno si aspetta pi greco vicino a una domanda così.",
  "Dai mezzo giro a una striscia di carta e unisci le estremità. Adesso ha un solo lato e un solo bordo. Tagliala a metà per il lungo e non si divide: diventa un unico anello più lungo.",
  "Un foglio di carta piegato quarantadue volte arriverebbe alla Luna. È solo raddoppiare, con pazienza.",
  "Ventitré persone in una stanza, e probabilmente due compiono gli anni lo stesso giorno. Ventitré. Ancora non ci credo del tutto.",
  "Lo zero è arrivato migliaia di anni dopo l'addizione. Si è contato, commerciato e costruito per moltissimo tempo senza.",
  "Eulero continuò a lavorare per diciassette anni dopo essere diventato cieco. Lo faceva a mente, e produceva di più.",
  "La strada più breve fra due città è una curva. Il dritto è un'idea locale.",
  "Nessuno ha mai trovato una formula che ti dia i numeri primi. Duemila anni di ricerca, e la ricerca ha costruito mezza teoria dei numeri.",
  "I numeri pari sono esattamente tanti quanti tutti i numeri. Accoppiali uno a uno e nessuna delle due parti finisce mai.",
  "Una tavoletta d'argilla del 1800 avanti Cristo ha già Pitagora giusto. L'inglese di mille anni fa va tradotto. Quella no.",
  "La luce prende la strada più veloce, non la più corta. Scrivilo come equazione e la legge della rifrazione arriva gratis.",
  "Quattro colori bastano per qualsiasi carta geografica mai disegnata. La dimostrazione ha avuto bisogno di un computer, e i matematici ne hanno discusso per anni.",
  "I modi di mettere in fila quindici persone sono più dei secondi passati da quando sono state costruite le piramidi.",
  "Un'ape costruisce esagoni perché è il modo più economico di piastrellare un pavimento. Nessuno l'ha detto all'ape, e noi ci abbiamo messo fino al 1999 per dimostrare che aveva ragione.",
  "Si racconta che Gauss avesse nove anni quando il maestro fece sommare alla classe tutti i numeri fino a cento. Lui ci mise pochi secondi, e il maestro non si riprese mai del tutto.",
  "Esiste un numero così grande che scriverlo per intero non entrerebbe nell'universo, e qualcuno l'ha usato in una dimostrazione vera.",
  "Ramanujan era un impiegato di Madras che spedì i suoi quaderni a Cambridge. Per dimostrare parte di quello che c'era dentro ci sono voluti cinquant'anni, e su una parte si lavora ancora.",
  "Ogni numero pari mai controllato è la somma di due primi. Nessuno è riuscito a dimostrare che debba esserlo. La domanda ha quasi trecento anni.",
  "Non puoi pettinare liscia una palla pelosa. C'è sempre una scriminatura da qualche parte, ed è un teorema, non un'opinione.",
  "Metti tredici carte coperte e indovina l'ordine. Una possibilità su sei miliardi. Ora ricordati che un mazzo intero ne ha cinquantadue.",
  "I greci hanno dimostrato che non esiste un primo più grande di tutti, e la dimostrazione è lunga quattro righe. In duemilatrecento anni nessuno ha avuto bisogno di migliorarla.",
  "La probabilità nasce da due francesi che si scrivevano lettere su un problema di gioco d'azzardo. Tutta l'origine è questa.",
  "Una carta del mondo non può essere piatta e fedele allo stesso tempo. Ogni carta che hai visto mente su qualcosa, e non ha scelta.",
]
const PI_HOOKS_OF = () => (isIt() ? PI_HOOKS_IT : PI_HOOKS)

export function buildPiScript() {
  // The visit record. A gap shorter than a minute is the same arrival seen
  // twice, which happens on a reload and happens in development every time
  // React renders a component twice to check it behaves, so it does not
  // count as a visit and nothing below moves.
  let rec = { visits: 0, last: null }
  try { rec = JSON.parse(localStorage.getItem(PI_KEY)) || rec } catch {}
  const now = Date.now()
  const prevT = rec.last ? new Date(rec.last).getTime() : null
  const gapH = prevT ? (now - prevT) / 3600000 : null
  const sameArrival = gapH != null && gapH < 1 / 60
  const visits = sameArrival ? (rec.visits || 1) : (rec.visits || 0) + 1
  if (!sameArrival) {
    try {
      localStorage.setItem(PI_KEY, JSON.stringify({ visits, last: new Date().toISOString() }))
    } catch {}
  }

  // Every line carries the face he says it with. A companion whose
  // expression never changes across four sentences is reading an
  // autocue: the raised eyebrow belongs on the awkward-question line and
  // nowhere else.
  // In Italian every line is said by the browser's Italian voice, so each
  // one is registered as Italian as it is built.
  const Ln = (t, m = "idle") => ({ t: isIt() ? markItalian(t) : t, m })
  // A body that is about the reader's own record, as against a remark about
  // nothing. Only the first kind is worth spending a one-line visit on.
  const news = (lines) => ({ lines, news: true })


  // ── the first meeting, once ever ──────────────────────────────────────
  // Four lines rather than three, and each shorter than the three were.
  // Short lines read as speech; long ones read as copy. The joke comes
  // first, because a character who is funny inside his first five words is
  // somebody you let keep talking.
  if (visits <= 1) {
    return [
      Ln(L("Oh. Somebody actually came.", "Oh. È arrivato davvero qualcuno.")),
      Ln(L("Right. I’m Pi. I live in here.", "Bene. Sono Pi. Vivo qui dentro.")),
      Ln(L("My job is the awkward question, ten seconds after you think you have got it.", "Il mio lavoro è la domanda scomoda, dieci secondi dopo che pensi di aver capito."),
        "thinking"),
      Ln(L("Go on, pick a chapter. I will be here, quietly delighted about parabolas.", "Dai, scegli un capitolo. Io sono qui, segretamente entusiasta delle parabole."),
        "correct"),
    ]
  }

  // HOW MUCH HE SAYS DEPENDS ON HOW WELL YOU KNOW HIM.
  //
  // Measured on the page: the first visit ran four lines over fifteen and a
  // half seconds, and every visit after it ran two or three over eight to
  // eleven, whether it was the second visit or the fiftieth. A greeting
  // that never shortens is not somebody pleased to see you, it is a
  // recording with a good vocabulary, and by the twentieth hearing you are
  // waiting for it to finish so you can open a chapter.
  //
  // So familiarity buys brevity. The introduction is earned once. After
  // that the budget falls, and at one line the choice is not arbitrary: if
  // the reader's record has something in it worth naming he says only
  // that, and if it has not he simply says hello and stops. News outranks
  // the budget either way, because a belief one answer from closing is
  // worth a sentence however many times you two have met.
  const budget = visits <= 6 ? 2
    : visits <= 25 ? (Math.random() < 0.5 ? 2 : 1)
    : 1

  const say = []
  // Set when the middle beat was itself a remark about the thinking, so
  // the sign-off below does not follow one aphorism with another: two in
  // a row and he stops sounding like a person having a thought and
  // starts sounding like a calendar of them.
  let bodyWasThought = false
  // Set when the greeting has already named the run of days, so the remark
  // below does not name it a second time.
  let openerTookStreak = false

  // ── the opener ────────────────────────────────────────────────────────
  const hour = new Date().getHours()
  const prog = getProgress()
  // The same run of days the tile shows, counted from the diary rather than
  // from the number useProgress increments. See TrainingSnapshot above.
  const streak = (() => { try { return streakFrom() } catch { return 0 } })()
  const days = gapH != null ? Math.floor(gapH / 24) : null

  if (visits === 2) {
    say.push(Ln(pick("second", [
      L("You came back. I was not certain you would.", "Sei tornato. Non ne ero sicuro."),
      L("Twice. That is a pattern, statistically.", "Due volte. Statisticamente è già uno schema."),
      L("You came back. Most people look once.", "Sei tornato. Quasi tutti guardano una volta sola."),
      L("Second time. Something here caught you.", "Seconda volta. Qualcosa qui ti ha preso."),
      L("You are back. Whatever you were wondering about, bring it.", "Sei tornato. Qualunque cosa ti stessi chiedendo, portala qui."),
      L("Twice is the hard one. After this it gets easy.", "La seconda volta è la più difficile. Da qui in poi diventa facile."),
    ])))
  } else if (gapH != null && gapH < 3) {
    say.push(Ln(pick("sameday", [
      L("Twice in one day. Something has got into you.", "Due volte nello stesso giorno. Qualcosa ti è entrato in testa."),
      L("Back already. I have not moved.", "Già di ritorno. Io non mi sono mosso."),
      L("You again, same day. I approve and I am slightly alarmed.", "Ancora tu, stesso giorno. Approvo, e sono leggermente preoccupato."),
      L("Same day. Something is still bothering you, and that is a good sign.", "Stesso giorno. Qualcosa ti sta ancora dando fastidio, ed è un buon segno."),
      L("You did not finish thinking about it, did you.", "Non avevi finito di pensarci, vero?"),
      L("Back so soon. A question you cannot put down is the best kind.", "Già qui. Una domanda che non riesci a mollare è la migliore che ci sia."),
    ])))
  } else if (days != null && days >= 14) {
    // HE DOES NOT KEEP THE REGISTER. This branch used to open with the
    // number of days, which turns the first thing the reader hears after
    // being away into an attendance note, and an attendance note from a
    // character who is supposed to be glad to see you reads as a
    // reproach however lightly it is written. He says hello, in one
    // short sentence, and the interesting thing follows underneath: a
    // reader who has been gone a fortnight needs a reason to stay, and
    // the reason is never the arithmetic of their absence.
    say.push(Ln(pick("long", [
      L("Well. Look who it is.", "Bene. Guarda chi si rivede."),
      L("There you are. Nothing in here expired.", "Eccoti. Qui dentro non è scaduto niente."),
      L("You are back. Thinking does not expire, it only goes stiff.", "Sei tornato. Il ragionamento non scade, si irrigidisce soltanto."),
      L("Hello again. I have been saving the chapters with the best surprises in them.", "Ciao di nuovo. Ti ho tenuto da parte i capitoli con le sorprese migliori."),
      L("Oh good. I had been saving something.", "Ah, bene. Avevo tenuto da parte una cosa."),
      L("There you are. Start anywhere, it all comes back faster than you expect.", "Eccoti. Comincia da dove vuoi, torna tutto più in fretta di quanto pensi."),
    ]), "thinking"))
  } else if (days != null && days >= 5) {
    say.push(Ln(pick("gap", [
      L("There you are.", "Eccoti."),
      L("Hello again. The parabolas held up fine.", "Ciao di nuovo. Le parabole hanno retto benissimo."),
      L("Back. Whatever you were stuck on, it waited.", "Di ritorno. Qualunque cosa ti avesse bloccato, ha aspettato."),
      L("You are here. That was the hard part.", "Sei qui. Era questa la parte difficile."),
      L("Good timing. I have been turning something over.", "Giusto in tempo. Stavo rimuginando su una cosa."),
      L("Hello. Pick something small and the rest wakes up on its own.", "Ciao. Scegli una cosa piccola e il resto si sveglia da solo."),
    ])))
  } else if (hour >= 23 || hour < 5) {
    say.push(Ln(pick("late", [
      L("You are up late. So am I, technically.", "Sei sveglio tardi. Anch'io, tecnicamente."),
      L("This is a strange hour to want algebra. I like you.", "È un'ora strana per avere voglia di algebra. Mi piaci."),
      L("Late. I will keep my voice down.", "È tardi. Parlo piano."),
      L("Late thinking is slower and stranger. Sometimes that is the useful kind.", "Il ragionamento di notte è più lento e più strano. A volte è proprio quello che serve."),
      L("Everyone else is asleep. Nothing here will rush you.", "Tutti gli altri dormono. Qui niente ti mette fretta."),
    ])))
  } else if (hour < 8) {
    say.push(Ln(pick("early", [
      L("Early. I respect it. I am not fully awake either.", "Presto. Lo rispetto. Nemmeno io sono del tutto sveglio."),
      L("Before eight. Whatever you are doing with your life, it is working.", "Prima delle otto. Qualunque cosa tu stia facendo della tua vita, funziona."),
      L("This early the head is clear. Use it on something that needs it.", "A quest'ora la testa è lucida. Usala per qualcosa che ne ha bisogno."),
      L("Morning. Best time to meet something you do not understand yet.", "Mattina. Il momento migliore per incontrare qualcosa che ancora non capisci."),
    ])))
  } else if (streak >= 3) {
    openerTookStreak = true
    say.push(Ln(pick("streakopen", [
      L("Day " + streak + " in a row. I notice these things.", "Giorno " + streak + " di fila. Queste cose le noto."),
      L("You keep turning up. I like that in a person.", "Continui a presentarti. È una cosa che apprezzo in una persona."),
      L("Again today. The ones who come back are the ones it works for.", "Anche oggi. Funziona per chi torna."),
      L("Day " + streak + ". Turning up is most of it.", "Giorno " + streak + ". Presentarsi è quasi tutto."),
      L("Still here. That is how this actually works.", "Ancora qui. È così che funziona davvero."),
    ]), "correct"))
  } else {
    const [line, face] = pick("open", (isIt() ? OPENERS_IT : OPENERS).map(o => o.join("\u0000"))).split("\u0000")
    say.push(Ln(line, face))
  }

  // ── the one true thing ────────────────────────────────────────────────
  // ONE SENTENCE, AND IT IS NOT A REPORT.
  //
  // The line that made this rule necessary was: "Quadratic formula has gone
  // quiet. 2019 at its best, 1700 now, and nothing has asked it in 4
  // months." Three facts, two numbers and a date, delivered by a character
  // who is supposed to be a companion. Nobody talks like that. It reads as
  // a dashboard that has learned to speak, and the moment Pi sounds like a
  // dashboard he stops being worth listening to.
  //
  // So: one sentence, at most one number in it, and it NAMES the thing
  // rather than measuring it. Every number that was in these lines already
  // lives on the skills page, in a table built for exactly that, and the
  // reader who wants them is one press away from all of them. What a
  // companion is for is the half-sentence that makes you want to open the
  // thing, which is a different job.
  // THE MIDDLE BEAT, AND WHY IT ROTATES.
  //
  // This was a ladder of ifs: the first branch that applied won, every
  // visit, for as long as it applied. Measured over thirty simulated
  // visits, one branch fired twenty-nine times and the reader heard the
  // same skill named in almost every sentence Pi said. Two things fix it.
  // The urgent branches still jump the queue, because a belief one answer
  // from closing is genuinely the thing to say. Everything below them is a
  // pool of EQUALS, and the one used last time is passed over, so the
  // subject of the remark moves even when the reader's record does not.
  const sk = getAllSkills()
  const skIds = Object.keys(sk)
  const vis = MODULES.filter(m => getModuleStats(m.n).visited).length
  const done = MODULES.filter(m => getModuleStats(m.n).learnCompleted).length

  let beliefs = []
  try { beliefs = getLiveBeliefs() } catch {}
  const nearly = beliefs.find(b =>
    b.status === "fading" && b.progress && (b.progress.needs.more || 0) <= 1)
  const stubborn = beliefs.find(b => (b.hits || 0) >= 3)
  const nearlyM = nearly && getMisconception(nearly.id)
  const stubbornM = stubborn && getMisconception(stubborn.id)
  const rusty = (() => { try { return rustySkills() } catch { return [] } })()
  const weak = skIds.length >= 3 ? weakestReal() : null

  const body = (() => {
    if (skIds.length === 0 && vis === 0) {
      // A READER WITH NO RECORD IS THE ONE WHO MOST NEEDS A REASON. This
      // branch outranks everything below it, which meant the only
      // person Pi never told anything interesting to was the person who
      // had not opened a chapter yet: all six lines were remarks about
      // the emptiness of the record. The short line still goes first,
      // because it is the one that sounds like a person, and then he
      // names one astonishing thing and where it lives.
      const open = Ln(pick("fresh", [
        L("Nothing opened yet. Start with whichever name annoys you most.", "Ancora niente di aperto. Comincia dal nome che ti irrita di più."),
        L("Blank record. Enjoy it, it does not last.", "Registro vuoto. Goditelo, non dura."),
        L("Clean slate. Open anything and I will start having opinions.", "Lavagna pulita. Apri qualsiasi cosa e comincerò ad avere opinioni."),
        L("Nothing opened yet. Pick the one you were told you were bad at. Spite is an excellent teacher.", "Ancora niente di aperto. Scegli quello in cui ti hanno detto che eri scarso. Il puntiglio è un ottimo insegnante."),
        L("Completely empty. Go and be confused about something on purpose.", "Tutto vuoto. Vai a confonderti su qualcosa apposta."),
        L("Nothing yet. Choose by curiosity, never by order.", "Ancora niente. Scegli per curiosità, mai per ordine."),
      ]))
      const pool = MODULES.filter(m => PI_HOOKS_OF()[m.n])
      if (!pool.length || budget < 2) return news(open)
      // Two lines, not three: the greeting above is already one, and the
      // short remark about the empty record is the line the hook
      // replaces rather than the line it follows. Four sentences on an
      // ordinary visit is the introduction all over again.
      const m = pool[Math.floor(Math.random() * pool.length)]
      return news([Ln(PI_HOOKS_OF()[m.n], "thinking"),
        Ln(pick("freshwhere", [
          L("That one is " + m.name + ".", "Quello è " + chName(m, m.n) + "."),
          L(m.name + ", chapter " + m.n + ".", chName(m, m.n) + ", capitolo " + m.n + "."),
          L("It is all in " + m.name + ".", "È tutto in " + chName(m, m.n) + "."),
          L(m.name + " has that in it.", "Sta tutto in " + chName(m, m.n) + "."),
        ]), "correct")])
    }
    // the two that outrank everything, because they are time-sensitive
    if (nearlyM) {
      return news(Ln(pick("nearly", [
        L("One right answer and an old mistake of yours is gone for good. Go on.", "Una risposta giusta e un tuo vecchio errore sparisce per sempre. Dai."),
        L("You are one question away. This is the satisfying bit, do not stop here.", "Ti manca una domanda. Questa è la parte bella, non fermarti adesso."),
        L("Something on your map is wobbling. One push.", "Qualcosa sulla tua mappa traballa. Basta una spinta."),
        L("So close. One more and it never bothers you again.", "Ci sei quasi. Ancora una e non ti darà più fastidio."),
        L("An old mistake of yours is on its last legs. Finish it.", "Un tuo vecchio errore è agli sgoccioli. Finiscilo."),
      ]), "correct"))
    }
    if (stubbornM) {
      return news([
        Ln(pick("stubborn", [
          L("Same trap, third time. We are going to fix this today.", "Stessa trappola, terza volta. Oggi la sistemiamo."),
          L("One idea keeps catching you, and I keep watching it happen.", "Un'idea continua a prenderti, e io continuo a guardarla succedere."),
          L("There is a thought you keep reaching for. It is a lovely thought. It is wrong.", "C'è un pensiero a cui continui a tornare. È un bel pensiero. È sbagliato."),
          L("You have a habit. Named habits are much easier to break.", "Hai un'abitudine. Le abitudini con un nome si perdono molto più facilmente."),
          L("Watch this one today. I will be insufferable about it if you get it.", "Oggi tieni d'occhio questa. Se la prendi diventerò insopportabile."),
        ]), "wrong"),
        Ln(L("You still think: " + stubbornM.you, "Pensi ancora: " + stubbornM.you), "thinking"),
      ])
    }

    // NAMING A SKILL IS ONLY HALF A REMARK. Both of the branches below
    // used to stop at the measurement: how many weeks since that skill
    // was asked, or which skill carries the lowest number. The reader
    // already has both of those, laid out properly, one press away on
    // the map. What they do not have is a reason to want the thing, so
    // each of these now names the skill in one short clause and then
    // hands over the astonishing thing waiting in the chapter it
    // belongs to. The hook is dropped on a one-line budget, which is
    // the one case where the short clause has to carry it alone.
    const hookFor = id => {
      const ch = chapterOf(id)
      return ch && PI_HOOKS_OF()[ch] ? PI_HOOKS_OF()[ch] : null
    }
    const options = []
    // THE FACT LEADS, THE SKILL NAME FOLLOWS. These pools used to open on a
    // quip with the skill name dropped into it, and a quip about a name is
    // not about anything: "Completing the square. Let us settle this" tells
    // the reader nothing they did not know and gives them no reason to
    // press. Simone: "non aggiungono niente, non dicono nulla, non sono
    // interessanti, divertenti o fantasiose." Every chapter already has a
    // line that IS about something, so where one exists it goes first and
    // the skill name becomes the address rather than the message.
    if (rusty.length) options.push(["rusty", () => {
      const r = rusty[0]
      const lab = skillLabel(r.skillId)
      const h = hookFor(r.skillId)
      if (h) {
        const out = [Ln(h, "thinking")]
        if (budget >= 2) out.push(Ln(pick("rustywhere", [
          L("That is " + lab + ", and you have not been back in a while.", "Quella è " + lab + ", e non ci torni da un po'."),
          L(lab + " holds that one, and it has not changed a line since you left.", "Sta in " + lab + ", e da quando te ne sei andato non è cambiata una riga."),
          L("All of that is sitting in " + lab + ", waiting.", "Tutto questo è in " + lab + ", che aspetta."),
        ]), "challenge"))
        return out
      }
      return [Ln(pick("rusty", [
        L(lab + " has not changed a line since you last looked. Relearning is far quicker than learning was, which feels like cheating and is not.", lab + ": non è cambiata una riga dall'ultima volta che l'hai guardata. Reimparare è molto più veloce che imparare, sembra di barare e non è così."),
        L("Nothing in " + lab + " has moved. The only thing that went rusty is the route back to it.", "In " + lab + " non si è mosso niente. L'unica cosa arrugginita è la strada per tornarci."),
        L(lab + ", and the second time through a proof is a different experience from the first.", lab + ": la seconda volta che percorri una dimostrazione è un'esperienza diversa dalla prima."),
      ]), "thinking")]
    }])
    if (weak) options.push(["weak", () => {
      const lab = skillLabel(weak.skillId)
      const h = hookFor(weak.skillId)
      if (h) {
        const out = [Ln(h, "thinking")]
        if (budget >= 2) out.push(Ln(pick("weakwhere", [
          L("That is " + lab + ", the one that keeps catching you. Which is the reason to go.", "Quella è " + lab + ", quella che continua a fregarti. Ed è proprio il motivo per andarci."),
          L(lab + ", and the thing you keep missing is the thing it is built around.", lab + ": la cosa che continui a mancare è proprio quella su cui è costruita."),
          L("It lives in " + lab + ". You and it have unfinished business.", "Sta in " + lab + ". Tu e lei avete un conto in sospeso."),
        ]), "challenge"))
        return out
      }
      return [Ln(pick("weak", [
        L(lab + " is the one that trips you, which is exactly why it is worth today.", lab + " è quella che ti fa inciampare, ed è proprio per questo che oggi ne vale la pena."),
        L("The skill you get wrong most is the one with the most left to give. Right now that is " + lab + ".", "L'abilità che sbagli di più è quella che ha ancora più da darti. In questo momento è " + lab + "."),
        L(lab + ", and getting it wrong repeatedly is how everyone who can do it learned.", lab + ": sbagliarla tante volte è il modo in cui l'ha imparata chiunque la sappia fare."),
      ]), "thinking")]
    }])
    // THE ONE THAT IS PURE CURIOSITY. A chapter the reader has never
    // opened, named by what is inside it rather than by the fact that it
    // is unopened. This is the line that makes Pi worth having on a home
    // screen at all: not an account of what has been done, an account of
    // what is waiting.
    const unopened = MODULES.filter(m => PI_HOOKS_OF()[m.n] && !getModuleStats(m.n).visited)
    if (unopened.length) options.push(["hook", () => {
      const m = unopened[Math.floor(Math.random() * unopened.length)]
      const out = [Ln(PI_HOOKS_OF()[m.n], "thinking")]
      // NOT ONE OF THESE IS AN ATTENDANCE NOTE. Two of them used to end
      // "and you have not opened it" and "still shut", which turns the
      // sentence after a genuinely good fact back into a remark about
      // the reader's record. The fact is the point; this line only says
      // where it lives.
      if (budget >= 2) out.push(Ln(pick("hookwhere", [
        L("That one is " + m.name + ", chapter " + m.n + ".", "Quello è " + chName(m, m.n) + ", capitolo " + m.n + "."),
        L(m.name + ". That is where it lives.", chName(m, m.n) + ". È lì che vive."),
        L("It is sitting in " + m.name + ", waiting.", "È in " + chName(m, m.n) + ", che aspetta."),
        L("All of that is " + m.name + ".", "Tutto questo è " + chName(m, m.n) + "."),
        L(m.name + " holds that one.", "Sta in " + chName(m, m.n) + "."),
      ]), "correct"))
      return out
    }])
    if (vis > 0 && done === 0) options.push(["unfinished", () =>
      Ln(pick("unfinished", [
        L(vis + (vis === 1 ? " chapter open and unfinished. Go and give it an ending." : " chapters open and not one finished. Pick a favourite."), vis === 1 ? "Un capitolo aperto e non finito. Vai a dargli un finale." : vis + " capitoli aperti e nemmeno uno finito. Scegli il tuo preferito."),
        L("You are superb at starting things. Finishing, we are working on.", "Sei bravissimo a cominciare le cose. Sul finirle ci stiamo lavorando."),
        L("Plenty opened, nothing closed. One of them deserves an ending today.", "Tanti aperti, nessuno chiuso. Uno di loro oggi si merita un finale."),
        L("Opening a chapter is the cheap part. Come on.", "Aprire un capitolo è la parte facile. Dai."),
        L("Pick the one you liked most and take it all the way.", "Scegli quello che ti è piaciuto di più e portalo fino in fondo."),
      ]))])
    if (streak >= 3 && !openerTookStreak) options.push(["streak", () =>
      Ln(pick("streak", [
        L("Day " + streak + ". Most people quit at four. Just saying.", "Giorno " + streak + ". Quasi tutti mollano al quarto. Lo dico e basta."),
        L(streak + " days running. I am keeping count, obviously.", streak + " giorni di fila. Li sto contando, ovviamente."),
        L("Day " + streak + " and still here. Do not look down.", "Giorno " + streak + " e sei ancora qui. Non guardare giù."),
        L("Day " + streak + ". The hard part was day two and you walked straight past it.", "Giorno " + streak + ". La parte difficile era il secondo giorno, e ci sei passato sopra senza accorgertene."),
        L(streak + " in a row. This is officially a habit now, congratulations.", streak + " di fila. Adesso è ufficialmente un'abitudine, congratulazioni."),
      ]), "correct")])
    // A remark about the thinking itself is always an option, so Pi is not
    // forced to comment on the record every single visit.
    if ((skIds.length || vis > 0) && budget >= 2)
      options.push(["thought", () => Ln(pick("wonder", isIt() ? WONDER_IT : WONDER), "thinking")])

    // Nothing true to say about the record: he greets you and stops, which
    // is what a person does. He does not invent an observation to fill the
    // beat.
    if (!options.length) return null

    let last = null
    try { last = localStorage.getItem(PI_KEY + ".body") } catch {}
    const fresh = options.filter(([n]) => n !== last)
    const from = fresh.length ? fresh : options
    const chosen = from[Math.floor(Math.random() * from.length)]
    try { localStorage.setItem(PI_KEY + ".body", chosen[0]) } catch {}
    bodyWasThought = chosen[0] === "thought"
    return news(chosen[1]())
  })()

  // Two lines: the greeting and the remark, as before. One line: the remark
  // alone when there is one, because it is the half-sentence that makes you
  // open something, and the greeting alone when there is not.
  let bodyRanLong = false
  if (body) {
    const lines = [].concat(body.lines)
    bodyRanLong = lines.length >= 2
    if (budget >= 2) say.push(...lines)
    else { say.length = 0; say.push(...lines) }
  }

  // ── and sometimes a last word ─────────────────────────────────────────
  // Not every visit. A character who always signs off the same way has a
  // script; one who sometimes just stops talking has manners.
  // A third of the time the last beat is a thought rather than a sign-off,
  // because the thing worth leaving in a reader's head is not "go on then".
  // AND NOT WHEN HE HAS ALREADY SAID TWO THINGS. A remark that names a
  // chapter runs to two lines, and a sign-off on top of that is a
  // four-sentence greeting, which is the introduction again. Measured on
  // the page: three sentences is where it still reads as somebody
  // speaking and four is where it starts reading as a script.
  if (budget >= 2 && !bodyRanLong) {
    const r = Math.random()
    if (r < 0.34 && !bodyWasThought) say.push(Ln(pick("wonder", isIt() ? WONDER_IT : WONDER), "thinking"))
    else if (r < 0.62) say.push(Ln(pick("close", isIt() ? CLOSERS_IT : CLOSERS)))
  }
  return say
}

// ── ShuffleMark ──────────────────────────────────────────────────────────────
// Two streams that cross and come out the other side. It replaces the 🔀
// emoji, which rendered as a different picture on every operating system
// and said "shuffle" the way a road sign says it rather than the way this
// project draws anything else. Two colours, because the point of the
// session is that more than one subject is in it.
function ShuffleMark({ a, b, size = 28 }) {
  return (
    <svg viewBox="0 0 28 28" width={size} height={size} aria-hidden="true"
         style={{ display:"block", overflow:"visible" }}>
      <g fill="none" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 8 H7.5 C10.5 8 12.5 20 15.5 20 H23" stroke={a}/>
        <path d="M3 20 H7.5 C10.5 20 12.5 8 15.5 8 H23" stroke={b}/>
        <path d="M19.6 4.6 L23.4 8 L19.6 11.4" stroke={b}/>
        <path d="M19.6 16.6 L23.4 20 L19.6 23.4" stroke={a}/>
      </g>
    </svg>
  )
}

// ── About the project ────────────────────────────────────────────────────────
// A short, honest note on why this exists. The copy below is deliberately
// first person throughout: this is the one place the app talks about
// itself, and naming "Kaus" in the third person here would read like a
// company. No mission-statement bravado, just the real reason. It sits
// immediately before the feedback ask, so the two read as one thought.
function AboutSection({ ink, ink2, bdr, card, warm, sage, darkMode }) {
  // An accent used as TEXT needs more separation from the paper than the
  // same accent used as a fill. textSafe() returns it untouched when it
  // already clears 4.5:1 and deepens it only when it does not.
  const warmT = textSafe(warm, darkMode), sageT = textSafe(sage, darkMode)
  // The note was set in the interface sans, at the same size and colour as
  // every explanatory line on the page, so the one piece of writing here
  // that is a person talking looked like product copy. It is set in the
  // serif the chapters use for prose, a shade darker, with the measure held
  // at 64 characters: a letter, in the same face the mathematics is written
  // in. The words are untouched.
  //
  // One size and one ink for the whole letter, and both are the opening
  // paragraph's. That paragraph ran a step larger and in full ink while the
  // rest sat at 1.16rem in the quieter ink2, which made every block after
  // the first read as a footnote to it. The fix is not to quieten the
  // opening, it is to give the whole note the voice the opening had: a
  // letter is read at one volume from the first word to the signature.
  const PP = { fontFamily:"'Fraunces',serif", fontSize:"1.26rem", color:ink,
               lineHeight:1.68, maxWidth:"64ch", margin:"0 0 1.25rem" }
  return (
    <motion.div initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }}
      transition={{ delay:0.1 }}
      style={{ position:"relative", overflow:"hidden",
               background:`linear-gradient(150deg, ${warm}10, ${card} 65%)`,
               border:`1px solid ${bdr}`, borderRadius:22, padding:"2.3rem 2.5rem",
               marginBottom:"1.6rem" }}>
      {/* The ornament is the mark, very faint, not a quote mark: this is a
          signed letter rather than a quotation, and the same three dots
          close it at the foot. */}
      {/* Measured on a phone: the card is narrow enough there that the
          ornament sits on top of the second line of the heading. Faint is
          not the same as absent, so below that width it goes. */}
      <style>{`
        @media (max-width:720px) { .kaus-about-mark { display:none; } }
        /* A raised initial rather than a true drop cap. ::first-letter
           takes the I and leaves the apostrophe of "I’ve" behind at body
           size, and beside a three-line capital that reads as a typesetting
           fault. At this size the two sit together as one word. */
        .kaus-about-lede::first-letter {
          font-family:'Fraunces',serif; font-weight:700;
          font-size:2.1em; line-height:1; padding-right:0.02em;
          color:${warmT};
        }
      `}</style>
      <div aria-hidden="true" className="kaus-about-mark"
           style={{ position:"absolute", top:"1.1rem", right:"1.8rem",
                    fontSize:"7.5rem", lineHeight:1, opacity:darkMode ? 0.09 : 0.06,
                    userSelect:"none", pointerEvents:"none" }}>
        <KausMark color={warmT} size={1} />
      </div>

      {/* The kicker is "In my own words" rather than "The idea behind it",
          which named a category instead of saying anything, and the brain
          in a circle is gone: an emoji is the one thing on this page that
          could have been put there by anybody. The title then stands on
          its own, with a rule under it. A second line in warm italic was
          tried and taken out again: on a heading this plain it reads as a
          strapline somebody added to fill the space. */}
      <div style={{ marginBottom:"1.5rem", paddingBottom:"1.4rem",
                    borderBottom:`1px solid ${bdr}`, maxWidth:700 }}>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.86rem)",
                      letterSpacing:"0.18em", textTransform:"uppercase", color:sageT,
                      fontWeight:800, marginBottom:"0.6rem" }}>
          {L("In my own words", "Con parole mie")}
        </div>
        <h2 style={{ margin:0, fontFamily:"'Fraunces',serif", color:ink, fontWeight:500,
                      fontSize:"clamp(2rem,6vw,2.65rem)", lineHeight:1.08,
                      letterSpacing:"-0.025em" }}>
          {L("Why I built this", "Perché l'ho creato")}
        </h2>
      </div>

      {/* The note is a letter, so it is set like one: short paragraphs, two
          lines lifted out of the prose where the voice actually rises, and
          a signature at the foot. The previous version ran four blocks of
          eleven lines each and the two best sentences in it were buried in
          the middle of the third and fourth, where nobody reading at speed
          would ever find them.

          The olympiad passage is half what it was. It held the one piece of
          the story a reader cannot get anywhere else, and it also held four
          sentences circling the same feeling, which is how a confession
          turns into a complaint. What is left is the wall, the reason, and
          the feeling, once each. */}
      {/* WHAT THIS NOTE IS FOR, AND WHAT IT STOPPED BEING.
          Four of the seven paragraphs here were saying, in slightly
          different words, what the athlete section at the top of the page
          already says: that school issues formulas, that mathematics is the
          language the universe is written in, that every chapter starts with
          you trying before you are told, that there is a coach and a
          practice and a Cross-Training. A letter that repeats the brochure
          stops being a letter. What is left is only the part nobody else
          could have written, and it is built around the one sentence that is
          the whole reason this exists: learning to stay in front of
          something you do not understand. */}
      <p className="kaus-about-lede" style={PP}>
        {/* The opening used to spend its first two sentences on what the
            reason is NOT: not because it is tidy, not because it looks good
            on a blackboard. Nobody opens a letter by listing the feelings
            they do not have. It opens on the feeling itself now, and the
            sport comparison that follows is explained rather than asserted,
            because the analogy is the interesting part and it was being
            used as a figure of speech. */}
        {L(<>I have loved mathematics since I was a child, and I have never been able to
        explain why in a way that sounds reasonable to anybody else. The closest I
        get is this.{" "}
        <strong style={{ color:ink, fontWeight:700 }}>When I am really inside a problem,
        the world goes quiet.</strong> Everything that was in my head a minute earlier is
        simply not there any more. There is one thing in front of me and no room for
        anything else, and that silence is the cleanest thing I know. It is one of the
        very few places where I have ever been{" "}
        <strong style={{ color:warmT, fontWeight:700 }}>completely present</strong>.</>,
        <>Amo la matematica da quando ero bambino, e non sono mai riuscito a spiegare
        perché in un modo che sembri ragionevole a qualcun altro. La cosa più vicina che
        riesco a dire è questa.{" "}
        <strong style={{ color:ink, fontWeight:700 }}>Quando sono davvero dentro un
        problema, il mondo si zittisce.</strong> Tutto quello che avevo in testa un minuto
        prima semplicemente non c'è più. C'è una cosa davanti a me e nessuno spazio per
        altro, e quel silenzio è la cosa più pulita che conosco. È uno dei pochissimi posti
        in cui sono mai stato{" "}
        <strong style={{ color:warmT, fontWeight:700 }}>completamente presente</strong>.</>)}
      </p>

      <p style={PP}>
        {L(<>Sport does the same thing to me, and I am fairly sure it is for the same reason.
        Not that you cannot do either with your head somewhere else. You can. You can
        play a whole match half absent, and you can push a proof around a page while
        thinking about something entirely different. Nothing stops you.{" "}
        <strong style={{ color:ink, fontWeight:700 }}>You just get nothing back for
        it.</strong> They are two of the few things that pay you only if you are all the
        way inside them. What they pay is the only reason anybody keeps doing either.</>,
        <>Lo sport mi fa lo stesso effetto, e sono abbastanza sicuro che sia per lo stesso
        motivo. Non che non si possano fare tutti e due con la testa altrove. Si può. Puoi
        giocare una partita intera mezzo assente, e puoi spingere una dimostrazione su e
        giù per una pagina pensando a tutt'altro. Niente te lo impedisce.{" "}
        <strong style={{ color:ink, fontWeight:700 }}>Solo che non ti restituiscono
        niente.</strong> Sono due delle poche cose che ti ripagano solo se ci sei dentro
        del tutto. Quello che ripagano è l'unico motivo per cui qualcuno continua a farle.</>)}
      </p>

      <p style={PP}>
        {L(<>And both are built the same way.
        Nobody ever got better by watching. You repeat the same movement until your hands
        know it, and then you walk into a match where nothing happens the way you
        rehearsed it, and that is the part that actually makes you good.</>,
        <>E sono costruite allo stesso modo. Nessuno è mai migliorato guardando. Ripeti lo
        stesso movimento finché le mani non lo conoscono, e poi entri in una partita dove
        niente va come l'avevi provato, ed è quella la parte che ti rende bravo davvero.</>)}
      </p>

      <p style={PP}>
        {L(<>The place where I met it in its most alive form was{" "}
        <strong style={{ color:warmT, fontWeight:700 }}>math olympiads</strong>, and it is
        also where I hit the wall. I would sit in front of a problem I could feel was
        beautiful, go around it for an hour, get close enough to almost taste the answer,
        and still not get there.{" "}
        <strong style={{ color:ink, fontWeight:700 }}>It was not the hours.</strong> I had
        put in the hours. And it was not that the mathematics was beyond me: every piece
        of it made perfect sense the moment somebody showed me the way in. What was missing was the one thing
        nobody had ever taught me:{" "}
        <strong style={{ color:ink, fontWeight:700 }}>what to do when you
        do not know</strong>. How to stay in front of a problem that is not giving way,
        keep thinking instead of reaching for a formula, and let the route out come from
        my own reasoning.</>,
        <>Il posto dove l'ho incontrata nella sua forma più viva sono state le{" "}
        <strong style={{ color:warmT, fontWeight:700 }}>olimpiadi di matematica</strong>, ed
        è anche lì che ho sbattuto contro il muro. Mi sedevo davanti a un problema che
        sentivo bellissimo, ci giravo intorno per un'ora, arrivavo così vicino da sentire
        quasi il sapore della risposta, e non ci arrivavo lo stesso.{" "}
        <strong style={{ color:ink, fontWeight:700 }}>Non erano le ore.</strong> Le ore le
        avevo messe. E non era che la matematica fosse fuori dalla mia portata: ogni pezzo
        aveva perfettamente senso nel momento in cui qualcuno mi mostrava la via d'ingresso.
        Mancava l'unica cosa che nessuno mi aveva mai insegnato:{" "}
        <strong style={{ color:ink, fontWeight:700 }}>cosa fare quando non
        sai</strong>. Come restare davanti a un problema che non cede, continuare a pensare
        invece di cercare una formula, e lasciare che la via d'uscita venga dal mio
        ragionamento.</>)}
      </p>

      <p style={PP}>
        {L(<>That is what this is built around. Not a bigger pile of formulas, but the kind of
        thinking that starts exactly where the formulas run out. You meet a problem you
        have never seen, one that nothing you were taught covers, and instead of closing
        the book you begin: you try something, you watch what it does, you notice, you
        follow a hunch, and you build the way through yourself.{" "}
        <strong style={{ color:sageT, fontWeight:700 }}>It will probably not be the way
        anybody else found</strong>, and that is the best part of the whole thing. It is
        also the only part that has ever really mattered to me.</>,
        <>È intorno a questo che è costruito tutto. Non un mucchio più grande di formule, ma
        il tipo di pensiero che comincia esattamente dove le formule finiscono. Incontri un
        problema che non hai mai visto, che niente di quello che ti hanno insegnato copre, e
        invece di chiudere il libro cominci: provi qualcosa, guardi cosa fa, noti, segui
        un'intuizione, e ti costruisci la strada da solo.{" "}
        <strong style={{ color:sageT, fontWeight:700 }}>Probabilmente non sarà la strada
        che ha trovato qualcun altro</strong>, ed è la parte più bella di tutto. È anche
        l'unica che per me abbia mai contato davvero.</>)}
      </p>

      <p style={{ ...PP, margin:0 }}>
        {L(<>So I built what I needed and could not find anywhere. I wish somebody had built it
        for me back then. Nobody did, so this is my attempt at it for whoever comes next.</>,
        <>Così ho costruito quello di cui avevo bisogno e che non trovavo da nessuna parte.
        Avrei voluto che qualcuno l'avesse costruito per me allora. Nessuno l'ha fatto,
        quindi questo è il mio tentativo, per chi viene dopo.</>)}
      </p>

      {/* The letter used to end on a line about the next person who falls in
          love with it not being stopped by what stopped me, first as the
          last clause of the paragraph above and then lifted out as a
          closing statement. Both read as a note reaching for a last word it
          did not need: everything that sentence claims has already been
          said, and said less deliberately. It ends on what it built
          instead, and then it is signed. */}

      {/* It is signed, because an unsigned personal note is a brochure
          written in the first person. */}
      <div style={{ display:"flex", alignItems:"center", gap:"0.6rem", marginTop:"1.8rem",
                    paddingTop:"1.2rem", borderTop:`1px solid ${bdr}`, maxWidth:700 }}>
        <KausMark color={warmT} size={1.05} />
        <span style={{ fontFamily:"'Fraunces',serif", fontStyle:"italic", fontWeight:700,
                       fontSize:"1.34rem", color:warmT }}>
          Simone
        </span>
      </div>

    </motion.div>
  )
}

// ── Feedback ──────────────────────────────────────────────────────────────────
// A low-pressure ask for honest feedback, last on the page on purpose,
// right after the "why this exists" note, so the two read as one thought.
// No backend of its own: it posts straight to FEEDBACK_ENDPOINT near the
// top of this file via a plain fetch (POST, FormData, and an Accept header
// of application/json so Formspree replies with JSON instead of redirecting
// the page). If that constant is ever emptied, the form still works and
// shows a clear "not connected yet" message instead of silently losing what
// somebody typed.
//
// REACTIONS is the no-typing path for anyone who agrees with the ask but
// does not feel like writing a sentence, split across a few honest
// sentiment levels rather than a single "like" button, which says nothing.
// Each one sends its own tagged message through the same endpoint as the
// textarea, so nothing needs a second backend.
const REACTIONS = [
  { emoji:"🌱", label:"Still rough, lots to improve", it:"Ancora grezzo, tanto da migliorare" },
  { emoji:"🙂", label:"Good idea, could be better", it:"Bella idea, si può fare meglio" },
  { emoji:"🤩", label:"Love it, genuinely impressed", it:"Mi piace, davvero colpito" },
]

function FeedbackCard({ ink, ink2, bdr, card, warm, sand, sage, darkMode }) {
  // An accent used as TEXT needs more separation from the paper than the
  // same accent used as a fill. textSafe() returns it untouched when it
  // already clears 4.5:1 and deepens it only when it does not.
  const warmT = textSafe(warm, darkMode), sandT = textSafe(sand, darkMode), sageT = textSafe(sage, darkMode)
  const [text, setText] = useState("")
  const [status, setStatus] = useState("idle") // idle | sending | sent | error | unconfigured
  const [focused, setFocused] = useState(false)
  const [pickedReaction, setPickedReaction] = useState(null)
  // One optional field, so a message can carry a sender. That is not the
  // same as requiring an account: leave it blank and the message stays
  // anonymous exactly as before. Only the written-feedback form has it,
  // because the quick reactions stay one-tap and anonymous on purpose.
  const [contactInfo, setContactInfo] = useState("")
  const [contactFocused, setContactFocused] = useState(false)
  // PERMISSION TO QUOTE, ASKED ONCE AND NEVER ASSUMED.
  //
  // The site has no testimonials on it and will not have invented ones, so
  // the only way it ever gets a real one is by asking the person who wrote
  // the message whether their words may be shown. It starts off, it is
  // never pre-ticked, and nothing about the message changes if it stays
  // off: the box is sent either way, with one extra line saying which it
  // was. Without this the inbox fills with sentences nobody is allowed to
  // repeat, which is exactly where the project is now.
  // `reactionSent` only ever swaps out the reaction row itself for its own
  // small confirmation; the divider and the form below stay mounted and
  // usable either way, because a quick reaction and a written comment are
  // not mutually exclusive and tapping one should not swallow the textarea.
  // `textSent` is the one that closes the whole card, and only the text
  // form's own submission sets it.
  const [reactionSent, setReactionSent] = useState(false)
  const [textSent, setTextSent] = useState(false)

  // Returns true on a successful send, so each caller can decide what
  // success means for its own flow: close the card, or just confirm.
  // `contact` is optional and only ever passed by the text form, sent as an
  // "email" field when it looks like one, so that a reply can go straight
  // from the notification mail, and otherwise as "name", so it still shows
  // up clearly in the inbox without pretending to be an address it is not.
  async function sendMessage(message, contact) {
    if (!FEEDBACK_ENDPOINT) { setStatus("unconfigured"); return false }
    setStatus("sending")
    try {
      const fd = new FormData()
      const trimmedContact = (contact || "").trim()
      if (trimmedContact) {
        fd.append(/\S+@\S+\.\S+/.test(trimmedContact) ? "email" : "name", trimmedContact)
      }
      fd.append("message", message)
      const res = await fetch(FEEDBACK_ENDPOINT, { method:"POST", headers:{ Accept:"application/json" }, body:fd })
      if (res.ok) { setStatus("sent"); return true }
      setStatus("error"); return false
    } catch {
      setStatus("error"); return false
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!text.trim()) return
    const ok = await sendMessage(text, contactInfo)
    if (ok) {
      setText("")
      setContactInfo("")
      setPickedReaction(null)
      setReactionSent(false)
      setTextSent(true)
    }
  }

  async function handleReaction(r) {
    if (status === "sending") return
    const ok = await sendMessage(`Quick reaction: ${r.emoji} ${r.label}`)
    if (ok) {
      setPickedReaction(r)
      setReactionSent(true)
    }
  }

  return (
    <motion.div initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }}
      transition={{ delay:0.16 }}
      style={{ background:`linear-gradient(150deg, ${sand}12, ${card} 65%)`,
               border:`1px solid ${bdr}`, borderRadius:22, padding:"2.3rem 2.5rem",
               marginBottom:"3rem" }}>
      {/* The ask is not buried. This is the last thing anybody reads at the
          bottom of a very long page, so it is headed the way the note above
          it is headed and the way every heading on this site is built: a
          statement with a rule under it. The speech bubble in a rounded
          square is gone with the brain upstairs. An emoji is a stock
          illustration, and the one place on the page where somebody is
          asked to be honest should not open with one. */}
      {/* The rule runs the full width of the card, not the width of the
          prose: everything under it (the reactions, the divider, the form)
          is full width too, and a rule stopping two thirds of the way
          across reads as a mistake rather than as a measure. */}
      <div style={{ marginBottom:"1.5rem", paddingBottom:"1.4rem",
                    borderBottom:`1px solid ${bdr}` }}>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.9rem",
                      letterSpacing:"0.18em", textTransform:"uppercase", color:sandT,
                      fontWeight:800, marginBottom:"0.6rem" }}>
          {L("Before you go", "Prima di andare")}
        </div>
        <h2 style={{ margin:0, fontFamily:"'Fraunces',serif", color:ink, fontWeight:500,
                      fontSize:"clamp(2rem,6vw,2.65rem)", lineHeight:1.08,
                      letterSpacing:"-0.025em" }}>
          {L("Tell me the truth", "Dimmi la verità")}
        </h2>
      </div>

      {/* Two paragraphs rather than one, because the second one is the ask
          and an ask buried in the middle of a block is an ask nobody
          answers. The first says why the reader is better placed to see
          this than its author, and the second says what to do about it.

          The hanging quote mark is gone: nobody is being quoted here, the
          heading rule above already opens the block, and a second ornament
          directly under the one on the note above read as decoration
          looking for a job.

          No shop talk in here, and nothing asking to be excused. An earlier
          version opened with the hours this got built in and the cost of
          that, which is a stranger being told about the author's week: it
          reads as a favour being claimed, and a reader who has been handed
          a favour is less likely to say anything critical, not more. Only
          two facts survive, and they are here because the ask rests on
          them: one person built it, and that person has gone blind to it.
          A reader who has just been invited to say what is wrong should be
          hearing from somebody steady, not from somebody bracing for it. */}
      {/* Set like the letter above it, in the same serif at the same size:
          these are the two blocks on the page where a person is talking
          rather than an interface, and they should sound like one person. */}
      <div style={{ maxWidth:"64ch", marginBottom:"1.6rem" }}>
        <p style={{ margin:"0 0 1rem", fontFamily:"'Fraunces',serif", fontSize:"1.26rem",
                    color:ink, lineHeight:1.68 }}>
          {L(<>I built this alone, and I have been looking at the same screens for months. By now,
          whatever is confusing here, or clumsy, or quietly broken, is exactly the part I have
          stopped being able to see.</>,
          <>L'ho costruito da solo, e guardo le stesse schermate da mesi. Ormai quello che qui è
          confuso, goffo, o rotto senza far rumore è proprio la parte che non riesco più a
          vedere.</>)}
        </p>
        <p style={{ margin:0, fontFamily:"'Fraunces',serif", fontSize:"1.26rem",
                    color:ink, lineHeight:1.68 }}>
          {L(<><b style={{ color:ink, fontWeight:700 }}>You have just seen it for the first
          time.</b> That is the one view of this I will never get back. So if something felt
          wrong while you were here, or slow, or just not worth the time, tell me. One line is
          plenty. It comes straight to me, I read all of it myself, and it decides what I work
          on next.</>,
          <><b style={{ color:ink, fontWeight:700 }}>Tu l'hai appena visto per la prima
          volta.</b> È l'unico sguardo su tutto questo che io non avrò mai più. Quindi se qualcosa
          ti è sembrato sbagliato mentre eri qui, o lento, o semplicemente non valeva il tempo,
          dimmelo. Basta una riga. Arriva dritta a me, la leggo tutta io, e decide su cosa lavoro
          dopo.</>)}
        </p>
      </div>

      {textSent ? (
        <div style={{ display:"flex", alignItems:"center", gap:"0.7rem" }}>
          <div style={{ fontFamily:"'Fraunces',serif", fontStyle:"italic", fontSize:"1.05rem", color:sageT }}>
{L("Got it. That is the part I cannot get any other way.", "Ricevuto. È la parte che non posso avere in nessun altro modo.")}
          </div>
        </div>
      ) : (
        <>
          {/* Tapping a reaction does not cost the chance to also write
              something: only this row swaps for its own small confirmation,
              and the divider and form below always stay. */}
          {reactionSent ? (
            <div style={{ display:"flex", alignItems:"center", gap:"0.7rem", marginBottom:"1.4rem" }}>
              <div style={{ fontSize:"1.6rem", lineHeight:1 }}>{pickedReaction?.emoji}</div>
              <div style={{ fontFamily:"'Fraunces',serif", fontStyle:"italic", fontSize:"1.05rem", color:sageT }}>
                {L("Noted. Thank you for the two seconds.", "Annotato. Grazie per i due secondi.")}
              </div>
            </div>
          ) : (
            <>
              {/* "It sends straight to me" was already said in the
                  paragraph above, twice over. What this line has to do
                  instead is lower the bar: pick the closest one, it does
                  not have to be fair. */}
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.92rem", letterSpacing:"0.08em",
                            textTransform:"uppercase", color:ink, fontWeight:700,
                            marginBottom:"0.2rem" }}>
                {L("No time to write?", "Non hai tempo di scrivere?")}
              </div>
              <div style={{ fontSize:"1.14rem", color:ink, lineHeight:1.5, marginBottom:"0.9rem" }}>
                {L("Then tap whichever one is closest to true. Two seconds, and it still tells me something.",
                   "Allora tocca quella più vicina al vero. Due secondi, e mi dice comunque qualcosa.")}
              </div>
              {/* Each reaction gets its own colour, so the row reads as a
                  scale from rough to great rather than as three identical
                  grey boxes. */}
              <div style={{ display:"flex", gap:"0.7rem", flexWrap:"wrap", marginBottom:"1.5rem" }}>
                {REACTIONS.map((r, ri) => {
                  const rc = [sage, sand, warm][ri] || sand
                  return (
                    <motion.button key={r.label} type="button" onClick={() => handleReaction(r)}
                      disabled={status === "sending"}
                      whileHover={{ y:-3, scale:1.02, boxShadow:`0 10px 24px ${rc}3d` }}
                      whileTap={{ scale:0.96 }}
                      // 4.48 against 4.5 on the warm one, measured with the
                      // card's own gradient composited under it. A point off
                      // the fill, and the border carries the colour.
                      style={{ flex:"1 1 160px", background:`${rc}0c`, border:`1.5px solid ${rc}59`,
                               borderRadius:16, padding:"1rem 0.9rem",
                               cursor: status === "sending" ? "default" : "pointer",
                               textAlign:"center", fontFamily:"inherit",
                               opacity: status === "sending" ? 0.6 : 1 }}>
                      <div style={{ fontSize:"1.85rem", lineHeight:1, marginBottom:"0.5rem" }}>{r.emoji}</div>
                      {/* 1.12rem is 17.9px, which is under the 18.66px
                          where bold text may drop to 3:1, so these need
                          the full 4.5 and the raw accent does not reach
                          it. */}
                      <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.12rem", fontWeight:700,
                                    color:textSafe(rc, darkMode), lineHeight:1.3 }}>
                        {L(r.label, r.it)}
                      </div>
                    </motion.button>
                  )
                })}
              </div>
            </>
          )}

          <div style={{ display:"flex", alignItems:"center", gap:"0.8rem", margin:"0 0 1.2rem" }}>
            <div style={{ flex:1, height:1, background:bdr }}/>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.88rem)", letterSpacing:"0.08em",
                          textTransform:"uppercase", color:ink2 }}>
              {L("or say it properly", "oppure dillo per bene")}
            </div>
            <div style={{ flex:1, height:1, background:bdr }}/>
          </div>

          <form onSubmit={handleSubmit}>
            {/* A PLACEHOLDER IS NOT A NAME. Both of these fields said what
                they were only in grey text inside themselves, which is gone
                the moment anybody types a character, and which a screen
                reader is free to ignore entirely. Measured with a probe that
                asks every control on the page what it is called: these two
                and nothing else came back with no answer. The visible text
                stays exactly as it was. */}
            <input type="text" value={contactInfo} onChange={e => setContactInfo(e.target.value)}
              onFocus={() => setContactFocused(true)} onBlur={() => setContactFocused(false)}
              aria-label={L("Your name or email, optional", "Il tuo nome o la tua email, facoltativi")}
              placeholder={L("Your name or email (optional)", "Il tuo nome o la tua email (facoltativi)")}
              style={{ width:"100%", boxSizing:"border-box", fontFamily:"inherit", fontSize:"1.02rem",
                       color:ink, background:card, border:`1.5px solid ${contactFocused ? warm : bdr}`, borderRadius:12,
                       padding:"0.7rem 1rem", marginBottom:"0.7rem", outline:"none",
                       // 39px measured on a phone, and a text field is a tap
                       // target like any other.
                       minHeight:44,
                       boxShadow: contactFocused ? `0 0 0 3px ${warm}1c` : "none", transition:"border-color 0.15s, box-shadow 0.15s" }}/>
            <textarea value={text} onChange={e => setText(e.target.value)}
              onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
              aria-label={L("What worked, what did not, what you wish was here instead", "Cosa ha funzionato, cosa no, cosa vorresti trovare qui")}
              placeholder={L("What worked, what didn’t, what you wish was here instead", "Cosa ha funzionato, cosa no, cosa vorresti trovare qui")}
              rows={4}
              style={{ width:"100%", boxSizing:"border-box", fontFamily:"inherit", fontSize:"1.15rem",
                       color:ink, background:card, border:`1.5px solid ${focused ? warm : bdr}`, borderRadius:14,
                       padding:"1rem 1.1rem", resize:"vertical", marginBottom:"1rem", outline:"none",
                       boxShadow: focused ? `0 0 0 3px ${warm}1c` : "none", transition:"border-color 0.15s, box-shadow 0.15s" }}/>
            {/* THE PERMISSION TO QUOTE IS GONE. It asked whether the
                writer's words could appear on the site, and Simone: I do
                not understand why you added it, if many people ticked it
                it would only make the site confusing. He is right. Nobody
                is quoted here and nobody is going to be, so the question
                was asking for a permission the site has no use for, and
                every box in a form is a thing somebody has to decide
                about. */}
            <div style={{ display:"flex", alignItems:"center", gap:"1.1rem", flexWrap:"wrap" }}>
              {/* REACHABLE WHILE IT CANNOT BE USED, as with the
                  Cross-Training button: `disabled` would take it out of the
                  tab order, so a reader moving by keyboard reaches the empty
                  box and finds no send button at all, with nothing said about
                  why. handleSubmit already returns on an empty message, so a
                  press costs nothing. */}
              <motion.button type="submit" whileHover={text.trim() ? { scale:1.03 } : {}}
                whileTap={text.trim() ? { scale:0.97 } : {}}
                aria-disabled={!text.trim() || status === "sending" || undefined}
                style={{ background: text.trim() ? warm : bdr, border:"none", borderRadius:12,
                         minHeight:44,
                         padding:"0.85rem 1.9rem", color: text.trim() ? "#fff" : ink2, fontSize:"0.98rem",
                         fontWeight:700, cursor: text.trim() ? "pointer" : "not-allowed",
                         boxShadow: text.trim() ? `0 8px 22px ${warm}38` : "none" }}>
                {/* The reader does not know whose inbox this is, and the
                    paragraph above already says the message comes straight
                    through. A submit button only has to name the act. */}
                {status === "sending" ? L("Sending…", "Invio…") : L("Send it →", "Invia →")}
              </motion.button>
              {status === "unconfigured" && (
                <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", color:ink2 }}>
                  {/* Only reachable if FEEDBACK_ENDPOINT above is blank. A reader
                      is never told a constant name or a file to go and look in. */}
                  {L("The form isn’t taking messages right now. Sorry about that.", "Il modulo in questo momento non accetta messaggi. Mi dispiace.")}
                </div>
              )}
              {status === "error" && (
                <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", color:warmT }}>
                  {L("Something went wrong sending that. Try again in a bit.", "Qualcosa è andato storto nell'invio. Riprova tra poco.")}
                </div>
              )}
            </div>
          </form>
        </>
      )}
    </motion.div>
  )
}

// ── The Kaus headline ───────────────────────────────────────────
// Each sense of the entry is a panel tinted in its own colour and opened by
// a drawn badge: a cause running into a result, a pair of scales, and the
// mark itself. Three small pictures carry the index that three numerals
// would, so the entry does not read as a list however good the sentences
// are, and the eye gets something to land on before the reading starts.
//
// The two notes sit under the entry as a matched pair, each with a picture
// band on top and two lines beneath: the word losing its ending on warm
// ground, and the bow on a night one.
//
// The etymology is not a dictionary fact. Nobody is moved by being told
// which living language still carries the full word; everybody is moved by
// being told the sound has been in their mouth their whole life, which is
// true, because the k sits inside BECAUSE where nobody ever looks.
// The name, and only the name. What the word MEANS is a separate section far
// down the page: a reader who has just arrived has no reason to care about the
// etymology of a word they met four seconds ago, and a lexicon entry in front
// of the first screen answers "what does this name mean" before anything has
// answered "what is this". The name opens the page, the entry waits until the
// page has earned the question.
// ── THE NEXT STEP, WHEN THERE IS NO PLAN FOR TODAY ──────────────────────────
// The training ground opens on two things side by side: what to do next, and
// the record it builds. The first is the day's sheet when there is one, or
// the three questions that make one. A reader who walked past the questions
// and has opened chapters had neither, and the left half of the screen was
// empty beside the training card. Simone: c'è un vuoto a sinistra della
// scheda di training. This fills it with the one thing that is always true:
// the chapter they were last in, or the one to start with.
function NextStep({ upNext, onOpen, ink, ink2, bdr, card, warmT, darkMode }) {
  const m = upNext && upNext.kind !== "mastered" ? upNext.mod : null
  const col = (m && m.color) || warmT
  const going = upNext && upNext.kind === "continue"
  return (
    <motion.div initial={{ opacity:0, y:10 }} animate={{ opacity:1, y:0 }}
      transition={{ duration:0.4 }}
      style={{ height:"100%", boxSizing:"border-box", display:"flex", flexDirection:"column",
               borderRadius:18, overflow:"hidden", background:card,
               border:`1.5px solid ${col}40`, boxShadow:`0 10px 28px ${col}1f` }}>
      {/* The picture takes whatever height the row gives the card beyond
          its words, so a card beside a taller one grows its drawing rather
          than a band of empty paper under its button. */}
      {m && (
        <div aria-hidden="true" style={{ position:"relative", flex:"1 0 92px", minHeight:92, overflow:"hidden",
          background:`linear-gradient(135deg, ${col}c4 0%, ${col} 70%, ${darken(col, 0.18)} 100%)` }}>
          <ModuleMotif n={m.n} tint="rgba(255,255,255,0.55)" fade={1}/>
        </div>
      )}
      <div style={{ padding:"1.05rem 1.2rem 1.2rem" }}>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.82rem)",
                      letterSpacing:"0.16em", textTransform:"uppercase", fontWeight:800,
                      color:textSafe(col, darkMode), marginBottom:"0.4rem" }}>
          {m ? nextEyebrow(upNext, L("Pick up where you left off", "Riprendi da dove eri rimasto")) : L("Every chapter walked through", "Ogni capitolo percorso")}
        </div>
        <div style={{ fontFamily:"'Fraunces',serif", fontSize:"clamp(1.5rem, 4.6vw, 1.85rem)",
                      fontWeight:700, color:ink, lineHeight:1.12, letterSpacing:"-0.02em",
                      marginBottom:"0.5rem" }}>
          {m ? chName(m, m.n) : L("Now the match is the training.", "Adesso l'allenamento è la partita.")}
        </div>
        <div style={{ fontSize:"1.05rem", color:ink2, lineHeight:1.55, marginBottom:"1rem" }}>
          {m ? (L(HOOKS[m.n], HOOKS_IT[m.n]) || m.desc)
             : L("Questions from every chapter, with nothing on the screen saying which idea they want.",
                 "Domande da ogni capitolo, senza niente sullo schermo che dica quale idea vogliono.")}
        </div>
        {m && (
          <button type="button" onClick={() => onOpen(m.n)}
            style={ctaStyle(textSafe(col, darkMode), { dark:darkMode })}>
            {going ? L("Back into", "Torna in") : L("Open", "Apri")} {chName(m, m.n, true) || m.name} <span aria-hidden="true">&rarr;</span>
          </button>
        )}
      </div>
    </motion.div>
  )
}

// ── THE WAY IN, KEPT ON SCREEN ──────────────────────────────────────────────
// The front page is read top to bottom and its one door is in the first
// screen. Simone: in qualsiasi momento deve poter andare ai capitoli. So the
// moment that door has scrolled away, a slim bar takes its place at the top
// of the window carrying the same door, and it leaves again when the door
// itself comes back into view.
function LandingBar({ ink, bdr, warmT, sageT, darkMode, known, onEnter, next }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    let raf = 0
    const read = () => {
      raf = 0
      const el = document.getElementById("kaus-door")
      const gone = el ? el.getBoundingClientRect().bottom < 0 : window.scrollY > 900
      setShow(v => (v === gone ? v : gone))
    }
    const on = () => { if (!raf) raf = requestAnimationFrame(read) }
    window.addEventListener("scroll", on, { passive: true })
    window.addEventListener("resize", on)
    read()
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on)
                   if (raf) cancelAnimationFrame(raf) }
  }, [])
  // How far down the page the reader is, for the line along the foot of the
  // bar. Written straight onto the element rather than through state, so
  // scrolling does not re-render anything.
  const lineRef = useRef(null)
  // ── THE PAGE'S SECTIONS, IN THE BAR ──────────────────────────────────
  // With every section whole on a phone the front page is a dozen screens,
  // and a long page needs a way to see where you are in it and to jump.
  // The sections are found on the page (data-sec), ordered by where they
  // actually sit, since the phone layout reorders them, and the one under
  // the bar is lit. The strip scrolls sideways and keeps the lit one in view.
  const [secs, setSecs] = useState([])
  const [cur, setCur] = useState(null)
  const stripRef = useRef(null)
  useEffect(() => {
    if (!show) return
    const read = () => {
      const els = [...document.querySelectorAll("[data-sec]")]
        .map(el => ({ name: el.getAttribute("data-sec"), el, top: el.getBoundingClientRect().top + window.scrollY }))
        .filter(x => x.name && x.el.getBoundingClientRect().height > 0)
        .sort((a, b) => a.top - b.top)
      setSecs(v => (v.map(x => x.name).join("|") === els.map(x => x.name).join("|") ? v : els))
      let on = null
      for (const x of els) if (x.el.getBoundingClientRect().top < 150) on = x.name
      setCur(on)
    }
    read()
    window.addEventListener("scroll", read, { passive: true })
    window.addEventListener("resize", read)
    return () => { window.removeEventListener("scroll", read); window.removeEventListener("resize", read) }
  }, [show])
  useEffect(() => {
    const strip = stripRef.current
    if (!strip || !cur) return
    const b = strip.querySelector(`[data-chip="${CSS.escape(cur)}"]`)
    if (!b) return
    const l = b.offsetLeft - 12, r = b.offsetLeft + b.offsetWidth + 12
    if (l < strip.scrollLeft || r > strip.scrollLeft + strip.clientWidth)
      try { strip.scrollTo({ left: Math.max(0, l), behavior: glide() }) } catch { strip.scrollLeft = l }
  }, [cur])
  const jump = name => {
    const x = secs.find(y => y.name === name)
    if (!x) return
    try { x.el.scrollIntoView({ behavior: glide(), block: "start" }) } catch { x.el.scrollIntoView() }
  }
  useEffect(() => {
    if (!show) return
    let raf = 0
    const draw = () => {
      raf = 0
      const el = lineRef.current
      if (!el) return
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
      el.style.transform = `scaleX(${Math.min(1, Math.max(0, window.scrollY / max))})`
    }
    const on = () => { if (!raf) raf = requestAnimationFrame(draw) }
    window.addEventListener("scroll", on, { passive: true })
    window.addEventListener("resize", on)
    draw()
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on)
                   if (raf) cancelAnimationFrame(raf) }
  }, [show])
  // ── A CAPSULE, NOT A SHELF ───────────────────────────────────────────
  // It was a full-width band of paper with a rule under it, which is how a
  // toolbar looks and not how a door looks, and it dropped onto the top of
  // the page over whatever was there. Simone: make it much more beautiful.
  // It floats now, a rounded glass capsule held off the edges of the window
  // with a soft shadow, it comes down with a little spring rather than
  // fading in, and a thin line in the site's two colours runs along its
  // foot as the reader goes down the page, the same warm-to-sage run the
  // claim and the hurdle track are drawn in.
  return (
    <AnimatePresence>
      {show && (
        <motion.div key="landing-bar"
          initial={{ opacity:0, y:-28, scale:0.96 }} animate={{ opacity:1, y:0, scale:1 }}
          exit={{ opacity:0, y:-20, scale:0.98 }}
          transition={{ type:"spring", stiffness:420, damping:32, mass:0.7 }}
          style={{ position:"fixed", top:10, left:0, right:0, zIndex:60, margin:"0 auto",
                   width:`min(${secs.length ? 740 : next ? 640 : 480}px, calc(100% - 20px))`, boxSizing:"border-box",
                   display:"flex", flexDirection:"column",
                   padding:"6px 6px 6px", borderRadius:20, overflow:"hidden",
                   background: darkMode ? "rgba(28,25,20,0.92)" : "rgba(255,253,248,0.93)",
                   backdropFilter:"blur(14px) saturate(1.4)", WebkitBackdropFilter:"blur(14px) saturate(1.4)",
                   border:`1px solid ${darkMode ? "rgba(255,255,255,0.08)" : "rgba(40,30,20,0.09)"}`,
                   boxShadow: darkMode ? "0 12px 32px rgba(0,0,0,0.5)"
                                       : "0 12px 32px rgba(60,40,20,0.14), 0 2px 6px rgba(60,40,20,0.06)" }}>
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between",
                        gap:"0.8rem", paddingLeft:12 }}>
          <button type="button" aria-label={L("Back to the top of the page", "Torna in cima alla pagina")}
            onClick={() => { try { window.scrollTo({ top:0, behavior:glide() }) } catch { window.scrollTo(0, 0) } }}
            style={{ background:"none", border:"none", padding:0, minHeight:44, cursor:"pointer",
                     display:"inline-flex", alignItems:"center", gap:"0.16em" }}>
            <span style={{ fontFamily:"'Fraunces',serif", fontSize:"1.5rem", fontWeight:600,
                           color:sageT, letterSpacing:"-0.03em", lineHeight:1 }}>Kaus</span>
            <KausMark color={warmT} size={0.5} style={{ transform:"translateY(-0.55em)" }}/>
          </button>
          {/* WHERE THEY LEFT OFF, IN THE MIDDLE, WHEN THERE IS ROOM. The
              same second door the card carries, as a quiet chip in the
              chapter's own colour. Under 640px there is no room for three
              things and the chip is the one that goes. */}
          {next && (
            <>
              <style>{`@media (max-width: 639px) { .klb-next { display: none !important } }`}</style>
              <button type="button" className="klb-next" onClick={next.onOpen}
                style={{ flex:"0 1 auto", minWidth:0, minHeight:40, display:"inline-flex", alignItems:"center",
                         gap:"0.5rem", padding:"0 0.85rem", borderRadius:12, cursor:"pointer",
                         background:`${next.color}12`, border:`1px solid ${next.color}3a`,
                         color:ink, fontSize:"0.95rem", fontWeight:600 }}>
                <span aria-hidden="true" style={{ width:8, height:8, borderRadius:99, flex:"0 0 auto",
                       background:next.color }}/>
                <span style={{ overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                  {next.name}
                </span>
              </button>
            </>
          )}
          <motion.button type="button" onClick={onEnter}
            whileHover={{ y:-1 }} whileTap={{ scale:0.97 }}
            style={{ ...ctaStyle(warmT, { size:"sm", dark:darkMode }), minHeight:44,
                     whiteSpace:"nowrap" }}>
            {known ? L("Back to training \u2192", "Torna ad allenarti \u2192") : L("Start training \u2192", "Inizia ad allenarti \u2192")}
          </motion.button>
          </div>
          {secs.length > 1 && (
            <nav aria-label={L("Sections of this page", "Sezioni di questa pagina")} ref={stripRef}
              style={{ display:"flex", gap:"0.35rem", overflowX:"auto", scrollbarWidth:"none",
                       margin:"6px -6px -6px", padding:"6px 10px 9px",
                       borderTop:`1px solid ${darkMode ? "rgba(255,255,255,0.07)" : "rgba(40,30,20,0.07)"}` }}>
              {secs.map(x => {
                const on = cur === x.name
                return (
                  <button key={x.name} type="button" data-chip={x.name} onClick={() => jump(x.name)}
                    aria-current={on ? "true" : undefined}
                    style={{ flex:"0 0 auto", minHeight:34, padding:"0 0.8rem", borderRadius:999,
                             cursor:"pointer", whiteSpace:"nowrap",
                             fontFamily:"'Fraunces',serif", fontSize:"0.92rem", fontWeight:on ? 700 : 600,
                             color: on ? "#fffdf8" : ink,
                             background: on ? sageT : "transparent",
                             border:`1px solid ${on ? sageT : (darkMode ? "rgba(255,255,255,0.12)" : "rgba(40,30,20,0.12)")}`,
                             transition:"background 0.2s, color 0.2s" }}>
                    {x.name}
                  </button>
                )
              })}
            </nav>
          )}
          <span aria-hidden="true" ref={lineRef}
            style={{ position:"absolute", left:0, right:0, bottom:0, height:3,
                     transformOrigin:"left center", transform:"scaleX(0)",
                     background:`linear-gradient(90deg, ${warmT}, ${sageT})`, opacity:0.85 }}/>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// ── THE HEAD OF THE TRAINING GROUND ─────────────────────────────────────────
// Small on purpose. The front page opens on the name at six rems because it
// is introducing the place; in here the reader already knows where they are
// and came to work, so the name is a wordmark in the corner that leads back
// to the front page, the one other place they go is the button opposite, and
// the heading under them says what this page holds in a sentence.
function TrainHead({ ink, ink2, bdr, card, warmT, sageT, darkMode, known, hasSheet,
                     onLanding, onSkills }) {
  return (
    <div style={{ marginBottom:"1.5rem" }}>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between",
                    gap:"0.8rem", marginBottom:"1.4rem" }}>
        {/* A BUTTON THAT LOOKS LIKE ONE. The way back to the front page was
            the wordmark on its own, which is a convention on the web and is
            invisible as a control to anybody who does not already know it.
            Simone: non fai capire in alcun modo che quello e un tasto. It is
            the same pill every other way back in the app wears, "Home" on
            it, opposite the one other button in this row. */}
        <BackPill onClick={onLanding} hue={warmT} dark={darkMode}
          style={{ minHeight:44 }}>{L("Home", "Home")}</BackPill>
        {/* The pair to the pill opposite: same capsule, same type, in the
            sage the skills page is drawn in, pointing the other way. */}
        <motion.button type="button" onClick={onSkills}
          whileHover={{ x: 3 }} whileTap={{ scale: 0.97 }}
          style={{ minHeight:44, padding:"0.55rem 1rem 0.55rem 1.2rem", borderRadius:999,
                   cursor:"pointer", background:`${sageT}12`, border:`1.5px solid ${sageT}66`,
                   color:sageT, boxShadow:`0 3px 12px ${sageT}1f`,
                   fontFamily:"'DM Mono',monospace", fontSize:"0.92rem",
                   fontWeight:800, letterSpacing:"0.12em", textTransform:"uppercase",
                   whiteSpace:"nowrap", display:"inline-flex", alignItems:"center", gap:"0.55rem" }}>
          {L("Your skills", "Le tue abilità")} <span aria-hidden="true" style={{ fontSize:"1.05rem" }}>&rarr;</span>
        </motion.button>
      </div>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.84rem)",
                    letterSpacing:"0.18em", textTransform:"uppercase", color:warmT,
                    fontWeight:800, marginBottom:"0.45rem" }}>
        {L("The training ground", "Il campo di allenamento")}
      </div>
      {/* The one h1 on this page. The front page's is the name; this page's
          is what the page is for. */}
      <h1 style={{ margin:0, fontFamily:"'Fraunces',serif", fontWeight:700, color:ink,
                   fontSize:"clamp(1.85rem, 6.6vw, 2.6rem)", lineHeight:1.12,
                   letterSpacing:"-0.025em", textWrap:"balance" }}>
        {known && hasSheet
          ? L(<>Today&rsquo;s work first. <span style={{ color:sageT, fontStyle:"italic" }}>Then
              anything you like.</span></>, <>Prima il lavoro di oggi. <span style={{ color:sageT, fontStyle:"italic" }}>Poi
              quello che vuoi.</span></>)
          : L(<>Twenty-two chapters. <span style={{ color:sageT, fontStyle:"italic" }}>All of
              them open.</span></>, <>Ventidue capitoli. <span style={{ color:sageT, fontStyle:"italic" }}>Tutti
              aperti.</span></>)}
      </h1>
    </div>
  )
}

function KausName({ warm, sage, darkMode }) {
  const warmT = textSafe(warm, darkMode), sageT = textSafe(sage, darkMode)
  return (
    <motion.h1
      initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }}
      transition={{ duration:0.55, ease:[0.22,0.61,0.36,1] }}
      style={{ fontFamily:"'Fraunces',serif", fontSize:"clamp(3.6rem,13vw,6rem)",
               fontWeight:600, margin:"0 0 1.15rem", lineHeight:1,
               letterSpacing:"-0.03em", display:"flex", alignItems:"baseline",
               gap:"0.17em", flexWrap:"wrap" }}>
      <span style={{ color:sageT }}>Kaus</span>
      <KausMark color={warmT} size={0.44} draw style={{ transform:"translateY(-0.3em)" }} />
    </motion.h1>
  )
}

// ── the name, answered where it is asked ────────────────────────────────────
// This is the panel from the end of the opening essay, which is what Simone
// was asking for when he asked for the etymology near the top: causa, the
// stem, the name, and the two paragraphs that make the word mean something.
// What I built instead was a small dictionary slip with one sense on it, and
// he was right that it was ugly: a slip is a label, and a label is exactly
// what this project keeps saying it is not.
// It is set here as an inset in the reading column rather than as a section
// of its own, because it is an aside, and because the reader has just been
// told what the place does and the only thing left to ask is what the word
// on the door means.
function KausEtymology({ ink, ink2, card, warm, sand, sage, darkMode }) {
  const SERIF = "'Fraunces',serif", MONO = "'DM Mono',monospace"
  const warmT = textSafe(warm, darkMode), sageT = textSafe(sage, darkMode)
  const SHEET = darkMode ? card : "#fdfbf6"
  const P = { fontSize:"1.12rem", color:ink, lineHeight:1.62, margin:"0 0 0.85rem" }
  // THE THREE-COLOUR STRIP ACROSS THE TOP IS GONE.
  // It was a banner, and a banner is what a card wears when it has not
  // decided what it is. Simone: take it off, and organise the outlines
  // instead.
  // The outline it wants is the one this page already owns: the promise
  // card in the hero is a one-pixel edge, a soft field and a four-pixel
  // rule running warm into sage down its left side. The same rule here
  // makes this card its sibling rather than a second kind of object, and
  // it carries the same two colours the strip was carrying, vertically,
  // where they also say which way the reading goes.
  return (
    <motion.div initial={{ opacity:0, y:16 }} whileInView={{ opacity:1, y:0 }}
      viewport={{ once:true, amount:0.2 }} transition={{ duration:0.5 }}
      style={{ position:"relative", overflow:"hidden", maxWidth:640,
               margin:"1.6rem 0 0.4rem", borderRadius:18, background:SHEET,
               border:`1px solid ${warm}2e`,
               boxShadow: darkMode ? "none" : `0 14px 38px ${warm}12` }}>
      <span aria-hidden="true" style={{ position:"absolute", left:0, top:0, bottom:0,
               width:4, background:`linear-gradient(180deg, ${warm}, ${sage})` }}/>
      <div style={{ padding:"1.35rem 1.5rem 1.4rem 1.7rem" }}>
        {/* Smaller than it was at the foot of the essay, where nothing else
            on the screen carried the name. Here the masthead is a thousand
            pixels up and this is the word coming back to be explained, not
            a second masthead. */}
        {/* THE ONE THING A READER WANTS FROM A NAME THEY HAVE NEVER SEEN
            IS HOW TO SAY IT, and this panel, whose whole subject is that
            the word kept its sound, did not print the sound. */}
        <div style={{ display:"flex", alignItems:"baseline", flexWrap:"wrap",
                      gap:"0.3rem 0.75rem", marginBottom:"1.25rem" }}>
          <span style={{ fontFamily:SERIF, fontWeight:600, letterSpacing:"-0.035em",
            fontSize:"clamp(2.3rem, 9vw, 3rem)", lineHeight:1, color:ink,
            display:"inline-flex", alignItems:"baseline", gap:"0.18em" }}>
            Kaus
            <KausMark color={warmT} size={0.44} style={{ transform:"translateY(-0.3em)" }} />
          </span>
          <span style={{ fontFamily:MONO, fontSize:"clamp(0.98rem,3vw,1.12rem)",
                         color:warmT }}>|kaʊs|</span>
        </div>

        {/* The derivation, drawn rather than asserted. A reader who can see
            causa lose its ending and keep its sound does not need to be told
            where the name came from, and a name somebody works out for
            themselves is a name they keep. It goes down on a phone: a
            wrapped row ended with an arrow pointing at nothing. */}
        <style>{`
          .kaus-ety { display:flex; flex-direction:column; align-items:flex-start;
                      gap:0.5rem; }
          .kaus-ety .kaus-ety-step { flex-direction:column; align-items:flex-start;
                                     gap:0.35rem; }
          .kaus-ety .kaus-ety-arr { transform:rotate(90deg); padding-top:0 !important; }
          @media (min-width:480px) {
            .kaus-ety { flex-direction:row; flex-wrap:wrap; gap:0.7rem 0.9rem; }
            .kaus-ety .kaus-ety-step { flex-direction:row; align-items:flex-start;
                                       gap:0.7rem; }
            .kaus-ety .kaus-ety-arr { transform:none; padding-top:0.15rem !important; }
          }
        `}</style>
        {/* IT WAS THE FIGURE AND IT WAS DRAWN LIKE A FOOTNOTE.
            Three words, two arrows and three captions, set at caption
            size on the paper, directly under a thirty-pixel headword: the
            one thing on the panel that a reader works out for themselves
            was the quietest thing on it. It sits on a tinted plinth now,
            at reading size, with the arrows pale enough to be joints
            rather than words. */}
        <div className="kaus-ety" style={{ marginBottom:"1.3rem",
          background: darkMode ? `${warm}14` : `${warm}0d`,
          border:`1px solid ${warm}26`, borderRadius:14,
          padding:"0.9rem 1.05rem" }}>
          {[["causa", L("the reason", "la ragione"), ink],
            ["caus\u2011", L("the stem", "la radice"), warmT],
            ["Kaus", L("the name", "il nome"), sageT]].map(([word, label, col], i, all) => (
            <div key={word} className="kaus-ety-step" style={{ display:"flex" }}>
              <div>
                <div style={{ fontFamily:MONO, fontSize:"clamp(1.3rem,4.6vw,1.6rem)",
                              fontWeight:700, color:col, letterSpacing:"0.01em",
                              lineHeight:1.3 }}>
                  {word}
                </div>
                <div style={{ fontFamily:MONO, fontSize:"max(12.4px, 0.82rem)", letterSpacing:"0.14em",
                              textTransform:"uppercase", color:ink2, opacity:0.75,
                              marginTop:"0.3rem", whiteSpace:"nowrap" }}>
                  {label}
                </div>
              </div>
              {i < all.length - 1 && (
                <span aria-hidden="true" className="kaus-ety-arr"
                  style={{ fontFamily:MONO, fontSize:"1.2rem", color:warmT,
                           opacity:0.4, lineHeight:1.5 }}>&rarr;</span>
              )}
            </div>
          ))}
        </div>

        <p style={P}>
          {L(<>Latin’s <em>c</em> was always a <em>k</em>. It softened centuries later, and only
          in front of an <em>e</em> or an <em>i</em>, and this word has neither: Italian
          still says <em>causa</em>, English still says <em>cause</em>.{" "}
          <strong style={{ color:ink, fontWeight:700 }}>Kaus is that word with its ending
          taken off, written the way it was always said out loud.</strong></>,
          <>La <em>c</em> latina era sempre una <em>k</em>. Si è addolcita secoli dopo, e solo
          davanti a una <em>e</em> o a una <em>i</em>, e questa parola non ha né l'una né
          l'altra: l'italiano dice ancora <em>causa</em>, l'inglese ancora <em>cause</em>.{" "}
          <strong style={{ color:ink, fontWeight:700 }}>Kaus è quella parola senza la sua
          desinenza, scritta come si è sempre pronunciata.</strong></>)}
        </p>
        <p style={{ ...P, marginBottom:"1.1rem" }}>
          {L(<>And <em>causa</em> never meant only the reason. In a Roman court it was{" "}
          <strong style={{ color:ink, fontWeight:700 }}>the case itself</strong>: the claim,
          the evidence, the thing somebody had to stand up and prove.</>,
          <>E <em>causa</em> non ha mai voluto dire solo la ragione. In un tribunale romano era{" "}
          <strong style={{ color:ink, fontWeight:700 }}>la causa stessa</strong>: l'accusa,
          le prove, la cosa che qualcuno doveva alzarsi a dimostrare.</>)}
        </p>

        {/* THE LAST SENTENCE WAS THE POINT AND IT WAS THE TAIL OF A
            PARAGRAPH. Everything above it is where the word comes from;
            this is what it is doing on the door of a maths site, which is
            the only line here a reader would repeat. It is set the way
            this project sets the lines it wants repeated: a short rule,
            then the sentence, in the serif, at display size. */}
        {/* AND THE LITTLE DASH IN FRONT OF THE LAST LINE WENT WITH IT.
            With a rule running down the whole left edge of the card, a
            second coloured rule floating beside one sentence is two rules
            disagreeing about where the margin is. What the line needs is
            not a mark of its own but a gap before it, so it reads as the
            conclusion of everything above rather than as another
            paragraph. One hairline across the card does that, and it is
            the only horizontal line in here. */}
        <div style={{ borderTop:`1px solid ${warm}2e`, paddingTop:"1rem" }}>
          <span style={{ fontFamily:SERIF, fontWeight:700, color:sageT,
                         fontSize:"clamp(1.24rem, 4.2vw, 1.5rem)", lineHeight:1.3,
                         letterSpacing:"-0.018em" }}>
            {L("It names the reason, and it keeps the case.", "Dà un nome alla ragione, e tiene la causa.")}
          </span>
        </div>
      </div>
    </motion.div>
  )
}

function KausLexicon({ ink, ink2, card, warm, sand, sage, darkMode }) {
  const SERIF = "'Fraunces',serif"
  const MONO  = "'DM Mono',monospace"
  const warmT = textSafe(warm, darkMode), sandT = textSafe(sand, darkMode),
        sageT = textSafe(sage, darkMode)
  const SHEET = darkMode ? card : "#fdfbf6"

  const LABEL = { fontFamily:MONO, fontSize:"max(12.4px, 0.78rem)", fontWeight:700,
                  letterSpacing:"0.15em", textTransform:"uppercase" }

  const rise = (d) => ({
    initial:{ opacity:0, y:16 }, animate:{ opacity:1, y:0 },
    transition:{ duration:0.55, delay:d, ease:[0.22,0.61,0.36,1] },
  })

  // ── the three badges ───────────────────────────────────
  // Two of these are not invented at all. ∵ is the sign mathematics uses
  // for BECAUSE and ∴ is the sign it uses for THEREFORE, and they are the
  // same three dots turned over, so the first sense and the third are
  // labelled by the two halves of one mark that already mean exactly what
  // those senses say. The middle one is a pair of scales, which is how a
  // Roman case was decided and the one symbol nobody has to be taught. The
  // third entry's gloss closes the loop out loud, so the pairing is a fact
  // the reader is given rather than one they have to spot. An invented
  // pictogram is a riddle, which is why there is none here.
  const GlyphScales = ({ c }) => (
    <svg viewBox="0 0 24 24" width="25" height="25" aria-hidden="true">
      <path d="M12 5.4 V 19.4 M6.6 19.4 H 17.4 M4.2 8 H 19.8" stroke={c} strokeWidth="1.8"
            strokeLinecap="round" />
      <path d="M4.2 8 L 1.5 13.6 H 6.9 Z M19.8 8 L 17.1 13.6 H 22.5 Z" fill="none"
            stroke={c} strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="12" cy="4.6" r="1.7" fill={c} />
    </svg>
  )

  // The senses are about the reader. Defining a Latin noun in the abstract,
  // the reason A THING happened or the case YOU WOULD build, does not reach
  // somebody who has neither a thing nor a case, only an answer they got
  // wrong. Sense one names what a kaus is in their own week, and does it by
  // contrast, which is the definition that sticks: not the mistake, the
  // rule under it. Sense two stops being a note on Roman procedure and
  // earns its place by saying why this app collects evidence at all.
  const SENSES = [
    { col:warmT, tint:warm,
      glyph:<KausMark color={warmT} size={1.3} style={{ transform:"rotate(180deg)" }} />,
      head:L(<>the reason behind what you did</>, <>la ragione dietro quello che hai fatto</>),
      gloss:L(<>not the mistake.{" "}
        <b style={{ color:ink, fontWeight:700 }}>the rule you were following when you made
        it.</b></>, <>non l'errore.{" "}
        <b style={{ color:ink, fontWeight:700 }}>la regola che seguivi quando l'hai
        fatto.</b></>),
      ex:L(<>you did not slip twice. you had a kaus.</>, <>non sei scivolato due volte. avevi una kaus.</>) },
    { col:sandT, tint:sand, glyph:<GlyphScales c={sandT} />,
      head:L(<>the trial that proves it</>, <>il processo che la dimostra</>),
      gloss:L(<>Rome used one word for both, and they were right:{" "}
        <b style={{ color:ink, fontWeight:700 }}>a reason nobody can prove is only an
        opinion.</b></>, <>Roma usava una parola sola per tutte e due, e aveva ragione:{" "}
        <b style={{ color:ink, fontWeight:700 }}>una ragione che nessuno sa dimostrare è
        solo un'opinione.</b></>),
      ex:L(<>no kaus, no conviction.</>, <>niente kaus, niente condanna.</>) },
    { col:sageT, tint:sage, glyph:<KausMark color={sageT} size={1.3} />,
      head:L(<>therefore</>, <>quindi</>),
      gloss:L(<>the sign mathematics puts in front of the line that everything above has
        just proved. <b style={{ color:sageT, fontWeight:700 }}>Turn it over and it means{" "}
        <i style={{ fontStyle:"italic" }}>because</i>.</b> That is the badge on the first
        entry.</>, <>il segno che la matematica mette davanti alla riga che tutto quello che
        sta sopra ha appena dimostrato. <b style={{ color:sageT, fontWeight:700 }}>Capovolgilo
        e vuol dire{" "}<i style={{ fontStyle:"italic" }}>perché</i>.</b> È il simbolo della
        prima voce.</>),
      ex:<span style={{ display:"flex", alignItems:"center", gap:"0.45rem",
                        flexWrap:"wrap" }}>
            {L("a kaus", "una kaus")} <KausMark color={sageT} size={1.05} /> {L("an answer.", "una risposta.")}
          </span> },
  ]

  return (
    <div style={{ position:"relative", textAlign:"left", marginBottom:"2.7rem",
                  width:"100%", minWidth:0 }}>

      {/* ── 2 · the entry ──────────────────────────────────── */}
      {/* The heading "What the name means" is gone. The card under it opens
          with the word, its pronunciation and its part of speech, which is
          a dictionary entry announcing itself: anybody who has ever opened
          a dictionary knows what is about to happen, and a line of prose
          explaining that a definition follows is a label on a label. */}
      <motion.div {...rise(0.14)}
        style={{ position:"relative", maxWidth:780, borderRadius:20, background:SHEET,
                 border:`1.5px solid ${warmT}33`, overflow:"hidden",
                 boxShadow: darkMode ? "none" : `0 14px 38px ${warm}12` }}>

        <div aria-hidden="true" style={{ height:4, display:"flex" }}>
          <span style={{ flex:1, background:warm }} />
          <span style={{ flex:1, background:sand }} />
          <span style={{ flex:1, background:sage }} />
        </div>

        <div style={{ padding:"1.25rem 1.3rem 1.35rem" }}>
          {/* The headword carries the entry now that no heading stands over
              it, so it is set at the size a dictionary sets one, and the
              hairline under it is the line every printed entry has between
              the word and its senses. */}
          <div style={{ display:"flex", alignItems:"baseline", flexWrap:"wrap",
                        gap:"0.3rem 0.8rem", paddingLeft:"0.2rem",
                        paddingBottom:"0.95rem", marginBottom:"1.15rem",
                        borderBottom:`1px solid ${warmT}26` }}>
            <span style={{ fontFamily:SERIF, fontWeight:700, color:ink,
                           fontSize:"clamp(2.3rem,8vw,3rem)", lineHeight:1,
                           letterSpacing:"-0.035em" }}>
              kaus
            </span>
            <span style={{ fontFamily:MONO, fontSize:"clamp(0.95rem,2.9vw,1.06rem)",
                           color:warmT }}>|kaʊs|</span>
            <span style={{ fontFamily:SERIF, fontStyle:"italic", color:ink2,
                           fontSize:"clamp(1rem,3vw,1.12rem)" }}>{L("noun", "sostantivo")}</span>
          </div>

          {/* Three senses, set the way a dictionary sets senses: a numeral
              in the margin, a hanging indent, the definition, then the
              example in italic under a turned comma.

              They were three tinted boxes with an icon in a rounded tile,
              which is the house style for a CARD and the wrong one here:
              boxed, the three read as three separate things to be dealt
              with rather than as three senses of one word, and the card
              they sit inside was already the object. Unboxed, the entry is
              one column of type and the colour is spent where it carries
              meaning, on the numeral, the mark and the example. */}
          {/* IT WAS SET TOO SMALL TO BE AN ENTRY. Simone, on the card:
              all this little writing, you can present it far better. He is
              right. A dictionary entry is the one thing on this page whose
              whole job is to be READ slowly, and it was the quietest block
              on the screen: the sense in black at 1.5rem and then two
              greyed lines under it at barely more than caption size. The
              sense now takes its own colour, the definition is body size in
              full ink, and the example sits on a tinted plaque instead of
              hanging off a turned comma. */}
          <div style={{ display:"grid", gap:"1.9rem" }}>
            {SENSES.map((x, i) => (
              <div key={i} style={{ display:"flex", gap:"1rem", alignItems:"flex-start",
                                    position:"relative" }}>
                {/* THE MARGIN BECOMES A SPINE.
                    The three senses were a column of type with a small
                    coloured numeral beside each, which reads as a list that
                    happens to be numbered. A medallion per sense, in that
                    sense's colour, with the mark under it and a hairline
                    running from one medallion to the next, makes the entry a
                    structure you can see before you read it: three stations
                    on one thread, which is exactly what the three senses of
                    this word are. */}
                {i < SENSES.length - 1 && (
                  <span aria-hidden="true" style={{ position:"absolute", left:21, top:52,
                    bottom:-26, width:2, borderRadius:2,
                    background:`linear-gradient(180deg, ${x.col}4d, ${SENSES[i + 1].col}4d)` }}/>
                )}
                <div style={{ flexShrink:0, width:44, display:"flex", flexDirection:"column",
                              alignItems:"center", gap:"0.42rem" }}>
                  <span style={{ width:44, height:44, borderRadius:"50%",
                    display:"grid", placeItems:"center", flexShrink:0,
                    background: darkMode ? `${x.col}26` : `${x.col}16`,
                    border:`1.5px solid ${x.col}59`,
                    boxShadow: darkMode ? "none" : `0 4px 14px ${x.col}1f` }}>
                    <span style={{ fontFamily:SERIF, fontWeight:700, color:textSafe(x.col, darkMode),
                                   fontSize:"1.5rem", lineHeight:1 }}>{i + 1}</span>
                  </span>
                  <span style={{ display:"grid", placeItems:"center", opacity:0.95 }}>
                    {x.glyph}
                  </span>
                </div>
                <div style={{ minWidth:0, flex:1 }}>
                  <div style={{ fontFamily:SERIF, fontWeight:800,
                                color:textSafe(x.col, darkMode),
                                letterSpacing:"-0.024em", lineHeight:1.16,
                                fontSize:"clamp(1.42rem,4.8vw,1.8rem)" }}>
                    {x.head}
                  </div>
                  {/* The definition in the same face as the headword and the
                      example. A dictionary entry set half in a serif and
                      half in the interface sans reads as a quotation of a
                      dictionary rather than as one. */}
                  <div style={{ fontFamily:SERIF, fontSize:"clamp(1.14rem,3.5vw,1.28rem)",
                                color:ink, lineHeight:1.55, marginTop:"0.38rem" }}>
                    {x.gloss}
                  </div>
                  {/* The example, marked the way a dictionary marks one. */}
                  <div style={{ display:"inline-flex", gap:"0.6rem", alignItems:"flex-start",
                                marginTop:"0.7rem", padding:"0.5rem 0.9rem 0.55rem",
                                borderRadius:12, borderLeft:`3px solid ${x.col}`,
                                background: darkMode ? `${x.col}1c` : `${x.col}12` }}>
                    <div style={{ fontFamily:SERIF, fontStyle:"italic", fontWeight:700,
                                  color:textSafe(x.col, darkMode), lineHeight:1.35,
                                  fontSize:"clamp(1.1rem,3.4vw,1.24rem)" }}>
                      {x.ex}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </motion.div>

      {/* ── 4 · the consequence ─────────────────────────────── */}
      <motion.div {...rise(0.34)}
        style={{ position:"relative", maxWidth:780, overflow:"hidden", marginTop:"1.4rem",
                 padding:"1.35rem 1.6rem 1.4rem 1.5rem",
                 borderRadius:"0 20px 20px 0", borderLeft:`4px solid ${sage}`,
                 background: darkMode
                   ? `linear-gradient(130deg, ${sage}1e, ${warm}12 55%, transparent)`
                   : `linear-gradient(130deg, ${sage}16, ${warm}0d 55%, transparent)` }}>
        <div style={{ display:"flex", gap:"0.85rem", alignItems:"flex-start" }}>
          <KausMark color={sageT} size={1.35} style={{ marginTop:"0.42rem" }} />
          <div style={{ fontFamily:SERIF, fontWeight:700, color:ink,
                        fontSize:"clamp(1.34rem,4.5vw,1.76rem)", lineHeight:1.34,
                        letterSpacing:"-0.016em" }}>
            {L(<>From here you stop asking{" "}
            <span style={{ color:warmT, fontWeight:800 }}>what you got
            wrong</span>. You start asking{" "}
            <span style={{ color:sageT, fontWeight:800 }}>what the kaus
            was</span>.</>, <>Da qui smetti di chiederti{" "}
            <span style={{ color:warmT, fontWeight:800 }}>cosa hai
            sbagliato</span>. Inizi a chiederti{" "}
            <span style={{ color:sageT, fontWeight:800 }}>qual era la
            kaus</span>.</>)}
          </div>
        </div>
      </motion.div>
    </div>
  )
}

// The page ends on a quiet ownership line rather than a navigation block.
// There is nowhere else to go from the bottom of the landing page, so the
// only thing worth saying there is who the work belongs to. The mark is the
// same geometry as the one beside the name at the top, at the smallest size
// it still reads at, and the rule above it is a hairline so the line closes
// the page without competing with the feedback card it follows.
// ── Underline ────────────────────────────────────────────────────────────────
// One stroke, drawn under whatever it is placed inside. The path is deliberately
// uneven: a straight rule reads as a border and gets ignored, while a line with
// a hand in it reads as somebody having marked the page. Sized in em so it
// follows the type it underlines and never needs a second number when the
// heading is re-tuned, and aria-hidden because it says nothing a reader of the
// sentence does not already have.
// ── TrackRule ────────────────────────────────────────────────────────────
// The claim of this page is that a mathematician trains like an athlete, and
// for three versions it was typeset: an italic in the accent colour, then a
// drawn stroke, then a highlighter swipe. All three are ways of saying "this
// sentence matters" and none of them says anything about the claim itself.
//
// This is the claim, drawn. Two lane lines with the dashes between them, a
// finish line at the right, and somebody covering the distance once as the
// page arrives and settling on the line. It is the same metaphor as the
// hurdle track further down the column, cut to the width of a sentence, so
// the heading is the only one on the page that illustrates itself.
function TrackRule({ warm, sage, sand, dark }) {
  const reduce = typeof window !== "undefined" && window.matchMedia
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  const W = 300, H = 18
  const lane = dark ? "#8b8070" : "#b3a894"
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true"
      style={{ position:"absolute", left:"0.02em", right:"-0.06em", bottom:"-0.30em",
               width:"100%", height:"0.42em", overflow:"visible", pointerEvents:"none" }}>
      {/* the two lanes */}
      <line x1={0} y1={3} x2={W} y2={3} stroke={lane} strokeWidth={1.1} opacity={.55}/>
      <line x1={0} y1={15} x2={W} y2={15} stroke={lane} strokeWidth={1.1} opacity={.55}/>
      {/* the surface between them, warm at the start and sage at the line */}
      <defs>
        <linearGradient id="kaus-track" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={warm} stopOpacity={dark ? .5 : .42}/>
          <stop offset="58%" stopColor={sand} stopOpacity={dark ? .44 : .36}/>
          <stop offset="100%" stopColor={sage} stopOpacity={dark ? .5 : .42}/>
        </linearGradient>
      </defs>
      <rect x={0} y={3} width={W} height={12} fill="url(#kaus-track)"/>
      <line x1={0} y1={9} x2={W} y2={9} stroke="#ffffff" strokeWidth={1.4}
            strokeDasharray="7 9" opacity={dark ? .22 : .7}/>
      {/* the finish: a post and a small flag on it */}
      <line x1={W - 3} y1={-9} x2={W - 3} y2={17} stroke={sage} strokeWidth={2.2}
            strokeLinecap="round"/>
      <path d={`M ${W - 2} -9 L ${W + 13} -5.4 L ${W - 2} -1.8 Z`} fill={sage} opacity={.92}/>
      {/* and the runner, once */}
      <motion.circle cy={9} r={5} fill={warm} stroke={dark ? "#1a1814" : "#faf7f2"}
        strokeWidth={1.8}
        initial={reduce ? { cx: W - 8 } : { cx: 5, opacity: 0 }}
        animate={reduce ? { cx: W - 8 } : { cx: [5, W - 8], opacity: [0, 1, 1] }}
        transition={reduce ? undefined
          : { duration: 1.25, delay: 0.55, ease: [0.3, 0.75, 0.4, 1], times: [0, 0.12, 1] }}/>
    </svg>
  )
}

// ── Marker ───────────────────────────────────────────────────────────────
// The claim of the whole page used to be an italic in the accent colour with
// a drawn stroke under it, which is the quietest way there is to emphasise
// something: a reader's eye passes over an underline. This is the other
// move, the one somebody actually makes in a book, a swipe of highlighter
// behind the words. It is drawn ON MOUNT, left to right, at the speed of a
// hand, so the page arrives marking its own sentence.
//
// The words stay in full ink on top of it rather than turning accent
// coloured: ink on a pale wash of the accent is both stronger to look at
// and far better to read than accent-coloured type on paper.
function Marker({ color, dark, delay = 0.45 }) {
  const reduce = typeof window !== "undefined" && window.matchMedia
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  return (
    <motion.span aria-hidden="true"
      initial={reduce ? false : { clipPath: "inset(0 100% 0 0)" }}
      animate={reduce ? false : { clipPath: "inset(0 0% 0 0)" }}
      transition={{ duration: 0.72, delay, ease: [0.22, 0.61, 0.36, 1] }}
      style={{ position: "absolute", left: "-0.14em", right: "-0.14em",
               top: "0.12em", bottom: "0.04em", zIndex: 0, pointerEvents: "none",
               transform: "rotate(-0.7deg)",
               borderRadius: "0.26em 0.5em 0.3em 0.46em",
               background: dark
                 ? `linear-gradient(100deg, ${color}3d, ${color}26 60%, ${color}33)`
                 : `linear-gradient(100deg, ${color}33, ${color}1c 60%, ${color}2e)` }}/>
  )
}

function Underline({ color, dark }) {
  const reduce = typeof window !== "undefined" && window.matchMedia
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  return (
    <svg aria-hidden="true" viewBox="0 0 200 12" preserveAspectRatio="none"
      style={{ position:"absolute", left:"-0.02em", right:"-0.02em", bottom:"-0.10em",
               width:"100%", height:"0.22em", overflow:"visible", pointerEvents:"none" }}>
      <motion.path d="M2 7.5 C 38 2.6, 74 10.4, 112 5.2 S 176 3.4, 198 6.6"
        fill="none" stroke={color} strokeWidth={4} strokeLinecap="round"
        opacity={dark ? 0.85 : 0.72}
        initial={reduce ? false : { pathLength:0 }}
        animate={reduce ? false : { pathLength:1 }}
        transition={{ duration:0.8, delay:0.5, ease:[0.22,0.61,0.36,1] }}/>
    </svg>
  )
}

// ── RecordKeeping ─────────────────────────────────────────────────
// THE SITE MADE A PROMISE ITS STORAGE COULD NOT KEEP.
//
// The training card says, in the present tense, that none of the numbers
// on it were set by the reader and that all of them are read off their
// answers. The rating underneath is an Elo that is meant to move over
// months, and the beliefs file is built to notice an idea somebody has
// been carrying since before they arrived. All of it lives in one
// browser's localStorage, which is the right arrangement for a site with
// no account and nothing to collect, and it means a cleared browser or a
// second device erases the whole history without asking.
//
// That is not a missing feature. It is the site's own claim running out
// before the reader does, and the honest repair is not an account, it is a
// copy: a plain readable file that goes out and comes back. No upload, no
// server, nothing collected, the same arrangement as before, with the one
// thing added that lets a record outlive a browser.
//
// It shows whether or not there is a record here, because the reader who
// most needs it is the one on a fresh machine with a file and nothing in
// this browser to show them a button.
// ── where this is being read, and only what the record depends on ──────────
// Two facts, both of which change what the record card has to say:
//
//   iOS, because Safari deletes script-writable storage after seven days
//   without a visit and grants persistence to no ordinary page, so on an
//   iPhone the record card is making a promise the browser will break;
//
//   installed, because a Home Screen web app is given a storage container
//   of its own and is off that clock, which turns the warning into an
//   answer.
//
// iPadOS reports itself as a Mac, so the touch count is the only way to
// tell it apart from a desktop, and that is what the second test is.
function readDevice() {
  try {
    const ua = navigator.userAgent || ""
    const iOS = /iPad|iPhone|iPod/.test(ua)
      || (navigator.platform === "MacIntel" && (navigator.maxTouchPoints || 0) > 1)
    const installed = (window.matchMedia
        && window.matchMedia("(display-mode: standalone)").matches)
      || navigator.standalone === true
    return { iOS, installed }
  } catch { return { iOS: false, installed: false } }
}

// ── The record, as the page's last section ───────────────────────────────────
// A rule, a name and one line of what this is for, then the card itself.
// Everything above it on this page is an argument; this is the only practical
// note the site has to make, so it is marked as one rather than dressed as
// another card in the run.
function RecordSection({ ink, ink2, bdr, card, warm, sand, sage, darkMode }) {
  const sandT = textSafe(sand, darkMode)
  return (
    <section aria-label={tr("Your record", "Il tuo registro")} style={{ marginTop:"2.6rem" }}>
      <div style={{ display:"flex", alignItems:"center", gap:"0.9rem",
                    marginBottom:"1.1rem" }}>
        <span style={{ height:1, flex:"0 0 34px", background:bdr }}/>
        {/* MEASURED AT 320px: the label is 27 characters of mono at 0.18em
            tracking, about 291 units, and with the 34px rule, the gaps and
            the page's own padding that is 386 against a 320 screen. Held on
            one line it pushed the whole document 29px wider than the window.
            It wraps instead, which costs one line on the narrowest phones
            and nothing anywhere else. */}
        <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.86rem)", fontWeight:800,
                       letterSpacing:"0.16em", textTransform:"uppercase", color:sandT,
                       lineHeight:1.5 }}>
          {L("Moving to another machine", "Passare a un altro dispositivo")}
        </span>
        <span style={{ height:1, flex:1, background:bdr }}/>
      </div>
      {/* THE LEAD THAT STOOD HERE IS INSIDE THE CARD NOW. Simone: one
          block. It was the same point twice over, once above the card and
          once inside it: the record stays in this browser, and there is no
          account, and therefore it is a file. Three sentences carry all of
          it. */}
      <RecordKeeping ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm}
        sage={sage} darkMode={darkMode}/>
    </section>
  )
}

function RecordKeeping({ ink, ink2, bdr, card, warm, sage, darkMode }) {
  const [device] = useState(readDevice)
  const warmT = textSafe(warm, darkMode)
  const sageT = textSafe(sage, darkMode)
  const fileRef = useRef(null)
  const [note, setNote] = useState(null)       // {kind, text}
  const [pending, setPending] = useState(null) // a parsed record waiting on a yes
  // WHETHER THE BROWSER IS ACTUALLY KEEPING ANY OF IT. Two different
  // things, and the card only ever says the one that is true: a write that
  // has just failed, which is urgent and has a remedy one button away, or a
  // browser that has made no promise about storage while the reader has
  // never taken a copy. When neither holds, this says nothing at all.
  const [measureOff, setMeasureOff] = useState(() => measurementOff())
  const [health, setHealth] = useState(() => ({
    trouble: storageTrouble(), persisted: persistedNow(), saved: recordSavedAt(),
    savedDays: daysSinceSaved(),
  }))
  useEffect(() => {
    let alive = true
    const read = () => { if (alive) setHealth({ trouble: storageTrouble(), persisted: persistedNow(),
      saved: recordSavedAt(), savedDays: daysSinceSaved() }) }
    const off = onStorageChange(read)
    readPersisted().then(read).catch(() => {})
    return () => { alive = false; off() }
  }, [])
  // WHAT IS ACTUALLY AT STAKE, NOT HOW MANY KEYS THERE ARE. Counting
  // localStorage keys told a reader on a fresh browser that there were
  // "2 pieces here already" and to save them first, when both of them
  // were an empty default the app had just written on load. What a reader
  // would mourn is a rating and a chapter they have been inside, so that
  // is what is counted and that is what the question names.
  const mine = (() => {
    try {
      const rated = Object.keys(getAllSkills()).length
      const prog = getProgress() || {}
      const seen = prog.modules ? Object.keys(prog.modules).length : 0
      return { rated, seen, any: rated > 0 || seen > 0 }
    } catch { return { rated:0, seen:0, any:false } }
  })()

  function onSave() {
    setPending(null)
    setNote(saveRecord()
      ? { kind:"good", text:tr("Saved to your downloads. Open it if you like, it is plain text.", "Salvato nei download. Aprilo pure, è testo semplice.") }
      : { kind:"bad", text:tr("This browser would not write the file. There may be nothing here to save yet.", "Questo browser non ha voluto scrivere il file. Forse qui non c'è ancora niente da salvare.") })
  }

  function onPick(e) {
    const f = e.target.files && e.target.files[0]
    e.target.value = ""
    if (!f) return
    const r = new FileReader()
    r.onerror = () => setNote({ kind:"bad", text:tr("That file could not be read.", "Quel file non si è potuto leggere.") })
    r.onload = () => {
      const got = readRecord(r.result)
      if (!got.ok) { setPending(null); setNote({ kind:"bad", text:L(got.why, WHY_IT[got.why]) }); return }
      setNote(null)
      setPending(got)
    }
    r.readAsText(f)
  }

  function confirmLoad() {
    const ok = writeRecord(pending.keys)
    setPending(null)
    if (!ok) { setNote({ kind:"bad", text:tr("This browser would not store the record.", "Questo browser non ha voluto conservare il registro.") }); return }
    setNote({ kind:"good", text:tr("Put back. Reloading so the whole site reads it.", "Rimesso a posto. Ricarico, così tutto il sito lo legge.") })
    setTimeout(() => { try { window.location.reload() } catch {} }, 900)
  }

  const btn = (tone) => ({
    fontFamily:"'Fraunces',serif", fontSize:"1.06rem", fontWeight:700,
    padding:"0.8rem 1.4rem", borderRadius:12, cursor:"pointer", minHeight:52,
    border:`2px solid ${tone === "warm" ? warm : bdr}`,
    background: tone === "warm" ? (darkMode ? `${warm}22` : `${warm}10`) : "transparent",
    color: tone === "warm" ? warmT : ink,
  })

  return (
    <motion.div data-kaus-record initial={{ opacity:0, y:16 }} whileInView={{ opacity:1, y:0 }}
      viewport={{ once:true, amount:0.2 }} transition={{ duration:0.5 }}
      style={{ background:card, border:`1px solid ${bdr}`, borderRadius:22,
               padding:"clamp(1.4rem, 4.5vw, 2.1rem) clamp(1.2rem, 4.5vw, 2.2rem)",
               marginBottom:"1.6rem" }}>

      {/* THE CARD'S OWN EYEBROW AND HEADING ARE GONE. The section this now
          sits in carries the name and the one line of context, so the card
          was announcing itself twice before two buttons. What is left is the
          reason it is a file at all. */}


      <div style={{ fontSize:"1.12rem", color:ink2, lineHeight:1.7, maxWidth:"62ch",
                    marginBottom:"1.1rem" }}>
        {/* ONE LINE. It was a warning and a plea, then a warning turned on
            its head, and both times it was a paragraph. Simone, on the
            second: I still do not like it presented this way. A card whose
            whole content is two buttons does not need six lines of prose in
            front of them, and the fact underneath is small: there is no
            account, so the record is a file, so you can carry it. The
            genuine failure message below is kept, because a browser that is
            refusing to write right now is not a worry about the future. */}
        {/* THE WHOLE THING, IN THREE SENTENCES: where the record lives, why
            nobody here can hand it back, and what to do about it. It used to
            be a paragraph above the card and another inside it, which said
            the same fact twice before anybody reached a button. */}
        {L(<>Everything you have done here stays in this browser, so coming back to the same
        machine needs nothing.{" "}
        {MEASURING
          ? <>There is no account either, and no answer of yours and no number of yours ever
              leaves this browser</>
          : <>There is no account either, so nothing of yours is on anybody’s server</>}, which
        means nobody here could hand your record back to you. That is why it is a{" "}
        <span style={{ color:ink, fontWeight:600 }}>file you own</span>: write it out, carry it
        across, and the training picks up where it was.</>,
        <>Tutto quello che hai fatto qui resta in questo browser, quindi per tornare sullo
        stesso dispositivo non serve niente.{" "}
        {MEASURING
          ? <>Non c'è nemmeno un account, e nessuna tua risposta e nessun tuo numero lascia mai
              questo browser</>
          : <>Non c'è nemmeno un account, quindi niente di tuo sta sul server di qualcuno</>}, e
        questo vuol dire che nessuno qui potrebbe restituirti il tuo registro. Per questo è un{" "}
        <span style={{ color:ink, fontWeight:600 }}>file che tieni tu</span>: lo salvi, lo porti
        con te, e l'allenamento riprende da dove era.</>)}
      </div>

      {/* ── THE ONE BROWSER WHERE THE CARD ABOVE IS NOT ENOUGH ───────────
          Everything else on this card is true everywhere. This is not:
          Safari clears what a site has stored after seven days without a
          visit, grants persistence to no ordinary page however politely it
          asks, and every browser on an iPhone is Safari underneath. A
          reader who trains here for a month and then goes away for a
          fortnight comes back to nothing, and nothing on this page had
          ever told them.
          It is written as an answer rather than as a warning, because
          there is one: the Home Screen app has a storage container of its
          own and is not on that clock. The catch is real and goes with it,
          not under it: the app opens with an empty record, because Safari's
          storage does not travel into it. Saying that here is cheaper than
          a reader finding out by losing a month twice. */}
      {device.iOS && !device.installed && (
        <div style={{ marginBottom:"1.1rem", borderLeft:`4px solid ${sageT}`,
                      paddingLeft:"1rem", fontSize:"1.1rem", color:ink2, lineHeight:1.7,
                      maxWidth:"62ch" }}>
          {/* "after seven days away" was close enough to be wrong. WebKit's
              own wording is "after seven days of Safari use without user
              interaction on the site": the counter runs on days the reader
              USES SAFARI, so a fortnight with the phone in a drawer costs
              nothing and a fortnight of ordinary browsing costs everything.
              The difference decides whether a reader believes the line. */}
          {L(<><strong style={{ color:ink }}>On an iPhone, Safari empties this after seven days
          of browsing without coming back here</strong>, whatever a site asks. The Home Screen app is given a store of its
          own and is off that clock: share button, then{" "}
          <span style={{ color:ink, fontWeight:600 }}>Add to Home Screen</span>.
          <div style={{ marginTop:"0.5rem" }}>
            It opens empty, though, because Safari’s copy does not travel into it. Trained
            here already? Take the copy first, and bring it back inside the app.
          </div></>,
          <><strong style={{ color:ink }}>Su iPhone, Safari svuota tutto questo dopo sette giorni
          di navigazione senza tornare qui</strong>, qualunque cosa chieda il sito. L'app nella schermata Home ha uno spazio
          suo e non segue quell'orologio: tasto condividi, poi{" "}
          <span style={{ color:ink, fontWeight:600 }}>Aggiungi alla schermata Home</span>.
          <div style={{ marginTop:"0.5rem" }}>
            Però si apre vuota, perché la copia di Safari non ci entra da sola. Ti sei già
            allenato qui? Prima salva la copia, poi riportala dentro l'app.
          </div></>)}
        </div>
      )}

      {/* And once they are inside it, the same two facts, the other way up. */}
      {device.iOS && device.installed && (
        <div style={{ marginBottom:"1.1rem", borderLeft:`4px solid ${sageT}`,
                      paddingLeft:"1rem", fontSize:"1.1rem", color:ink2, lineHeight:1.7,
                      maxWidth:"62ch" }}>
          {L("You are reading this in the Home Screen app, which keeps a store of its own and is not cleared after a week away the way Safari is. The copy below is still the only way to a second machine.",
             "Stai leggendo dall'app nella schermata Home, che ha uno spazio suo e non viene svuotata dopo una settimana di assenza come Safari. La copia qui sotto resta l'unico modo per passare a un secondo dispositivo.")}
        </div>
      )}

      {health.trouble && (
        <div style={{ marginBottom:"1.1rem", borderLeft:`4px solid ${warmT}`, paddingLeft:"1rem",
                      fontSize:"1.12rem", color:ink, lineHeight:1.7, maxWidth:"62ch" }}>
          {L(<><strong>This browser is refusing to save {health.trouble.key}.</strong> It happens in a
          private window, and it happens when a browser has run out of room. Answers you give
          now are being graded and then forgotten, so take a copy while the page is still open
          and put it back somewhere that will keep it.</>,
          <><strong>Questo browser si rifiuta di salvare {health.trouble.key}.</strong> Succede in una
          finestra privata, e succede quando il browser ha finito lo spazio. Le risposte che dai
          adesso vengono valutate e poi dimenticate, quindi salva una copia finché la pagina è
          aperta e riportala in un posto che la tenga.</>)}
        </div>
      )}

      {/* A copy that is months old is a copy of somebody else's record. The
          line appears only once the copy is a fortnight behind, says the
          number rather than a judgement, and goes away the moment a new one
          is written. */}
      {!health.trouble && health.saved && health.savedDays != null && health.savedDays >= 14 && mine.any && (
        <div style={{ marginBottom:"1.1rem", fontSize:"1.08rem", color:ink2, lineHeight:1.7,
                      maxWidth:"62ch" }}>
          {L(<>Your last copy was written {health.savedDays} days ago, and you have answered
          questions since. The one below would be up to date.</>,
             <>La tua ultima copia è di {health.savedDays} giorni fa, e da allora hai risposto ad
          altre domande. Quella qui sotto sarebbe aggiornata.</>)}
        </div>
      )}

      {/* A LINE ABOUT WHAT MIGHT HAPPEN IS NOT WORTH THE FRIGHT IT CAUSES.
          This said that the browser had not promised to keep the record,
          that most of them clear storage they decide is idle, and that the
          copy below was the only version nothing could reclaim. All true,
          all about a future, and all of it arriving unprompted under a
          heading about the reader's own training. The failure that is
          actually happening is still reported, directly above this. */}

      <div style={{ display:"flex", gap:"0.6rem", flexWrap:"wrap" }}>
        {/* The labels follow the framing above. "Save a copy of my record"
            is what you press when you are afraid of losing something;
            these are what you press when you are going somewhere. */}
        <button type="button" onClick={onSave} style={btn("warm")}>
          {L("Take my record with me", "Porta con me il mio registro")}
        </button>
        <button type="button" onClick={() => fileRef.current && fileRef.current.click()}
          style={btn("plain")}>
          {L("Bring one back", "Riportane uno")}
        </button>
        {/* The input is the thing a reader presses, dressed as the button
            above it, because a bare file field is the one control on this
            page that would look like somebody else's website. */}
        <input ref={fileRef} type="file" accept="application/json,.json"
          onChange={onPick} style={{ display:"none" }}
          aria-label={L("Choose a Kaus record file to put back", "Scegli un file di registro Kaus da riportare")}/>
      </div>

      {MEASURING && (
        <div style={{ marginTop:"1.6rem", paddingTop:"1.2rem", borderTop:`1px solid ${bdr}` }}>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.8rem)", fontWeight:800,
                        letterSpacing:"0.18em", textTransform:"uppercase", color:ink2,
                        marginBottom:"0.6rem" }}>
            {L("What is counted", "Cosa viene contato")}
          </div>
          <div style={{ fontSize:"1.08rem", color:ink2, lineHeight:1.7, maxWidth:"62ch",
                        marginBottom:"0.8rem" }}>
            {tr(<>{EVENT_COUNT_WORD.charAt(0).toUpperCase() + EVENT_COUNT_WORD.slice(1)} things, and
            this is all of them. A row carries which one happened and when, a chapter number
            where there is one, and at the end of a run one of four words for how it went.
            Nothing else about what you did on a screen. No name, no account, no identifier of
            any kind, so two visits by you are two unrelated rows and neither of them is you. Your answers, your ratings
            and your beliefs are not among them and never leave this browser. What any site
            with a counter can still see is the request itself, which carries an address and
            a browser name the same way opening any page does.
          </>, <>{EVENT_COUNT_WORD_IT.charAt(0).toUpperCase() + EVENT_COUNT_WORD_IT.slice(1)} cose, e sono tutte qui. Una riga dice quale è successa e quando, il numero del capitolo se c'è, e alla fine di un giro una di quattro parole su com'è andato. Nient'altro di quello che hai fatto su una schermata. Nessun nome, nessun account, nessun identificativo di alcun tipo, quindi due tue visite sono due righe senza legame e nessuna delle due sei tu. Le tue risposte, i tuoi rating e le tue convinzioni non ci sono e non lasciano mai questo browser. Quello che qualsiasi sito con un contatore può comunque vedere è la richiesta stessa, che porta con sé un indirizzo e il nome di un browser, come quando apri una pagina qualsiasi.</>)}</div>
          <ul style={{ margin:"0 0 0.9rem", paddingLeft:"1.1rem", fontSize:"1.04rem",
                       color:ink2, lineHeight:1.65 }}>
            {Object.keys(EVENTS).map(k => <li key={k}>{L(EVENTS[k], EVENTS_IT[k])}</li>)}
          </ul>
          <button type="button" style={{ ...btn("plain"), fontSize:"1rem", padding:"0.6rem 1.1rem",
                                         minHeight:44 }}
            onClick={() => { setMeasurementOff(!measureOff); setMeasureOff(!measureOff) }}>
            {measureOff ? L("Counting is off. Turn it back on", "Il conteggio è spento. Riaccendilo") : L("Do not count my visits", "Non contare le mie visite")}
          </button>
        </div>
      )}

      {pending && (
        <div style={{ marginTop:"1rem", borderLeft:`4px solid ${warm}`, paddingLeft:"1rem" }}>
          <div style={{ fontSize:"1.1rem", color:ink, lineHeight:1.65, marginBottom:"0.7rem" }}>
            {/* What the file holds, said the way a reader holds it: skills
                with a rating on them and chapters that have been opened.
                "Three pieces of a record" is a count of storage keys and
                tells nobody whether their own months are in there. */}
            {L(<>That file holds{" "}
            {pending.rated > 0
              ? <><strong>{pending.rated}</strong> rated {pending.rated === 1 ? "skill" : "skills"}</>
              : <><strong>{pending.count}</strong> {pending.count === 1 ? "piece" : "pieces"} of a record</>}
            {pending.seen > 0 && <> and {pending.seen} {pending.seen === 1 ? "chapter" : "chapters"} opened</>}
            {pending.savedAt ? <>, saved on {String(pending.savedAt).slice(0, 10)}</> : null}.
            {mine.rated > 0
              ? <> Putting it back replaces what is in this browser now, including ratings for{" "}
                  <strong>{mine.rated}</strong> {mine.rated === 1 ? "skill" : "skills"}. Save a
                  copy of those first if you want to keep them.</>
              : mine.seen > 0
                ? <> Putting it back replaces what is in this browser now, including the chapters
                    you have opened here.</>
                : <> There is nothing of yours in this browser yet, so nothing is lost.</>}</>,
            <>Quel file contiene{" "}
            {pending.rated > 0
              ? <><strong>{pending.rated}</strong> {pending.rated === 1 ? "abilità valutata" : "abilità valutate"}</>
              : <><strong>{pending.count}</strong> {pending.count === 1 ? "pezzo" : "pezzi"} di un registro</>}
            {pending.seen > 0 && <> e {pending.seen} {pending.seen === 1 ? "capitolo aperto" : "capitoli aperti"}</>}
            {pending.savedAt ? <>, salvato il {String(pending.savedAt).slice(0, 10).split("-").reverse().join("/")}</> : null}.
            {mine.rated > 0
              ? <> Rimetterlo sostituisce quello che c'è adesso in questo browser, compresi i rating di{" "}
                  <strong>{mine.rated}</strong> {mine.rated === 1 ? "abilità" : "abilità"}. Se vuoi
                  tenerli, salvane prima una copia.</>
              : mine.seen > 0
                ? <> Rimetterlo sostituisce quello che c'è adesso in questo browser, compresi i
                    capitoli che hai aperto qui.</>
                : <> In questo browser non c'è ancora niente di tuo, quindi non perdi niente.</>}</>)}
          </div>
          <div style={{ display:"flex", gap:"0.6rem", flexWrap:"wrap" }}>
            <button type="button" onClick={confirmLoad} style={btn("warm")}>
              {mine.any ? L("Replace it with this one", "Sostituiscilo con questo") : L("Put it back", "Rimettilo")}
            </button>
            <button type="button" onClick={() => setPending(null)} style={btn("plain")}>
              {L("Leave it as it is", "Lascialo com'è")}
            </button>
          </div>
        </div>
      )}

      {note && (
        <div style={{ marginTop:"0.9rem", fontSize:"1.06rem", lineHeight:1.6,
                      color: note.kind === "good" ? sageT : warmT }}>
          {note.text}
        </div>
      )}
    </motion.div>
  )
}

// ── the opening, and where its door went ────────────────────────────────────────
// THE OPENING ESSAY HAD NO DOOR, AND NOT EVEN ITS AUTHOR COULD FIND IT.
//
// THE WAY BACK TO THE OPENING IS A LINE IN THE FOOTER NOW, NOT A CARD.
//
// There was a whole panel here offering the opening essay again: its first
// sentence set the way the essay sets it, the reading time, and a filled
// button. It was built because the essay had become unreachable from inside
// the app, which was a real problem and is still worth solving. What it got
// wrong is who it was solving it for. Simone: there is no sense in offering
// the reader the opening again, it is made for somebody who has just arrived
// for the first time. A panel at the foot of the home page is an offer, and
// offering a returning reader three thousand words they have already been
// persuaded by is the toll gate the essay was moved out of the way to avoid.
// The door stays, in the one place a door can stand without asking anybody
// to walk through it: the footer, beside the copyright, at the size the
// copyright is set in. See PageFooter.

// ── PartRail ────────────────────────────────────────────────────────────────
// THE PAGE'S SPINE: ONE INTRODUCTION IN THE FLOW, ONE SIDE RAIL AFTERWARDS.
//
// The history matters because five attempts failed for five different
// reasons. Four tall tiles under the hero read as a thing of their own,
// pushed away from the page. A numbered heading at the start of each part
// was a gate across a page that is supposed to run. A bare strip of four
// names solved both and lost the one thing the tiles had, which is that it
// said what each part HOLDS. A strip that explained itself in the flow and
// then docked to the top of the window as four pills fixed that, and the
// pills themselves were the next thing to go: Simone, looking at the docked
// row, "these are very ugly like this, maybe a side bar would be far more
// comfortable and far better looking for the whole project".
//
// He is right, and the reason is structural rather than cosmetic. A bar
// across the top of the window is in the reading path: it takes a band of
// height off every screen of a page that is nothing but reading, and it
// sits exactly where the eye starts a line. A column at the left edge is
// beside the reading path. It costs no height at all, it can stay up the
// whole way down without ever being in front of anything, and a column is
// the shape a table of contents has wanted to be since books had them.
//
// The fifth failure was the first version of that column: four numerals
// with the names and their lines flying out beside them on hover. Simone:
// "it is very uncomfortable and annoying to have to read all the
// descriptions every time, they are useless because they are already
// there; rather than this, improve what each section is CALLED and use its
// name instead of only a number". Both halves of that are right. The lines
// are written out in full in the introduction, forty pixels further up the
// same page, so the fly-out was the page explaining itself twice; and a
// numeral is a label you have to translate, every single time, from a
// legend you have to open to read. The name IS the label.
//
// So there are two objects now, each doing one job.
//
// The INTRODUCTION is in the flow, once, under the hero, and it is the only
// place the four parts are explained. Four doors, each in its own colour,
// each with the line that says what is behind it.
//
// The SIDE RAIL takes over the moment the introduction has scrolled past:
// four names down the left edge, the one you are reading lit. Nothing to
// hover, nothing to open, nothing to read twice.
//
// Its width and its position are COMPUTED from the window rather than
// chosen at a breakpoint, because what it needs is the empty margin beside
// a 1180 pixel measure, and that margin is a number the window already
// has. Below about 1360 pixels there is no margin worth the name, and down
// there the docked strip at the top is still the right answer, because a
// phone has no margin to put a column in at all.
//
// `sandT` is a prop and not a local: the eyebrow is drawn in it, and a
// colour used as TEXT has to be the deepened one. esbuild does not catch an
// identifier that is simply not there, so this arrived as a blank page and
// a root boundary saying "sandT is not defined". Measured the hard way.
// TWO JOBS, AND SINCE THE SPLIT EACH PAGE WANTS ONE OF THEM.
// The front page shows the four DOORS, which now lead out of it: into the
// training ground, the match, the skills page, and the writing further down
// the same page. The training ground shows the NAVIGATION, a rail on a wide
// screen and a docked strip on a phone, over its own few parts. `doors` and
// `nav` say which; `onPart` lets a door go somewhere other than an anchor,
// and a part with its own `onClick` does the same in the strip.
function PartRail({ parts, ink, bdr, card, warmT, sageT, sandT, darkMode,
                    doors = true, nav = true, onPart = null }) {
  const [active, setActive] = useState(parts[0]?.id)
  const [past, setPast] = useState(false)
  const [rail, setRail] = useState({ show:false, w:0, left:0 })
  // THE RAIL IS IN THE ORDER THE PAGE IS IN, WHICH IS NOT ALWAYS THIS ORDER.
  // Under 700px index.css sorts the written halves after the catalogue, so
  // the four parts run down a phone as Training, The match, Your mind, The
  // kaus. The strip kept the list order and the lit pill therefore went
  // second, third, FIRST, fourth as the reader scrolled: a bar that says
  // where you are, jumping backwards. Measured ids, so a desktop, where the
  // two orders agree, is unchanged by construction.
  const [order, setOrder] = useState(null)
  const ref = useRef(null)

  // THE RAIL IS MEASURED, NOT BROKEN AT A POINT.
  // The page is a 1180 pixel measure centred in the window with two rem of
  // padding inside it, so the first pixel of text is at half of whatever
  // the window has over 1180, plus thirty-two. The rail takes what is left
  // of that, up to 152 pixels, and stops existing when what is left is
  // under a hundred, which is the width at which the shortest of the four
  // names stops fitting on one line.
  useEffect(() => {
    const read = () => {
      const textLeft = Math.max(0, (window.innerWidth - 1180) / 2) + 32
      const right = textLeft - 10
      const w = Math.min(152, right - 10)
      const next = { show: w >= 100, w, left: Math.max(8, right - w) }
      setRail(r => (r.show === next.show && r.w === next.w && r.left === next.left) ? r : next)
    }
    read()
    window.addEventListener("resize", read)
    return () => window.removeEventListener("resize", read)
  }, [])

  useEffect(() => {
    let frame = 0
    const read = () => {
      frame = 0
      // The part whose top has most recently passed the reading line. The
      // line is a hundred and forty pixels down rather than at the very top
      // so a part counts as entered when its first content is on screen,
      // not when its anchor grazes the edge.
      // THE FOUR PARTS ARE NOT IN THIS ORDER ON A PHONE. This read used to
      // take the last part in PARTS whose top had passed the line, which is
      // the same thing as "the furthest one down the page" only while the
      // page order and the list order agree. Under 700px they do not: the
      // catalogue comes first and the two written halves sort after it, so
      // a reader inside "Your mind" at eight and a half thousand pixels lit
      // "The match", which is a thousand pixels above them. Furthest down
      // the page, measured, in both layouts.
      const line = window.scrollY + 140
      let now = null, best = -Infinity, firstId = null, firstTop = Infinity
      const seen = []
      for (const p of parts) {
        const el = document.getElementById(p.id)
        if (!el) continue
        const top = el.getBoundingClientRect().top + window.scrollY
        seen.push([p.id, top])
        if (top < firstTop) { firstTop = top; firstId = p.id }
        if (top <= line && top >= best) { best = top; now = p.id }
      }
      // Only once all four have been found, so a half-mounted page never
      // reorders the bar, and only when the answer is different from the
      // one already on screen.
      if (seen.length === parts.length) {
        const sorted = seen.slice().sort((a, b) => a[1] - b[1]).map(x => x[0])
        setOrder(o => (o && o.length === sorted.length && o.every((v, i) => v === sorted[i])) ? o : sorted)
      }
      // Above all four of them: the one that opens the page, whichever that
      // is at this width, and not whichever the list happens to name first.
      if (!now) now = firstId || parts[0]?.id
      setActive(a => (a === now ? a : now))
      // READ OFF THE ELEMENT, NOT GUESSED FROM A SCROLL NUMBER. The
      // sentinel sits at the foot of the introduction, and the hero above
      // it changes height with the viewport and with whether the reader has
      // a record, so there is no number to compare against.
      // THE RAIL USED TO WAIT FOR THE WHOLE INTRODUCTION TO GO BY.
      // The sentinel sits at the foot of the opening, which on a phone is
      // about four thousand pixels down, so a reader arriving at the top had
      // no way to anything until they had scrolled past the argument. Simone
      // wanted the bar there from the start. It still cannot be drawn OVER
      // the untouched hero, which is the first impression and the best thing
      // on the page, so it arrives on the first flick instead: eighty pixels
      // of scroll, which is the gesture that says "I am moving", and from
      // then on every part of this page is one tap away.
      const t = ref.current ? ref.current.getBoundingClientRect().top : 1
      const on = t <= 0 || window.scrollY > 80
      setPast(v => (v === on ? v : on))
    }
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(read) }
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll)
    read()
    return () => {
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [parts])

  const go = id => document.getElementById(id)?.scrollIntoView({ behavior:glide() })
  // What both the rail and the strip draw: the four parts, top of the page
  // first. Falls back to the list order until the four have been measured.
  const inPageOrder = order
    ? order.map(id => parts.find(p => p.id === id)).filter(Boolean)
    : parts

  return (
    <>
      {/* ONE RULE, AND ONLY ON A PHONE. Four columns on a three hundred
          and ninety pixel screen leave each door eighty-five pixels, which
          clips every line in the middle of a word: measured, and it looked
          exactly as bad as that sounds. Down there they stack.
          flex-basis 0 with grow 1 is what makes four equal COLUMNS on a
          wide screen, and it is a trap the moment the row turns into a
          column: the basis is then the HEIGHT, every door asks for zero,
          the container collapses to the forty-four pixel minimum and every
          line spills out over the door under it. Measured, and it looked
          like four pills with somebody else's text through them. */}
      <style>{`
        @media (max-width: 760px) {
          .kaus-doors { flex-direction: column; }
          .kaus-doors > button { flex: 0 0 auto !important; }
        }
      `}</style>

      {/* ── THE INTRODUCTION, IN THE FLOW, ONCE ─────────────────────────── */}
      {doors && (
      <nav aria-label={tr("The four parts of Kaus", "Le quattro parti di Kaus")} style={{ marginBottom:"3rem" }}>
        {/* THE SENTENCE IS THE MAP, AND THE FOUR NAMES ARE THE POETRY.
            What stood here was "Press one and you go straight to it. From
            there on a slim rail keeps all four within reach", which is a
            manual for a navigation bar: it described the MECHANISM, and
            Simone said it was not pleasant to look at, which is what text
            about mechanism always is. A page does not need to teach
            somebody how to press a button.
            What it does need is the plain-language version of its own four
            parts, because the names themselves are figures of speech. So
            the line names them again in four ordinary fragments, each in
            its part's colour and in the same order: where you are, where
            you train, where it counts, why any of it exists. The sentence
            and the four doors under it say the same thing twice over, once
            plainly and once in the house voice, and between them nothing
            is left to guess. */}
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.92rem", fontWeight:800,
                      letterSpacing:"0.22em", textTransform:"uppercase", color:sandT,
                      marginBottom:"0.55rem" }}>
          {L("Four parts", "Quattro parti")}
        </div>
        <div style={{ fontFamily:"'Fraunces',serif",
                      fontSize:"clamp(1.52rem, 4.8vw, 2.05rem)", fontWeight:700,
                      color:ink, lineHeight:1.22, letterSpacing:"-0.022em",
                      maxWidth:860, marginBottom:"1.2rem" }}>
          <span style={{ color:sageT, fontWeight:800 }}>{L("Where you are", "Dove sei")}</span>,{" "}
          <span style={{ color:warmT, fontWeight:800 }}>{L("where you train", "dove ti alleni")}</span>,{" "}
          <span style={{ color:sandT, fontWeight:800 }}>{L("where it counts", "dove conta")}</span>{L(", and", " e")}{" "}
          <span style={{ color:sageT, fontWeight:800 }}>{L("why any of it exists", "perché esiste tutto questo")}</span>.
        </div>

        <div className="kaus-doors"
          style={{ display:"flex", alignItems:"stretch", gap:"0.6rem" }}>
          {parts.map(({ id, n, name, blurb, col, colT }) => (
            <motion.button key={id} type="button"
              onClick={() => (onPart ? onPart(id) : go(id))}
              whileHover={{ y:-3 }} whileTap={{ scale:0.985 }}
              style={{ flex:"1 1 0", minWidth:0, textAlign:"left", cursor:"pointer",
                       display:"flex", flexDirection:"column", gap:"0.5rem",
                       padding:"1.05rem 1.15rem 1.2rem", borderRadius:20,
                       border:`2px solid ${col}`,
                       background:`linear-gradient(155deg, ${col}${darkMode ? "26" : "1a"}, ${card} 76%)`,
                       boxShadow:`0 4px 16px ${col}26`, fontFamily:"inherit" }}>
              {/* The numeral is a solid chip rather than a line of mono
                  beside the name. Four captions with a number in front of
                  them is a list; four coloured chips is four doors, and
                  Simone has asked for the second of those twice. */}
              <span aria-hidden="true"
                style={{ alignSelf:"flex-start", display:"inline-flex",
                         alignItems:"center", justifyContent:"center",
                         minWidth:38, height:30, padding:"0 0.5rem", borderRadius:10,
                         // THE CHIP IS A TEXT BACKGROUND, SO IT HAS TO BE THE
                         // TEXT COLOUR. On the raw hue, paper-white numerals
                         // measured 4.0 to 1 on warm and 3.27 to 1 on sand:
                         // caught by the audit, which composites before it
                         // judges. The deepened tint is the one guaranteed
                         // against paper, and it is guaranteed in both
                         // directions, so the numeral simply flips with it.
                         background:colT, color:darkMode ? "#17140f" : "#fffdf8",
                         fontFamily:"'DM Mono',monospace", fontSize:"1rem", fontWeight:800,
                         letterSpacing:"0.06em" }}>
                {n}
              </span>
              <span style={{ fontFamily:"'Fraunces',serif",
                             fontSize:"clamp(1.42rem, 2.2vw, 1.64rem)", fontWeight:800,
                             letterSpacing:"-0.022em", lineHeight:1.12, color:colT }}>
                {name}
              </span>
              <span style={{ fontSize:"1.22rem", color:ink, lineHeight:1.44,
                             letterSpacing:"-0.004em" }}>
                {blurb}
              </span>
            </motion.button>
          ))}
        </div>
      </nav>
      )}
      {/* The sentinel. The side rail takes over the moment this passes the
          top of the window, which is the moment the introduction above is
          no longer on screen to be read. */}
      <div ref={ref} aria-hidden="true" style={{ height:1, marginTop:"-1px" }}/>

      {/* ── THE SIDE RAIL, FROM THERE ON ───────────────────────────────── */}
      <AnimatePresence>
        {nav && past && rail.show && (
          <motion.nav key="spine" aria-label={tr("The training ground, side rail", "Il campo di allenamento, barra laterale")}
            initial={{ opacity:0, x:-14 }} animate={{ opacity:1, x:0 }}
            exit={{ opacity:0, x:-14 }} transition={{ duration:0.22 }}
            style={{ position:"fixed", top:"50%", translateY:"-50%",
                     left:rail.left, width:rail.w,
                     zIndex:60, display:"flex", flexDirection:"column", gap:"0.2rem",
                     padding:"0.5rem", borderRadius:18,
                     border:`1px solid ${bdr}`,
                     background: darkMode ? "rgba(24,21,17,0.92)" : "rgba(252,250,246,0.94)",
                     backdropFilter:"blur(10px)", WebkitBackdropFilter:"blur(10px)",
                     boxShadow: darkMode ? "0 10px 30px rgba(0,0,0,0.4)"
                                         : "0 10px 30px rgba(60,44,22,0.12)" }}>
            {/* A NARROW RAIL KEEPS AN EVEN COLUMN. Between about 1360 and
                1400 the margin only gives a hundred and five pixels, and
                three of the four names turn over onto a second line while
                "Training" does not: measured, rows of 53, 44, 53, 53, which
                reads as a mistake rather than as a column. Under 132 the
                type comes down a notch and every row is given the taller
                height, so the four are level whatever each one does. */}
            {inPageOrder.map(({ id, name, short, col, colT }) => {
              const on = active === id
              const tight = rail.w < 132
              return (
                <motion.button key={id} type="button" onClick={() => (parts.find(q => q.id === id)?.onClick || (() => go(id)))()}
                  aria-label={name} aria-current={on ? "true" : undefined}
                  whileHover={{ x:2 }} whileTap={{ scale:0.97 }}
                  style={{ display:"flex", alignItems:"center", gap:"0.5rem",
                           width:"100%", minHeight: tight ? 54 : 44,
                           cursor:"pointer", textAlign:"left",
                           padding:"0.45rem 0.5rem", borderRadius:12,
                           border: on ? `1.5px solid ${col}` : "1.5px solid transparent",
                           background: on ? `${col}${darkMode ? "30" : "24"}` : "transparent",
                           fontFamily:"inherit" }}>
                  {/* A bar rather than a dot: at four pixels wide and the
                      full height of the row it gives the column an edge to
                      read down, and the lit one is then a position rather
                      than a mark. */}
                  <span aria-hidden="true"
                    style={{ flex:"0 0 auto", width:4, alignSelf:"stretch", minHeight:22,
                             borderRadius:3, background:col }}/>
                  <span style={{ fontFamily:"'Fraunces',serif",
                                 fontSize: tight ? "0.94rem" : "0.99rem",
                                 fontWeight: on ? 800 : 700, lineHeight:1.16,
                                 letterSpacing:"-0.012em",
                                 // EVERY NAME IN ITS OWN COLOUR, NOT ONLY THE
                                 // LIT ONE. Three greys and one colour made the
                                 // rail look switched off, and the colour is
                                 // what ties each name to the part it opens.
                                 // The lit one is told apart by the tint behind
                                 // it, its outline and its weight, which is
                                 // three signals without spending the fourth.
                                 color:colT }}>
                    {short}
                  </span>
                </motion.button>
              )
            })}
          </motion.nav>
        )}
      </AnimatePresence>

      {/* ── NARROW: THE DOCKED STRIP, WHICH IS STILL RIGHT DOWN THERE ──── */}
      <AnimatePresence>
        {nav && past && !rail.show && (
          <motion.nav key="strip" aria-label={tr("The training ground", "Il campo di allenamento")} className="kaus-parts-strip"
            initial={{ opacity:0, y:-10 }} animate={{ opacity:1, y:0 }}
            exit={{ opacity:0, y:-10 }} transition={{ duration:0.2 }}
            style={{ position:"fixed", top:0, left:0, right:0, zIndex:60,
                     display:"flex", gap:"0.45rem", overflowX:"auto",
                     scrollbarWidth:"none", padding:"0.5rem 1rem 0.55rem",
                     background: darkMode ? "rgba(17,15,12,0.92)" : "rgba(249,246,240,0.94)",
                     backdropFilter:"blur(10px)", WebkitBackdropFilter:"blur(10px)",
                     borderBottom:`1px solid ${bdr}` }}>
            {inPageOrder.map(({ id, name, short, col, colT }) => {
              // ── ALL FOUR ON THE SCREEN, RATHER THAN THREE AND A
              // SLICE ─────────────────────────────────────────────
              // This strip is the phone's version of the rail and it
              // scrolls sideways, which is fine in principle and read
              // as broken in practice: the fourth pill was cut
              // mid-word at the right edge with nothing to say it
              // could be scrolled, so the strip looked like a layout
              // that had failed.
              // Measured at 390: four pills at a 1rem label with
              // 0.95rem of side padding and a colour bar each come to
              // 388px against 343 of room. The bar is what goes. It
              // repeats what the pill's own border already says, and
              // without it, at a 0.95rem label and 0.8rem padding,
              // the four come to about 304 and fit at 360 as well.
              // The scroll stays, because a longer name in another
              // language would need it.
              const on = active === id
              return (
                <button key={id} type="button" onClick={() => (parts.find(q => q.id === id)?.onClick || (() => go(id)))()}
                  aria-label={name} aria-current={on ? "true" : undefined}
                  // THE STRIP TOLD YOU WHERE YOU WERE, EXCEPT IN THE ONE
                  // PLACE IT COULD NOT SHOW YOU.
                  //
                  // The four pills measure 492px and the strip is the width
                  // of the phone, so it scrolls sideways, which is right.
                  // What it never did was carry itself: measured at 390,
                  // reading part 04 lights "The kaus" at x=369 on a 390px
                  // screen with scrollLeft still at 0, so the lit pill is
                  // eighty-four pixels past the right edge and the strip
                  // appears to be highlighting nothing at all. The reader
                  // has to swipe a bar they have no reason to think moved.
                  // The lit one brings itself into view, which is the whole
                  // job of a thing that says where you are.
                  // Only when it is genuinely off the edge. scrollIntoView
                  // with "nearest" still counts the strip's own 1rem of
                  // padding as room to scroll, so calling it unconditionally
                  // pulled the first pill flush against the left edge every
                  // time the reader arrived at part 01.
                  ref={el => {
                    if (!el || !on) return
                    const strip = el.parentElement
                    if (!strip) return
                    try {
                      // Part 01 is the start of the strip, so it goes home
                      // rather than merely into view: left-aligning the first
                      // pill would eat the strip's own left padding.
                      if (el === strip.firstElementChild) {
                        if (strip.scrollLeft > 0) strip.scrollTo({ left:0, behavior:glide() })
                        return
                      }
                      const a = el.getBoundingClientRect(), b = strip.getBoundingClientRect()
                      if (a.left < b.left + 4 || a.right > b.right - 4) {
                        el.scrollIntoView({ inline:"nearest", block:"nearest",
                                            behavior:glide() })
                      }
                    } catch {}
                  }}
                  style={{ flex:"0 0 auto", minHeight:44, cursor:"pointer",
                           display:"flex", alignItems:"center", gap:"0.45rem",
                           padding:"0.4rem 0.8rem", borderRadius:999,
                           border: on ? `2px solid ${col}` : `1.5px solid ${bdr}`,
                           background: on ? `${col}24` : "transparent",
                           fontFamily:"'Fraunces',serif", fontSize:"0.95rem",
                           fontWeight: on ? 800 : 700, letterSpacing:"-0.012em",
                           color:colT }}>
                  {short}
                </button>
              )
            })}
          </motion.nav>
        )}
      </AnimatePresence>
    </>
  )
}

// An anchor and nothing else. The parts are named in the rail above and
// nowhere in the flow, so what marks the start of one on the page is the
// first thing in it: the map, the chapters, the Cross-Training card. This
// exists only so the rail has something to scroll to and something to
// measure against.
// ── WHERE AM I, AND WHERE IS GEOMETRY ────────────────────────────────────────
// The six disciplines, drawn small, as a way into the catalogue on a phone.
// Not a filter: pressing one scrolls the page to that section and leaves
// every other chapter exactly where it was. See the note at the site where
// this is rendered for why a phone needs it and a desktop does not.
function DisciplineIndex({ ink, ink2, bdr, card, warmT, darkMode, bare }) {
  const jump = cat => {
    try {
      document.getElementById(`cat-${cat}`)
        ?.scrollIntoView({ behavior: glide(), block: "start" })
    } catch {}
  }
  return (
    <div style={{ margin: bare ? 0 : "0.1rem 0 1.8rem" }}>
      {/* THE SECOND DISPLAY SENTENCE WAS CUT. This block carried a heading
          of its own, "Twenty-two chapters, six disciplines", directly above
          the verdict that says none of them is chapter one: two serif
          sentences at display size, back to back, saying overlapping
          things, and 190px of the 422 this head cost. The verdict is the
          heading. The count is on the tiles, six times over, with the
          chapters each discipline holds, which is the part a reader
          actually needs. */}
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.8rem)",
                    letterSpacing:"0.14em", textTransform:"uppercase", color:ink2,
                    fontWeight:700, marginBottom:"0.55rem" }}>
        {L("Jump to a discipline", "Vai a una disciplina")}
      </div>
      {/* A grid rather than a sideways rail: a rail hides half of a six-item
          list behind a swipe, and the whole point of this block is that you
          can see the six at once. 136px is the narrowest a tile can be with
          "Foundations" on one line, which gives two to a row at 320 and at
          390 and all six in one row on a desktop; auto-fit stretches them to
          the width there is instead of leaving empty tracks at the end. */}
      {/* Inside the card on the left of TwoWaysIn (`bare`) it is three to a
          row from 560px up, two below, so the six always make a neat
          block instead of a row of four and a row of two. */}
      <style>{`
        .kaus-dix-bare { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        @media (min-width: 560px) { .kaus-dix-bare { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
        @media (max-width: 360px) { .kaus-dix-bare .kaus-dix-ic { display: none !important; } }
      `}</style>
      <div className={bare ? "kaus-dix-bare" : undefined}
           style={{ display:"grid",
                    gridTemplateColumns: bare ? undefined : "repeat(auto-fit, minmax(min(136px, 100%), 1fr))",
                    gap:"0.6rem" }}>
        {CATS.map(({ id:catId, name:cat }) => {
          const mods = MODULES.filter(m => m.cat === cat)
          const col  = mods[0]?.color || "#c8602a"
          return (
            <button key={cat} type="button" onClick={() => jump(cat)}
              aria-label={L(`Jump to ${cat}, ${mods.length} chapter${mods.length !== 1 ? "s" : ""}`, `Vai a ${catName(cat)}, ${mods.length} capitol${mods.length !== 1 ? "i" : "o"}`)}
              style={{ minHeight:52, display:"flex", alignItems:"center", gap:"0.55rem",
                       background:card, border:`1px solid ${bdr}`, borderRadius:14,
                       padding:"0.5rem 0.6rem", textAlign:"left", cursor:"pointer",
                       boxShadow:darkMode ? "none" : "0 1px 3px rgba(26,24,20,0.05)" }}>
              <span aria-hidden="true" className="kaus-dix-ic"
                    style={{ width:28, height:28, borderRadius:"50%", background:col,
                             display:"grid", placeItems:"center", flexShrink:0 }}>
                <Glyph id={catId} col="#fffdf8" size={16}/>
              </span>
              <span style={{ display:"flex", flexDirection:"column", gap:1, minWidth:0 }}>
                <span style={{ fontFamily:"'Fraunces',serif", fontSize:"1.02rem",
                               fontWeight:600, color:ink, lineHeight:1.12 }}>{catName(cat)}</span>
                <span style={{ fontFamily:"'DM Mono',monospace",
                               fontSize:"max(12.4px, 0.78rem)", color:ink2,
                               letterSpacing:"0.04em" }}>
                  {mods.length} {L(mods.length !== 1 ? "chapters" : "chapter", mods.length !== 1 ? "capitoli" : "capitolo")}
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ── THE TWO HALVES OF A CHAPTER ─────────────────────────────────────────────
// Learn and Practice, drawn like the two doors at the top of every chapter.
// The history of this block is in the comments inside it. It used to stand
// on the front page; it is shown now in the training ground, when a reader
// asks how a chapter works.
function ChapterHalves({ ink, card, warm, sage, warmT, sageT }) {
  return (
    <>
      <style>{`
        .kaus-halves { display:grid; gap:1rem; grid-template-columns:1fr; }
        @media (min-width:720px) { .kaus-halves { grid-template-columns:1.25fr 1fr; } }
      `}</style>
      <div className="kaus-halves">

        <div style={{ display:"flex", flexDirection:"column", borderRadius:16,
                 padding:"1.5rem 1.5rem 1.4rem",
                 borderWidth:2, borderStyle:"solid", borderColor:warm,
                 background:card }}>
          {/* DRAWN, LIKE THE DOOR IT EXPLAINS. This was the open-book
              emoji, which is a colour cartoon from the operating system
              sitting at the top of a card set in Fraunces: on Windows it is
              a different drawing from the one on a phone, and on neither is
              it this project's hand. The chapter tabs and both chapter
              doors already wear the drawn pair, so the card that explains
              them wears the same two marks. */}
          <span aria-hidden="true" style={{ lineHeight:0, marginBottom:"0.6rem" }}>
            <Glyph id="learn" col={warmT} size={34}/>
          </span>
          <div style={{ fontFamily:"'Fraunces',serif",
                        fontSize:"clamp(2rem, 7vw, 2.5rem)", fontWeight:800,
                        color:warmT, lineHeight:1.02, letterSpacing:"-0.03em",
                        marginBottom:"0.5rem" }}>
            {L("Learn", "Impara")}
          </div>
          <div style={{ fontFamily:"'Fraunces',serif",
                        fontSize:"clamp(1.28rem, 4vw, 1.46rem)", fontWeight:700,
                        color:ink, lineHeight:1.28, letterSpacing:"-0.015em",
                        marginBottom:"0.7rem" }}>
            {L("Where the reasoning gets built, and it gets built by you.", "Dove si costruisce il ragionamento, e lo costruisci tu.")}
          </div>
          <div style={{ fontSize:"1.16rem", color:ink, lineHeight:1.56 }}>
            {L("Nothing arrives as a rule to memorise. You are put in front of the thing itself and made to reason about it, out loud, with your hands, until the idea is yours. Only then does it get a name, and the name is the easy part.",
               "Niente arriva come una regola da imparare a memoria. Vieni messo davanti alla cosa stessa e ci ragioni sopra, ad alta voce, con le mani, finché l'idea non è tua. Solo allora riceve un nome, e il nome è la parte facile.")}
          </div>
        </div>

        <div style={{ display:"flex", flexDirection:"column", borderRadius:16,
                 padding:"1.5rem 1.5rem 1.4rem",
                 borderWidth:2, borderStyle:"solid", borderColor:sage,
                 background:card }}>
          {/* THE HURDLE, BECAUSE THAT IS WHAT PRACTICE WEARS EVERYWHERE
              ELSE. It was a lightning bolt, which in this app is chapter
              one's own mark, Algebra's mark in the onboarding and the combo
              badge in a run; then a pencil emoji, for as long as the tab bar
              had one. The tab bar and both chapter doors draw the hurdle
              now, so this card draws it too, and the pair above and below
              are the same pair the reader meets inside. */}
          <span aria-hidden="true" style={{ lineHeight:0, marginBottom:"0.6rem" }}>
            <Glyph id="practice" col={sageT} size={34}/>
          </span>
          <div style={{ fontFamily:"'Fraunces',serif",
                        fontSize:"clamp(1.75rem, 6vw, 2.1rem)", fontWeight:800,
                        color:sageT, lineHeight:1.04, letterSpacing:"-0.028em",
                        marginBottom:"0.5rem" }}>
            {L("Practice", "Pratica")}
          </div>
          <div style={{ fontFamily:"'Fraunces',serif",
                        fontSize:"clamp(1.22rem, 3.8vw, 1.36rem)", fontWeight:700,
                        color:ink, lineHeight:1.28, letterSpacing:"-0.015em",
                        marginBottom:"0.6rem" }}>
            {L("The day of the match.", "Il giorno della partita.")}
          </div>
          <div style={{ fontSize:"1.14rem", color:ink, lineHeight:1.54 }}>
            {L("Nothing to lean on: no rule on the screen, no clue which idea the question wants. You find out how much of the training became yours, and where it did not, you are told exactly what to go back to.",
               "Niente su cui appoggiarsi: nessuna regola sullo schermo, nessun indizio su quale idea voglia la domanda. Scopri quanto dell'allenamento è diventato tuo, e dove non lo è, ti viene detto esattamente a cosa tornare.")}
          </div>
        </div>

      </div>
    </>
  )
}

// ── TWO WAYS IN ─────────────────────────────────────────────────────────────
// The head of the catalogue was a verdict, a row of six small tiles and a
// lot of paper, and a reader arriving for the first time was dropped
// straight into the chapters with no way to find out what a chapter is.
// Simone: that space is empty and badly organised, the "inside a chapter"
// explanation makes no sense on the front page, and it would be better to
// let the reader decide whether to see the chapters at once or read first
// how it all works.
// So the reader is offered both, side by side and equal in weight: on the
// left the way straight in, the verdict and the six disciplines to jump to;
// on the right how a chapter works, in two lines, with a press that opens
// the full explanation underneath. Nothing is read to anybody who did not
// ask for it, and nothing is hidden from anybody who did.
function TwoWaysIn({ ink, ink2, bdr, card, warm, sage, warmT, sageT, darkMode }) {
  const [open, setOpen] = useState(false)
  const [hover, setHover] = useState(false)
  const moreRef = useRef(null)
  const toggle = () => {
    const next = !open
    setOpen(next)
    if (next) setTimeout(() => {
      try { moreRef.current?.scrollIntoView({ behavior: glide(), block: "start" }) } catch {}
    }, 120)
  }
  const eyebrow = col => ({ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.8rem)",
    letterSpacing:"0.16em", textTransform:"uppercase", fontWeight:800, color:col,
    marginBottom:"0.65rem" })
  return (
    // No top margin: the training top above already ends on 2.6rem of its
    // own, and the two together left a 58px hole on a phone between cards
    // that are otherwise 19px apart.
    <section aria-label={tr("Two ways in", "Due modi per entrare")} style={{ margin:"0 0 1.8rem" }}>
      <style>{`
        .kaus-ways { display:grid; gap:1rem; grid-template-columns:1fr; }
        @media (min-width:900px) { .kaus-ways { grid-template-columns:1.5fr 1fr; } }
      `}</style>
      <div className="kaus-ways">
        {/* STRAIGHT IN */}
        <div style={{ display:"flex", flexDirection:"column",
                      borderRadius:20, padding:"clamp(1.1rem,3vw,1.5rem)",
                      background:`linear-gradient(150deg, ${sage}${darkMode ? "26" : "12"} 0%, ${card} 62%)`,
                      border:`1.5px solid ${sageT}40`, boxShadow:`0 10px 28px ${sageT}14` }}>
          <div style={eyebrow(sageT)}>{L("Straight to the chapters", "Dritto ai capitoli")}</div>
          <p style={{ margin:"0 0 1.1rem", fontFamily:"'Fraunces',serif",
                      fontSize:"clamp(1.4rem, 4.6vw, 1.85rem)", fontWeight:700,
                      lineHeight:1.22, letterSpacing:"-0.02em", color:ink }}>
            {L("None of them is chapter one.", "Nessuno di loro è il capitolo uno.")}<br/>
            <span style={{ color:sageT, fontStyle:"italic" }}>
              {L("Open the one you are most curious about.", "Apri quello che ti incuriosisce di più.")}
            </span>
          </p>
          <div style={{ marginTop:"auto" }}>
            <DisciplineIndex ink={ink} ink2={ink2} bdr={bdr} card={card}
              warmT={warmT} darkMode={darkMode} bare/>
          </div>
        </div>

        {/* FIRST, HOW IT WORKS */}
        <div style={{ display:"flex", flexDirection:"column", borderRadius:20,
                      padding:"clamp(1.1rem,3vw,1.5rem)",
                      background:`linear-gradient(150deg, ${warm}${darkMode ? "26" : "12"} 0%, ${card} 62%)`,
                      border:`1.5px solid ${warmT}40`, boxShadow:`0 10px 28px ${warmT}14` }}>
          <div style={eyebrow(warmT)}>{L("First, how a chapter works", "Prima, come funziona un capitolo")}</div>
          <p style={{ margin:"0 0 1rem", fontFamily:"'Fraunces',serif",
                      fontSize:"clamp(1.25rem, 4vw, 1.45rem)", fontWeight:700,
                      lineHeight:1.26, letterSpacing:"-0.015em", color:ink }}>
            {L(<>Every chapter is <span style={{ color:warmT }}>two halves</span>, and they
            do not weigh the same.</>, <>Ogni capitolo ha <span style={{ color:warmT }}>due metà</span>, e non
            pesano uguale.</>)}
          </p>
          {[["learn", L("Learn", "Impara"), L("Where the reasoning gets built, and it gets built by you.", "Dove si costruisce il ragionamento, e lo costruisci tu."), warmT],
            ["practice", L("Practice", "Pratica"), L("The day of the match.", "Il giorno della partita."), sageT]].map(([g, name, line, col]) => (
            <div key={g} style={{ display:"flex", alignItems:"flex-start", gap:"0.7rem",
                                  marginBottom:"0.7rem" }}>
              <span aria-hidden="true"
                    style={{ width:36, height:36, borderRadius:11, flexShrink:0,
                             display:"grid", placeItems:"center",
                             background:`${col}17`, border:`1px solid ${col}40` }}>
                <Glyph id={g} col={col} size={20}/>
              </span>
              <span style={{ minWidth:0 }}>
                <span style={{ display:"block", fontFamily:"'Fraunces',serif", fontWeight:800,
                               fontSize:"1.15rem", color:col, lineHeight:1.15 }}>{name}</span>
                <span style={{ display:"block", fontSize:"1rem", color:ink2, lineHeight:1.45,
                               marginTop:"0.1rem" }}>{line}</span>
              </span>
            </div>
          ))}
          <button type="button" onClick={toggle} aria-expanded={open}
            onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
            style={{ ...ctaStyle(warmT, { kind:"ghost", wide:true, dark:darkMode }), marginTop:"auto",
                     background: hover ? `${warmT}12` : (darkMode ? "transparent" : "#fffdf8") }}>
            {open ? L("Close it \u2191", "Chiudi \u2191") : L("Read how it works \u2193", "Leggi come funziona \u2193")}
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="halves" ref={moreRef}
            initial={{ opacity:0, height:0 }} animate={{ opacity:1, height:"auto" }}
            exit={{ opacity:0, height:0 }} transition={{ duration:0.35, ease:[0.22,0.61,0.36,1] }}
            style={{ overflow:"hidden", scrollMarginTop:84 }}>
            <div style={{ paddingTop:"1.4rem" }}>
              <p style={{ fontSize:"clamp(1.12rem, 3.6vw, 1.26rem)", color:ink, lineHeight:1.55,
                          maxWidth:680, margin:"0 0 1.2rem", fontWeight:500 }}>
                {L("One of them is the work: the place where the understanding is actually made. The other is short, and its only job is to tell you, honestly, whether the first one landed.",
                   "Una è il lavoro: il posto dove la comprensione si costruisce davvero. L'altra è breve, e il suo unico compito è dirti, con sincerità, se la prima ha funzionato.")}
              </p>
              <ChapterHalves ink={ink} card={card} warm={warm} sage={sage}
                warmT={warmT} sageT={sageT}/>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

// THE MARKER TRAVELS WITH THE PART, OR THE RAIL LIES. On a phone the page
// is re-ordered by index.css: the three explanations sort after the
// catalogue and the tail after them (`hs-explain`, `hs-tail`). The markers
// are separate empty elements and were left at order 0, so they stayed
// where the file put them while the content they mark moved thousands of
// pixels away. Measured at 390: "Your mind" and "Training" both landed on
// 970, which is the Algebra banner, and "The kaus" landed on the first
// explanation. Two of the four doors in the rail went somewhere else.
// A marker given its group's class is sorted with the group, so it arrives
// at the head of the same content in both layouts. The class carries no
// styling of its own outside that media query, so a desktop is untouched.
function PartMark({ id, className }) {
  return <div id={id} className={className} aria-hidden="true"
              style={{ scrollMarginTop:"4.6rem" }}/>
}

function PageFooter({ ink2, bdr, warm, darkMode }) {
  const warmT = darkMode ? "#d4703a" : "#c8602a"
  return (
    <footer style={{ maxWidth: 1100, margin: "3.5rem auto 0", padding: "0 1.2rem 2.6rem",
                     display: "flex", flexDirection: "column", alignItems: "center",
                     gap: "0.85rem" }}>
      <div aria-hidden="true"
           style={{ width: "100%", maxWidth: 420, height: 1, background: bdr, opacity: 0.7 }} />
      <KausMark color={warmT} size={0.9} />
      {/* THE OPENING IS NOT DOWN HERE ANY MORE. It was an underlined word
          after the copyright, and Simone, correctly: you cannot even read
          it, and it is ugly, put it somewhere properly. It is a pill beside
          the wordmark at the top of the page now. The footer is a
          copyright, which is all a footer has to be. */}
      <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.86rem)",
                    letterSpacing: "0.06em", color: ink2, opacity: 0.8,
                    textAlign: "center", lineHeight: 1.6,
                    display: "flex", flexWrap: "wrap", justifyContent: "center",
                    alignItems: "center", gap: "0 0.55rem" }}>
        {/* THE NAME IS WRITTEN HERE IN WORDS, NOT ONLY DRAWN ABOVE.
            Google's site-name system reads "og:site_name, <title>, heading
            elements, and other text on a home page", and asks that the
            preferred name be used consistently across that page. Every
            machine-readable field on this site says Kaus; the visible page
            said it once, in the h1 at the top, and then only as a mark. The
            footer is the other end of the page and the natural place for a
            name, so it carries the word. It costs one span and it is true. */}
        <span style={{ fontWeight:500, color:warmT, letterSpacing:"0.1em" }}>KAUS</span>
        <span>&copy; 2026 Simone Urciuoli. {L("All rights reserved.", "Tutti i diritti riservati.")}</span>
      </div>
    </footer>
  )
}

export default function Home({ darkMode, setDarkMode, profile, openModule, scrollToModule, openOnboarding, openSkills, onPutToWork, onOpenRepair,
                              view = "landing", onEnterTraining, onOpenLanding }) {
  useEffect(() => { track("home_seen") }, [])
  // ── TWO PAGES, ONE FILE ────────────────────────────────────────────────
  // `landing` is the front page: what this is, how it works, why it was
  // built, and one way in. `train` is the training ground: the day's work,
  // the reader's own shape, the twenty-two chapters and the match. They
  // share every component and every colour, which is why they share a
  // file: each block below says which page it belongs to, and nothing is
  // written twice. See routes.js for why there are two at all.
  const train = view === "train"
  const landing = !train
  // Whether the three-questions card would show: it hides itself for a
  // fortnight after "Not now", and the column it sits in needs to know that
  // in advance, or a dismissed offer leaves the column empty.
  // Bumped when the offer is sent away, so the slot it leaves is filled by
  // the next step at once instead of standing empty until a reload.
  const [offerGone, setOfferGone] = useState(0)
  const offerDue = offerGone ? false : (() => { try { return onboardingInviteDue() } catch { return false } })()
  // ── WHERE THE HURDLE PICTURE GOES ON A PHONE ─────────────────────────────
  // Simone, opening the site on his phone: "la prima cosa che vedi e il
  // cervello in movimento, poi le cose a step, non riesci a capire dove sei
  // entrato e perche". He is reading the second screenful, and he is right
  // about what is in it. The hurdle track is the thesis drawn as a picture
  // and on a desktop it sits in the column BESIDE the opening, which is
  // exactly where a picture of an argument belongs. A phone has one column,
  // so it stops being beside the argument and becomes the thing between a
  // stranger and the chapters: name, claim, what this is, two doors, and
  // then a drawing with a brain on it, and only then the twenty-two
  // chapters at thirteen hundred pixels.
  // Under 700px it moves down into the explaining half, where it introduces
  // the argument instead of interrupting the way in. It is the same card in
  // both places; nothing is duplicated and nothing is lost.
  const [narrowHome, setNarrowHome] = useState(() => {
    try { return window.matchMedia("(max-width: 700px)").matches } catch { return false }
  })
  useEffect(() => {
    let mq
    try { mq = window.matchMedia("(max-width: 700px)") } catch { return }
    const f = e => setNarrowHome(e.matches)
    setNarrowHome(mq.matches)
    try { mq.addEventListener("change", f) } catch { mq.addListener(f) }
    return () => { try { mq.removeEventListener("change", f) } catch { mq.removeListener(f) } }
  }, [])
  // THE FRONT PAGE GOES TO TWO COLUMNS AT 960, NOT AT 700. The door card
  // stands in the right-hand column beside the name there, and under 960
  // that column is too narrow to hold it well, so below it the card sits
  // under the claim at the full width instead.
  const [wideHero, setWideHero] = useState(() => {
    try { return window.matchMedia("(min-width: 960px)").matches } catch { return false }
  })
  useEffect(() => {
    let mq
    try { mq = window.matchMedia("(min-width: 960px)") } catch { return }
    const f = e => setWideHero(e.matches)
    setWideHero(mq.matches)
    try { mq.addEventListener("change", f) } catch { mq.addListener(f) }
    return () => { try { mq.removeEventListener("change", f) } catch { mq.removeListener(f) } }
  }, [])
  // THE SENTENCES FOR THE READER'S OWN BELIEFS, AND NO OTHERS. The catalogue
  // is one file per chapter now (see misconceptions.js), so this fetches the
  // two or three that the beliefs in this browser belong to and redraws when
  // they land. A reader holding none fetches nothing, which is the whole
  // point: that used to be 172 KB of sentences on a first visit.
  let myBeliefIds = []
  try { myBeliefIds = (getLiveBeliefs() || []).map(b => b.id) } catch { myBeliefIds = [] }
  useBeliefText(myBeliefIds)
  const ink  = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"
  const card = darkMode ? "#161410" : "#ffffff"
  const warm = darkMode ? "#d4703a" : "#c8602a"
  const sand = darkMode ? "#b89848" : "#a8893e"
  const sage = darkMode ? "#4a8070" : "#2d5a4e"
  // The same three colours, deepened only where they land on WORDS. Fills,
  // borders, chips and curves keep the values above untouched; measured
  // live, warm reads 4.0:1 and sand 3.3:1 as text, under the 4.5:1 bar.
  const warmT = textSafe(warm, darkMode)
  const sandT = textSafe(sand, darkMode)
  const sageT = textSafe(sage, darkMode)
  // A FOURTH HUE, FOR THE ONE PLACE THAT NEEDS A CALM SECOND COLOUR.
  // The two halves of a chapter are drawn as a sage half and a cool half,
  // and the project’s other two (warm and sand) read as orange and brown
  // side by side, which Simone called loud. This is the blue the modules
  // already use for a measured quantity, so it is not a new colour in the
  // app, only a new one on this page.
  // (heroHasRecord stood here: it decided whether a phone opened on the
  // argument or on the reader's own card. Since the split the front page
  // carries no record and the training ground carries nothing else, so the
  // question no longer has anything to decide.)
  // Cross-Training: a session that shuffles questions from WHICHEVER
  // chapters are picked (one, a whole discipline, several at once) rather
  // than always being scoped to a single chapter, the way an athlete mixes
  // drills across disciplines instead of only ever training one move.
  // `ctCats` holds the selected discipline names; starting a session pulls
  // every module in those disciplines via getQuestionsForModules
  // (Module.jsx), which also tags each question with its home module, so
  // results still land on the right chapter when the session ends.
  const [ctCats, setCtCats]       = useState([])
  // A TERRAIN IS A SHORTCUT, NOT A PACKAGE DEAL. Picking Algebra pulls in
  // all five of its chapters, and a reader who has not opened one of them
  // yet was stuck choosing between a run with questions they cannot touch
  // and no run at all. Simone: "poter deselezionare i chapters dalla
  // sezione selezionata, cosi che anche se uno non ha ancora fatto un
  // chapter di una sezione puo comunque svolgere un cross training bene".
  // This holds the chapter numbers left OUT of the deal. They keep their
  // place in the deck, dimmed, so putting one back is the same tap.
  const [ctOff, setCtOff]         = useState([])
  const [ctSession, setCtSession] = useState(null)
  // Which run of the match this is, so a rematch gets its own component.
  const [ctRun, setCtRun] = useState(0)
  function toggleCtCat(cat) {
    setCtCats(cs => {
      const off = cs.includes(cat)
      // Dropping a terrain takes its own exclusions with it, so picking it
      // up again a minute later offers the whole thing rather than
      // whatever was left of it last time.
      if (off) {
        const ns = MODULES.filter(m => m.cat === cat).map(m => m.n)
        setCtOff(o => o.filter(n => !ns.includes(n)))
      }
      return off ? cs.filter(c => c !== cat) : [...cs, cat]
    })
  }
  function toggleCtMod(n) {
    setCtOff(o => o.includes(n) ? o.filter(x => x !== n) : [...o, n])
  }
  function endCrossTraining() { setCtSession(null); setCtCats([]); setCtOff([]) }
  // The same machinery as Cross-Training, pointed at the belief queue
  // instead of at a set of chapters. It is the only session in the project
  // assembled from sentences rather than from topics.
  const [caseSession, setCaseSession] = useState(null)
  // True only while the question pool is in flight, which is one fetch on a
  // fast connection and long enough to notice on a slow one. The press has to
  // say something, or a reader taps twice and starts two sessions.
  const [poolLoading, setPoolLoading] = useState(false)
  // A PRESS THAT DOES NOTHING IS WORSE THAN A PRESS THAT SAYS WHY. All three
  // starters below ended with `if (qs.length) setCaseSession(qs)`, so when
  // the chapters did not come down the reader got the busy label, then
  // silence, then the same card they pressed. And an empty result can only
  // mean that: the pickers choose from the resident index and the last
  // branch of getCaseQuestions falls back to the whole bank, so six
  // questions are always found. Zero means the files behind them did not
  // arrive.
  //
  // IT HOLDS WHICH START FAILED, NOT THAT ONE DID. As a plain boolean it put
  // the line under all three doors, so pressing "answer those six" in the
  // training card printed a failure under the Cross-Training button further
  // down the page, which the reader had not touched and which was greyed out
  // for want of a discipline. A message belongs under the button that earned
  // it.
  const [poolFailed, setPoolFailed] = useState(null)
  // Both of these build a session out of the question pool, which is 450 KB
  // of questions, explanations and wrong-answer mappings. The pool is fetched
  // here, on the press, rather than imported at the top of the file: this
  // page is the first screen, and a reader who never starts a session should
  // never have paid for the questions. The chunk is the same one a chapter
  // loads, so a reader who has opened one already has it cached.
  async function startCase() {
    let ids = []
    // Rechecks are included in the SESSION and never in the card above it:
    // a belief closed three weeks ago is worth meeting again, and it is not
    // something currently believed, so printing it under that heading would
    // be a lie the card cannot recover from.
    try { ids = dueBeliefs({ includeRechecks: true }).map(b => b.id) } catch {}
    let rusty = []
    try { rusty = rustySkills().map(r => r.skillId) } catch {}
    if (!ids.length && !rusty.length) return
    setPoolFailed(null)
    setPoolLoading(true)
    try {
      const { getCaseQuestions } = await import("./questionPool")
      const qs = await getCaseQuestions(ids, { n: 6, skills: rusty })
      if (qs.length) setCaseSession(qs)
      else setPoolFailed("case")
    } catch (e) {
      console.warn("[case] the questions did not arrive", e)
      setPoolFailed("case")
    } finally { setPoolLoading(false) }
  }
  // THE SAME SESSION, ASKED ABOUT WHAT THE DIARY SAYS IS DUE.
  // startCase above takes the belief card's queue. This takes the merged
  // one, which is the diary in reviewSchedule.js first and the two older
  // queues for anything the diary has never seen, so the questions match
  // the number the row above actually printed. It sets the SAME state and
  // renders through the SAME branch: one kind of session, as before.
  async function startDue() {
    let ids = [], rusty = []
    try {
      const beliefs = dueBeliefs({ includeRechecks: true }).filter(b => beliefExists(b.id))
      let skills = []
      try { skills = dueSkills() } catch {}
      const list = mergeDue({ beliefs, skills })
      ids = list.filter(x => x.kind === "belief").map(x => x.id)
      rusty = list.filter(x => x.kind === "skill").map(x => x.id)
    } catch {}
    if (!ids.length && !rusty.length) return
    setPoolFailed(null)
    setPoolLoading(true)
    try {
      const { getCaseQuestions } = await import("./questionPool")
      const qs = await getCaseQuestions(ids, { n: 6, skills: rusty })
      if (qs.length) setCaseSession(qs)
      else setPoolFailed("case")
    } catch (e) {
      console.warn("[due] the questions did not arrive", e)
      setPoolFailed("case")
    } finally { setPoolLoading(false) }
  }

  // THE SAME SESSION, ASSEMBLED FROM THE WHOLE RECORD INSTEAD OF FROM THE
  // BELIEF FILE ALONE. startCase above is the belief card's door, and it is
  // scoped to that card's subject: beliefs first, and skills only once they
  // are rusty, which is a fortnight of silence away. This is the training
  // card's door, and the training card is the one object on this page that
  // reads the whole record, so its queue is both halves of the model: the
  // beliefs that are due, and the skills that have started to drift, six
  // days before the harsher test can see them.
  //
  // It sets the SAME state and renders through the SAME branch. A second
  // kind of session would be a second thing to maintain and a second thing
  // for a reader to learn, for a run of six questions built out of the two
  // queues that already exist.
  // startToday() used to live here: six questions built from the due
  // beliefs and the due skills, offered by a panel on the training card.
  // The panel is gone at Simone's request, and with it the only door to
  // this. It is not a loss worth keeping dead code for: startCase() below
  // builds the same kind of session out of the same two queues (due
  // beliefs plus the skills that have gone quiet) and it is offered from
  // the belief card, which is where a reader is already looking at the
  // things that need answering again.
  // NOTHING CHOSEN MEANS EVERYTHING. The start button used to be a grey
  // slab saying "Choose a terrain first" until a terrain was tapped: a
  // button that refuses the first press a new reader gives it. The whole
  // point of the match is questions from anywhere, so with no terrain
  // picked the deal is drawn from all of them, and the button says so.
  async function startCrossTraining() {
    const cats = ctCats.length ? ctCats : CATS.map(c => c.name)
    const modNs = MODULES.filter(m => cats.includes(m.cat) && !ctOff.includes(m.n)).map(m => m.n)
    setPoolFailed(null)
    setPoolLoading(true)
    try {
      // chapterPool: a cross-training run spans chapters and never asks
      // about beliefs, so it has no use for the belief index.
      const { getQuestionsForModules } = await import("./chapterPool")
      const qs = await getQuestionsForModules(modNs)
      // A NEW RUN HAS TO BE A NEW COMPONENT. PracticeSession deals its pack
      // once, in a lazy initialiser, so handing the same mounted session a
      // fresh array of questions changes nothing on screen. The counter is
      // its key, so a rematch remounts and the run starts at one life lost
      // of none rather than carrying the last one's scoreboard.
      if (qs.length) { setCtRun(r => r + 1); setCtSession(qs) }
      else setPoolFailed("cross")
    } catch (e) {
      console.warn("[cross-training] the questions did not arrive", e)
      setPoolFailed("cross")
    } finally { setPoolLoading(false) }
  }

  const prog = getProgress()
  // THE CARD IS NO LONGER AN INVITE WITH A WAY OUT.
  // "Not now" used to be honest: the questions were optional. They are not
  // any more, they are asked at the first chapter anybody opens, so a button
  // that says the reader can decline would be promising something the next
  // tap takes back. The card is now the early door to a thing that is
  // coming, and it is on screen exactly while the answers are missing.
  const showOnboardingInvite = !(profile && profile.level)
  const visited   = MODULES.filter(m => getModuleStats(m.n).visited).length
  const completed = MODULES.filter(m => getModuleStats(m.n).learnCompleted).length
  // The three answers, finally read by something. An empty or missing
  // profile yields an empty list and the engine falls through to the
  // catalogue order it always used.
  const recommended = (profile && Object.keys(profile).length
    ? (getRecommendation(profile) || {}).modules
    : null) || []
  // The three answers read as a season rather than as a list: where the
  // reader is along it, what is next, and the fixture at the end. Computed
  // once per render of the home page, and it reads the chapter stats and the
  // fixture record, both of which are resident. Null without a profile.
  // ── TODAY ────────────────────────────────────────────────────────────
  // Recomputed on the same key as the season, which is what changes when the
  // reader comes back from a chapter. `sheetBump` is the one thing that
  // forces a fresh sheet, and it only moves when the reader asks for another
  // three.
  const [sheetBump, setSheetBump] = useState(0)
  // ── THE DAY'S WORK IS NOT A GUESS DRESSED AS A PLAN ──────────────────
  //
  // The comment at the card says it renders nothing for a reader with no
  // record. Measured on a clean browser it renders "TODAY, New ground 0 of
  // 1, THE WORK, the lesson, Quadratic Equations", because with nothing to
  // deal from the pick falls back to the first chapter. Simone saw it and
  // said what it is: the site announcing today's session to somebody it has
  // never met, before the three questions that decide where they start.
  //
  // So the sheet is withheld until there is something real behind it:
  // either the three questions have been answered, or a skill has been
  // rated, which means they have already done some work here. Until then
  // the slot carries the invitation instead, which is the honest version of
  // the same card: it does not say what today is, it says how to find out.
  // ── DOES THIS PLACE KNOW YOU YET ─────────────────────────────────────
  // One test, two readers. A level answered or a single rated skill means
  // there is a record here, and everything that reports on a record, the
  // day's sheet above all, has something true to say. Nobody at all means
  // the opposite: no sheet, and instead the one thing a stranger needs,
  // which is a sentence saying what this is and a door to walk through.
  // It was a closure inside the sheet, which is where it was first needed.
  // It is a value now because the hero asks the same question.
  const knowsYou = useMemo(() => {
    if (profile && profile.level) return true
    try { return Object.keys(getAllSkills()).length > 0 } catch { return false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, visited, completed, sheetBump])
  const sheet = useMemo(() => {
    if (!knowsYou) return null
    try { return todaySheet(profile) } catch { return null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [knowsYou, profile, visited, completed, sheetBump])
  // The week, as volume. Seven days including today, rest days included, so a
  // week is not read as however many sessions happen to be in it.
  const week = useMemo(() => {
    try {
      const rows = lastDays(7)
      const t = totals(rows)
      const any = t.min || t.slides || t.reps || t.qs || t.fix
      // AND THE WEEK BEFORE IT, which is the only comparison a training diary
      // can honestly make. Nothing can say whether a week was good; the week
      // before it is a fact, and it is the fact every athlete's diary is
      // kept for. Carried only when that week had something in it, so a
      // second week is never compared against a blank.
      const prevRows = weekBefore(7)
      const p = totals(prevRows)
      const prevAny = p.min || p.slides || p.reps || p.qs || p.fix
      // ONE SCALE FOR BOTH WEEKS, worked out here rather than inside the
      // drawing: two rows of bars each scaled to their own biggest day are
      // two pictures that cannot be compared, which is the only thing the
      // second row is for.
      const scale = Math.max(1, ...rows.map(r => r.min), ...prevRows.map(r => r.min))
      // HAS THIS READER ALREADY LEARNED WHAT THE CARD IS? Counted over four
      // months rather than this week, because the question the card's intro
      // answers is asked once in a reader's life and not once a week. Five
      // sessions is the point at which the explanation has been read enough
      // times to be in the way.
      const known = sessionsIn(lastDays(120)) >= 5
      return { ...t, sessions: sessionsIn(rows), any: !!any, days: rows, scale,
               usual: usualSession() || 0, known,
               prev: prevAny ? { ...p, sessions: sessionsIn(prevRows), days: prevRows } : null }
    } catch { return null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visited, completed, sheetBump])

  // DOES THE SHEET ALREADY OPEN THE CHAPTER THE SEASON NAMES? If it does,
  // the strip above gives up its button: two doors into the same room, one
  // of them saying "Back into Functions" and the other "Start a run of 16",
  // is a choice nobody asked for and the reader has to read both to find out
  // they are the same place.
  // THE DAY, SAID ONCE, AT THE TOP OF THE CARD. A training diary that does
  // not know what day it is reads as a brochure, and the card underneath is
  // about today. en-GB rather than the browser's locale because every other
  // word on this page is English and a card that says "mercoledì 27 novembre"
  // over "Three things, in the order of a session" is two voices.
  const todayWords = useMemo(() => {
    try {
      return new Date().toLocaleDateString(L("en-GB", "it-IT"),
        { weekday: "long", day: "numeric", month: "long" })
    } catch { return "" }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visited, completed, sheetBump])
  // The run of days for the top bar, counted from the diary. See the comment
  // in TrainingSnapshot: one number, and one that can be checked.
  const dayStreak = useMemo(() => {
    try { return streakFrom() } catch { return 0 }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visited, completed, sheetBump])
  const upNext = pickUpNext(MODULES, recommended)
  const upNextModN = upNext.kind !== "mastered" ? upNext.mod.n : null
  // The front page's door, built once and placed by width: see the hero.
  const frontDoor = landing ? (
    <FrontDoor known={knowsYou || visited > 0}
      asks={!(profile && profile.level) && visited === 0 &&
            (() => { try { return onboardingInviteDue() } catch { return false } })()}
      onEnter={() => onEnterTraining && onEnterTraining()}
      upNext={upNext} onOpen={n => openModule(n)}
      visited={visited} streak={dayStreak}
      rated={(() => { try { return Object.keys(getAllSkills()).length } catch { return 0 } })()}
      ink={ink} ink2={ink2} bdr={bdr} card={card} darkMode={darkMode}/>
  ) : null

  // THE FOUR PARTS, DECLARED ONCE. THE NAMES ARE SIMONE'S, ON THE FOURTH
  // ATTEMPT, AND THEY ARE BETTER THAN ANY OF MINE.
  //
  // Mine, in order: Where you stand / The gym / Cross-Training / About this
  // place; then Your file / The twenty-two / Everything at once / Why it
  // exists; then What your answers show / The work itself / No warning. The
  // first eight named the CONTAINER instead of the thing inside it, and the
  // third set over-corrected into description: accurate, flat, and with
  // nothing in them a reader would repeat.
  //
  // His four are a single extended metaphor, and the metaphor is the one
  // the opening essay already runs on. The essay says a mathematician is an
  // athlete and that the part school leaves out is the MATCH. So:
  //   01 YOUR MATHEMATICAL MIND - the thing being trained, named as a mind
  //      rather than as a file or a position. Nothing else on the web
  //      offers to show you yours.
  //   02 THE TRAINING GROUND - where an athlete works. House vocabulary
  //      already: the chapters were called the training ground long before
  //      the parts had names.
  //   03 THE REAL MATCH - Cross-Training, named by what it IS in that same
  //      metaphor, and the line the essay has been building to. A chapter
  //      test cannot be a match. This can.
  //   04 THE KAUS OF KAUS - a kaus is the reason behind what you did, which
  //      is the first sense in the lexicon this part contains. So the name
  //      is the question the part answers, said in the site's own word.
  //
  // The arc is: who you are, where you train, where it counts, and why any
  // of it exists. The sentence above the four doors says exactly that, in
  // plain words, so the metaphor never has to be decoded.
  //
  // Each carries the line shown under it in the introduction, and a short
  // form for the side rail and the docked strip, where the four full names
  // want six hundred pixels.
  const PARTS = [
    // FOUR LINES, ONE SENTENCE EACH, AND EVERY WORD DOING WORK.
    // Simone, on the four doors: the cards are nice and colourful, the one
    // thing is the text inside, it is small, boring, and it does not excite
    // me to read it, graphically or in what it says; it has to be clear and
    // explain properly and also matter at every word. The lines before this
    // were inventories: four, five, six things each, joined with commas,
    // which is the shape of a contents page and reads at the speed of one.
    // Each is one sentence now, the four are built the same way so they
    // read as a set, and the phrase that carries the claim is set in the
    // part's own colour at full weight.
    { id:"you",   n:"01", name:L("Your mathematical mind", "La tua mente matematica"), short:L("Your mind", "La tua mente"),   col:sage, colT:sageT,
      blurb:L(<>The shape your answers make, the ideas that <b style={{ color:sageT, fontWeight:800 }}>keep
        catching you</b>, and how much of the map is already yours.</>,
        <>La forma delle tue risposte, le idee che <b style={{ color:sageT, fontWeight:800 }}>continuano
        a fregarti</b>, e quanta parte della mappa è già tua.</>) },
    { id:"gym",   n:"02", name:L("The training ground", "Il campo di allenamento"),    short:L("Training", "Allenamento"),    col:warm, colT:warmT,
      blurb:L(<>Twenty-two chapters. The <b style={{ color:warmT, fontWeight:800 }}>problem lands in your
        hands first</b>, and the formula arrives after.</>,
        <>Ventidue capitoli. Il <b style={{ color:warmT, fontWeight:800 }}>problema ti arriva in mano
        per primo</b>, e la formula dopo.</>) },
    { id:"cross", n:"03", name:L("The real match", "La partita vera"),         short:L("The match", "La partita"),   col:sand, colT:sandT,
      blurb:L(<>Questions from anywhere you point it, with <b style={{ color:sandT, fontWeight:800 }}>nothing
        above them</b> telling you which tool to reach for.</>,
        <>Domande da dove vuoi tu, senza <b style={{ color:sandT, fontWeight:800 }}>niente sopra</b>{" "}
        che ti dica quale strumento usare.</>) },
    { id:"about", n:"04", name:L("The kaus of Kaus", "La kaus di Kaus"),       short:L("The kaus", "La kaus"),    col:sage, colT:sageT,
      // IT USED TO SAY THAT THIS WAS THE ONE PART ABOUT ME RATHER THAN
      // ABOUT YOU, which is the one thing about this section that gives a
      // reader no reason at all to open it. Simone: "non ha senso, e
      // brutto, stupido, non interessante, e poi invece nella quarta
      // sezione ci stanno tante cose interessanti che vale la pena
      // menzionare". There are two of them: why the thing was built at
      // all, and the only place on the site where the reader answers back.
      blurb:L(<>Why this was built, in full, and the one place here where
        you <b style={{ color:sageT, fontWeight:800 }}>get to answer back</b>.</>,
        <>Perché è nato tutto questo, per intero, e l'unico posto qui dove{" "}
        <b style={{ color:sageT, fontWeight:800 }}>puoi rispondere tu</b>.</>) },
  ]
  // ── WHERE THE FOUR DOORS GO, NOW THAT THE PARTS LIVE IN TWO PLACES ────────
  // On the front page the four doors used to scroll down the same page. Three
  // of the four parts have moved into the training ground, so three of the
  // doors now lead there, each to the place its own words name, and the
  // fourth still scrolls, because the kaus of Kaus is the front page's own
  // last section.
  const onLandingDoor = id => {
    if (id === "you")   { openSkills && openSkills("shape"); return }
    if (id === "gym")   { onEnterTraining && onEnterTraining("gym"); return }
    if (id === "cross") { onEnterTraining && onEnterTraining("cross"); return }
    document.getElementById(id)?.scrollIntoView({ behavior: glide() })
  }
  // ── AND WHAT THE TRAINING GROUND'S OWN BAR CARRIES ─────────────────────
  // Three places on the page and one off it. The day's work at the top, the
  // chapters, the match; and the skills page, which is the reader's record
  // and the one other place a reader in here goes. Short names, because the
  // strip on a phone has 358 pixels for all four.
  const TRAIN_PARTS = [
    { id:"you",    short:L("Today", "Oggi"),       name:L("Today's work", "Il lavoro di oggi"),        col:sage, colT:sageT },
    { id:"gym",    short:L("Chapters", "Capitoli"),    name:L("The twenty-two chapters", "I ventidue capitoli"), col:warm, colT:warmT },
    { id:"cross",  short:L("The match", "La partita"),   name:L("The real match", "La partita vera"),      col:sand, colT:sandT },
    { id:"skills", short:L("Your skills", "Le tue abilità"), name:L("Your skills", "Le tue abilità"),         col:sage, colT:sageT,
      onClick: () => openSkills && openSkills("map") },
  ]
  // The chapters currently in the mix, as a list rather than only a number:
  // the deck under the terrain picker draws them, and the button counts
  // them, and two separate filters over the same condition is how those
  // two end up disagreeing.
  // Everything the chosen terrains hold, which is what the deck draws,
  // and the part of it actually in the deal, which is what the button
  // counts and what the session is built from.
  const ctMods = MODULES.filter(m => ctCats.includes(m.cat))
  const ctModsOn = ctMods.filter(m => !ctOff.includes(m.n))
  const ctModCount = ctModsOn.length
  // Ready unless terrains were chosen and every chapter in them switched off.
  const ctReady = ctCats.length === 0 || ctModCount > 0
  // Whether THIS deal would end on a last one. The run closes on the
  // weakest skill the chosen chapters ask about, so the promise is only
  // made when the reader has a rating on one of them. See pickBoss in
  // chapterPool.js.
  const ctEndsOnWeakest = (() => {
    if (!ctModCount) return false
    try {
      const ns = new Set(ctModsOn.map(m => m.n))
      return Object.keys(getAllSkills() || {}).some(id => ns.has(chapterOf(id)))
    } catch { return false }
  })()

  const [piScript] = useState(buildPiScript)

  // "Back to Modules" from inside a chapter (Module.jsx) returns to the
  // training ground scrolled to the category the chapter belongs to, rather
  // than dumping the reader back at the hero section to re-scroll past
  // everything above it. App.jsx keeps passing the last-open module number
  // even after leaving it, so this only fires on a genuine return from a
  // chapter and not on the first visit of a session, where scrollToModule
  // is null.
  useEffect(() => {
    // Everything else arrives at the top of this page. Measured: it did not.
    // The case runs past three thousand pixels, and when it handed over, the
    // window kept the scroll position it already had, so a first-time visitor
    // who pressed "Come in" at the foot of that page landed in the middle of
    // the training ground, below the one screen that says what this is. Any
    // mount with nowhere particular to go starts at the top.
    if (!scrollToModule) {
      try {
        window.scrollTo({ top: 0, behavior: "instant" })
        document.documentElement.scrollTo({ top: 0, behavior: "instant" })
      } catch { window.scrollTo(0, 0) }
      return
    }
    const mod = MODULES.find(m => m.n === scrollToModule)
    if (!mod) return
    const t = setTimeout(() => {
      document.getElementById(`cat-${mod.cat}`)?.scrollIntoView({ behavior:glide(), block:"start" })
    }, 120)
    return () => clearTimeout(t)
  }, [])

  // Cross-Training takeover: the same page chrome (max width, padding) as
  // the rest of Home, with the shared PracticeSession in place of the
  // normal dashboard, exactly as Module.jsx does for a single chapter's
  // practice. It touches none of App.jsx's routing, being local state
  // inside Home, which is the simplest way to add a second kind of session
  // without a new top-level screen. The way out of a run is the one solid
  // button on the screen before the options appear, because a 1px grey
  // outline on cream is the styling this project uses for things meant to
  // be ignored.
  if (caseSession) {
    return (
      <div style={{ maxWidth:1180, margin:"0 auto", padding:"2rem clamp(16px,3vw,2rem) 6rem" }}>
        <BackPill onClick={() => setCaseSession(null)}
          style={{ marginBottom:"1.8rem" }} hue={warm} dark={darkMode}>
          {L("Back to training ground", "Torna al campo di allenamento")}
        </BackPill>
        <Suspense fallback={<SessionLoading dark={darkMode}/>}>
        <PracticeSession questions={caseSession} dark={darkMode}
          onDone={() => setCaseSession(null)} doneLabel={tr("Back to training ground", "Torna al campo di allenamento")}/>
        </Suspense>
      </div>
    )
  }

  if (ctSession) {
    return (
      <div style={{ maxWidth:1180, margin:"0 auto", padding:"2rem clamp(16px,3vw,2rem) 6rem" }}>
        {/* NOT "back to the training ground". That is the name of part 02,
            the twenty-two chapters, and leaving a mixed run does not go
            there: it goes back out to the page this section lives on.
            Cross-Training is part 03, the real match, so leaving it is
            leaving the match, and the label says what it does. */}
        <BackPill onClick={endCrossTraining}
          style={{ marginBottom:"1.8rem" }} hue={warm} dark={darkMode}>
          {L("Back out of the match", "Esci dalla partita")}
        </BackPill>
        <Suspense fallback={<SessionLoading dark={darkMode}/>}>
        {/* THE MATCH HAD NO REMATCH. Three lives gone at question four of
            a mixed run left one button, the way out, and the deal that was
            just chosen is still sitting right there. onRetry re-deals the
            same terrains: a different sixteen out of the same chapters,
            because the pick is weighted and the chapters hold far more
            than one run. */}
        <PracticeSession key={`ct-${ctRun}`} questions={ctSession} dark={darkMode} kind="cross"
          onDone={endCrossTraining} onRetry={startCrossTraining}
          doneLabel={tr("Back out of the match", "Esci dalla partita")}/>
        </Suspense>
      </div>
    )
  }

  return (
    <div className="kaus-home-col" style={{ maxWidth:1180, margin:"0 auto", padding:"2rem clamp(16px,3vw,2rem) 6rem" }}>

      {train && (
        <TrainHead ink={ink} ink2={ink2} bdr={bdr} card={card} warmT={warmT} sageT={sageT}
          darkMode={darkMode} known={knowsYou} hasSheet={!!sheet}
          onLanding={onOpenLanding} onSkills={() => openSkills && openSkills("map")}/>
      )}
      {train && (
        <div style={{ marginBottom:"2.6rem" }}>
          <PartMark id="you"/>
          {/* THE DAY'S WORK, FIRST THING IN THE PLACE YOU CAME TO WORK.
              These cards used to live in the second column of the front
              page's opening, beside the argument for the place, which on a
              phone meant the session for today came after the manifesto. In
              the training ground they are the opening: the plan for today,
              or the three questions that make one, and the record they are
              building. */}
          <div className="kaus-train-work">
            <style>{`
              /* Two cards of one height on a wide screen, so the pair reads
                 as one row of a dashboard and not as two boxes that happen
                 to start at the same line; on a phone they stack and keep
                 their own heights. */
              .kaus-train-work { display: grid; gap: 1.2rem; align-items: stretch;
                grid-template-columns: minmax(0, 1fr); }
              @media (min-width: 900px) {
                .kaus-train-work { grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); }
              }
              .kaus-train-work > .ktw-main,
              .kaus-train-work > .ktw-side { display: flex; flex-direction: column; gap: 1.2rem; min-width: 0; }
              .kaus-train-work > .ktw-main > *:first-child,
              .kaus-train-work > .ktw-side > *:first-child { flex: 1 1 auto; }
            `}</style>
            <div className="ktw-main">
              {/* The slot the day's sheet would have filled. One of the two
                  is always here, never both: either the site knows enough to
                  name today's work, or it asks the three questions that let
                  it. In the training ground that second case is the reader
                  who walked past the questions on the way in, so the offer
                  is the first thing they meet, and it can be sent away. */}
              {!sheet && offerDue && (
                <OnboardingOffer ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm}
                  darkMode={darkMode} onOpen={openOnboarding} onGone={() => setOfferGone(1)}/>
              )}
              {!sheet && !offerDue && (
                <NextStep upNext={upNext} onOpen={n => openModule(n)} ink={ink} ink2={ink2}
                  bdr={bdr} card={card} warmT={warmT} darkMode={darkMode}/>
              )}

              {/* ── THE SESSION FOR TODAY ───────────────────────────────────
                  It used to be the lower half of a card whose upper half was
                  the season, with a head over both of them naming the day and
                  explaining what the two parts were. With the season gone
                  that head was a third voice saying "Today" over a card that
                  already says it, so the card is the card: Today draws its own
                  frame and carries the day in its own header.
                  It renders nothing for a reader with no record, so a first
                  visit is untouched. */}
              {sheet && (
                <Today sheet={sheet} dark={darkMode} week={week} day={todayWords} stretch
                  onFresh={() => { try { newSheet(profile) } catch {} ; setSheetBump(b => b + 1) }}
                  onGo={go => {
                    if (!go) return
                    if (go.to === "repair") { onOpenRepair && onOpenRepair(go.id || null); return }
                    // EVERY DOOR LANDS WHERE ITS LABEL SAYS. "Put me on" opens
                    // the fixture, "Train Functions" opens the run, "Back into
                    // Functions" opens the slide they stopped on. All three
                    // used to call openModule(n) and drop the reader on the
                    // chapter door, one or two taps short of the thing they
                    // had just pressed a button for.
                    if (go.to === "chapter" || go.to === "fixture") {
                      openModule(go.n, { mode: go.mode, at: go.at })
                      return
                    }
                  }}/>
              )}
            {/* A CARD WITH NOTHING ON IT IS NOT AN INTRODUCTION.
                This card is a readout, and for somebody who has never
                answered anything it reads "Not rated yet" under a rank
                they have not earned, four screens into their first
                visit, two thousand pixels above the section that says
                what a rank even is. It was the first empty widget on
                the page and it was in the hero.
                It is worth keeping for everybody who has a record: it
                is their own number in the first screen. So it waits for
                one. The moment a chapter has been opened it is back. */}
            </div>
            {/* THE RECORD BESIDE THE WORK. On a wide screen the card and the
                one-row reminder under it stand in a column of their own to
                the right of the day's sheet, which is where a scoreboard
                sits beside a training plan; on a phone they follow it. */}
            {(
            <div className="ktw-side">
            {/* AND BEFORE THERE IS A RECORD, THE SIX WAYS IN. A new reader on
                a wide screen had the day's card on the left and an empty
                column beside it; the discipline index is exactly what that
                reader needs next, and on a phone it already stands above the
                catalogue (see DisciplineIndex), so a desktop puts it here. */}
            {/* THE CARD FOR EVERYBODY IN HERE. It was held back until a
                chapter had been opened, because on the old combined home a
                stranger met "Not rated yet" four screens into a page about
                something else. In the training ground it is the scoreboard
                of the place they have just walked into, rank one of nine is
                exactly what a first visit should be told, and it keeps the
                right half of the screen from standing empty. */}
            {(
              <TrainingSnapshot ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm}
                sand={sand} darkMode={darkMode} compact/>
            )}
            {/* And under the card, only when there is something to say: one
                row for the reader who came back today. It renders nothing
                at all when the diary is empty, and nothing at all before
                the first chapter has been opened, so the first screen a new
                visitor sees is exactly the one Simone built. */}
            {/* BACK TODAY IS THE SHEET'S FIRST ROW, SAID TWICE. This card
                reads "1 thing worth meeting again, one skill going quiet"
                over a SIX QUESTIONS button; the sheet directly above it
                reads "Arithmetic Sequence has gone quiet, 3 of them" over
                a door into that chapter. Two cards, one fact, one of them
                with a button that does something slightly different, which
                is the worst way for a page to repeat itself. It stays for
                the reader the sheet cannot serve, and stands down when the
                sheet is on the page. */}
            {visited > 0 && !(sheet && sheet.items && sheet.items.length) && (
              <DueToday onStart={startDue} busy={poolLoading}
                ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm} darkMode={darkMode}/>
            )}

            </div>
            )}
          </div>
          <PartRail parts={TRAIN_PARTS} doors={false} nav ink={ink} bdr={bdr} card={card}
            warmT={warmT} sageT={sageT} sandT={sandT} darkMode={darkMode}/>
        </div>
      )}
      {landing && (
      <div style={{ display:"flex", justifyContent:"flex-end", alignItems:"center", marginBottom:"2rem" }}>
        <div style={{ display:"flex", gap:"1rem", alignItems:"center" }}>
          {/* THE STREAK WAS PRINTED TWICE, TWO HUNDRED PIXELS APART: here,
              as a flame in the top corner, and inside the training card as
              "3 days in a row" beside the skills counted. The card is where
              the record lives and where the number can be read against
              something, so the corner gives it up. It also means the page
              no longer opens on a lone statistic floating above everything
              else. */}
          {/* No rating in this corner. The overall rating appears exactly
              once on this page, in the middle of the shape it is the
              average of, and a printing here would carry no scale and no
              context. */}
        </div>
      </div>
      )}

      {/* Hero: text on the left, a compact training card on the right, so
          the training-as-sport idea shows up in the STRUCTURE of the very
          first screen and not only in the paragraph copy, and there is
          something to look at besides scrolling through text. */}
      {/* THE CLIPPING MOVED OFF THIS BOX AND ONTO THE BLOBS.
          overflow:hidden here is what kept the two glows from pushing the
          page sideways, and it also silently killed position:sticky on the
          column inside it, because a sticky element sticks to its nearest
          scrolling ancestor and this box does not scroll. The glows are
          now clipped by a layer of their own, which is all the clipping
          was ever for, and the card column can follow the argument down. */}
      {landing && (
      <div style={{ position:"relative", marginBottom:"clamp(1rem, 4vw, 2.8rem)" }}>
        {/* Soft glow blobs, decorative and aria-hidden, the same device
            other cards on this page use. The name mounts straight
            inside this relative container and shares this exact background,
            so it has no card of its own. */}
        {/* THE GLOW HAD AN EDGE. It was two blurred discs half outside a
            clipping box with a rounded corner, so the warm one was cut off
            along the top and the left of the hero and drew a pale
            rectangle with a rounded corner behind the name: on a phone it
            ended in a hard line across "is an athlete". Two radial washes
            now, each fading to nothing before it reaches any edge, so there
            is nothing for a clip to cut. */}
        <div aria-hidden="true" style={{ position:"absolute", inset:0, pointerEvents:"none",
          background: [
            `radial-gradient(380px 300px at 300px 230px, ${warm}${darkMode ? "24" : "17"} 0%, ${warm}00 80%)`,
            `radial-gradient(360px 300px at calc(100% - 280px) 260px, ${sage}${darkMode ? "20" : "12"} 0%, ${sage}00 80%)`,
          ].join(", ") }}/>

        {/* ON A PHONE, A READER WITH A RECORD WAS SHOWN THE PITCH FIRST,
            EVERY SINGLE TIME.
            The hero is two columns: the argument on the left, the hurdle
            track and the training card on the right. On a desktop both are
            above the fold and the order is right. On a phone the columns
            stack in source order, so somebody who has trained here before
            opened the app and got the wordmark, the thesis, "every
            mathematician is an athlete" and a hundred and seventy words of
            why this exists, with their own rank, rating and streak three
            screens below it. A returning reader does not need to be sold
            the place again; they came to train, and the first thing they
            should meet is where they are. One CSS order flip at phone
            width, applied only when there is a record to show, and nothing
            moves on a desktop or for a first visit. */}
        {/* AND ON A DESKTOP, THE COLUMN BESIDE THE ARGUMENT RAN OUT.
            The right column is one card tall and the left one is the whole
            opening, so from the promise card downwards there were six
            hundred pixels of empty paper beside the text. It was not
            visible while a second card stood there, and the second card is
            now kept for readers who have a record to put in it.
            Sticky rather than another card: the staircase is the picture
            of the argument being made beside it, so it stays beside it,
            and releases at the end of the hero. */}
        {/* THE PICTURE STILL STICKS, BUT UNDER THE BAR AND NOT BEHIND IT.
            It stuck at 1.5rem, and the bar that carries the door once the
            door has scrolled away is sixty pixels tall, so the top of the
            card, "Mind, in motion", slid underneath it and stayed there for
            as long as the argument beside it lasted. Simone saw exactly
            that. It now sticks at 88px, clear of the bar with room to
            spare, and only on a desktop, where it sits beside the text. */}
        <style>{`
          @media (min-width: 960px) {
            .kaus-mind-stick { position: sticky; top: 88px; }
          }
        `}</style>
        <div className="kaus-hero"
          style={{ position:"relative", display:"flex", gap: wideHero ? "3rem" : "2.6rem",
                   flexWrap: wideHero ? "nowrap" : "wrap",
                   alignItems: wideHero ? "stretch" : "flex-start" }}>
          <motion.div initial={{ opacity:0, y:24 }} animate={{ opacity:1, y:0 }}
                      transition={{ duration:0.5 }}
                      style={wideHero ? { flex:"1.55 1 0", minWidth:0, maxWidth:700 }
                                      : { flex:"2 1 480px", minWidth:0, maxWidth:680 }}>
            {/* The name is the literal opening line of this column, left
                aligned with everything under it, rather than a centred
                banner sitting above both columns. */}
            {/* The name, and beside it the one control that changes the
                language of everything under it. */}
            <div style={{ display:"flex", alignItems:"flex-start", justifyContent:"space-between", gap:"1rem" }}>
              <KausName warm={warm} sage={sage} darkMode={darkMode}/>
              <LangSwitch dark={darkMode} hue={textSafe(sage, darkMode)} style={{ marginTop:"0.9rem", flexShrink:0 }}/>
            </div>

            {/* The promise, directly under the name, before anything else is
                claimed. It is built as a contrast, so it is set as one: the
                first half is what every other app already does and sits in
                the quieter ink, the second half is the only sentence here
                that nothing else says and carries the colour. The same
                device labels the two halves of the line on the share image,
                so a reader arriving from a pasted link meets the shape
                twice. Set below the display heading that follows it, since
                two statements competing at the same size is neither. */}
            {/* ── THE OPENING CHORD ────────────────────────────────────
                SEDUCTION BEFORE MECHANISM, AND THAT ORDER IS SIMONE'S.
                The promise card used to stand here, first thing under the
                name: six lines of body text in a box, explaining how the
                thing works to somebody who did not yet want it. Simone, on
                the first impression a stranger gets: organise the first page
                so that a user arriving learns what the site is and is
                fascinated, in an interesting way.
                So the arresting line goes first. "Every mathematician is an
                athlete" is the best sentence this project owns and it needs
                no setup, and the two paragraphs under it earn the claim with
                a football pitch and a tennis court before a word of
                mathematics is asked of anybody. The card follows, where it
                reads as the answer to the question those paragraphs raise
                rather than as a preface nobody requested. */}
            {/* THE EYEBROW IS GONE. It read "22 chapters · train your mind",
                which is a tagline: a count the page states properly four
                screens down, and an instruction nobody needs. Above a
                display line as good as the one under it, a small grey
                caption only delays it. */}
            {/* A display serif at this size needs negative tracking, which
                the wordmark above and every section title on this page
                already carry. clamp keeps the desktop setting identical and
                lets it down gracefully: a fixed 3.3rem overflows its own
                column on a phone and clips "Every mathematician". */}
            {/* h2, not h1. Two h1 elements on one page make a screen reader
                announce two page titles and read as a flat outline to
                anything that parses the document. The name is the title;
                this is the first section under it. Nothing visual changes,
                because the type is set inline here and not by the tag. */}
            <h2 style={{ fontFamily:"'Fraunces',serif", fontSize:"clamp(2.15rem,8.2vw,3.3rem)",
                         // 400 was the lightest weight on the whole page,
                         // on the largest words on it.
                         fontWeight:600, letterSpacing:"-0.02em",
                         // 2rem under it, not 1.3: the rule drawn under
                         // "is an athlete" hangs below the line box, and at
                         // 1.3 the first paragraph of the case touched it.
                         color:ink, lineHeight:1.05, margin:"0 0 2rem" }}>
              <span style={{ display:"block", color:ink2, fontSize:"0.82em",
                             letterSpacing:"-0.015em" }}>{L("Every mathematician", "Ogni matematico")}</span>
              {/* The second line runs the palette across itself, warm at the
                  start and sage at the finish, the same two colours the track
                  underneath runs between, so the words and the drawing are one
                  object. The flat colour is kept as the fallback: a browser
                  without background-clip gets accent-coloured type rather
                  than nothing. */}
              <span style={{ position:"relative", display:"inline-block",
                             fontStyle:"italic", marginTop:"0.1rem",
                             paddingBottom:"0.12em" }}>
                <span style={{ color: warmT,
                  // Two colours, not three. The ochre in the middle is a pale
                  // ink and every letter that landed on it dropped out of the
                  // line. Warm holds for the first third, turns over the
                  // middle, and the last third is the sage the finish line is
                  // drawn in, so the sentence itself runs the track.
                  backgroundImage:`linear-gradient(96deg, ${warmT} 0%, ${warmT} 30%, ${sageT} 78%, ${sageT} 100%)`,
                  WebkitBackgroundClip:"text", backgroundClip:"text",
                  // NO TEXT SHADOW HERE. With the fill transparent and the
                  // background clipped to the glyphs, a shadow is painted
                  // UNDER letters that have no fill of their own, so a white
                  // one shows straight through them and the middle of the
                  // word turns pale. Measured on screen: "athl" dropped two
                  // steps of contrast against the paper.
                  WebkitTextFillColor:"transparent" }}>
                  {L("is an athlete", "è un atleta")}
                </span>
                <TrackRule warm={warm} sage={sage} sand={sand} dark={darkMode}/>
              </span>
            </h2>
            {/* THE DOOR, ON A PHONE AND A TABLET: straight under the claim,
                the full width, with clear space under it before the
                argument starts, so it reads as the thing this screen is for
                and not as one more paragraph. */}
            {!wideHero && (
              <div style={{ margin:"0.4rem 0 2.6rem", maxWidth:600 }}>{frontDoor}</div>
            )}
            {/* ── THE CASE, BEHIND ONE PRESS, ON A PHONE ────────────────
                A first-time visitor does not see this page at all now: the
                four intro cards are the front door, and they say what this
                is in about forty words with a picture each. So everybody
                reading this column has been here before, and what they came
                back for is at the bottom of it.
                The argument is two and a half screens in a 268px column. It
                is the best writing on the site and it stays whole, one press
                away, with its own two folds inside it for the reader who
                wants all of it. What the top of the phone screen carries
                instead is the name, the claim, and the way in.
                A desktop column is 665px wide and reads it in three, which
                is what it was written for: this wrapper does not exist
                there. */}
            {/* 300 and not 200. The fade covers the last 120px of whatever
                the fold shows, so at 200 three quarters of the visible text
                sat under it and the best sentence on the page, that
                mathematicians are no different, was greyed out at the cut.
                300 leaves the whole opening paragraph in full ink and spends
                the fade on what comes after it, which is what a fade is
                for. */}
            <FoldOnPhone ink={ink} ink2={ink2} bdr={bdr} card={card} darkMode={darkMode}
              more="The case for all this" sec={L("The case", "Il manifesto")} height={300}>
            <motion.p initial={{ opacity:0, y:12, x:-8 }} animate={{ opacity:1, y:0, x:0 }}
              transition={{ duration:0.5, delay:0.45, ease:"easeOut" }}
              style={{ fontSize:"1.22rem", fontWeight:500, color:ink, lineHeight:1.7, marginBottom:"0.9rem" }}>
              {L(<>Football players train every day: sprints, technique, tactics.
              Tennis players hit a thousand forehands before they ever play a point that
              counts.{" "}
              <strong style={{ color:ink, fontWeight:700 }}>Mathematicians are no
              different.</strong></>,
              <>I calciatori si allenano ogni giorno: scatti, tecnica, tattica. I tennisti
              tirano mille dritti prima di giocare un punto che conta.{" "}
              <strong style={{ color:ink, fontWeight:700 }}>I matematici non sono
              diversi.</strong></>)}
            </motion.p>


            {/* THE WRITING THAT WAS HERE BEFORE IS BACK, AND IT IS BACK
                BECAUSE IT WAS BETTER.
                What I put here instead stated the same things and stated
                them badly: a paragraph on formulas being issued, then the
                five things everybody believes gathered into one block with
                an answer under each. Simone, on that block: it sounds
                artificial, say them naturally while you are talking, and do
                not say five, only the ones that belong in the sentence you
                are already writing.
                He is right, and the proof is the paragraph below, which was
                on this page months ago and was cut only because the opening
                essay existed to carry it. It kills two of the five without
                ever naming them: the formula to memorise with the exercise
                built under it, and the hundred things a day nobody notices
                are this subject. The third, that you have to be born with
                it, belongs to the athlete, so the athlete answers it. */}
            {/* THE MANIFESTO IS THE POINT AND IT IS ALSO THREE SCREENS. On a
                phone the pull quote opens at its first lines with the rest one
                press away, so the chapters are reachable in a screen and a half
                instead of five. On a desktop this wrapper does not exist. */}
            <FoldOnPhone ink={ink} ink2={ink2} bdr={bdr} card={card} darkMode={darkMode}
              more="The rest of the case" height={300}>
            <motion.div className="kaus-pullquote"
              initial={{ opacity:0, y:14, x:10, rotate:-1.1 }}
              animate={{ opacity:1, y:0, x:0, rotate:-0.6 }}
              whileHover={{ scale:1.015, rotate:0 }}
              transition={{ duration:0.55, delay:0.62, ease:"easeOut" }}
              style={{ borderLeft:`4px solid ${warm}`,
                margin:"1.2rem 0 1.2rem -0.15rem",
                background:darkMode ? "rgba(200,96,42,0.10)" : "rgba(200,96,42,0.07)",
                borderRadius:"0 10px 10px 0", padding:"1rem 1.2rem 1rem 1.25rem",
                cursor:"default" }}>
              <p style={{ fontSize:"1.32rem", fontWeight:500, color:ink, lineHeight:1.62,
                          margin:0 }}>
                {L(<>Somewhere along the way, mathematics stopped being explained and started
                being issued: a formula to memorise, and directly beneath it the exercise
                built so that formula drops straight in. You can fill a whole page that way
                and still not know where the formula came from, how it actually works, or
                when it stops working. No wonder it sounds abstract, distant, technical.{" "}
                <em style={{ fontStyle:"italic", fontWeight:700 }}>It is not.</em>{" "}
                It is{" "}
                <strong style={{ color:warmT, fontWeight:700 }}>the language the universe
                actually speaks</strong>: a bridge that holds, a planet’s orbit, the interest
                quietly compounding in your account. Know it well enough and those stop being
                things that merely happen around you.{" "}
                <strong style={{ color:ink, fontWeight:700 }}>You start seeing why they
                happen</strong>, including the hundred you use every day without ever
                noticing they were mathematics at all.</>,
                <>A un certo punto la matematica ha smesso di essere spiegata e ha cominciato
                a essere consegnata: una formula da imparare a memoria e, subito sotto,
                l'esercizio costruito apposta perché quella formula ci entri dritta. Puoi
                riempire una pagina intera così e non sapere ancora da dove arriva la formula,
                come funziona davvero, o quando smette di funzionare. Non c'è da stupirsi se
                sembra astratta, lontana, tecnica.{" "}
                <em style={{ fontStyle:"italic", fontWeight:700 }}>Non lo è.</em>{" "}
                È{" "}
                <strong style={{ color:warmT, fontWeight:700 }}>la lingua che l'universo
                parla davvero</strong>: un ponte che regge, l'orbita di un pianeta, gli
                interessi che crescono in silenzio sul tuo conto. Conoscila abbastanza bene e
                quelle cose smettono di succederti semplicemente intorno.{" "}
                <strong style={{ color:ink, fontWeight:700 }}>Inizi a vedere perché
                succedono</strong>, comprese le cento che usi ogni giorno senza esserti mai
                accorto che erano matematica.</>)}
              </p>
            </motion.div>
            </FoldOnPhone>

            <motion.p initial={{ opacity:0, y:12, x:8 }} animate={{ opacity:1, y:0, x:0 }}
              transition={{ duration:0.5, delay:0.78, ease:"easeOut" }}
              style={{ fontSize:"1.22rem", fontWeight:500, color:ink, lineHeight:1.7,
                marginBottom:"1.3rem", marginLeft:"0.9rem" }}>
              {L(<>Nobody ever got stronger watching someone else lift, and nobody ever walked
              into a gym already strong. It takes drills, repetition, and the part school
              always skips:{" "}
              <strong style={{ color:ink, fontWeight:700 }}>real matches</strong>. Which is
              the whole aim here: not a larger pile of formulas, but the reasoning that lets
              you walk into a problem{" "}
              <strong style={{ color:ink, fontWeight:700 }}>you have never seen, with no
              formula for it</strong>, and work your way to one.</>,
              <>Nessuno è mai diventato più forte guardando un altro sollevare pesi, e nessuno
              è mai entrato in palestra già forte. Servono esercizi, ripetizione, e la parte
              che la scuola salta sempre:{" "}
              <strong style={{ color:ink, fontWeight:700 }}>le partite vere</strong>. Ed è
              tutto lo scopo di questo posto: non un mucchio più grande di formule, ma il
              ragionamento che ti fa entrare in un problema{" "}
              <strong style={{ color:ink, fontWeight:700 }}>che non hai mai visto, senza una
              formula pronta</strong>, e arrivarci da solo.</>)}
            </motion.p>

            {/* AND NOW THE MECHANISM, WHICH IS WHAT THE PARAGRAPHS ABOVE
                HAVE JUST EARNED THE RIGHT TO SAY. It used to be the first
                thing on the page, which is why its own note below still
                calls it the first sentence of the site: it was, and the
                argument in that note about what the line has to carry is
                unchanged. What changed is that a reader reaching it now
                knows why anybody would want it. */}
            {/* The line stood on bare paper, which is the one place on this
                page where nothing is behind anything: every other statement
                here sits on a card, a tint or a rule. So it gets the lightest
                possible one. The wash runs warm to sage across it because the
                sentence itself runs warm to sage, and the rule down the left
                edge carries the same two in the same order, which is the
                whole shape of the claim drawn once more at one pixel wide. */}
            <motion.div
              initial={{ opacity:0, y:12 }} animate={{ opacity:1, y:0 }}
              transition={{ duration:0.55, delay:0.12, ease:[0.22,0.61,0.36,1] }}
              style={{ position:"relative", overflow:"hidden", maxWidth:620,
                       borderRadius:18, border:`1px solid ${warm}2e`,
                       background: darkMode
                         ? `linear-gradient(118deg, ${warm}22, ${sand}12 46%, ${sage}16)`
                         : `linear-gradient(118deg, ${warm}1a, ${sand}0c 46%, ${sage}12)`,
                       padding:"1.05rem 1.3rem 1.1rem 1.5rem",
                       margin:"0 0 1.6rem" }}>
              <span aria-hidden="true" style={{ position:"absolute", left:0, top:0, bottom:0,
                       width:4, background:`linear-gradient(180deg, ${warm}, ${sage})` }}/>
              <p style={{ fontFamily:"'Fraunces',serif", fontWeight:500,
                          fontSize:"clamp(1.24rem,3.8vw,1.58rem)", lineHeight:1.42,
                          letterSpacing:"-0.012em", color:ink2, margin:0 }}>
                {/* THE FIRST SENTENCE OF THE SITE.
                    Two versions ago it began "Most math apps", which spends
                    the most valuable line on the page describing somebody
                    else's product. What replaced it, "you do not get things
                    wrong at random", was true and surprising and about the
                    reader, and it had one fault that took a while to see: it
                    is a sentence about the file of beliefs. Simone: "sembra
                    piu focalizzata sulla parte delle skills e dei mistakes
                    piuttosto che sull'intero progetto e sull'approccio."
                    The misconception layer is one of two pillars, and the
                    other one is the larger: a chapter here does not open with
                    the formula, it opens with the situation the formula came
                    out of. So the line now carries both, in the order the
                    reader meets them, and the two halves still run warm then
                    sage the way the rule down the left edge does. */}
                {/* THE SECOND HALF EXPLAINED NOTHING, IT ONLY ASSERTED.
                    "You work inside the situation it came out of until it
                    turns up in your hands" leans on the opening essay for
                    its sense and says "it" twice about two different things,
                    and "a wrong answer is read rather than marked" is a good
                    phrase standing in for a claim it never makes: READ how,
                    and read for what? Both halves now say what actually
                    happens. "Marked and moved past" is deliberate: it is the
                    phrase the opening essay uses, so a reader arriving from
                    there meets the promise in the same words as the
                    complaint. */}
                {L(<><span style={{ color:ink }}>Here the formula comes{" "}
                  <span style={{ color:warmT, fontWeight:700 }}>last</span>.</span>
                <br/>
                <span style={{ color:ink }}>First comes the problem it was invented
                for</span>, and the room to work it out yourself. A wrong answer is not
                marked and moved past:{" "}
                <span style={{ color:sageT, fontWeight:700 }}>you are shown the idea of
                yours that produced it</span>.</>,
                <><span style={{ color:ink }}>Qui la formula arriva{" "}
                  <span style={{ color:warmT, fontWeight:700 }}>per ultima</span>.</span>
                <br/>
                <span style={{ color:ink }}>Prima viene il problema per cui è stata
                inventata</span>, e lo spazio per risolverlo da solo. Una risposta sbagliata
                non viene segnata e lasciata lì:{" "}
                <span style={{ color:sageT, fontWeight:700 }}>ti viene mostrata l'idea tua
                che l'ha prodotta</span>.</>)}
              </p>
            </motion.div>
            {/* THE WAY BACK TO THE OPENING, AND IT IS NOT A DOOR ANYBODY HAS
                TO TAKE.
                Three places in three rounds, and the reason the first two
                were wrong is the same reason. At the foot of the page, after
                the copyright, it was a small underlined word nobody could
                read. Beside the wordmark it was the opposite mistake:
                Simone, correctly, if you are going to offer the opening you
                certainly do not put the button between the title and the
                important sentence under it, because this is a plus for
                somebody who wants to read it again, not a must.
                Here is where it belongs. The two paragraphs above ARE the
                opening, in short; a reader who has just finished them is
                exactly the reader who might want the long version, and a
                reader who has not is not being asked anything. Set as a
                quiet line rather than a pill, because a pill in the house
                style is something to press and this is something to notice. */}
            {/* "So that is what Kaus is, and everything else on this page
                is built on that one difference" STOOD HERE.
                Simone: it is useless, and it sits directly under the best
                writing on the site and ruins it. Both true. The card above
                is the claim the whole place is built on, and following it
                with a sentence whose only job is to say so is an announcer
                talking over the end of a song. What comes after it now is
                the one thing a reader actually wants next, which is what
                the word on the door means. */}
            {/* 682px on a 390px phone, and the word is explained a second
                time further down in the lexicon. The chain itself, causa to
                caus- to Kaus, is the part that has to be seen; the two
                paragraphs under it are for the reader who wants the rest,
                and they are one press away. Desktop keeps all of it. */}
            {/* 420, AND THE NUMBER IS THE DIAGRAM'S. Measured from the top
                of the block, the causa → caus- → Kaus chain ends at 299px
                and the fade is the bottom 120px of whatever window is
                given, so 420 is the smallest height that leaves the whole
                chain crisp. At 300 the fold cut through the word Kaus
                itself, which is the one thing the chain exists to arrive
                at: a diagram is cut in the prose under it or not at all. */}
            <FoldOnPhone ink={ink} ink2={ink2} bdr={bdr} card={card} darkMode={darkMode}
              more="Where the name comes from" height={420}>
              <KausEtymology ink={ink} ink2={ink2} card={card} warm={warm} sand={sand}
                sage={sage} darkMode={darkMode}/>
            </FoldOnPhone>
            </FoldOnPhone>

            {/* THE WORKED EXAMPLE THAT USED TO STAND HERE IS GONE.
                It showed x squared minus nine, the wrong option a reader
                reaches for, and the sentence Kaus says back, so that the
                claim in the paragraph above was demonstrated rather than
                asserted. Simone, looking at it on the page: it is ugly, it
                is in the way, and to anybody who knows any mathematics at
                all the example itself reads as slight. A demonstration that
                makes the reader think less of the thing being demonstrated
                is worse than no demonstration, and the sentence above makes
                the claim on its own.

                What it was defending is still worth defending: the
                machinery behind the claim is invisible until somebody has
                got a question wrong. If it is ever shown again it has to be
                shown with a question worth the reader's attention, not the
                easiest one in the bank. */}

            {/* ── ONE TAP TO THE THING ITSELF ───────────────────────────────
                Measured on a phone: even after the opening essay and after
                two long blocks were cut out of this column, the first
                chapter card is about six screens down, because the shape of
                the reader’s own mind, the beliefs being held for them and
                the training ground all stand in front of it, and all three
                of them are worth standing there.

                So the scroll stops being the only way past. Somebody who
                has read the case and wants to get on with it presses this
                and lands on the grid; somebody who wants to look around
                scrolls and loses nothing. The pattern is the page’s own
                primary button: a disc, the verb, and the line that would
                otherwise be a grey caption underneath set INSIDE the
                button, which is where it keeps the reader’s attention. */}
            {/* THE SECOND DOOR TO THE SAME ROOM IS GONE.
                There were two buttons on the first screen and both of them
                called goToChapters: this one, carrying a four-colour grid
                icon, the line "Open the chapters" and a mono caption
                reading "twenty-two of them, and none of them is chapter
                one", and the one on the record card beside it. Simone:
                change it completely or take it out and keep only the
                training button, and make that one say what it does.
                Two doors to one room is not a choice, it is furniture. The
                caption is not lost either: the same sentence introduces the
                chapters further down the page, where somebody is actually
                looking at them. */}

          </motion.div>

          {/* The running brain sits above the stats card in this column. It
              is the one thing on this page that states the whole thesis
              without a sentence, and here it lands level with "Every
              mathematician is an athlete", so the claim and the picture of
              the claim are read together. It stays inside the column rather
              than becoming a full-width band, because lifting it out leaves
              a hole beside the text column. */}
          {/* minWidth 0 because a flex item will not go below its own
              content by default, and at 320 wide this column held itself
              at 290 against 256 of room, which pushed two pixels of
              sideways scroll onto the whole page. */}
          {/* An empty column is still a flex item, and with the row gap
              it put 36px of nothing under the phone's opening. On a phone
              both of its children live elsewhere, so it is not drawn. */}
          {(wideHero || !narrowHome) && (
          <div className="kaus-hero-card"
            style={wideHero
              ? { flex:"1 1 0", minWidth:0, display:"flex", flexDirection:"column", gap:"1.8rem" }
              : { flex:"1 1 300px", minWidth:0, display:"flex", flexDirection:"column", gap:"1.2rem", alignItems:"center" }}>
            {/* ── THE RIGHT-HAND COLUMN ON A DESKTOP ───────────────────────
                The door first, level with the name, because it is what
                this page is for; then the picture of the thesis under it,
                which stays beside the argument while the argument is read.
                The picture is no longer the first thing in the column, and
                that is on purpose: the door is the most important element
                here and it gets the place a reader's eye lands on first. */}
            {wideHero && frontDoor}
            {!narrowHome && (
              <div className="kaus-mind-stick" style={{ width:"100%", display:"flex", justifyContent:"center" }}>
                <HurdleTrack ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm} sage={sage} sand={sand} darkMode={darkMode}/>
              </div>
            )}


          </div>
          )}
        </div>
      </div>
      )}

      {/* THE FIVE SENTENCES ARE GONE FROM THE PAGE.
          They were a card with five beliefs to tick and a written answer
          under each. Simone: this business of the convictions is not what
          he wants on the front door, he would rather a short text, or
          something else entirely, that makes a reader like the subject.
          He is right about the form. A visitor who has been on the site
          for forty seconds is being asked to confess what they believe
          about mathematics before anything has been offered to them, and
          the confession is a checklist. The five claims themselves were
          worth keeping, so they are kept where they cost nothing: one
          clause each, inside the introduction, each one answered in the
          same sentence. The component is no longer imported. */}

      {/* Pi lets himself in. Not a section and not in the flow: he is a
          fixed layer over the page, he arrives on his own a second and a
          half after it settles, and he stays in the corner afterwards.
          Mounted here rather than in App.jsx because the script is written
          out of this page's own reading of the record, and because he
          belongs to the home screen: App.jsx already switches the ambient
          CoachOverlay off while this screen is up, so there is never two of
          him. */}
      <PiArrival lines={piScript} dark={darkMode}/>
      {landing && (
        <LandingBar ink={ink} bdr={bdr} warmT={warmT} sageT={sageT} darkMode={darkMode}
          known={visited > 0}
          next={(knowsYou || visited > 0) && upNext.kind !== "mastered"
            ? { name: chName(upNext.mod, upNext.mod.n, true) || upNext.mod.name, color: textSafe(upNext.mod.color || warmT, darkMode),
                onOpen: () => openModule(upNext.mod.n) } : null}
          onEnter={() => onEnterTraining && onEnterTraining()}/>
      )}

      {/* The spine. The four parts explained once, here, and from the
          moment this scrolls past, a slim rail down the left edge of the
          window: the only door to Cross-Training that is not nine thousand
          pixels down. */}
      {/* The picture of the thesis, on a phone, at the head of the half of
          the page that argues for it. `hs-explain` is the class index.css
          sorts after the chapters, so it lands here without being moved by
          hand. */}
      {landing && narrowHome && (
        <div className="hs-explain" style={{ marginBottom:"2.4rem" }}>
          <HurdleTrack ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm}
            sage={sage} sand={sand} darkMode={darkMode}/>
        </div>
      )}

      {/* The four doors, on the front page only, and they lead OUT of it now:
          see onLandingDoor. No rail or strip here: those were this page's way
          round itself, and the front page is read top to bottom. */}
      {landing && (
      <FoldOnPhone className="hs-explain" ink={ink} ink2={ink2} bdr={bdr} card={card} darkMode={darkMode}
        more="All four of them" sec={L("Four parts", "Quattro parti")} height={400}>
        <PartRail parts={PARTS} nav={false} onPart={onLandingDoor} ink={ink} bdr={bdr} card={card}
          warmT={warmT} sageT={sageT} sandT={sandT} darkMode={darkMode}/>
      </FoldOnPhone>
      )}




      {/* HOW THE PLACE WORKS, DIRECTLY UNDER THE OPENING, AND NOT AT THE END.
          This has now been in three places. It began here, was moved to the
          foot of the page because it was the biggest block between a new
          reader and something to do, came back up to sit beside the two
          halves of a chapter, and Simone said that was still not it: he
          wanted it where it was, much higher, immediately under the site's
          own introduction.
          He is describing a reading order rather than a position. The hero
          says what this place claims to be; a reader's next question is how
          it can possibly do that, and the answer is these three machines.
          Everything after it, their own shape, their own beliefs, the two
          halves and the twenty-two doors, is read differently once they
          know that a rating is a match result and a rank is only a name for
          where the rating got to.
          The cost is on the record and is not small: on a phone the first
          chapter card is now about two screens further down than it was.
          The button on the record card in the hero jumps straight to the
          grid for anybody who does not want the tour. */}
      {landing && (
      <FoldOnPhone className="hs-explain" ink={ink} ink2={ink2} bdr={bdr} card={card} darkMode={darkMode} more="The three things" sec={L("How it works", "Come funziona")} height={560}>
        <HowItWorks darkMode={darkMode} ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm} sage={sage} sand={sand}/>
      </FoldOnPhone>
      )}

      {/* The reader's own shape, live. */}
      {/* The thing itself rather than an explanation of it: the shape,
          live, drawn by the same component the skills page uses, with the
          thinnest measured chapter named underneath and one way in. Nothing
          on this card is a number anybody has to be told how to read, so
          there is no scoreboard, no tier ladder and no explainer panel. */}
      {/* THE SHAPE, FOLDED ON A PHONE. Measured in the training ground at
          390 for a reader with three rated skills: this card is 1191 pixels,
          and with the day's work and the record above it the first chapter
          card arrived at three thousand. The headline, the rating and the
          one sentence that reads the shape are its first screenful and stay;
          the arms are one press away, and all of it is on the skills page.
          Only wrapped when there is a shape: a fold around a card that
          renders nothing is a button that opens nothing. */}
      {train && (() => { try { return Object.keys(getAllSkills()).length > 0 } catch { return false } })() && (
      <FoldOnPhone ink={ink} ink2={ink2} bdr={bdr} card={card} darkMode={darkMode}
        more="The whole shape" height={560}>
      <MindCard openSkills={openSkills} ink={ink} ink2={ink2} bdr={bdr} card={card}
        warm={warm} sage={sage} sand={sand} darkMode={darkMode}/>
      </FoldOnPhone>
      )}

      {/* The shape above says how far each chapter has come. This says the
          one thing a shape cannot: a sentence, in the reader's own voice,
          that they can disagree with. */}
      {train && <BeliefCard onPutToWork={onPutToWork} openSkills={openSkills} onStartCase={startCase} poolBusy={poolLoading} poolFailed={poolFailed === "case"}
        onOpenRepair={onOpenRepair}
        rustyCount={(() => { try { return rustySkills().length } catch { return 0 } })()}
        ink={ink} ink2={ink2}
        bdr={bdr} card={card} warm={warm} sage={sage} darkMode={darkMode}/>}

      {/* "A WRONG IDEA ON ITS WAY OUT" STOOD HERE AND IT IS GONE.
          It was the panel that said which belief was nearest to closing
          and what was still owed on it: three answers, three days, and not
          in the same breath as the mistake. It had been rewritten four
          times, and the fourth time Simone said it plainly: not more
          compact, not nicer, not clearer, and the button does not even
          look like a button. He is right that it never recovered, and the
          reason is upstream of the wording. A reader on the home page has
          not asked about one particular belief yet, so a panel about the
          closing conditions of one of them is an answer to a question
          nobody has reached. Everything it knew still exists where it is
          asked for: the file, one tap away, where the chosen belief has
          its own page and the three conditions belong.
          Its one fact worth having at a glance, how close something is to
          going, has moved onto the row for that belief in the card above,
          where it costs a line instead of a screen. */}

      {/* No door card and no room card on this page. */}
      {/* The door and the room are not rendered here. TheCase.jsx argues
          that the notation outlives every instrument ever built to use it,
          and the room is where that claim gets paid off, ten times, on
          objects nobody would defend as mathematical. If either comes back
          it belongs above the chapter grid, because somebody who is not yet
          sure they like mathematics will not scroll past twenty-two
          chapters to find the argument for it. A card built as a paragraph
          with a button is the one shape that cannot show what is on the
          other side of it; the room drawn from the same component the room
          page uses can. The reasoning is kept in DELTA_POSITION.md. */}
      {/* A third surface, a valley walked into, was built here and taken
          out again. A pretty simulation competes with PhET, Mathigon and
          Desmos on their own ground with a fraction of their design, while
          the one thing this project has that none of them has is the belief
          map, and a valley fed neither it nor the ratings. Written out in
          DELTA_POSITION.md so the lesson is kept and the surface is not. */}


      {/* The training ground: a module grid of PhET-style cards, each with
          a big coloured thumbnail band carrying the topic icon, a bold
          title, and the status badge overlapping the thumbnail edge like a
          medal. The picture, not the paragraph, is what earns the tap.
          Category shelves rather than a single-file journey, and every
          section opens with a real banner: icon, description, count. */}
      {/* The two halves of a chapter are two things, so they are two cards
          a reader can see are two things, each in its own colour, with the
          count and the invitation framing them above and below. */}
      {/* SIX BLOCKS, IN SIX COLOURS, AND EVERY CHAPTER VISIBLE IN ONE.
          This was three numbers in three tiles, then a single row of
          twenty-two discs on a hairline with a grey key under it. Simone on
          that second attempt: it is horrible, there is no colour, no order,
          no beauty and nothing interesting in it, and he is right. A line
          of identical dashed circles is a loading bar, not a map, and the
          one thing it had to show, WHERE in the subject the gaps are, was
          exactly what a single undifferentiated row destroyed.
          So it is built the way the subject is: one panel per discipline,
          in that discipline's own colour, and inside it one bar per chapter
          filled according to how far the reader got. Six coloured blocks
          read at a glance, each one says how much of its own subject is
          behind you, and a reader looking for somewhere to go can see that
          Geometry is untouched without counting anything. */}
      {/* THE HEADING WENT WITH THE MAP IT WAS HEADING.
          Left on its own it was an eyebrow and one line with nothing
          under either, a hundred pixels above the next eyebrow, and the
          line it carried cold, that there is no first chapter, is said
          where it can be acted on: on the plaque directly over the
          twenty-two doors. */}
      {/* "YOUR WAY THROUGH THE CHAPTERS" STOOD HERE: six panels, a bar per
          chapter and a key to read the bars by. Simone: questi li toglierei
          tutti, perche alla fine occupano spazio e non hanno senso. He is
          right that they said, in six boxes and a legend, what the chapter
          cards below already say on each card (opened, learned, a score),
          and the one thing they did that nothing else did, jumping to a
          discipline, is what the six tiles above the catalogue now do for
          every reader. */}

      {train && <PartMark id="gym"/>}

      {/* THE EYEBROW IS GONE AND THE CARDS ARE SHORT.
          "22 chapters, six disciplines" sat above this heading and belongs
          to the chapter grid, four screens down, not to the two halves of a
          chapter. Simone: it has nothing to do with anything here.
          And the cards: he asked for the explanation to be SHORTER and
          clearer, the important words short and strong, and what was
          delivered was longer. Three stacked blocks of prose each. They are
          now one statement and one line, which is what they were asked to
          be, set large enough to be the thing you read rather than the
          thing you skim. */}
      {/* THE TWO HALVES AND THE THREE MOVES WERE ONE THING SAID TWICE.
          Measured in the finished page, read top to bottom: a paragraph
          and two cards saying a chapter is Learn and Practice, the rule
          turning up afterwards and a wrong answer getting named, and
          then, immediately under it, three cards saying a chapter is
          something behaving oddly, a formula turning up afterwards as a
          summary, and the ideas behind a wrong answer named one at a
          time. Fifteen hundred pixels, two headings, one claim.
          The cards also contradicted the one section that depends on the
          opposite: Practice said nothing tells you what to reach for,
          and Cross-Training, which is the whole point of Cross-Training,
          says that inside a chapter you always know, because the chapter
          just taught it to you. That one is now true in both places.
          So the two halves are the line under the heading, where they
          frame the three moves instead of pre-empting them: one and two
          are the first half, three is the second. */}
      {/* 780 was the width of a column of prose, and the two halves below
          are not prose. The paragraph keeps its own 660 so the reading
          measure is unchanged; only the pair of cards uses the extra
          room. */}
      {/* "INSIDE A CHAPTER" STOOD HERE, ON THE FRONT PAGE. Simone: it makes
          no sense placed at random in the home any more, and a reader who
          walks into the training ground should be the one who decides
          whether to see the chapters at once or read first how it all
          works. So it lives in the training ground now, behind its own
          door beside the way straight in: see TwoWaysIn. The two halves
          themselves are ChapterHalves, unchanged. */}
      {/* THE WAY IN LANDS ON THE INVITATION, AND CLEAR OF THE STRIP.
          "Pick a chapter" in the hero scrolls to this anchor, and it had
          two things wrong with it. It sat UNDER the verdict and the
          discipline tiles, so the one button on the first screen that
          promises a choice skipped the part of the page that offers one
          and dropped the reader on the first card of the first discipline.
          And a scroll margin of 1rem put whatever it landed on sixteen
          pixels from the top of the window, while the docked rail of parts
          is sixty pixels tall at every width: measured, the Algebra banner
          landed behind it. Seventy-six is the strip and a breath.
          Above the verdict now, so a reader who asked to pick a chapter
          gets the sentence that says there is no first one, the six ways
          in, and the cards beginning underneath. */}
      {/* ── THE CHAPTERS AND THE MATCH: THE TRAINING GROUND ONLY ───────── */}
      {train && (<>
      <div id="chapters" style={{ scrollMarginTop:76 }}/>
      {/* A LABEL SAYING "THE TRAINING GROUND" STOOD HERE FOR ONE PASS AND
          WAS WRONG TWICE. The rail at the top of the page is drawn on a
          phone too, and the pill reading Training is lit the whole time
          this part is on screen, so the label said what the rail was
          already saying. And the rail is sticky: at 115px tall it covered
          the label on arrival anyway, so the first thing a reader actually
          met was the verdict below, which is the right thing to meet. */}
{/* IT SAID THE WRONG THING, AND IT SAID IT TOO QUIETLY.
          "Open whichever name you have been avoiding" aimed a reader at
          dread, and Simone: that is wrong for the philosophy of the
          project, it has to be the one you are most curious about. He is
          right, and it is not a small difference: avoidance is the thing
          this place is built to make unnecessary, so inviting it back in
          at the last line of the catalogue undoes the invitation. The
          line was also set in italic at weight five hundred, which on a
          serif at display size is the lightest thing on the block. It is
          upright, at eight hundred, in full colour, on its own plaque. */}
      {/* AND NOW IT IS SET AS THE SENTENCE IT IS.
          It was true, well placed and wearing a plaque: a bordered pill
          with a wash behind it, which is the costume of a label, and a
          label is read as furniture and skipped. Simone: make this line
          more important, like a verdict, give it a better colour and
          more weight.
          A verdict is not boxed. It is given room, a rule to sit under,
          and the two halves set apart, because they are doing two
          different jobs: the first is the fact that there is no first
          chapter, the second is what to do about it. The fact stays in
          full ink and upright; the invitation takes the sage and the
          italic, which is the voice this project uses for the line it
          wants somebody to act on, and it is the colour the twenty-two
          orange cards underneath are not. */}
      {/* The verdict and the six ways in, and beside them the way to read
          first how a chapter works. See TwoWaysIn. */}
      <TwoWaysIn ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm} sage={sage}
        warmT={warmT} sageT={sageT} darkMode={darkMode}/>
      {/* THE SIX DISCIPLINES ARE A WAY IN, NOT A FILTER.
          They were a filter: pressing one showed its chapters and hid the
          other seventeen. It did cut four screens of scrolling, and it cost
          the thing the catalogue is for, which is seeing the whole of it at
          once. So every chapter is on the page again, and this rail jumps
          to a discipline instead of hiding the rest. It is also twice the
          size it was: at the old scale the cards were too small to read,
          which is the worst of both, a control that costs space and does
          not work. */}
      <style>{`
        /* THE TILT ONLY WORKS ON A SHORT BLOCK.
           The pull-quote below is given a 0.6 degree rotation so the eye
           stops on it. On a desktop it is five lines tall and the tilt reads
           as intended. On a 360px phone the same paragraph is about 1800px
           tall, and 1800px at 0.6 degrees is a 19px skew: the orange rail
           down its left edge becomes a visible diagonal, and the tinted
           panel pokes out of the section that clips the decorative blobs,
           so its right corner is sliced off flat. Below the width where the
           block stays short, there is no tilt. !important because framer
           writes the transform inline. */
        @media (max-width: 760px) {
          .kaus-pullquote { transform: none !important; }
        }
      `}</style>
      {/* THE SIX DISCIPLINE CARDS USED TO STAND HERE AND THEY ARE GONE.
          Six cards, each with an icon, a name, a chapter count, a claim, a
          row of progress squares and a status line, and every one of them
          did nothing but scroll the page down to a banner forty pixels
          below carrying the same icon, the same name and the same count.
          Simone: "la dovremmo totalmente levare, perche inutile e brutta
          nell'economia dei moduli." The one thing on them worth keeping was
          the claim about each discipline, and that has moved onto the
          banner it used to point at, where the reader is actually choosing
          a chapter rather than choosing which heading to scroll to. */}
      {CATS.map(({ id:catId, name:cat }) => {
        const mods = MODULES.filter(m => m.cat === cat)
        const catColor = mods[0]?.color || "#c8602a"
        const catT = textSafe(catColor, darkMode)
        return (
          <div key={cat} id={`cat-${cat}`} style={{ marginBottom:"3rem", scrollMarginTop:"1.5rem" }}>
            {/* NOTHING BUT THE NAME. This heading has been a wash, a stack
                and then a two-column row, and the two sentences cost space
                in every one of them. Simone, on the last of those: "questo
                modo di fare la scrittura laterale prende comunque spazio,
                forse la cosa migliore e proprio levare queste scritte cosi
                e tutto piu ordinato e preciso, tanto i nomi delle sezioni
                sono chiari gia da soli." He is right that they were never
                load-bearing: a reader scrolling to Geometry knows what
                geometry is, and the thing they actually need from this row
                is to find it. The icon, the name, how many chapters, and
                then the chapters. */}
            <div style={{ margin:"0 0 1rem", paddingBottom:"0.7rem",
                          borderBottomWidth:1, borderBottomStyle:"solid",
                          borderBottomColor:`${catColor}3d`,
                          display:"flex", alignItems:"center", gap:"0.8rem" }}>
              {/* The disc is filled with the discipline's colour, so the
                  mark on it is drawn in the paper rather than in the hue:
                  a 2px line of the same colour on the same colour is not a
                  mark, it is a disc. */}
              <span aria-hidden="true"
                    style={{ width:34, height:34, borderRadius:"50%", background:catColor,
                            display:"grid", placeItems:"center",
                            flexShrink:0, boxShadow:`0 3px 10px ${catColor}45` }}>
                <Glyph id={catId} col="#fffdf8" size={20}/>
              </span>
              <span style={{ fontFamily:"'Fraunces',serif", fontSize:"1.52rem", fontWeight:400,
                             color:ink, lineHeight:1.12, letterSpacing:"-0.015em" }}>{catName(cat)}</span>
              <span style={{ marginLeft:"auto", fontFamily:"'DM Mono',monospace",
                fontSize:"max(12.4px, 0.88rem)", fontWeight:700, letterSpacing:"0.09em",
                color:catT, whiteSpace:"nowrap" }}>
                {mods.length} {L(mods.length !== 1 ? "chapters" : "chapter", mods.length !== 1 ? "capitoli" : "capitolo")}
              </span>
            </div>
            {/* minmax(min(290px, 100%), 1fr) is the long-standing value, restored
                after several passes that took the cards to 270, 250, 340
                and 430px and back. Titles are allowed to wrap onto two
                lines at this width (see the title style below) rather than
                being forced onto one by an oversized card. */}
            {/* min(290px, 100%) rather than a bare 290px, because a track
                with a fixed floor cannot shrink below it: at 320 wide the
                column held 290 inside 256 of room and pushed two pixels of
                sideways scroll onto the page. The min() lets the single
                column collapse to the width it actually has, and changes
                nothing at any width where 290 fits. */}
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill, minmax(min(290px, 100%), 1fr))", gap:"1.1rem" }}>
              {mods.map((mod, i) => {
                const stats     = getModuleStats(mod.n)
                const pctScore  = getPctForModule(mod.n)
                const isDone    = stats.learnCompleted
                const isCurrent = mod.n === upNextModN
                // Analysis and Applied titles sit fine directly in the
                // module colour; everything else needs the darkened variant
                // for contrast on a light card. Computed here, where
                // `darken` already lives, and handed to ModuleCard as a
                // prop rather than duplicating the helper in PlayCard.jsx.
                //
                // NONE OF THAT SURVIVES A DARK CARD, where darkening is the
                // wrong direction entirely. Measured on the dark theme with
                // the titles at 31px: the Analysis sage read 2.35 against
                // the card and the Geometry violet 2.82, against a bar of
                // 3. textSafe already knows which way to move a colour for
                // the surface it will be read on, so the dark theme asks it
                // and the light theme keeps the values that were tuned by
                // eye on the cream.
                const titleColor = darkMode
                  ? textSafe(mod.color, true)
                  : (mod.cat === "Analysis" || mod.cat === "Applied")
                    ? mod.color : darken(mod.color, 0.22)

                // `mod` goes in with its HOOK in the desc slot: the card is
                // the one place that has to earn a tap, so it gets the open
                // loop, while `mod.desc` itself stays exactly as it is in
                // MODULES and still reads as the plain subject line
                // everywhere else.
                return (
                  <ModuleCard key={mod.n} mod={{ ...mod, name: chName(mod, mod.n) || mod.name, desc: L(HOOKS[mod.n], HOOKS_IT[mod.n]) || mod.desc }} index={i}
                    isDone={isDone} isCurrent={isCurrent}
                    pctScore={pctScore}
                    titleColor={titleColor} onOpen={() => openModule(mod.n)}
                    ink={ink} ink2={ink2} bdr={bdr} card={card} darkMode={darkMode}
                    motif={<ModuleMotif n={mod.n} tint="rgba(255,255,255,0.52)" fade={1} />}/>
                )
              })}
            </div>
          </div>
        )
      })}

      <PartMark id="cross"/>

      {/* Cross-Training sits below the training ground: it is the final
          form of training, the thing to graduate to once the individual
          chapters have been worked through, not something to offer before
          them. Instead of always drilling one discipline in isolation it
          mixes disciplines in the same session, so nothing goes rusty. Pick
          any combination of disciplines and get back one shuffled session
          pulling from all of it. */}
      <motion.div className="kaus-ct-card"
        initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }}
        transition={{ delay:0.22 }}
        style={{ position:"relative", overflow:"hidden",
                 background:`linear-gradient(135deg, ${sand}1c, ${card} 62%)`,
                 // A GREY HAIRLINE AROUND THE MOST IMPORTANT THING ON THE
                 // PAGE. Part three is the one activity here that no
                 // chapter contains, and its card was outlined like a
                 // footnote. Two pixels in its own colour, and a shadow
                 // under it, so it reads as a destination.
                 border:`2px solid ${sand}`, borderRadius:24, padding:"2.4rem 2.4rem 2.2rem",
                 boxShadow:`0 10px 34px ${sand}2e`,
                 marginBottom:"3rem" }}>
        {/* Soft glow, the same device the hero uses, so this card has the
            same depth instead of being a flat tinted rectangle. */}
        <div aria-hidden="true" style={{ position:"absolute", top:-90, right:-90, width:280, height:280,
          borderRadius:"50%", background:sand, opacity:darkMode?0.16:0.10, filter:"blur(80px)",
          pointerEvents:"none" }}/>

        <div style={{ position:"relative" }}>
          {/* THE NAME IS BACK, AND BIG. It was taken out when every part
              of this page carried a numbered heading that already said
              "Cross-Training"; those headings were removed two rounds
              later and nobody put the name back, so the most important
              thing on the page had no title at all. Simone noticed, and
              asked for it in large. It carries the part's name above it,
              which is the one place in the site where the two vocabularies
              have to meet: the rail calls this THE REAL MATCH, the thing
              itself is called Cross-Training, and here they stand together
              so neither has to be guessed. */}
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.95rem", fontWeight:800,
                        letterSpacing:"0.22em", textTransform:"uppercase", color:sandT,
                        marginBottom:"0.45rem" }}>
            {L("The real match", "La partita vera")}
          </div>
          <h2 style={{ margin:"0 0 0.5rem", fontFamily:"'Fraunces',serif",
                       fontSize:"clamp(2.3rem, 7vw, 3.4rem)", fontWeight:800, color:sandT,
                       letterSpacing:"-0.03em", lineHeight:1.02 }}>
            {L("Cross-Training", "Allenamento misto")}
          </h2>
          <div style={{ fontFamily:"'Fraunces',serif",
                        fontSize:"clamp(1.3rem, 4vw, 1.62rem)", fontWeight:700, color:ink,
                        letterSpacing:"-0.016em", lineHeight:1.28, maxWidth:720,
                        marginBottom:"1.5rem" }}>
            {L("The one thing here that no chapter can teach you.", "L'unica cosa qui che nessun capitolo può insegnarti.")}
          </div>
          {/* IT WAS THREE PARAGRAPHS AND A PICKER, AND IT READ AS HOMEWORK.
              Simone: it feels like one more card to read and understand,
              and it does not give me the excitement a game or an activity
              should. The argument was being made three times in a row
              before anything on the card could be touched. It is made once
              now, in two beats, and the rest of the card is the thing
              itself: you choose terrain, you watch the deck fill up with
              the chapters you have just pulled in, and you deal. */}
          {/* TWO BEATS, SET AS TWO BEATS. The argument is a before and an
              after, so it is drawn as one: the quiet half on the left of a
              rule, the half that matters in the card's own colour under
              it. It used to be two paragraphs of the same weight, which is
              the shape of an explanation rather than of a turn. */}
          <div style={{ display:"grid", gap:"0.9rem", maxWidth:760, marginBottom:"1.8rem" }}>
            <div style={{ fontSize:"clamp(1.14rem,3.5vw,1.28rem)", color:ink2,
                          lineHeight:1.6 }}>
              {L("Inside a chapter you always know which method the question wants. The chapter just taught it to you.",
                 "Dentro un capitolo sai sempre quale metodo vuole la domanda. Il capitolo te l'ha appena insegnato.")}
            </div>
            <div style={{ borderLeft:`3px solid ${sand}`, paddingLeft:"1.05rem",
                          fontSize:"clamp(1.24rem,4vw,1.46rem)", color:ink, lineHeight:1.5,
                          letterSpacing:"-0.008em" }}>
              {L(<><strong style={{ color:sandT, fontWeight:800 }}>Cross-Training takes that
              away.</strong> Questions arrive with no order and no warning, and the first
              thing you work out is{" "}
              <strong style={{ color:ink, fontWeight:800 }}>which tool this one even
              needs</strong>. That is the skill every exam is really testing, and the only
              place on this site that trains it.</>,
              <><strong style={{ color:sandT, fontWeight:800 }}>L'allenamento misto te lo
              toglie.</strong> Le domande arrivano senza ordine e senza preavviso, e la prima
              cosa che devi capire è{" "}
              <strong style={{ color:ink, fontWeight:800 }}>quale strumento serve
              davvero</strong>. È l'abilità che ogni esame mette alla prova, e questo è l'unico
              posto del sito che la allena.</>)}
            </div>
          </div>


          {/* ONE TAP FOR THE READER WHO DOES NOT WANT TO CHOOSE. The card
              opens with a disabled button reading "choose a terrain first",
              which is six decisions standing between arriving and playing,
              and the honest answer for most readers is "all of it". So the
              whole table is one press, and the same press takes it back
              once something is in the deal. It sits on the heading's own
              line because it belongs to the choosing, not to the deck. */}
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between",
                        gap:"0.6rem 0.9rem", flexWrap:"wrap", marginBottom:"0.3rem" }}>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.95rem",
                          letterSpacing:"0.16em", textTransform:"uppercase", color:ink,
                          fontWeight:800 }}>
              {L("Choose your terrain", "Scegli il terreno")}
            </div>
            <motion.button type="button" whileTap={{ scale:0.95 }}
              onClick={() => { if (ctCats.length) { setCtCats([]); setCtOff([]) }
                               else setCtCats(CATS.map(c => c.name)) }}
              /* marginLeft auto rather than justify-content alone: the
                 heading and this do not fit one 390px line, and a wrapped
                 flex item starts the next line on the LEFT, under the
                 heading's first word, where it reads as a second heading. */
              style={{ minHeight:40, borderRadius:999, cursor:"pointer",
                       marginLeft:"auto", padding:"0.35rem 0.9rem", fontFamily:"'DM Mono',monospace",
                       fontSize:"max(12.4px, 0.88rem)", fontWeight:800, letterSpacing:"0.06em",
                       color:sandT, background:`${sand}16`,
                       border:`1.5px solid ${sand}5c` }}>
              {ctCats.length ? L("Clear", "Azzera") : L("Everything", "Tutto")}
            </motion.button>
          </div>
          {/* ONE INSTRUCTION, AT READING SIZE. This was a 1.02rem sentence
              carrying three facts at once: tap as many as you like, the
              number is a chapter count, and chapters can be removed further
              down. Simone: "perche questa parte la riempi di scritte piccole
              e poi anche in piccolo ci metti la scelta e non fai capire che
              si possono deselezionare i chapters che non si vogliono, fa in
              modo di rendere il tutto meno pieno di scritte ma solo con le
              poche importanti". The count is on each card already, and the
              second instruction belongs over the deck, where the tapping
              happens. */}
          <div style={{ fontSize:"1.2rem", color:ink, lineHeight:1.6, maxWidth:700,
                        marginBottom:"0.95rem" }}>
            {L("All six are in by default. Tap a terrain to narrow the deal to it.", "Ci sono tutti e sei di partenza. Tocca un terreno per restringere le domande a quello.")}
          </div>
          {/* TWO COLUMNS ON A PHONE, AND IT IS THE MINIMUM THAT DECIDES.
              At 196px the six terrains could only ever be one column in a
              330px phone, so choosing what a session is made of cost 481px
              of scrolling, nearly two thirds of a screen, for six cards each
              holding a word and a count. 140px lets two sit side by side at
              390 and still at 360, which is the narrowest phone this project
              supports, and auto-fit goes back to three and then six across
              as the window grows: the desktop row is unchanged because there
              the minimum was never what was binding. */}
          <div style={{ display:"grid", gap:"0.7rem", marginBottom:"1.6rem",
                        gridTemplateColumns:"repeat(auto-fit,minmax(min(140px, 100%),1fr))" }}>
            {CATS.map(({ id:catId, name:cat }) => {
              const active = ctCats.includes(cat)
              const catColor = MODULES.find(m => m.cat === cat)?.color || sage
              const catCount = MODULES.filter(m => m.cat === cat).length
              return (
                // THE TERRAIN IS CHOSEN THE SAME WAY A DISCIPLINE IS.
                // These were pills with a number in them, which is the shape
                // of a filter on a shop. Picking what a session is made of
                // is a bigger decision than that, so they are the same card
                // as the training ground's, in miniature, and a chosen one
                // fills with its colour and takes a tick.
                <motion.button key={cat} onClick={() => toggleCtCat(cat)}
                  whileHover={{ y:-3, boxShadow:`0 14px 30px ${catColor}33` }}
                  whileTap={{ y:0, scale:0.985 }}
                  transition={{ type:"spring", stiffness:420, damping:30 }}
                  className="ct-terrain"
                  style={{ position:"relative", overflow:"hidden",
                           display:"flex", alignItems:"center", gap:"0.65rem",
                           padding:"0.7rem 1rem 0.7rem 0.85rem", borderRadius:16,
                           cursor:"pointer", minHeight:72, textAlign:"left",
                           // SIX WHITE CARDS WITH GREY OUTLINES IS A FORM.
                           // Unchosen, each one now carries its discipline's
                           // colour at a third of the border and a breath of
                           // it in the fill, so the row is six terrains
                           // before anything is tapped. Chosen still reads
                           // from across the page: full border, filled
                           // medallion with a tick, lit bar down the left.
                           border:`2px solid ${active ? catColor : catColor + "59"}`,
                           background: active
                             ? `linear-gradient(152deg, ${catColor}2e, ${card} 62%)`
                             : `linear-gradient(152deg, ${catColor}12, ${card} 68%)`,
                           boxShadow: active ? `0 10px 26px ${catColor}33, inset 0 1px 0 #ffffffcc`
                                             : `0 2px 8px #1a181410, inset 0 1px 0 #ffffffcc` }}>
                  {active && <span aria-hidden="true" style={{ position:"absolute", left:0,
                    top:0, bottom:0, width:5,
                    background:`linear-gradient(180deg, ${catColor}, ${catColor}66)` }}/>}
                  {/* THE TICK USED TO REPLACE THE SYMBOL, so choosing a
                      terrain cost it the one mark that said which terrain
                      it was, and the row of six became a row of ticks. The
                      symbol stays and the tick arrives as a small badge on
                      its shoulder. Simone: "vorrei che sia il simbolo, che
                      il titolo della sezione, che anche il numero dei
                      chapters sia presentato meglio, piu carino, piu
                      evidente e che rispecchi il valore che merita". */}
                  <span style={{ position:"relative", width:44, height:44, borderRadius:14,
                                 flexShrink:0,
                                 background: active ? `${catColor}2e` : `${catColor}14`,
                                 border:`1.5px solid ${active ? catColor : catColor+"3d"}`,
                                 boxShadow: active ? `0 4px 12px ${catColor}45` : "none",
                                 display:"grid", placeItems:"center" }}>
                    <Glyph id={catId} col={active ? catColor : textSafe(catColor, darkMode)} size={26}/>
                    {active && (
                      <span aria-hidden="true" style={{ position:"absolute", right:-5, top:-5,
                        width:19, height:19, borderRadius:"50%", background:catColor,
                        color:"#fff", fontSize:"max(12.4px, 0.68rem)", fontWeight:800,
                        display:"grid", placeItems:"center",
                        boxShadow:`0 2px 6px ${catColor}80` }}>✓</span>
                    )}
                  </span>
                  <span style={{ minWidth:0 }}>
                    <span style={{ display:"block", fontFamily:"'Fraunces',serif",
                      fontSize:"1.24rem", fontWeight:700, color:ink, lineHeight:1.1,
                      letterSpacing:"-0.01em" }}>{catName(cat)}</span>
                    {/* The count is a FIGURE, in the terrain's own colour,
                        with the word after it in small caps. It used to be
                        set entirely in 0.86rem mono, where the number that
                        says how much is in there read as a footnote. */}
                    <span style={{ display:"flex", alignItems:"baseline", gap:"0.3rem",
                      marginTop:"0.18rem" }}>
                      <span style={{ fontFamily:"'Fraunces',serif", fontSize:"1.08rem",
                        fontWeight:800, lineHeight:1,
                        color: textSafe(catColor, darkMode) }}>{catCount}</span>
                      {/* 0.74rem is 11.84px, under the project's 12.4px floor for
                          prose, and this word is prose: it is the unit on a count the
                          reader is being asked to read. The six terrain buttons were
                          the only text in the whole app below the floor that no probe
                          had ever seen, because allslides walks the 195 slides and
                          nothing walked the home page. 0.78rem clears it. */}
                      <span style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.78rem)",
                        letterSpacing:"0.12em", textTransform:"uppercase", fontWeight:800,
                        color: ink2 }}>
                        {L(catCount === 1 ? "chapter" : "chapters", catCount === 1 ? "capitolo" : "capitoli")}
                      </span>
                    </span>
                  </span>
                </motion.button>
              )
            })}
          </div>
          {/* THE DECK. The one part of this card that is not reading.
              Tapping a terrain used to change a number inside a button four
              hundred pixels below, which is the least a control can do.
              Here the chapters it just pulled in arrive one at a time, in
              their own colours, and the row grows under your hand. It is
              the session being assembled in front of you, and it is the
              reason to tap a second discipline. */}
          <div style={{ minHeight:66, marginBottom:"1.1rem" }}>
            <AnimatePresence initial={false}>
              {ctModCount === 0 ? (
                <motion.div key="empty" initial={{ opacity:0 }} animate={{ opacity:1 }}
                  exit={{ opacity:0 }}
                  // AN EMPTY SLOT RATHER THAN A SENTENCE IN A GAP. The deck
                  // reserves its height whether or not anything is in it, so
                  // before the first tap there was a line of grey mono
                  // floating in sixty pixels of nothing. Drawn as the empty
                  // tray it actually is, the space is explained by the thing
                  // occupying it.
                  style={{ display:"flex", alignItems:"center", gap:"0.6rem",
                           border:`1.5px dashed ${sand}59`, borderRadius:14,
                           padding:"0.7rem 1rem", background:`${sand}0a` }}>
                  {/* THREE EMPTY SLOTS, DRAWN. A unicode playing-card glyph
                      was the obvious mark and it is not in the fonts this
                      site loads: it arrived as a tofu box. Three outlines
                      the size of the chips that will land in them say the
                      same thing and cannot fail to render. */}
                  <span aria-hidden="true" style={{ display:"flex", gap:"0.25rem", flexShrink:0 }}>
                    {[0,1,2].map(i => (
                      <span key={i} style={{ width:14, height:18, borderRadius:4,
                        border:`1.5px dashed ${sand}6b`, opacity: 1 - i*0.22 }}/>
                    ))}
                  </span>
                  {/* NOT IN MONO. At 390 the card leaves about two hundred
                      and fifty pixels for this line, and DM Mono put it on
                      four, so the slot was taller than the thing it stands
                      in for. The interface face fits it on two. */}
                  <span style={{ fontSize:"1rem", color:ink2, lineHeight:1.45 }}>
                    {L("Every terrain is in the deal. Tap one to narrow it down.", "Ci sono tutti i terreni. Toccane uno per restringere.")}
                  </span>
                </motion.div>
              ) : (
                <motion.div key="deck" initial={{ opacity:0 }} animate={{ opacity:1 }}>
                  {/* THE DECK SAYS WHAT IT IS AND WHAT A TAP DOES. It used
                      to be a row of 44px squares carrying nothing but an
                      emoji, with the count trailing after them as a label.
                      Simone: "se presenti i chapters solo con le emoji non e
                      chiaro quali chapters sono e allora poi c'e fatica
                      anche a deselezionarli". Each chip now carries its
                      chapter's name, the count is the heading, and the line
                      under it is the only place in this card that needs to
                      say a chapter can be dropped. */}
                  <div style={{ display:"flex", alignItems:"baseline", gap:"0.5rem",
                                flexWrap:"wrap", marginBottom:"0.15rem" }}>
                    <motion.span layout style={{ fontFamily:"'Fraunces',serif",
                      fontSize:"1.3rem", fontWeight:800, color:ink, whiteSpace:"nowrap" }}>
                      {L(`${ctModCount} chapter${ctModCount !== 1 ? "s" : ""} in the deal`, `${ctModCount} capitol${ctModCount !== 1 ? "i" : "o"} in gioco`)}
                    </motion.span>
                  </div>
                  <div style={{ fontSize:"1.1rem", color:ink2, lineHeight:1.5,
                                marginBottom:"0.55rem" }}>
                    {L("Tap any of them to leave it out, and tap it again to put it back.", "Tocca un capitolo per toglierlo, e toccalo di nuovo per rimetterlo.")}
                  </div>
                  <div style={{ display:"flex", flexWrap:"wrap", gap:"0.42rem", alignItems:"center" }}>
                  {/* EVERY CHIP IS A SWITCH. The deck used to be a
                      read-out of what the terrains had pulled in. A reader
                      who has not opened one of those chapters yet can now
                      take it out of the deal with the same tap that
                      everything else on this card responds to, and put it
                      back the same way. A chapter left out keeps its place
                      and its colour drains, so the deck still shows what
                      the terrain holds and what the run is actually made
                      of, which are two different facts. */}
                  <AnimatePresence initial={false} mode="popLayout">
                    {ctMods.map(m => {
                      const on = !ctOff.includes(m.n)
                      return (
                      <motion.button key={m.n} layout type="button"
                        onClick={() => toggleCtMod(m.n)}
                        initial={{ opacity:0, scale:0.5, y:10 }}
                        animate={{ opacity:1, scale:1, y:0 }}
                        exit={{ opacity:0, scale:0.5, y:-8 }}
                        whileTap={{ scale:0.92 }}
                        transition={{ type:"spring", stiffness:460, damping:28 }}
                        title={on ? L(`${m.n}. ${m.name}. Tap to leave it out`, `${m.n}. ${chName(m, m.n)}. Tocca per toglierlo`)
                                  : L(`${m.n}. ${m.name}. Left out. Tap to put it back`, `${m.n}. ${chName(m, m.n)}. Tolto. Tocca per rimetterlo`)}
                        aria-pressed={on}
                        // The two labels must not share a phrase, or a
                        // reader listening to them cannot tell the states
                        // apart by ear.
                        aria-label={on ? L(`${m.name}, in the deal. Tap to leave it out`, `${chName(m, m.n)}, in gioco. Tocca per toglierlo`)
                                       : L(`${m.name}, left out. Tap to add it back`, `${chName(m, m.n)}, tolto. Tocca per rimetterlo`)}
                        style={{ position:"relative", minHeight:44, borderRadius:12,
                                 flexShrink:0, padding:"0.42rem 0.72rem", cursor:"pointer",
                                 display:"flex", alignItems:"center", gap:"0.45rem",
                                 lineHeight:1.2, textAlign:"left",
                                 background: on ? `${m.color}1f` : "transparent",
                                 border:`1.5px ${on ? "solid" : "dashed"} ${m.color}${on ? "66" : "40"}`,
                                 boxShadow: on ? `0 3px 10px ${m.color}2e` : "none",
                                 filter: on ? "none" : "grayscale(1)",
                                 opacity: on ? 1 : 0.5,
                                 transition:"opacity 0.18s, filter 0.18s" }}>
                        <span aria-hidden="true" style={{ fontSize:"1.15rem" }}>{m.icon}</span>
                        <span style={{ fontFamily:"'Fraunces',serif", fontSize:"1.05rem",
                          fontWeight:700, color:ink,
                          textDecoration: on ? "none" : "line-through" }}>{chName(m, m.n)}</span>
                      </motion.button>
                      )
                    })}
                  </AnimatePresence>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* The one fact about this session a reader cannot work out from
              the screen, said once, immediately above the button that
              starts it. */}
          {/* THE TERMS OF THE RUN, THE SAME FOUR CHIPS THE PRACTICE DOOR
              OF EVERY CHAPTER SHOWS. A reader who has played a chapter
              already knows what they mean, which is the whole reason they
              are the same object in both places. The sentence under them
              is the one fact about a MIXED run that a chapter run does not
              have to explain, and it was two sentences saying it twice. */}
          <RunTerms col={sand} colT={sandT} dark={darkMode} last={ctEndsOnWeakest}
            style={{ marginBottom:"0.75rem" }}/>
          <div style={{ fontSize:"1.15rem", color:ink, lineHeight:1.6, maxWidth:700,
                        marginBottom:"1.4rem" }}>
            {L(<>Every answer lands on its own chapter’s rating,{" "}
            <strong style={{ color:ink, fontWeight:700 }}>so nothing here is off the
            record.</strong></>, <>Ogni risposta finisce sul rating del suo capitolo,{" "}
            <strong style={{ color:ink, fontWeight:700 }}>quindi niente qui è fuori
            registro.</strong></>)}
          </div>

          {/* The status line rides inside the button as a second line
              rather than sitting beside it as loose grey text, so the
              button states its own readiness instead of delegating that to
              a caption. */}
          {/* Measured on a phone: sized to its content the button is
              narrow enough to break "Cross-Training" across two lines and
              spill the status line over three. It takes the whole width
              down there instead. */}
          <style>{`
            @media (max-width:620px) {
              .kaus-ct-start { width:100%; padding:0.95rem 1.2rem !important; }
              .kaus-ct-start .kaus-ct-icon { display:none !important; }
              /* THIRTY-EIGHT PIXELS OF PADDING ON EACH SIDE OF A THREE
                 HUNDRED AND NINETY PIXEL SCREEN is a fifth of the width
                 spent on margin inside a card that is already inside the
                 page’s own margin. The most important section on the page
                 was the narrowest column on it. */
              .kaus-ct-card { padding:1.6rem 1.25rem 1.5rem !important; }
            }
          `}</style>
          <div style={{ display:"flex", alignItems:"center", gap:"1.2rem", flexWrap:"wrap" }}>
            {/* REACHABLE WHILE IT CANNOT BE USED. `disabled` takes a control
                out of the tab order, so a reader moving by keyboard never
                lands on this one and never hears the second line that says
                WHY it cannot be used yet ("Choose a terrain first").
                aria-disabled keeps it in the order and says the same thing to
                a screen reader, and the press is refused in onClick instead
                of by the browser. The cursor and the colours are unchanged. */}
            <motion.button className="kaus-ct-start"
              whileHover={{ y:-3, scale:1.02, boxShadow:`0 16px 34px ${sand}5e` }}
              whileTap={{ scale:0.975 }}
              onClick={() => { if (poolLoading || (ctCats.length && ctModCount === 0)) return; startCrossTraining() }}
              aria-disabled={poolLoading || (ctCats.length > 0 && ctModCount === 0) || undefined}
              aria-busy={poolLoading || undefined}
              style={{ position:"relative", overflow:"hidden", textAlign:"left",
                       display:"flex", alignItems:"center", gap:"0.9rem",
                       fontFamily:"'Fraunces',serif",
                       // THE SECTION IS OCHRE NOW, AND WHITE DOES NOT SIT ON
                       // OCHRE. The green this button used is dark enough to
                       // carry white at both stops; #a8893e is not, and the
                       // 80% stop over paper measures about 2.2:1. Both
                       // stops are walked down until white clears, which is
                       // exactly what whiteOn is for and what the solid
                       // button in ui.jsx already does.
                       background: ctReady
                         ? `linear-gradient(135deg, ${whiteOn(sand, 5.6)}, ${whiteOn(sand)})`
                         : bdr,
                       border: ctReady ? `1.5px solid ${sand}` : `1.5px solid ${bdr}`,
                       borderRadius:16, padding:"1.05rem 1.6rem",
                       color: ctReady ? "#fff" : ink2,
                       cursor: ctReady ? "pointer" : "not-allowed",
                       boxShadow: ctReady ? `0 10px 26px ${sand}45` : "none" }}>
              {ctReady && (
                <motion.span aria-hidden="true"
                  animate={{ x:["-130%","230%"] }}
                  transition={{ duration:2.8, repeat:Infinity, repeatDelay:2.4, ease:"easeInOut" }}
                  style={{ position:"absolute", top:0, bottom:0, width:"45%",
                           background:"linear-gradient(100deg, transparent, rgba(255,255,255,0.3), transparent)",
                           pointerEvents:"none" }}/>
              )}
              <span className="kaus-ct-icon"
                    style={{ width:44, height:44, flexShrink:0, borderRadius:14, position:"relative",
                             background: ctReady ? "rgba(255,255,255,0.22)" : "transparent",
                             border: ctReady ? "1.5px solid rgba(255,255,255,0.45)" : `1.5px solid ${ink2}33`,
                             display:"grid", placeItems:"center",
                             opacity: ctReady ? 1 : 0.5 }}>
                <ShuffleMark a={ctReady ? "#ffffff" : ink2}
                             b={ctReady ? "rgba(255,255,255,0.78)" : ink2} size={24}/>
              </span>
              <span style={{ position:"relative", minWidth:0 }}>
                <span style={{ display:"block", fontSize:"clamp(1.12rem,4.4vw,1.35rem)",
                               fontWeight:800, lineHeight:1.15, letterSpacing:"-0.01em" }}>
                  {poolLoading ? L("Dealing the questions…", "Distribuisco le domande…") : L("Start Cross-Training →", "Inizia l'allenamento misto →")}
                </span>
                {/* THE SECOND LINE IS A PROMPT, NOT A LABEL. It used to
                    read "16 questions, from 5 chapters" with the ready
                    button, which is the chip strip directly above it and
                    the deck heading directly above that, three times in
                    nine centimetres. The button says what it does; the
                    prompt only appears while it cannot do it. */}
                {!ctReady && (
                  <span style={{ display:"block", fontFamily:"'DM Mono',monospace",
                                 fontSize:"max(12.4px, 0.88rem)", lineHeight:1.4, marginTop:"0.2rem",
                                 color:ink2 }}>
                    {L("Turn a chapter back on first", "Prima riattiva un capitolo")}
                  </span>
                )}
                {ctReady && ctCats.length === 0 && !poolLoading && (
                  <span style={{ display:"block", fontFamily:"'DM Mono',monospace",
                                 fontSize:"max(12.4px, 0.84rem)", lineHeight:1.4, marginTop:"0.25rem",
                                 color:"rgba(255,255,255,0.88)", letterSpacing:"0.02em" }}>
                    {L("from every terrain", "da tutti i terreni")}
                  </span>
                )}
              </span>
            </motion.button>
            {poolFailed === "cross" && <DidNotCome ink2={ink2} warm={warm} darkMode={darkMode} />}
          </div>
        </div>
      </motion.div>
      </>)}

      {/* ── THE CLOSING RUN BELONGS TO THE FRONT PAGE ────────────────────
          The meaning of the name, why it was built, what people have said
          and the one place to answer back: all of it is about the place,
          which is what the front page is for. */}
      {landing && (<>
      <PartMark id="about" className="hs-tail"/>

      {/* Why this exists, then an honest ask for feedback, deliberately the
          last two things on the page and in that order: explain the why
          first, then invite the reader to help shape what comes next. */}
      {/* ── THE CLOSING RUN, AND ON A PHONE IT CLOSES ────────────────────
          Everything from here down is the writing, the asking and the
          housekeeping: what the word means, why it was built, what anybody
          has said about it, the box that asks, the voice and the record.
          On a phone these carry hs-tail and sort after the chapters and the
          three explanations, so a reader who came back to do some work
          meets the work first. On a desktop the class does nothing and the
          page reads in the order it is written. */}
      <FoldOnPhone className="hs-tail" ink={ink} ink2={ink2} bdr={bdr} card={card} darkMode={darkMode} more="The whole word" sec={L("The word", "La parola")} height={240}>
        <KausLexicon ink={ink} ink2={ink2} card={card} warm={warm} sand={sand} sage={sage} darkMode={darkMode}/>
      </FoldOnPhone>
      <FoldOnPhone className="hs-tail" ink={ink} ink2={ink2} bdr={bdr} card={card} darkMode={darkMode} more="Read why I built it" sec={L("Why I built it", "Perché l'ho creato")}>
        <AboutSection ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm} sage={sage} darkMode={darkMode}/>
      </FoldOnPhone>

      {/* Anything anybody has said about this, and nothing else. It draws
          nothing at all while there is nothing real to draw, which is the
          state it ships in: see voices.js. It sits directly above the box
          that produces its own contents, so the two read as one thing. */}
      <div className="hs-tail"><VoicesPanel ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm} sand={sand} darkMode={darkMode}/></div>

      {/* THE ANSWER BOX, OPENED ON A PRESS ON A PHONE. Measured on the front
          page at 390 after the split: this card was 1274 of 4691 pixels, more
          than a quarter of the page, for a form most readers will never fill
          in. Its heading and the reason it exists stay in view; the form is
          one press away, and on a wide screen nothing changes. */}
      <FoldOnPhone className="hs-tail" ink={ink} ink2={ink2} bdr={bdr} card={card} darkMode={darkMode}
        more="Write to me" sec={L("Write to me", "Scrivimi")} height={330}>
        <FeedbackCard ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm} sand={sand} sage={sage} darkMode={darkMode}/>
      </FoldOnPhone>
      </>)}

      {/* THE RECORD GOES LAST, AND IT IS HOUSEKEEPING, NOT ARGUMENT.
          It used to sit in the middle of the closing run, between the letter
          about why this exists and the box asking for feedback, which put a
          pair of file buttons in the middle of the one stretch of the page
          that is trying to say something. Simone: give it a section, in a
          place where it does not get in the way and where it makes sense,
          at the very end of everything.
          So it is the last thing before the footer, with a rule above it
          saying what it is. Nobody has to meet it: a reader who stays on one
          machine never needs it, and the site no longer pretends otherwise.
          A reader who is moving to another machine comes looking for exactly
          this, and the end of the page is where anybody looks for the
          practical notes. */}
      {/* THE ONE SETTING LIVES WHERE THE READER WORKS. How to carry the
          record to another machine is something a reader reaches for in the
          middle of training, never while being told what the place is, so it
          closes the training ground and not the front page. (Pi's voice used
          to stand beside it as a second setting; it is not a choice now.) */}
      {train && (<>
      <div className="hs-tail"><RecordSection ink={ink} ink2={ink2} bdr={bdr} card={card} warm={warm}
        sand={sand} sage={sage} darkMode={darkMode}/></div>
      </>)}

      <div className="hs-tail"><PageFooter ink2={ink2} bdr={bdr} warm={warm} darkMode={darkMode}/></div>
    </div>
  )
}
