// ── THE SEASON ON THE HOME PAGE ──────────────────────────────────────────────
//
// The reader answered three questions and the app shaped them into a season:
// an opening, a build, and one chapter named as the thing they are training
// toward. Until now that was drawn once, on the last screen of the onboarding,
// and never again. This is the same season, read back out of the record on
// every visit. season.js holds the reading and the reasons; this file is only
// how it looks.
//
// IT IS A ROW AND NOT A LADDER, AND THAT WAS A DECISION. A vertical list of
// eight chapters with ticks beside them is the lesson tree of a language app,
// which is the one shape this project has said, in its own notes, that it is
// not. A season is a line you are somewhere along: a horizontal run of marks
// with the fixture at the end of it, one line saying where the reader stands,
// and one door. It is also what fits on a phone without becoming the page.
//
// NOTHING HERE NAGS. There is no streak, no percentage, no "you are behind",
// and the strip says nothing at all about chapters the reader has not got to:
// they are simply unfilled marks. The one sentence under the row is the state
// of play, and the one control is the way into whatever comes next.
import { motion } from "framer-motion"
import { CHAPTERS } from "./skillChapters"
import { sayScore } from "./matches"

// Small counts as words, the way the rest of the card says them.
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven",
               "eight", "nine", "ten", "eleven", "twelve"]
const word = n => WORDS[n] || String(n)

// `flush` drops the frame: the season and the day's sheet are drawn inside
// one card now (see Home), because two bordered boxes one above the other,
// both naming the same chapter and both carrying a button into it, read as
// two competing instructions rather than as the long view and today.
// `hideDoor` drops the button for the same reason: when the sheet below
// already offers a door into the chapter this strip names, the strip is
// context and the sheet is the action.
// `headless` drops the eyebrow and the season's title: the card in Home now
// carries both in its own head, above the rule, and a strip that introduces
// itself directly under its own name says the same thing twice.
export default function Season({ s, dark, openModule, onRedo, flush = false,
                                 hideDoor = false, headless = false }) {
  if (!s) return null
  const ink   = dark ? "#e8e0d4" : "#1a1814"
  const ink2  = dark ? "#9e9080" : "#4a4540"
  const ink3  = dark ? "#776e5e" : "#776e5e"
  const bdr   = dark ? "#2a2620" : "#ddd5c8"
  const card  = dark ? "#1a1714" : "#fffdf9"
  const warm  = dark ? "#d4703a" : "#c8602a"
  const sage  = dark ? "#5fa98a" : "#2d5a4e"
  const sand  = dark ? "#c9a227" : "#8a6f30"

  // The mark for one chapter. Four states and four weights of the same mark,
  // rather than four different shapes: a row of mixed glyphs reads as a row
  // of unrelated things, and what this row has to say is that they are all
  // the same kind of thing at different stages.
  const mark = (c, i) => {
    const done = c.state === "trained" || c.state === "played"
    const isMatch = c.block === "match"
    const col = isMatch ? sand : done ? sage : c.state === "open" ? warm : ink3
    return (
      <motion.button key={c.n} type="button"
        onClick={() => openModule?.(c.n)}
        whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }}
        // The name is the accessible name, because a row of coloured marks
        // says nothing to anybody being read to. The state is in the label
        // as a word for the same reason: the colour is the shorthand, not
        // the information.
        aria-label={`${c.name}, ${
          c.state === "played" ? "fixture played"
          : c.state === "trained" ? "trained"
          : c.state === "open" ? "started"
          : "not started yet"}${isMatch ? ", the chapter you are training toward" : ""}`}
        // AND THE SAME SENTENCE WHERE A MOUSE CAN SEE IT. A row of numbered
        // circles told a sighted reader nothing about which chapter is
        // which: the name was in the accessible name and nowhere else, so
        // the row was eight doors with no signs on them.
        title={`${c.name}, ${
          c.state === "played" ? "fixture played"
          : c.state === "trained" ? "trained"
          : c.state === "open" ? "started, you are here"
          : "not started yet"}`}
        style={{
          position: "relative", flex: "0 0 auto", cursor: "pointer",
          background: "none", border: "none", padding: ".2rem .1rem",
          display: "flex", flexDirection: "column", alignItems: "center",
          // 28 wide and 44 tall. EIGHT OF THEM HAVE TO FIT AT 390, because
          // a row a reader has to discover they can swipe is a row they do
          // not swipe: measured, eight marks, seven connectors and the gaps
          // come to 306 inside the 320 a 390 phone leaves, so the overflow
          // above never triggers in the ordinary case. It is there for a
          // narrower phone and for a reader who has turned their text size
          // up, and the grid wrapper means it costs the page nothing.
          // 28 IS UNDER THE 44 A FINGER WANTS IN THAT AXIS, and it is a
          // deliberate trade rather than an oversight: these marks are a
          // second way to reach a chapter, the full-width door under the row
          // goes to the one that matters, and the gallery further down the
          // page has all twenty-two at full size. The height is a full 44 so
          // the row is not a hairline to aim at.
          gap: ".3rem", minWidth: isMatch ? 40 : 28, minHeight: 44,
          fontFamily: "inherit" }}>
        <span aria-hidden="true" style={{
          display: "grid", placeItems: "center",
          width: isMatch ? 30 : 22, height: isMatch ? 30 : 22,
          borderRadius: isMatch ? 9 : 999,
          // A filled mark is behind you, an outlined one is not. The fixture
          // is a square because it is a different kind of thing from the
          // chapters leading to it, and the one place in the row where the
          // shape is allowed to differ is the one place the meaning does.
          background: done ? col : "transparent",
          border: `2px solid ${done ? col : `${col}88`}`,
          color: done ? (dark ? "#14110c" : "#fff") : col,
          fontSize: isMatch ? ".86rem" : ".7rem", fontWeight: 800,
          fontFamily: "'DM Mono',monospace" }}>
          {c.state === "played" ? "★" : done ? "✓" : isMatch ? "★" : i + 1}
        </span>
      </motion.button>
    )
  }

  // ── the one sentence ──────────────────────────────────────────────────────
  // Four states of play and one line each. Every one of them says what is
  // true and then where to go; none of them says how far behind anybody is.
  const matchName = s.match ? (CHAPTERS[s.match.n]?.name || s.match.name) : null
  let line = null, door = null
  if (s.complete) {
    line = <>That is the season. {matchName} is played and everything leading to it is
      behind you, which is the point at which the three questions are worth asking again:
      the answers you gave were about where you were then.</>
    door = onRedo ? { label: "Set the next one →", onClick: onRedo } : null
  } else if (s.readyForMatch) {
    line = <>Everything before it is trained. <b style={{ color: ink, fontWeight: 700 }}>{matchName}</b> is
      the one you have been training toward, and there is a fixture waiting in it: ten
      questions, no help, one result.
      {s.matchBest && <> Your best there is {sayScore(s.matchBest)}.</>}</>
    door = s.match ? { label: `Go to ${CHAPTERS[s.match.n]?.short || matchName} →`,
                       onClick: () => openModule?.(s.match.n) } : null
  } else if (s.next) {
    const nextName = CHAPTERS[s.next.n]?.name || s.next.name
    // "0 OF 8 BEHIND YOU" WAS THE FIRST SENTENCE OF THE APP for anybody who
    // had just set a season, and a zero is a bad first thing to read about
    // your own work. It also said it in digits while the sheet directly
    // underneath says "Three things, in the order of a session", so the two
    // halves of one card counted in two different voices.
    line = <>{s.trained === 0
        ? <>This is the start of it.</>
        : s.trained === 1
        ? <>One of the {word(s.total)} is behind you.</>
        : <>{word(s.trained)} of the {word(s.total)} are behind you.</>}{" "}
      {s.next.state === "open"
        ? <>You are in the middle of <b style={{ color: ink, fontWeight: 700 }}>{nextName}</b>.</>
        : <>Next is <b style={{ color: ink, fontWeight: 700 }}>{nextName}</b>.</>}
      {matchName && <> At the end of it, {matchName}.</>}</>
    door = { label: `${s.next.state === "open" ? "Back into" : "Open"} ${CHAPTERS[s.next.n]?.short || nextName} →`,
             onClick: () => openModule?.(s.next.n) }
  } else {
    // Everything trained and nothing left to play: only reachable if the
    // season has no match chapter, which getSeason does not produce. Said
    // plainly rather than left as an empty strip.
    line = <>Everything in this season is behind you.</>
    door = onRedo ? { label: "Set the next one →", onClick: onRedo } : null
  }

  return (
    <section aria-label="Your season" role={flush ? "group" : undefined}
      // minWidth 0 IS LOAD-BEARING AND THE PAGE SCROLLED SIDEWAYS WITHOUT IT.
      // This sits inside the hero's left column, which is a flex item, and a
      // flex item defaults to min-width:auto: the min-content width of
      // everything inside it travels up the chain. The row of marks is 414px
      // wide at its narrowest, so at a 390 viewport the whole hero became
      // 450 wide and the home page took a horizontal scrollbar. Measured:
      // scrollWidth 482 against a 390 window, and gone the moment this line
      // was added. The project has learned this one twice before, in the
      // chapter tabs and in the Logarithms mirror panel.
      style={flush
        ? { width: "100%", minWidth: 0, textAlign: "left" }
        : { margin: "1.3rem 0 1.2rem", width: "100%", maxWidth: 560,
            minWidth: 0, background: card,
            border: `1px solid ${bdr}`, borderRadius: 16,
            padding: "1.1rem 1.2rem", textAlign: "left" }}>
      {!headless && (
        <div style={{ display: "flex", alignItems: "baseline", gap: ".6rem",
                      flexWrap: "wrap", marginBottom: ".75rem" }}>
          <span style={{ fontFamily: "'DM Mono',monospace", fontSize:"max(12.4px, .78rem)",
                         fontWeight: 800, letterSpacing: ".15em",
                         textTransform: "uppercase", color: ink2 }}>
            Your season
          </span>
          {s.title && (
            <span style={{ fontFamily: "'Fraunces',serif", fontSize: "1.1rem",
                           color: ink, lineHeight: 1.2, minWidth: 0 }}>
              {s.title}
            </span>
          )}
        </div>
      )}

      {/* The row. It scrolls sideways rather than wrapping, because a season
          is a line and a wrapped line is a grid: eight marks fit at 390 and
          a reader who has turned their text size up gets a short swipe
          instead of a second row that reads as a second season. */}
      {/* THE GRID WRAPPER IS WHAT STOPS THE PAGE SCROLLING SIDEWAYS, and
          overflow-x on the row was not enough: a scroll container's
          min-content is still its content's, so the row's 348px travelled up
          through the section and out into the hero column, which is a flex
          item and therefore sized by what is inside it. Measured at 390: the
          column became 389 wide and the whole home page took a horizontal
          scrollbar. A grid track of minmax(0, 1fr) can be narrower than its
          content, which is the one declaration that cuts the chain. */}
      {/* TWO THINGS THIS ROW GOT WRONG, BOTH FOUND ON SCREENSHOTS AND NOT
          BY READING THE CODE.

          First, six-pixel rules joined one mark to the next, which looked
          like a line you travel along and cost 84px of a row that has 288 to
          spend at 390. A filled mark already says everything a connector
          was saying, so they are gone.

          Second, and worse: all eight marks sat in one scrolling strip, so
          the eighth was the one that fell off the end, and the eighth is the
          fixture. The thing the whole season points at was the one mark a
          reader at 320 could not see without first discovering they could
          swipe. So the grid has two tracks. The chapters go in a
          minmax(0, 1fr) that is allowed to scroll, and the fixture goes in
          an `auto` that cannot be squeezed. It is also the better picture:
          the fixture is not one more chapter in the line, it is where the
          line is going. */}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto",
                    alignItems: "center", gap: ".5rem", marginBottom: ".7rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "2px",
                      justifyContent: "space-between",
                      minWidth: 0, overflowX: "auto", paddingBottom: ".2rem" }}>
          {s.chapters.filter(c => c.block !== "match").map((c, i) => mark(c, i))}
        </div>
        {s.match && mark(s.match, s.chapters.length - 1)}
      </div>

      {/* WHAT THE ROW IS, IN SIX WORDS. Simone, on the whole front page:
          every control has to say what it does. Eight marks and a star are
          a picture until somebody tells you they are doors. */}
      {openModule && (
        <p style={{ fontFamily: "'DM Mono',monospace", fontSize:"max(12.4px, .74rem)",
                    letterSpacing: ".04em", color: ink3, margin: "-.3rem 0 .8rem" }}>
          One mark per chapter, filled once it is behind you. Each one opens it.
        </p>
      )}

      <p style={{ fontSize: "1rem", color: ink2, lineHeight: 1.6, margin: "0 0 .9rem" }}>
        {line}
      </p>

      {door && !hideDoor && (
        <button onClick={door.onClick}
          style={{ background: "none", border: `1.5px solid ${bdr}`, borderRadius: 11,
                   padding: ".65rem 1.1rem", color: ink, fontSize: ".98rem",
                   fontFamily: "'DM Mono',monospace", fontWeight: 700,
                   cursor: "pointer", minHeight: 44 }}>
          {door.label}
        </button>
      )}
    </section>
  )
}
