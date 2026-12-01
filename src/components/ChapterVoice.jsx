import { motion } from "framer-motion"
import Coach from "./Coach"
import { getModuleStats } from "./useProgress"
import { litText } from "./textSafe"

// ── ChapterVoice ─────────────────────────────────────────────────────────────
// Every chapter opens on the same shape: a title, a paragraph about the
// subject, and two buttons. All of it true of the subject and none of it true
// of the person standing in front of it, which is what makes a landing page
// feel like a cover rather than a greeting.
//
// This is the one strip that knows who is arriving. It reads what the app
// already stores and says whichever is most worth saying:
//
//   · whether the chapter has been read end to end, or started and left
//     unfinished;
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
  const MONO = { fontFamily: "'DM Mono',monospace" }

  const st = getModuleStats(n) || {}

  let mood = "idle", col = warm, eyebrow = "coach pi", body = null

  // THE LIST OF THINGS YOU GET WRONG IS NOT A WELCOME.
  // The first branch here used to read the live misconception model and
  // open the chapter with "2 of the things you currently believe get taken
  // apart inside this chapter", naming one of them. It is the first thing
  // on the page, before the chapter has said a word about itself, and
  // whatever it is, it is not an invitation. The beliefs are still tracked
  // and they already have a place of their own in the skills section,
  // which is somewhere the reader goes to look at them on purpose.
  //
  // A FINISHED CHAPTER IS TOLD NOTHING HERE EITHER.
  // Two branches used to greet it, both headed "you have been all the way
  // through", and both said what the home page has already said on the
  // card the reader pressed to get here. Arriving at a chapter you have
  // finished and being told that you have finished it is the opening
  // screen spending its best position on a fact you brought with you.
  // Nothing takes their place: this block exists to say something only
  // this chapter can say, and about a finished one with no live belief
  // against it there is nothing, so it stays quiet. A belief still open is
  // handled above and still speaks, finished or not.
  if (st.learnCompleted) {
    // Say nothing at all, and say it explicitly. Falling through from here
    // is not harmless: the next branches greet a reader who has finished
    // the chapter either as somebody who abandoned it or, worse, as a
    // first-time arrival.
    return null
  } else if (st.visited && st.lastSlide) {
    mood = "thinking"
    eyebrow = "you have been in here before"
    body = (
      <>You started this one and did not finish it. Whatever stopped you is still sitting on
        the slide it was on, and it has not got any harder since.</>
    )
  } else if (st.practiceTotalQ) {
    // A SLIDE NOBODY OPENED CANNOT BE WAITING FOR ANYBODY.
    // `visited` is set the moment the chapter is opened at all, so a reader
    // whose whole history here is one practice run came back to "whatever
    // stopped you is still sitting on the slide it was on" having never
    // seen a slide. Measured: lose three lives on a first run, get returned
    // to this page, and that is the line waiting. The branch above now asks
    // for a saved reading position, which only Learn writes, and this one
    // says the thing that is actually true of somebody who went straight at
    // the questions.
    mood = "thinking"
    eyebrow = "you went at the questions first"
    body = (
      <>You have answered questions from this chapter without reading it. That is a fair way
        in, and the slides are where the ones you missed get taken apart.</>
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
      // PI IS SET INTO THE TEXT, NOT BESIDE IT.
      //
      // Two columns in a flex row cannot both be right on a phone. The
      // strip is 283px wide inside its padding; a 50px figure and a gap
      // leave 219 for the sentence, which on the longer lines in here is
      // nine lines of about twenty characters, a column of rubble beside a
      // figure half its height. Widening the text instead sends Pi onto a
      // line of his own, 110px of character standing on top of his own
      // words.
      //
      // A float is the one layout that fits: the first lines of the
      // eyebrow and the sentence run beside him and the rest close under
      // his feet, so the paragraph uses the whole width it has and Pi is
      // inside the paragraph rather than next to a block of it. It is what
      // a magazine does with a portrait, and it costs nothing.
      style={{ borderRadius: 16, border: `1.5px solid ${col}55`,
        background: dark ? `${col}12` : `${col}0a`,
        padding: "0.95rem 1.15rem", ...style }}>
      <div style={{ float: "left", marginRight: "0.85rem", marginTop: "-0.15rem",
        marginBottom: "0.1rem", shapeOutside: "margin-box" }}>
        <Coach mood={mood} size={48} showBubble={false} autoSpeak={false} dark={dark} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ ...MONO, fontSize: "max(12.4px, 0.78rem)", fontWeight: 800, letterSpacing: "0.16em",
          // THE EYEBROW IS TEXT, NOT A FILL. This strip was written before the
          // accents were split into a fill hue and a text hue, so it printed
          // the raw accent at 0.78rem and measured 3.88:1 on its own tint,
          // on the first slide of seventeen chapters. The border and the
          // background keep the raw accent; only the word changes.
          textTransform: "uppercase", color: litText(col, dark) || col, marginBottom: "0.3rem" }}>
          {eyebrow}
        </div>
        <div style={{ fontSize: "1.14rem", color: ink2, lineHeight: 1.68 }}>{body}</div>
      </div>
      {/* The float is taken out of flow, so a short line would leave Pi
          hanging out of the bottom of the strip. */}
      <div style={{ clear: "both" }}/>
    </motion.div>
  )
}
