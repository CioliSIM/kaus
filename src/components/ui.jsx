// ui.jsx — THE CONTROLS, IN ONE PLACE.
//
// Why this file exists.
//
// The app had one good button and twenty hand-written ones. BackPill.jsx was
// written for exactly this reason and solved exactly one control: everything
// else was a <button> with a border and a colour, typed out again in each
// screen, so a screen read as a list of names in boxes rather than as a set
// of things you can press. A reader scanning it gets no signal about which
// of twenty rectangles matters, because they all weigh the same.
//
// What a control here has that a bare bordered box does not:
//
//   DEPTH. A press-able thing sits on the page: a gradient from its own hue
//   into the paper, a soft shadow below it in that hue, and a hairline that
//   is a tint of the hue rather than grey. Pressing it moves it.
//   WEIGHT, ON PURPOSE. `solid` is the one thing to do next. `soft` is a
//   real option. `ghost` is a way back or a way out. Three weights, never
//   four, so the eye can rank a screen in one pass.
//   THE SAME MOTION EVERYWHERE. Lift on hover, settle on press, one spring.
//
// Everything is driven by a hue, so a control carries the meaning of the
// thing it belongs to: the warm orange for action, the sage for what is
// going well, the clay for what is wrong, the tier colour for a chapter.
import { L } from "./lang"
import { useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { tierForRating, TIERS, rankForPoints, RANKS } from "./useSkillRating"
import { textSafe } from "./PlayCard"
import { whiteOn } from "./textSafe"

export const PAL = {
  warm:   "#c8602a",   // action
  sage:   "#2d5a4e",   // strength
  clay:   "#b4452a",   // a belief that is costing you
  sand:   "#a8893e",   // thin evidence
  ink:    "#1a1814",
  ink2:   "#6b6253",
  // ink3 NEVER CLEARED THE BAR, ON ANY SURFACE. Measured: #9a9183 reads
  // 2.83:1 against the bare paper, which is under the 4.5 body type needs
  // and under the 3 even large type needs. It is the colour of the counts
  // and captions all over the skills page, so a dozen lines there were
  // below the floor and had been since the ramp was written. The audit
  // could not see it until the probe learned to composite a gradient's
  // stops, because almost every one of those lines sits on a tinted card.
  // Walked down until it clears on the paper AND on the washes it is
  // actually read on: 4.9:1 on the paper, 4.6 on a 12% accent card. It is
  // still the quietest of the three inks, and quiet is a matter of size
  // and weight rather than of being too pale to read.
  ink3:   "#776e5e",
  line:   "#e4dccd",
  line2:  "#ece5d8",
  paper:  "#faf7f2",
  card:   "#fffdf9",
}
export const MONO  = { fontFamily: "'DM Mono',monospace" }
export const SERIF = "'Fraunces',serif"

const SPRING = { type: "spring", stiffness: 420, damping: 30 }

// ── Btn ─────────────────────────────────────────────────────────────────
// weight: "solid" | "soft" | "ghost".  `wide` fills its column.
export function Btn({ children, onClick, hue = PAL.warm, weight = "soft",
                      wide, mono, size = "md", style, title, disabled }) {
  const pad = size === "sm" ? ".4rem .7rem" : size === "lg" ? ".8rem 1.1rem" : ".58rem .9rem"
  // "sm" was .76rem, twelve pixels on a phone, on buttons the reader is
  // being invited to press. A button is never the smallest thing on its own
  // card.
  const fs  = size === "sm" ? ".88rem" : size === "lg" ? "1.08rem" : ".95rem"
  // WHITE ON THE ACTION COLOUR WAS NEVER DARK ENOUGH, AND THE GRADIENT MADE
  // IT WORSE. Measured on the warm accent at this button's own 15.2px:
  // white read 4.07:1 on the first stop and 3.00:1 on the second, because
  // `${hue}cc` is the hue at 80% over near-white paper. Both ends are under
  // the 4.5 this size needs, on the component that carries the one thing to
  // do next on most screens in the app. The gradient stays, and so does its
  // direction (deeper at the top left, lighter towards the bottom right);
  // both stops are now walked down until white clears, which on the warm
  // accent is #a24e22 into #bc5a28, 5.75:1 into 4.53:1. A hue that already
  // carries white, like the sage, is handed back untouched.
  //
  // The soft weight had the same problem the other way round: the hue AS
  // text, on its own 10% tint, measured 3.59:1. textSafe is the project's
  // answer to exactly that and this is the last button that was not using
  // it.
  const solidTop = whiteOn(hue, 5.6)
  const solidBot = whiteOn(hue)
  const base = {
    solid: {
      background: `linear-gradient(135deg, ${solidTop}, ${solidBot})`,
      border: `1px solid ${solidBot}`, color: "#fff",
      boxShadow: `0 8px 24px ${hue}4d, inset 0 1px 0 #ffffff38`,
    },
    soft: {
      background: `linear-gradient(160deg, ${hue}1a, ${PAL.card} 72%)`,
      border: `1.5px solid ${hue}4d`, color: textSafe(hue),
      boxShadow: `0 4px 14px ${hue}1f, inset 0 1px 0 #ffffffcc`,
    },
    ghost: {
      background: `linear-gradient(160deg, #ffffff, ${PAL.paper})`,
      border: `1.5px solid ${PAL.line}`, color: PAL.ink2,
      boxShadow: "0 2px 8px #1a181410, inset 0 1px 0 #ffffffcc",
    },
  }[weight]
  return (
    <motion.button type="button" onClick={onClick} title={title} disabled={disabled}
      whileHover={disabled ? undefined : { y: -2, boxShadow: weight === "solid"
        ? `0 14px 32px ${hue}66, inset 0 1px 0 #ffffff38`
        : `0 10px 24px ${hue}2e, inset 0 1px 0 #ffffffcc` }}
      whileTap={disabled ? undefined : { y: 0, scale: 0.98 }}
      transition={SPRING}
      // A FLOOR UNDER THE HEIGHT, NOT ONLY UNDER THE TYPE. Measured on the
      // home page, "See the case" came out 35px tall and "See them on the
      // map" 40px: both under what a thumb reliably hits, on controls that
      // are the only way into two of this app's screens. The padding still
      // decides the look; this only stops a short label from making the
      // target smaller than a finger.
      style={{ ...base, borderRadius: 12, padding: pad, cursor: disabled ? "default" : "pointer",
        minHeight: size === "sm" ? 38 : size === "lg" ? 50 : 44,
        width: wide ? "100%" : undefined, opacity: disabled ? .55 : 1,
        fontFamily: mono ? "'DM Mono',monospace" : SERIF, fontSize: fs,
        letterSpacing: mono ? ".04em" : 0, lineHeight: 1.25,
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        gap: ".45rem", textAlign: "center", ...style }}>
      {children}
    </motion.button>
  )
}

// ── Back ────────────────────────────────────────────────────────────────
// The way out, with the nudging arrow BackPill established. It names where
// it goes, because a control that says "chapters" and lands on the home is
// a control that lies.
export function Back({ onClick, children = "Home", hue = PAL.warm }) {
  return (
    <motion.button type="button" onClick={onClick}
      whileHover={{ x: -3, boxShadow: `0 10px 24px ${hue}3d` }}
      whileTap={{ scale: 0.97 }} transition={SPRING}
      style={{ background: `linear-gradient(160deg, ${hue}1c, ${PAL.card} 75%)`,
        border: `1.5px solid ${hue}5c`, borderRadius: 999,
        // 35px tall, and on the map it is the only way back.
        // MEASURED IN PIXELS, not deduced: the warm accent printed on the
        // pill's own near-white fill came out 4.00:1 at this 13.8px, read
        // off a screenshot of the skills header rather than off a
        // stylesheet. It is the only way back on that screen.
        padding: ".45rem 1rem .45rem .8rem", minHeight: 44, color: textSafe(hue),
        ...MONO, fontSize:"max(12.4px, .86rem)", fontWeight: 700, letterSpacing: ".11em",
        textTransform: "uppercase", cursor: "pointer",
        display: "inline-flex", alignItems: "center", gap: ".5rem",
        boxShadow: `0 4px 14px ${hue}1f, inset 0 1px 0 #ffffffcc` }}>
      <motion.span aria-hidden="true" animate={{ x: [0, -4, 0] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
        style={{ display: "inline-block", fontSize: "1rem" }}>←</motion.span>
      {children}
    </motion.button>
  )
}

// ── Card ────────────────────────────────────────────────────────────────
// A surface that is lit: a wash of its hue at the top left falling into the
// paper, a hairline, and a shadow underneath. `flat` drops the shadow for a
// card that sits inside another one.
export function Card({ children, hue, flat, pad = "1rem", style, ...rest }) {
  const h = hue || PAL.line
  return (
    <div {...rest} style={{
      // A CARD IS NOT A HOLE. `${hue}14` is the hue at eight per cent, so a
      // hued card's gradient STARTED almost completely transparent and only
      // reached an opaque card colour at 62%. Over the paper that reads as
      // the wash it was meant to be, and the fault is invisible. Over
      // anything else it is not: the chapter panel on Your mind is this card
      // laid over the radar on a phone, and measured at 390 the figure, its
      // labels and the heading above all read straight through the panel, so
      // the selected chapter arrived superimposed on the drawing of it.
      // The wash now sits ON the card colour instead of instead of it. The
      // paper is #faf7f2 and the card #fffdf9, five points apart, so nothing
      // standing on the paper changes in any way a reader could see.
      background: hue ? `linear-gradient(158deg, ${hue}14, ${PAL.card} 62%), ${PAL.card}`
                      : `linear-gradient(158deg, #ffffff, ${PAL.card} 70%), ${PAL.card}`,
      border: `1px solid ${hue ? h + "3d" : PAL.line}`, borderRadius: 16, padding: pad,
      boxShadow: flat ? "none" : `0 10px 30px ${hue ? h + "1a" : "#1a181410"}`,
      ...style }}>{children}</div>
  )
}

// ── Chip ────────────────────────────────────────────────────────────────
// The hue is the chip's edge and its wash; as the WORD on it, at 13.1px,
// the warm accent measured 3.60:1 in a screenshot of the skills header.
// Only the word changes, and a solid chip carries its white on a fill walked
// down until white clears.
export function Chip({ children, hue = PAL.ink3, solid, style }) {
  return (
    <span style={{ ...MONO, fontSize:"max(12.4px, .82rem)", letterSpacing: ".1em",
      textTransform: "uppercase", fontWeight: 700, whiteSpace: "nowrap",
      // THE SOFT CHIP SAT UNDER THE BAR. textSafe guarantees the hue
      // against the PAPER; on its own 8% wash the same word measured 4.0 to
      // 4.3 at thirteen pixels, which is where every one of these is set.
      // The wash comes down and the border takes the colour instead.
      color: solid ? "#fff" : textSafe(hue), borderRadius: 999, padding: ".2rem .5rem",
      background: solid ? whiteOn(hue) : `${hue}0c`,
      border: `1px solid ${hue}${solid ? "" : "4d"}`, ...style }}>{children}</span>
  )
}

// ── Seg ─────────────────────────────────────────────────────────────────
// The view switch. The selected one is a raised chip that SLIDES, so the
// change of view is a movement you can follow rather than a repaint.
export function Seg({ views, v, set, hue = PAL.warm }) {
  return (
    <div style={{ display: "inline-flex", gap: 2, padding: 3, borderRadius: 12,
      background: `linear-gradient(160deg, ${PAL.line2}, ${PAL.paper})`,
      border: `1px solid ${PAL.line}`, boxShadow: "inset 0 1px 3px #1a181412" }}>
      {views.map(x => {
        const on = x === v
        return (
          <button key={x} type="button" onClick={() => set(x)}
            style={{ position: "relative", border: "none", background: "transparent",
              padding: ".34rem .72rem", borderRadius: 9, cursor: "pointer",
              ...MONO, fontSize:"max(12.4px, .88rem)", letterSpacing: ".09em",
              textTransform: "uppercase", fontWeight: on ? 700 : 500,
              color: on ? hue : PAL.ink2 }}>
            {on && (
              <motion.span layoutId="seg-thumb" transition={SPRING}
                style={{ position: "absolute", inset: 0, borderRadius: 9,
                  background: `linear-gradient(160deg, #ffffff, ${hue}0f)`,
                  border: `1px solid ${hue}3d`,
                  boxShadow: `0 3px 10px ${hue}26, inset 0 1px 0 #fff` }}/>
            )}
            <span style={{ position: "relative" }}>{x}</span>
          </button>
        )
      })}
    </div>
  )
}

// ── Meter ───────────────────────────────────────────────────────────────
// A length is the only thing on a screen that can be compared without
// reading. Every number that has a scale gets one.
export function Meter({ pct, hue, h = 5, track = "#efe8da" }) {
  return (
    <div style={{ height: h, borderRadius: h, background: track, overflow: "hidden",
                  boxShadow: "inset 0 1px 2px #1a181414" }}>
      <motion.div initial={false} animate={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
        transition={SPRING}
        style={{ height: "100%", borderRadius: h,
          background: `linear-gradient(90deg, ${hue}, ${hue}b0)` }}/>
    </div>
  )
}

// ── Delta ───────────────────────────────────────────────────────────────
// Movement, which is the one thing a bare score cannot show.
// The default carries the same 12.4px floor as every other small label on
// a phone: `size` is a prop, so a caller can still name its own, and the
// floor travels with whatever it names only if the caller writes one too.
export function Delta({ v, size = "max(12.4px, .84rem)" }) {
  // A DASH IN FRONT OF A NUMBER IS A MINUS SIGN. Nothing-moved used to be an
  // en dash, and in the evidence list, where the movement column sits to the
  // LEFT of the rating, every unmoved skill read "– 1041": a rating that can
  // genuinely fall, printed as if it had. A middle dot cannot be read as a
  // sign, and beside the ▲ and ▼ of its neighbours it still says the one
  // thing it has to say, which is that this one has not moved.
  if (!v) return <span aria-label="no change"
    style={{ ...MONO, fontSize: size, color: PAL.ink3 }}>&middot;</span>
  const up = v > 0
  return (
    <span style={{ ...MONO, fontSize: size, fontWeight: 700,
      color: up ? PAL.sage : PAL.clay }}>{up ? "▲" : "▼"}{Math.abs(v)}</span>
  )
}

// ── Fold ────────────────────────────────────────────────────────────────
// A LONG READ IS NOT A REASON TO SCROLL PAST IT.
//
// Three essays on the home ran to nearly three thousand pixels between the
// reader and the foot of the page, and a reader who wants the training
// ground has to travel all of it every visit. Folded, each one is a bar
// that says what it is and opens where it stands. Nothing is deleted and
// nothing moves: the only change is that the page no longer makes the
// decision for you.
export function Fold({ kicker, title, note, hue = PAL.warm, children, open: ctl, icon }) {
  const [openS, setOpenS] = useState(false)
  const open = ctl ?? openS
  return (
    <div style={{ marginBottom: "2rem" }}>
      <motion.button type="button" onClick={() => setOpenS(o => !o)}
        whileHover={{ y: -2, boxShadow: `0 12px 28px ${hue}2a` }}
        whileTap={{ y: 0, scale: .995 }}
        transition={SPRING}
        style={{ width: "100%", textAlign: "left", cursor: "pointer", position: "relative",
          display: "flex", alignItems: "center", gap: ".9rem", overflow: "hidden",
          borderRadius: 16, padding: "1rem 1.2rem 1rem 1.4rem",
          background: `linear-gradient(158deg, ${hue}14, ${PAL.card} 66%)`,
          border: `1px solid ${hue}3d`,
          boxShadow: `0 6px 20px ${hue}17, inset 0 1px 0 #ffffffcc` }}>
        <span style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 5,
          background: `linear-gradient(180deg, ${hue}, ${hue}55)` }}/>
        {icon && <span style={{ width: 42, height: 42, borderRadius: 13, flexShrink: 0,
          display: "grid", placeItems: "center", fontSize: "1.3rem",
          background: `${hue}1a`, border: `1px solid ${hue}3d` }}>{icon}</span>}
        <span style={{ flex: 1, minWidth: 0 }}>
          {kicker && <span style={{ ...MONO, fontSize:"max(12.4px, .84rem)", letterSpacing: ".16em",
            textTransform: "uppercase", color: hue, fontWeight: 800, display: "block" }}>{kicker}</span>}
          <span style={{ fontFamily: SERIF, fontSize: "1.5rem", color: PAL.ink,
            display: "block", lineHeight: 1.15, marginTop: ".1rem" }}>{title}</span>
          {note && <span style={{ fontSize: "1rem", color: PAL.ink2, display: "block",
            marginTop: ".3rem", lineHeight: 1.5 }}>{note}</span>}
        </span>
        <span style={{ ...MONO, fontSize: ".9rem", letterSpacing: ".1em", flexShrink: 0,
          textTransform: "uppercase", color: hue, fontWeight: 700,
          display: "inline-flex", alignItems: "center", gap: ".4rem" }}>
          {open ? "close" : "read"}
          <motion.span animate={{ rotate: open ? 180 : 0 }} transition={SPRING}
            style={{ display: "inline-block", fontSize: "1rem" }}>⌄</motion.span>
        </span>
      </motion.button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="body" initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: .28, ease: [.4, 0, .2, 1] }}
            style={{ overflow: "hidden" }}>
            <div style={{ paddingTop: "1.2rem" }}>{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ── what a rating means, as a length ────────────────────────────────────
// Every tier is a band, so "1241" on its own says nothing to a reader who
// does not carry the table in their head. How far through the band, and how
// far to the next one, is a bar.
export function bandOf(rating) {
  const t = tierForRating(rating)
  const next = TIERS.find(x => x.min > rating)
  const lo = t.min || 850
  const hi = next ? next.min : lo + 250
  return { t, next, pct: Math.max(4, Math.min(100, ((rating - lo) / (hi - lo)) * 100)) }
}

// ── AND THE SAME THING FOR THE ONE RATING THAT IS NOT A SKILL ───────────────
// There are two ladders in this app and they are not alternatives: TIERS are
// the belts of a SKILL (Untrained to Elite) and RANKS are what the reader IS
// overall (First Principles to Grandmaster). Both read the same Elo ruler on
// purpose. What had gone wrong is that three screens named the OVERALL rating
// with the skill ladder, so a reader at 1000 was "Novice" on the skills page
// and in the mind card, and "First Principles" in the training card on the
// same home page: one number, two names, forty pixels apart in one case.
//
// The rule, from here on: a skill or a chapter wears a tier, the reader wears
// a rank. This is bandOf for the second of those.
export function rankBandOf(rating) {
  const t = rankForPoints(rating)
  const next = RANKS.find(x => x.min > rating)
  const lo = t.min || 900
  const hi = next ? next.min : lo + 250
  return { t, next, pct: Math.max(4, Math.min(100, ((rating - lo) / (hi - lo)) * 100)) }
}

// ── THE RATING, AS A DIAL ───────────────────────────────────────────────
// "1165 Trained ▼48 this week 35 to Skilled" is four facts in a row of grey
// text. One dial says three of them at once: how far through the tier the
// arc has come, what the tier is called, and which way the week went.
export function Dial({ rating, band, delta, size = 76 }) {
  const R = (size - 10) / 2, C = 2 * Math.PI * R
  const pct = Math.max(0, Math.min(100, band.pct))
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      {/* The ring is decorative: the rating itself is printed as type in the
          middle of it, and the tier is named beside it, so a screen reader
          that announced this as an unnamed graphic would be reading the same
          number twice, once badly. */}
      <svg width={size} height={size} aria-hidden="true" focusable="false"
        style={{ display: "block", transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={R} fill="none" stroke="#efe8da" strokeWidth={6}/>
        <motion.circle cx={size / 2} cy={size / 2} r={R} fill="none" stroke={band.t.color}
          strokeWidth={6} strokeLinecap="round" strokeDasharray={C}
          initial={{ strokeDashoffset: C }}
          animate={{ strokeDashoffset: C - (C * pct) / 100 }}
          transition={{ duration: .9, ease: [.4, 0, .2, 1] }}/>
      </svg>
      {/* THE RING IS A FILL AND THE NUMBER INSIDE IT IS TYPE, and they were
          the same colour. Read off a screenshot of the skills header, the
          Novice tier's gold at 16px measured 3.32:1 on the paper inside its
          own ring: the one number on that screen that says where the reader
          stands. The ring keeps the tier colour exactly as it is. */}
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
        <span style={{ ...MONO, fontSize: size > 70 ? "1.22rem" : "1rem", fontWeight: 700,
          color: textSafe(band.t.color), lineHeight: 1 }}>{rating}</span>
      </div>
      {delta !== 0 && (
        <span style={{ position: "absolute", right: -4, bottom: -2, ...MONO, fontSize:"max(12.4px, .8rem)",
          fontWeight: 700, padding: ".08rem .3rem", borderRadius: 999,
          background: PAL.card, border: `1px solid ${delta > 0 ? PAL.sage : PAL.clay}55`,
          color: delta > 0 ? PAL.sage : PAL.clay }}>
          {delta > 0 ? "▲" : "▼"}{Math.abs(delta)}
        </span>
      )}
    </div>
  )
}


// ── The terms of a run ────────────────────────────────────────────────────────
// Sixteen questions, three lives and two hints are the same in every run in
// this project. Before this strip, each of the twenty-two chapters opened
// its practice door with its own sentence saying so, in twenty-two slightly
// different wordings, and half of them left the hints out while one called
// the lives hearts. A rule of a game is read once and then relied on, so it
// is set as a rule rather than as prose: the same chips, in the same order,
// in whatever colour the mode owns.
//
// The fourth one is not true of everybody. A run ends on the weakest skill
// it covers only for a reader the engine has rated, because that is the
// only reader who has a weakest skill, so it is shown to that reader and to
// nobody else. See pickBoss in chapterPool.js.
// ── THE TERMS OF THE OTHER HALF ─────────────────────────────────────────────
//
// THE PRACTICE DOOR OF EVERY CHAPTER SAYS WHAT A RUN IS, IN FIVE CHIPS, AND
// THE LEARN DOOR NEXT TO IT SAID NOTHING OF THE KIND. One door had rules and
// the other had a sentence, so the pair read as two tabs rather than as the
// two halves of a training week: the technical session, and the session where
// it counts. An athlete knows the difference between those two before walking
// into either, and knowing it is most of what makes the first one bearable.
//
// Three chips, and every one of them is true of all twenty-two chapters and
// was nowhere on the site:
//
//   NOTHING IS SCORED. This is the important one. Learn has no lives, no
//   rating step and no record of what the reader got wrong: useSkillRating
//   says so in its own words, "warm-up reps do not count toward a personal
//   record", and that rule has been right all along and invisible. A reader
//   who does not know it reads every check in a chapter as an exam.
//
//   THE PROBLEM BEFORE THE FORMULA. Not a new claim: it is the project's own
//   sentence on the home page, "here the formula comes last, first comes the
//   problem", and the chapters are built on it. It belongs on the door of the
//   half that keeps it.
//
//   STOP AND COME BACK. saveLearnPosition has been keeping the reader's place
//   mid-chapter for rounds and the only reader who found out was the one who
//   happened to leave and return. A session you can put down is a session
//   somebody starts on a Tuesday evening.
export function LearnTerms({ col = PAL.warm, colT, dark = false, style }) {
  const c = colT || col
  const terms = [L("nothing is scored", "nessun punteggio"), L("the problem before the formula", "il problema prima della formula"), L("stop and come back", "fermati e torna quando vuoi")]
  return (
    <div style={{ display:"flex", flexWrap:"wrap", gap:"0.3rem", ...style }}>
      {terms.map(t => (
        // NOT nowrap, WHICH THE RUN CHIPS NEXT DOOR CAN AFFORD AND THIS ONE
        // CANNOT. "3 lives" is three characters wider than its padding;
        // "the problem before the formula" measured 271px, and at a 320
        // viewport the door card has about 230 to give, so the chip pushed
        // the card out and the whole chapter page took a horizontal
        // scrollbar. Measured: scrollWidth 329 against a 320 window.
        // The phrase is the point, so the phrase stays and the pill wraps:
        // two lines inside a pill at the narrowest width this project
        // supports, one line everywhere else.
        <span key={t} style={{ ...MONO, fontSize:"max(12.4px, 0.82rem)", fontWeight:700,
          letterSpacing:"0.04em", color:c, background:`${col}16`,
          border:`1px solid ${col}3d`, borderRadius:14,
          padding:"0.2rem 0.5rem", maxWidth:"100%", textAlign:"center" }}>
          {t}
        </span>
      ))}
    </div>
  )
}

export function RunTerms({ col = PAL.sage, colT, dark = false, last = false, style }) {
  const c = colT || col
  const terms = [L("16 questions", "16 domande"), L("3 lives", "3 vite"), L("2 hints", "2 indizi")]
  // THE SHAPE OF THE RUN, BOTH ENDS OF IT. The fourth chip has said for
  // several rounds that a run ends on the weakest skill it asks about. It
  // now also opens on the strongest, which is the warm-up every session in
  // this app went without: see pickWarmUp in chapterPool.js. The two chips
  // share one condition because they share one cause, a reader the engine
  // has actually rated on something in front of them, and a door that
  // promised one end and not the other would be describing half a shape.
  // The opening is named first because it is what happens first.
  if (last) terms.push(L("opens on your strongest", "inizia dal tuo punto forte"), L("ends on your weakest", "finisce sul tuo punto debole"))
  return (
    /* 0.3rem and 0.5rem, measured rather than chosen: at 320 the practice
       door leaves its chips 204px, and "16 questions" beside "3 lives"
       came to 205.6, so the first row held one chip and the strip ran to
       three ragged rows. */
    <div style={{ display:"flex", flexWrap:"wrap", gap:"0.3rem", ...style }}>
      {terms.map(t => (
        <span key={t} style={{ ...MONO, fontSize:"max(12.4px, 0.82rem)", fontWeight:700,
          letterSpacing:"0.04em", color:c, background:`${col}16`,
          border:`1px solid ${col}3d`, borderRadius:999,
          padding:"0.2rem 0.5rem", whiteSpace:"nowrap" }}>
          {t}
        </span>
      ))}
    </div>
  )
}
