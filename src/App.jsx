import { useState, useEffect, useRef, useCallback, Suspense } from "react"
import { L, chapterItalian } from "./components/lang"
import { motion, AnimatePresence, MotionConfig } from "framer-motion"
// ── What the first load carries ─────────────────────────────────────────────
// Home is the screen this app opens on, so it is imported for real. Every
// other screen is behind a press, and a screen held statically rides in the
// entry bundle whether or not the reader ever goes there: all six of these
// together were most of a megabyte of a 1.18 MB entry chunk, carried by every
// visit. They load when they are opened.
//
// Every URL this app answers to, and the only place a hash is parsed or
// built. See routes.js for why it is a hash and not a path.
// Every screen below is a dynamic import, and a dynamic import can fail for
// reasons that are nobody's fault: a dropped connection, or a new version of
// the site published while this tab was open. lazyRetry is React.lazy with
// one retry and, as a last resort, a single automatic reload, so a failure
// of that kind stops being permanent. See lazyRetry.js.
import lazyRetry from "./components/lazyRetry"
import { parseHash, hashFor, titleFor, skillsViewFromSlug, slugForSkillsView } from "./components/routes"
// The chapter gate below lets a reader walk past the three questions, and
// that walking past is remembered with the same counter the home page
// invite uses: back in a fortnight, twice and no more.
import { dismissOnboardingPrompt, onboardingInviteDue } from "./components/useProgress"
import { isSample, loadSample } from "./components/sample"
import { hasRecord } from "./components/record"
// THE HOME PAGE IS LOADED WHEN IT IS NEEDED, NOT BEFORE.
//
// It used to be a static import, which put the whole page and the 200 KB
// catalogue of named mistakes it reads into the entry chunk: every first
// visit downloaded 202 KB gzipped before it could draw a word of a screen
// that is none of it, because a first visit opens on the essay. Split out,
// the entry chunk is 88 KB and the landing page arrives in 456 KB instead
// of 821. The cost is one round trip for a reader who has already read the
// essay and lands straight on home, and the effect below pays most of that
// back by fetching the chunk quietly while the essay is being read.
const Home = lazyRetry(() => import("./components/Home"))
// ── THE FRONT DOOR FOR A FIRST VISIT ─────────────────────────────────────
// Four cards, one idea each, ending in the three questions. It is eager
// rather than lazy on purpose: it IS the first screen for a visitor who has
// never been here, so a loading state in front of it would be the first
// thing they saw. It is small, and it replaces a page that is not.
import Intro, { introSeen, markIntroSeen } from "./components/Intro"
import LangSwitch, { useLang } from "./components/LangSwitch"
const TheClaim = lazyRetry(() => import("./components/TheClaim"))
const Module = lazyRetry(() => import("./components/Module"))
const Onboarding = lazyRetry(() => import("./components/Onboarding"))
// The map replaces the old skills page: one screen, four views, controls
// instead of a column of prose. Same props, so nothing below changed.
const SkillsPage = lazyRetry(() => import("./components/SkillsMap"))
// The file: every named mistake this reader holds, taken apart in three
// acts. Reached from the home card and from the beliefs panel on the map.
const Repair = lazyRetry(() => import("./components/Repair"))
// COACH.JSX IS 135 KB OF SOURCE AND IT WAS IN THE APP SHELL. Two static
// imports put it there, so every first visit downloaded the whole voice
// engine and its line pools before the opening page could draw, and the
// opening page has no coach on it at all. Both are deferred now.
const CoachOverlay = lazyRetry(() => import("./components/CoachOverlay"))
import WayOut from "./components/WayOut"

// Stopping the voice only means anything if the voice has already been
// loaded, and it is loaded by the first thing that speaks. So this reaches
// for the module rather than holding it: when nothing has spoken there is
// nothing to stop, and when something has, the import resolves from cache in
// the same tick.
// AND WHEN IT IS LOADED, IT STOPS NOW, NOT ON THE NEXT TICK.
// A promise resolves after the current task, which is after React has
// rendered the screen the press asked for. So a stop issued on the way from
// one screen to another landed on the NEW screen's first line: measured on
// the way from the front page into the training ground, the cancel arrived
// 600ms after the press. Once Pi has said anything the module is in memory,
// so the stop is made synchronously from the cached copy; the import is only
// for the case where nothing has spoken and there is nothing to stop.
let coachMod = null
function stopSpeaking() {
  if (coachMod) { try { coachMod.stopSpeaking() } catch {} ; return }
  import("./components/Coach").then(m => { coachMod = m; try { m.stopSpeaking() } catch {} }).catch(() => {})
}

// ── an address that names a part of the home ────────────────────────────────
// #/about is the one link in this project meant to be pasted somewhere else,
// and the section it names sits eight thousand pixels down a page that is
// built in pieces as it mounts. So the anchor is looked for rather than
// assumed: twelve tries, 120ms apart, and the first one that finds it wins.
// Instant, because this is where the reader asked to arrive, not a journey
// they asked to watch. Called from the first load and from a hash that
// arrives while the app is already open, which are two different code paths
// in React and were two different behaviours until this was shared.
function landOnAnchor(at, tries = 12) {
  if (!at || typeof document === "undefined") return
  const step = (n) => {
    const el = document.getElementById(at)
    if (el) { el.scrollIntoView({ behavior: "instant", block: "start" }); return }
    if (n > 0) setTimeout(() => step(n - 1), 120)
  }
  setTimeout(() => step(tries), 60)
}
import { getProgress } from "./components/useProgress"

// ── SOMEBODY WHO HAS BEEN IN THE TRAINING GROUND BEFORE ─────────────────────
// Answered the questions, opened a chapter, or walked past the questions on
// the way in: any of the three means this reader knows what the place is
// and came back to train. Opening the bare address puts them straight into
// the training ground, the way an app opens on your path and not on its own
// advertisement. The front page is one press away, on the wordmark.
// Not hasRecord(): that counts any key of ours with a few bytes in it, and a
// voice preference is not a reason to skip the front page.
function trainedHere() {
  try {
    const p = getProgress()
    if (p.profile && p.profile.level) return true
    if (Object.values(p.modules || {}).some(m => m && (m.visited || m.learnCompleted))) return true
    if ((p.onboardingDismissals || []).length > 0) return true
  } catch {}
  try { if (isSample()) return true } catch {}
  return false
}

// ── What fills the gap while a screen arrives ───────────────────────────────
// A screen is a fetch away now, which on a fast connection is a flicker and
// on a slow one is a second or two of nothing. A full-height panel in the
// page's own colours holds the space, and the line is announced, because a
// reader using a screen reader otherwise hears silence and cannot tell
// whether the press registered.
// THE MARK, NOT ONLY THE WORD, because this is also the first frame of the
// site. Measured on a throttled connection: a first visit paints the paper
// colour immediately and this panel at about half a second, so for that half
// second the whole of Kaus is one grey word. The chapter loader already
// solved the same problem with the mark's own geometry, the three dots
// warming up in the mark's order, premise first and the two consequences
// after it, and a first visit deserves the same thing the second screen
// gets. The dots are drawn inline rather than imported so that this costs
// nothing and cannot itself be waiting on a file.
function NotYetItalian({ dark, n }) {
  const ready = n ? chapterItalian(n) : null
  if (ready && ready.practice && ready.learn) return null
  const say = ready && ready.practice
    ? (ready.slides
        ? (ready.slides === 1
          ? "In questo capitolo le domande e la prima slide sono già in italiano; le altre le stiamo traducendo."
          : `In questo capitolo le domande e le prime ${ready.slides} slide sono già in italiano; le altre le stiamo traducendo.`)
        : "In questo capitolo le domande sono già in italiano; le slide le stiamo traducendo.")
    : "Questa parte è ancora in inglese: la stiamo traducendo a tappe."
  return (
    <div role="note" style={{ display:"flex", alignItems:"center", justifyContent:"center", flexWrap:"wrap",
                              gap:"0.6rem 1rem", padding:"0.55rem 1rem", textAlign:"center",
                              background: dark ? "#1d1a15" : "#f3ece0", borderBottom:`1px solid ${dark ? "#3a342b" : "#e2d8c8"}`,
                              color: dark ? "#d8cfc2" : "#4a4540", fontSize:"0.95rem", lineHeight:1.4 }}>
      <span>{say}</span>
      <LangSwitch dark={dark} hue={dark ? "#7fa88f" : "#2d5a4e"} compact />
    </div>
  )
}

function ScreenLoading({ dark }) {
  const warm = dark ? "#d4703a" : "#c8602a"
  const DOTS = [[13, 4.6], [4.6, 18.4], [21.4, 18.4]]
  return (
    <div role="status" aria-live="polite"
      style={{ minHeight:"60vh", display:"grid", placeItems:"center",
               gridAutoRows:"min-content", gap:"1.1rem", justifyItems:"center",
               alignContent:"center",
               fontFamily:"'DM Mono',monospace", fontSize:"0.95rem",
               letterSpacing:"0.1em", textTransform:"uppercase",
               color: dark ? "#8a7b6c" : "#837c75" }}>
      <style>{`@keyframes kausDot { 0%,72%,100% { opacity:0.22 } 34% { opacity:1 } }
        @media (prefers-reduced-motion: reduce) {
          .kausDot { animation: none !important; opacity: 0.6 !important }
        }`}</style>
      <svg viewBox="0 0 26 23" width="52" height="46" aria-hidden="true">
        {DOTS.map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r={3.5} fill={warm} className="kausDot"
                  style={{ animation:`kausDot 1.3s ease-in-out ${i * 0.17}s infinite` }} />
        ))}
      </svg>
      <div>{L("Opening", "Apertura")}</div>
    </div>
  )
}

// Which screen a "read the slide this comes from" came from, and what the
// pill on that chapter should say to get back to it.
const FIX_FROM = { claim: "claim", repair: "repair", skills: "skills" }
const BACK_LABEL = { repair: "The file", claim: "Back", skills: "Your skills" }
const BACK_LABEL_IT = { repair: "Il fascicolo", claim: "Indietro", skills: "Le tue abilità" }

export default function App() {
  // ── IS THIS SOMEBODY'S FIRST TIME HERE ───────────────────────────────
  // Three questions in one: have they seen the intro, is there a record of
  // any work, and is a sample loaded. Any of the last two means they are not
  // a stranger and the front door is the home page, as it always was.
  const [showIntro, setShowIntro] = useState(() => {
    try { return !introSeen() && !hasRecord() && !isSample() } catch { return false }
  })
  const [screen, setScreen] = useState("loading")
  const lang = useLang()
  const [currentModule, setCurrentModule] = useState(null)
  // Set only when the misconceptions page sends the reader to the one slide
  // that takes a belief apart. Cleared on the way out, so an ordinary visit
  // to the same chapter still resumes where they were.
  const [openAt, setOpenAt] = useState(null)
  // Which half of the chapter to open in. Only the skills screen sets it,
  // and only because that screen now asks the reader which half they want.
  const [openMode, setOpenMode] = useState(null)
  // Which belief is on trial on the claim page.
  const [claimId, setClaimId] = useState(null)
  // Where the reader was when they opened a trial, so "back" returns them
  // there instead of always landing on the map they may never have been on.
  const [claimFrom, setClaimFrom] = useState("skills")
  // Which of the map's four views a door opens on. The belief card points at
  // the beliefs, the rating card at the map, and a door that lands somewhere
  // other than where its words point is a door that lies.
  const [skillsView, setSkillsView] = useState("map")
  // Which entry the file opens on, or null for the index, and where the
  // reader came in from so the way out lands where they were.
  const [repairId, setRepairId] = useState(null)
  const [repairFrom, setRepairFrom] = useState("train")
  // WHICH SCREEN SENT THE READER INTO THIS CHAPTER. Three screens open a
  // chapter at a particular slide to show the reader the thing being talked
  // about: the claim, the repair file, the skills map. All three used to
  // hand over to a chapter whose only way out said "Chapters" and went to
  // the home page, so a reader who followed "read the slide this comes
  // from" out of a cause had no way back to the cause except the browser's
  // own back button. The pill now says where it goes, and goes there.
  const [moduleFrom, setModuleFrom] = useState("train")
  // The chapter the reader has just come OUT of, so the training ground can
  // open at that chapter's discipline. Only a chapter's own way out sets it;
  // every other way in clears it, because arriving from the front page or
  // from the questions should start at the top, and `currentModule` alone
  // cannot tell those apart: it keeps the last chapter for ever.
  const [returnFrom, setReturnFrom] = useState(null)
  // The hashchange listener is set up once and cannot read state, so the two
  // facts it needs about where the reader was are mirrored into refs.
  const lastScreen = useRef(null)
  const lastModule = useRef(null)
  // Where in the training ground a door on the front page asked to land,
  // held across the three questions when they come in between.
  const pendingAt = useRef(null)
  // No switch anywhere calls this, on purpose: the dark theme is built into
  // every component and the app stays light for everybody. Simone's call,
  // and the cream is the look of the project. The plumbing is left exactly
  // as it is so that every `darkMode ? X : Y` across the 22 module files
  // keeps working the day it is wanted.
  const [darkMode, setDarkMode] = useState(false)
  const [profile, setProfile] = useState(null)
  // The chapter whose card was pressed before the three questions existed
  // for this visitor, so the plan can offer it back by name at the end
  // instead of swallowing the thing they actually asked for.
  const [pendingModule, setPendingModule] = useState(null)
  // Bumped when the reader walks past the questions. The gate below reads
  // the dismissal counter out of storage on every render, so all this has
  // to do is cause one; the value itself is never read.
  const [, setAsked] = useState(0)
  // Set while a hash is being turned INTO state, so the effect that turns
  // state back into a hash knows not to write the thing it just read and
  // push a second history entry for one navigation.
  const fromUrl = useRef(false)
  // Stable, so the map can depend on it without re-firing every render.
  const onSkillsView = useCallback(v => setSkillsView(slugForSkillsView(v)), [])
  // The last address this app wrote for itself. A hashchange that matches it
  // is this app hearing its own voice, and must not be treated as the reader
  // pressing back. See the two effects below.
  const wrote = useRef(null)

  // New visitors land on Home rather than on the onboarding questions. Home
  // is the page that explains the project, and three questions asked before
  // seeing it are three questions about nothing. The onboarding questions
  // are not gone: Home offers them as an optional invite, and this screen
  // stays reachable from there at any time, not only on a first visit.
  useEffect(() => {
    // Hold the coach module as soon as it is in memory, so the first stop on
    // the way between screens is already a synchronous one. See stopSpeaking.
    const t = setTimeout(() => {
      import("./components/Coach").then(m => { coachMod = m }).catch(() => {})
    }, 2500)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    const prog = getProgress()
    setProfile(prog.profile)
    // No gate in front of Home. The coin bet is worth sixty seconds only to
    // somebody who already knows why they are here, and a first-time visitor
    // by definition does not, so putting it in front of the home page is a
    // reason to close the tab before seeing what the project is. Home is
    // what explains the project, so Home is what loads, and the bet and the
    // room are things Home OFFERS.
    //
    // What does go in front of Home is a read, not a task: the case for the
    // subject, about five minutes of it (1071 words, measured on the page,
    // not the three minutes this comment used to claim). Once per visitor,
    // and
    // for that reason with no skip anywhere on it: a visitor who skips the
    // only showing of the argument never meets the argument. The corner of
    // that page carries how far in the reader is instead.
    // A SHARED LINK HAS TO LAND ON THE THING IT NAMES.
    //
    // Somebody arriving at /#/chapter/complex-numbers was sent here by a
    // person, not by a search box, and the one thing that must not happen is
    // that they get the three-minute essay or the three onboarding questions
    // instead of the chapter. So an address that names a destination wins
    // over both gates.
    //
    // The case flag is deliberately NOT marked seen on that path: they have
    // not read it, and their next visit to the front door should still open
    // on the argument rather than skipping it for ever because of one link.
    const want = parseHash(typeof window !== "undefined" ? window.location.hash : "")
    if (want.screen === "module") {
      setCurrentModule(want.module)
      // Development only, and the build strips the branch. See routes.js.
      if (import.meta.env?.DEV && typeof want.slide === "number") setOpenAt(want.slide)
      setModuleFrom("train"); setScreen("module"); return
    }
    if (want.screen === "skills") { setSkillsView(want.skillsView); setScreen("skills"); return }

    // ── ONE LINK THAT SHOWS THE WHOLE THING ─────────────────────────────
    // /?sample=1 puts the sample record on and lands on the map. It exists
    // because the four panels of that screen are built out of what the
    // reader has answered, so a first visit shows four empty ones, and the
    // named causes, which are the part of this site nothing else has, are
    // invisible to anybody not willing to get a dozen questions wrong
    // first. This is the address to hand somebody who has two minutes.
    //
    // It NEVER overwrites a record. A visitor who has answered anything is
    // sent to the same screen and offered the sample by the strip at the
    // top of it, which is the one place a replacement can be explained.
    // Query string rather than a hash word: the hash belongs to the router,
    // and this is a thing to do on the way in, not a place to be.
    let wantsSample = false
    try { wantsSample = /(^|[?&])sample=1(&|$)/.test(window.location.search) } catch { /* no search */ }
    if (wantsSample) {
      if (isSample() || hasRecord()) { setSkillsView("map"); setScreen("skills"); return }
      // The write lands before the reload, and after it isSample() is true,
      // so the branch above answers and nothing reloads twice.
      loadSample().then(ok => { if (ok) { try { window.location.reload() } catch {} } })
      setSkillsView("map"); setScreen("skills"); return
    }
    // An address that names a part of the home lands on it. The home is
    // mounted first and the anchor is scrolled to on the frame after it, so
    // the element exists by the time anything looks for it.
    if (want.screen === "home" && want.at) {
      setScreen("home")
      landOnAnchor(want.at)
      return
    }
    if (want.screen === "train") { setScreen("train"); return }
    // THE BARE ADDRESS OPENS WHERE THE READER WORKS.
    // A stranger gets the front page, with the intro over it on a first
    // visit. Somebody who has trained here before gets the training ground:
    // they typed the site's name to train, not to be told what it is again.
    // Only the BARE address does this. "#/" written out is the front page on
    // purpose, so the wordmark, a reload on it and a link to it all land on
    // the page they name.
    let bare = true
    try { bare = !window.location.hash || window.location.hash === "#" } catch {}
    if (bare && trainedHere()) { setScreen("train"); return }
    setScreen("home")
  }, [])

  // Warm the home chunk while the essay is being read. It starts two and a
  // half seconds in, when the first screen has long since painted, and it
  // waits for an idle moment on top of that, so it never competes with the
  // page the reader is actually looking at. By the time anybody presses the
  // button at the bottom of three thousand words, the next screen is
  // already on the device.
 
  // ── the address bar follows the screen ────────────────────────────────────
  // Every screen writes an address, including the three that are states of a
  // conversation rather than places. They still cannot be returned to cold,
  // and routes.js makes sure of that by not knowing their words on the way
  // back in, so a link to one lands on the home page. What the address buys
  // them is the BACK BUTTON: without a step of their own in the history, the
  // system back gesture on a phone left the site instead of closing the file
  // that was open. See FLOW_HASH in routes.js.
  useEffect(() => {
    if (typeof window === "undefined") return
    if (screen === "loading") return
    const cameFromUrl = fromUrl.current
    fromUrl.current = false
    const now = window.location.hash
    // A first load with no hash keeps a clean address. Coming back out of a
    // chapter writes "#/", which is what gives the back button a step to go
    // back to.
    if (screen === "home" && !now) return
    const want = screen === "home"
      ? "#/" : hashFor(screen, { module: currentModule, skillsView })
    if (now === want) return
    // THE BROWSER PUT US HERE AND LEFT AN ADDRESS THAT DOES NOT NAME THIS
    // SCREEN. It happens on exactly one path, and only since the three
    // conversation flows started writing an address of their own: open the
    // repair file, open a chapter from inside it, then press back. The hash
    // returns to #/repair, parseHash reads that as the home page on purpose,
    // and the reader is now on the home page under an address that says
    // repair. Returning early here, as this used to, left it that way until
    // something else happened to change screen.
    // It is corrected in place. A replace rather than an assignment, because
    // an assignment pushes, and a step pushed during a back navigation is a
    // step the reader has to press back through twice.
    if (cameFromUrl) {
      try { window.history.replaceState(null, "", want) } catch {}
      return
    }
    wrote.current = want
    // THE ESSAY REPLACES, IT DOES NOT PUSH.
    //
    // Assigning location.hash adds a history entry, so the opening essay
    // writing its own address would have put a step behind itself, and the
    // back button on the very first screen of a first visit would have
    // skipped the argument. That is the one thing this page has a rule
    // against. It still gets an address, so it can be linked to; it just
    // does not get a place in the history of a visit that began on it.
    window.location.hash = want
  }, [screen, currentModule, skillsView])

  useEffect(() => { lastScreen.current = screen; lastModule.current = currentModule },
            [screen, currentModule])

  // ── and the tab follows it too ────────────────────────────────────────────
  // Separate from the effect above on purpose. That one writes the address
  // and returns early four times: on the loading screen, on a hash it has
  // just read, on the three sub-flows that have no address of their own, and
  // on the home page. Hanging the title off it would have left the tab on
  // whatever it last said through all four, which includes the one case that
  // matters most: coming OUT of a chapter back to the home page, where the
  // address is rewritten but that branch returns before the end.
  //
  // The sub-flows deliberately do not get a title of their own, for the same
  // reason they do not get an address: a belief on trial and the repair file
  // open on top of a place, and the place is still where the reader is.
  useEffect(() => {
    if (typeof window === "undefined") return
    if (screen === "loading" || screen === "onboarding" || screen === "claim" || screen === "repair") return
    const want = titleFor(screen, { module: currentModule, skillsView })
    if (document.title !== want) document.title = want
  }, [screen, currentModule, skillsView, lang])

  // ── where the reader is, when the screen changes under them ───────────────
  // The title above says what the new screen IS. This says where the reader
  // stands on it, which in a page that never reloads is not automatic: the
  // control they pressed is usually gone a moment later, and the browser
  // then drops focus on the body. A mouse reader never notices. A keyboard
  // reader's next Tab starts from the top of the window again, and a screen
  // reader is told nothing about the screen that just arrived: pressing a
  // chapter on the home, or leaving practice, both landed in that silence.
  //
  // The heading is the right place to land, because it is the first thing
  // anybody reading the screen in order would hear anyway. tabIndex -1 keeps
  // it out of the tab order while making it focusable from here.
  //
  // IT ONLY ACTS ON SILENCE. If focus is already on something real, the
  // reader or another screen put it there on purpose and this must not take
  // it away. And it waits a few frames, because the screen it is aiming at
  // is still mounting, and skips while anything has marked the root inert.
  useEffect(() => {
    if (typeof window === "undefined") return
    if (screen === "loading") return
    // The later tries are for a chapter: its code arrives as its own file,
    // so the screen is the loading dots for as long as that takes and there
    // is no heading to aim at yet. Each try is still refused if the reader
    // has put focus anywhere by then.
    const tries = [120, 320, 620, 1200, 2200].map(ms => setTimeout(() => {
      try {
        const root = document.getElementById("root")
        if (root?.hasAttribute("inert")) return
        const a = document.activeElement
        if (a && a !== document.body && a !== document.documentElement) return
        const h = document.querySelector("h1")
        if (!h) return
        if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1")
        // The ring is taken off in index.css, by the rule for anything
        // carrying tabindex="-1": an inline style cannot do it, because the
        // :focus-visible rule there is !important and beats one.
        h.focus({ preventScroll: true })
      } catch {}
    }, ms))
    return () => tries.forEach(clearTimeout)
  }, [screen, currentModule, skillsView])

  // In Italian a point is written (2; 1): see italianPoints.js.
  useEffect(() => {
    if (lang !== "it") return
    let off = () => {}, gone = false
    import("./components/italianPoints")
      .then(m => { if (!gone) off = m.installItalianPoints() })
      .catch(() => {})
    return () => { gone = true; try { off() } catch {} }
  }, [lang])

  // ── ONE SOUND LISTENER FOR THE WHOLE APPLICATION ─────────────────────────
  // Every press anywhere answers with the same soft tap, and a drag sweeps.
  // It used to be installed on the slide container inside Module.jsx, so a
  // chapter answered every press and every other screen in the app was
  // silent. Document level, delegated, and gated on the reader's own sound
  // switch inside sfx.js, so turning the voice off still silences it.
  useEffect(() => {
    if (typeof document === "undefined") return
    // `gone`: the cleanup can run before the import arrives (React runs
    // every effect twice in development), and an install that lands after
    // its own cleanup is never removed: every press then tapped twice.
    let off = () => {}, gone = false
    import("./components/sfx")
      .then(m => { if (!gone) off = m.installSfx(document) })
      .catch(() => {})
    return () => { gone = true; try { off() } catch {} }
  }, [])

  // ── and the screen follows the address bar ────────────────────────────────
  // Which is the whole of what the back button is: the browser rewrites the
  // hash, and this turns it back into a screen.
  useEffect(() => {
    if (typeof window === "undefined") return
    function onHash() {
      const r = parseHash(window.location.hash)
      // ARM THE GUARD ONLY FOR A HASH THE APP DID NOT WRITE.
      //
      // It used to be armed on every hashchange, including the ones this app
      // had just caused. Those arrive after the state they came from is
      // already set, so the setters below change nothing, nothing re-renders,
      // and the effect that would have disarmed the flag never runs. The flag
      // then sat armed and swallowed the NEXT genuine write.
      //
      // That is why pressing a second view on the map did not reach the
      // address bar: evidence wrote its hash and armed the flag, and the
      // press after it was eaten. Every other press worked, which is exactly
      // the pattern that makes a bug like this look like a rendering problem.
      if (window.location.hash === wrote.current) { wrote.current = null; return }
      fromUrl.current = true
      // BACK OUT OF A CHAPTER IS THE SAME AS THE CHAPTER'S OWN WAY OUT. On a
      // phone the system back gesture is how people leave a chapter, and it
      // never passes through the pill's handler, so without this the
      // training ground reopened at whatever place it was last told about.
      if (r.screen === "train") setReturnFrom(lastScreen.current === "module" ? lastModule.current : null)
      if (r.screen === "module") {
        setCurrentModule(r.module)
        setOpenAt(import.meta.env?.DEV && typeof r.slide === "number" ? r.slide : null)
      }
      if (r.screen === "skills") setSkillsView(r.skillsView)
      stopSpeaking()
      setScreen(r.screen)
      // AN ADDRESS THAT NAMES A PART OF THE HOME HAS TO LAND ON IT HERE TOO.
      // The mount effect above honours it, so a link opened in a fresh tab
      // worked and the same link pasted into a tab that already had this app
      // open did not: it set the screen to the home and left the reader at
      // the top of a twelve-thousand pixel page. #/about is the one address
      // in this project written to be pasted somewhere, so the one path that
      // ignored it was the path that mattered.
      if (r.screen === "home" && r.at) landOnAnchor(r.at)
    }
    window.addEventListener("hashchange", onHash)
    return () => window.removeEventListener("hashchange", onHash)
  }, [])

  // ARRIVING SOMEWHERE NEW STARTS AT ITS TOP.
  //
  // The whole app is one scrolling document, so React swapping one screen
  // for another does not move the viewport: the reader keeps the offset
  // they had. Chapter cards sit thousands of pixels down Home, so opening
  // one could drop the reader into the middle of the chapter, and the same
  // went for the trial, the file and the map.
  //
  // Home is the exception. Coming back out of a chapter, the reader was
  // browsing the chapter list when they went in, and throwing them to the
  // top of a twelve-thousand pixel page every time would be its own bug.
  // The browser already restores that position well, so this leaves it be.
  //
  // Instant, not smooth: this is a page replacement, and animating a
  // four-thousand pixel glide through content the reader is leaving reads
  // as a fault rather than as a transition.
  useEffect(() => {
    if (screen === "loading" || screen === "home" || screen === "train") return
    // Held until the incoming screen stops growing rather than for a fixed
    // stretch: a screen that is still laying out when the hold lets go gets
    // its old offset put straight back by Chrome's scroll anchoring. The
    // slowest page in the app settles at 801ms, so the clock is only a
    // ceiling and the height is what actually decides.
    let raf = 0, lastH = -1, stable = 0, wheeled = 0, done = false
    const clock = () => (typeof performance !== "undefined" ? performance.now() : Date.now())
    const born = clock()
    const ceiling = born + 2500
    // Same rule as the one inside a chapter, and for the same measured
    // reason: the height can go stable while the trackpad that brought the
    // reader down to the card is still spending its inertia, and whatever
    // that tail scrolls after this loop lets go is where the new screen
    // starts. A floor keeps the loop alive through the tail; cancelling on
    // DISTANCE rather than on the first event keeps it out of the way of a
    // reader who actually means to scroll.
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
      try { window.scrollTo({ top: 0, left: 0, behavior: "instant" }) }
      catch { window.scrollTo(0, 0) }
      if (document.scrollingElement) document.scrollingElement.scrollTop = 0
      const h = document.documentElement.scrollHeight
      if (h === lastH) stable++
      else { lastH = h; stable = 0 }
      const settled = stable >= 8 && clock() - born > 450
      if (!settled && clock() < ceiling) raf = requestAnimationFrame(put)
      else stop()
    }
    window.addEventListener("wheel", onWheel, { passive: true })
    window.addEventListener("touchstart", stop, { passive: true, once: true })
    window.addEventListener("keydown", stop, { once: true })
    put()
    return () => stop()
  }, [screen, currentModule])

  // THE THREE QUESTIONS ARE NO LONGER AN INVITE.
  // They were offered on Home and could be waved away, which meant the plan
  // they produce was a feature most visitors never saw and the chapter order
  // was the same default order for everybody. They are now asked once, at
  // the first chapter anybody opens, which is the first moment they are
  // about anything: the visitor has read the case, seen the twenty-two
  // chapters, and reached for one. There is no skip on them, for the same
  // reason there is none on the case.
  function onOnboardingDone(p, openN) {
    // THE LAST LINE OF THE QUESTIONS DOES NOT FOLLOW THE READER IN.
    // Leaving the season used to keep its closing line in the voice queue,
    // and the training ground's first lines waited behind it; Pi's arrival
    // then moved its bubble on before its own voice came round, so the
    // first things he said in there were never heard unless the reader
    // pressed his speaker. Every other change of screen already stops him.
    stopSpeaking()
    setProfile(p)
    setPendingModule(null)
    setReturnFrom(null)
    // HOME FIRST, ALWAYS. Simone: once Pi has introduced himself and the
    // reader has answered, do not throw them straight into the chapters;
    // send them to the home page, so they can read first, and one button
    // takes them on. The only exception is a chapter the reader pressed
    // themselves before the questions, which is a request, not a default.
    if (openN && openN === pendingModule) { pendingAt.current = null; setCurrentModule(openN); setOpenAt(null); setModuleFrom("train"); setScreen("module") }
    else {
      pendingAt.current = null
      setScreen("home")
      try { window.scrollTo(0, 0) } catch {}
    }
  }

  // Answered means answered: the ladder always sets a level, so this is the
  // one field that cannot be present without the other two.
  const onboarded = !!(profile && profile.level)

  // ASKING IS NOT THE SAME AS BLOCKING. The three questions used to stand
  // in front of every chapter with no way round them, so a visitor who
  // pressed a chapter card had a form and nothing else. They are still
  // offered at the first chapter anybody opens, which is the first moment
  // they are about anything, but a reader who would rather just go gets to
  // go, and is not asked again for a fortnight.
  const mustAsk = !onboarded && onboardingInviteDue()

  // A CHAPTER CAN NOW BE OPENED AT A PLACE AND IN A HALF, because the day's
  // sheet names both. "Back into Functions" means the slide they stopped on,
  // "Train Functions" means the run and not the lesson, and "Put me on"
  // means the fixture: every one of those used to land on the chapter door
  // and leave the reader to find the rest, which is the difference between a
  // plan and a list of links. `opts` is optional and the old call shape, one
  // argument, still opens the lesson at the top.
  // ── A PRESS OPENS THE THING PRESSED ───────────────────────────────────
  //
  // This used to divert. A visitor who pressed Quadratics on their first
  // visit was taken to #/start and handed three questions, with the chapter
  // they had asked for held in `pendingModule` and offered again at the
  // bottom of the form. The note above says asking is not blocking, and the
  // way out was real, but measured from the reader's side it is a press
  // that opens something else, and Simone reported it as a bug before
  // anybody told him it was deliberate: "quando premo un chapter capita che
  // mi riporta alla schermata iniziale".
  //
  // He is right. A questionnaire in front of a door is a door that does not
  // work. The three questions are worth asking and they are still asked:
  // the invitation now sits on the home page, where it can be taken or left
  // (see the onboarding offer in Home.jsx), and `pendingModule` still works
  // for the reader who opens the questions from there.
  function openChapter(n, opts) {
    setCurrentModule(n)
    setOpenAt(Number.isInteger(opts?.at) && opts.at >= 0 ? opts.at : null)
    setOpenMode(opts?.mode === "practice" || opts?.mode === "match" ? opts.mode : null)
    setModuleFrom("train"); setScreen("module")
  }

  function onOnboardingSkip() {
    try { dismissOnboardingPrompt() } catch {}
    setAsked(a => a + 1)
    const n = pendingModule
    setPendingModule(null)
    setReturnFrom(null)
    if (n) { pendingAt.current = null; setCurrentModule(n); setOpenAt(null); setOpenMode(null); setModuleFrom("train"); setScreen("module") }
    else { setScreen("train"); landPending() }
  }

  // ── THE WAY INTO THE TRAINING GROUND ──────────────────────────────────
  // From the front page, the first time, the three questions come first:
  // they are what turns twenty-two chapters into an order for this reader,
  // and the training ground opens on the plan they produce. Simone: before
  // taking you to the modules, ask the questions, done well and useful, and
  // then arrive at the things.
  // Never as a trap. They are asked once; walking past them is one press and
  // is remembered; and nothing else in the app goes through here: a chapter
  // card opens its chapter, a pasted link opens what it names, and a reader
  // who has been in before goes straight in.
  // `at` is the part of the training ground the reader asked for by name
  // (the match, say, from its door on the front page). If the questions come
  // first it is kept and honoured when they end, so the door still lands
  // where its words said.
  function enterTraining(at) {
    stopSpeaking()
    setReturnFrom(null)
    const answered = !!(profile && profile.level)
    if (!answered && !trainedHere() && onboardingInviteDue()) {
      pendingAt.current = typeof at === "string" ? at : null
      setScreen("onboarding"); return
    }
    setScreen("train")
    if (typeof at === "string" && at !== "gym") landOnAnchor(at)
  }
  function landPending() {
    const at = pendingAt.current
    pendingAt.current = null
    if (at && at !== "gym") landOnAnchor(at)
  }

  const bg  = darkMode ? "#0f0e0c" : "#f9f6f0"
  const col = darkMode ? "#e8e0d4" : "#1a1814"

  if (screen === "loading") return null

  return (
    // ── ONE MAIN, AND IT IS HERE ──────────────────────────────────────────
    // Measured with a landmark probe: the landing, the home page and every
    // chapter had no landmark of any kind, so a reader on a screen reader
    // arrived at a twenty-four-thousand-pixel page with nothing to jump to
    // and no way to tell the furniture from the content. The skills screen
    // had its own, which is why it was the only one that passed.
    //
    // It belongs at the root rather than inside each screen because a
    // document may have exactly one main, and this is the one element every
    // screen is rendered inside. SkillsMap's own <main> became a plain div
    // in the same change: two of them nested is the same mistake as none.
    <main style={{ minHeight:"100dvh", background:bg, color:col,
                  fontFamily:"'Inter',sans-serif", transition:"background 0.3s" }}>
      {/* Keyed on the language, so the whole screen is drawn again in the
          reader's choice the moment the switch is pressed. */}
      {/* SAID, NOT DISCOVERED. In Italian the way in is translated and the
          rest is arriving a stage at a time; a reader who reaches a screen
          that is still English is told so, once, at its top, with the
          switch beside it, instead of wondering whether the button broke. */}
      {lang === "it" && screen === "module" && (
        <NotYetItalian dark={darkMode} n={screen === "module" ? currentModule : null} />
      )}
      <Suspense key={lang} fallback={<ScreenLoading dark={darkMode}/>}>
      <AnimatePresence mode="wait">
        {/* The only page in the project where Kaus states what it thinks the
            reader believes, the reader draws what that belief predicts, and
            arithmetic settles it in the open. Nothing else in this field can
            open it, because it needs to know which belief is held. */}
        {screen === "claim" && (
          <motion.div key="claim"
            initial={{ opacity:0, y:14 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0 }}>
            {/* Same setting, same reason as the home page below. These
                three are not chapters: nothing here is taught by movement,
                the panels rise and the cards fade purely as decoration, so
                a reader who has asked for less motion loses nothing by
                being given it. The chapter screen is deliberately left
                out, for the reason written under the home page. */}
            <MotionConfig reducedMotion="user">
            <TheClaim darkMode={darkMode} beliefId={claimId}
              goHome={() => setScreen(claimFrom)}
              onOpenFix={({ mod, slide, mode, fromRepair }) => {
                stopSpeaking()
                if (fromRepair) setRepairId(fromRepair)
                setModuleFrom(FIX_FROM[screen] || "train")
                setCurrentModule(mod)
                // A CALL WITH NO SLIDE IS NOT A CALL TO SLIDE ZERO. This
                // used to coerce every open from these screens to slide 0,
                // which also sets `sent` inside the chapter and throws away
                // the reader's saved place without asking. The pages that
                // send somebody to a particular moment name the slide; the
                // ones that just open a chapter now open it the way the
                // home does.
                setOpenAt(typeof slide === "number" ? slide : null)
                setOpenMode(mode === "practice" ? "practice" : null)
                setScreen("module")
              }}/>
            </MotionConfig>
          </motion.div>
        )}
        {screen === "repair" && (
          <motion.div key="repair"
            initial={{ opacity:0, y:14 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0 }}>
            <MotionConfig reducedMotion="user">
            <Repair darkMode={darkMode} openId={repairId}
              goHome={() => setScreen(repairFrom)}
              onOpenFix={({ mod, slide, mode, fromRepair }) => {
                stopSpeaking()
                if (fromRepair) setRepairId(fromRepair)
                setModuleFrom(FIX_FROM[screen] || "train")
                setCurrentModule(mod)
                // A CALL WITH NO SLIDE IS NOT A CALL TO SLIDE ZERO. This
                // used to coerce every open from these screens to slide 0,
                // which also sets `sent` inside the chapter and throws away
                // the reader's saved place without asking. The pages that
                // send somebody to a particular moment name the slide; the
                // ones that just open a chapter now open it the way the
                // home does.
                setOpenAt(typeof slide === "number" ? slide : null)
                setOpenMode(mode === "practice" ? "practice" : null)
                setScreen("module")
              }}/>
            </MotionConfig>
          </motion.div>
        )}
        {/* The three questions. Home offers them, and for a while this branch
            was missing while the offer was still on the page: pressing it set
            the screen to a name nothing rendered, so the app went blank with
            no way back, measured at 12,307 characters of page before the
            press and 0 after it. The two handlers below this component have
            always existed; what was missing was the screen that calls them. */}
        {screen === "onboarding" && (
          <motion.div key="onboarding"
            initial={{ opacity:0, y:14 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0 }}>
            <MotionConfig reducedMotion="user">
            <Onboarding dark={darkMode} onDone={onOnboardingDone} pending={pendingModule}
              onSkip={onOnboardingSkip}/>
            </MotionConfig>
          </motion.div>
        )}
        {/* ── A FIRST VISIT MEETS THE INTRO, NOT THE ESSAY ──────────────
            It stands in front of the home page for somebody with no record
            here and nothing seen, and it is the only gate in the app: every
            other screen opens on a press. Skip is on every card and the
            last card offers the chapters directly, so nobody is held.
            The condition is deliberately narrow. One answered question, one
            rated skill or a loaded sample and this never appears again. */}
        {screen === "home" && showIntro && (
          <motion.div key="intro"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <MotionConfig reducedMotion="user">
              <Intro
                onQuestions={() => { setShowIntro(false); setScreen("onboarding") }}
                onSkip={() => setShowIntro(false)}
                // ── "JUST SHOW ME THE CHAPTERS" HAS TO SHOW THE CHAPTERS ──
                // It called onSkip, which is the same thing the quiet Skip in
                // the corner calls, so a reader who asked for the chapters by
                // name landed at the top of the home page: the wordmark, the
                // claim, the card explaining what this is, and the chapters
                // twelve hundred pixels below. Asking for a thing and being
                // handed the argument for it is the shortest way to feel lost
                // on arrival. `gym` is the anchor the training ground already
                // carries for the four-parts rail, and landOnAnchor waits for
                // the home to mount before using it.
                // AND NOW THE CHAPTERS ARE A PLACE OF THEIR OWN. "Just show
                // me the chapters" is the reader walking past the questions
                // by name, so it is remembered as that, and it opens the
                // training ground rather than an anchor on the front page.
                onChapters={() => {
                  setShowIntro(false)
                  try { dismissOnboardingPrompt() } catch {}
                  setAsked(a => a + 1)
                  setReturnFrom(null)
                  setScreen("train")
                }} />
            </MotionConfig>
          </motion.div>
        )}
        {(screen === "train" || (screen === "home" && !showIntro)) && (
          <motion.div key={screen}
            initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}>
            {/* THE HOME PAGE OBEYS THE SETTING THE READER ALREADY MADE.
                A visitor who has asked their operating system for less
                motion has asked everything, and the opening essay has
                honoured that since it was written. This page had not: a
                dozen cards slide, rise and bob on arrival whatever the
                system says. reducedMotion="user" leaves the opacity fades
                alone and drops the movement, which is the distinction the
                setting is actually about.

                It is scoped to this screen rather than the whole app on
                purpose. A chapter is built out of movement that is part of
                the teaching, a dragged parabola or a probe walking a
                number line, and turning that off is a change to what is
                taught rather than to how it is decorated. Those screens
                need reading one at a time against the setting, which is a
                piece of work of its own. */}
            <MotionConfig reducedMotion="user">
            {/* openCase is the way back to the opening essay, from the foot
                of the home page. The essay is shown once per visitor and was
                otherwise unreachable from inside the app: see OpeningAgain
                in Home.jsx. The seen flag is left alone, because it HAS been
                read, and the essay's own exit already lands back here. */}
            <Home darkMode={darkMode} setDarkMode={setDarkMode}
              view={screen === "train" ? "train" : "landing"}
              onEnterTraining={enterTraining}
              onOpenLanding={() => { stopSpeaking(); setScreen("home") }}
              onPutToWork={id => { setClaimId(id); setClaimFrom("train"); setScreen("claim") }}
              onOpenRepair={id => { stopSpeaking(); setRepairId(id || null); setRepairFrom("train"); setScreen("repair") }}
              profile={profile}
              scrollToModule={screen === "train" ? returnFrom : null}
              openModule={openChapter}
              openOnboarding={() => setScreen("onboarding")}
              openSkills={v => { setSkillsView(typeof v === "string" ? v : "map"); setScreen("skills") }}
              />
            </MotionConfig>
          </motion.div>
        )}
        {screen === "module" && (
          <motion.div key={`module-${currentModule}`}
            initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
            exit={{ opacity:0 }}>
            {/* THE ONE SCREEN THAT WAS NOT UNDER MotionConfig, and it is the
                one with the animation in it. Five branches here already
                carried reducedMotion="user" (claim, repair, onboarding, home,
                skills) and the chapters did not, so a reader who has asked
                their operating system for less motion still got every entrance
                on every slide of all twenty-two of them. The CSS rule in
                index.css cannot reach these: framer drives transform and
                opacity from JavaScript, not through a CSS transition, so the
                media query has nothing to cut. With this, framer holds the
                transforms still and the slide arrives in the state it was
                going to arrive in, which is the same promise the CSS rule
                makes about the other 283 transitions. */}
            <MotionConfig reducedMotion="user">
            <Module n={currentModule} darkMode={darkMode} openAt={openAt} openMode={openMode}
              setDarkMode={setDarkMode}
              homeLabel={L(BACK_LABEL[moduleFrom] || "Chapters", BACK_LABEL_IT[moduleFrom] || "Capitoli")}
              goHome={() => { stopSpeaking(); setOpenAt(null)
                              if (moduleFrom === "train") setReturnFrom(currentModule)
                              setScreen(moduleFrom); setModuleFrom("train") }}/>
            </MotionConfig>
          </motion.div>
        )}
        {screen === "skills" && (
          <motion.div key="skills"
            initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
            exit={{ opacity:0 }}>
            {/* The bar carries the slug, the screen uses its own name for the
                same view, and routes.js owns the table between them.
                onViewChange is what puts a view in the address at all: without
                it the four views shared one URL and the back button could not
                step between them. */}
            <MotionConfig reducedMotion="user">
            <SkillsPage darkMode={darkMode} goHome={() => { setReturnFrom(null); setScreen("train") }}
              initialView={skillsViewFromSlug(skillsView)}
              onViewChange={onSkillsView}
              onPutToWork={id => { stopSpeaking(); setClaimId(id); setClaimFrom("skills"); setScreen("claim") }}
              onOpenRepair={id => { stopSpeaking(); setRepairId(id || null); setRepairFrom("skills"); setScreen("repair") }}
              onOpenFix={({ mod, slide, mode, fromRepair }) => {
                stopSpeaking()
                if (fromRepair) setRepairId(fromRepair)
                setModuleFrom(FIX_FROM[screen] || "train")
                setCurrentModule(mod)
                // A CALL WITH NO SLIDE IS NOT A CALL TO SLIDE ZERO. This
                // used to coerce every open from these screens to slide 0,
                // which also sets `sent` inside the chapter and throws away
                // the reader's saved place without asking. The pages that
                // send somebody to a particular moment name the slide; the
                // ones that just open a chapter now open it the way the
                // home does.
                setOpenAt(typeof slide === "number" ? slide : null)
                setOpenMode(mode === "practice" ? "practice" : null)
                setScreen("module")
              }}/>
          </MotionConfig>
          </motion.div>
        )}
      </AnimatePresence>
      </Suspense>

      {screen !== "onboarding" && screen !== "skills"
        && screen !== "claim" && screen !== "repair" && (
        <Suspense fallback={null}>
          <CoachOverlay dark={darkMode} hide={screen === "home" || screen === "train"}/>
        </Suspense>
      )}

      {/* The second exit, in one place for every screen rather than bolted on
          to each of them. The label is whatever that page's own pill says, so
          a reader meets the same door twice rather than two different ones.
          Onboarding is left out on purpose: it is a short form with its own
          buttons, and a floating way out of a form is a way to lose answers. */}
      {/* NOT ON THE OPENING PAGE. Measured at 360, 390 and 430: the pill
          sits at left 16 / bottom 16, the page's only call to action sits at
          left 19 and runs to the foot of the page, and the two overlap by
          49x12 px. elementFromPoint at that corner answered WAYOUT, so a tap
          on the lower left of "Go and check" scrolled the reader back to the
          top of a 7,600px essay instead of opening the site. The same pill
          also lands on a line of body text halfway down. What it offers
          there is the way BACK UP a page that is read once, top to bottom,
          which is the one move nobody on it wants. */}
      {screen !== "onboarding" && (() => {
        // The label names where the button actually lands, which for the two
        // pages that can be opened from either side is not a fixed word: the
        // file reached from the map goes back to the map, and the same file
        // reached from home goes home. A second exit that says one and does
        // the other is worse than no second exit.
        const named = from => (from === "skills" ? "The map" : from === "train" ? "Training" : "Home")
        const exits = {
          // No second exit on the case either, for the reason given above
          // where it is routed. It still gets the way back up, which is what
          // an entry with no label and no handler leaves behind.
          claim:  [named(claimFrom), () => setScreen(claimFrom)],
          repair: [named(repairFrom), () => setScreen(repairFrom)],
          // No floating exit on a slide. A chapter's own header carries everything
    // needed to leave, a slide is not long enough to make that a trek, and a
    // button hovering over somebody mid-explanation is an interruption rather
    // than a convenience.
          skills: ["Training", () => { setReturnFrom(null); setScreen("train") }],
        }
        const [label, go] = exits[screen] || [null, null]
        return <WayOut dark={darkMode} backLabel={label} onBack={go}/>
      })()}
    </main>
  )
}
