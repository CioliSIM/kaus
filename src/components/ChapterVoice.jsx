import { motion } from "framer-motion"
import Coach from "./Coach"
import { getModuleStats, getPctForModule } from "./useProgress"
import { getBeliefs } from "./useMisconceptions"
import { getMisconception } from "./misconceptions"

// ── ChapterVoice ─────────────────────────────────────────────────────────────
// Every chapter opens on the same shape: a title, a paragraph about the
// subject, and two buttons. All of it true of the subject and none of it true
// of the person standing in front of it, which is what makes a landing page
// feel like a cover rather than a greeting.
//
// This is the one strip that knows who is arriving. It reads what the app
// already stores and says whichever is most worth saying:
//
//   · the live beliefs whose fix points at THIS chapter, first, because
//     "two things you currently believe are taken apart in here" is the only
//     reason to open this chapter today rather than the one above it, and
//     nothing else in the app can say it;
//   · then whether the chapter has been read end to end, or started and
//     left unfinished;
//   · and only if none of that applies, the chapter's own first-time line,
//     passed in as `first`, because only the chapter knows what it is for.
//
// With none of those available the strip renders nothing. Nothing here is
// encouragement: if the reader has done nothing, it says so.
export default function ChapterVoice({ n, dark, first, style, delay = 0.95 }) {
  const ink  = dark ? "#e8e0d4" : "#1a1814"
  const ink2 = dark ? "#9e9080" : "#4a4540"
  const warm = dark ? "#d4703a" : "#c8602a"
  const sage = dark ? "#4a8070" : "#2d5a4e"
  const sand = dark ? "#d8b24a" : "#a8893e"
  const MONO = { fontFamily: "'DM Mono',monospace" }

  const st = getModuleStats(n) || {}
  const pct = getPctForModule(n)

  let live = []
  try {
    live = getBeliefs()
      .filter(b => b.status !== "retired")
      .map(b => getMisconception(b.id))
      .filter(m => m && m.fix && m.fix.mod === n)
  } catch { live = [] }

  let mood = "idle", col = warm, eyebrow = "coach pi", body = null

  // Gated on having been in here before. A belief is recorded by a Practice
  // question or a case, neither of which needs the chapter to have been
  // opened, so a first-time arrival was being met with a list of things it
  // already had against them before the chapter had said a word. On a first
  // visit the chapter introduces itself instead, and this line waits.
  if (live.length > 0 && st.visited) {
    mood = "thinking"; col = sand
    eyebrow = live.length === 1 ? "one reason to be here" : `${live.length} reasons to be here`
    body = (
      <>
        {live.length === 1
          ? <>There is one thing you currently believe that gets taken apart inside this
              chapter:{" "}</>
          : <><b style={{ color: ink }}>{live.length}</b> of the things you currently believe
              get taken apart inside this chapter, starting with:{" "}</>}
        <b style={{ color: ink }}>&ldquo;{live[0].you}&rdquo;</b>{" "}
        Not a reason to feel bad. A reason to open this one rather than the one above it.
      </>
    )
  } else if (st.learnCompleted && pct !== null) {
    mood = "correct"; col = sage
    eyebrow = "you have been all the way through"
    body = (
      <>You have read this one end to end and scored <b style={{ color: ink }}>{pct}%</b> on the
        practice. Coming back to a chapter you have finished is the cheapest way there is to
        find out whether you actually have it, or whether you just had it that day.</>
    )
  } else if (st.learnCompleted) {
    mood = "correct"; col = sage
    eyebrow = "you have been all the way through"
    body = (
      <>You have read this one end to end and never taken the practice. The reading is where
        you understand it and the practice is where the rating finds out, and only one of those
        two has happened.</>
    )
  } else if (st.visited) {
    mood = "thinking"
    eyebrow = "you have been in here before"
    body = (
      <>You started this one and did not finish it. Whatever stopped you is still sitting on
        the slide it was on, and it has not got any harder since.</>
    )
  } else if (first) {
    eyebrow = "first time in"
    body = first
  } else {
    return null
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.5 }}
      style={{ display: "flex", alignItems: "flex-start", gap: "0.9rem", flexWrap: "wrap",
        borderRadius: 16, border: `1.5px solid ${col}55`,
        background: dark ? `${col}12` : `${col}0a`,
        padding: "0.95rem 1.15rem", ...style }}>
      <div style={{ flexShrink: 0, marginTop: "-0.2rem" }}>
        <Coach mood={mood} size={50} showBubble={false} autoSpeak={false} dark={dark} />
      </div>
      <div style={{ flex: "1 1 240px", minWidth: 0 }}>
        <div style={{ ...MONO, fontSize: "0.78rem", fontWeight: 800, letterSpacing: "0.16em",
          textTransform: "uppercase", color: col, marginBottom: "0.3rem" }}>
          {eyebrow}
        </div>
        <div style={{ fontSize: "1.14rem", color: ink2, lineHeight: 1.68 }}>{body}</div>
      </div>
    </motion.div>
  )
}
