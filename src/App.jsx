import { useState, useEffect } from "react"
import { motion, AnimatePresence } from "framer-motion"
import Home from "./components/Home"
import TheCase, { caseSeen, markCaseSeen } from "./components/TheCase"
import TheClaim from "./components/TheClaim"
import Module from "./components/Module"
import Onboarding from "./components/Onboarding"
import SkillsPage from "./components/SkillsPage"
// The file: every named mistake this reader holds, taken apart in three
// acts. Reached from the home card and from the beliefs panel on the map.
import Repair from "./components/Repair"
import CoachOverlay from "./components/CoachOverlay"
import WayOut from "./components/WayOut"
import { stopSpeaking } from "./components/Coach"
import { getProgress, dismissOnboardingPrompt } from "./components/useProgress"

export default function App() {
  const [screen, setScreen] = useState("loading")
  const [currentModule, setCurrentModule] = useState(null)
  // Set only when the misconceptions page sends the reader to the one slide
  // that takes a belief apart. Cleared on the way out, so an ordinary visit
  // to the same chapter still resumes where they were.
  const [openAt, setOpenAt] = useState(null)
  // Which belief is on trial on the claim page.
  const [claimId, setClaimId] = useState(null)
  // Where the reader was when they opened a trial, so "back" returns them
  // there instead of always landing on the map they may never have been on.
  const [claimFrom, setClaimFrom] = useState("skills")
  // Which entry the file opens on, or null for the index, and where the
  // reader came in from so the way out lands where they were.
  const [repairId, setRepairId] = useState(null)
  const [repairFrom, setRepairFrom] = useState("home")
  const [darkMode, setDarkMode] = useState(false)
  const [profile, setProfile] = useState(null)

  // New visitors land on Home rather than on the onboarding questions. Home
  // is the page that explains the project, and three questions asked before
  // seeing it are three questions about nothing. The onboarding questions
  // are not gone: Home offers them as an optional invite, and this screen
  // stays reachable from there at any time, not only on a first visit.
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
    // subject, about three minutes of it. Once per visitor, never again, and
    // for that reason with no skip anywhere on it: a visitor who skips the
    // only showing of the argument never meets the argument. The corner of
    // that page carries how far in the reader is instead.
    setScreen(caseSeen() ? "home" : "case")
  }, [])

  function onOnboardingDone(p) { setProfile(p); setScreen("home") }
  function onOnboardingSkip() { dismissOnboardingPrompt(); setScreen("home") }

  const bg  = darkMode ? "#0f0e0c" : "#f9f6f0"
  const col = darkMode ? "#e8e0d4" : "#1a1814"

  if (screen === "loading") return null

  return (
    <div style={{ minHeight:"100vh", background:bg, color:col,
                  fontFamily:"'Inter',sans-serif", transition:"background 0.3s" }}>
      <AnimatePresence mode="wait">
        {screen === "case" && (
          <motion.div key="case"
            initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}>
            {/* Light regardless of the theme setting, because this is shown
                once, before the visitor has chosen a theme or anything else,
                and it should look the way the project looks. */}
            <TheCase dark={false} onEnter={() => { markCaseSeen(); setScreen("home") }}/>
          </motion.div>
        )}
        {/* The only page in the project where Kaus states what it thinks the
            reader believes, the reader draws what that belief predicts, and
            arithmetic settles it in the open. Nothing else in this field can
            open it, because it needs to know which belief is held. */}
        {screen === "claim" && (
          <motion.div key="claim"
            initial={{ opacity:0, y:14 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0 }}>
            <TheClaim darkMode={darkMode} beliefId={claimId}
              goHome={() => setScreen(claimFrom)}
              onOpenFix={({ mod, slide }) => {
                stopSpeaking()
                setCurrentModule(mod)
                setOpenAt(typeof slide === "number" ? slide : 0)
                setScreen("module")
              }}/>
          </motion.div>
        )}
        {screen === "repair" && (
          <motion.div key="repair"
            initial={{ opacity:0, y:14 }} animate={{ opacity:1, y:0 }} exit={{ opacity:0 }}>
            <Repair darkMode={darkMode} openId={repairId}
              goHome={() => setScreen(repairFrom)}
              onOpenFix={({ mod, slide }) => {
                stopSpeaking()
                setCurrentModule(mod)
                setOpenAt(typeof slide === "number" ? slide : 0)
                setScreen("module")
              }}/>
          </motion.div>
        )}
        {screen === "home" && (
          <motion.div key="home"
            initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}>
            <Home darkMode={darkMode} setDarkMode={setDarkMode}
              onPutToWork={id => { setClaimId(id); setClaimFrom("home"); setScreen("claim") }}
              onOpenRepair={id => { stopSpeaking(); setRepairId(id || null); setRepairFrom("home"); setScreen("repair") }}
              profile={profile}
              scrollToModule={currentModule}
              openModule={n => { setCurrentModule(n); setOpenAt(null); setScreen("module") }}
              openOnboarding={() => setScreen("onboarding")}
              openSkills={() => setScreen("skills")}/>
          </motion.div>
        )}
        {screen === "module" && (
          <motion.div key={`module-${currentModule}`}
            initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
            exit={{ opacity:0 }}>
            <Module n={currentModule} darkMode={darkMode} openAt={openAt}
              setDarkMode={setDarkMode}
              goHome={() => { stopSpeaking(); setOpenAt(null); setScreen("home") }}/>
          </motion.div>
        )}
        {screen === "skills" && (
          <motion.div key="skills"
            initial={{ opacity:0, y:20 }} animate={{ opacity:1, y:0 }}
            exit={{ opacity:0 }}>
            <SkillsPage darkMode={darkMode} goHome={() => setScreen("home")}
              onPutToWork={id => { stopSpeaking(); setClaimId(id); setClaimFrom("skills"); setScreen("claim") }}
              onOpenRepair={id => { stopSpeaking(); setRepairId(id || null); setRepairFrom("skills"); setScreen("repair") }}
              onOpenFix={({ mod, slide }) => {
                stopSpeaking()
                setCurrentModule(mod)
                setOpenAt(typeof slide === "number" ? slide : 0)
                setScreen("module")
              }}/>
          </motion.div>
        )}
      </AnimatePresence>

      {screen !== "onboarding" && screen !== "skills"
        && screen !== "case" && screen !== "claim" && screen !== "repair" && (
        <CoachOverlay dark={darkMode} hide={screen === "home"}/>
      )}

      {/* The second exit, in one place for every screen rather than bolted on
          to each of them. The label is whatever that page's own pill says, so
          a reader meets the same door twice rather than two different ones.
          Onboarding is left out on purpose: it is a short form with its own
          buttons, and a floating way out of a form is a way to lose answers. */}
      {screen !== "onboarding" && (() => {
        // The label names where the button actually lands, which for the two
        // pages that can be opened from either side is not a fixed word: the
        // file reached from the map goes back to the map, and the same file
        // reached from home goes home. A second exit that says one and does
        // the other is worse than no second exit.
        const named = from => (from === "skills" ? "The map" : "Home")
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
          skills: ["Home", () => setScreen("home")],
        }
        const [label, go] = exits[screen] || [null, null]
        return <WayOut dark={darkMode} backLabel={label} onBack={go}/>
      })()}
    </div>
  )
}
