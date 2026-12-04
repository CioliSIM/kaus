// ── THE SESSION FOR TODAY, ON THE PAGE ──────────────────────────────────────
//
// todayPick.js chooses the three things and says why each one is there; this
// is only how they look. The shape is a training sheet and not a to-do list,
// and the difference is worth stating because it decided every detail here:
//
//   A TO-DO LIST IS A SET OF DEMANDS AND A SHEET IS A PLAN. So each row wears
//   its ROLE first, Warm-up, The work, Go after, in the same place every day,
//   because the point of a sheet is that you know the shape before you read
//   the contents. The three are always in that order and never reordered by
//   what is done.
//
//   NOTHING IS TICKED OFF BY HAND. A row is done because the record says the
//   work happened, never because somebody pressed a tick: see todayPick.js. A
//   checkbox would let the sheet be satisfied without the work, which is the
//   one thing a training diary must not allow.
//
//   AND IT DOES NOT NAG. There is no streak on it, no percentage, no red, and
//   a day with nothing done looks exactly like a day before it has started,
//   because that is what it is. The strongest thing it says about an undone
//   row is the plain verb at the front of it.
//
// ── WHAT THE SECOND PASS CHANGED, AND WHY ───────────────────────────────────
//
// The first version was three grey boxes with an emoji each, and Simone was
// right about it: it was correct and it was drab. Three things changed, and
// each is a rule rather than a decoration.
//
//   THE SESSION IS A TRACK. The three rows hang off one line with a node at
//   each row, and the line fills in behind you as the work happens. A
//   session in any sport is an order you go through, not three unrelated
//   boxes, and the one shape on the card now says so. It is the same grammar
//   the season above it uses: filled means behind you, outlined means ahead.
//
//   THE MARKS ARE DRAWN HERE, IN THE ROW'S OWN COLOUR. Seven emoji out of a
//   system font are seven different hands: a brain, a stadium and a
//   stopwatch have nothing in common except that somebody else drew them.
//   These are two-stroke marks in the accent of the row they belong to, and
//   they sit inside the node, so the colour, the shape and the state are one
//   object instead of three.
//
//   THE WEEK IS A PICTURE AND A SENTENCE. Seven bars, one per day, rest days
//   included as gaps, which is what a training diary has looked like since
//   long before any of this. The sentence underneath carries every number
//   the bars carry, so the picture is never the only copy: it is aria-hidden
//   and a reader being read to loses nothing.
import { L as tr } from "./lang"
import { useEffect } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { sayMinutes } from "./trainingLog"
import { markSeen } from "./todayPick"
import { textSafe } from "./PlayCard"
import { ModuleMotif } from "./moduleMotif"
import { chapterColor } from "./skillChapters"

// THE DONE STATE WAS A TICK AND A TINT, AND NOTHING ELSE. Both are colour and
// shape: a reader using a screen reader was told the row's role, its title and
// its line, and never that the work behind it had already happened, so the
// card read as a list of three things still to do all day. The glyph stays
// aria-hidden, as it should be, and the state is said in words here.
const SAID_NOT_SEEN = {
  position: "absolute", width: 1, height: 1, margin: -1, padding: 0,
  overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0,
}

// ── the marks ───────────────────────────────────────────────────────────────
// One hand, seven shapes, drawn on a 24 grid and stroked rather than filled
// so they hold their weight next to the mono type. Each one has to survive at
// 15px on a phone, which is why none of them has an interior detail: a
// bookmark, a bolt, a turning arrow, a target, a stopwatch, a pennant and a
// speech mark are all legible as silhouettes.
function Mark({ name, size = 15 }) {
  const common = {
    width: size, height: size, viewBox: "0 0 24 24", fill: "none",
    stroke: "currentColor", strokeWidth: 2,
    strokeLinecap: "round", strokeLinejoin: "round",
    "aria-hidden": "true", focusable: "false", style: { display: "block" },
  }
  switch (name) {
    case "book":     // a bookmark: the chapter you are in, or going back into
      return <svg {...common}><path d="M6 3h12v18l-6-5-6 5z" /></svg>
    case "bolt":     // a run: the chapter trained rather than read
      return <svg {...common}><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></svg>
    case "again":    // a skill come round again
      return <svg {...common}>
        <path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20 3v4h-4" />
      </svg>
    case "target":   // the thinnest skill in the chapter
      return <svg {...common}>
        <circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" />
      </svg>
    case "clock":    // a time of your own to beat
      return <svg {...common}>
        <circle cx="12" cy="13" r="8" /><path d="M12 9v4l3 2" /><path d="M9 2h6" />
      </svg>
    case "pennant":  // the fixture
      return <svg {...common}>
        <path d="M6 21V4" /><path d="M6 5h12l-3 4 3 4H6" />
      </svg>
    case "belief":   // something you said, waiting to be settled
      return <svg {...common}>
        <path d="M20 14a3 3 0 0 1-3 3H9l-5 4V6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3z" />
      </svg>
    default:
      return <svg {...common}><circle cx="12" cy="12" r="7" /></svg>
  }
}

// A tick, drawn rather than typed, so a finished row carries the same hand as
// an unfinished one. The character ✓ is a different weight in every font the
// page might fall back to, and next to these strokes it looked pasted on.
function Tick({ size = 15, draw = false }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={2.6} strokeLinecap="round"
      strokeLinejoin="round" aria-hidden="true" focusable="false"
      style={{ display: "block" }}>
      {/* Drawn rather than faded in, and only the first time this row is seen
          finished: a stroke that completes is the one piece of movement on
          this card, and it is the one that means something. */}
      <motion.path d="M4 13l5 5L20 6"
        initial={draw ? { pathLength: 0 } : false}
        animate={draw ? { pathLength: 1 } : false}
        transition={{ duration: 0.45, ease: "easeOut" }} />
    </svg>
  )
}

// ── the week, as a week of training looks ───────────────────────────────────
// Seven bars, Monday-agnostic: the last one is today. Height is the day's
// minutes against the biggest day of the two weeks it is drawn beside, so
// this week and the one before it are on the same scale and can be compared
// by eye, which is the whole reason the second row exists.
//
// A day with work but under a banked minute still gets a stub, because a day
// that happened must not look like a rest day. A rest day is a flat tick on
// the baseline: present, and plainly nothing. Nothing here is red, nothing is
// a target line, and there is no average drawn across it.
const DAY_LETTER_EN = ["S", "M", "T", "W", "T", "F", "S"]
const DAY_LETTER_IT = ["D", "L", "M", "M", "G", "V", "S"]
// A SHEET IS NOT ALWAYS THREE, which is why nothing on this card ever says
// a number in words any more. It is three when the record has three things
// worth asking for and on somebody's first day it is often one, so the card
// used to count itself in a sentence ("Three things, in the order of a
// session") and get it wrong whenever the sheet was short. The count is a
// figure beside the date now, read off the sheet: 1 of 3.

// The week strip's geometry, in one place because the foot draws the same
// seven columns at two thirds of it.
const BAR_W = 9, BAR_GAP = 4

// ── Foot ────────────────────────────────────────────────────────────────
// One comparison under the week: a label in the readout's small caps and
// the value under it, with last week's bars, when there are any, standing
// to the left of both. The bars live INSIDE the fact they measure rather
// than beside the sentence, which is the only arrangement in which they
// cannot be stranded: there is no line for them to break away from.
//
// The value is nowrap on purpose. "1 session · 26 min" is one fact and a
// break inside it opens a line with a middle dot, which is how the foot
// read before.
//
// THE BARS ARE ON THE LABEL'S LINE, NOT IN A SLOT TO THE LEFT OF BOTH.
// MEASURED at 320, the narrowest width the project supports: the card
// gives this foot 216px, the value needs 160 and the longest label 136, so
// a left slot 87px wide plus its gap left the value 121 and it spilled 39
// past its own box, painting over the card's edge. Nothing clipped it, so
// no probe saw it; ux/offclip.mjs reports that shape as SPILL now. On the
// label's line the bars are drawn at two thirds and sit at the far end:
// 136 + 8 + 60 is 204 of the 216, the value gets the whole width, and the
// row without bars still starts on the same left edge as the row with
// them, which is the thing the slot was for.
function Foot({ label, value, bars, ink2 }) {
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: ".5rem",
                    fontFamily: "'DM Mono',monospace", fontSize:"max(12.4px, .78rem)",
                    fontWeight: 700, letterSpacing: ".1em",
                    textTransform: "uppercase", color: ink2, lineHeight: 1.3 }}>
        <span style={{ minWidth: 0 }}>{label}</span>
        {/* BESIDE THE WORDS, NOT AT THE FAR END OF THE LINE. Pushed right
            with `margin-left: auto` the bars sat 90px clear of the label
            at 430 with nothing between, which reads as a stray mark again
            rather than as last week drawn beside the words "the week
            before". */}
        {bars ? <span style={{ flexShrink: 0, display: "flex",
                               alignItems: "flex-end" }}>{bars}</span> : null}
      </div>
      <div style={{ fontFamily: "'DM Mono',monospace", fontSize: ".92rem",
                    fontWeight: 800, color: ink2, lineHeight: 1.35,
                    whiteSpace: "nowrap" }}>
        {value}
      </div>
    </div>
  )
}

function Bars({ rows, max, col, rest, todayCol, letters = false, ink, small = false }) {
  // THE LETTERS WERE 8.5px AND THE PROJECT'S FLOOR FOR TEXT INSIDE A FIGURE
  // IS 11.5 (ux/allslides.mjs, measured after the viewBox scaling, which is
  // 1:1 here because this svg is drawn at its own width). Seven letters that
  // cannot be read are not a legend, and the comment below about not dimming
  // them was answering the same question one step too late. The column is 13
  // pixels wide with the gap, a mono glyph at 11.5 is about 7, so the room
  // was always there: only the foot had to grow with them.
  // `small` is the foot's copy of last week, drawn at two thirds so it
  // fits on the label's line beside the words it belongs to.
  const H = small ? 19 : 28, W = small ? 6 : BAR_W, GAP = small ? 3 : BAR_GAP
  const BASE = 2, FOOT = letters ? 15 : 0
  const top = Math.max(max, 1)
  const w = rows.length * W + (rows.length - 1) * GAP
  return (
    <svg width={w} height={H + FOOT} viewBox={`0 0 ${w} ${H + FOOT}`}
      aria-hidden="true" focusable="false" style={{ display: "block" }}>
      {/* THE FLOOR THE BARS STAND ON. Without it seven bars of which four are
          rest days read as a dashed line rather than as a week: the rule is
          what makes a gap mean nothing-happened instead of nothing-drawn. */}
      <rect x="0" y={H - BASE} width={w} height={BASE} rx={1} fill={rest} />
      {rows.map((r, i) => {
        const worked = r.min > 0 || r.slides > 0 || r.reps > 0 || r.qs > 0 || r.fix > 0
        if (!worked) return null
        // A day with work but under a banked minute still gets a stub: a day
        // that happened must not look like a rest day.
        const h = Math.max(5, Math.round((r.min / top) * (H - BASE - 2)))
        const last = i === rows.length - 1
        return (
          <rect key={r.key || i} x={i * (W + GAP)} y={H - BASE - h}
            width={W} height={h + BASE} rx={Math.min(3, (h + BASE) / 2)}
            fill={last && todayCol ? todayCol : col} />
        )
      })}
      {/* THE DAY EACH BAR IS, because seven bars with no days under them are
          a shape and not a week: a reader cannot tell which gap was Sunday.
          The letter comes from the date on the row, so it is right whatever
          day the week is read on, and today's is the only one in full
          strength: the bar's colour is the shorthand, the letter is the
          information. */}
      {letters && rows.map((r, i) => {
        const d = r.key ? new Date(`${r.key}T12:00:00`) : null
        const L = d && !Number.isNaN(d.getTime()) ? tr(DAY_LETTER_EN, DAY_LETTER_IT)[d.getDay()] : ""
        const last = i === rows.length - 1
        return (
          <text key={`l${r.key || i}`} x={i * (W + GAP) + W / 2} y={H + FOOT - 1}
            // NO OPACITY, for the same reason the line under the strip lost
            // its own: a letter at eight pixels dimmed to a half is not a
            // quieter letter, it is an unreadable one. Today is picked out
            // by weight and by the colour the bar above it already wears.
            textAnchor="middle" fontSize="11.5" fontFamily="'DM Mono',monospace"
            fontWeight={last ? 800 : 500} fill={last && todayCol ? todayCol : ink}>
            {L}
          </text>
        )
      })}
    </svg>
  )
}

export default function Today({ sheet, dark, week, day, onGo, onFresh, flush = false, stretch = false }) {
  const reduce = useReducedMotion()
  // WRITTEN DOWN AFTER IT HAS BEEN DRAWN, not when the record was read. The
  // sheet marks a finished row `fresh` until the card has actually shown it,
  // so this is the one place that can honestly say it has been seen. It runs
  // after paint, so the tick draws first and is marked second; if the reader
  // closes the tab in between, they get the moment once more, which is the
  // harmless side of the two.
  const freshIds = (sheet && sheet.items ? sheet.items : [])
    .filter(r => r.fresh)
    .map(r => `${r.kind}:${r.n ?? r.skill ?? r.id ?? ""}`)
  const freshKey = freshIds.join("|")
  useEffect(() => {
    if (!freshKey) return
    const t = setTimeout(() => { try { markSeen(freshKey.split("|")) } catch {} }, 1200)
    return () => clearTimeout(t)
  }, [freshKey])

  if (!sheet || !sheet.items || !sheet.items.length) return null
  const ink   = dark ? "#e8e0d4" : "#1a1814"
  const ink2  = dark ? "#9e9080" : "#4a4540"
  const bdr   = dark ? "#2a2620" : "#ddd5c8"
  const card  = dark ? "#1a1714" : "#fffdf9"
  const warm  = dark ? "#d4703a" : "#c8602a"
  const sage  = dark ? "#5fa98a" : "#2d5a4e"
  const sand  = dark ? "#c9a227" : "#8a6f30"
  // THE SAME THREE HUES AS A SURFACE THAT CAN CARRY WHITE TYPE. The hues
  // above are tuned to be read AS text on this page, and in the dark theme
  // they are lightened to stay legible there, which makes both of them far
  // too pale to put white on: white on the dark theme's sage measures 2.3:1.
  // These are the project's own filled versions of the three (warmF, sageF,
  // sandF in every module palette), and they are the same in both themes
  // because a filled button is the same object on either paper.
  const FILL = { [warm]: "#ab5224", [sage]: "#2d5a4e", [sand]: "#816930" }
  const fill = c => FILL[c] || c

  const all = sheet.done === sheet.items.length

  // A finished sheet is allowed to look finished. Not a badge and not a burst
  // of confetti: the card's own edge takes the colour the track has just
  // filled with, which is the quietest way a page can say so and the only one
  // that is still true tomorrow.
  const edge = all ? (dark ? "#2f4f45" : "#bcd3c7") : bdr

  return (
    <section aria-label={tr("Today’s session", "La sessione di oggi")} role={flush ? "group" : undefined}
      // `flush` drops the frame: the season and this are drawn inside one
      // card on the home page, so that the long view and today read as one
      // object rather than as two boxes arguing about the same chapter.
      style={flush
        ? { width: "100%", minWidth: 0, textAlign: "left" }
        // MARGIN ZERO: this is a card in the hero's column now, and the
        // column's own gap spaces it. Its 1.3rem top margin was left over
        // from the days when it stood on its own under the fold.
        // NO WIDTH CAP OF ITS OWN. 560 was right for the narrow column of
        // the old hero; in the training ground the card has a column sized
        // for it beside the training card, and a cap left a gap between the
        // two that read as a misalignment. The column decides now.
        : { margin: 0, width: "100%", minWidth: 0,
            background: card, border: `1px solid ${edge}`, borderRadius: 16,
            padding: "1.1rem 1.2rem", textAlign: "left",
            // STRETCH: beside a taller card in the training ground's top
            // row, the card takes the row's height and its rows share it,
            // each with its button at the foot, so a one-item day is a full
            // card and not a short one over a band of empty white.
            ...(stretch ? { height: "100%", boxSizing: "border-box",
                            display: "flex", flexDirection: "column" } : {}) }}>

      {/* ── THE HEAD: TWO LINES, AND THE SECOND ONE IS THE DAY'S NAME ─────
          It was four: a mono "TODAY · SATURDAY 28 NOVEMBER", a chip saying
          what kind of day it is, a count at the other end, and then a
          sentence. Simone: «il modo in cui presenti queste scritte, e anche
          la loro posizione, colore ... ma poi la scritta "Three things, in
          order. Your record asked for every one" non serve a niente, non
          dice nulla».
          He is right that it said nothing: a reader looking at three
          numbered rows can see that there are three of them and that they
          are in an order, and "your record asked for them" is the claim the
          whole page makes everywhere else. So the sentence is gone and the
          count moves into the line above, where it is a fact beside the
          date rather than a paragraph of its own.
          WHAT TAKES ITS PLACE IS THE NAME OF THE DAY, which was a small
          chip and is now the card's heading, in the kind's own colour:
          match day, new ground, sharpening. It is the one thing on this
          card that changes from one day to the next in a way a reader
          notices, and it tells an athlete what they are walking into before
          they read a single row. */}
      {/* .79rem AND NOT .74. The project holds its prose to 12.4px, which is
          what ux/allslides.mjs has measured on every slide for months, and
          every small bar on this card was under it: the date at 11.8, the
          roles at 11.5, the tile labels at 10.6. The card a reader opens the
          app on was the only place in the app below its own floor. */}
      <div style={{ fontFamily: "'DM Mono',monospace", fontSize:"max(12.4px, .79rem)",
                    fontWeight: 800, letterSpacing: ".14em",
                    textTransform: "uppercase", color: ink2,
                    marginBottom: ".15rem" }}>
        {tr("Today", "Oggi")}{day ? <span style={{ fontWeight: 600, letterSpacing: ".08em" }}>{" \u00b7 "}{day}</span> : null}
      </div>
      {/* THE COUNT BELONGS WITH THE DAY'S NAME, NOT WITH THE DATE. Pushed to
          the far end of the date line it was the first thing to be pushed off
          it: at 320 "TODAY \u00b7 SATURDAY 28 NOVEMBER" takes two lines and the
          count ended up alone on a third, floating against the right edge
          with nothing beside it. Beside the name it reads as what it is, how
          much of today is behind you, and the name is short enough that the
          pair fits on one line at every width.
          A COLOUR PER KIND OF DAY: the fixture's sand, new ground in the
          chapter's warm, everything else in the working green. */}
      {(() => {
        const c = sheet.shape === tr("Match day", "Giorno di partita") ? sand
          : sheet.shape === tr("New ground", "Terreno nuovo") ? warm : sage
        return (
          <div style={{ display: "flex", alignItems: "baseline", gap: ".6rem",
                        margin: "0 0 .75rem" }}>
            <div style={{ fontFamily: "'Fraunces',serif", fontSize: "1.42rem",
                          fontWeight: 800, lineHeight: 1.15, letterSpacing: "-0.015em",
                          color: textSafe(c, dark), minWidth: 0 }}>
              {all ? tr("Session done", "Sessione finita") : (sheet.shape || tr("Today", "Oggi"))}
            </div>
            <span style={{ marginLeft: "auto", flexShrink: 0,
                           fontFamily: "'DM Mono',monospace", fontSize:"max(12.4px, .82rem)",
                           fontWeight: 800,
                           color: all ? textSafe(sage, dark) : ink2 }}>
              {sheet.done} {tr("of", "su")} {sheet.items.length}
            </span>
          </div>
        )
      })()}

      {/* THE TRACK IS A COLUMN OF ITS OWN, AND THAT WAS THE SECOND TRY. The
          first drew the line inside each row, which meant it crossed the
          row's own border and tint on its way to the next node: a line
          running over the cards rather than between them, and it looked like
          an artifact rather than a path. The nodes now stand outside the
          cards in a 30px column, the line lives only in that column, and the
          cards are untouched by it. It is the shape a training plan has had
          on paper for a century: the order down the left, the work beside
          it. */}
      <div style={{ display: "grid", gridTemplateColumns: "30px minmax(0,1fr)",
                    columnGap: ".7rem", rowGap: ".5rem",
                    // AUTO, NOT 1FR. 1fr rows in a grid of no fixed height
                    // are all as tall as the tallest one, so on a phone a row
                    // with one line of text carried an empty band above its
                    // button to match the row with two. Auto rows still share
                    // out any height the stretched card has to spare.
                    ...(stretch ? { flex: "1 1 auto", gridAutoRows: "auto" } : {}) }}>
        {sheet.items.map((it, i) => {
          // THE COLOUR IS THE SLOT, NOT THE POSITION, for the same reason the
          // role is: a one-row sheet holding the thing to go after was drawn
          // in the warm-up's green, because the colour was read off the index
          // of the filtered array. Exactly the bug the role had, in the one
          // place it was not looked for. Seen in a screenshot, not in a test.
          const slot = typeof it.slot === "number" ? it.slot : i
          const col = slot === 0 ? sage : slot === 1 ? warm : sand
          // The accent as a fill is right as it is; the same accent as 11px
          // uppercase type is not. textSafe walks it until it clears 4.5:1
          // and hands back the original when it already does.
          const colT = textSafe(col, dark)
          const last = i === sheet.items.length - 1
          const nodeCol = it.done ? sage : col
          // WHERE THE SESSION IS. The first row still to do wears a soft ring,
          // which is the "you are here" mark every training plan on paper has
          // and the one thing that tells a reader coming back mid-afternoon
          // where they stopped. A ring and not an animation: a card that
          // pulses at somebody all day is a notification, not a plan.
          const here = !it.done && sheet.items.findIndex(r => !r.done) === i
          return (
            <motion.div key={`${it.kind}-${i}`} style={{ display: "contents" }}
              initial={false}>
              {/* ── the track ──────────────────────────────────────────────
                  The line that joins the three rows into one session, and
                  nothing else lives in this column. It carries the state of
                  the row ABOVE it: the stretch already behind you is filled,
                  the rest is the ordinary border, so the path fills in as
                  the work happens. */}
              <div style={{ position: "relative", display: "flex",
                            justifyContent: "center", alignSelf: "stretch" }}>
                {!last && (
                  <span aria-hidden="true" style={{
                    position: "absolute", top: 32, bottom: "-.5rem",
                    left: "50%", marginLeft: -1, width: 2, borderRadius: 2,
                    background: it.done ? `${sage}66` : bdr }} />
                )}
                {/* The node. Filled when the work is behind you, outlined
                    when it is not, which is the same thing the season's
                    marks say one line further up the page. */}
                <motion.span aria-hidden="true"
                  initial={it.fresh && !reduce ? { scale: 0.82 } : false}
                  animate={it.fresh && !reduce ? { scale: 1 } : false}
                  transition={{ type: "spring", stiffness: 420, damping: 18 }}
                  style={{
                  position: "relative", zIndex: 1,
                  width: 30, height: 30, borderRadius: 999,
                  display: "grid", placeItems: "center",
                  background: it.done ? sage : card,
                  border: `2px solid ${it.done ? sage : (here ? nodeCol : `${nodeCol}99`)}`,
                  boxShadow: here ? `0 0 0 4px ${col}1f` : "none",
                  color: it.done ? (dark ? "#14110c" : "#fff") : col }}>
                  {it.done ? <Tick draw={!!it.fresh && !reduce} /> : <Mark name={it.mark} />}
                </motion.span>
              </div>

              <motion.div
                initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 * i }}
                style={{ position: "relative", borderRadius: 12, minWidth: 0,
                         // The row's own accent at a twentieth, with a
                         // hairline of it at a fifth. Enough that three rows
                         // read as three different things at a glance, far
                         // too little to compete with the type on them.
                         // A TWENTIETH OF THE ACCENT WAS INVISIBLE. "colori
                         // spenti" is exactly what 0d over paper looks like:
                         // three rows the same shade of nothing. Doubled, with
                         // the hairline doubled too, so the three slots of a
                         // session are three colours before a word is read.
                         background: it.done
                           ? (dark ? "rgba(95,169,138,0.11)" : "rgba(45,90,78,0.07)")
                           : `${col}1c`,
                         border: `1px solid ${it.done ? `${sage}3d` : `${col}4d`}`,
                         padding: ".6rem .75rem",
                         display: "flex", flexDirection: "column" }}>
                {it.done && (
                  <span style={SAID_NOT_SEEN}>
                    {tr("Done", "Fatto")}{it.result ? `, ${it.result}` : ""}.
                  </span>
                )}
                <div style={{ minWidth: 0, flex: "1 1 auto", display: "flex", flexDirection: "column" }}>
                {/* A DAY OF ONE THING, IN A ROW BUILT FOR TWO CARDS. Stretched
                    beside the training card, a single row is a tall tint with
                    its words at the top and its button at the foot and nothing
                    between. When that row opens a chapter, the space between
                    carries the chapter's own drawing, the band its card wears
                    in the catalogue, so the day's one job looks like the place
                    it sends you. */}
                {stretch && sheet.items.length === 1 && !it.done && it.go && it.go.n && (
                  <span aria-hidden="true" style={{ order: 1, position: "relative", display: "block",
                         flex: "1 1 auto", minHeight: 76, maxHeight: 170, margin: ".75rem 0 0",
                         borderRadius: 10, overflow: "hidden",
                         background: `linear-gradient(135deg, ${chapterColor(it.go.n)}c4 0%, ${chapterColor(it.go.n)} 70%)` }}>
                    <ModuleMotif n={it.go.n} tint="rgba(255,255,255,0.55)" fade={1}/>
                  </span>
                )}
                {/* ROLE AND DOSE ON ONE LINE. Which part of the session this
                    is, and how much of it there is, which is what a reader
                    scanning a sheet needs in order to decide what they have
                    time for. The role keeps its own colour even when the row
                    is done: the track says the state, the text says which of
                    the three this was, and turning all three the same green
                    threw that away at exactly the moment the card is most
                    worth reading back. */}
                <div style={{ display: "flex", alignItems: "baseline", gap: ".45rem",
                              flexWrap: "wrap", marginBottom: ".15rem" }}>
                  <span style={{ fontFamily: "'DM Mono',monospace", fontSize:"max(12.4px, .78rem)",
                                 fontWeight: 800, letterSpacing: ".12em",
                                 textTransform: "uppercase", color: colT }}>
                    {it.role}
                  </span>
                  {it.dose && !it.done && (
                    <span style={{ fontFamily: "'DM Mono',monospace", fontSize:"max(12.4px, .78rem)",
                                   fontWeight: 600, color: ink2 }}>
                      {it.dose}
                    </span>
                  )}
                </div>
                {/* THE ONE THING ON THE ROW A READER MUST SEE FROM ACROSS
                    THE PAGE. It was 1.14rem at weight 600, a size below the
                    paragraph above it and lighter than the role tag beside
                    it, so the three titles were the quietest type on a card
                    made of three titles. */}
                <div style={{ fontFamily: "'Fraunces',serif", fontSize: "1.3rem",
                              fontWeight: 700, color: ink, lineHeight: 1.25 }}>
                  {it.title}
                </div>
                {/* THE LINE IS AN INSTRUCTION, SO IT GOES WHEN THE WORK IS
                    DONE. "Three questions on it is enough to find out by how
                    much" is the right sentence until the three questions
                    have been answered, and after that it is a stale request
                    sitting above its own answer. A finished row is a title
                    and a result, which is what a finished row is on any
                    sheet, and the card gets shorter exactly when it has the
                    most on it. */}
                {!it.done && (
                  <div style={{ fontSize: "1.08rem", color: ink2, lineHeight: 1.5,
                                marginTop: ".2rem" }}>
                    {it.line}
                  </div>
                )}
                {/* A DONE ROW SHOWS WHAT IT PRODUCED WHERE THERE IS ONE. A
                    fixture has a scoreline and a time target has the time
                    that beat it; the rest say how much work went in. A tick
                    with nothing behind it is the weakest thing a card can
                    say. */}
                {it.done && it.result && (
                  <div style={{ fontFamily: "'DM Mono',monospace", fontSize: ".92rem",
                                fontWeight: 800, color: textSafe(sage, dark),
                                marginTop: ".3rem" }}>
                    {it.result}
                  </div>
                )}
                {/* FILLED, NOT OUTLINED. Three doors drawn as a tint at
                    8% with a hairline edge read as three more panels on a
                    card already made of panels: Simone, «ha colori spenti
                    ... tasti più colorati ma proprio questa più colorata».
                    The row's own accent carries them, so the three buttons
                    are also the three colours of the session, and white
                    type on the slot colour is the strongest contrast the
                    card has anywhere. */}
                {!it.done && it.go && (
                  <span aria-hidden="true" style={{ order: 2, display: "block", height: ".65rem", flexShrink: 0 }}/>
                )}
                {!it.done && it.go && (
                  <motion.button type="button" onClick={() => onGo?.(it.go)}
                    whileHover={{ y: -2, boxShadow: `0 8px 22px ${col}44` }}
                    whileTap={{ scale: 0.98 }}
                    style={{ order: 2, marginTop: "auto", alignSelf: "flex-start", background: fill(col),
                             border: "none", borderRadius: 13,
                             padding: ".6rem 1.1rem", color: "#fff", fontSize: "1.02rem",
                             // The house button: serif, sentence case. See cta.js.
                             fontFamily: "'Fraunces',serif", fontWeight: 700,
                             letterSpacing: "-.005em", lineHeight: 1.2,
                             boxShadow: `0 6px 16px ${col}38`,
                             cursor: "pointer", minHeight: 46 }}>
                    {it.go.label}
                  </motion.button>
                )}
                </div>
              </motion.div>
            </motion.div>
          )
        })}
      </div>

      {/* ── THE WEEK UNDER IT ────────────────────────────────────────────
          The diary, as a week of training looks. It is volume and not skill:
          minutes with a chapter on screen, slides worked, checks answered
          inside them, questions in practice. Every athlete in the world keeps
          this number and this app kept none of it until now.
          Shown only once there is something in it, because "0 min this week"
          is a reproach dressed as a statistic. */}
      {week && week.any && (
        <div style={{ marginTop: "1rem", paddingTop: ".9rem",
                      borderTop: `1px solid ${bdr}` }}>
          {/* ── THE WEEK, AS A STRIP AND NOT AS LOOSE TEXT ─────────────────
              It was seven bars, the words "this week" beside them, and then
              six facts as bare numbers with a word under each, floating on
              the card: Simone, «lo puoi presentare in modo un po' più carino
              di questo». Every piece of it is kept and nothing is added. The
              bars and the label are one line, the facts are tiles with a
              tint and a hairline so they read as a readout rather than as
              text that got loose, and the two sentences under them are one
              line of small print at the foot. */}
          <div style={{ display: "flex", alignItems: "flex-end", gap: ".7rem",
                        flexWrap: "wrap", marginBottom: ".6rem" }}>
            {week.days && week.days.length > 0 && (
              <Bars rows={week.days} max={week.scale} col={`${sage}cc`}
                    rest={bdr} todayCol={textSafe(warm, dark)} letters ink={ink2} />
            )}
            <span style={{ fontFamily: "'DM Mono',monospace", fontSize:"max(12.4px, .78rem)",
                           fontWeight: 800, letterSpacing: ".12em",
                           textTransform: "uppercase", color: ink2,
                           paddingBottom: ".15rem" }}>
              {tr("This week", "Questa settimana")}
            </span>
          </div>
          {/* THREE COLUMNS, UNTIL THERE IS NOT ROOM FOR THREE. A hard
              `repeat(3, 1fr)` gives 50px a tile at 320, and the labels are
              words: SESSIONS wants 59, ON SCREEN and QUESTIONS want 67, so
              all three were cut off with an ellipsis on the narrowest phone
              the project supports. A floor of 92px keeps three columns at
              390 and above, which is what the hard three was for, and drops
              to two where three cannot be read. The labels wrap rather than
              truncate: a tile is allowed to be two lines tall, it is not
              allowed to lie about what it counts. */}
          <div style={{ display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(104px, 1fr))",
                        gap: ".4rem" }}>
            {[["sessions", week.sessions, week.sessions === 1 ? tr("session", "sessione") : tr("sessions", "sessioni")],
              ["min", sayMinutes(week.min), tr("on screen", "sullo schermo")],
              ["slides", week.slides, tr("slides", "slide")],
              ["reps", week.reps, tr("checks", "verifiche")],
              ["qs", week.qs, tr("questions", "domande")],
              ["fix", week.fix, week.fix === 1 ? tr("fixture", "partita") : tr("fixtures", "partite")],
            ].filter(([, v]) => v).map(([k, v, label]) => (
              <div key={k} style={{ minWidth: 0, borderRadius: 10,
                                    padding: ".4rem .5rem .45rem",
                                    background: dark ? "rgba(255,255,255,0.04)"
                                                     : "rgba(26,24,20,0.028)",
                                    border: `1px solid ${bdr}` }}>
                <div style={{ fontFamily: "'DM Mono',monospace", fontSize: "1.06rem",
                              fontWeight: 800, color: textSafe(sage, dark), lineHeight: 1.15 }}>
                  {v}
                </div>
                <div style={{ fontFamily: "'DM Mono',monospace", fontSize:"max(12.4px, .78rem)",
                              fontWeight: 700, letterSpacing: ".06em",
                              textTransform: "uppercase", color: ink2,
                              lineHeight: 1.25, marginTop: ".12rem" }}>
                  {label}
                </div>
              </div>
            ))}
          </div>
          {/* THE TWO COMPARISONS, AS TWO FACTS AND NOT AS ONE SENTENCE.
              They were glued with a comma and read, in full: "usually
              about 18 min a session, the week before, 1 session and 26
              min". Three commas in a row, two of which do different jobs,
              and at 430 it ran to three lines, so "one line of small
              print" was not what it was. Last week's bars sat beside the
              whole run-on with nothing saying which half they belonged to.

              Each comparison is a label and a value now, the same readout
              language as the tiles above and a size quieter, so the foot is
              plainly the footnote to the week and not a second week. Last
              week's bars sit INSIDE the cell they measure, which is also
              the only arrangement in which they cannot be stranded: there
              is no line for them to break away from. Nothing was added and
              nothing was dropped. */}
          {(week.usual > 0 || week.prev) && (
            // ONE FACT A ROW, NOT TWO TO A ROW. Side by side, each cell got
            // about 160px at 430 and last week's value broke after "1
            // session", which left a middle dot opening the second line and
            // the bars hanging above it. Full width, the label fits on its
            // line and the value fits on its own at 320 as well, and the
            // foot is two lines instead of four.
            <div style={{ display: "flex", flexDirection: "column", gap: ".4rem",
                          marginTop: ".65rem" }}>
              {week.usual > 0 && (
                <Foot label={tr("Usual session", "Sessione tipica")} ink2={ink2} value={tr(`about ${week.usual} min`, `circa ${week.usual} min`)} />
              )}
              {week.prev && (
                <Foot label={tr("The week before", "La settimana prima")} ink2={ink2}
                      bars={week.prev.days && week.prev.days.length > 0
                        ? <Bars rows={week.prev.days} max={week.scale} col={bdr} rest={bdr} small />
                        : null}
                      value={`${week.prev.sessions} ${week.prev.sessions === 1 ? tr("session", "sessione") : tr("sessions", "sessioni")}${sayMinutes(week.prev.min) ? ` \u00b7 ${sayMinutes(week.prev.min)}` : ""}`} />
              )}
            </div>
          )}
        </div>
      )}

      {/* ONLY WHEN THERE IS ANOTHER THREE TO GIVE. The pickers are
          deterministic, so a sheet whose subjects are the only ones the
          record can offer would hand back the same rows: todayPick works out
          whether a fresh deal holds anything at all, and the button is not
          drawn when it does not. A button that does nothing is worse than no
          button, because the reader presses it twice and then stops
          believing the card. */}
      {all && sheet.more && onFresh && (
        <motion.button type="button" onClick={onFresh}
          whileHover={{ y: -1 }} whileTap={{ scale: 0.98 }}
          style={{ marginTop: ".9rem", background: "none",
                   border: `1.5px solid ${bdr}`, borderRadius: 13,
                   padding: ".55rem 1.1rem", color: ink2, fontSize: "1rem",
                   fontFamily: "'Fraunces',serif", fontWeight: 700,
                   cursor: "pointer", minHeight: 44 }}>
          {tr("Another three →", "Altre tre →")}
        </motion.button>
      )}
    </section>
  )
}
