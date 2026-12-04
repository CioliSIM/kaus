// SkillsMap.jsx — THE MAP, ON ONE SCREEN.
//
// What this replaces, and why.
//
// The old skills page was a column: hero, growth curve, chapter bars, a
// paragraph, the shape, a paragraph, the ranked list, a paragraph, the
// beliefs, a paragraph about the beliefs. Everything it knows was in there
// and all of it was true, and reading it meant scrolling for a minute and a
// half through prose to find out what to do next. Nobody does that twice.
// A reader who opens a map wants to see where they are, see what they can
// press, press it, and get an answer in the same place they pressed.
//
// THE RULES THIS SCREEN SETS, and that the rest of the app will follow:
//
//   1. ONE SCREEN. The page is exactly the height of the window and never
//      scrolls. If something does not fit, it goes behind a control, not
//      below the fold.
//   2. CONTROLS, NOT PARAGRAPHS. Four views on a segmented switch, every
//      chapter a button, every skill a row you can press. The longest piece
//      of writing on screen is one line.
//   3. THE ANSWER APPEARS WHERE YOU PRESSED. Selecting a chapter fills the
//      panel beside the shape. Nothing navigates away, nothing grows the
//      page downward.
//   4. WHAT TO DO NEXT IS A BUTTON. The old page ended an essay with the
//      advice buried in it. Here the three things worth doing are three
//      buttons, always visible, each naming the real skill or chapter it
//      will open.
//   5. SCROLL ONLY INSIDE A PANEL, never the page, and only for a list that
//      is genuinely a list.
//
// Nothing here invents data: every number comes from the same store the old
// page read, and a chapter nobody has answered anything in draws nothing
// rather than a zero.
import { L, chName, catName, isIt, chapterItalian } from "./lang"
import { Fragment, useEffect, useMemo, useRef, useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { getAllSkills, getOverallRating, tierForRating, TIERS, overallFrom, speedOf } from "./useSkillRating"
// How long the clean answers took, and how to say a duration. The rating on
// this page answers "can you"; this answers "do you own it".
import { sayMs } from "./answerClock"
// The fixtures played, which is the one thing on this page that is a RESULT
// rather than a measurement. matches.js says why that distinction matters.
import { matchesFor, sayScore, sayWhen } from "./matches"
import { CHAPTERS, CHAPTER_ORDER, chapterOf } from "./skillChapters"
import { skillLabel } from "./skillLabel"
import { skillWorld } from "./skillWorld"
import BeliefShare from "./BeliefShare"
import { getLiveBeliefs } from "./useMisconceptions"
import { getMisconception, beliefExists, beliefsFailed, beliefSpine } from "./misconceptions"
import { useBeliefText } from "./useBeliefText"
import { worldFor } from "./beliefWorld"
import { CLAIM_IDS } from "./claims"
import { Btn, Back, Card, Chip, Meter, Delta, Dial, bandOf, rankBandOf, PAL, MONO, SERIF } from "./ui"
import { textSafe } from "./PlayCard"
import { whiteOn } from "./textSafe"
import { getProgress } from "./useProgress"
import { getRecommendation } from "./recommend"
import { startChapter } from "./startPick"
import { isSample, sampleOffered, loadSample, clearSample } from "./sample"

// "una volta, due volte" were words and every count after them a figure,
// so the list read "3 VOLTE" above "DUE VOLTE". Italian writes them out.
const IT_TIMES = { 3: "tre", 4: "quattro", 5: "cinque", 6: "sei", 7: "sette", 8: "otto", 9: "nove", 10: "dieci" }

const WEEK  = 7 * 24 * 3600 * 1000

// THE PRESENT IS KNOWN EXACTLY AND IS NOT RECONSTRUCTED. Everything below
// reads a capped, lossy history to answer "what was this a week ago", which
// is the only way to answer it. For a cutoff at or after the last answer the
// question is "what is it now", and that has a stored answer that already
// carries the decay since then. Rebuilding it from the history instead gave
// a different number, and the two were printed on one screen: the dial said
// 1064 while the eight-week line under it ended at 1079.
function ratingAt(skill, cutoff) {
  const h = skill.history
  // ONLY THE PRESENT, and the present means now, not "any time after the
  // last answer". The first version of this guard said `cutoff >= last
  // answer`, which also caught the week-ago reading of every skill left
  // alone for a week and quietly changed the weekly delta: a rating that
  // had decayed since the last answer would have reported its decay as
  // zero. The endpoint of a curve is the only reading that is genuinely
  // today, so that is the only one taken from the stored value.
  if (cutoff >= Date.now() - 1000) return skill.rating
  if (!h || !h.length) return skill.rating
  let v = null
  for (const p of h) {
    const t = typeof p.date === "number" ? p.date : Date.parse(p.date)
    if (Number.isFinite(t) && t <= cutoff) v = p.rating
  }
  const out = v === null ? h[0].rating : v
  // One malformed history entry used to return undefined from here, and a
  // single undefined turns the averaged header rating into NaN for every
  // chapter at once. The reading we already hold is always a safe floor.
  return Number.isFinite(out) ? out : skill.rating
}

// How many answers a skill had behind it at a moment. One history entry is
// pushed per answer, so counting the entries up to the cutoff is the
// attempt count as it stood then. A record with no history at all is one
// that predates history being kept, and its current count is the only
// honest answer available.
function attemptsAt(skill, cutoff) {
  const h = skill.history
  // Same rule as ratingAt, and it matters more here: the history is capped
  // at fifty points, so counting entries under-reports every skill answered
  // more often than that, and a "now" built that way weighs the average
  // differently from the one the dial shows.
  if (cutoff >= Date.now() - 1000) return skill.attempts || 0
  if (!Array.isArray(h) || !h.length) return skill.attempts || 0
  let n = 0
  for (const p of h) {
    const t = typeof p.date === "number" ? p.date : Date.parse(p.date)
    if (Number.isFinite(t) && t <= cutoff) n++
  }
  return n
}

// ── the model the whole screen reads ────────────────────────────────────
// `textReady` is the only argument, and it exists because this memo used to
// have an empty dependency list: everything it reads came out of
// localStorage, which does not change while the screen is open, so computing
// it once was right. Then the belief sentences moved into one file per
// chapter and started arriving AFTER the first render, and a memo that never
// runs again froze the beliefs list at the only moment it was guaranteed to
// be empty. Opening this screen directly showed "Nothing of yours is on
// file" to a reader with causes in it, for ever.
//
// It hid for a while because the test that covers this tab reached it by
// changing the hash on a page that was already open, which keeps every
// module in memory and makes the first render the ready one. A fresh load is
// the case that matters and the case that was broken.
function useMap(textReady) {
  return useMemo(() => {
    const sk = getAllSkills()
    const ids = Object.keys(sk)
    const overall = getOverallRating()
    const cutoff = Date.now() - WEEK
    // LAST WEEK'S FIGURE HAS TO BE THE SAME KIND OF NUMBER AS THIS WEEK'S.
    // It was a plain unweighted mean of the week-ago ratings, with no
    // evidence weighting and no prior, while `overall` is weighted and
    // carries a prior worth three skills. Subtracting one from the other
    // measures the difference between two formulas, not a week of work: an
    // account that had answered nothing in a fortnight was shown "down 48",
    // and the one promise this screen makes is that the number means
    // something. Both sides now go through overallFrom, so an unchanged
    // week is exactly zero.
    const weekAgo = ids.length
      ? overallFrom(ids.map(id => ({ rating: ratingAt(sk[id], cutoff),
                                     attempts: attemptsAt(sk[id], cutoff) })))
      : overall
    // one weighted mean per chapter, the same arithmetic the bars used
    const chapters = {}
    for (const id of ids) {
      const n = chapterOf(id); if (!n) continue
      const s = sk[id], w = Math.max(1, s.attempts || 0)
      const c = chapters[n] || (chapters[n] = { n, sum: 0, w: 0, skills: [], attempts: 0 })
      c.sum += s.rating * w; c.w += w; c.attempts += (s.attempts || 0)
      c.skills.push({ id, rating: Math.round(s.rating), attempts: s.attempts || 0,
                      label: skillLabel(id),
                      // The second axis, read from the same record. speedOf is
                      // pure and reads nothing but the entry it is handed, so
                      // this costs a sort of at most eight numbers per skill.
                      speed: speedOf(s),
                      delta: Math.round(s.rating) - Math.round(ratingAt(s, cutoff)) })
    }
    // AND THE CURVE IS THE SAME KIND OF NUMBER TOO. The note above says it
    // about the weekly delta, and the delta was fixed, but the eight-week
    // curve kept the plain unweighted mean it had always had. So the dial
    // read 1064 and the line underneath it ended at 1079, fifteen apart, on
    // one screen, for the same instant: the difference between two formulas,
    // drawn as if it were the reader's progress. Measured on a record with
    // twelve skills.
    //
    // There are two curves on this screen and they are not the same figure.
    // The overall is what the dial shows, so it goes through overallFrom,
    // prior and evidence weighting included. A CHAPTER's curve has to match
    // the chapter's own bar, which is a weighted mean of its skills with no
    // prior in it, because a prior worth three skills at 1000 would drag a
    // three-skill chapter halfway to the middle and the line would disagree
    // with the number printed beside it.
    const weekly = (list) => Array.from({ length: 9 }, (_, i) => {
      const t = Date.now() - (8 - i) * WEEK
      const rows = list.map(id => ({ rating: ratingAt(sk[id], t),
                                     attempts: attemptsAt(sk[id], t) }))
                       .filter(r => Number.isFinite(r.rating))
      return rows.length ? overallFrom(rows) : null
    })
    const weeklyChapter = (list) => Array.from({ length: 9 }, (_, i) => {
      const t = Date.now() - (8 - i) * WEEK
      let sum = 0, w = 0
      for (const id of list) {
        const r = ratingAt(sk[id], t)
        if (!Number.isFinite(r)) continue
        const a = Math.max(1, attemptsAt(sk[id], t) || 0)
        sum += r * a; w += a
      }
      return w ? Math.round(sum / w) : null
    })
    const list = Object.values(chapters).map(c => ({
      ...c, rating: Math.round(c.sum / c.w),
      skills: c.skills.sort((a, b) => b.rating - a.rating),
      measured: c.skills.filter(s => s.attempts >= 4).length,
      // THE FIXTURES PLAYED IN THIS CHAPTER. Read here, once per chapter,
      // rather than inside a row: matchesFor parses the whole store, and
      // doing that from a render for twenty-two cards would parse it
      // twenty-two times on every keystroke of the filter above.
      fixtures: safeMatches(c.n),
      // How many of this chapter's skills the reader holds at their own
      // speed, and how many have enough clean answers to be judged at all.
      // Two numbers and not one, because "2 at speed" out of nine skills
      // reads as a failure when seven of the nine have never been timed.
      atSpeed: c.skills.filter(s => s.speed && s.speed.state === "owned").length,
      timed: c.skills.filter(s => s.speed && (s.speed.state === "owned" || s.speed.state === "uneven")).length,
      // the chapter's own eight weeks, so the panel beside the map answers
      // "is this one moving" without the reader leaving the screen
      curve: weeklyChapter(c.skills.map(s => s.id)),
    })).map(c => ({
      // movement over the last week, so a tile can show where it is GOING
      // and not only where it is. A score with no direction is the thing
      // the old page printed twenty-two times.
      ...c, delta: (c.curve[8] != null && c.curve[7] != null) ? c.curve[8] - c.curve[7] : 0,
    })).sort((a, b) => b.rating - a.rating)
    // Every chapter with a result in it, whether or not the reader has a
    // skill rated there: a fixture is evidence even in a chapter whose
    // skills have gone quiet.
    const playedIn = Object.keys(CHAPTERS).map(Number).filter(n => safeMatches(n).length > 0)
    const all = ids.map(id => ({ id, label: skillLabel(id), rating: Math.round(sk[id].rating),
      attempts: sk[id].attempts || 0, chapter: chapterOf(id), speed: speedOf(sk[id]),
      delta: Math.round(sk[id].rating) - Math.round(ratingAt(sk[id], cutoff)) }))
      .sort((a, b) => b.rating - a.rating)
    // TWO COUNTS, BECAUSE THEY ANSWER TWO QUESTIONS. `beliefs` is what this
    // page can PRINT: a row needs its sentence, and the sentences arrive one
    // chapter file at a time. `onFile` is what the reader HAS, which is a
    // fact about their record and does not depend on a download. They used
    // to be the same number, so a reader whose chapter file had not landed
    // yet, or had failed, opened this tab and read "Nothing of yours is on
    // file" over a file with four things in it.
    let beliefs = []
    let onFile = 0
    try {
      const live = getLiveBeliefs() || []
      onFile = live.filter(b => beliefExists(b.id)).length
      beliefs = live.map(b => ({ ...b, m: getMisconception(b.id) })).filter(b => b.m)
    } catch {}
    // eight weekly readings of the overall, off the same histories: the
    // curve the old page spent a third of a screen on, in one strip.
    const curve = weekly(ids)
    const answers = ids.reduce((n, id) => n + (sk[id].attempts || 0), 0)
    const measured = all.filter(s => s.attempts >= 4)
    const weakest = measured.length ? measured[measured.length - 1] : null
    const rusty = all.filter(s => s.attempts >= 4)
      .map(s => ({ ...s, idle: 0 }))
    return { overall, delta: overall - weekAgo, chapters: list, all, beliefs, beliefsOnFile: onFile,
             measured: measured.length, weakest, curve, answers, playedIn }
  }, [textReady])
}


// ── THE SHAPE ───────────────────────────────────────────────────────────
// A radar with twenty-two axes and four of them touched is a spiked star
// with a smudge in the middle. So the figure is drawn through the chapters
// that HAVE a rating, in their own order, and the untouched ones are ticks
// around the rim where they can be counted without being pretended into
// data points.
function Shape({ data, sel, onSel, size = 430, inert = false }) {
  // A FONT SIZE WRITTEN IN VIEWBOX UNITS IS NOT A FONT SIZE. The figure is
  // width:100%, so the same `fontSize={11}` renders at 24px inside a desktop
  // card and at 8.6px on a phone, well under the floor this project holds
  // SVG type to. The box is measured and the two label sizes are computed
  // back from it, so a name on the figure is 12px and its rating 11px on
  // every screen.
  const box = useRef(null)
  const [k, setK] = useState(1)
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === "undefined") return
    const vb = size + 124
    const read = () => {
      const w = el.getBoundingClientRect().width
      if (w > 0) setK(vb / w)
    }
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [size])
  // TWELVE PIXELS IS NOT A LABEL, IT IS A FOOTNOTE.
  // Simone, looking at this figure: make the tiny chapter writing in the
  // drawing bigger. He is right, and the number was deliberate, which is
  // worse: the measurement above exists to hold the names at exactly 12px
  // on every screen, and 12px is the size this project uses for captions
  // nobody has to read. These names ARE the figure: without them it is a
  // triangle. The rating under each is the second number on the screen a
  // reader looks for, so it is set at reading size too, and in weight.
  const fName = Math.max(12, Math.min(30, 15.5 * k))
  const fNum = Math.max(11, Math.min(27, 13.5 * k))
  const R = size / 2 - 66, cx = size / 2, cy = size / 2
  const got = data.chapters.slice().sort((a, b) => a.n - b.n)
  const blanks = Object.keys(CHAPTERS).map(Number).filter(n => !got.some(c => c.n === n))
  // ── THE BAND THE FIGURE IS DRAWN IN ────────────────────────────────────
  // It used to run from 850 to at least 1500, which is the whole width of
  // the rating ladder, and that is why the figure did not work. Everybody
  // starts at 1000 and a real record sits in a band a hundred points wide,
  // so on the sample record, where the arms run 955 to 1041, every vertex
  // landed between sixteen and twenty-nine per cent of the radius: a small
  // blob in the middle of a ring of labels, with the headline above it
  // announcing that eighty-six points separate the longest arm from the
  // shortest and the picture showing thirteen pixels of difference.
  //
  // So the band comes off the record, the way the two other figures in this
  // file already do it, and the floor of 240 points is what keeps it honest:
  // a reader whose arms are all within four points of each other gets a
  // near-circle rather than a dramatic lopsided star, because the span
  // cannot close up around them. The dotted tier rings land inside the band
  // instead of on top of the blob, so the next tier is finally something to
  // aim at rather than a line through the figure.
  const vals = got.map(c => c.rating)
  const vmid = vals.length ? (Math.min(...vals) + Math.max(...vals)) / 2 : 1000
  const spread = vals.length ? Math.max(...vals) - Math.min(...vals) : 0
  const span = Math.max(240, spread * 2)
  const lo = vmid - span / 2, hi = vmid + span / 2
  const rad = v => 14 + (R - 14) * Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
  const pt = (i, r, total) => {
    const a = (i / total) * Math.PI * 2 - Math.PI / 2
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]
  }
  const N = Math.max(3, got.length)
  const poly = got.map((c, i) => pt(i, rad(c.rating), N).join(",")).join(" ")
  // THE NAMES RUN OFF THE SIDES. Labels sit at R+26 from the centre and the
  // two horizontal ones are anchored outward, so their text continues past
  // the edge of a `0 0 size size` box: "Derivatives" arrived as "ativatives".
  // The box is widened on both sides instead, which costs a little scale and
  // clips nothing.
  // THE MAP ITSELF HAD NO NAME. Every spoke is also a button underneath, so
  // a reader can still walk the chapters one by one; what was missing was the
  // shape they make together, which is the whole reason this screen exists
  // and the one thing no list of buttons can say.
  return (
    <svg ref={box} width="100%" height="100%" viewBox={`-62 -10 ${size + 124} ${size + 24}`}
         role="img"
         aria-label={`A radar chart of ${got.length} chapter${got.length===1?"":"s"} you have a rating in, one spoke each, with the rating drawn as how far out along its spoke it reaches.${
           got.length >= 3 ? " The outline joining them is the shape of where you stand: the further a corner is from the middle, the stronger that chapter." : ""}`}
         style={{ display: "block" }}>
      <defs>
        <radialGradient id="shape-fill" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={PAL.warm} stopOpacity=".26"/>
          <stop offset="100%" stopColor={PAL.warm} stopOpacity=".10"/>
        </radialGradient>
      </defs>
      {TIERS.filter(t => t.min >= 1050 && t.min <= hi).map(t => (
        <circle key={t.name} cx={cx} cy={cy} r={rad(t.min)} fill="none"
                stroke={t.color} strokeOpacity={.22} strokeDasharray="3 6"/>
      ))}
      {got.map((c, i) => {
        const [x, y] = pt(i, R, N)
        return <line key={c.n} x1={cx} y1={cy} x2={x} y2={y} stroke="#e2dacb" strokeWidth={1}/>
      })}
      {got.length >= 3 && (
        <motion.polygon points={poly} fill="url(#shape-fill)" stroke={PAL.warm} strokeWidth={2.4}
          strokeLinejoin="round" initial={{ opacity: 0, scale: .92 }}
          animate={{ opacity: 1, scale: 1 }} style={{ transformOrigin: "center" }}/>
      )}
      {got.map((c, i) => {
        const r = rad(c.rating), [x, y] = pt(i, r, N), on = sel === c.n
        const [lx, ly] = pt(i, R + 26, N)
        const col = tierForRating(c.rating).color
        const anchor = lx > cx + 8 ? "start" : lx < cx - 8 ? "end" : "middle"
        // ...and then pulled back inside the box if the name is long enough
        // to run out of it. Monospace, so the width is the character count:
        // "Derivatives" at the left point starts 69 units outside the frame
        // and arrives as "erivatives".
        const estW = 0.62 * fName * String(chName(CHAPTERS[c.n], c.n, true)).length
        const lxc = anchor === "end" ? Math.max(lx, -56 + estW)
                  : anchor === "start" ? Math.min(lx, size + 56 - estW)
                  : lx
        // A POINT ON THIS FIGURE IS A CONTROL: it selects a chapter, and it
        // was a bare <g onClick>, so it had no role, no tab stop and no key
        // handling. Same class of defect as the two found in the Quadratics
        // and Inequalities chapters: usable with a mouse, invisible to a
        // keyboard.
        // A FIGURE NOBODY CAN ACT ON IS NOT A ROW OF BUTTONS. The same
        // component draws the live radar and the SAMPLE one under "nothing
        // measured yet", and the sample was handed `onSel={() => {}}`: five
        // points carrying role="button", a tab stop each and an aria-label
        // each, and pressing any of them did nothing at all, which is the
        // worst thing a control can do. Found by measuring tap targets, of
        // all things: the two small ones on this page were the sample's.
        // So the figure is interactive only when it is given something to
        // do, and the sample is drawn as what it is, a picture.
        const live = typeof onSel === "function" && !inert
        const act = live ? {
          onClick: () => onSel(c.n), role: "button", tabIndex: 0,
          "aria-label": `${chName(CHAPTERS[c.n], c.n, true)}, rating ${c.rating}`,
          onKeyDown: e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSel(c.n) } },
        } : {}
        return (
          <g key={c.n} {...act} style={{ cursor: live ? "pointer" : "default", outlineOffset: 2 }}>
            {/* FORTY-FOUR PIXELS OF IT, SINCE IT IS A CONTROL ON A PHONE.
                The visible point is six pixels across and the two labels
                are text: measured at 390 the whole group came to 35px
                tall, under this project's own floor for something a thumb
                has to hit. A transparent circle the size of a fingertip
                sits under the marks and takes the press. `transparent`
                and not `none`, because a shape with no fill is not hit at
                all, which is the mistake that looks identical in a diff.
                Twenty-two is also smaller than half the gap between two
                neighbouring points at eight chapters, so it never steals a
                press meant for the next one along.
                AND IT IS WRITTEN IN REAL PIXELS, NOT VIEWBOX UNITS, which
                is the same trap the label sizes in this figure fell into:
                the box is width:100%, so at 390 the viewBox runs 454 units
                across 299 pixels and a radius of 22 units arrives as 29px.
                `k` is units per pixel and is already measured here. */}
            {live && <circle cx={x} cy={y} r={22 * k} fill="transparent"/>}
            {on && <circle cx={x} cy={y} r={15} fill={col} opacity={.16}/>}
            <circle cx={x} cy={y} r={on ? 9 : 6} fill={col}
                    stroke="#fff" strokeWidth={on ? 3 : 1.8}/>
            <text x={lxc} y={ly} textAnchor={anchor} dominantBaseline="middle"
              style={MONO} fontSize={fName} fontWeight={on ? 700 : 500}
              fill={on ? PAL.ink : PAL.ink2}>{chName(CHAPTERS[c.n], c.n, true)}</text>
            <text x={lxc} y={ly + fName + 4} textAnchor={anchor} dominantBaseline="middle"
              style={MONO} fontSize={fNum} fontWeight={on ? 800 : 700}
              fill={col}>{c.rating}</text>
          </g>
        )
      })}
      {blanks.map((n, i) => {
        const a = (i / blanks.length) * Math.PI * 2 - Math.PI / 2
        const r1 = R + 44, r2 = R + 50
        return <line key={n} x1={cx + Math.cos(a) * r1} y1={cy + Math.sin(a) * r1}
                     x2={cx + Math.cos(a) * r2} y2={cy + Math.sin(a) * r2}
                     stroke="#c9c0b0" strokeWidth={2} strokeLinecap="round"/>
      })}
      <circle cx={cx} cy={cy} r={2.5} fill="#c0b7a6"/>
    </svg>
  )
}

// ── YOUR MATHEMATICAL MIND ──────────────────────────────────────────────
// The figure, and then what the figure SAYS. A radar on its own is a shape
// a reader admires for two seconds and leaves; the sentence under it is the
// reason to come back. Both are computed from the same eight numbers, and
// neither invents anything: if two chapters is all there is, it says two.
function mindReading(d) {
  const cs = d.chapters
  if (!cs.length) return null
  const best = cs[0], worst = cs[cs.length - 1]
  const spread = best.rating - worst.rating
  const moving = cs.filter(c => (c.delta || 0) > 0).length
  const wide = cs.length >= 6
  // One sentence, one idea, and never a lecture.
  let line
  const sh = n => chName(CHAPTERS[n], n, true) || CHAPTERS[n].short
  if (cs.length === 1) line = L(`One arm so far. Open a second chapter and this becomes a shape.`, `Per ora un braccio solo. Apri un secondo capitolo e diventa una forma.`)
  else if (spread < 60) line = L(`Unusually even: ${best.rating - worst.rating} points between your best arm and your thinnest. A balanced figure is rarer than a tall one.`,
                                 `Insolitamente equilibrata: ${best.rating - worst.rating} punti fra il tuo braccio migliore e il più corto. Una figura bilanciata è più rara di una alta.`)
  else if (spread > 220) line = L(`A long figure: ${CHAPTERS[best.n].short} is ${spread} points above ${CHAPTERS[worst.n].short}. Depth in one place, room in another.`,
                                  `Una figura allungata: ${sh(best.n)} sta ${spread} punti sopra ${sh(worst.n)}. Profondità in un punto, spazio in un altro.`)
  else line = L(`${CHAPTERS[best.n].short} carries the figure, ${CHAPTERS[worst.n].short} is the short arm, and ${spread} points separate them.`,
                `${sh(best.n)} regge la figura, ${sh(worst.n)} è il braccio corto, e li separano ${spread} punti.`)
  const second = moving === 0
    ? L(`Nothing moved this week.`, `Questa settimana non si è mosso niente.`)
    : moving === cs.length
      ? L(`Every arm moved up this week.`, `Questa settimana ogni braccio è salito.`)
      : L(`${moving} of ${cs.length} arm${cs.length === 1 ? "" : "s"} moved up this week.`, `${moving} bracci su ${cs.length} sono saliti questa settimana.`)
  return { line, second, best, worst, spread, wide }
}

function Mind({ d, sel, onSel, narrow }) {
  const r = mindReading(d)
  const arms = d.chapters
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column",
                  minHeight: 0, gap: ".5rem" }}>
      <div style={{ flexShrink: 0 }}>
        <div style={{ ...MONO, fontSize:"max(12.4px, .8rem)", letterSpacing: ".14em",
          textTransform: "uppercase", color: PAL.sage, fontWeight: 800 }}>{L("your mathematical mind", "la tua mente matematica")}</div>
        <div style={{ fontFamily: SERIF, fontSize: narrow ? "1.08rem" : "1.3rem",
          color: PAL.ink, lineHeight: 1.34, marginTop: ".25rem",
          maxWidth: "52ch" }}>{r?.line}</div>
        <div style={{ ...MONO, fontSize:"max(12.4px, .84rem)", color: PAL.ink3, marginTop: ".15rem" }}>
          {r?.second}
        </div>
      </div>
      {/* THE FIGURE WAS A POSTAGE STAMP IN A CARD AS TALL AS THE PHONE.
          The drawing is square and the box it was given was the width of
          the screen by whatever height was left over, which on a phone is
          three times that: the SVG fits the width, centres itself, and
          leaves four hundred pixels of nothing above it and six hundred
          below. The box is square now, so the figure is drawn at the size
          the screen can actually give it, and the room that is left goes
          to the list of arms underneath, which is content rather than
          padding. */}
      <div style={{ flex: "1 1 auto", minHeight: 0, display: "grid", placeItems: "center" }}>
        <Shape data={d} sel={sel} onSel={onSel}/>
      </div>
      {/* the arms, named and ranked, which is the reading the figure cannot
          give on its own: a polygon says "uneven", a list says which */}
      <Curve d={d} narrow={narrow}/>
      {/* The list is given the room for three rows before it starts
          scrolling, and the figure takes whatever is left: a phone that
          shows the drawing and one arm of it is showing half the view. */}
      <div style={{ flexShrink: 0, display: "grid", gap: "0 1.2rem", alignContent: "start",
        gridTemplateColumns: narrow ? "1fr" : "repeat(auto-fill,minmax(min(210px, 100%),1fr))",
        borderTop: `1px solid ${PAL.line2}`, paddingTop: ".45rem", maxHeight: 168,
        overflowY: "auto" }}>
        {arms.map(c => {
          const col = tierForRating(c.rating).color, on = sel === c.n
          return (
            <button key={c.n} type="button" onClick={() => onSel(c.n)}
              style={{ display: "grid", gridTemplateColumns: "16px 1fr 34px auto",
                alignItems: "center", gap: ".4rem", width: "100%", textAlign: "left",
                background: on ? `${col}12` : "transparent", border: "none",
                // A TWENTY-SEVEN PIXEL ROW IS NOT A TARGET. Three of these
                // were 211 by 27, on a screen whose whole job is to be
                // pressed. The floor is forty-four, and the row has the
                // height to give: the padding goes up and the grid stays.
                borderRadius: 8, padding: ".55rem .35rem", minHeight: 44,
                cursor: "pointer" }}>
              <span style={{ fontSize:"max(12.4px, .8rem)" }}>{CHAPTERS[c.n].icon}</span>
              {/* A name cut to "Complex Nu…" is worse than a name on two
                  lines. The row is a three-column grid with the meter and
                  the rating fixed, so letting this cell wrap costs a few
                  pixels of height on the two longest names and nothing on
                  the other twenty. */}
              {/* AND IT BREAKS WHERE A WORD IS ALLOWED TO BREAK. `anywhere`
                  did stop the truncation, and it also split the longest name
                  on this page into "Trigonometr" and "y", a letter alone on
                  a second line, which is how it was photographed at 1280.
                  The cell is 86px and the name wants 100, so something has
                  to give; a hyphen at a syllable is the one thing here that
                  gives nothing away. break-word so a name that FITS is never
                  broken at all. */}
              {/* HYPHENATION WAS TRIED HERE AND IT IS NOT A TOOL YOU CAN
                  LEAN ON: `hyphens: auto` needs the browser's dictionary for
                  the language and quietly does nothing where there is none,
                  which is how "Trigonometr" and a lonely "y" survived a
                  second attempt. So the name is given the room instead. The
                  meter gives up ten of its forty-four pixels, which it does
                  not need, and the two names over eleven characters are set
                  a notch smaller: measured, the longest of them then takes
                  88px of a 96px cell and stays on one line. */}
              <span style={{ fontFamily: SERIF, minWidth: 0,
                fontSize: String(chName(CHAPTERS[c.n], c.n, true)).length > 11 ? ".92rem" : ".98rem",
                color: PAL.ink, lineHeight: 1.2, overflowWrap: "break-word" }}>
                {chName(CHAPTERS[c.n], c.n, true)}
              </span>
              <Meter pct={bandOf(c.rating).pct} hue={col} h={4}/>
              <span style={{ ...MONO, fontSize: ".92rem", fontWeight: 800,
                             color: textSafe(col) }}>
                {c.rating}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ── a skill, as a row you can compare ───────────────────────────────────
// COMPACT IS FOR THE NARROW COLUMN, AND IT IS A DIFFERENT ROW.
// Simone, on the chapter panel: I do not like having to fight the
// scrollbars to read this, either put less text here or organise it
// better, and that type is too small to read properly anyway; I would
// rather have slightly bigger text and less of it, as long as it means
// something to the reader and is clear.
// Both things are the same cause. The row carries a four-line sentence
// saying what the skill buys you outside this site, which is exactly right
// in the evidence view, where that sentence IS the view and the column is
// six hundred pixels wide. In a three hundred pixel aside, five of them
// stack into a column of prose nobody can take in, and the only way
// through it is the scrollbar. Compact keeps what the panel is for, which
// is where you stand in each skill of this chapter: the name at a size you
// can read, the number beside it, the bar under it. The sentences are one
// press away in the view built for them.
// matchesFor reads and parses localStorage, so every call site here goes
// through this: it never throws, and a browser that refuses storage simply
// has no fixtures rather than taking the page down with it.
function safeMatches(n) {
  try { return matchesFor(n) } catch { return [] }
}

function SkillRow({ s, onOpen, compact }) {
  const { t, pct } = bandOf(s.rating)
  const thin = s.attempts < 4
  return (
    <motion.button type="button" onClick={() => onOpen?.(s)}
      whileHover={{ x: 2 }} style={{
      display: "flex", flexDirection: "column", gap: compact ? ".3rem" : ".28rem",
      alignItems: "stretch", flexShrink: 0, width: "100%", textAlign: "left",
      background: "transparent", borderTop: "none", borderRight: "none", borderLeft: "none", borderBottom: `1px solid ${PAL.line2}`,
      padding: compact ? ".62rem .2rem" : ".5rem .2rem", cursor: "pointer" }}>
      {compact ? (
        <span style={{ display: "flex", alignItems: "baseline", gap: ".6rem" }}>
          <span style={{ fontFamily: SERIF, fontSize: "1.14rem", fontWeight: 700,
                         color: PAL.ink, minWidth: 0, flex: 1, lineHeight: 1.18,
                         letterSpacing: "-0.012em", overflowWrap: "break-word" }}>
            {s.label}
          </span>
          <Delta v={s.delta} size="max(12.4px, .86rem)"/>
          <span style={{ ...MONO, fontSize: "1.08rem", fontWeight: 800, flexShrink: 0,
                         color: thin ? PAL.ink2 : textSafe(t.color) }}>{s.rating}</span>
        </span>
      ) : (
      <span style={{ fontFamily: SERIF, fontSize: "1.1rem", color: PAL.ink, minWidth: 0,
                     lineHeight: 1.22, overflow: "hidden", display: "-webkit-box",
                     WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflowWrap: "anywhere" }}>
        {s.label}
      </span>
      )}
      {/* WHAT THE NAME DOES NOT SAY. "Sign Analysis, 1150" answers how good
          the reader is at it and gives them no reason to want to be. A
          column of twenty-two of those, ranked, is the receipt this project
          is supposed to be the opposite of. One line under the name says
          what the skill buys outside this site, and it is the difference
          between a list of grades and a list of things worth having. */}
      {/* Four lines. These sit in two places at two widths, and the chapter
          panel is the narrow one: at three lines it cut the longest of them
          mid-word, with an ellipsis, which reads as a line that gave up. */}
      {!compact && skillWorld(s.id) && (
        <span style={{ fontSize: "1.04rem", color: PAL.ink2, lineHeight: 1.42,
                       minWidth: 0, overflow: "hidden", display: "-webkit-box",
                       WebkitBoxOrient: "vertical", WebkitLineClamp: 4,
                       overflowWrap: "anywhere" }}>
          {skillWorld(s.id)}
        </span>
      )}
      {/* ── AND HOW LONG IT TAKES YOU ──────────────────────────────────
          The number above is an Elo: it says whether the reader can do the
          thing. It cannot say whether they own it, and in any sport that is
          the half everybody trains. So the durations of the clean answers
          sit under it, and they are held against NOBODY except this reader
          on this skill: there is no server here and no other reader to
          compare with, and comparing across skills would be comparing how
          long the prompts are.

          Four states and one of them is silence. With no clean answers the
          row says nothing at all rather than a zero, because a zero looks
          like a measurement. "owned" is the one standard the project can
          honestly claim: the usual answer is within 1.4 of the quickest the
          reader has ever given, so the quick one was not a fluke. "uneven"
          is the interesting one, a skill done fast once and slowly since,
          which is the difference between knowing a thing and owning it.
          THERE IS NO "SLOW". A reader whose best and typical are both long
          is consistent at their own pace, which is a trained skill, and
          calling it slow would need an absolute standard this project does
          not have and would have to make up. */}
      {!compact && s.speed && s.speed.state !== "none" && (
        <span style={{ display: "flex", alignItems: "baseline", gap: ".42rem",
                       flexWrap: "wrap", fontSize: ".9rem", color: PAL.ink2 }}>
          <span aria-hidden="true">⏱</span>
          <span style={{ ...MONO, fontWeight: 700, color: PAL.ink }}>{sayMs(s.speed.best)}</span>
          <span>{L("best", "migliore")}</span>
          {s.speed.median != null && s.speed.median !== s.speed.best && (
            <>
              <span aria-hidden="true" style={{ opacity: .5 }}>·</span>
              <span style={{ ...MONO, fontWeight: 700 }}>{sayMs(s.speed.median)}</span>
              <span>{L("lately", "di recente")}</span>
            </>
          )}
          {s.speed.state === "owned" && (
            <span style={{ ...MONO, fontSize:"max(12.4px, .78rem)", fontWeight: 700,
                           textTransform: "uppercase", letterSpacing: ".07em",
                           color: textSafe(PAL.sage), marginLeft: ".1rem" }}>{L("at speed", "veloce")}</span>
          )}
          {s.speed.state === "uneven" && (
            <span style={{ fontSize:"max(12.4px, .88rem)" }}>
              {L("you have had it quicker than this", "sei stato più veloce di così")}
            </span>
          )}
        </span>
      )}
      {compact ? (
        <Meter pct={pct} hue={thin ? PAL.ink3 : t.color} h={5}/>
      ) : (
      <span style={{ display: "grid", gridTemplateColumns: "1fr 38px auto",
                     gap: ".5rem", alignItems: "center" }}>
        <Meter pct={pct} hue={thin ? PAL.ink3 : t.color} h={4}/>
        <span style={{ textAlign: "right" }}><Delta v={s.delta} size="max(12.4px, .84rem)"/></span>
        <span style={{ ...MONO, fontSize: ".98rem", fontWeight: 800,
                       color: thin ? PAL.ink2 : textSafe(t.color) }}>{s.rating}</span>
      </span>
      )}
    </motion.button>
  )
}

// ── THE DOOR ────────────────────────────────────────────────────────────
// ONE TAP USED TO PUT YOU INSIDE A LESSON.
//
// Every skill row on this screen opened its chapter's Learn at slide one,
// immediately, with nothing in between. Simone: you cannot make it that
// easy to end up inside the Learn with one click, put a step in front of
// it that asks, or land in front of Learn and Practice instead.
//
// He is describing the same fault from two sides. A row in a list of
// RATINGS does not look like a door, so the tap that opens one is a tap
// nobody meant, and the chapter it opens throws away the screen the reader
// was reading. The step in front does both of the things he asked for: it
// asks, and it is the fork, so the reader chooses the half of the chapter
// they actually want rather than being put in the one this screen happens
// to prefer.
function DoorSheet({ to, onLearn, onPractice, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    if (!to) return
    const k = e => { if (e.key === "Escape") onClose() }
    window.addEventListener("keydown", k)
    // The first door takes focus, so the sheet is operable from the key a
    // reader already has their hands on and a screen reader lands inside
    // it rather than behind it.
    const t = setTimeout(() => { try { ref.current?.focus() } catch {} }, 60)
    return () => { window.removeEventListener("keydown", k); clearTimeout(t) }
  }, [to, onClose])
  if (!to) return null
  const ch  = CHAPTERS[to.n] || {}
  const hue = tierForRating(to.rating ?? 1000).color
  return (
    <AnimatePresence>
      <motion.div key="door" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
        exit={{ opacity: 0 }} onClick={onClose}
        style={{ position: "fixed", inset: 0, zIndex: 60, display: "grid",
                 placeItems: "center", padding: "1rem",
                 // THE SIX OTHER SCRIMS IN THIS PROJECT CARRY THE PREFIXED
                 // TWIN AND THIS ONE DID NOT, so on a Safari older than 18 it
                 // was the only overlay that lost its blur. The wash under it
                 // means the loss was only ever cosmetic, which is why it
                 // survived a reading: it is one word.
                 background: "#1a181466", backdropFilter: "blur(2px)",
                 WebkitBackdropFilter: "blur(2px)" }}>
        <motion.div role="dialog" aria-modal="true" ref={ref} tabIndex={-1}
          aria-label={L(`Open ${ch.name || "this chapter"}`, `Apri ${chName(ch, to.n) || "questo capitolo"}`)}
          initial={{ opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10 }} transition={{ type: "spring", stiffness: 380, damping: 30 }}
          onClick={e => e.stopPropagation()}
          style={{ width: "100%", maxWidth: 420, borderRadius: 20, overflow: "hidden",
                   background: PAL.card, border: `1.5px solid ${hue}3d`,
                   boxShadow: "0 30px 80px #1a181455", outline: "none" }}>
          <div aria-hidden="true" style={{ height: 4, background:
            `linear-gradient(90deg, ${hue}, ${hue}55)` }}/>
          <div style={{ padding: "1.1rem 1.2rem 1.2rem" }}>
            <div style={{ ...MONO, fontSize:"max(12.4px, .82rem)", letterSpacing: ".14em",
                          textTransform: "uppercase", fontWeight: 800,
                          color: textSafe(hue), marginBottom: ".45rem",
                          display: "flex", alignItems: "center", gap: ".45rem" }}>
              <span aria-hidden="true" style={{ fontSize: "1.1rem" }}>{ch.icon}</span>
              {chName(ch, to.n)}
            </div>
            <div style={{ fontFamily: SERIF, fontSize: "1.42rem", fontWeight: 700,
                          color: PAL.ink, lineHeight: 1.2, letterSpacing: "-0.018em",
                          marginBottom: to.world ? ".4rem" : ".9rem" }}>
              {to.label || L("Open this chapter", "Apri questo capitolo")}
            </div>
            {to.world && (
              <div style={{ fontSize: ".98rem", color: PAL.ink2, lineHeight: 1.45,
                            marginBottom: ".9rem" }}>
                {to.world}
              </div>
            )}
            {/* The two halves, named by what they DO rather than by their
                tab labels, because a reader who has not been inside a
                chapter yet has never seen those tabs. */}
            <div style={{ display: "grid", gap: ".5rem" }}>
              <Btn weight="solid" wide hue={PAL.warm} onClick={onLearn}>
                {L("Walk the chapter →", "Percorri il capitolo →")}
              </Btn>
              <Btn weight="soft" wide hue={PAL.sage} onClick={onPractice}>
                {L("Go straight to questions →", "Vai dritto alle domande →")}
              </Btn>
            </div>
            <div style={{ ...MONO, fontSize:"max(12.4px, .8rem)", color: PAL.ink2, lineHeight: 1.5,
                          margin: ".75rem 0 .85rem" }}>
              {L("the first builds the idea, the second asks for it back", "il primo costruisce l'idea, il secondo te la richiede")}
            </div>
            <Btn weight="ghost" wide size="sm" mono onClick={onClose}>
              {L("Stay here", "Resta qui")}
            </Btn>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}

// ── THE MAP ─────────────────────────────────────────────────────────────
// A TILE HAS TO SAY SOMETHING A NAME DOES NOT.
//
// The first version of this grid was twenty-two bordered boxes with a word
// in each, and that is the complaint the whole rewrite started from: you
// read name after name and none of them gives you anything. So every tile
// now carries four things that can be compared WITHOUT reading: the tier as
// a colour the tile is washed in, the rating as a number, the movement this
// week as an arrow, and how far through the tier as a length. A chapter
// nobody has answered anything in is not a zero, it is an empty frame with
// its name in it.
function Tile({ n, c, on, onPick, narrow }) {
  const col = c ? tierForRating(c.rating).color : PAL.ink3
  const band = c ? bandOf(c.rating) : null
  return (
    <motion.button type="button" onClick={onPick}
      whileHover={{ y: -3, boxShadow: c ? `0 14px 28px ${col}2e` : `0 10px 22px #1a181414` }}
      whileTap={{ y: 0, scale: .985 }}
      transition={{ type: "spring", stiffness: 420, damping: 30 }}
      style={{
        position: "relative", overflow: "hidden", textAlign: "left", cursor: "pointer",
        borderRadius: 15, padding: narrow ? ".55rem .62rem" : ".48rem .6rem",
        display: "flex", flexDirection: "column", gap: ".16rem", minWidth: 0,
        minHeight: narrow ? 78 : undefined,
        // WORKED IN, OR NOT YET: THE TWO STATES, DRAWN PROPERLY.
        // Simone: you can do a much better, clearer and better looking job
        // of showing which ones you have worked on and which you have not.
        // The diagonal hatch under an untouched chapter was the trouble:
        // hatching is how an interface draws something DISABLED, so twenty
        // of the twenty-two chapters looked switched off, and the noise
        // under the type dragged the names down with it. A chapter nobody
        // has opened is not disabled, it is waiting. It is clean paper with
        // a dashed edge now. The three that have been worked in answer with
        // colour: a solid border in the tier's hue, a deeper tint, and a
        // bar across the top that is visible from across the page.
        // The tier name is set in the deepened hue ON this wash, and the
        // deepened hue is only guaranteed against the paper: at 12% it
        // measured 4.08 against the 4.5 that 13px needs. The cap and the
        // two pixel border are what say "worked in", so the wash can come
        // down without the tile losing anything.
        background: c ? `linear-gradient(158deg, ${col}${on ? "1e" : "12"}, ${PAL.card} 76%)`
                      : PAL.paper,
        border: c ? `2px solid ${on ? col : col + "8c"}` : `1.5px dashed ${PAL.line}`,
        boxShadow: on ? `0 10px 26px ${col}33, inset 0 1px 0 #ffffffcc`
                      : c ? `0 4px 14px ${col}17, inset 0 1px 0 #ffffffcc` : "none" }}>
      {/* the tier as a bar of colour down the edge: twenty-two of these and
          the map has a shape before a single word has been read */}
      {/* THE CAP HAS TO BE DARKER THAN THE FRAME IT SITS IN. Drawn in the
          tier's own hue it was the same colour as the two pixel border
          around it and simply disappeared: measured on the screenshot, no
          cap visible on any of the three rated tiles. The deepened value
          reads as a cap. */}
      {c && <span aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, top: 0,
        height: 5, background: `linear-gradient(90deg, ${textSafe(col)}, ${col})` }}/>}
      {/* THE NAME GETS THE WHOLE WIDTH. Beside the icon it had ninety
          pixels and half the chapters came out as "Inequali…", which is the
          one thing on a tile that has to be readable. The mark sits above
          it instead, where it costs nothing. */}
      <span style={{ width: 25, height: 25, flexShrink: 0, borderRadius: 8,
        display: "grid", placeItems: "center", fontSize: ".95rem",
        background: c ? `${col}2e` : "#ffffff",
        border: `1px solid ${c ? col + "66" : PAL.line}` }}>{CHAPTERS[n].icon}</span>
      {/* flexShrink 0, and it stays. With the grid rows set to 1fr the tile
          can end up a few pixels shorter than its content, and the name was
          the only child that could shrink, so it collapsed to nothing and
          every opened chapter lost its title while the untouched ones kept
          theirs. A name is the one thing a tile may never give up. */}
      {/* THE NAME WAS THE FAINTEST THING ON ITS OWN TILE. Measured on the
          hatched background an unrated chapter uses, ink3 gave 2.91:1 at
          17.9px, under the bar for body type, and the lure under it is set
          in ink2, which is darker. So on twenty of the twenty-two tiles a
          first visitor meets, the chapter's NAME read lighter than its
          subtitle. The name is what the tile is for. */}
      <span style={{ fontFamily: SERIF, fontSize: "1.12rem", fontWeight: c ? 700 : 500,
        color: PAL.ink,
        lineHeight: 1.16, flexShrink: 0, minWidth: 0, overflow: "hidden",
        // Clamped at two lines but sized to its content, so a name that fits
        // on one does not leave a hole above the footer. The footer is pushed
        // down by its own marginTop:auto, so tiles stay aligned either way.
        display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2,
        overflowWrap: "anywhere" }}>{chName(CHAPTERS[n], n)}</span>
      {c ? (
        <>
          <span style={{ display: "flex", alignItems: "baseline", gap: ".4rem", marginTop: "auto" }}>
            <span style={{ ...MONO, fontSize: "1.3rem", fontWeight: 800, color: textSafe(col),
                           lineHeight: 1 }}>{c.rating}</span>
            {/* Only when it moved. A lone middle dot after the number read
                as a stray mark on the tile, not as "no change". */}
            {c.delta ? <Delta v={c.delta}/> : null}
          </span>
          {/* The tier name under every tile was a fourth line of type on a
              94 pixel card, and it said what the colour of the card already
              says. Three things per tile: what it is, where you are, which
              way it is going. */}
          <span style={{ flexShrink: 0 }}><Meter pct={band.pct} hue={col} h={6}/></span>
          {/* The hue AS TEXT, on a tint of that same hue: 3.81 on the
              trained green and 3.11 on the novice sand, at 12.8px. The
              deepened value is the only one guaranteed, and it is
              guaranteed against the paper, not against a wash of itself,
              so the tint under it is kept light on purpose. */}
          <span style={{ flexShrink: 0, ...MONO, fontSize:"max(12.4px, .82rem)", letterSpacing: ".1em",
            textTransform: "uppercase", color: textSafe(col), fontWeight: 800, whiteSpace: "nowrap",
            overflow: "hidden", textOverflow: "ellipsis" }}>{band.t.name}</span>
        </>
) : null}
      {/* NO LINE UNDER THE NAME ON A CHAPTER NOBODY HAS ANSWERED IN. Each
          of those tiles carried the chapter's lure, "the arc of anything
          thrown", "every speed limit ever set", and on a first visit that
          was twenty-two subtitles in a grid whose job is to show a rating.
          Simone: keep the titles, take every subtitle away. The lures still
          open each chapter, where they belong. */}
    </motion.button>
  )
}

// ONE LIST, NOT SIX. The twenty-two tiles were cut into their six
// disciplines, each with a heading, a line of description and a count, on
// the reasoning that a map is a thing with regions. In practice it put
// five headings between the reader and the chapter they were looking for,
// and the descriptions repeated what the home page had already said.
// Simone: "vorrei che non facessi queste distinzioni delle sezioni, perche
// in questo modo l'organizzazione visiva e molto piu fastidiosa, vorrei
// solo presentassi tutti i moduli." Nothing is lost by it: a tile here is
// coloured by its rating tier, never by its discipline, so the headings
// were the only place the grouping appeared and the colour on the page
// went on saying something else the whole time.
function ChapterGrid({ d, sel, onSel, onOpen, narrow }) {
  // Chapter numbers are historical, so numeric order reads as no order at
  // all. CHAPTER_ORDER is the home page's: discipline by discipline, and by
  // chapter number inside each.
  const ns = CHAPTER_ORDER
  // "Open" was the wrong word and it was on screen six times. This counts
  // the chapters that have a RATING, which means a practice answer has
  // landed in them. Reading a chapter end to end records no answer, so a
  // reader who had opened every chapter was told "0 of 6 open" directly
  // under a page saying twenty-one of twenty-two were opened.
  const rated = ns.filter(n => d.chapters.some(x => x.n === n)).length
  return (
    // Two things the old grid got wrong at the window sizes nobody tests at.
    // `1fr` rows divide whatever height is going between however many rows
    // there are, with no floor and no ceiling: at 1024 that crushed every
    // row to 77px and all twenty-two tiles overflowed their own content,
    // and at 1920 it spread them into nine columns of 142x219 skyscrapers
    // with the content pinned to the top and bottom of a tall empty box.
    // A row now has a floor it cannot go under, so a cramped window scrolls
    // instead of crushing, and the grid has a width it will not spread past,
    // so a wide one gets five readable columns instead of nine thin ones.
    <div style={{ width: "100%", maxWidth: narrow ? "none" : 880, marginInline: "auto",
                  display: "flex", flexDirection: "column", gap: ".55rem",
                  flex: "1 1 auto", minHeight: 0, overflowY: "auto", padding: "2px" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: ".5rem",
        flexWrap: "wrap" }}>
        <span style={{ ...MONO, fontSize:"max(12.4px, .86rem)", fontWeight: 800,
          letterSpacing: ".12em", textTransform: "uppercase", color: PAL.ink2 }}>
          {L("All chapters", "Tutti i capitoli")}
        </span>
        {/* ink3 measured 2.91:1 here, and this is a count the reader uses
            to decide where to go next, not a watermark. */}
        <span style={{ ...MONO, fontSize:"max(12.4px, .86rem)", color: PAL.ink2,
          marginLeft: "auto", whiteSpace: "nowrap" }}>
          {L(`${rated} of ${ns.length} rated`, `${rated} su ${ns.length} valutati`)}
        </span>
      </div>
      {/* NOTHING SAID WHAT THE HATCHING MEANT. On a first visit all
          twenty-two tiles are hatched and grey, which is the look of a
          screen that is broken or locked rather than one that is waiting
          to be filled in, and the only words on it were a count. One line,
          and only while the count is zero: once a single chapter has a
          rating the tiles explain themselves by contrast. Narrow only,
          because from 880px up the panel beside the grid already says it
          and two explanations of the same hatching is one too many. */}
      {rated === 0 && narrow && (
        <div style={{ fontSize: ".98rem", color: PAL.ink2, lineHeight: 1.5,
          marginTop: "-.15rem" }}>
          {/* IT SAID HATCHED AND NOTHING IS HATCHED ANY MORE. The diagonal
              fill under an untouched chapter was taken out rounds ago,
              because hatching is how an interface draws a thing that is
              switched off, and an unopened chapter is waiting rather than
              disabled. The sentence explaining the hatching stayed, so the
              one line on this screen that tells a first visitor how to read
              it was describing a drawing that is not there. */}
          {L("A dashed tile has not been measured yet. Answer a few questions in a chapter and its tile fills in with your rating.", "Una casella tratteggiata non è ancora stata misurata. Rispondi a qualche domanda in un capitolo e la sua casella si riempie con il tuo rating.")}
        </div>
      )}
      <div style={{ display: "grid",
        gridTemplateColumns: narrow ? "repeat(2,1fr)" : "repeat(auto-fill,minmax(min(138px, 100%),1fr))",
        // THE ROW HAS TO HOLD WHAT IS NOW IN THE TILE. A fixed 128px row was
        // enough for a name and a disclaimer; with the chapter's own line on
        // it, eleven of the twenty-two clipped on a phone. The floor stays so
        // a cramped window cannot crush the grid, and `auto` lets the two
        // longest names take the pixels they need instead of losing a line.
        // AND THE FLOOR CAME DOWN WITH THE LINE. 150 was the height a tile
        // needed when its lure hung at the foot under a two-line name; now
        // that the lure sits directly under the name on a phone, the
        // tallest tile in the catalogue measures about 140 and most of them
        // nearer 115, so a 150 floor was printing a band of empty paper
        // under every short one. `auto` still lets any row grow to whatever
        // its two tiles need.
        // AND DOWN AGAIN WITH THE SUBTITLES GONE: an unanswered tile is a
        // mark and a name now, and the rated ones grow their row as they need.
        // On a phone the floor is on the tile and the row is plain `auto`:
        // a percentage inside minmax() resolves against a grid with no
        // height of its own, and measured at 390 that pinned every row to
        // 74px with a rated tile needing 107, so its bar and tier were cut.
        gridAutoRows: narrow ? "auto" : "minmax(min(92px, 100%),1fr)",
        gap: ".5rem" }}>
        {ns.map(n => {
          const c = d.chapters.find(x => x.n === n)
          return <Tile key={n} n={n} c={c} on={sel === n && !!c} narrow={narrow}
                       onPick={() => c ? onSel(n) : onOpen?.(n)}/>
        })}
      </div>
    </div>
  )
}

// ── EIGHT WEEKS, IN ONE STRIP ───────────────────────────────────────────
function Curve({ d, narrow }) {
  const pts = d.curve.filter(v => v != null)
  if (pts.length < 3) return null
  const lo = Math.min(...pts) - 20, hi = Math.max(...pts) + 20
  const W = 100, H = 100
  const xy = pts.map((v, i) => [(i / (pts.length - 1)) * W, H - ((v - lo) / (hi - lo)) * H])
  const path = xy.map(([x, y], i) => `${i ? "L" : "M"} ${x} ${y}`).join(" ")
  const up = pts[pts.length - 1] >= pts[0]
  const col = up ? PAL.sage : PAL.clay
  // ONE STRIP, NOT A PANEL. The old page gave this a third of a screen and
  // three paragraphs. It is one fact, the line goes up or it does not, and a
  // strip across the foot of the map says it without taking a row of the map
  // away. Measured: a fourth row of tiles and a tall chart cannot both fit a
  // 800px laptop, and the map is the point of the screen.
  const h = narrow ? 24 : 42
  return (
    <div style={{ display: "flex", alignItems: "center", gap: ".65rem", flexShrink: 0,
                  padding: ".45rem .2rem 0", borderTop: `1px solid ${PAL.line2}`,
                  marginTop: ".45rem" }}>
      {/* 9.6px, which is under the floor this project set for itself and
          below anything else on the screen. The same correction was made to
          two eyebrows in the belief card for the same reason: a label for a
          number nobody can read is not a label. */}
      <span style={{ ...MONO, fontSize:"max(12.4px, .8rem)", letterSpacing: ".09em",
        textTransform: "uppercase", color: PAL.ink3, whiteSpace: "nowrap" }}>{L("8 weeks", "8 settimane")}</span>
      {/* Decorative: the span beside it says the window and the numbers it
          traces are printed in the row below. */}
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true"
           focusable="false" style={{ flex: 1, height: h, display: "block", minWidth: 60 }}>
        <defs>
          <linearGradient id="curve-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={col} stopOpacity=".2"/>
            <stop offset="100%" stopColor={col} stopOpacity="0"/>
          </linearGradient>
        </defs>
        <path d={`${path} L ${W} ${H} L 0 ${H} Z`} fill="url(#curve-fill)" stroke="none"/>
        <path d={path} fill="none" stroke={col} strokeWidth={2}
              vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round"/>
        <circle cx={xy[xy.length - 1][0]} cy={xy[xy.length - 1][1]} r={3.2} fill={col}
                stroke="#fff" strokeWidth={1.3} vectorEffect="non-scaling-stroke"/>
      </svg>
      <span style={{ ...MONO, fontSize:"max(12.4px, .88rem)", fontWeight: 700, color: col,
                     whiteSpace: "nowrap" }}>{pts[0]} → {pts[pts.length - 1]}</span>
      {!narrow && <span style={{ ...MONO, fontSize:"max(12.4px, .84rem)", color: PAL.ink3,
        whiteSpace: "nowrap" }}>{d.answers} {d.answers === 1 ? L("answer", "risposta") : L("answers", "risposte")} · {d.chapters.length} {L("of", "su")} 22</span>}
    </div>
  )
}

// ── a bare line, for the panel beside the map ───────────────────────────
function Spark({ pts, col, h = 46 }) {
  const v = (pts || []).filter(x => x != null)
  if (v.length < 3) return null
  const lo = Math.min(...v) - 15, hi = Math.max(...v) + 15
  const W = 100, H = 100
  const xy = v.map((x, i) => [(i / (v.length - 1)) * W, H - ((x - lo) / (hi - lo)) * H])
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"} ${x} ${y}`).join(" ")
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true"
         focusable="false" style={{ width: "100%", height: h, display: "block" }}>
      <path d={`${d} L ${W} ${H} L 0 ${H} Z`} fill={`${col}14`}/>
      <path d={d} fill="none" stroke={col} strokeWidth={1.8} vectorEffect="non-scaling-stroke"
            strokeLinejoin="round" strokeLinecap="round"/>
      <circle cx={xy[xy.length - 1][0]} cy={xy[xy.length - 1][1]} r={3} fill={col}
              stroke="#fff" strokeWidth={1.2} vectorEffect="non-scaling-stroke"/>
    </svg>
  )
}

// ── THE FOUR AREAS ──────────────────────────────────────────────────────
// A segmented switch in the corner of a header is how a page says "these are
// four tabs of the same thing". They are not: the map is the curriculum, the
// mind is the figure the answers make, the skills are the evidence, and the
// beliefs are the sentences being acted on. Four different places, so they
// are four doors with their own name, their own colour, their own mark and
// their own count, standing where a reader looks first.
function AreaMark({ k, c, size = 22 }) {
  const common = { fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round",
                   strokeLinejoin: "round" }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {k === "map" && <>
        <rect x={3} y={3} width={7.4} height={7.4} rx={2} {...common}/>
        <rect x={13.6} y={3} width={7.4} height={7.4} rx={2} {...common}/>
        <rect x={3} y={13.6} width={7.4} height={7.4} rx={2} {...common}/>
        <rect x={13.6} y={13.6} width={7.4} height={7.4} rx={2} fill={c} stroke={c}/>
      </>}
      {k === "shape" && <>
        <polygon points="12,2.6 20.4,8.4 17.2,19 6.8,19 3.6,8.4" {...common}
                 fill={c} fillOpacity={.14}/>
        <circle cx={12} cy={2.6} r={1.9} fill={c}/>
        <circle cx={20.4} cy={8.4} r={1.5} fill={c}/>
        <circle cx={3.6} cy={8.4} r={1.5} fill={c}/>
      </>}
      {k === "skills" && <>
        <line x1={3.4} y1={6} x2={18} y2={6} {...common}/>
        <line x1={3.4} y1={12} x2={13} y2={12} {...common}/>
        <line x1={3.4} y1={18} x2={20.6} y2={18} {...common}/>
        <circle cx={20} cy={6} r={1.6} fill={c}/>
        <circle cx={15} cy={12} r={1.6} fill={c}/>
      </>}
      {k === "beliefs" && <>
        <path d="M4 5.4h16v10.2H12.8L8 19.4v-3.8H4z" {...common} fill={c} fillOpacity={.12}/>
        <line x1={12} y1={8} x2={12} y2={11.4} {...common}/>
        <circle cx={12} cy={13.4} r={1} fill={c}/>
      </>}
    </svg>
  )
}

const AREAS = [
  // `short` is the phone label. Four cells across a 390px screen leave 87px
  // each, and "What you believe" needs a hundred and twenty of them: it
  // wrapped to two lines, and because the four cells are grid siblings all
  // four grew to match it, which cost eighteen pixels of the one thing on
  // this screen that is short of room, the list under them. One word each
  // fits at 320 with the mark above it carrying the colour, and the full
  // name is the first thing the view itself says.
  { k: "map",     name: "The map",     short: "Map",      line: "all 22 chapters", hue: PAL.warm,
    it: ["La mappa", "Mappa", "tutti i 22 capitoli"] },
  { k: "shape",   name: "Your mind",   short: "Mind",     line: "the figure you draw", hue: PAL.sage,
    it: ["La tua mente", "Mente", "la figura che disegni"] },
  { k: "skills",  name: "The evidence", short: "Evidence", line: "every skill, ranked", hue: PAL.sand,
    it: ["Le prove", "Prove", "ogni abilità, in classifica"] },
  { k: "beliefs", name: "What you believe", short: "Beliefs", line: "sentences you act on", hue: PAL.clay,
    it: ["Quello che credi", "Convinzioni", "frasi su cui agisci"] },
].map(a => ({ ...a, get name() { return L(a.name, a.it[0]) },
              get short() { return L(a.short, a.it[1]) },
              get line() { return L(a.line, a.it[2]) } }))

function AreaRail({ v, set, counts, narrow }) {
  return (
    <nav style={{ display: narrow ? "grid" : "flex", flexDirection: "column",
      gridTemplateColumns: narrow ? "repeat(4,1fr)" : undefined,
      gap: narrow ? ".4rem" : ".5rem", flexShrink: 0,
      // 212 WAS ENOUGH UNTIL THE TYPE GREW. With a 42px medallion, the
      // count badge and a name at 1.22rem, the text column came out at
      // seventy-nine pixels and the rail read "The ma p" and "Wha t you
      // belie ve": caught on the screenshot. Widened, and words may only
      // break when a single word genuinely does not fit.
      width: narrow ? "100%" : 248, minWidth: 0 }}>
      {AREAS.map(a => {
        const on = v === a.k
        return (
          <motion.button key={a.k} type="button" onClick={() => set(a.k)}
            whileHover={{ x: narrow ? 0 : 3, y: narrow ? -2 : 0,
                          boxShadow: `0 10px 24px ${a.hue}2e` }}
            whileTap={{ scale: .985 }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
            style={{ position: "relative", overflow: "hidden", cursor: "pointer",
              textAlign: "left", borderRadius: 14, minWidth: 0,
              padding: narrow ? ".45rem .35rem" : ".95rem .9rem .95rem 1.1rem",
              display: "flex", flexDirection: narrow ? "column" : "row",
              alignItems: narrow ? "center" : "flex-start", gap: narrow ? ".15rem" : ".55rem",
              // FOUR DOORS IN THEIR OWN COLOURS, PRESSED OR NOT. Simone:
              // the graphics here are a bit weak, make them far stronger,
              // clearer and better looking. Unpressed they were white cards
              // with a grey outline and the name in ordinary book weight,
              // so three quarters of the rail was a form. Each carries its
              // hue in the fill and the border now, and the name is in that
              // hue at full weight; pressed, the colour floods it.
              background: on ? `linear-gradient(158deg, ${a.hue}1a, ${PAL.card} 74%)`
                             : `linear-gradient(158deg, ${a.hue}10, ${PAL.card} 72%)`,
              border: `2px solid ${on ? a.hue : a.hue + "59"}`,
              boxShadow: on ? `0 8px 22px ${a.hue}2e, inset 0 1px 0 #ffffffcc`
                            : `0 2px 8px #1a181410, inset 0 1px 0 #ffffffcc` }}>
            {/* The rail used to be four grey boxes that borrowed a colour
                only when pressed, so three quarters of it was always
                colourless and the four places looked like one place with a
                selection on it. Each door keeps its own colour at all times:
                the bar down its edge and the mark in its chip. Pressed, the
                colour floods the card. */}
            {!narrow && <span style={{ position: "absolute", left: 0, top: 0, bottom: 0,
              width: on ? 5 : 3,
              background: on ? `linear-gradient(180deg, ${a.hue}, ${a.hue}77)` : `${a.hue}5c` }}/>}
            <span style={{ flexShrink: 0, display: "grid", placeItems: "center",
              width: narrow ? 24 : 42, height: narrow ? 24 : 42, borderRadius: 13,
              background: on ? a.hue : `${a.hue}18`,
              border: `1px solid ${on ? a.hue : a.hue + "3d"}`,
              boxShadow: on ? `0 4px 12px ${a.hue}4d` : "none" }}>
              <AreaMark k={a.k} c={on ? "#ffffff" : a.hue} size={narrow ? 17 : 25}/>
            </span>
            <span style={{ minWidth: 0, flex: 1 }}>
              {/* THE FOUR DOORS WERE 11.2px AND ONE OF THEM WAS CUT IN HALF.
                  On a phone the rail is four cells across an 390px screen, so
                  "What you believe" was set nowrap at 0.7rem and arrived as
                  "What you believ". A navigation label that truncates mid-word
                  is the worst place on a screen to save four pixels. It wraps
                  now, at a size that can be read, and the cell grows to take
                  the second line. */}
              <span style={{ display: "block", fontFamily: SERIF,
                fontSize: narrow ? ".92rem" : "1.22rem", lineHeight: 1.14,
                color: textSafe(a.hue), fontWeight: 800, letterSpacing: "-0.015em",
                textAlign: narrow ? "center" : "left",
                whiteSpace: "normal", overflowWrap: "break-word",
                overflow: "hidden" }}>{narrow ? (a.short || a.name) : a.name}</span>
              {/* THE COUNT MOVED UNDER THE NAME, BESIDE THE LINE. It used
                  to sit beside the name as a third column, and once the
                  name grew to 1.22rem and the badge to a readable size the
                  two fought over a 248 pixel rail: measured, "The map" came
                  back on two lines with "3 rated" filling the space it
                  needed. The name now has the whole width, and the badge
                  shares the quieter line under it, where there is room. */}
              {!narrow && (
                // AND THE BADGE GOES UNDER THE LINE WHEN THEY DO NOT FIT
                // SIDE BY SIDE. Beside it, the Italian lines were squeezed to
                // a word per row ("tutti i / 22 / capitoli") next to a badge.
                <span style={{ display: "flex", alignItems: "center", gap: ".35rem .5rem",
                               flexWrap: "wrap", marginTop: ".3rem" }}>
                  <span style={{ flex: "1 1 9rem", minWidth: 0, fontSize: ".96rem", color: PAL.ink,
                    lineHeight: 1.36 }}>{a.line}</span>
                  {counts[a.k] && (
                    <span style={{ ...MONO, fontSize:"max(12.4px, .86rem)", fontWeight: 800, flexShrink: 0,
                      color: "#fff", background: whiteOn(a.hue),
                      border: `1px solid ${a.hue}`,
                      borderRadius: 999, padding: ".14rem .5rem" }}>
                      {counts[a.k]}
                    </span>
                  )}
                </span>
              )}
            </span>
          </motion.button>
        )
      })}
    </nav>
  )
}

// ── NOTHING MEASURED YET ────────────────────────────────────────────────
// The first reader to open this screen has answered nothing, and three of
// the four views have nothing to draw. A blank page is the worst first
// impression a screen can make, so each one says what it will hold and
// offers the one press that starts filling it.
// A PARAGRAPH PROMISING A PICTURE IS NOT THE PICTURE. Three of the four
// views open empty, and each one described in words a thing the reader has
// never seen: a figure with arms, a ranked list of skills, a belief with the
// line that breaks it. Below the three there was half a screen of nothing.
// Each empty state now carries a worked sample of its own view, drawn with
// the same components as the real one and labelled as a sample in a way that
// cannot be misread, so the screen shows what it is for instead of promising
// it. The numbers in the samples are invented and say so.
function Empty({ title, line, onStart, hue = PAL.warm, preview, cta }) {
  return (
    <Card hue={hue} pad="1.6rem" style={{ alignSelf: "start", maxWidth: 520 }}>
      {/* Read off a screenshot at 1280: the accent as 13.1px type on this
          card's own wash measured 3.67:1. The card's edge and its wash keep
          the raw hue. */}
      <div style={{ ...MONO, fontSize:"max(12.4px, .82rem)", letterSpacing: ".14em",
        textTransform: "uppercase", color: textSafe(hue), fontWeight: 800 }}>{L("nothing measured yet", "ancora niente di misurato")}</div>
      <div style={{ fontFamily: SERIF, fontSize: "1.5rem", color: PAL.ink,
                    margin: ".4rem 0 .5rem", lineHeight: 1.2 }}>{title}</div>
      <div style={{ fontSize: "1.02rem", color: PAL.ink2, lineHeight: 1.6,
                    marginBottom: "1rem" }}>{line}</div>
      {/* "Open your first chapter" was said to readers with chapters behind
          them: the beliefs view is empty for anybody whose mistakes have not
          repeated yet, however much they have trained. */}
      <Btn weight="solid" hue={hue} onClick={onStart}>{cta || L("Open your first chapter \u2192", "Apri il tuo primo capitolo \u2192")}</Btn>
      {preview && (
        <div aria-hidden="true" style={{ marginTop: "1.3rem", paddingTop: ".9rem",
          borderTop: `1px dashed ${PAL.line2}` }}>
          {/* ink3 measured 3.08:1 here, and this is the line that stops a
              reader taking the sample numbers under it for their own. */}
          <div style={{ ...MONO, fontSize:"max(12.4px, .8rem)", letterSpacing: ".13em",
            textTransform: "uppercase", color: PAL.ink2, fontWeight: 800,
            marginBottom: ".6rem" }}>
            {L("made up, so you can see the shape of it", "inventato, così vedi che forma ha")}
          </div>
          <div style={{ opacity: .85 }}>{preview}</div>
        </div>
      )}
    </Card>
  )
}

// WHAT THIS TAB SAYS WHILE THE SENTENCES ARE STILL COMING, which is a
// different thing from what it says when there are none. The catalogue is one
// file per chapter and arrives when a belief is about to be shown, so there
// is a moment, and on a bad connection more than a moment, when the file has
// things in it and this page cannot yet quote them. It used to show the
// empty state there, which told a reader with four open causes that nothing
// of theirs was on file: the one statement on the screen, and false.
//
// THREE STATES, AND THE LOADER DECIDES BETWEEN THEM, NOT A STOPWATCH. The
// first version of this card called it a failure after four seconds, which
// on a slow connection announced that the wording had not arrived and then
// let the sentences appear underneath the announcement. `beliefsFailed` is
// the loader saying a chapter came back with nothing, so "did not arrive" is
// now said only when it did not. The timer is still here for the third
// case, a fetch that neither lands nor fails, and it says what is true of
// that case instead: this is taking too long, and here is the way out. A
// reload is the way out in both, because a browser that has given up on a
// module does not ask for it again (the note in poolLoad.js has the
// measurement).
// AND IT SAYS WHAT IT STILL KNOWS, which on this card is more than it
// looks. The sentences are the only part of a belief that travels by
// chapter: which chapter it belongs to is in the spine, which is resident,
// so even with every wording refused this card can name the subjects the
// reader's causes are in. A screen that cannot show something should still
// be the screen it is, and a reader who came to see their file learns one
// true thing about it instead of reading an apology.
function beliefChapters(ids) {
  const ns = [...new Set((ids || []).map(id => {
    const r = (() => { try { return beliefSpine(id) } catch { return null } })()
    return r && r.mod
  }).filter(Boolean))]
  const names = ns.map(n => (CHAPTERS[n] && chName(CHAPTERS[n], n))).filter(Boolean)
  if (!names.length) return ""
  if (names.length === 1) return L(`All of them in ${names[0]}.`, `Tutte in ${names[0]}.`)
  if (names.length === 2) return L(`In ${names[0]} and ${names[1]}.`, `In ${names[0]} e ${names[1]}.`)
  if (names.length === 3) return L(`In ${names[0]}, ${names[1]} and ${names[2]}.`, `In ${names[0]}, ${names[1]} e ${names[2]}.`)
  return names.length === 1 ? L(`All of it in one chapter.`, `Tutto in un capitolo.`) : L(`Across ${names.length} chapters.`, `Su ${names.length} capitoli.`)
}

function BeliefsOnTheWay({ count, failed, where }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 8000)
    return () => clearTimeout(t)
  }, [])
  const stuck = failed || slow
  return (
    <Card hue={PAL.clay} pad="1.6rem" style={{ alignSelf: "start", maxWidth: 520 }}>
      <div style={{ ...MONO, fontSize:"max(12.4px, .82rem)", letterSpacing: ".14em",
        textTransform: "uppercase", color: PAL.clay, fontWeight: 800 }}
        role="status" aria-live="polite">
        {failed ? L("the wording did not arrive", "il testo non è arrivato")
          : slow ? L("this is taking too long", "ci sta mettendo troppo")
          : L("reading your file", "leggo il tuo fascicolo")}
      </div>
      <div style={{ fontFamily: SERIF, fontSize: "1.5rem", color: PAL.ink,
                    margin: ".4rem 0 .35rem", lineHeight: 1.2 }}>
        {count === 1 ? L("One cause is on file.", "C'è una causa nel fascicolo.") : L(`${count} causes are on file.`, `Ci sono ${count} cause nel fascicolo.`)}
      </div>
      {/* On its own line and at reading size. Set inside the heading it made
          a three line serif block in which the count, which is the fact, and
          the chapters, which are the detail, were the same size and weight. */}
      {where ? (
        <div style={{ fontSize: "1.02rem", color: PAL.ink2, lineHeight: 1.5,
                      marginBottom: ".5rem" }}>{where}</div>
      ) : null}
      <div style={{ fontSize: "1.02rem", color: PAL.ink2, lineHeight: 1.6,
                    marginBottom: stuck ? "1rem" : 0 }}>
        {failed
          ? L(`The record is here and safe. What did not come down is the wording that goes with it, which is a separate file, and reloading the page is what gets it.`,
              `Il registro è qui ed è al sicuro. Quello che non è arrivato è il testo che lo accompagna, che sta in un file a parte: ricaricare la pagina lo fa arrivare.`)
          : slow
          ? L(`The record is here and safe. The wording that goes with it is a separate file and it is still not here, which usually means a connection that came and went. Reloading the page is the quickest way through it.`,
              `Il registro è qui ed è al sicuro. Il testo che lo accompagna sta in un file a parte e non è ancora arrivato, di solito per una connessione andata e tornata. Ricaricare la pagina è la via più rapida.`)
          : L("The sentences that go with them are on their way.", "Le frasi che le accompagnano stanno arrivando.")}
      </div>
      {stuck && (
        <Btn weight="solid" hue={PAL.clay} onClick={() => window.location.reload()}>
          {L("Reload the page", "Ricarica la pagina")}
        </Btn>
      )}
    </Card>
  )
}

// The invented record the three samples are drawn from. Five chapters, one
// of them clearly ahead and one clearly behind, because a sample figure with
// five equal arms shows the reader a circle and teaches them nothing about
// what the figure is for.
const SAMPLE = {
  chapters: [
    { n: 1,  rating: 1240 }, { n: 5,  rating: 1065 }, { n: 8, rating: 1330 },
    { n: 12, rating: 980 },  { n: 21, rating: 1150 },
  ],
  overall: 1153,
}
const SAMPLE_SKILLS = [
  { n: 8,  name: "Reading a unit circle", it: "Leggere la circonferenza goniometrica", rating: 1330 },
  { n: 1,  name: "Factorising a quadratic", it: "Scomporre un trinomio", rating: 1240 },
  { n: 12, name: "Conditional probability", it: "Probabilità condizionata", rating: 980 },
]

function SampleShape() {
  // The box is square and sized by WIDTH. Boxed at a fixed 190px of height
  // the svg scaled to the short side, and Shape writes its labels in viewBox
  // units: 11 units came out at 6px on the page. A square box lets the width
  // set the scale, and the names are readable.
  return (
    <div style={{ width: "100%", maxWidth: 340, margin: "0 auto",
                  aspectRatio: "1 / 1" }}>
      <Shape data={SAMPLE} sel={null} onSel={null} size={330} inert/>
    </div>
  )
}

function SampleSkills() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: ".5rem" }}>
      {SAMPLE_SKILLS.map(s => {
        const col = tierForRating(s.rating).color
        return (
          <div key={s.name} style={{ display: "grid", alignItems: "center", gap: ".5rem",
            gridTemplateColumns: "18px 1fr 54px auto" }}>
            <span style={{ fontSize:"max(12.4px, .85rem)" }}>{CHAPTERS[s.n].icon}</span>
            <span style={{ fontFamily: SERIF, fontSize: "1rem", color: PAL.ink,
              overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{L(s.name, s.it)}</span>
            <Meter pct={bandOf(s.rating).pct} hue={col} h={5}/>
            <span style={{ ...MONO, fontSize: ".9rem", fontWeight: 700, color: col }}>{s.rating}</span>
          </div>
        )
      })}
    </div>
  )
}

function SampleBelief() {
  return (
    <div style={{ position: "relative", overflow: "hidden", borderRadius: 14,
      padding: ".65rem .8rem .7rem", display: "flex", flexDirection: "column", gap: ".35rem",
      background: `linear-gradient(158deg, ${PAL.clay}10, ${PAL.card} 66%)`,
      border: `1.5px solid ${PAL.clay}3d` }}>
      <span style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 4,
        background: `linear-gradient(180deg, ${PAL.clay}, ${PAL.clay}66)` }}/>
      <span style={{ display: "flex", alignItems: "center", gap: ".45rem" }}>
        <span style={{ width: 22, height: 22, borderRadius: 7, flexShrink: 0,
          display: "grid", placeItems: "center", ...MONO, fontSize:"max(12.4px, .82rem)",
          fontWeight: 800, color: PAL.clay, background: `${PAL.clay}18`,
          border: `1px solid ${PAL.clay}3d` }}>01</span>
        <span style={{ ...MONO, fontSize:"max(12.4px, .82rem)", letterSpacing: ".09em",
          textTransform: "uppercase", color: PAL.ink2, fontWeight: 700 }}>{L("squaring", "quadrato")}</span>
        <span style={{ marginLeft: "auto" }}><Chip hue={PAL.clay}>{L("twice", "due volte")}</Chip></span>
      </span>
      <span style={{ fontFamily: SERIF, fontSize: "1.08rem", color: PAL.ink, lineHeight: 1.32 }}>
        {L("“(a + b)² is a² + b².”", "“(a + b)² fa a² + b².”")}
      </span>
      <span style={{ fontSize: ".95rem", color: PAL.ink2, lineHeight: 1.5 }}>
        {L("Put a = 3 and b = 4 in: 49, not 25. The two strips of 2ab are the part that goes missing.", "Metti a = 3 e b = 4: 49, non 25. Le due strisce da 2ab sono la parte che sparisce.")}
      </span>
    </div>
  )
}

// ── the screen ──────────────────────────────────────────────────────────
// A PHONE IS NOT A NARROW DESKTOP. Below 760 the screen is one column: the
// rail wraps, the map fills what is left, and choosing a chapter slides the
// detail over the top of it with its own way back.
// AND A TABLET IS NOT A DESKTOP EITHER. At 768 the desktop layout gave the
// rail 250px and the side panel 268, which left the map or the figure a
// column of 170: the empty figure's sentence ran one word to a line and the
// sample drawing's labels came out at seven pixels. Below 1000 the screen is
// the phone's single column, which at tablet width is simply roomier.
const NARROW_BELOW = 1000
function useNarrow() {
  const [n, setN] = useState(typeof window !== "undefined" && window.innerWidth < NARROW_BELOW)
  useEffect(() => {
    const f = () => setN(window.innerWidth < NARROW_BELOW)
    window.addEventListener("resize", f)
    return () => window.removeEventListener("resize", f)
  }, [])
  return n
}

// The props are the ones App.jsx already hands the page this replaces, so
// swapping it in changes no wiring: goHome, onOpenFix({mod, slide}) to open a
// chapter at a slide, onPutToWork(skillId) for the claim screen about one
// skill, onOpenRepair(beliefId) for the file on one belief.
export default function SkillsMap({ goHome, onOpenFix, onPutToWork, onOpenRepair,
                                    onBack, openModule, initialView, initialBelief,
                                    onViewChange }) {
  // The sentences for the beliefs this page is about to print. One file per
  // chapter, only the chapters this reader's beliefs belong to, and the page
  // redraws when they land: see misconceptions.js.
  let myBeliefIds = []
  try { myBeliefIds = (getLiveBeliefs() || []).map(b => b.id) } catch { myBeliefIds = [] }
  // Held, not ignored: it is what tells the map below to read the catalogue
  // again once the sentences are here.
  const beliefTextReady = useBeliefText(myBeliefIds)
  // Read in the body rather than held in state: the hook above redraws this
  // screen when the loader has news, and the loader is the thing that knows.
  const beliefWordingFailed = (() => {
    try { return beliefsFailed(myBeliefIds) } catch { return false }
  })()
  const back = goHome || onBack
  // slide is passed through rather than defaulted to 0: a call that names a
  // slide is the misconceptions page sending somebody to one, and a call
  // that does not is a chapter being opened normally, which is allowed to
  // offer the reader their saved place back.
  const openCh = (mod, slide, mode) => (onOpenFix || openModule)?.({ mod, slide, mode })
  // WHERE "START HERE" POINTS. It always said Quadratic Equations, which
  // contradicted the season a reader had just been handed by the three
  // questions: Pi says start with Derivatives, this page says start with
  // Quadratics. With a profile it is the first chapter of their season;
  // without one it is chapter one, which everything else does lean on.
  const firstCh = (() => {
    try {
      const pr = getProgress().profile
      if (pr && pr.level) {
        const m = (getRecommendation(pr) || {}).modules
        if (m && m.length && CHAPTERS[m[0]]) return m[0]
      }
      const p = startChapter()
      if (p && CHAPTERS[p.n]) return p.n
    } catch {}
    return 1
  })()
  // A SKILL IS TRAINED IN ITS CHAPTER, NOT PUT ON TRIAL.
  // Measured: pressing a skill row used to hand its id to the claim screen,
  // which is written for BELIEFS and answers an unknown id with "nothing of
  // yours is on trial yet". Every skill control now opens the chapter that
  // teaches it, and the trial is offered where it belongs, on a belief that
  // actually has one written for it.
  // The skill rows no longer open anything. They ask.
  const [door, setDoor] = useState(null)
  const askFor = (chapterN, skill) => setDoor({
    n: chapterN ?? chapterOf(skill?.id),
    label: skill?.label, rating: skill?.rating,
    world: skill?.id ? skillWorld(skill.id) : null,
  })
  const d = useMap(beliefTextReady)
  const narrow = useNarrow()
  // Read once per render rather than held in state: both are facts about
  // localStorage, and the only thing that changes either one reloads the
  // page immediately afterwards.
  const tiny = typeof window !== "undefined" && window.innerWidth <= 360
  const sampleOn = isSample()
  const sampleCanLoad = !sampleOn && sampleOffered()
  const [loadingSample, setLoadingSample] = useState(false)
  const [sheet, setSheet] = useState(false)
  // The home has more than one door into this screen. The belief card opens
  // it on the beliefs; the rating card opens it on the map. A door that lands
  // somewhere other than where its words point is a door that lies.
  const [view, setView] = useState(initialView || "map")
  // THE ADDRESS FOLLOWS THE VIEW, AND THE VIEW FOLLOWS THE ADDRESS.
  //
  // Pressing one of the four used to change nothing but local state, so the
  // bar stayed on /#/skills whatever was on screen: a reader could not link
  // anybody to the evidence, could not bookmark their beliefs, and the back
  // button stepped out of the screen instead of back through it. App.jsx
  // turns the name below into the slug the bar carries.
  //
  // The callback is held in a ref and the effect depends on `view` alone. The
  // obvious version, with onViewChange in the dependency list, fires on every
  // render of the parent, because the parent passes a fresh arrow each time:
  // the view on screen was then pushed back into the address a frame after
  // the back button had changed it, and the back button did nothing at all.
  const viewOut = useRef(onViewChange)
  useEffect(() => { viewOut.current = onViewChange })
  useEffect(() => { viewOut.current?.(view) }, [view])
  // And the other direction: the back button changes the address, App turns
  // that into a new initialView, and the screen has to follow it. Without
  // this the address and the screen disagree after every back.
  //
  // Adjusted during render rather than in an effect, which is the shape React
  // asks for when state has to follow a prop: the component re-renders once
  // with the new view before anything is painted, instead of painting the old
  // view and then correcting it.
  const [lastFromUrl, setLastFromUrl] = useState(initialView)
  if (initialView && initialView !== lastFromUrl) {
    setLastFromUrl(initialView)
    setView(initialView)
  }
  const [belief, setBelief] = useState(0)
  const [sel, setSel] = useState(d.chapters[0]?.n ?? null)
  const selC = d.chapters.find(c => c.n === sel) || null
  // THE QUOTE IN THE PANEL BELOW EXISTS FOR A ROW THAT HAS SCROLLED AWAY,
  // AND ON A SHORT LIST THE ROW NEVER DOES. The panel's own note explains
  // why the quote is narrow-only: on a phone the reader scrolls the chosen
  // row out of sight and would otherwise have to hold the sentence in their
  // head while reading the refutation. Played on a phone with ONE belief on
  // file: the list is one row high, so the row and the quote sat 91px apart,
  // the same sentence twice, one directly above the other, before the reader
  // reached "what breaks it". The premise is right and the condition was too
  // coarse, so the condition is now the premise itself, measured: the quote
  // appears while the chosen row is actually off screen and not before.
  // Defaults to shown, so a browser with no IntersectionObserver behaves
  // exactly as this screen did before.
  const [rowAway, setRowAway] = useState(true)
  const rowRef = useRef(null)
  // ── AND SOMETHING TO SCROLL TO ──────────────────────────────────────────
  // On a phone the beliefs view is one column: thirty-eight sentences, and
  // then the panel that refutes the chosen one. Tapping a sentence set the
  // selection and moved nothing, so the answer to the tap was six thousand
  // pixels further down and the reader's honest conclusion was that nothing
  // had happened. The press takes them to it now.
  const panelRef = useRef(null)
  useEffect(() => {
    const el = rowRef.current
    if (!el || typeof IntersectionObserver !== "function") { setRowAway(true); return }
    const io = new IntersectionObserver(
      ([e]) => setRowAway(!e.isIntersecting),
      { threshold: 0.35 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [belief, view, sel])
  // THE NUMBER IN THIS HEADER IS THE READER, NOT A SKILL, so it wears the
  // rank ladder. It used to be read through bandOf, the skill ladder, and
  // the same 1000 was "Novice" here and "First Principles" on the home page.
  const band = rankBandOf(d.overall)
  const pick = n => { setSel(n); if (narrow) setSheet(true) }

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column",
                  background: `radial-gradient(1200px 500px at 15% -10%, ${PAL.warm}0c, transparent 60%), ${PAL.paper}`,
                  overflow: "hidden", fontFamily: "'Inter',sans-serif" }}>

      {/* ── the rail: who you are on this screen, in one dial ── */}
      <header style={{ display: "flex", alignItems: "center", gap: narrow ? ".6rem" : "1.1rem",
                       padding: narrow ? ".5rem .7rem" : ".65rem 1.1rem",
                       borderBottom: `1px solid ${PAL.line}`,
                       background: `linear-gradient(180deg, #ffffff, ${PAL.card})`,
                       boxShadow: "0 1px 0 #ffffff, 0 6px 18px #1a18140a", flexShrink: 0 }}>
        {/* THE SCREEN HAD NO HEADING AT ALL. Measured across the app: this
            was the only screen with zero, so a reader arriving by its own
            URL was handed a rating, a rail and a grid with nothing naming
            what any of it is. The page's name is not drawn, because the
            header already carries the one number this screen is about and a
            second title would be furniture; it is read out instead, which is
            the only place it was missing. */}
        <h1 style={{ position: "absolute", width: 1, height: 1, margin: -1, padding: 0,
          overflow: "hidden", clip: "rect(0 0 0 0)", clipPath: "inset(50%)",
          whiteSpace: "nowrap", border: 0 }}>
          {L("Your skills", "Le tue abilità")}
        </h1>
        {/* it says where it goes. It used to say "chapters" and land on the home.
            The home is two places now, and this goes back to the one where
            the work is: the training ground. */}
        <Back onClick={back}>{L("Training", "Allenamento")}</Back>

        <Dial rating={d.overall} band={band} delta={d.delta} size={narrow ? 58 : 72}/>

        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: ".5rem",
                        flexWrap: "wrap" }}>
            <span style={{ fontFamily: SERIF, fontSize: narrow ? "1.2rem" : "1.6rem",
              color: PAL.ink, lineHeight: 1.1 }}>{band.t.name}</span>
            {band.next && (
              <span style={{ ...MONO, fontSize:"max(12.4px, .82rem)", color: PAL.ink2 }}>
                {band.next.min - d.overall} {L("to", "a")} {band.next.name}
              </span>
            )}
          </div>
          {/* The three counts that were printed here live on the strip under
              the map, which is where they belong: they describe the record,
              not the reader. A header with two facts in it is read; a header
              with five is skipped. */}
        </div>
      </header>

      {/* ── THE SAMPLE STRIP ──────────────────────────────────────────────
          Every panel on this screen is built out of what the reader has
          answered, so on a first visit all four of them are empty and the
          most original thing on the site is invisible to anybody who is not
          going to spend ten minutes getting questions wrong. One line, never
          more, because rule 1 of this file is that the screen is exactly the
          height of the window.
          It is the one place the offer belongs: this is the screen where the
          emptiness is actually visible. */}
      {(sampleOn || sampleCanLoad) && (
        <div style={{ flexShrink: 0, display: "flex", alignItems: "center", gap: ".6rem",
                      flexWrap: "wrap",
                      padding: narrow ? ".4rem .7rem" : ".45rem 1.1rem",
                      borderBottom: `1px solid ${PAL.line}`,
                      background: sampleOn ? `${PAL.clay}14` : `${PAL.sand}12`,
                      fontSize: narrow ? ".92rem" : ".98rem", color: PAL.ink }}>
          {sampleOn ? (<>
            {/* On a phone the second sentence costs a whole line of a
                screen that is not allowed to grow, and the first one says
                the thing that matters. */}
            <span><strong>{L("A sample record, not yours.", "Un registro di esempio, non tuo.")}</strong>
              {!narrow && <> {L("Somebody else\u2019s training, so there is something here to look at.", "L'allenamento di qualcun altro, così c'è qualcosa da guardare.")}</>}</span>
            <button type="button" onClick={() => { clearSample(); window.location.reload() }}
              style={{ ...MONO, fontSize:"max(12.4px, .86rem)", fontWeight: 800, letterSpacing: ".04em",
                       textTransform: "uppercase", cursor: "pointer", minHeight: 44,
                       padding: ".3rem .7rem", borderRadius: 8, color: PAL.ink,
                       border: `1.5px solid ${PAL.line}`, background: "transparent" }}>
              {/* At 320 the strip is two rows if the label is two words, and
                  two rows of a 568px screen is a chapter row gone. */}
              {narrow ? L("Clear", "Togli") : L("Clear it", "Toglilo")}
            </button>
          </>) : (<>
            {/* 75px of a 568px screen when both halves are long. The short
                pair fits on one row at 320 and says the same thing. */}
            <span>{tiny ? L("Nothing here yet.", "Ancora niente qui.")
                 : narrow ? L("Nothing of yours here yet.", "Ancora niente di tuo qui.")
                 : L("Nothing of yours is on this screen yet.", "Su questa schermata non c'è ancora niente di tuo.")}</span>
            <button type="button" disabled={loadingSample}
              onClick={async () => {
                setLoadingSample(true)
                const ok = await loadSample()
                if (ok) window.location.reload()
                else setLoadingSample(false)
              }}
              style={{ ...MONO, fontSize:"max(12.4px, .86rem)", fontWeight: 800, letterSpacing: ".04em",
                       textTransform: "uppercase", cursor: loadingSample ? "progress" : "pointer",
                       minHeight: 44, padding: ".3rem .7rem", borderRadius: 8,
                       color: PAL.ink, border: `1.5px solid ${PAL.sand}`,
                       background: `${PAL.sand}1f` }}>
              {loadingSample ? L("Loading\u2026", "Carico\u2026") : narrow ? L("Show a sample", "Mostra un esempio") : L("Fill it with a sample", "Riempila con un esempio")}
            </button>
          </>)}
        </div>
      )}

      {/* ── the body: one screen, and it never grows ── */}
      {/* A div, not a <main>. The app root is the document's one main now,
          and this screen renders inside it: two nested mains is the same
          defect as none, and a document may only have one. */}
      <div style={{ flex: 1, minHeight: 0, display: "flex", position: "relative",
                     flexDirection: narrow ? "column" : "row",
                     gap: narrow ? ".55rem" : ".9rem",
                     padding: narrow ? ".55rem .7rem" : ".9rem 1.1rem" }}>

        <AreaRail v={view} set={setView} narrow={narrow} counts={{
          map: L(`${d.chapters.length} rated`, `${d.chapters.length} valutati`),
          shape: d.chapters.length
            ? L(`${d.chapters.length} arm${d.chapters.length === 1 ? "" : "s"}`, `${d.chapters.length} bracc${d.chapters.length === 1 ? "io" : "i"}`) : "",
          skills: d.all.length ? `${d.all.length}` : "",
          // The count a reader HAS, not the count this tab can quote yet:
          // a badge that climbs as files land would be reporting the
          // network rather than the record.
          beliefs: d.beliefsOnFile ? L(`${d.beliefsOnFile} open`, `${d.beliefsOnFile} aperte`) : "",
        }}/>

        <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: "grid", position: "relative",
                      gridTemplateColumns: narrow ? "1fr"
                        : (view === "shape" || view === "map") ? "1fr 268px" : "1fr",
                      gap: narrow ? 0 : ".9rem" }}>

        {(view === "shape" || view === "map") && (
          <>
            <Card pad=".8rem"
              style={{ minHeight: 0, display: "flex", overflow: "hidden",
                       alignItems: "stretch", justifyContent: "center" }}>
              {view === "shape"
                ? (d.chapters.length === 0
                    ? <Empty title={L("The shape comes from your answers.", "La forma viene dalle tue risposte.")}
                        line={L("Every chapter you train becomes an arm of this figure, and the figure is the quickest way to see where you are strong and where you are not.", "Ogni capitolo che alleni diventa un braccio di questa figura, e la figura è il modo più veloce per vedere dove sei forte e dove no.")}
                        preview={<SampleShape/>}
                        onStart={() => openCh(firstCh)}/>
                    : <Mind d={d} sel={sel} onSel={pick} narrow={narrow}/>)
                : <div style={{ width: "100%", height: "100%", display: "flex",
                                flexDirection: "column", minHeight: 0 }}>
                    {/* The eight-week curve used to sit under the map and
                        take seventy pixels off every tile. It is a reading of
                        the whole record, not of the catalogue, so it has gone
                        to Your mind, which is the view that reads the record.
                        The map is now only the map, and the tiles get the
                        room back. */}
                    <ChapterGrid d={d} narrow={narrow} sel={sel} onSel={pick} onOpen={openCh}/>
                  </div>}
            </Card>

            {/* ON A PHONE THIS IS A SHEET, SO IT IS BACKED LIKE ONE. The
                aside is laid over the figure at inset 0, and it carried no
                background of its own: measured at 390 with a chapter
                selected, the heading YOUR MATHEMATICAL MIND and the line
                under it stood half behind the panel's top edge and the
                "← map" button sat on top of the heading, which reads as a
                layout that has come apart. The card inside it is opaque
                now (see Card in ui.jsx), and the sheet itself takes the
                paper, so what it covers is covered. */}
            <aside style={ narrow
              ? { position: "absolute", inset: 0, zIndex: 5, background: PAL.paper,
                  display: sheet ? "flex" : "none", flexDirection: "column", gap: ".6rem",
                  overflowY: "auto" }
              : { minHeight: 0, display: "flex", flexDirection: "column", gap: ".6rem" }}>
              {narrow && sheet && (
                <Btn weight="ghost" size="sm" mono onClick={() => setSheet(false)}
                     style={{ alignSelf: "flex-start" }}>{L("← map", "← mappa")}</Btn>
              )}
              {/* AND IT IS AS TALL AS WHAT IS IN IT. On a desktop this card
                  fills its column, which is right: the column is there and
                  the figure beside it is the same height. On a phone the
                  same `flex: 1` stretched it to the whole sheet, and a
                  chapter with one skill in it came out as a head, a row, a
                  sparkline, five hundred pixels of nothing, and then the
                  button. The sheet scrolls instead, for a chapter with
                  eight skills in it. */}
              <Card hue={selC ? tierForRating(selC.rating).color : undefined} pad=".9rem"
                style={{ flex: narrow ? "0 0 auto" : 1, minHeight: 0, display: "flex",
                         flexDirection: "column",
                         gap: ".5rem", boxShadow: narrow ? "0 16px 44px #1a181433" : undefined }}>
                {selC ? (
                  <>
                    {/* A head in the chapter's own colour: the mark filled,
                        the name, the tier. The panel used to open with a
                        small emoji and a line of grey mono, which is how a
                        form opens, not a place. */}
                    <div style={{ display: "flex", alignItems: "center", gap: ".6rem" }}>
                      <span style={{ width: 40, height: 40, borderRadius: 12, flexShrink: 0,
                        display: "grid", placeItems: "center", fontSize: "1.3rem",
                        background: `${tierForRating(selC.rating).color}1c`,
                        border: `1.5px solid ${tierForRating(selC.rating).color}3d` }}>
                        {CHAPTERS[selC.n].icon}
                      </span>
                      <span style={{ minWidth: 0, flex: 1 }}>
                        <span style={{ display: "block", fontFamily: SERIF, fontSize: "1.45rem",
                          color: PAL.ink, lineHeight: 1.1 }}>{chName(CHAPTERS[selC.n], selC.n)}</span>
                        <span style={{ display: "block", ...MONO, fontSize:"max(12.4px, .86rem)",
                          letterSpacing: ".1em", textTransform: "uppercase", marginTop: ".2rem",
                          color: textSafe(tierForRating(selC.rating).color), fontWeight: 800 }}>
                          {bandOf(selC.rating).t.name} · {selC.attempts} {selC.attempts === 1 ? L("answer", "risposta") : L("answers", "risposte")}
                        </span>
                      </span>
                    </div>
                    <div style={{ display: "flex", alignItems: "baseline", gap: ".5rem",
                                  flexWrap: "wrap" }}>
                      <span style={{ ...MONO, fontSize: "2rem", fontWeight: 700,
                        color: textSafe(tierForRating(selC.rating).color), lineHeight: 1 }}>{selC.rating}</span>
                      <Delta v={selC.delta} size="max(12.4px, .82rem)"/>
                      <Chip hue={selC.rating >= d.overall ? PAL.sage : PAL.clay}>
                        {selC.rating >= d.overall ? L("above", "sopra il") : L("below", "sotto il")} {L("your", "tuo")} {d.overall}
                      </Chip>
                      {/* The second axis, at chapter scale. Only shown once
                          something in here has actually been timed: a chip
                          reading "0 of 0 at speed" is a chip about nothing. */}
                      {selC.timed > 0 && (
                        <Chip hue={PAL.sand}>
                          {selC.atSpeed} {L("of", "su")} {selC.timed} {L("at speed", "veloci")}
                        </Chip>
                      )}
                    </div>
                    <div style={{ flex: "1 1 auto", minHeight: 0, overflowY: "auto",
                                  display: "flex", flexDirection: "column" }}>
                      {selC.skills.map(s => <SkillRow key={s.id} s={s} compact
                        onOpen={x => askFor(selC.n, x)}/>)}
                      <div style={{ paddingTop: ".5rem", flexShrink: 0 }}>
                        <span style={{ ...MONO, fontSize:"max(12.4px, .8rem)", letterSpacing: ".11em",
                          textTransform: "uppercase", color: PAL.ink2 }}>{L("this chapter, 8 weeks", "questo capitolo, 8 settimane")}</span>
                        <Spark pts={selC.curve} col={tierForRating(selC.rating).color} h={40}/>
                      </div>
                    </div>
                    <Btn weight="solid" wide size="lg" onClick={() => openCh(selC.n)}
                         style={{ marginTop: ".2rem", flexShrink: 0, height: "auto", paddingBlock: ".55rem", lineHeight: 1.25 }}>
                      {L("Train", "Allena")} {chName(CHAPTERS[selC.n], selC.n)} →
                    </Btn>
                    {selC.skills.length > 1 && (
                      <Btn weight="ghost" wide mono size="sm"
                        onClick={() => askFor(selC.n, selC.skills[selC.skills.length - 1])}
                        // flexShrink 0: in a column that has run out of
                        // height the panel squeezed this button instead of
                        // the scrolling list above it, and its two lines were
                        // cut in half top and bottom.
                        style={{ justifyContent: "flex-start", overflow: "hidden", flexShrink: 0,
                                 height: "auto", paddingBlock: ".5rem" }}>
                        {/* The skill name is the whole point of this button,
                            and nowrap was cutting it to "Solving by R…".
                            It wraps now and the button grows with it. */}
                        <span style={{ display: "block", whiteSpace: "normal",
                                       lineHeight: 1.35, textAlign: "left" }}>
                          {L("weakest here:", "la più debole qui:")} <span style={{ color: textSafe(PAL.warm), fontWeight: 800 }}>
                            {selC.skills[selC.skills.length - 1].label}</span> →
                        </span>
                      </Btn>
                    )}
                  </>
                ) : (
                  // ── THE PANEL BEFORE THE FIRST ANSWER ───────────────────
                  // It was two sentences and a button on white, the plainest
                  // thing on a screen that is otherwise all colour. Simone:
                  // the graphics here can be much better. What a stranger
                  // needs to understand is one change, so it is drawn: the
                  // same chapter as it is now, dashed and empty, and as it
                  // will look after a few answers, with a rating, a bar and
                  // a tier, made from the real tile so the picture cannot
                  // drift from the thing it promises.
                  <div style={{ display: "flex", flexDirection: "column", gap: ".85rem" }}>
                    <div style={{ ...MONO, fontSize: "max(12.4px, .8rem)", fontWeight: 800,
                                  letterSpacing: ".14em", textTransform: "uppercase",
                                  color: textSafe(PAL.warm) }}>
                      {L("Before the first answer", "Prima della prima risposta")}
                    </div>
                    <div style={{ fontFamily: SERIF, fontSize: "1.28rem", color: PAL.ink,
                                  lineHeight: 1.25, fontWeight: 600, letterSpacing: "-.01em" }}>
                      {L("Twenty-two chapters, and no answers in any of them yet.", "Ventidue capitoli, e ancora nessuna risposta in nessuno di loro.")}
                    </div>
                    <div aria-hidden="true" style={{ position: "relative", borderRadius: 16,
                         padding: ".7rem .55rem .6rem",
                         background: `linear-gradient(150deg, ${PAL.warm}14, ${PAL.sage}14)`,
                         border: `1px solid ${PAL.line}` }}>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr",
                                    alignItems: "stretch", gap: ".3rem", pointerEvents: "none" }}>
                        {[null, { rating: 1062, delta: 31 }].map((c, i) => (
                          <Fragment key={i}>
                            {i === 1 && (
                              <span style={{ alignSelf: "center", color: textSafe(PAL.warm),
                                             fontSize: "1.25rem", fontWeight: 700 }}>→</span>
                            )}
                            <div style={{ display: "flex", flexDirection: "column", gap: ".35rem", minWidth: 0 }}>
                              <div style={{ flex: "1 1 auto", display: "grid", minHeight: 104 }}>
                                <Tile n={7} c={c} on={false} narrow={false} onPick={() => {}}/>
                              </div>
                              <span style={{ ...MONO, fontSize: "max(12.4px, .76rem)", letterSpacing: ".08em",
                                             textTransform: "uppercase", color: PAL.ink2, textAlign: "center",
                                             fontWeight: 700 }}>
                                {c ? L("after a few", "dopo qualche risposta") : L("now", "adesso")}
                              </span>
                            </div>
                          </Fragment>
                        ))}
                      </div>
                    </div>
                    <div style={{ fontSize: ".98rem", color: PAL.ink2, lineHeight: 1.55 }}>
                      {L("Press any tile to open that chapter. Once it has answers in it, its rating, its skills and its eight weeks appear here.", "Tocca una casella per aprire quel capitolo. Quando avrà delle risposte, qui compariranno il suo rating, le sue abilità e le sue otto settimane.")}
                    </div>
                    <Btn weight="solid" wide onClick={() => openCh(firstCh)}
                         style={{ paddingInline: ".6rem", whiteSpace: "nowrap" }}>
                      {L("Answer your first question", "Rispondi alla tua prima domanda")}{"\u00a0"}→
                    </Btn>
                  </div>
                )}
              </Card>
            </aside>
          </>
        )}

        {view === "skills" && d.all.length === 0 && (
          <Empty title={L("No skill has been asked anything yet.", "A nessuna abilità è stato ancora chiesto niente.")}
            line={L("Every chapter rates the handful of skills it teaches. Answer a few and they are listed here, ranked, with how far each one has come.", "Ogni capitolo valuta le poche abilità che insegna. Rispondi a qualche domanda e compaiono qui, in classifica, con quanta strada ha fatto ognuna.")}
            preview={<SampleSkills/>}
            onStart={() => openCh(firstCh)}/>
        )}

        {view === "skills" && d.all.length > 0 && (
          // Sixteen names down the left of a wide screen is a receipt. Grouped
          // under the chapter they belong to, in columns, with the bar that
          // makes a number comparable, the same rows become a field you scan.
          <div style={{ minHeight: 0, overflowY: "auto", display: "flex",
                        flexDirection: "column", gap: ".6rem" }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: ".6rem",
                          flexWrap: "wrap", flexShrink: 0 }}>
              <span style={{ fontFamily: SERIF, fontSize: "1.25rem", color: PAL.ink }}>
                {L("Every skill you have been asked", "Ogni abilità su cui ti è stata fatta una domanda")}
              </span>
              <span style={{ ...MONO, fontSize:"max(12.4px, .86rem)", color: PAL.ink2 }}>
                {L(`${d.measured} of ${d.all.length} have enough answers to be believed`, `${d.measured} su ${d.all.length} hanno abbastanza risposte per essere credibili`)}
              </span>
              {/* AND HOW MANY CHAPTERS HAVE BEEN PLAYED, which is a
                  different fact from how many have been measured and the
                  only one on this page that is a RESULT. A rating is an
                  opinion the engine forms over many answers; a fixture is
                  ten questions with no help in them on one afternoon, and
                  it either happened or it did not. Shown only from one
                  upward: "0 chapters played" is a scoreboard for a season
                  that has not started. */}
              {d.playedIn.length > 0 && (
                <span style={{ ...MONO, fontSize:"max(12.4px, .86rem)", fontWeight: 800,
                               color: textSafe(PAL.sand) }}>
                  {d.playedIn.length} {d.playedIn.length === 1 ? "chapter" : "chapters"} played
                </span>
              )}
            </div>
            <div style={{ display: "grid", gap: ".7rem", alignContent: "start",
              gridTemplateColumns: narrow ? "1fr" : "repeat(auto-fill,minmax(min(320px, 100%),1fr))" }}>
            {d.chapters.map(c => (
              <Card key={c.n} hue={tierForRating(c.rating).color} pad=".7rem .8rem">
                <button type="button" onClick={() => { setSel(c.n); setView("map") }}
                  style={{ display: "flex", alignItems: "center", gap: ".55rem", width: "100%",
                    background: "transparent", borderTop: "none", borderRight: "none", borderLeft: "none", cursor: "pointer",
                    padding: "0 0 .5rem", marginBottom: ".2rem", textAlign: "left",
                    borderBottom: `2px solid ${tierForRating(c.rating).color}2e` }}>
                  <span style={{ width: 30, height: 30, borderRadius: 9, flexShrink: 0,
                    display: "grid", placeItems: "center", fontSize: "1rem",
                    background: `${tierForRating(c.rating).color}14`,
                    border: `1px solid ${tierForRating(c.rating).color}4d` }}>
                    {CHAPTERS[c.n].icon}</span>
                  <span style={{ minWidth: 0, flex: 1 }}>
                    <span style={{ display: "block", fontFamily: SERIF, fontSize: "1.08rem",
                      color: PAL.ink, lineHeight: 1.1 }}>{chName(CHAPTERS[c.n], c.n)}</span>
                    <span style={{ display: "block", ...MONO, fontSize:"max(12.4px, .8rem)",
                      letterSpacing: ".1em", textTransform: "uppercase", marginTop: ".15rem",
                      // THE TIER IN ITS OWN HUE, ON A WASH OF THAT HUE.
                      // 3.47 on the trained green and 2.88 on the novice
                      // sand at 12.8px. Same family as the map tiles: only
                      // the deepened value is guaranteed, and only against
                      // the paper, so the wash under these comes down too.
                      color: textSafe(tierForRating(c.rating).color), fontWeight: 800 }}>
                      {bandOf(c.rating).t.name}</span>
                  </span>
                  <span style={{ display: "flex", alignItems: "baseline", gap: ".35rem" }}>
                    <Delta v={c.delta}/>
                    <span style={{ ...MONO, fontSize: "1rem", fontWeight: 800,
                      color: textSafe(tierForRating(c.rating).color) }}>{c.rating}</span>
                  </span>
                </button>
                {/* ── THE RESULT, WHERE THE EVIDENCE IS ────────────────
                    A fixture played in this chapter, printed above the
                    skills rather than below them, because it is the one
                    line here that the reader earned in a single sitting
                    and the rest is an average of months. Best and last,
                    and when they are the same sitting it is said once:
                    "best 8 of 10, which was also the last" is a sentence
                    about bookkeeping and not about the reader. */}
                {c.fixtures.length > 0 && (() => {
                  const best = c.fixtures.reduce((a, m) => {
                    if (m.score !== a.score) return m.score > a.score ? m : a
                    if (m.ms != null && a.ms != null && m.ms !== a.ms) return m.ms < a.ms ? m : a
                    return a
                  })
                  const last = c.fixtures[0]
                  const same = best.at === last.at
                  return (
                    <div style={{ display: "flex", alignItems: "baseline", gap: ".45rem",
                                  flexWrap: "wrap", padding: ".1rem 0 .5rem",
                                  borderBottom: `1px solid ${PAL.line2}`, marginBottom: ".2rem" }}>
                      <span style={{ ...MONO, fontSize:"max(12.4px, .74rem)", fontWeight: 800,
                                     letterSpacing: ".12em", textTransform: "uppercase",
                                     color: textSafe(PAL.sand) }}>
                        {c.fixtures.length === 1 ? L("Fixture", "Partita") : L(`${c.fixtures.length} fixtures`, `${c.fixtures.length} partite`)}
                      </span>
                      <span style={{ ...MONO, fontSize: ".92rem", fontWeight: 800, color: PAL.ink }}>
                        {sayScore(best)}
                      </span>
                      <span style={{ fontSize: ".9rem", color: PAL.ink2 }}>
                        {same
                          ? <>{sayWhen(best.at)}{best.ms != null && <>, {sayMs(best.ms)}</>}</>
                          : <>{L("best · last", "migliore · ultima")} {sayScore(last)} {sayWhen(last.at)}</>}
                      </span>
                      {/* THE FORM GUIDE. Three results in a row, oldest on
                          the left, which is how every sport prints form and
                          the one shape that shows a direction rather than a
                          position. Best and last already say where the
                          reader stands; this says which way they are going,
                          and it only appears once there are three, because
                          two numbers are not a trend. */}
                      {c.fixtures.length >= 3 && (
                        <span style={{ display: "flex", alignItems: "center", gap: ".25rem" }}>
                          <span style={{ ...MONO, fontSize:"max(12.4px, .74rem)", fontWeight: 800,
                                         letterSpacing: ".1em", textTransform: "uppercase",
                                         color: PAL.ink2 }}>form</span>
                          {c.fixtures.slice(0, 3).reverse().map((m, i) => (
                            <span key={`f${i}`} style={{ ...MONO, fontSize:"max(12.4px, .86rem)",
                              fontWeight: 800, minWidth: 20, textAlign: "center",
                              borderRadius: 5, padding: "0 .2rem",
                              color: textSafe(PAL.sand),
                              background: `${PAL.sand}1c` }}>{m.score}</span>
                          ))}
                        </span>
                      )}
                    </div>
                  )
                })()}
                {c.skills.map(sk => <SkillRow key={sk.id} s={sk}
                  onOpen={x => askFor(c.n, x)}/>)}
              </Card>
            ))}
            </div>
          </div>
        )}

        {/* In Italian the screen is translated and the sentences on file are
            not yet: they are the beliefs, which arrive with the chapters. */}
        {view === "beliefs" && isIt() && d.beliefs.some(b => !chapterItalian(beliefSpine(b.id)?.mod).practice) && (

          <div role="note" style={{ gridColumn: "1 / -1", fontSize: ".95rem", color: PAL.ink2,
                                    lineHeight: 1.45, padding: ".45rem .7rem", borderRadius: 10,
                                    background: `${PAL.clay}0d`, border: `1px solid ${PAL.clay}2e` }}>
            Alcune di queste frasi sono ancora in inglese: arrivano tradotte insieme ai loro capitoli.
          </div>
        )}
        {view === "beliefs" && (
          d.beliefsOnFile > 0 && d.beliefs.length === 0
            ? <BeliefsOnTheWay count={d.beliefsOnFile} failed={beliefWordingFailed}
                where={beliefChapters(myBeliefIds)}/>
          : d.beliefs.length === 0
            ? <Empty hue={PAL.clay} title={L("Nothing of yours is on file.", "Nel fascicolo non c'è niente di tuo.")}
                line={L("A wrong answer here is not a mark, it is evidence of a particular idea. When one of those ideas turns up twice, the sentence you are acting on appears here with the line that breaks it.", "Qui una risposta sbagliata non è un voto, è la prova di un'idea precisa. Quando una di queste idee si presenta due volte, la frase su cui stai agendo compare qui insieme alla riga che la smonta.")}
                preview={<SampleBelief/>}
                cta={d.chapters.length ? L(`Keep training in ${CHAPTERS[firstCh].short || CHAPTERS[firstCh].name} \u2192`, `Continua ad allenarti in ${chName(CHAPTERS[firstCh], firstCh, true)} \u2192`) : undefined}
                onStart={() => openCh(firstCh)}/>
            // THE LAST CONTROL IN HERE HAS TO BE ABLE TO CLEAR THE EDGE.
            // On a phone this column scrolls and the panel ends with "open
            // the repair", which is the one press this whole screen exists
            // to offer. With nothing under it the button could only ever
            // reach the bottom edge of the scroller, where it sat sliced in
            // half against the footer. A screen's worth of nothing after it
            // is what lets it come up into the middle of the view, which is
            // where a thumb is.
            : <div style={{ display: "flex", flexDirection: "column", minHeight: 0,
                            overflowY: "auto",
                            paddingBottom: narrow ? "5rem" : 0 }}>
              {/* The one object on this site somebody would post. It is a
                  row above the list rather than a button on a single
                  belief, because the thing worth sharing is the SET: one
                  sentence is a slip, four of them in a column is a portrait
                  of how somebody thinks. It renders nothing until there is
                  at least one belief on file. */}
              <BeliefShare narrow={narrow}/>
              {/* ON A PHONE THIS PANEL WAS SHOWING ITS HEADINGS AND NOTHING
                  ELSE. Two panes side by side is a desktop arrangement: at
                  one column the grid still handed both rows a share of a
                  fixed height, the card's own scroll region was allowed to
                  shrink below its content, and it collapsed to zero. A
                  reader on a phone got "what breaks it" with a blank line
                  under it, which is the one sentence the whole screen is
                  built to deliver. At one column the two rows now take the
                  height they need and the COLUMN scrolls, which is what a
                  phone does anyway. The desktop arrangement is untouched. */}
              {/* The phone column scrolls, and its bottom edge was cutting a
                  line of the refutation in half, which reads as a broken
                  render rather than as more text below. Same fade as the
                  panel uses on a desktop, for the same reason. */}
              {/* ONE SCROLLBAR FOR THE VIEW, AND NONE INSIDE IT.
                  There were three boxes here that could scroll: the column
                  on a phone, the list of sentences, and the refutation
                  itself, each with a fade over its bottom edge to admit
                  that it was cutting a line in half. Simone, on the
                  refutation: the sidebar you need to scroll to read it is
                  annoying, organise it so it is not there.
                  He is right, and the cure is not a smaller panel: it is
                  that a reading panel should never have been a scroll box.
                  The view scrolls now, the way the page under it does, and
                  everything inside it is as tall as what it holds. */}
              <div style={narrow
                ? { display: "block" }
                : { display: "grid", alignItems: "start",
                    gridTemplateColumns: "minmax(0,1fr) minmax(0,1.1fr)", gap: "1rem" }}>
                <div style={{ display: "flex",
                              flexDirection: "column", gap: ".55rem", padding: "2px",
                              marginBottom: narrow ? ".6rem" : 0 }}>
                  {d.beliefs.map((b, i) => {
                    const on = (belief ?? 0) === i
                    return (
                      <motion.button key={b.id} type="button"
                        onClick={() => {
                          setBelief(i)
                          if (!narrow) return
                          // After the state lands, so the panel is the chosen
                          // one before it is scrolled to. The row going off
                          // screen is what makes the panel quote the sentence
                          // back, which is the whole reason that quote exists.
                          setTimeout(() => {
                            try {
                              panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
                            } catch {}
                          }, 60)
                        }}
                        ref={on ? rowRef : undefined}
                        whileHover={{ y: -2, boxShadow: `0 12px 26px ${PAL.clay}26` }}
                        whileTap={{ y: 0, scale: .99 }}
                        transition={{ type: "spring", stiffness: 420, damping: 30 }}
                        style={{
                          position: "relative", overflow: "hidden", textAlign: "left",
                          cursor: "pointer", borderRadius: 14, padding: ".65rem .8rem",
                          display: "flex", flexDirection: "column", gap: ".3rem", flexShrink: 0,
                          // Everything small on this card is clay on a clay
                          // wash, and every one of them measured between 4.0
                          // and 4.45 against the 4.5 that thirteen pixels
                          // needs. The wash comes down on both states.
                          // THREE ROWS IN ONE COLOUR ARE THREE ROWS NOBODY
                          // READS. Simone: all the same colour and
                          // monotonous in the way they are written. Every
                          // part of these carried the clay, selected or
                          // not, so the one that IS selected had nothing
                          // left to say it with and the sentences, which
                          // are the only content here, were the quietest
                          // thing on them. The colour is now the selection
                          // and nothing else: the chosen row keeps the
                          // rail, the wash and the border, and the rest sit
                          // on the paper with a hairline.
                          background: on
                            ? `linear-gradient(158deg, ${PAL.clay}1c, ${PAL.card} 70%)`
                            : PAL.card,
                          border: `1.5px solid ${on ? PAL.clay : PAL.line}`,
                          boxShadow: on ? `0 10px 26px ${PAL.clay}2e, inset 0 1px 0 #ffffffcc`
                                        : `0 2px 8px #1a181410, inset 0 1px 0 #ffffffcc` }}>
                        {on && <span style={{ position: "absolute", left: 0, top: 0, bottom: 0,
                          width: 4,
                          background: `linear-gradient(180deg, ${PAL.clay}, ${PAL.clay}66)` }}/>}
                        <span style={{ display: "flex", alignItems: "center", gap: ".45rem" }}>
                          {/* numbered, so three sentences in a column are
                              three things rather than a paragraph */}
                          <span style={{ width: 22, height: 22, borderRadius: 7, flexShrink: 0,
                            display: "grid", placeItems: "center", ...MONO, fontSize:"max(12.4px, .82rem)",
                            fontWeight: 800, color: on ? "#fff" : PAL.ink2,
                            background: on ? whiteOn(PAL.clay) : "transparent",
                            border: `1px solid ${on ? PAL.clay : PAL.line}` }}>
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <span style={{ ...MONO, fontSize:"max(12.4px, .82rem)", letterSpacing: ".09em",
                            textTransform: "uppercase", color: PAL.ink2, fontWeight: 700 }}>
                            {skillLabel(b.m.skill)}
                          </span>
                          <span style={{ marginLeft: "auto" }}>
                            <Chip hue={on ? PAL.clay : PAL.ink3}>
                              {(b.hits || 1) === 1 ? L("once", "una volta") : (b.hits || 1) === 2 ? L("twice", "due volte")
                                : L(`${b.hits} times`, `${IT_TIMES[b.hits] || b.hits} volte`)}
                            </Chip>
                          </span>
                        </span>
                        <span style={{ fontFamily: SERIF, fontSize: "1.16rem",
                                       fontWeight: on ? 700 : 600, color: PAL.ink,
                                       lineHeight: 1.34, letterSpacing: "-0.01em" }}>
                          {b.m.you}
                        </span>
                      </motion.button>
                    )
                  })}
                </div>
                {(() => {
                  const b = d.beliefs[belief ?? 0] || d.beliefs[0]
                  const sk = d.all.find(x => x.id === b.m.skill)
                  return (
                    <div ref={panelRef} style={{ alignSelf: "start", scrollMarginTop: ".5rem" }}>
                    <Card hue={PAL.clay} pad="1.1rem" style={{ display: "flex",
                      flexDirection: "column", gap: ".7rem" }}>
                      {/* THE PANEL SAYS WHICH ONE IT IS, BUT ONLY WHERE THE
                          LIST CANNOT. It opened straight into "what breaks
                          it", so a reader on a phone, who has scrolled the
                          row out of sight, had to hold the sentence in their
                          head while reading the refutation of it. That is
                          why the quote was added and it is still right
                          there. On a wide screen it is wrong: the list sits
                          in the next column with that very row highlighted,
                          so the quote put the same fourteen words on screen
                          twice, a hand's width apart, and the footer's "one
                          to close" made it three. Measured at 1280 with a
                          record on file. The home page learned the same
                          lesson about the same sentence. */}
                      {narrow && rowAway && (
                        <div style={{ display: "flex", gap: ".6rem", alignItems: "flex-start" }}>
                          <span aria-hidden="true" style={{ fontFamily: SERIF, fontSize: "2.4rem",
                            lineHeight: .8, color: `${PAL.clay}66`, flexShrink: 0 }}>“</span>
                          <span style={{ fontFamily: SERIF, fontSize: "1.12rem", color: PAL.ink2,
                            lineHeight: 1.38, fontStyle: "italic" }}>{b.m.you}</span>
                        </div>
                      )}
                      {/* The pair of eyebrows in this card were 9.9px, which
                          is smaller than anything else on the screen and
                          below any floor worth having. Both raised together,
                          because two labels doing the same job at two sizes
                          is worse than either size on its own. */}
                      <span style={{ ...MONO, fontSize:"max(12.4px, .88rem)", letterSpacing: ".12em",
                        textTransform: "uppercase", color: PAL.clay, fontWeight: 800,
                        borderTop: `1px solid ${PAL.clay}2e`, paddingTop: ".7rem" }}>
                        {L("what breaks it", "cosa la smonta")}</span>
                      {/* top-aligned: centring it left a hand's width of
                          nothing above the sentence and the same below, and
                          the reader's eye starts at the top of a panel */}
                      {/* A SCROLL BOX CUTS WHEREVER IT LIKES, INCLUDING THROUGH
                          THE WAIST OF A LINE. Once the type in here came up to
                          a readable size the content stopped fitting on a
                          desktop, and the last visible line was sliced in half
                          horizontally, which reads as a rendering fault rather
                          than as more text below. The fade says continues, and
                          it sits over the padding rather than over a word when
                          the reader reaches the end. */}
                      <div style={{ position: "relative" }}>
                        <div style={{ fontFamily: SERIF, fontSize: "1.28rem", lineHeight: 1.45,
                                      color: PAL.ink, maxWidth: "46ch" }}>{b.m.but}</div>
                        {/* AND THEN WHY IT MATTERS ANYWHERE. Everything above
                            this line is about the mathematics: the sentence
                            the reader is acting on, and the reason it fails.
                            Both are true and neither gives a reader outside a
                            maths lesson any reason to care. The line below
                            names the place in the world where holding this
                            belief costs something, which is the whole point
                            of keeping a catalogue of beliefs rather than a
                            column of marks. It renders nothing when a belief
                            has no line on file. */}
                        {worldFor(b.id) && (
                          <div style={{ marginTop: ".9rem", paddingTop: ".8rem",
                            borderTop: `1px dashed ${PAL.line2}` }}>
                            <div style={{ ...MONO, fontSize:"max(12.4px, .88rem)", letterSpacing: ".12em",
                              textTransform: "uppercase", color: PAL.sage, fontWeight: 800,
                              marginBottom: ".45rem" }}>{L("where it costs you", "dove ti costa")}</div>
                            <div style={{ fontSize: "1.2rem", lineHeight: 1.55,
                              color: PAL.ink2, maxWidth: "46ch" }}>{worldFor(b.id)}</div>
                          </div>
                        )}
                      </div>
                      {/* TWO GREY FOOTNOTES IN A ROW, AT THE SMALLEST SIZE ON
                          THE SCREEN, SAYING TWO DIFFERENT KINDS OF THING.
                          One was the damage (which skill this costs, and
                          what that skill is worth today) and the other was
                          the way out (what the repair actually opens). They
                          were stacked, identically styled, directly above a
                          full-width solid button, so the last thing a reader
                          met before pressing was two lines of mouse type.
                          They are one block now, with the damage on its own
                          row in reading size and the way out as the line
                          under it, which is also the order they happen in. */}
                      <div style={{ borderRadius: 13, border: `1px solid ${PAL.line2}`,
                        background: `linear-gradient(150deg, ${PAL.clay}0a, ${PAL.card} 72%)`,
                        padding: ".65rem .8rem" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: ".5rem",
                                      flexWrap: "wrap" }}>
                          <span style={{ ...MONO, fontSize:"max(12.4px, .8rem)", letterSpacing: ".12em",
                            textTransform: "uppercase", color: PAL.ink2, fontWeight: 800 }}>
                            {L("it corrupts", "che rovina")}
                          </span>
                          <span style={{ fontFamily: SERIF, fontSize: "1.06rem", fontWeight: 700,
                                         color: PAL.ink, minWidth: 0 }}>
                            {skillLabel(b.m.skill)}
                          </span>
                          {sk && <span style={{ marginLeft: "auto" }}>
                            <Chip hue={tierForRating(sk.rating).color}>{sk.rating}</Chip>
                          </span>}
                        </div>
                        {b.m.fix?.what && (
                          <div style={{ fontSize: ".98rem", color: PAL.ink2, lineHeight: 1.5,
                                        marginTop: ".4rem" }}>
                            {L(<>The repair opens on {b.m.fix.what}.</>, <>La riparazione si apre su {b.m.fix.what}.</>)}
                          </div>
                        )}
                      </div>
                      <Btn weight="solid" hue={PAL.clay} wide size="lg"
                        onClick={() => onOpenRepair
                          ? onOpenRepair(b.id)
                          : openCh(b.m.fix?.mod, b.m.fix?.slide)}>
                        {L("open the repair →", "apri la riparazione →")}
                      </Btn>
                      {/* Only six beliefs have a trial written for them. The
                          button appears for those six and nowhere else, so it
                          never opens a page that has to say "nothing yet". */}
                      {onPutToWork && CLAIM_IDS.includes(b.id) && (
                        <Btn weight="soft" hue={PAL.sage} wide mono size="sm"
                          onClick={() => onPutToWork(b.id)}>
                          {L("put it on trial →", "mettila sotto processo →")}
                        </Btn>
                      )}
                    </Card>
                    </div>
                  )
                })()}
              </div>
              </div>
        )}
        </div>
      </div>

      <DoorSheet to={door} onClose={() => setDoor(null)}
        onLearn={() => { const n = door.n; setDoor(null); openCh(n) }}
        onPractice={() => { const n = door.n; setDoor(null); openCh(n, undefined, "practice") }}/>

      {/* ── what to do next, as buttons, always there ── */}
      <footer style={{ display: "flex", gap: ".6rem", alignItems: "stretch",
                       padding: narrow ? ".55rem .7rem" : ".7rem 1.1rem",
                       borderTop: `1px solid ${PAL.line}`,
                       background: `linear-gradient(0deg, #ffffff, ${PAL.card})`,
                       boxShadow: "0 -6px 18px #1a18140a", flexShrink: 0 }}>
        {d.weakest && <Action narrow={narrow} hue={PAL.warm} mark="↑" label={L("best next hour", "dove rende di più")}
          note={d.weakest.label}
          onClick={() => askFor(d.weakest.chapter, d.weakest)}/>}
        {/* A NOTE THAT CLAMPS AFTER TWELVE CHARACTERS IS NOT A NOTE. Three
            of these sit side by side, so on a phone each gets about a third
            of 390px and two lines: "Analytic Geometry 2D 1018" came out as
            "Analytic Geo..." and the rating, which is the point of the cell,
            never arrived. The short chapter name and the number fit. The
            full name stays where there is room for it. */}
        {d.chapters[0] && <Action narrow={narrow} hue={PAL.sage} mark="★" label={L("your best", "il tuo migliore")}
          note={`${chName(CHAPTERS[d.chapters[0].n], d.chapters[0].n, narrow)} ${d.chapters[0].rating}`}
          onClick={() => { setSel(d.chapters[0].n); setView("shape") }}/>}
        {/* Not when it points at what is already open. On the beliefs tab
            with the first one selected, this cell quoted the sentence a
            third time and its press changed nothing, which is the definition
            of a dead control. On any other tab, or with another belief
            selected, it is a real shortcut and stays. */}
        {d.beliefs[0] && !(view === "beliefs" && (belief ?? 0) === 0) && (
          <Action narrow={narrow} hue={PAL.clay} mark="!" label={L("one to close", "una da chiudere")}
            /* Same reason: a belief is a whole sentence, and on a phone the
               cell showed "A discrimina..." which names nothing. The skill
               it corrupts is what identifies it at that size, and the
               sentence itself is one press away. */
            note={narrow ? skillLabel(d.beliefs[0].m.skill) : d.beliefs[0].m.you}
            onClick={() => { setBelief(0); setView("beliefs") }}/>
        )}
        {/* A footer with nothing in it is a screen that has stopped offering
            anything. Before the first answer there is exactly one thing worth
            doing, so that is what it says. */}
        {!d.weakest && !d.chapters[0] && !d.beliefs[0] && (
          <Action narrow={narrow} hue={PAL.warm} mark="→" label={L("start here", "parti da qui")}
            note={`${chName(CHAPTERS[firstCh], firstCh)}, ${(() => { try { return getProgress().profile?.level } catch { return null } })()
                    ? L("the first of your season", "il primo della tua stagione") : L("a good way in", "un buon punto d'ingresso")}`}
            onClick={() => openCh(firstCh)}/>
        )}
      </footer>
    </div>
  )
}

// One of the three things worth doing, as a pressable card that names the
// real skill or chapter it opens rather than giving advice about it.
function Action({ label, note, hue, onClick, narrow, mark }) {
  return (
    <motion.button type="button" onClick={onClick}
      whileHover={{ y: -2, boxShadow: `0 12px 26px ${hue}2e` }}
      whileTap={{ y: 0, scale: .99 }}
      transition={{ type: "spring", stiffness: 420, damping: 30 }}
      style={{ display: "flex", alignItems: "center",
        gap: ".65rem", flex: 1, minWidth: 0, cursor: "pointer", textAlign: "left",
        position: "relative", overflow: "hidden", borderRadius: 13,
        padding: narrow ? ".45rem .55rem .45rem .7rem" : ".55rem .8rem .55rem .9rem",
        background: `linear-gradient(158deg, ${hue}10, ${PAL.card} 72%)`,
        border: `1.5px solid ${hue}4d`,
        boxShadow: `0 4px 14px ${hue}1a, inset 0 1px 0 #ffffffcc` }}>
      <span style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 4,
        background: `linear-gradient(180deg, ${hue}, ${hue}66)` }}/>
      {/* a mark, so the three are told apart before they are read */}
      {!narrow && (
        <span style={{ width: 30, height: 30, borderRadius: 10, flexShrink: 0,
          // THE DEEPENED HUE IS GUARANTEED AGAINST THE PAPER, NOT AGAINST A
          // WASH OF ITSELF. On the clay mark the 11% tint under it left the
          // glyph at 4.41 against the 4.5 it needs. The tint comes down,
          // which costs nothing: the medallion is read by its border.
          display: "grid", placeItems: "center", background: `${hue}08`,
          border: `1px solid ${hue}5c`, ...MONO, fontSize: ".95rem", fontWeight: 800,
          color: textSafe(hue) }}>{mark}</span>
      )}
      <span style={{ minWidth: 0, flex: 1 }}>
        {/* The label used to be nowrap at .62rem, under ten pixels, because
            three of these sit side by side on a phone. Legible first: at
            .8rem it is allowed to take a second line instead. */}
        {/* The hue as a FILL is this bar's left edge and its mark; the hue
            as TYPE is this word, and read off a screenshot of the phone
            layout it measured 3.80:1 at 12.8px on the bar's own wash. The
            edge and the mark keep the raw accent. */}
        <span style={{ display: "block", ...MONO, fontSize:"max(12.4px, .8rem)", letterSpacing: ".11em",
          textTransform: "uppercase", color: textSafe(hue), fontWeight: 700,
          whiteSpace: narrow ? "normal" : "nowrap", lineHeight: 1.25 }}>{label}</span>
        <span style={{ display: "-webkit-box", fontFamily: SERIF,
          fontSize: narrow ? ".95rem" : "1rem", color: PAL.ink,
          lineHeight: 1.22, maxWidth: "100%", WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical", overflow: "hidden" }}>{note}</span>
      </span>
    </motion.button>
  )
}
