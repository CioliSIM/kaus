import { useState, useEffect, useMemo, useRef, Suspense, Component } from "react"
import { L, chName } from "./lang"
import { scrollPageToTop } from "./pageTop"
import { motion, AnimatePresence } from "framer-motion"
// React.lazy with one retry and a last-resort reload, so a chapter whose
// chunk fails to arrive is not a dead end. See lazyRetry.js.
import lazyRetry from "./lazyRetry"
// The last word of a chapter. Until this existed, pressing Next on the
// final slide wrote a flag to storage and left the page exactly where it
// was: the one moment with something worth saying was the one moment that
// said nothing.
import ChapterClose, { hasChapterClose } from "./ChapterClose"
import Glyph from "./glyphs"
import { setCoachChapter, VoiceMark } from "./Coach"
// Lazy, because a reader opening a chapter is opening Learn. Held
// statically this pulled the practice screens, and through them the
// question bank, into the chapter's own load.
const PracticeSession = lazyRetry(() => import("./PracticeSession"))
import { markModuleVisited, markLearnCompleted, markIntroSeen, getModuleStats, saveLearnPosition, getLearnPosition } from "./useProgress"
import { sfxStep } from "./sfx"   // the tap and the drag are installed once, at the app root
import { whiteOn } from "./textSafe"
// The one place that walks an accent down until it clears the contrast floor
// as TEXT. Written out by hand here once, as a pair of hex constants, and
// that is how a colour in this project ends up failing on a surface nobody
// measured it against.
import { textSafe } from "./PlayCard"
import { getAllSkills } from "./useSkillRating"
import { chapterOf, CHAPTERS as CHAPTERS_META } from "./skillChapters"
// The match. matches.js holds why it exists and what separates it from a
// test; everything this file does is open the door and only when it is
// earned, which is the rule the whole thing rests on.
import { MATCH_LENGTH, readinessFor, lastMatchFor, bestMatchFor, sayScore, sayWhen, sayMargin } from "./matches"
import { sayMs, makeAnswerClock } from "./answerClock"
// The diary. It counts the work: minutes with a chapter on screen and slides
// worked through, here, and the checks inside those slides from each module's
// own record(). See trainingLog.js for what it keeps and what it refuses to.
import { noteSlide, noteTime } from "./trainingLog"

// The 22 chapters are imported dynamically. Held statically they are
// roughly six megabytes of source welded into the entry bundle, so the
// landing page carries all 22 chapters before it can draw a single word.
// Each one is its own chunk here and arrives when it is opened. The map
// below still reads the same from the render, because lazyRetry returns a
// component.
const DerivativesModule = lazyRetry(() => import("./modules/DerivativesModule"))
const LimitsModule = lazyRetry(() => import("./modules/LimitsModule"))
const IntegralsModule = lazyRetry(() => import("./modules/IntegralsModule"))
const QuadraticModule = lazyRetry(() => import("./modules/QuadraticModule"))
const InequalitiesModule = lazyRetry(() => import("./modules/InequalitiesModule"))
const SystemsModule = lazyRetry(() => import("./modules/SystemsModule"))
const PolynomialsModule = lazyRetry(() => import("./modules/PolynomialsModule"))
const FunctionModule = lazyRetry(() => import("./modules/FunctionModule"))
const SequencesModule = lazyRetry(() => import("./modules/SequencesModule"))
const TrigonometryModule = lazyRetry(() => import("./modules/TrigonometryModule"))
const LogarithmsModule = lazyRetry(() => import("./modules/LogarithmsModule"))
const CombinatoricsModule = lazyRetry(() => import("./modules/CombinatoricsModule"))
const ProbabilityModule = lazyRetry(() => import("./modules/ProbabilityModule"))
const ComplexModule = lazyRetry(() => import("./modules/ComplexModule"))
const EuclideanModule = lazyRetry(() => import("./modules/EuclideanModule"))
const NumberTheoryModule = lazyRetry(() => import("./modules/NumberTheoryModule"))
const FinancialMathModule = lazyRetry(() => import("./modules/FinancialMathModule"))
const ParametricModule = lazyRetry(() => import("./modules/ParametricModule"))
const Geom3DModule = lazyRetry(() => import("./modules/Geom3DModule"))
const ProofsModule = lazyRetry(() => import("./modules/ProofsModule"))
const OlympicModule = lazyRetry(() => import("./modules/OlympicModule"))
const AnalyticGeom2DModule = lazyRetry(() => import("./modules/AnalyticGeom2DModule"))
import BackPill from "./BackPill"
import { track } from "./measure"

const MODULE_MAP = {
  1:  QuadraticModule,
  2:  InequalitiesModule,
  3:  SystemsModule,
  4:  PolynomialsModule,
  5:  FunctionModule,
  6:  SequencesModule,
  7:  LimitsModule,
  8:  TrigonometryModule,
  9:  AnalyticGeom2DModule,
  10: LogarithmsModule,
  11: CombinatoricsModule,
  12: ProbabilityModule,
  13: ComplexModule,
  14: EuclideanModule,
  15: NumberTheoryModule,
  16: FinancialMathModule,
  17: ParametricModule,
  18: Geom3DModule,
  19: ProofsModule,
  20: OlympicModule,
  21: DerivativesModule,
  22: IntegralsModule,
}

// The question pool and the four session builders live in their own chunk:
// they are 450 KB of data that no first screen needs. The re-export keeps
// every existing `from "./Module"` import working.
// questionPool is 535 KB, the single heaviest asset in the app, and it is
// needed only once Practice is actually open. It is imported on demand
// below. The re-export that used to sit here was never used by the app
// (every screen imports from questionPool directly, and Home already does
// it dynamically); all it did was weld the bank to anything that touched
// this file.


const MODULE_NAMES = {
  1:"Quadratic Equations",2:"Quadratic Inequalities",3:"Systems of Equations",
  4:"Polynomials",5:"Function Analysis",6:"Sequences",7:"Limits",8:"Trigonometry",
  9:"Analytic Geometry 2D",10:"Logarithms & Exp",11:"Combinatorics",12:"Probability",
  13:"Complex Numbers",14:"Euclidean Geometry",15:"Number Theory",16:"Financial Math",
  17:"Parametric Equations",18:"Analytic Geometry 3D",19:"Mathematical Proofs",
  20:"Olympiad Mathematics",21:"Derivatives",22:"Integrals",
}


// ── ChapterLoading ───────────────────────────────────────────────────────────
// What fills the gap while a chapter chunk arrives. The three dots are the
// mark's own geometry (KausMark.jsx) and they warm up in the mark's own
// order: the premise first, the two consequences after it. A fixed
// min-height keeps the page from jumping when the real slide lands on top
// of it.
// ── ChapterFailed / ChapterBoundary ─────────────────────────────────────────
// A CHAPTER THAT WILL NOT OPEN USED TO TAKE THE WHOLE APP WITH IT.
// Every chapter is a lazy import inside a Suspense, and Suspense handles the
// WAIT, not the failure. Two ordinary things make the import reject: a reader
// with the page open when a new version is deployed asks for a chunk filename
// that no longer exists, and a phone that loses signal mid-navigation gets
// nothing back. Either one threw past the Suspense, past the root, and left a
// blank page with no way out: no header, no back, nothing to press, on a site
// whose whole shape is twenty-two chapters a reader moves between.
//
// Practice already had a boundary of its own (`PracticeErrorBoundary`), so the
// chapter being the one unguarded branch was an oversight rather than a
// decision. This says what happened in one line, offers the two things worth
// offering, and keeps the chrome, which is what makes it a page rather than a
// crash.
// The wording is overridable because the SAME screen covers two different
// failures: a chapter component that does not arrive, and a chapter's
// questions that do not arrive. Both are a dynamic import, so both are
// cured by the same thing and the buttons are the same; what differs is
// what is actually true on screen, and saying "this chapter did not open"
// over an open chapter would be the kind of small lie that makes a reader
// stop believing the rest.
function ChapterFailed({ darkMode, onRetry, onHome, kicker, lead, body, alt }) {
  const ink  = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const warm = darkMode ? "#d4703a" : "#c8602a"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"
  const btn = (fill) => ({
    fontFamily: "'DM Mono',monospace", fontSize: "1rem", fontWeight: 700,
    letterSpacing: "0.04em", padding: "0.7rem 1.15rem", borderRadius: 11,
    minHeight: 44, cursor: "pointer",
    border: `2px solid ${warm}`,
    background: fill ? warm : "transparent",
    color: fill ? (darkMode ? "#14110c" : "#ffffff") : warm,
  })
  return (
    <div role="alert"
      style={{ minHeight: "52vh", display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center", gap: "1rem",
        textAlign: "center", padding: "0 1rem" }}>
      <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.78rem)",
        fontWeight: 800, letterSpacing: "0.16em", textTransform: "uppercase",
        color: warm }}>
        {kicker || L("this chapter did not open", "questo capitolo non si è aperto")}
      </div>
      <div style={{ fontFamily: "'Fraunces',serif", fontSize: "1.5rem",
        color: ink, lineHeight: 1.4, maxWidth: "26rem" }}>
        {lead || L("Something went wrong loading it, and nothing you did caused it.", "Qualcosa è andato storto nel caricarlo, e non l'hai causato tu.")}
      </div>
      <div style={{ fontSize: "1.12rem", color: ink2, lineHeight: 1.6, maxWidth: "26rem" }}>
        {body || L(`Your progress is stored on this device and is untouched. Opening it again usually works, and if the site was updated a moment ago, reloading the page will certainly fix it.`,
                   `I tuoi progressi sono salvati su questo dispositivo, intatti. Di solito riaprirlo funziona, e se il sito è stato aggiornato un momento fa, ricaricare la pagina lo risolve di sicuro.`)}
      </div>
      <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap",
        justifyContent: "center", marginTop: "0.3rem", borderTop: `1px solid ${bdr}`,
        paddingTop: "1rem" }}>
        {/* RELOAD, NOT RE-RENDER. Re-mounting the lazy component with a new
            key looks like the tidy fix and does nothing: React caches the
            REJECTED promise of a failed `lazy` import, so every retry
            resolves to the same failure and the reader presses a button that
            cannot work. Verified by blocking the chunk and pressing it. A
            reload is what actually recovers, and when the cause is a deploy
            it is also the only thing that can, because it is the stale
            index.html that has to go.
            Since lazyRetry.js, a chapter that does not arrive has already
            tried a second time, and has already reloaded the page once by
            itself unless it did that recently. So a reader who is looking at
            this screen is past the automatic cures, which is exactly why the
            button here is a reload and not a retry. */}
        <button type="button" onClick={onRetry} style={btn(true)}>{L("Reload the page", "Ricarica la pagina")}</button>
        {/* THE SECOND BUTTON IS WHATEVER STILL WORKS. For a chapter that did
            not open, nothing in it does, so the way out is the chapter list.
            For a chapter whose questions did not arrive, the chapter itself
            is on screen and readable, and offering that is better than
            offering the door: the reader came to work on this subject, and
            one of the two ways of working on it is fine. The page said
            "Learn still works" in a sentence before it offered it as a
            press, which is a claim where a button belongs. */}
        {alt
          ? <button type="button" onClick={alt.onClick} style={btn(false)}>{alt.label}</button>
          : <button type="button" onClick={onHome} style={btn(false)}>{L("Back to chapters", "Torna ai capitoli")}</button>}
      </div>
    </div>
  )
}

class ChapterBoundary extends Component {
  constructor(props) { super(props); this.state = { failed: false } }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error) { console.error("Chapter failed to open:", error) }
  componentDidUpdate(prev) {
    // A different chapter, or the same one asked for again, gets a clean slate.
    if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false })
  }
  render() {
    if (this.state.failed) {
      return <ChapterFailed darkMode={this.props.darkMode}
        onRetry={() => this.props.onRetry?.()}
        onHome={this.props.onHome}/>
    }
    return this.props.children
  }
}

function ChapterLoading({ darkMode }) {
  const ink2 = darkMode ? "#a8a29a" : "#4a4540"
  const warm = darkMode ? "#d4703a" : "#c8602a"
  const DOTS = [[13, 4.6], [4.6, 18.4], [21.4, 18.4]]
  return (
    <div role="status" aria-live="polite"
         style={{ minHeight:"58vh", display:"flex", flexDirection:"column",
                  alignItems:"center", justifyContent:"center", gap:"1.2rem" }}>
      <style>{`@keyframes kausDot { 0%,72%,100% { opacity:0.22 } 34% { opacity:1 } }
        @media (prefers-reduced-motion: reduce) {
          .kausDot { animation: none !important; opacity: 0.6 !important }
        }`}</style>
      <svg viewBox="0 0 26 23" width="58" height="51" aria-hidden="true">
        {DOTS.map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r={3.5} fill={warm} className="kausDot"
                  style={{ animation:`kausDot 1.3s ease-in-out ${i * 0.17}s infinite` }} />
        ))}
      </svg>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.9rem", color:ink2,
                    letterSpacing:"0.1em", textTransform:"uppercase", opacity:0.8 }}>
        {L("opening the chapter", "apro il capitolo")}
      </div>
    </div>
  )
}

// `openAt` is how the misconceptions page acts rather than only reports: it
// opens this chapter in Learn at the exact slide that takes a belief apart,
// skipping both the Learn/Practice intro and the resume prompt, because a
// reader arriving that way was sent rather than asked to choose.
// The breadcrumb's type, in one place because it is now written twice: as a
// div on the chapter's opening screen and as the page's h1 on every slide.
// A heading carries browser defaults for size, weight and margin, so every
// one of them is stated here.
const CHAPTER_NAME_STYLE = (ink) => ({
  fontFamily:"'Fraunces',serif", fontSize:"1.3rem", fontWeight:700, color:ink,
  letterSpacing:"-0.015em", lineHeight:1.2, minWidth:0, overflowWrap:"break-word",
  margin:0,
})

export default function Module({ n, darkMode, setDarkMode, goHome, homeLabel = "Chapters", openAt = null,
                                 openMode = null }) {
  const stats = getModuleStats(n)
  const hasSeenIntro = !!stats.introSeen
  // `mode` never starts at "intro": a chapter puts one screen in front of
  // its content, not two asking the same question. The generic prompt
  // ("Choose where to start") carried no chapter, no subject, nothing that
  // could only be said about the thing just clicked, while the chapter's
  // own opening screen carries its equation, its applications and the strip
  // that knows who is arriving. IntroScreen and `hasSeenIntro` below are
  // left in place but are no longer reached.
  // `openMode` is the one way a chapter opens anywhere other than Learn.
  //
  // IT USED TO MEAN ONE THING, "Practice", set when a reader was asked which
  // half they wanted. It now also carries "match", because the day's sheet
  // offers the fixture by name: a button that says "Put me on" and lands the
  // reader on the chapter door, two taps short of the fixture, is a button
  // that lied, and the one thing the sheet cannot afford is a row that does
  // not do what it says.
  //
  // A MATCH THAT CANNOT BE PLAYED FALLS BACK TO PRACTICE rather than opening
  // a screen with nothing in it. The sheet only offers the fixture when
  // readinessFor says so, and this is the belt beside that brace: the two
  // reads are a moment apart and the record can change in between.
  const [mode, setMode] = useState(() => {
    if (openMode === "practice") return "practice"
    if (openMode === "match") {
      try { return readinessFor(n).ready ? "match" : "practice" } catch { return "practice" }
    }
    return "learn"
  })
  const [practiceCompletedOnce, setPracticeCompletedOnce] = useState(!!stats.practiceTotalQ)
  const [forceRetry, setForceRetry] = useState(false)
  // The resume prompt stays undecided until a choice is made, then stays
  // decided for the rest of this visit, so switching between the Learn and
  // Practice tabs does not re-prompt every time.
  const savedPosition = useMemo(() => getLearnPosition(n), [n])
  const [resumeDecision, setResumeDecision] = useState(openAt != null ? "sent" : null)
  // Set when the reader presses Next on the final slide, cleared whenever
  // they come back into Learn, so the closing screen belongs to the walk
  // that earned it and is never what a chapter opens on.
  const [learnDone, setLearnDone] = useState(false)

  const ink  = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"
  const warm = darkMode ? "#d4703a" : "#c8602a"
  // One step deeper than `warm`, used only as the fill under the white
  // label of the selected Learn/Practice tab. See the note at that
  // button for the measurement.
  const TAB_FILL = darkMode ? "#b55524" : "#a24c1c"
  const sage = darkMode ? "#4a8070" : "#2d5a4e"
  const card = darkMode ? "#1a1714" : "#ffffff"

  useEffect(() => { if (mode === "learn") setLearnDone(false) }, [mode])
  // Pi's off-script asides should belong to this chapter while the reader
  // is inside it, in the lesson as well as in practice.
  useEffect(() => { setCoachChapter(n); return () => setCoachChapter(null) }, [n])

  useEffect(() => {
    markModuleVisited(n)
    // The chapter number and nothing else: which chapters get opened and
    // which never do is the whole question.
    track("chapter_opened", { at: n })
  }, [n])

  function leaveIntro(nextMode) {
    markIntroSeen(n)
    setMode(nextMode)
  }

  const ModuleComponent = MODULE_MAP[n]
  // Memoized so the adaptive (weakness-biased) ordering is computed once
  // per module visit, not re-shuffled on every re-render.
  // Carries the chapter it was fetched for, so switching chapters cannot
  // hand the new one the old one's questions for a frame.
  // The whole chapter listens for its own sounds through this.
  const sfxRef = useRef(null)
  // THE CHAPTER NO LONGER INSTALLS ITS OWN. App.jsx installs the same
  // listener on the document, so a second one here would answer every press
  // inside a slide twice: one tap at two different gains, which reads as a
  // rattle rather than as a louder tap. The hook is kept below with its note
  // because it is where the behaviour was worked out.
  // useChapterSfx(sfxRef)
  // Set by onSlideChange, read by useRevealAnchor so the two scroll paths
  // never pull in opposite directions.
  const slideChangedAtRef = useRef(0)
  // Bumped once per slide change. An anchor loop started on one slide
  // compares this against the value it was born with and abandons when they
  // differ, which is the only reliable way to know the page it measured has
  // gone.
  const slideSerialRef = useRef(0)
  useRevealAnchor(sfxRef, slideChangedAtRef, slideSerialRef)

  const [qpack, setQpack] = useState(null)
  // A FETCH THAT FAILED IS NOT A FETCH STILL RUNNING. The catch here used
  // to be empty, which meant a chapter whose questions never arrived sat on
  // the loading dots for as long as the reader was willing to watch them:
  // the one thing the screen said was the one thing that was not true.
  // Carries the chapter it failed for, so moving to another chapter does
  // not inherit it, and clearing it is what asks for another attempt.
  // ── HOW LONG A CHAPTER WAS ACTUALLY ON SCREEN ───────────────────────────
  // VISIBLE TIME ONLY, the same stopwatch a question uses, for the same
  // reason: a chapter left open in a background tab over lunch is not an hour
  // of training, and a diary that says it is would be the one number in this
  // app that flatters the reader. Started when Learn opens, read and
  // restarted on every slide change, and banked on the way out so the last
  // slide of a session is not lost.
  const learnClockRef = useRef(null)
  useEffect(() => {
    if (mode !== "learn") return
    const c = makeAnswerClock().start()
    learnClockRef.current = c
    return () => {
      try { noteTime(c.read()) } catch {}
      try { c.detach() } catch {}
      learnClockRef.current = null
    }
  }, [mode, n])
  const [qfail, setQfail] = useState(null)
  // THE MATCH HAS ITS OWN PACK, AND IT HAS TO. Its pick is representative
  // rather than weakness-biased (see getMatchQuestions in chapterPool.js), so
  // sharing one piece of state with practice would mean whichever screen was
  // opened first decided what the other one asked.
  const [mpack, setMpack] = useState(null)
  const [mfail, setMfail] = useState(null)
  const questions = qpack && qpack.n === n ? qpack.questions : null
  const matchQs = mpack && mpack.n === n ? mpack.questions : null
  const matchFailed = !!mfail && mfail.n === n
  const qFailed = !!qfail && qfail.n === n
  useEffect(() => {
    if (mode !== "practice" || questions || qFailed) return
    let alive = true
    // chapterPool, not questionPool: a chapter's own session needs this
    // chapter's questions and the picker, and nothing about beliefs. That
    // is the difference between fetching 30 KB and fetching the whole bank.
    import("./chapterPool")
      .then(m => m.getDefaultQuestions(n))
      .then(questions => { if (alive) setQpack({ n, questions }) })
      .catch(e => {
        console.warn(`[practice] chapter ${n} questions did not arrive`, e)
        if (alive) setQfail({ n })
      })
    return () => { alive = false }
  }, [mode, n, questions, qFailed])
  // The same fetch, the same failure handling, for the match. Not folded into
  // the effect above: that one is keyed on `questions` and would re-run and
  // re-fetch the chapter every time the match pack arrived.
  useEffect(() => {
    if (mode !== "match" || matchQs || matchFailed) return
    let alive = true
    import("./chapterPool")
      .then(m => m.getMatchQuestions(n, { length: MATCH_LENGTH }))
      .then(qs => { if (alive) setMpack({ n, questions: qs }) })
      .catch(e => {
        console.warn(`[match] chapter ${n} questions did not arrive`, e)
        if (alive) setMfail({ n })
      })
    return () => { alive = false }
  }, [mode, n, matchQs, matchFailed])
  // WHETHER THE READER CAN BE PUT ON, read when the screen that offers it is
  // actually on. It reads the whole skill record, so it is not computed on
  // every render of a chapter the reader is only reading.
  const readiness = useMemo(
    () => (mode === "practice" || mode === "match") ? readinessFor(n) : null,
    [mode, n, practiceCompletedOnce])
  const bestPct = stats.practiceTotalQ
    ? Math.round((stats.practiceScore / stats.practiceTotalQ) * 100)
    : null

  function handlePracticeDone() {
    setPracticeCompletedOnce(true)
    setMode("learn")
  }

  // The column is 900, not the 720 that suits a slide of mostly text. A
  // practice question is a diagram, a question and three option tiles, and
  // at 720 on a 1366 screen the whole surface is a narrow strip with three
  // hundred pixels of empty cream either side.
  return (
    <div ref={sfxRef} style={{ maxWidth: 900, margin: "0 auto", padding: "1.5rem 1.2rem 4rem" }}>

      {/* Top bar */}
      {/* Both halves of this row wrap, and the title is allowed to break.
          As a rigid flex with no wrapping, on a 390px phone the chapter
          title pushes the Learn/Practice pills 53px past the right edge of
          the viewport and the whole page scrolls sideways, in every
          chapter. */}
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center",
                    marginBottom:"1.5rem", flexWrap:"wrap", gap:"0.7rem" }}>
        <div style={{ display:"flex", alignItems:"center", gap:"1rem", flexWrap:"wrap",
                      minWidth:0, flex:"1 1 auto" }}>
          {/* Named rather than a bare "Back": a second, different back
              button lives inside the module's own slide navigation just
              below this bar, and the two read as identical. This one exits
              the chapter entirely, back to the chapter grid, so it says so;
              the in-slide one only steps back one slide and is labelled
              "Previous". The tinted sage pill keeps it visually distinct
              from that warm-toned one: same pill language, different
              accent, matching each button's job. */}
          {/* It says where it goes. A reader sent here from a cause, a claim
              or the skills map gets a pill back to the page that sent them,
              not one to the home page they were not on. */}
          <BackPill onClick={goHome} hue={warm} dark={darkMode} style={{ minHeight:44 }}>
            {homeLabel}
          </BackPill>
          {/* A BREADCRUMB, NOT A SECOND HEADLINE. Measured at 390 on the
              chapter's opening screen: this line printed the chapter's name
              at 26.4px and the chapter's own title printed the same two
              words at 32px, 345px below it, both inside the first
              screenful, with nothing between them but the formula. The
              reader's first act in every chapter was reading the same name
              twice. The words stay, because on the Practice tab and on the
              later slides this is the only thing naming the chapter; what
              goes is the claim to be a headline. */}
          {/* A breadcrumb, still, but a legible one: on the Practice tab and
              on every slide after the first this line is the ONLY thing
              naming the chapter, and at 1.12rem in the quieter ink it was
              the smallest type in the bar. Up a step and into full ink; it
              is still half the size of the chapter's own title, so it
              cannot be mistaken for the headline. */}
          {/* AND IT IS THE PAGE'S HEADING. Measured with a heading sweep:
              the chapter's opening screen had one h1, the chapter's own
              title, and every learn slide and the whole practice tab had NO
              heading of any level, so a reader moving by headings had
              nothing to land on in the place this app is mostly read. This
              line is the one thing naming the page everywhere, so it is the
              h1, and ChapterTitle's big line on the opening screen is the
              h2 under it. Nothing about how either one looks changes: both
              carry their own type, and the note above about this not being
              a headline is about its size, not its tag. The intro screen
              has an h1 of its own, so there it stays a plain div. */}
          {mode === "intro"
            ? <div style={CHAPTER_NAME_STYLE(ink)}>{chName(CHAPTERS_META[n], n) || MODULE_NAMES[n] || `Chapter ${n}`}</div>
            : <h1 style={CHAPTER_NAME_STYLE(ink)}>{chName(CHAPTERS_META[n], n) || MODULE_NAMES[n] || `Chapter ${n}`}</h1>}
        </div>
        {/* NOT DURING A MATCH. The segmented control has two positions and a
            match is neither of them, so during one it showed up with neither
            half lit, and pressing either would have walked out of a match in
            progress without a word about the result being lost. A match is
            ten questions; the way out of it is finishing it, and the back
            arrow above is still there for a reader who means to leave. */}
        {mode !== "intro" && mode !== "match" && (
          <div style={{ display:"flex", gap:"0.5rem", alignItems:"center", flexWrap:"wrap" }}>
            {/* THE SELECTED TAB IS A SURFACE CARRYING WHITE TYPE, and the
                warm accent is not dark enough to be one: white on it
                measured 4.07:1 at 12.5px, under the 4.5 this size needs.
                The same hue taken one step deeper carries white at
                4.9:1. Only the FILL of the selected tab changes; the
                border, the unselected tab and the hue everywhere else on
                the page are untouched, because they are not holding
                white type. */}
            {/* ONE SEGMENTED CONTROL, not two loose buttons. The pair used
                to be two separate 7px-radius rectangles with a 1px border,
                a 0.78rem label and nothing tying them together, which is
                the oldest styling left anywhere in the chapter chrome. They
                now share a tinted track with a single rounded fill that
                SLIDES between them, so the choice reads as one control with
                two positions. The emoji stay, at a size you can actually
                see, because they are what makes the two halves tellable
                apart at a glance. */}
            {/* AND IT WRAPS RATHER THAN RUNNING OFF THE EDGE. A reader who
                turns text size up, which is text-only zoom rather than the
                browser's whole-page kind, doubles what is inside these two
                buttons while the window stays 390 wide. Measured: the track
                reached 509px and PRACTICE was cut off the right of the
                screen, on every chapter, with the page scrolling sideways to
                reach it. Wrapping costs nothing at the sizes everybody else
                reads at, where the pair has always fitted on one line, and
                at double it puts the two halves one above the other, which
                is still one control with two positions. */}
            <div style={{ display:"flex", gap:0, padding:3, borderRadius:12,
                          flexWrap:"wrap", maxWidth:"100%",
                          border:`1.5px solid ${bdr}`,
                          background: darkMode ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.035)" }}>
              {["learn","practice"].map(m => {
                const on = mode === m
                return (
                  <button key={m} onClick={() => { setMode(m); scrollPageToTop() }}
                    aria-pressed={on}
                    style={{
                      position:"relative", border:"none", background:"none",
                      // 38px, on the control that switches between the two
                      // halves of every chapter, and it is pressed on every
                      // visit. A finger wants forty-four.
                      borderRadius:9, padding:"0.62rem 0.85rem", minHeight:44,
                      cursor:"pointer", fontFamily:"'DM Mono',monospace",
                      display:"flex", alignItems:"center", gap:"0.42rem",
                      minWidth:0, maxWidth:"100%",
                      WebkitTapHighlightColor:"transparent",
                    }}>
                    {on && (
                      <motion.span layoutId="kaus-tab-fill"
                        transition={{ type:"spring", stiffness:420, damping:34 }}
                        style={{ position:"absolute", inset:0, borderRadius:9,
                                 background:TAB_FILL,
                                 boxShadow:"0 2px 8px rgba(0,0,0,0.18)" }}/>
                    )}
                    {/* THE TWO EMOJI ON THE MOST-PRESSED CONTROL IN THE APP.
                        A book and a pencil, rendered by whatever phone the
                        reader holds, on the one control every chapter visit
                        begins with. They are drawn now, in the same hand as
                        the six disciplines: a page with the mathematics on
                        it, and a hurdle. The grayscale filter went with
                        them, because a drawn mark takes the colour it is
                        given and never needs desaturating. */}
                    <span aria-hidden="true" style={{ position:"relative", lineHeight:0,
                      display:"grid", placeItems:"center", flexShrink:0 }}>
                      <Glyph id={m} col={on ? "#fffdf8" : ink2} size={18}/>
                    </span>
                    <span style={{ position:"relative", fontSize:"max(12.4px, 0.84rem)", fontWeight:800,
                      letterSpacing:"0.1em", textTransform:"uppercase",
                      color: on ? "#fff" : ink2 }}>
                      {m === "learn" ? L("Learn", "Impara") : L("Practice", "Pratica")}
                    </span>
                    {m === "practice" && practiceCompletedOnce && (
                      <span style={{ position:"relative", fontSize:"max(12.4px, 0.78rem)",
                        color: on ? "#fff" : ink2 }}>✓</span>
                    )}
                  </button>
                )
              })}
            </div>
            {/* No dark-mode toggle: the app stays in its light theme inside
                chapters. The `darkMode`/`setDarkMode` plumbing is left
                untouched everywhere else, and is harmless because nothing
                here calls setDarkMode(true), so every `darkMode ? X : Y`
                conditional across the 22 module files can stay as it
                is. */}
            {/* And no mute switch either, because a switch that is always
                there is an invitation to use it. What IS here is Pi's own
                mark, which appears only while he is actually speaking, so
                the reader can stop the line he is on, and stays, crossed
                through, if the voice has been turned off, so it can be
                turned back on in one tap. See VoiceMark in Coach.jsx. */}
            <VoiceMark dark={darkMode} col={ink} style={{ margin:"-11px -10px" }}/>
          </div>
        )}
        {mode === "intro" && <VoiceMark dark={darkMode} col={ink} style={{ margin:"-11px -10px" }}/>}
      </div>

      <div style={{ height:1, background:`linear-gradient(90deg, transparent, ${bdr}, transparent)`, marginBottom:"1.5rem" }}/>

      <AnimatePresence mode="wait">
        {/* EVERY CONTROL INSIDE A CHAPTER IS AT LEAST A THUMB TALL.
            Measured across all 177 slides, twenty-eight of them carried a
            button between 28 and 40 pixels high: fence arrows, digit chips,
            play and pause, "Do it", "Check". Each was written inline in its
            own chapter with its own padding, so there was no one place to
            fix them and no way to keep the next one from being written the
            same size. There is now: the class on this wrapper, and one rule
            in index.css. A floor, not a size, so anything already big enough
            is untouched. */}
        <motion.div key={mode} className="kaus-slide"
          initial={{ opacity:0, y:12 }} animate={{ opacity:1, y:0 }}
          exit={{ opacity:0 }} transition={{ duration:0.2 }}>

          {mode === "intro" ? (
            <IntroScreen
              darkMode={darkMode}
              moduleName={chName(CHAPTERS_META[n], n) || MODULE_NAMES[n] || `Chapter ${n}`}
              onStartLearn={() => leaveIntro("learn")}
              onStartPractice={() => leaveIntro("practice")}
            />
          ) : mode === "match" ? (
            /* ── THE MATCH ────────────────────────────────────────────────
               The same PracticeSession under the four rules of a match; the
               rules live in the session, next to the things they switch off,
               so the two cannot drift apart. The way out goes back to
               Practice rather than to Learn: a reader who has just played a
               match is in the half of the chapter where the work happens. */
            matchFailed ? (
              <ChapterFailed
                darkMode={darkMode}
                kicker={L("the fixture did not arrive", "la partita non è arrivata")}
                lead={L("The chapter is here. The ten questions its fixture wanted are not.", "Il capitolo c'è. Le dieci domande della sua partita no.")}
                body={L("Nothing you did caused it, and everything you have answered so far is stored on this device and untouched. Reloading the page is what gets them.", "Non l'hai causato tu, e tutto quello a cui hai risposto finora è salvato su questo dispositivo, intatto. Ricaricare la pagina li fa arrivare.")}
                onRetry={() => window.location.reload()}
                onHome={goHome}
                alt={{ label: L("Train instead", "Allenati invece"), onClick: () => setMode("practice") }}
              />
            ) : !matchQs ? (
              <ChapterLoading darkMode={darkMode} />
            ) : matchQs.length === 0 ? (
              /* A chapter with nothing a match can ask. It cannot happen
                 with the bank as it stands, and a blank screen is still the
                 wrong answer if it ever does. */
              <ChapterFailed
                darkMode={darkMode}
                kicker={L("no fixture here yet", "ancora nessuna partita qui")}
                lead={L("There is not enough in this chapter for a fixture.", "In questo capitolo non c'è abbastanza per una partita.")}
                body={L("Training works exactly as it always has, and the chapter is unaffected.", "L'allenamento funziona come sempre, e il capitolo non ne risente.")}
                onRetry={() => setMode("practice")}
                onHome={goHome}
              />
            ) : (
              <ChapterBoundary darkMode={darkMode} resetKey={`m-${n}`}
                onRetry={() => window.location.reload()} onHome={goHome}>
              <Suspense fallback={<ChapterLoading darkMode={darkMode} />}>
                <PracticeSession
                  key={`match-${n}-${mpack?.at || 0}`}
                  questions={matchQs}
                  moduleN={n}
                  kind="match"
                  dark={darkMode}
                  doneLabel={L("Back to training", "Torna ad allenarti")}
                  onDone={() => { setMpack(null); setForceRetry(false); setMode("practice") }}
                />
              </Suspense>
              </ChapterBoundary>
            )
          ) : mode === "practice" ? (
            practiceCompletedOnce && !forceRetry ? (
              <PracticeAlreadyDone
                darkMode={darkMode}
                pct={bestPct}
                attempts={stats.practiceAttempts || 1}
                // Whether a second run of this chapter would close on a
                // last one, which is true only of a reader already rated on
                // something it asks about. See pickBoss in chapterPool.js.
                endsOnWeakest={(() => {
                  try { return Object.keys(getAllSkills() || {}).some(id => chapterOf(id) === n) }
                  catch { return false }
                })()}
                onRetry={() => setForceRetry(true)}
                onBackToLearn={() => setMode("learn")}
                // THE DOOR TO THE MATCH, AND IT IS SHUT UNTIL IT IS EARNED.
                // Null is the closed door and the screen then says nothing
                // about matches at all: an offer a reader cannot take is
                // worse than no offer, and a locked control with a
                // requirement printed under it turns the thing into a
                // target to grind at. readiness carries the figures anyway,
                // so the screen can say how far off it is in one quiet line
                // rather than as a gate.
                matchReady={!!readiness?.ready}
                readiness={readiness}
                onMatch={readiness?.ready ? () => { setMpack(null); setMode("match"); scrollPageToTop() } : null}
                lastMatch={lastMatchFor(n)}
                bestMatch={bestMatchFor(n)}
              />
            ) : qFailed ? (
              /* RELOAD HERE TOO, AND FOR A REASON THAT WAS MEASURED RATHER
                 THAN ASSUMED. The first version of this screen offered a
                 real retry, on the grounds that the questions are a data
                 fetch this file owns rather than a React.lazy component. It
                 is the same fetch either way: a dynamic import. Blocking
                 the chunk and pressing the button produced exactly ONE
                 network request, because a module script whose fetch failed
                 is written off in the browser's module map for the life of
                 the document and every later import of that address fails
                 without asking. lazyRetry.js says so in its own notes; this
                 is the second place it is true. */
              <ChapterFailed
                darkMode={darkMode}
                kicker={L("the questions did not arrive", "le domande non sono arrivate")}
                lead={L("The chapter is here. Its questions are not.", "Il capitolo c'è. Le sue domande no.")}
                /* The reason the browser will not fetch it again is real and
                   it is in the notes above. It is not on the page: a reader
                   who came to practise quadratics is owed what happened,
                   what they can do, and nothing about module maps. */
                body={L("Nothing you did caused it, and everything you have answered so far is stored on this device and untouched. Reloading the page is what gets them.", "Non l'hai causato tu, e tutto quello a cui hai risposto finora è salvato su questo dispositivo, intatto. Ricaricare la pagina li fa arrivare.")}
                onRetry={() => window.location.reload()}
                onHome={goHome}
                alt={{ label: L("Read the chapter instead", "Leggi il capitolo invece"), onClick: () => setMode("learn") }}
              />
            ) : !questions ? (
              <ChapterLoading darkMode={darkMode} />
            ) : (
              <ChapterBoundary darkMode={darkMode} resetKey={`p-${n}`}
                onRetry={() => window.location.reload()} onHome={goHome}>
              <Suspense fallback={<ChapterLoading darkMode={darkMode} />}>
                <PracticeSession
                  questions={questions}
                  moduleN={n}
                  dark={darkMode}
                  onDone={() => { setForceRetry(false); handlePracticeDone() }}
                  // ANOTHER RUN, FROM THE SCREEN THAT OFFERS ONE. Clearing
                  // the pack sends the effect above back to
                  // getDefaultQuestions, so the next run is a fresh pick
                  // out of the chapter's twenty-four rather than the same
                  // sixteen reshuffled, and forceRetry keeps the recap
                  // screen from standing in the way on the way back in.
                  onRetry={() => { setForceRetry(true); setQpack(null) }}
                />
              </Suspense>
              </ChapterBoundary>
            )
          ) : learnDone && hasChapterClose(n) ? (
            /* THE END OF THE WALK. The chapter's own last slide has been
               read and its Next pressed, so what stands here is the one
               screen in the app whose only job is to say why any of it was
               worth the hour. It replaces the chapter rather than sitting
               under it, because a closing word with nine slides still
               scrolling above it is a footnote. */
            <ChapterClose n={n} dark={darkMode}
              onPractice={() => { setLearnDone(false); setMode("practice") }}
              // THE RESUME OFFER HAS TO GO WITH IT. `savedPosition` is read
              // once at mount, and finishing the chapter deletes the stored
              // position, so without this the reader presses "Back through
              // the chapter" and is offered a resume to a slide that no
              // longer exists in the record. "restart" also sends the walk
              // back to slide 0, which is what the button says.
              onAgain={() => { setResumeDecision("replay"); setLearnDone(false) }}
              onHome={goHome} />
          ) : ModuleComponent ? (
            /* THE CHAPTER ALWAYS OPENS ON THE CHAPTER.
               Coming back to a chapter you had left partway used to put the
               resume question on screen INSTEAD of the chapter's own opening
               page, so the second visit of a session looked nothing like the
               first: no equation, no Learn and Practice cards, just a prompt.
               The offer is worth keeping and its place was not. It is a line
               above the opening page now, which stays exactly as it was the
               first time underneath it. */
            <>
              {savedPosition && resumeDecision === null && (
                <ResumeBar
                  darkMode={darkMode}
                  slide={savedPosition.slide}
                  onResume={() => setResumeDecision("resume")}
                  onRestart={() => setResumeDecision("restart")}
                />
              )}
              <ChapterBoundary darkMode={darkMode} resetKey={`learn-${n}`}
                onRetry={() => window.location.reload()} onHome={goHome}>
              <Suspense fallback={<ChapterLoading darkMode={darkMode} />}>
              {/* `sent` and `startSlide` are read once, when the chapter
                  component first mounts, so choosing Resume has to build it
                  again rather than hand the running one a new prop it will
                  never look at. The key carries the decision for that. */}
              <ModuleComponent key={`ch-${n}-${resumeDecision || "fresh"}`}
                mode="learn" darkMode={darkMode}
                // "replay" is the walk asked for from the closing screen: a
                // remount with a fresh key, opened straight into the slides
                // rather than on the chapter's front door, because the button
                // that sets it says "Back through the chapter".
                sent={openAt != null || resumeDecision === "resume" || resumeDecision === "replay"}
                startSlide={openAt != null ? openAt : (resumeDecision === "resume" ? savedPosition.slide : 0)}
                onSlideChange={(idx, total) => {
                  sfxStep()
                  // A SLIDE IS COUNTED ON THE WAY OUT OF IT, not on the way
                  // in: this fires when the reader LEAVES one, so opening a
                  // chapter and closing it again is nothing rather than nine
                  // slides of training. The same press banks the minutes
                  // spent on the slide just left.
                  try { noteSlide(1) } catch {}
                  try { noteTime(learnClockRef.current?.read() ?? 0); learnClockRef.current?.start() } catch {}
                  slideChangedAtRef.current = (typeof performance !== "undefined" ? performance.now() : Date.now())
                  slideSerialRef.current += 1
                  scrollPageToTop()
                  if (openAt == null) saveLearnPosition(n, idx, total)
                }}
                onComplete={() => { markLearnCompleted(n); setLearnDone(true) }}
                onGoToPractice={() => setMode("practice")} />
              </Suspense>
              </ChapterBoundary>
            </>
          ) : (
            <ComingSoon n={n} darkMode={darkMode} />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

// ── Intro screen, explains Learn vs Practice ─────────────────────────
function IntroScreen({ darkMode, moduleName, onStartLearn, onStartPractice }) {
  const ink  = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"
  const warm = darkMode ? "#d4703a" : "#c8602a"
  const sage = darkMode ? "#4a8070" : "#2d5a4e"
  const card = darkMode ? "#1a1714" : "#ffffff"

  return (
    <div style={{ maxWidth:680, margin:"2rem auto", textAlign:"center" }}>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.78rem)", color:warm,
                    letterSpacing:"0.16em", textTransform:"uppercase", marginBottom:"0.8rem" }}>
        {L("New chapter", "Nuovo capitolo")}
      </div>
      <h1 style={{ fontFamily:"'Fraunces',serif", fontSize:"2.2rem", fontWeight:400,
                   color:ink, marginBottom:"0.8rem" }}>
        {moduleName}
      </h1>
      <p style={{ fontSize:"1rem", color:ink2, lineHeight:1.7, marginBottom:"2.2rem",
                  maxWidth:500, marginLeft:"auto", marginRight:"auto" }}>
        {L("Choose where to start. Most people start with Learn, but if you already know this topic, jump straight into Practice.", "Scegli da dove partire. Quasi tutti partono da Impara, ma se l'argomento lo conosci già, salta dritto alla Pratica.")}
      </p>

      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"1.2rem" }}>
        <motion.button
          whileHover={{ y:-3, boxShadow:darkMode?"0 10px 32px rgba(0,0,0,0.5)":"0 10px 32px rgba(0,0,0,0.1)" }}
          whileTap={{ scale:0.98 }}
          onClick={onStartLearn}
          style={{ background:card, borderRight: `1px solid ${bdr}`, borderBottom: `1px solid ${bdr}`, borderLeft: `1px solid ${bdr}`, borderTop:`4px solid ${warm}`,
                   borderRadius:14, padding:"1.8rem 1.5rem", textAlign:"left",
                   cursor:"pointer", fontFamily:"inherit" }}>
          <div aria-hidden="true" style={{ marginBottom:"0.6rem", lineHeight:0 }}>
            <Glyph id="learn" col={warm} size={34}/>
          </div>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.36rem", color:ink, marginBottom:"0.6rem" }}>
            {L("Learn", "Impara")}
          </div>
          <div style={{ fontSize:"0.96rem", color:ink2, lineHeight:1.7, marginBottom:"1.2rem" }}>
            {L("The drill. Step-by-step explanations, worked examples, and quick checks along the way. This is where intuition gets built: slowly, deliberately.", "L'esercizio. Spiegazioni passo per passo, esempi svolti e piccole verifiche lungo la strada. È qui che si costruisce l'intuizione: piano, con metodo.")}
          </div>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.78rem)", color:warm,
                        letterSpacing:"0.08em", textTransform:"uppercase", fontWeight:700 }}>
            {L("Start Learning →", "Inizia a imparare →")}
          </div>
        </motion.button>

        <motion.button
          whileHover={{ y:-3, boxShadow:darkMode?"0 10px 32px rgba(0,0,0,0.5)":"0 10px 32px rgba(0,0,0,0.1)" }}
          whileTap={{ scale:0.98 }}
          onClick={onStartPractice}
          style={{ background:card, borderRight: `1px solid ${bdr}`, borderBottom: `1px solid ${bdr}`, borderLeft: `1px solid ${bdr}`, borderTop:`4px solid ${sage}`,
                   borderRadius:14, padding:"1.8rem 1.5rem", textAlign:"left",
                   cursor:"pointer", fontFamily:"inherit" }}>
          <div aria-hidden="true" style={{ marginBottom:"0.6rem", lineHeight:0 }}>
            <Glyph id="practice" col={sage} size={34}/>
          </div>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.36rem", color:ink, marginBottom:"0.6rem" }}>
            {L("Practice", "Pratica")}
          </div>
          <div style={{ fontSize:"0.96rem", color:ink2, lineHeight:1.7, marginBottom:"1.2rem" }}>
            {L("The match. No hints, no theory recap: just problems, one at a time, with lives on the line. This is where you find out what actually stuck.", "La partita. Niente indizi, niente ripasso: solo problemi, uno alla volta, con delle vite in gioco. È qui che scopri cosa ti è rimasto davvero.")}
          </div>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.78rem)", color:sage,
                        letterSpacing:"0.08em", textTransform:"uppercase", fontWeight:700 }}>
            {L("Start Practice →", "Inizia la pratica →")}
          </div>
        </motion.button>
      </div>
    </div>
  )
}

// ── Shown instead of re-running Practice once it’s already been completed ──
function PracticeAlreadyDone({ darkMode, pct, attempts, endsOnWeakest = false, onRetry, onBackToLearn, matchReady = false, readiness = null, onMatch = null, lastMatch = null, bestMatch = null }) {
  const ink  = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"
  const warm = darkMode ? "#d4703a" : "#c8602a"
  const sage = darkMode ? "#4a8070" : "#2d5a4e"
  // The match wears the sand, which is the colour this project already uses
  // for a record rather than for an action: the warm belongs to training,
  // which is the thing on this screen the reader does most often. sandT is
  // the walked-down version that clears the contrast floor as text; the
  // undarkened sand is only ever a border here.
  const sand  = darkMode ? "#c9a227" : "#a8893e"
  const sandT = textSafe(sand, darkMode)

  // THIS SCREEN USED TO TALK THE READER OUT OF PLAYING. It said "you do
  // not need to repeat a chapter you have already cleared, but you are
  // welcome to", under a tick, with the way back to the chapter set as the
  // first button and a second run called "retry anyway". Repeating is not
  // a repeat: the chapter holds more questions than a run deals, the pick
  // is weighted by what has gone wrong since, and the run now closes on
  // the skill this reader is weakest at in here. So the screen states the
  // score, says what a second run actually is, and puts it first.
  // At 0.9rem the whole of it was set two steps under this project's
  // reading size, on the one screen that is asking for a decision.
  return (
    <div style={{ maxWidth:520, margin:"3rem auto", textAlign:"center" }}>
      <div style={{ fontSize:"2.4rem", marginBottom:"1rem" }}>✓</div>
      <h2 style={{ fontFamily:"'Fraunces',serif", fontSize:"1.7rem", fontWeight:500,
                   color:ink, marginBottom:"0.7rem", letterSpacing:"-0.02em" }}>
        {L("You have cleared this one", "Questo l'hai superato")}
      </h2>
      <p style={{ fontSize:"1.08rem", color:ink2, lineHeight:1.6, marginBottom:"1.7rem" }}>
        {L(<>Best score <strong style={{ color:sage }}>{pct}%</strong>, across {attempts}{" "}
        {attempts === 1 ? "attempt" : "attempts"}. Another run deals a different sixteen
        out of this chapter{"\u2019"}s bank
        {endsOnWeakest
          ? <>, and it ends on whatever you are weakest at in here.</>
          : <>, weighted towards whatever has been going wrong.</>}</>,
           <>Miglior punteggio <strong style={{ color:sage }}>{pct}%</strong>, su {attempts}{" "}
        {attempts === 1 ? "tentativo" : "tentativi"}. Una nuova serie pesca altre sedici domande
        dalla banca di questo capitolo
        {endsOnWeakest
          ? <>, e finisce su quello in cui qui sei più debole.</>
          : <>, con più peso su quello che sta andando storto.</>}</>)}
      </p>
      {/* ── AND WHETHER THEY CAN BE PUT ON ───────────────────────────────
          This is the screen a reader sees once they have trained in a
          chapter, which is exactly the moment a coach decides whether to
          play somebody. So the match is offered from here and from nowhere
          else: not as a third tab, which would be a permanent invitation
          to a reader who has never opened the chapter, and not on the
          landing, where by definition nobody is ready.

          WHEN IT IS NOT EARNED, NOTHING IS SAID ABOUT A LOCK. A greyed
          control with a requirement under it turns the match into a target
          to grind at, which is the shape of every game that has ever made
          somebody tired. One quiet line says there is such a thing and
          roughly how far off it is, and the reader can ignore it. */}
      {matchReady ? (
        <div style={{ textAlign:"left", maxWidth:420, margin:"0 auto 1.7rem",
                      borderLeft:`4px solid ${sand}`, paddingLeft:"1rem" }}>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.8rem)", fontWeight:800,
                        letterSpacing:"0.14em", textTransform:"uppercase", color:sandT,
                        marginBottom:"0.4rem" }}>
            {L("You can be put on", "Puoi scendere in campo")}
          </div>
          <p style={{ fontSize:"1.04rem", color:ink2, lineHeight:1.6, margin:"0 0 0.8rem" }}>
            {L("Ten questions across this chapter, no hints and no lives, and nothing is marked until the end. You get the whole review then, in one go.",
               "Dieci domande da tutto il capitolo, niente indizi e niente vite, e niente viene corretto fino alla fine. Allora ricevi tutta la revisione, in una volta.")}
            {lastMatch && <> {L("Your last one here was", "L'ultima qui è stata")} <strong style={{ color:ink }}>{sayScore(lastMatch)}</strong>, {sayWhen(lastMatch.at)}
              {lastMatch.ms != null && <> {L("in", "in")} {sayMs(lastMatch.ms)}</>}.
              {/* THE RESULT AND NOT ONLY THE SCORELINE. Seven of ten means
                  nothing without what the ten were worth, and the reader is
                  about to decide whether to play again. */}
              {sayMargin(lastMatch) && <> {sayMargin(lastMatch)}</>}</>}
            {bestMatch && lastMatch && bestMatch.at !== lastMatch.at &&
              <> {L("Your best is", "La tua migliore è")} {sayScore(bestMatch)}.</>}
          </p>
          <button onClick={onMatch}
            style={{ background:"none", border:`2px solid ${sand}`, borderRadius:12,
                     padding:"0.8rem 1.6rem", color:sandT, fontSize:"1.02rem",
                     fontFamily:"'DM Mono',monospace", fontWeight:700,
                     cursor:"pointer", minHeight:48 }}>
            {/* A SECOND GAME AGAINST THE SAME SIDE IS A RETURN FIXTURE, and
                that is what this is: the chapter is the opponent and the
                reader has already played it once. "Play another" describes
                the press; "the return fixture" describes what happens. */}
            {lastMatch ? L("The return fixture →", "La partita di ritorno →") : L("Put me on →", "Mettimi in campo →")}
          </button>
        </div>
      ) : readiness && !readiness.ready ? (
        <p style={{ fontSize:"0.98rem", color:ink2, lineHeight:1.6,
                    maxWidth:420, margin:"0 auto 1.7rem" }}>
          {/* The honest arithmetic, said once and without a number to chase
              where one is not needed: a reader who has run the chapter but
              not answered much of it is told what is still thin, and one
              who has never finished a run is told that first, because it is
              the condition they are actually missing. */}
          {L(<>There is a fixture in this chapter, ten questions with no help in them, and it
          opens once you have trained here.{" "}</>, <>In questo capitolo c'è una partita, dieci domande senza nessun aiuto,
          e si apre quando ti sei allenato qui.{" "}</>)}
          {!readiness.ranOne
            ? <>{L("Finish a run first.", "Prima finisci una serie.")}</>
            : <>{L(`You are ${Math.max(0, readiness.need - readiness.answers)} answers off.`, `Ti mancano ${Math.max(0, readiness.need - readiness.answers)} risposte.`)}</>}
        </p>
      ) : null}
      {/* The thing they came here to do, first and in colour. The way back
          to the chapter is still one press and still says where it goes. */}
      <div style={{ display:"flex", gap:"0.8rem", justifyContent:"center", flexWrap:"wrap" }}>
        <button onClick={onRetry}
          // white on the raw warm is 4.07:1, under the 4.5 this label
          // needs; whiteOn walks the fill down until it clears
          style={{ background:whiteOn(warm), border:"none", borderRadius:12,
                   padding:"0.85rem 1.7rem", color:"#fff", fontSize:"1.02rem",
                   fontWeight:700, cursor:"pointer", minHeight:48 }}>
          {L("Another run →", "Un'altra serie →")}
        </button>
        <button onClick={onBackToLearn}
          style={{ background:"none", border:`1px solid ${bdr}`, borderRadius:12,
                   padding:"0.85rem 1.7rem", color:ink2, fontSize:"1.02rem",
                   fontFamily:"'DM Mono',monospace", cursor:"pointer", minHeight:48 }}>
          {L("← Back to Learn", "← Torna a Impara")}
        </button>
      </div>
    </div>
  )
}

// ── EVERY SLIDE OPENS AT ITS TOP ────────────────────────────────────────
//
// The control that moves a reader on sits at the BOTTOM of a slide, so by
// the time it is pressed they are at the bottom of the page by definition.
// Nothing then moved the viewport, so the next slide arrived already
// scrolled past its own title and opening question. The same happened
// stepping from the chapter's landing page into the first slide, because
// the Learn card is itself below the fold: the reader scrolls down to reach
// it and carries that offset into the slide.
//
// Every chapter already reports both moves through `onSlideChange`, whose
// effect is keyed on the slide AND on the switch into the learn view, so
// one place here covers all twenty-two of them and a twenty-third cannot
// forget it.
//
// ── EVERY CONTROL IN EVERY CHAPTER MAKES A SOUND ────────────────────────
//
// Not written into the chapters. A chapter that has to remember to make a
// noise is a chapter that forgets, which is exactly what the measurements
// showed: one chapter touched an audio call 42 times and another four, and
// nothing anywhere made a sound while something was being dragged.
//
// So the chapter is listened to instead of edited. A press anywhere inside
// it ticks, and a drag sweeps in pitch with the position of the thing being
// dragged, whatever that thing happens to be: a slider, a handle on an SVG,
// a point on a curve. Twenty-two chapters and every playground in them are
// covered by this one listener, and a twenty-third is covered the day it is
// written.
//
// Arming is deliberately narrow. A press only counts if it landed on a
// control or inside a drawing, so dragging to select a paragraph stays
// silent, and the sweep only starts once the pointer has actually travelled
// a few pixels, so a plain click is a tick and not a tick plus a chirp.
// ── useRevealAnchor ───────────────────────────────────────────────────────
// A slide does not only change, it GROWS. A step opens, an answer is marked,
// a worked line unfolds. The browser keeps the scroll offset exactly where
// it was, so the new material unrolls below the fold and the reader is left
// staring at the middle of something whose first line is above them.
//
// Measured across all 22 chapters by pressing every reveal control on every
// slide: 126 presses grew the page by more than 120px, and 94 of them left
// the reader mid-page. scrollPageToTop never saw any of them, because it
// hangs off onSlideChange and none of these change the slide.
//
// The anchor is the control that was pressed. Whatever appears, appears
// where that control is, so the control's own top in document coordinates
// IS the first line of the new material. Put that under the reader's eyes
// and the slide reads from its beginning again.
//
// Deliberately NOT a rAF loop that fights for 2.5 seconds: it re-anchors at
// most three times inside 900ms and then lets go. A reader who starts
// scrolling during that window is scrolling against three short pushes, not
// against a treadmill.
// How much of the screen is left above a pressed control when the anchor
// lifts it to make room for what it revealed. Enough that the tail of the
// question stays visible, little enough that the answer gets the screen.
const CTRL_TOP_GAP = 90

function useRevealAnchor(ref, slideChangedAtRef, slideSerialRef) {
  useEffect(() => {
    const root = ref.current
    if (!root) return
    const clock = () => (typeof performance !== "undefined" ? performance.now() : Date.now())

    const rafs = new Set()
    // One per press, so unmounting takes the listeners down with it.
    const aborts = new Set()
    const onDown = (e) => {
      const t = e.target
      if (!t || !t.closest) return
      const control = t.closest('button,[role="button"]')
      if (!control || !root.contains(control)) return
      // Chapter chrome and Previous send the reader somewhere else entirely,
      // and a slide change is scrollPageToTop's job, not this one.
      const label = (control.textContent || "").trim().toLowerCase()
      // The two tab labels used to begin with an emoji, so this guard
      // matched on the emoji. They are drawn marks now and the label a
      // button reports begins with the word, so the guard matches the word.
      // Measured: without this the Learn and Practice tabs stopped counting
      // as chapter chrome and the scroll handler treated them as in-slide
      // controls.
      if (/^(←|previous|chapters|learn|practice)/.test(label)) return
      // AN OPT-OUT, AND IT IS NOT A LUXURY. Two kinds of control want this
      // anchor to keep its hands off, and the effect it needs in both cases
      // is the same: do nothing at all.
      //
      //   Controls that exist so the reader can watch one part of the page
      //   change while standing still: a toggle between two readings of the
      //   same figure, a switch that recolours a chart. Scrolling anywhere
      //   on those hides the one thing the press was for. Simone, on the
      //   AND / OR pair: "ti costa tanto non muovermi affatto mentre li
      //   premo? non ha senso che tu non faccia vedere all'utente cosa
      //   succede".
      //
      //   Controls that OWN the scroll: every Next, which hands over to
      //   scrollPageToTop, and the two deal advances, which hand over to
      //   scrollElementToTop. Both of those run a settle loop of their own
      //   for up to two and a half seconds, re-asserting a position every
      //   frame; this anchor applies up to three moves over the same
      //   window. Two systems scrolling the same page on one press is how a
      //   reader ends up somewhere neither of them meant, and it is the
      //   shape of every unexplained jump this chapter has had. Whoever is
      //   called by the click handler wins; the anchor stands down.
      if (control.closest("[data-hold]")) return

      // AN ANSWER IS NOT A REQUEST TO BE TAKEN SOMEWHERE.
      // Simone: “dopo una risposta corretta metti uno scroll down per
      // dimostrare che sta comparendo un’altra cosa, il che però è solo
      // fastidioso perché tu manco hai il tempo per leggere bene ciò che
      // hai fatto che c’è qualcuno che decide per te che è finito il tempo
      // che avevi per vederlo.”
      //
      // Committing to one of several choices is the one press where the
      // reader’s eyes are already exactly where they need to be: on the
      // row they just chose from, with the verdict appearing directly
      // under it. Moving the page then takes the choice off the screen at
      // the instant it is answered and replaces it with whatever the loop
      // judged more interesting, which in practice is the Continue band.
      //
      // A choice is recognised by the only thing that reliably marks one:
      // it has a neighbour the same size and shape, because options are
      // laid out as a set. A lone “Show me” or “Open the proof” has no
      // twin, reveals material that can be anywhere on the page, and keeps
      // the anchor it needs.
      // A LABEL THAT ENDS IN AN ARROW IS A PASSAGE, NOT A CHOICE. The
      // chapters use the trailing → and the words “next up” for the
      // controls that hand the reader on to the next part, and those are
      // exactly the presses that consume the control and open a block
      // somewhere else on the page. Two of them sit next to a twin and
      // were being pinned, which left the reader looking at the gap where
      // the control used to be.
      const passage = /[→↓]\s*$/.test(label) || /next up/.test(label)
      const bornOnChoice = slideSerialRef ? slideSerialRef.current : 0
      // Found geometrically, not through the DOM tree: options are wrapped
      // in their own motion.div as often as not, so a control's siblings in
      // the markup are frequently nothing at all. What a set of options
      // always looks like on the page is a row or a column of boxes the
      // same size as each other.
      const choiceBox = control.getBoundingClientRect()
      let twins = 0
      root.querySelectorAll('button,[role="button"]').forEach(peer => {
        if (peer === control || !peer.offsetParent) return
        if (peer.closest("[data-hold]")) return
        const pr = peer.getBoundingClientRect()
        if (pr.width < 10 || pr.height < 10) return
        // Height is not part of the test for a column of options and must
        // not be: a two-line answer is 30px taller than a one-line one, and
        // requiring equal heights missed every multiple choice in the app.
        // What a stacked set shares is its left edge and its width; what a
        // row of chips shares is its top edge and its height.
        // ADJACENT, not merely aligned. Two full-width buttons in a
        // column are a set of options when they sit one under the other in
        // the same list, and are two unrelated actions when one is four
        // hundred pixels below the other in a different card. Without the
        // gap test a lone “Show me →” with a hint button somewhere under
        // it was being read as a multiple choice, and the reveal anchor
        // that such a press genuinely needs never ran.
        const vGap = Math.max(pr.top - choiceBox.bottom, choiceBox.top - pr.bottom)
        const hGap = Math.max(pr.left - choiceBox.right, choiceBox.left - pr.right)
        const column = Math.abs(pr.left - choiceBox.left) < 5
          && Math.abs(pr.width - choiceBox.width) <= 6
          && vGap <= 34
        const row = Math.abs(pr.top - choiceBox.top) < 5
          && Math.abs(pr.height - choiceBox.height) <= 8
          && hGap <= 34
        if (column || row) twins++
      })
      // A CHOICE GETS THE OPPOSITE OF AN ANCHOR: IT GETS STILLNESS.
      //
      // Nothing may move when an answer is given, and “nothing moves” is
      // not the same as “do not scroll”. Measured on the multiple choice
      // of Derivatives slide 4: the press scrolled the page by zero pixels
      // and the question still jumped 483px up the screen, because the
      // coach’s read of the question sits ABOVE the options and shrinks to
      // a quiet note once the pick is made. The reader’s eyes were on the
      // options; the options left.
      //
      // So the press pins the control: for a second and a quarter the page
      // scroll is corrected every frame to keep the pressed control at the
      // same height on the screen, whatever the page does above it. Content
      // that grows above pushes nothing; content that collapses above pulls
      // nothing. The reader reads their verdict where they were already
      // looking, and reaches what comes next by scrolling to it themselves.
      if (twins >= 1 && !passage) {
        // SOME CHOICES ARE CONSUMED BY WHAT THEY REVEAL: the option row is
        // replaced by the worked answer, and the control the pin was
        // holding stops existing halfway through. Its container almost
        // always survives, so the pin falls back to holding that instead
        // of letting go and leaving the page wherever the collapse put it.
        // The first fallback was the direct parent alone, which is not enough:
        // on NumberTheory 2/8 the whole remainder row goes with the chips and
        // the pin let go, leaving the page 59px up. A chain of ancestors is
        // recorded instead, each with the top it had at pin time, and the pin
        // holds the first one still in the document. Six levels is already
        // past the slide card on every slide in the app.
        const chain = []
        for (let el = control, lvl = 0; el && lvl < 7; el = el.parentElement, lvl++) {
          chain.push({ el, was: el.getBoundingClientRect().top })
        }
        let frames = 0, stopped = false, rolled = 0
        const quit = () => {
          if (stopped) return
          stopped = true
          aborts.delete(quit)
          window.removeEventListener("wheel", roll)
          window.removeEventListener("touchstart", quit)
          window.removeEventListener("keydown", quit)
        }
        const roll = (e) => {
          rolled += Math.abs((e && e.deltaY) || 0)
          if (rolled > 120) quit()
        }
        aborts.add(quit)
        window.addEventListener("wheel", roll, { passive: true })
        window.addEventListener("touchstart", quit, { passive: true, once: true })
        window.addEventListener("keydown", quit, { once: true })
        const hold = () => {
          if (stopped) return
          if (slideSerialRef && slideSerialRef.current !== bornOnChoice) { quit(); return }
          const live = chain.find(c => c.el.isConnected && c.el.offsetParent)
          if (!live) { quit(); return }
          const drift = live.el.getBoundingClientRect().top - live.was
          if (Math.abs(drift) > 1) {
            const reach = document.documentElement.scrollHeight - window.innerHeight
            const want = Math.max(0, Math.min(window.scrollY + drift, reach))
            try { window.scrollTo({ top: want, left: 0, behavior: "instant" }) }
            catch { window.scrollTo(0, want) }
          }
          if (++frames < 75) rafs.add(requestAnimationFrame(hold))
          else quit()
        }
        rafs.add(requestAnimationFrame(hold))
        return
      }

      // The control's position BEFORE anything re-rendered. Keep it: when
      // the reveal inserts material ABOVE the control, the control slides
      // down the document and its live position is no longer the start of
      // the new material, it is the end of it. Anchoring on the live
      // position then scrolls the reader straight past the thing they just
      // asked for, which is how a press on Systems slide 3 landed a reader
      // at the bottom of the page, halfway into a question whose set-up was
      // above the fold.
      const anchorY0 = control.getBoundingClientRect().top + window.scrollY
      // Where the reader was, and therefore where on their screen the
      // control sat, at the moment of the press. Both have to be read now:
      // the first anchoring move changes them, and a rule that re-reads them
      // afterwards decides something different on its second tick than on
      // its first, which is how one press becomes two scrolls.
      const scrollY0 = window.scrollY
      const ctrlWasAtTop = anchorY0 - scrollY0 < 120
      let anchorY = anchorY0
      // EVERY NODE THAT EXISTED BEFORE THE PRESS.
      // The control is only a guess at where the new material will appear,
      // and on several slides it is a bad one: a press at the foot of
      // Systems slide 3 inserts its whole next section 2700px ABOVE the
      // button, and anchoring on the button sent the reader 1600px past the
      // start of it, into the middle of a question whose set-up was off
      // screen. What the reader wants is the first line of whatever just
      // appeared, wherever that turns out to be, so the press records what
      // was on the page and the loop below looks for what was not.
      const had = new Set(root.querySelectorAll("*"))
      const h0 = document.documentElement.scrollHeight
      // Which slide this measurement belongs to. Everything below is only
      // true while that is still the slide on screen.
      const bornOn = slideSerialRef ? slideSerialRef.current : 0
      // `start` is set by the first tick that actually gets to look, not by
      // the press: while a slide change is settling this loop only waits,
      // and a wait that eats the observation budget is a loop that gives up
      // before the slide has finished growing.
      let start = 0
      const opened = clock()
      // The frame ids are kept so unmounting mid-reveal cancels the loop
      // instead of leaving it to scroll a page this chapter no longer owns.
      let applied = 0
      // THE READER WINS. This loop watches the page for up to three seconds
      // after a press, and for all that time it was prepared to scroll over
      // the top of somebody who had started reading somewhere else. A wheel
      // has to travel 120px before it counts, so the tail of the flick that
      // pressed the button does not cancel anything, while a touch or a key
      // stands the loop down at once. Same rule the app uses between
      // screens.
      let wheeled = 0, aborted = false
      const onWheel = (e) => {
        wheeled += Math.abs((e && e.deltaY) || 0)
        if (wheeled > 120) giveWay()
      }
      const giveWay = () => {
        if (aborted) return
        aborted = true
        aborts.delete(giveWay)
        window.removeEventListener("wheel", onWheel)
        window.removeEventListener("touchstart", giveWay)
        window.removeEventListener("keydown", giveWay)
      }
      aborts.add(giveWay)
      window.addEventListener("wheel", onWheel, { passive: true })
      window.addEventListener("touchstart", giveWay, { passive: true, once: true })
      window.addEventListener("keydown", giveWay, { once: true })
      const schedule = () => { rafs.add(requestAnimationFrame(tick)) }
      const again = (keepGoing) => { if (keepGoing) schedule(); else giveWay() }

      const tick = () => {
        // A slide change happened under us: scrollPageToTop owns the scroll
        // while it is settling, so this one waits its turn rather than
        // fighting. Waiting means skipping the frame and asking for another:
        // returning here killed the loop outright, and since a chapter fires
        // onSlideChange the moment it mounts, the FIRST press on a freshly
        // opened slide always landed inside that window and was never
        // anchored at all. That one `return` was 21 of the stranded reveals.
        // The slide moved on. anchorY is a coordinate on a page that is no
        // longer here, so there is nothing left to anchor to and the reader
        // is owed the top of the new slide, which scrollPageToTop is
        // already giving them. Stop, and do not touch the scroll again.
        if (aborted) return
        if (slideSerialRef && slideSerialRef.current !== bornOn) { giveWay(); return }
        // Still the same slide, and it is still settling after its mount.
        // Wait rather than give up: a chapter fires onSlideChange as it
        // mounts, so the first press on a freshly opened slide always falls
        // inside this window and must not be thrown away.
        const busy = slideChangedAtRef.current && clock() - slideChangedAtRef.current < 900
        if (busy) {
          again(clock() - opened < 3000)
          return
        }
        if (!start) start = clock()
        // Content can appear ABOVE the pressed control as well as below it,
        // which pushes the control itself further down the document and
        // leaves a scroll aimed at the frozen position short of the mark.
        // While the control is still on the page, its live position is the
        // truth. Measured: this is the difference between landing within
        // 300px of the new material and landing on it.
        if (control.isConnected) {
          anchorY = control.getBoundingClientRect().top + window.scrollY
        }
        const h = document.documentElement.scrollHeight
        const grewAll = h - h0
        // A CONTINUE BAND IS NOT A REVEAL, AND THE READER MUST NOT BE
        // MOVED TO SEE ONE. Measured on the Polynomials root hunt: tapping
        // the second correct root added nothing below the candidate row
        // except the seam reading “Next up · What that means”, 27px under
        // the fold, and this loop scrolled the page 216px, which is as far
        // as the page could go, to put a button on screen. Simone, twice:
        // “dopo una risposta corretta metti uno scroll down per dimostrare
        // che sta comparendo un’altra cosa, il che però è solo fastidioso
        // perché tu manco hai il tempo per leggere bene ciò che hai fatto”.
        // Every seam and every Next carries data-hold, so both the search
        // below and the height it reacts to discount them: an exit is
        // something the reader arrives at by reading, never something the
        // page delivers to them.
        let holdGrew = 0
        root.querySelectorAll("[data-hold]").forEach(el => {
          if (had.has(el) || !el.offsetParent) return
          const r = el.getBoundingClientRect()
          if (r.height > 0) holdGrew += r.height + 30
        })
        const grew = Math.max(0, grewAll - holdGrew)
        // Only when the new material does not fit in the room left under the
        // control. Anchoring unconditionally was wrong in the obvious case
        // nobody thinks of: pressing "Need a hint?" with the question
        // already near the top of the screen scrolled the button to the top
        // and pushed the question itself 238px off it, so the reader had the
        // hint and not the thing it was a hint about. If what appeared fits
        // in the space below the control, the reader can already see it and
        // the page should not move at all.
        // A control that was REPLACED by what it revealed (every StepOn does
        // this) has no box any more, and asking a detached node for one
        // returns zeros, which would read as a whole screen of free room and
        // switch the anchoring off exactly where it matters most. The
        // remembered position stands in for it.
        const bottom = control.isConnected
          ? control.getBoundingClientRect().bottom
          : anchorY - window.scrollY
        const room = window.innerHeight - bottom
        // Where the new material actually starts: the highest point in the
        // document now occupied by an element that was not there when the
        // press happened. Nodes with no text, or too small to be a line of
        // anything, are skipped so a border, a glow or a spacer cannot
        // claim to be the beginning of the reveal.
        //
        // "NEW" IS NOT THE SAME AS "JUST REVEALED", and that is the whole
        // reason this used to throw readers around the page. React builds
        // fresh DOM nodes for anything it re-renders, so one press at the
        // foot of a slide can mark a block near the TOP as new: Pi's
        // reaction to a question answered five minutes ago, an AnimatePresence
        // child remounting, a list rebuilt from a changed array. Measured on
        // the AND/OR playground: pressing the toggle produced twenty new
        // nodes, the topmost of them a stale coach panel 1,400px above the
        // reader, and the anchor dutifully took them there.
        //
        // So the two cases are separated by the one thing that actually
        // distinguishes them, which is what happened to the control the
        // reader just pressed.
        let firstNewY = Infinity          // topmost new node anywhere
        let firstBelowY = Infinity        // topmost new node at or under the control
        // A TICK IS NOT THE ANSWER. Measured on the synthetic-division
        // slide in Polynomials: pressing the root chip "−1" put a 19px
        // "root ✓" marker 41px under the chip and the real explanation,
        // 679px of it, 594px further down. The loop took the marker as the
        // start of the reveal, found it comfortably on screen, and left the
        // page exactly where it was. The reader pressed and nothing
        // happened. So the question "is the reveal off screen?" is asked of
        // the first substantial block, not of the first node of any size,
        // while the scroll still aims at the first node so nothing gets
        // skipped over on the way.
        let bulkBelowY = Infinity
        const ctrlTop = control.isConnected
          ? control.getBoundingClientRect().top + window.scrollY
          : anchorY
        root.querySelectorAll("*").forEach(el => {
          if (had.has(el)) return
          if (!el.offsetParent) return
          // The seam and the Next band, for the reason given above.
          if (el.closest("[data-hold]")) return
          const txt = (el.textContent || "").trim()
          if (txt.length < 2) return
          const r = el.getBoundingClientRect()
          if (r.height < 18 || r.width < 24) return
          const y = r.top + window.scrollY
          if (y < firstNewY) firstNewY = y
          if (y >= ctrlTop - 8 && y < firstBelowY) firstBelowY = y
          if (y >= ctrlTop - 8 && y < bulkBelowY && (r.height >= 60 || txt.length >= 40)) {
            bulkBelowY = y
          }
        })
        // The marker stands in when a press produced nothing bigger.
        const meatY = bulkBelowY !== Infinity ? bulkBelowY : firstBelowY
        const found = firstNewY !== Infinity
        // THE CONTROL IS STILL ON THE PAGE. The reader is looking straight at
        // it, their finger is on it, and it is the one landmark they have.
        // Nothing justifies taking them ABOVE it: whatever turned up higher
        // than the thing they pressed is a re-render, not a reveal. All this
        // branch may do is bring material that landed below the fold up into
        // view, and only when it is genuinely out of sight.
        if (control.isConnected) {
          // NOTHING WAS ADDED, SO THERE IS NOTHING TO SCROLL TO. React
          // replaces nodes in place whenever a value changes, and a node
          // that replaced another at the same spot is "new" to the set
          // above while being, to the reader, the same line with a
          // different number in it. Measured: pressing the "x → 2⁻" side
          // toggle on the Limits approach slide scrolled the page 510px
          // although the document was exactly the same height before and
          // after and not one new thing had appeared. The document height
          // is the honest test of whether a press revealed anything.
          if (grew < 40) { again(clock() - start < 2500); return }
          const below = firstBelowY !== Infinity
          // WHAT COUNTS AS NEEDING HELP. This used to be "starts below the
          // fold minus 120", so material that landed at y = 700 to 830 on a
          // 950px screen was left exactly where it fell: technically on
          // screen, and in practice a strip at the bottom edge that the
          // reader has to scroll to read anyway. Measured after the landing
          // fix, that was every remaining uncomfortable press in the four
          // chapters. 300px is roughly four lines plus a heading, which is
          // the least that reads as "something appeared" rather than
          // "something is poking up from underneath".
          //
          // Raising it cannot make the page restless: the move below is
          // only ever downward, and never further than putting the pressed
          // control near the top. A control already up there produces no
          // movement at all.
          const offScreen = below && meatY > window.scrollY + window.innerHeight - 300
          if (offScreen) {
            const target = Math.max(0, firstBelowY - 16)
            // Keep the control in view where that is possible, so the reader
            // can still see the thing they pressed. Where it is NOT possible,
            // because the control is already at the top of the screen and the
            // answer landed a screenful below it, the cap would mean never
            // moving at all and the press would appear to do nothing. The
            // control is allowed to scroll away in that one case.
            // The cap is absolute, and it was worth one more measurement to
            // be sure. Letting the reveal override it whenever the capped
            // move would not quite bring the material into view sounds
            // generous and is not: on the AND/OR playground the topmost new
            // node below the toggle sits near the foot of the page, so the
            // override fired and threw the reader 3,700px down. Keeping the
            // control in view costs, at worst, a reveal whose first line
            // ends up a few dozen pixels under the fold.
            // WHERE THE REVEAL SHOULD COME TO REST.
            //
            // Two bad answers, and the one between them. `target` puts the
            // first line of the new material at the very top of the screen,
            // which sends the control and the question it belongs to all
            // the way up and out of sight. The fix for that was to stop as
            // soon as the new material cleared the fold by 240px, and that
            // is what was shipped. Measured on the live page afterwards:
            // EVERY answered question in Polynomials, Complex, Limits and
            // Function landed its explanation at y = 704 to 716 on a 950px
            // screen. The reader commits to an answer and is given a 240px
            // sliver of the reason, then has to scroll again immediately,
            // every single time. Simone: "lavora perchè ogni slide scorra
            // bene e tranquillamente".
            //
            // The resting place that satisfies both: the control the reader
            // just pressed sits near the TOP of the screen, and everything
            // it revealed fills the rest. The control stays in view, which
            // was the whole point of the cap, and the explanation gets
            // around 800px instead of 240. 90px of headroom above the
            // control keeps the tail of the question visible rather than
            // flush-cutting it at the bezel.
            const keepCtrl = Math.max(0, ctrlTop - CTRL_TOP_GAP)
            const wanted = Math.min(target, keepCtrl)
            let capped = ctrlWasAtTop ? wanted : Math.min(wanted, keepCtrl)
            // WHEN KEEPING THE CONTROL COSTS THE READER THE REVEAL ENTIRELY.
            // The cap above exists so the reader keeps sight of the thing
            // they pressed, and the note beside it reckoned the cost at "a
            // reveal whose first line ends up a few dozen pixels under the
            // fold". Measured on the Mandelbrot slide, where the preset
            // chips sit a thousand pixels above the question they open: the
            // control landed neatly at the top and the reveal stayed 300px
            // BELOW the fold, so pressing "c = 0 ?" appeared to do nothing
            // at all. A press that shows the reader nothing is worse than a
            // press that scrolls the control away.
            //
            // So the cap gives way, but only when it has to and only by so
            // much: one extra screen at the very most, which rules out the
            // 3,700px throw that made the cap necessary in the first place,
            // and only when the extra distance genuinely lands the reveal
            // in view rather than merely moving towards it.
            const stillHidden = meatY > capped + window.innerHeight - 300
            if (stillHidden) {
              const rescue = Math.min(Math.max(0, meatY - 120),
                                      capped + window.innerHeight)
              if (rescue > capped && meatY - rescue < window.innerHeight - 220) {
                capped = rescue
              }
            }
            // AND A MOVE LONGER THAN A SCREEN IS A TELEPORT, whatever
            // it was aiming at. Everything above decides WHERE to come to
            // rest and nothing decided HOW FAR it is reasonable to travel
            // in one press. Measured by tapping every control on every
            // slide (ux/jump.mjs): trigonometry threw the page 3,085px on
            // one card, 2,070 on another and 1,968 on two more, and all
            // four are the same shape. The control is a tall card, the
            // reader is looking at the middle of it, and lifting its TOP
            // to 90px from the bezel is a journey of two screens. Simone,
            // reading those chapters: "ci sono scroll random quando si
            // clicca".
            //
            // Three quarters of a screen is the bound: far enough for
            // every ordinary reveal, which is a few hundred pixels, and
            // short enough that the reader can see where they went. The
            // rescue above keeps its own, larger allowance, because that
            // branch only fires when standing still would show the reader
            // nothing at all.
            const far = Math.round(window.innerHeight * 0.75)
            if (!stillHidden && capped > window.scrollY + far) capped = window.scrollY + far
            if (capped > window.scrollY + 24) {
              try { window.scrollTo({ top: capped, left: 0, behavior: "instant" }) }
              catch { window.scrollTo(0, capped) }
              applied++
            }
          }
          // THE REVEAL EXISTS BUT THIS LOOP CANNOT SEE IT. Everything
          // above depends on finding the new material inside `root`, and
          // some of what a press opens is built further up the tree than
          // the slide body: Coach's bubble is the one that showed up in
          // measurement. On the synthetic-division slide in Polynomials,
          // pressing the root chip "−1" added 707px of explanation 1,126px
          // below the fold and the page did not move by a single pixel,
          // because the only thing that appeared was a node this loop
          // never looks at, so `below` stayed false and the whole branch
          // above was skipped.
          //
          // The other branch has had a fallback for this case all along.
          // This one did not, and silently doing nothing is the worst of
          // the available behaviours: the reader presses and the slide
          // appears broken. When the document has grown by more than the
          // room left under the control, something was revealed down
          // there whether or not it can be identified, and lifting the
          // control to the top of the screen is both the least and the
          // most that can be done without knowing where the new material
          // starts.
          if (!below && grew > 120 && grew > room) {
            // Bounded for the same reason as the branch above: this one
            // lifts the control to the top without knowing what appeared,
            // so it has even less claim on a journey of two screens.
            const far = Math.round(window.innerHeight * 0.75)
            const lift = Math.min(Math.max(0, ctrlTop - CTRL_TOP_GAP), window.scrollY + far)
            if (lift > window.scrollY + 24) {
              try { window.scrollTo({ top: lift, left: 0, behavior: "instant" }) }
              catch { window.scrollTo(0, lift) }
              applied++
            }
          }
          again(applied < 3 && clock() - start < 2500)
          return
        }
        // THE CONTROL IS GONE, consumed by what it revealed. Every StepOn
        // does this, and so does "Next deal": the reader's landmark has been
        // replaced by the new material, so the new material is where they
        // belong, wherever on the page it turned out to be. This is the case
        // that genuinely wants an upward scroll.
        const visible = found
          && firstNewY >= window.scrollY - 4
          && firstNewY <= window.scrollY + window.innerHeight - 120
        if (found && !visible) {
          const target = Math.max(0, firstNewY - 16)
          if (Math.abs(window.scrollY - target) > 24) {
            try { window.scrollTo({ top: target, left: 0, behavior: "instant" }) }
            catch { window.scrollTo(0, target) }
          }
          applied++
        } else if (!found && grew > 120 && grew > room) {
          // Nothing measurable changed inside the root, which happens when a
          // reveal only swaps text inside nodes that were already there. The
          // control is the best guess left.
          const target = Math.max(0, Math.min(anchorY0, anchorY) - 16)
          if (Math.abs(window.scrollY - target) > 24) {
            // Instant, never smooth. A smooth scroll is a Chrome animation
            // that ANY other scrollTo cancels mid-flight, and the modules
            // make 191 of those between them, so a smooth anchor lands in
            // the right place only when nothing else happens to fire. The
            // jump is also what the reader wants here: they pressed a
            // button and the next thing should already be in front of them.
            try { window.scrollTo({ top: target, left: 0, behavior: "instant" }) }
            catch { window.scrollTo(0, target) }
          }
          applied++
        }
        // 2500ms, measured: a few reveals animate their height in over two
        // seconds, and a window that closes before they finish is a window
        // that never sees the growth it exists to react to.
        again(applied < 3 && clock() - start < 2500)
      }
      schedule()
    }

    // pointerdown is what a finger or a mouse produces, and it arrives
    // before anything has re-rendered, which is when the anchor still means
    // something. Keyboard activation and programmatic clicks never produce
    // one, so click is listened for too, in the capture phase: React's own
    // onClick is bubble-phase on the app root, an ancestor of this node, so
    // a capture listener here still measures the page before React has
    // changed it. `seen` keeps the pair from anchoring twice on one press.
    let seen = 0
    const guard = (e) => {
      const t = clock()
      if (t - seen < 400) return
      seen = t
      onDown(e)
    }
    root.addEventListener("pointerdown", guard, { passive: true })
    root.addEventListener("click", guard, { capture: true })
    return () => {
      root.removeEventListener("pointerdown", guard)
      root.removeEventListener("click", guard, { capture: true })
      rafs.forEach(id => cancelAnimationFrame(id))
      rafs.clear()
      Array.from(aborts).forEach(fn => fn())
      aborts.clear()
    }
  }, [ref, slideChangedAtRef, slideSerialRef])
}

// useChapterSfx LIVED HERE and is now installSfx in sfx.js, installed once
// on the document by App.jsx. It was moved because the sound it attaches is
// not a property of a chapter: outside the chapters the whole application
// was silent, which is the thing Simone reported.

// HELD UNTIL THE PAGE STOPS GROWING, NOT FOR A FIXED STRETCH OF TIME.
//
// The first version held the top for 500ms, which looked generous and was
// not. Measured across all 264 slides in the app, the median slide settles
// its height 386ms after it mounts, the ninetieth percentile at 633ms and
// the slowest at 801ms: ONE SLIDE IN THREE was still growing after the hold
// had let go, and Chrome's scroll anchoring put the old offset straight
// back. That is exactly why this looked fixed on some slides and broken on
// others, which is how it was reported.
//
// The routine itself now lives in pageTop.js, because a slide change is not
// the only thing that puts a new page in front of the reader and every one
// of those places has to use the same one.

// ── Offered above the chapter's opening page when a position was left ──
// A bar, not a page. The full-screen version of this replaced the chapter's
// own opening page, so a reader who came back mid-chapter never saw the
// screen they had seen the first time. It sits over that screen now and
// takes one line.
function ResumeBar({ darkMode, slide, onResume, onRestart }) {
  const ink  = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"
  const warm = darkMode ? "#d4703a" : "#c8602a"

  return (
    <motion.div initial={{ opacity:0, y:-6 }} animate={{ opacity:1, y:0 }}
      style={{ display:"flex", flexWrap:"wrap", alignItems:"center", gap:"0.7rem",
               borderRadius:12, padding:"0.7rem 0.95rem", marginBottom:"1rem",
               borderTop: `1px solid ${bdr}`, borderRight: `1px solid ${bdr}`, borderBottom: `1px solid ${bdr}`, borderLeft:`4px solid ${warm}`,
               background: darkMode ? `${warm}14` : `${warm}0b` }}>
      <span style={{ fontSize:"1.15rem", flexShrink:0 }}>📍</span>
      {/* THE "OF N" WAS A REMEMBERED NUMBER, NOT A TRUE ONE. `total` is
          whatever the chapter's length was on the reader's last visit,
          written to localStorage beside the slide index and never checked
          against the chapter again. Every slide added or removed since then
          makes it wrong, so a reader could open a nine-slide chapter and be
          told, at the top of the page, that they had stopped "at slide 3 of
          11" — while the chapter's own counter, four lines below, said 9.
          This bar knows the index for certain and the total not at all, so
          it says only what it knows. The live count is on the counter. */}
      <span style={{ flex:"1 1 220px", minWidth:0, fontSize:"1.02rem",
                     color:ink, lineHeight:1.5 }}>
        {L("You stopped partway through, at slide", "Ti eri fermato a metà, alla slide")}{" "}
        <strong style={{ color:warm }}>{slide + 1}</strong>.
      </span>
      <span style={{ display:"flex", gap:"0.5rem", flexShrink:0 }}>
        <button type="button" onClick={onRestart}
          style={{ background:"none", border:`1px solid ${bdr}`, borderRadius:9,
                   padding:"0.48rem 0.9rem", color:ink2, fontSize:"0.9rem",
                   fontFamily:"'DM Mono',monospace", cursor:"pointer" }}>
          {L("From the start", "Dall'inizio")}
        </button>
        <button type="button" onClick={onResume}
          style={{ background:whiteOn(warm), border:"none", borderRadius:9,
                   padding:"0.48rem 0.95rem", color:"#fff", fontSize:"0.9rem",
                   fontWeight:700, fontFamily:"'DM Mono',monospace", cursor:"pointer" }}>
          {L("Pick up there →", "Riprendi da lì →")}
        </button>
      </span>
    </motion.div>
  )
}

function ComingSoon({ n, darkMode }) {
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"
  const sand = darkMode ? "#b89848" : "#a8893e"
  return (
    <div style={{ borderTop: `1px solid ${bdr}`, borderRight: `1px solid ${bdr}`, borderBottom: `1px solid ${bdr}`, borderLeft:`3px solid ${sand}`,
                  borderRadius:"0 10px 10px 0", padding:"1.5rem 2rem" }}>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.56rem)",
                    letterSpacing:"0.16em", textTransform:"uppercase",
                    color:sand, marginBottom:"0.5rem" }}>
        Chapter {String(n).padStart(2,"0")}
      </div>
      <div style={{ fontSize:"0.9rem", color:ink2 }}>
        {L("Coming soon.", "In arrivo.")}
      </div>
    </div>
  )
}
