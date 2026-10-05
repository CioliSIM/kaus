// SkillsPage.jsx: the map of the reader's mathematical mind.
//
// The page is a hierarchy, not a run of blocks of equal weight.
//
//   THE SHAPE is the instrument, not an illustration. Every point is
//   clickable, and clicking one is how the page is read. It is the biggest
//   thing here by a distance.
//
//   ONE SKILL AT A TIME sits under it: whichever point is selected, opened
//   out properly, the ladder it is climbing, its whole curve, what it is
//   doing to the average. One panel that changes, not six identical cards.
//
//   THE LADDER is the index: every skill as a single dense line, ranked, so
//   the whole set is visible and any of it reachable. Small on purpose.
//
//   THE SHELF closes it, compact, earned things first.
//
// Nothing here invents data. Radius is rating, colour is the tier the rating
// falls in, every point on the figure is the same size, and a skill with no
// history draws no curve rather than a fake flat one.
import { Fragment, useEffect, useMemo, useRef, useState, useId } from "react"
import { motion, AnimatePresence, MotionConfig } from "framer-motion"
import { getAllSkills, tierForRating, getOverallRating, TIERS, ACHIEVEMENTS,
  getUnlockedAchievements } from "./useSkillRating"
// The belief layer sits below the shape on purpose: a sentence a reader can
// argue with is worth more than a rating that moved by nine points, but it
// only lands once they have seen the shape it is talking about.
import Coach, { PiSays } from "./Coach"
import { textSafe } from "./PlayCard"
import MisconceptionsPanel from "./MisconceptionsPanel"
// The analysis that leads the page: the growth curve and the chapter
// profile, both read off the same store the figure below draws from.
import MindProfile from "./MindProfile"
import ReadTheMistake from "./ReadTheMistake"
// Which chapter a skill belongs to. The figure groups by it, the index below
// groups by it, and the count of what exists comes from it.
import { CHAPTER_SIZE, TOTAL_SKILLS, chapterOf, chapterMeta, chapterColor,
  groupByChapter, CHAPTERS, SKILL_CHAPTER } from "./skillChapters"

const MONO = { fontFamily: "'DM Mono',monospace" }
const SERIF = "'Fraunces',serif"
// The rating window the LADDER is drawn against, fixed, because the ladder is
// the same for everybody. The SHAPE gets its own window, computed from the
// reader's own numbers: a fixed 800-1950 leaves a set of ratings between 972
// and 1420 using barely half the radius, so the figure sits in a small knot
// in the middle of a big empty circle. The rings move with the window, so
// nothing is misread: they are still the real tier boundaries, just not
// always all of them.
const R_MIN = 800, R_MAX = 1950
// What a skill was rated at a given moment, read off its own history. Falls
// back to the earliest entry there is, which is honest: for a skill practised
// for the first time yesterday, "before" means where it started.
const WEEK = 7 * 24 * 60 * 60 * 1000
function ratingAt(skill, cutoff) {
  const h = skill.history
  if (!h || !h.length) return skill.rating
  let v = null
  // Every date in the store is an ISO string and every cutoff computed in
  // the app is a number, and comparing a string with a number using <= is
  // always false in JavaScript rather than an error. Parsing the date first
  // is what keeps "moved this week" a seven-day figure instead of an
  // all-time one.
  for (const p of h) {
    const t = typeof p.date === "number" ? p.date : Date.parse(p.date)
    if (Number.isFinite(t) && t <= cutoff) v = p.rating
  }
  return v === null ? h[0].rating : v
}
// The window is computed from whatever the figure is currently drawing, which
// is not always a list of skills: from outside it is a list of chapter
// averages. Both helpers take plain numbers, and the rings the page prints
// under the figure come from the same call the figure itself makes, so the
// two cannot disagree.
export function ringsForValues(rs) {
  if (!rs.length) return []
  const [d0, d1] = domainForValues(rs)
  return TIERS.filter(t => t.min > d0 && t.min < d1)
}
function domainForValues(rs) {
  if (!rs.length) return [R_MIN, R_MAX]
  const lo = Math.min(...rs), hi = Math.max(...rs)
  const pad = Math.max(70, (hi - lo) * 0.28)
  let d0 = Math.max(0, lo - pad), d1 = hi + pad * 0.7
  // A window drawn purely from the data can contain no tier boundary at all,
  // which is what a reader with a single skill gets: a lone dot on an empty
  // field with no rings and nothing to read it against. Widen just enough to
  // put a boundary on either side of the reader.
  const inside = TIERS.filter(t => t.min > d0 && t.min < d1)
  if (inside.length < 2) {
    const below = [...TIERS].reverse().find(t => t.min <= lo)
    const above = TIERS.find(t => t.min > hi)
    if (below) d0 = Math.min(d0, below.min - 28)
    if (above) d1 = Math.max(d1, above.min + 28)
    else d1 = Math.max(d1, hi + 120)
  }
  return [d0, d1]
}

// ── how much a number is allowed to claim ──────────────────────────────────
// With 193 skill tags, the lowest number on the page is almost always the one
// with the least evidence behind it, so a page that always opens on the
// minimum is a page that always opens on noise.
//
// The rating engine moves a new skill by a wide K of 48 per answer and
// narrows to 32 and then 18 as evidence accumulates, so a skill with one
// answer sits a long way from where it started and carries no information
// beyond right or wrong. These three bands are what the page uses to decide
// what it is allowed to say: below four answers nothing is ranked, below
// eight nothing is called solid, and at eight or more the number is treated
// as a measurement.
const MEASURED_AT = 8, PROVISIONAL_AT = 4
export function evidenceOf(sk) {
  const n = (sk && sk.attempts) || 0
  if (n >= MEASURED_AT) return { level: "measured", n, tag: "measured", solid: true }
  if (n >= PROVISIONAL_AT) return { level: "provisional", n, tag: "provisional", solid: false }
  return { level: "untested", n, tag: n === 0 ? "not asked yet" : "barely tested", solid: false }
}
// the ids whose numbers have earned the right to be compared with each other
export function ranked(skills, ids) {
  return ids.filter(id => (skills[id].attempts || 0) >= PROVISIONAL_AT)
}

// With 193 skills a rank is regularly 3, 21 or 22, and "3th of 193" is
// English rather than arithmetic, but it is the kind of thing a reader
// notices first.
export function ordinal(n) {
  const v = n % 100
  if (v >= 11 && v <= 13) return `${n}th`
  return `${n}${["th", "st", "nd", "rd"][n % 10] || "th"}`
}

// 193 tags go through this, and title-casing every word would print
// "Rule Of 72", "Gcd" and "3d Distance". Small joining words stay down
// unless they open the name, and the handful of tags that are really
// initials come back as initials.
const SMALL = new Set(["of", "by", "the", "at", "as", "with", "in", "to", "for",
  "and", "vs", "on", "from"])
const CAPS = { gcd: "GCD", lcm: "LCM", "2d": "2D", "3d": "3D", i: "I", ln: "ln" }
export function skillLabel(id) {
  if (!id) return "Unknown skill"
  return id.split("-").map((w, i) => CAPS[w]
    || (i > 0 && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1))).join(" ")
}

// ── the shape ───────────────────────────────────────────────────────────────
// A label sits on a clean outer ring rather than at the point's own radius
// and anchored outward, which is what sent a long name like "Quadratic
// Formula" on the right rim past the edge of the viewBox. Names break into
// two balanced lines and the frame is padded by the longest line it actually
// has to hold.
function wrap2(s) {
  if (s.length <= 12) return [s]
  const w = s.split(" ")
  if (w.length === 1) return [s]
  let best = 1, bestScore = Infinity
  for (let i = 1; i < w.length; i++) {
    const d = Math.abs(w.slice(0, i).join(" ").length - w.slice(i).join(" ").length)
    if (d < bestScore) { bestScore = d; best = i }
  }
  return [w.slice(0, best).join(" "), w.slice(best).join(" ")]
}

// The label ring is a desktop thing. On a 390px phone the whole figure is
// 350px wide, so a 15.5px label scales down to about six pixels on glass,
// which no reader can make out. Below 620 the names come off, the frame
// loses its padding and the figure gets the full width; the list underneath
// does the naming, and it has more to say than a label ever did.
function useNarrow(px = 620) {
  const [n, setN] = useState(() => {
    try { return window.matchMedia(`(max-width:${px}px)`).matches } catch { return false }
  })
  useEffect(() => {
    let m
    try { m = window.matchMedia(`(max-width:${px}px)`) } catch { return }
    const on = e => setN(e.matches)
    setN(m.matches)
    if (m.addEventListener) m.addEventListener("change", on); else m.addListener(on)
    return () => {
      if (m.removeEventListener) m.removeEventListener("change", on); else m.removeListener(on)
    }
  }, [px])
  return n
}

// ── what the figure is drawn from ───────────────────────────────────────────
// One spoke per skill is unreadable somewhere around fifteen, and there are
// 193 skill tags in the app. So the figure is not a list of skills, it is a
// list of POINTS, and what a point stands for depends on where the reader is
// standing.
//
//   From outside, a point is a CHAPTER: its radius is the mean of the skills
//   actually practised in it, so twenty-two points is the most the figure can
//   ever hold.
//
//   Click one and the same figure is redrawn with one point per skill in that
//   chapter. No chapter has more than thirteen.
//
// A reader who has practised only one chapter never sees the outer level at
// all, because a figure with one point is not a figure. They get their skills
// directly.
export function viewNodes(skills, ids, zoom) {
  const groups = groupByChapter(ids)
  const chs = [...groups.keys()]
  const mean = list => list.length
    ? list.reduce((a, id) => a + skills[id].rating, 0) / list.length : 0
  if (chs.length >= 1 && !(zoom && groups.has(zoom))) {
    // All twenty-two chapters are drawn, always. Drawing only the chapters
    // with work in them makes a degenerate figure: two chapters are two
    // points, and two points on a circle are a straight line through the
    // middle. A polygon needs three.
    //
    // The chapters with work in them push out; the rest sit at the centre as
    // a small dark core. So the shape is never degenerate, it is never the
    // same twice, and it says the true thing at a glance. It also answers,
    // without a word of copy, where the rest of the skills are: they are the
    // directions nothing has reached yet.
    const all = Object.keys(CHAPTERS).map(Number).sort((a, b) => a - b)
    const seen = new Set(chs.filter(n => n > 0))
    const live = all.filter(n => seen.has(n))
    const rest = all.filter(n => !seen.has(n))
    // The spokes are dealt out rather than listed. Chapter order round the
    // circle carries no meaning (chapter 3 is not "next to" chapter 4 in any
    // sense the figure cares about), but it decides whether the figure is
    // readable: two worked chapters that happen to be 1 and 2 would put the
    // whole shape in a single sliver at twelve o'clock with every other
    // direction empty behind it. The chapters with work in them are spaced
    // evenly around the circle and the untouched ones fill the gaps between
    // them, so the figure opens out into the shape it was always describing.
    const order = new Array(all.length).fill(null)
    live.forEach((n, i) => { order[Math.round(i * all.length / live.length)] = n })
    let k = 0
    for (let i = 0; i < order.length; i++) if (order[i] === null) order[i] = rest[k++]
    if (chs.includes(0)) order.push(0)
    return {
      level: "chapter", chapter: null, chapters: chs, sole: false,
      nodes: order.map(n => {
        const list = groups.get(n) || []
        const virgin = list.length === 0
        return {
          key: `ch${n}`, ch: n, list, virgin,
          label: n === 0 ? "Elsewhere" : chapterMeta(n).short,
          full: n === 0 ? "Elsewhere" : chapterMeta(n).name,
          rating: virgin ? 0 : mean(list), touched: list.length,
          size: CHAPTER_SIZE[n] || list.length,
          tries: list.reduce((a, id) => a + (skills[id].attempts || 0), 0),
          before: cut => virgin ? 0
            : list.reduce((a, id) => a + ratingAt(skills[id], cut), 0) / list.length,
        }
      }),
    }
  }
  const only = zoom && groups.has(zoom) ? zoom : chs[0]
  const list = groups.get(only) || []
  return {
    level: "skill", chapter: only, chapters: chs, sole: chs.length < 2,
    nodes: list.map(id => ({
      key: id, id, label: skillLabel(id), full: skillLabel(id),
      rating: skills[id].rating, touched: 1, size: 1,
      tries: skills[id].attempts || 0,
      before: cut => ratingAt(skills[id], cut),
    })),
  }
}

export function MindShape({ ids, skills, picked, onPick, zoom, onZoom, openCh,
  ink, ink2, bdr, card, dark, compact, noLabels }) {
  const uid = useId().replace(/:/g, "")
  const C = 260, MAXR = compact ? 196 : 206
  // The centre badge has a radius of 42, so the untouched core has to sit
  // clear of it: drawn any smaller it hides underneath the badge and the
  // figure reads as a few spikes growing out of nothing. The rated points
  // start well outside the core, so the push outward is a real distance
  // rather than a few pixels.
  const CORE = 52
  const BADGE = 42
  const view = viewNodes(skills, ids, zoom)
  const isCh = view.level === "chapter"
  // A chapter nobody has entered has no rating, so it must not go anywhere
  // near the window the radius is computed from: one untouched chapter
  // reading as zero would flatten every real one onto the rim. Untouched
  // spokes sit at a fixed small radius instead, a dark core the real points
  // push out of.
  const rated = view.nodes.filter(n => !n.virgin).map(n => n.rating)
  const [D0, D1] = domainForValues(rated.length ? rated : view.nodes.map(n => n.rating))
  // with a dark core in the middle the lowest rated point has to start
  // outside it, or "further out is stronger" is a claim the drawing
  // contradicts
  const hasCore = view.level === "chapter" && view.nodes.some(n => n.virgin)
  const MINR = hasCore ? 78 : 52
  const at = v => MINR + Math.max(0, Math.min(1, (v - D0) / (D1 - D0))) * (MAXR - MINR)
  const cut = Date.now() - WEEK

  const pts = view.nodes.map((nd, i) => {
    const a = (i / view.nodes.length) * Math.PI * 2 - Math.PI / 2
    const r = nd.virgin ? CORE : at(nd.rating)
    const was = nd.virgin ? 0 : nd.before(cut)
    return { ...nd, a, r, was, x: C + Math.cos(a) * r, y: C + Math.sin(a) * r,
      t: nd.virgin ? null : tierForRating(nd.rating) }
  })
  const poly = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")
  // The shape a week ago, behind the shape now. The figure stops being a
  // snapshot and becomes the thing it is actually about: a mind that moves.
  const thenPoly = pts.map(p => {
    const r = p.virgin ? CORE : at(p.was)
    return `${(C + Math.cos(p.a) * r).toFixed(1)},${(C + Math.sin(p.a) * r).toFixed(1)}`
  }).join(" ")
  const moved = pts.filter(p => !p.virgin && Math.abs(p.rating - p.was) >= 8).length

  // The scope's own number in the middle: the whole mind from outside, the
  // chapter's own mean once you are inside one.
  const inChapter = view.level === "skill" && !view.sole
  const live = pts.filter(p => !p.virgin)
  const chMean = live.length
    ? Math.round(live.reduce((a, p) => a + p.rating, 0) / live.length) : 0
  const centre = inChapter ? chMean : getOverallRating()
  const cTier = tierForRating(centre)

  // Which point the panel below is open on. At chapter level the panel is
  // about a chapter of its own, so the ring follows that; inside a chapter it
  // follows the open skill.
  const openKey = isCh
    ? (openCh ? `ch${openCh}` : picked ? `ch${chapterOf(picked)}` : null)
    : picked
  const sel = pts.find(p => p.key === openKey)
  // The dented point is only worth marking when its number has answers behind
  // it. A skill answered once sits wherever luck put it, and drawing a dotted
  // "if this came out" shape around it invents a project out of noise.
  // Chapter points are averages of several skills, so they always qualify.
  const real = isCh ? live : pts.filter(p => p.tries >= PROVISIONAL_AT)
  const weak = real.length >= 3 ? real.reduce((a, b) => (b.rating < a.rating ? b : a)) : null

  // The figure is still. Nothing lights up or grows under the cursor; the one
  // thing it marks is which point the panel below is open on, and it marks
  // that with a ring that does not move.
  //
  // The label ring survives to twenty-two points by alternating two radii and
  // dropping one type step. Twenty-two chapter points with no names on them
  // are twenty-two anonymous numbers: a point that cannot say its own name is
  // not a chapter, it is a dot.
  const labelled = pts.filter(p => !p.virgin)
  const labels = !compact && !noLabels && labelled.length <= 22
  const many = labelled.length > 14
  // the type shrinks one step past fourteen points, and neighbours alternate
  // between two label radii so the pairs that would have collided at the top
  // and the bottom of the circle are pulled apart instead
  const LF = many ? 13.5 : 15.5, NF = many ? 15 : 17, LH = Math.round(LF + 3.5)
  // with two labels out of twenty-two spokes the pair lands side by side at
  // the top of the circle, so the stagger has to be BIGGER when there are few
  // of them, not smaller
  const stag = labelled.length <= 6 ? 62 : (labelled.length > 10 ? (many ? 46 : 38) : 30)
  const padX = labels && labelled.length
    ? Math.max(...labelled.map(p => Math.max(...wrap2(p.label).map(l => l.length)))) * (LF * 0.6)
      + 16 + stag
    : 0

  // The dotted shape: the weakest point moved up to the average of the
  // others, nothing else touched. It answers the question a dented figure
  // raises, which is what happens if the dent comes out. A hypothetical said
  // out loud, not a promise.
  const target = (() => {
    if (pts.length < 3 || !weak) return null
    const others = real.filter(p => p.key !== weak.key).map(p => p.rating)
    const avg = others.reduce((a, b) => a + b, 0) / others.length
    if (avg - weak.rating < 40) return null
    return {
      poly: pts.map(p => {
        const r = p.key === weak.key ? at(avg) : p.r
        return `${(C + Math.cos(p.a) * r).toFixed(1)},${(C + Math.sin(p.a) * r).toFixed(1)}`
      }).join(" "),
      gain: Math.round(avg - weak.rating),
    }
  })()

  const what = isCh ? "chapter you have practised in" : "skill you have practised"
  return (
    <svg role="img"
      aria-label={isCh
        ? `A closed figure with one spoke per chapter. The further a spoke reaches, the stronger that chapter is. ${labelled.length} of ${pts.length} reach out; the rest sit in a knot at the centre, never practised.`
        : `A closed figure with ${pts.length} points, one for each ${what}. The further a point sits from the centre, the higher its rating.`}
      // The label ring stands off by `stag`, which at two labels is 62px, so
      // the box has to grow with it or the bottom label is sliced in half by
      // the edge of the drawing.
      viewBox={labels
        ? `${-padX} ${-44 - stag / 2} ${520 + padX * 2} ${608 + stag}`
        : "0 0 520 520"}
      style={{ width: "100%", maxWidth: compact ? 400 : 740, height: "auto",
        display: "block", margin: "0 auto" }}>
      {/* only the boundaries that fall inside the window this shape is drawn
          against, or the rings would pile up on the rim and mean nothing */}
      <defs>
        <radialGradient id={`fl${uid}`}>
          <stop offset="0%" stopColor={cTier.color}
            stopOpacity={compact ? (dark ? 0.6 : 0.5) : (dark ? 0.42 : 0.34)} />
          <stop offset="100%" stopColor={cTier.color}
            stopOpacity={compact ? (dark ? 0.2 : 0.17) : (dark ? 0.12 : 0.1)} />
        </radialGradient>
      </defs>
      {TIERS.filter(t => t.min > D0 && t.min < D1).map(t => (
        <circle key={t.name} cx={C} cy={C} r={at(t.min)} fill="none" stroke={t.color}
          strokeWidth="1.5" strokeDasharray="3 7" opacity={dark ? 0.5 : 0.6} />
      ))}
      <circle cx={C} cy={C} r={Math.max(BADGE + 8, MINR - 14)} fill="none" stroke={bdr}
        strokeWidth="1.4" opacity="0.5" />
      {pts.map(p => (
        <line key={`s${p.key}`} x1={C} y1={C} x2={C + Math.cos(p.a) * MAXR}
          y2={C + Math.sin(p.a) * MAXR} stroke={bdr}
          strokeWidth={compact ? 1.6 : 1}
          opacity={compact ? (dark ? 0.65 : 0.85) : (dark ? 0.4 : 0.6)} />
      ))}
      {/* With the names on a clean outer ring, a dented point sits a long way
          from its own label. This is the piece of spoke between the two, in
          the point's colour, so the pair reads as one object. */}
      {labels && pts.filter(p => !p.virgin).map((p, i) => (
        <line key={`c${p.key}`} x1={p.x} y1={p.y}
          x2={C + Math.cos(p.a) * (MAXR + 14 + (i % 2) * stag)}
          y2={C + Math.sin(p.a) * (MAXR + 14 + (i % 2) * stag)}
          stroke={p.t.color} strokeWidth="1.6" opacity="0.4" strokeLinecap="round" />
      ))}

      {/* The chapters nothing has reached yet, as a ring of dim nubs and the
          disc they bound. It is the floor the real points rise out of, and
          the picture of how much of this is untouched. */}
      {isCh && pts.some(p => p.virgin) && (
        <>
          <circle cx={C} cy={C} r={CORE} fill={ink2} opacity={dark ? 0.16 : 0.12} />
          <circle cx={C} cy={C} r={CORE} fill="none" stroke={ink2} strokeWidth="1.2"
            strokeDasharray="2 4" opacity={dark ? 0.5 : 0.45} />
        </>
      )}
      {target && !compact && weak && (
        <motion.polygon points={target.poly} fill="none" stroke={weak.t.color}
          strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" strokeLinejoin="round"
          initial={{ opacity: 0 }} animate={{ opacity: 0.85 }}
          transition={{ duration: 0.6, delay: 1.3 }} />
      )}
      {pts.length >= 3 && moved > 0 && (
        <motion.polygon points={thenPoly} fill="none" stroke={ink2} strokeWidth="2"
          strokeDasharray="5 6" strokeLinejoin="round" opacity={dark ? 0.55 : 0.6}
          initial={{ opacity: 0 }} animate={{ opacity: dark ? 0.55 : 0.6 }}
          transition={{ duration: 0.5, delay: 0.2 }} />
      )}
      {pts.length >= 3 && (
        <>
          <motion.polygon points={poly} fill={`url(#fl${uid})`}
            initial={{ opacity: 0, scale: 0.86 }} animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, ease: "easeOut" }}
            style={{ transformOrigin: `${C}px ${C}px`, transformBox: "view-box" }} />
          <motion.polygon points={poly} fill="none" stroke={cTier.color}
            strokeWidth={compact ? 3.6 : 2.6}
            strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
            transition={{ duration: 1.1, ease: "easeInOut" }} />
        </>
      )}

      {/* the spoke of the point the panel is open on, so the two are plainly
          the same thing. Static: it changes when you choose, not when you
          pass over. */}
      {sel && !sel.virgin && (
        <line x1={C} y1={C} x2={C + Math.cos(sel.a) * MAXR} y2={C + Math.sin(sel.a) * MAXR}
          stroke={sel.t.color} strokeWidth="2.5" opacity="0.55" />
      )}

      {pts.map((p, i) => {
        const isSel = p.key === openKey
        const isWeak = weak && p.key === weak.key
        const act = isCh ? onZoom : onPick
        return (
          <motion.g key={p.key}
            initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.5 + i * 0.04, type: "spring", stiffness: 300, damping: 18 }}
            style={{ transformOrigin: `${p.x}px ${p.y}px`, transformBox: "view-box",
              cursor: act ? "pointer" : "default" }}
            onClick={() => { if (act) act(isCh ? p.ch : p.id) }}>
            {act && <circle cx={p.x} cy={p.y}
              r={p.virgin ? 11 : (pts.length > 14 ? 24 : 34)} fill="transparent" />}
            {/* the lowest point that has enough answers to be believed
                wears a second, open ring, so the figure can say "this one is
                real and it is low" without anything having to blink */}
            {isWeak && !compact && !p.virgin && pts.length >= 3 && (
              <circle cx={p.x} cy={p.y} r="16" fill="none" stroke={p.t.color}
                strokeWidth="1.8" strokeDasharray="3 5" opacity="0.8" />
            )}
            {isSel && (
              <circle cx={p.x} cy={p.y} r="13" fill="none" stroke={p.t.color} strokeWidth="3.4" />
            )}
            {/* one size for every point. How much a point has been practised
                is a fact for the panel below, not a reason to draw one dot
                bigger than another on a figure about ratings. */}
            <circle cx={p.x} cy={p.y}
              r={p.virgin ? (compact ? 3.2 : 4) : (compact ? 7 : 8)}
              fill={p.virgin ? ink2 : p.t.color}
              opacity={p.virgin ? (dark ? 0.6 : 0.5) : 1}
              stroke={p.virgin ? "none" : card} strokeWidth="2.6">
              <title>{p.virgin
                ? `${p.full} · nothing answered here yet · ${p.size} skills waiting`
                : isCh
                  ? `${p.full} · ${p.touched} of ${p.size} skills touched · average ${Math.round(p.rating)}`
                  : `${p.label} · ${Math.round(p.rating)} · ${p.t.name}`}</title>
            </circle>
            {/* a chapter point is a door, and a door says so: the ring around
                it is drawn open on the side the label is on */}
            {isCh && !compact && !p.virgin && (
              <circle cx={p.x} cy={p.y} r="12.5" fill="none" stroke={p.t.color}
                strokeWidth="1.4" opacity="0.45" />
            )}
          </motion.g>
        )
      })}

      {/* Every point carries its own name AND its own number, permanently, on
          a clean ring outside the shape rather than at its own radius: at
          their own radii the labels of a dented figure sit at wildly
          different distances and read as scattered. Halo-stroked in the card
          colour so a label crossing a spoke stays legible. Past fourteen
          points the type drops a step, and past twenty-two the whole label
          ring comes off. */}
      {labels && pts.filter(p => !p.virgin).map((p, i) => {
        const lines = wrap2(p.label)
        const rad = MAXR + 26 + (i % 2) * stag
        const x = C + Math.cos(p.a) * rad, y = C + Math.sin(p.a) * rad
        const anchor = Math.cos(p.a) > 0.3 ? "start"
          : Math.cos(p.a) < -0.3 ? "end" : "middle"
        const dy0 = -(lines.length - 1) * (LH / 2) - 3
        const on = p.key === openKey
        return (
          <motion.g key={`l${p.key}`} style={{ pointerEvents: "none" }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            transition={{ delay: 0.9 + i * 0.04, duration: 0.4 }}>
            {lines.map((ln, k) => (
              <text key={k} x={x} y={y + dy0 + k * LH} textAnchor={anchor}
                fontFamily="'DM Mono',monospace" fontSize={LF}
                fontWeight={on ? 800 : 600} fill={on ? p.t.color : ink}
                stroke={card} strokeWidth="5" paintOrder="stroke"
                style={{ strokeLinejoin: "round" }}>{ln}</text>
            ))}
            <text x={x} y={y + dy0 + lines.length * LH + 2} textAnchor={anchor}
              fontFamily={SERIF} fontSize={NF} fontWeight="800" fill={p.t.color}
              stroke={card} strokeWidth="5" paintOrder="stroke"
              style={{ strokeLinejoin: "round" }}>
              {Math.round(p.rating)}
            </text>
          </motion.g>
        )
      })}

      <circle cx={C} cy={C} r={42} fill={card} opacity={dark ? 0.86 : 0.9} />
      <text x={C} y={C - 4} textAnchor="middle" fontFamily={SERIF} fontWeight="700"
        fontSize={compact ? 42 : 40} fill={ink}>{centre}</text>
      <text x={C} y={C + 20} textAnchor="middle" fontFamily="'DM Mono',monospace"
        fontSize={compact ? 13 : 12.5} letterSpacing="2" fill={ink2}>
        {inChapter ? "CHAPTER" : "OVERALL"}
      </text>
    </svg>
  )
}

// ── the curve of one skill ──────────────────────────────────────────────────
function Curve({ history, color, bdr, w = 520, h = 96 }) {
  if (!history || history.length < 2) return null
  const rs = history.map(p => p.rating)
  const lo = Math.min(...rs), hi = Math.max(...rs), span = Math.max(1, hi - lo)
  const pts = history.map((p, i) => [
    (i / (history.length - 1)) * w,
    h - ((p.rating - lo) / span) * (h - 16) - 8,
  ])
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ")
  const area = `${d} L ${w} ${h} L 0 ${h} Z`
  const last = pts[pts.length - 1]
  return (
    <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true"
      style={{ width: "100%", height: "auto", display: "block" }}>
      <motion.path d={area} fill={color} fillOpacity="0.12"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }} />
      <motion.path d={d} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round"
        strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
        transition={{ duration: 0.9, ease: "easeOut" }} />
      <circle cx={last[0]} cy={last[1]} r="5" fill={color} />
    </svg>
  )
}

// ── where one skill sits on the whole ladder ────────────────────────────────
// The bar names the tier the rating is in and the gap to the next one, and
// the marker carries the number itself, so it is read once instead of being
// decoded against a legend of six tier names.
function Ladder({ rating, bdr, ink, ink2, dark }) {
  const lo = TIERS[0].min, hi = R_MAX
  const at = Math.max(0, Math.min(1, (rating - lo) / (hi - lo))) * 100
  const pill = Math.max(7, Math.min(93, at))
  const cur = tierForRating(rating)
  const next = TIERS.find(t => t.min > rating)
  return (
    <div style={{ marginTop: "0.3rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline",
        gap: "0.7rem", flexWrap: "wrap", marginBottom: "0.5rem" }}>
        <span style={{ ...MONO, fontSize: "0.9rem", fontWeight: 800, letterSpacing: "0.14em",
          textTransform: "uppercase", color: cur.color }}>{cur.name}</span>
        <span style={{ ...MONO, fontSize: "0.92rem", color: ink2 }}>
          {next
            ? <><b style={{ color: next.color }}>{Math.ceil(next.min - rating)}</b> to {next.name}</>
            : <>top of the ladder</>}
        </span>
      </div>
      <div style={{ position: "relative", paddingTop: 24 }}>
        <motion.div initial={{ left: "0%" }} animate={{ left: `${pill}%` }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          style={{ position: "absolute", top: 0, transform: "translateX(-50%)",
            ...MONO, fontSize: "0.88rem", fontWeight: 800, color: "#fff",
            background: cur.color, borderRadius: 999, padding: "0.1rem 0.55rem",
            whiteSpace: "nowrap", lineHeight: 1.5 }}>
          {Math.round(rating)}
        </motion.div>
        <div style={{ position: "relative", height: 16, borderRadius: 8,
          background: dark ? "#241f18" : "#ece4d6", overflow: "hidden" }}>
          {TIERS.map((t, i) => {
            const start = Math.max(0, (t.min - lo) / (hi - lo)) * 100
            const end = i + 1 < TIERS.length
              ? Math.min(100, (TIERS[i + 1].min - lo) / (hi - lo)) * 100 : 100
            return <div key={t.name} title={`${t.name} ${t.min}`}
              style={{ position: "absolute", left: `${start}%`, width: `${end - start}%`,
                top: 0, bottom: 0, background: t.color,
                opacity: rating >= t.min ? 0.88 : 0.16 }} />
          })}
        </div>
        <motion.div initial={{ left: "0%" }} animate={{ left: `${at}%` }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          style={{ position: "absolute", top: 20, width: 4, height: 24, borderRadius: 2,
            background: dark ? "#f4ecdf" : "#1a1814", transform: "translateX(-2px)" }} />
      </div>
    </div>
  )
}


// ── a chapter, opened out ───────────────────────────────────────────────────
// The panel under the figure has to be able to talk about a chapter and not
// only about one skill, because a chapter has something a single skill never
// has: coverage. Six rated out of thirteen is the most important fact about a
// chapter.
//
// Nothing here is encouragement. Every line is arithmetic on this chapter's
// own record, and where the record is too thin to support a sentence the
// panel says that instead of saying something else.
function ChapterPanel({ n, skills, list, overall, pal, onZoomIn, onGo, onPickSkill }) {
  const { ink, ink2, bdr, card, sage, sandT, warm, warmT, dark } = pal
  const meta = chapterMeta(n), col = chapterColor(n)
  const size = CHAPTER_SIZE[n] || list.length
  const mean = list.length
    ? list.reduce((a, id) => a + skills[id].rating, 0) / list.length : 0
  const tier = tierForRating(mean)
  const cut = Date.now() - WEEK
  const was = list.length
    ? list.reduce((a, id) => a + ratingAt(skills[id], cut), 0) / list.length : 0
  const move = Math.round(mean - was)
  const gap = Math.round(mean - overall)

  const bands = { measured: [], provisional: [], untested: [] }
  list.forEach(id => bands[evidenceOf(skills[id]).level].push(id))
  const never = Math.max(0, size - list.length)
  const byRating = ids => [...ids].sort((a, b) => skills[b].rating - skills[a].rating)
  const solid = byRating(bands.measured)
  const half = byRating([...bands.measured, ...bands.provisional])
  const answers = list.reduce((a, id) => a + (skills[id].attempts || 0), 0)

  // the week, skill by skill, so a riser and a faller can be named
  const deltas = list.map(id => ({ id, d: Math.round(skills[id].rating - ratingAt(skills[id], cut)) }))
    .sort((a, b) => b.d - a.d)
  const riser = deltas[0] && deltas[0].d >= 15 ? deltas[0] : null
  const faller = deltas.length > 1 && deltas[deltas.length - 1].d <= -15
    ? deltas[deltas.length - 1] : null
  const movers = deltas.filter(x => Math.abs(x.d) >= 8).length

  // what the chapter is actually asking you to do, in order of what is true
  const next = (() => {
    if (never > 0) {
      return { head: `${never} of the ${size} skills here have never been asked`,
        body: <>The quickest thing you can do to this spoke is not to lift it, it is to{" "}
          <b style={{ color: ink }}>put the missing skills on it</b>: what you are looking at
          is an average of {list.length} out of {size}. One practice session in this chapter
          does that on its own.</> }
    }
    if (bands.untested.length > 0) {
      const w = byRating(bands.untested).slice(-1)[0]
      return { head: `${bands.untested.length} rating${bands.untested.length === 1 ? "" : "s"} here rest${bands.untested.length === 1 ? "s" : ""} on fewer than four answers`,
        body: <>Those numbers, {skillLabel(w)} among them, are still mostly the value everybody
          starts at. They are not weaknesses, they are <b style={{ color: ink }}>blanks</b>, and
          three or four answers each turns them into something worth reading.</> }
    }
    if (bands.provisional.length > 0) {
      return { head: `${bands.provisional.length} of these sit between four and eight answers`,
        body: <>Enough to rank, not enough to trust. Four more answers apiece at the very
          outside and the whole chapter is measured, which makes these the{" "}
          <b style={{ color: ink }}>cheapest real information</b> on the page.</> }
    }
    const w = solid[solid.length - 1]
    const sk = w ? skills[w] : null
    const nx = sk ? TIERS.find(x => x.min > sk.rating) : null
    const need = nx ? Math.ceil(nx.min - sk.rating) : 0
    return { head: "Everything here is measured",
      body: sk
        ? <>So the lowest number in this chapter, {skillLabel(w)} at{" "}
            {Math.round(sk.rating)}, is a real weak point rather than a shortage of evidence.
            No excuses left in the arithmetic.{" "}
            {nx ? <>It sits about <b style={{ color: ink }}>{Math.ceil(need / 32)} clean
              answers</b> below {nx.name}.</> : <>It is already at the top of the ladder.</>}</>
        : <>Nothing left to measure here.</> }
  })()

  const EYE = { ...MONO, fontSize: "0.82rem", letterSpacing: "0.16em",
    textTransform: "uppercase", fontWeight: 800 }
  // Each band label states the rule that puts a skill in it rather than just
  // naming the band, because the rule is the only part nobody could have
  // worked out.
  const BAR = [
    ["measured, 8 answers up", bands.measured.length, sage],
    ["4 to 7 answers", bands.provisional.length, sandT],
    ["under 4 answers", bands.untested.length, warm],
    ["never asked", never, bdr],
  ].filter(r => r[1] > 0)

  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.35 }}
      style={{ background: card, border: `1px solid ${bdr}`, borderTop: `5px solid ${col}`,
        borderRadius: 22, padding: "1.4rem 1.5rem 1.5rem", marginBottom: "2.2rem" }}>

      <div style={{ ...EYE, color: col, marginBottom: "0.5rem" }}>
        Where you are working
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "0.7rem", flexWrap: "wrap",
        marginBottom: "1rem" }}>
        <span style={{ fontSize: "2rem", lineHeight: 1 }}>{meta.icon}</span>
        <span style={{ fontFamily: SERIF, fontSize: "clamp(1.85rem,6vw,2.6rem)",
          fontWeight: 700, color: ink, lineHeight: 1.12, letterSpacing: "-0.02em" }}>
          {meta.name}
        </span>
      </div>

      {/* the three numbers a chapter has that a single skill does not */}
      <div style={{ display: "grid", gap: "0.65rem", marginBottom: "1.2rem",
        gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))" }}>
        <div style={{ textAlign: "center", borderRadius: 16, border: `2px solid ${tier.color}`,
          padding: "0.55rem 0.8rem 0.65rem",
          background: dark ? `${tier.color}1e` : `${tier.color}10` }}>
          <div style={{ ...EYE, fontSize: "0.74rem", color: tier.color, opacity: 0.85 }}>
            this chapter
          </div>
          <div style={{ fontFamily: SERIF, fontSize: "2.6rem", fontWeight: 800,
            color: tier.color, lineHeight: 1.05 }}>{Math.round(mean)}</div>
          <div style={{ ...EYE, fontSize: "0.86rem", color: tier.color }}>{tier.name}</div>
        </div>
        <div style={{ textAlign: "center", borderRadius: 16, border: `1.5px dashed ${bdr}`,
          padding: "0.55rem 0.8rem 0.65rem" }}>
          <div style={{ ...EYE, fontSize: "0.74rem", color: ink2 }}>against the rest of you</div>
          <div style={{ fontFamily: SERIF, fontSize: "2.6rem", fontWeight: 800, lineHeight: 1.05,
            color: gap === 0 ? ink : gap > 0 ? sage : warmT }}>
            {gap === 0 ? "level" : `${gap > 0 ? "+" : ""}${gap}`}
          </div>
          <div style={{ ...EYE, fontSize: "0.86rem", color: ink2 }}>overall {overall}</div>
        </div>
        <div style={{ textAlign: "center", borderRadius: 16, border: `1.5px dashed ${bdr}`,
          padding: "0.55rem 0.8rem 0.65rem" }}>
          <div style={{ ...EYE, fontSize: "0.74rem", color: ink2 }}>this week</div>
          <div style={{ fontFamily: SERIF, fontSize: "2.6rem", fontWeight: 800, lineHeight: 1.05,
            color: move === 0 ? ink : move > 0 ? sage : warmT }}>
            {move === 0 ? "still" : `${move > 0 ? "+" : ""}${move}`}
          </div>
          <div style={{ ...EYE, fontSize: "0.86rem", color: ink2 }}>
            {movers} of {list.length} moved
          </div>
        </div>
      </div>

      {/* coverage: the fact about a chapter no single skill can carry */}
      <div style={{ ...EYE, fontSize: "0.78rem", color: ink2, marginBottom: "0.45rem" }}>
        What this number is built on
      </div>
      <div style={{ display: "flex", height: 14, borderRadius: 7, overflow: "hidden",
        border: `1px solid ${bdr}`, marginBottom: "0.55rem" }}>
        {BAR.map(([k, v, c]) => (
          <div key={k} title={`${k}: ${v}`} style={{ flex: v, background: c,
            opacity: k === "never asked" ? 0.45 : 0.85 }} />
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem 0.9rem",
        marginBottom: "0.9rem" }}>
        {BAR.map(([k, v, c]) => (
          <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem",
            ...MONO, fontSize: "0.88rem", color: ink2 }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: c,
              opacity: k === "never asked" ? 0.45 : 0.85 }} />
            <b style={{ color: ink }}>{v}</b> {k}
          </span>
        ))}
      </div>
      <div style={{ fontSize: "1.16rem", color: ink, lineHeight: 1.6, marginBottom: "1.2rem" }}>
        {list.length === size
          ? <>All <b>{size}</b> skills in this chapter have a rating, out of{" "}
              <b>{answers}</b> answer{answers === 1 ? "" : "s"} in total. </>
          : <><b>{list.length}</b> of this chapter's <b>{size}</b> skills have a rating, out of{" "}
              <b>{answers}</b> answer{answers === 1 ? "" : "s"} in total. </>}
        {solid.length === list.length && list.length > 1
          ? <>Every one of them has eight answers or more, which is where a number stops
              jumping around and starts describing you.</>
          : solid.length === 0
          ? <>None of them has eight answers yet, so treat the shape above as a first sketch
              rather than a verdict.</>
          : solid.length === 1
            ? <>One of them, {skillLabel(solid[0])}, has eight answers or more, which is where
                a number stops jumping around and starts describing you. The rest are still
                sketches.</>
            : <>{solid.length} of them have eight answers or more, which is where a number
                stops jumping around and starts describing you.</>}
      </div>

      {/* what the week actually did, named */}
      {(riser || faller) && (
        <div style={{ display: "grid", gap: "0.6rem", marginBottom: "1.2rem",
          gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))" }}>
          {riser && (
            <button onClick={() => onPickSkill(riser.id)}
              style={{ textAlign: "left", cursor: "pointer", fontFamily: "inherit",
                borderRadius: 16, border: `2px solid ${sage}55`, padding: "0.85rem 1rem",
                background: dark ? `${sage}14` : `${sage}0a` }}>
              <div style={{ ...EYE, fontSize: "0.74rem", color: sage,
                marginBottom: "0.3rem" }}>climbing</div>
              <div style={{ fontSize: "1.16rem", color: ink, lineHeight: 1.5 }}>
                <b>{skillLabel(riser.id)}</b>, up{" "}
                <b style={{ color: sage }}>{riser.d}</b> this week
              </div>
            </button>
          )}
          {faller && (
            <button onClick={() => onPickSkill(faller.id)}
              style={{ textAlign: "left", cursor: "pointer", fontFamily: "inherit",
                borderRadius: 16, border: `2px solid ${warm}55`, padding: "0.85rem 1rem",
                background: dark ? `${warm}14` : `${warm}0a` }}>
              <div style={{ ...EYE, fontSize: "0.74rem", color: warmT,
                marginBottom: "0.3rem" }}>slipping</div>
              <div style={{ fontSize: "1.16rem", color: ink, lineHeight: 1.5 }}>
                <b>{skillLabel(faller.id)}</b>, down{" "}
                <b style={{ color: warmT }}>{Math.abs(faller.d)}</b> this week
              </div>
            </button>
          )}
        </div>
      )}

      {/* the two ends of the chapter, among the numbers that earned a
          rank */}
      {half.length >= 3 && (
        <div style={{ display: "grid", gap: "0.6rem", marginBottom: "1.2rem",
          gridTemplateColumns: "repeat(auto-fit,minmax(230px,1fr))" }}>
          {[["what holds", half[0], sage], ["what is open", half[half.length - 1], sandT]]
            .map(([head, id, c]) => (
            <button key={head} onClick={() => onPickSkill(id)}
              style={{ textAlign: "left", cursor: "pointer", fontFamily: "inherit",
                borderRadius: 16, border: `2px solid ${c}55`, padding: "0.85rem 1rem",
                background: dark ? `${c}12` : `${c}0a` }}>
              <div style={{ ...EYE, fontSize: "0.74rem", color: c,
                marginBottom: "0.3rem" }}>{head}</div>
              <div style={{ fontSize: "1.16rem", color: ink, lineHeight: 1.5 }}>
                <b>{skillLabel(id)}</b> at <b style={{ color: c }}>{Math.round(skills[id].rating)}</b>,
                on {skills[id].attempts} answer{skills[id].attempts === 1 ? "" : "s"}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* what to do next, chosen by what is true rather than by what is
          lowest */}
      <div style={{ borderRadius: 16, border: `2px dashed ${sandT}77`,
        background: dark ? "rgba(216,178,74,0.06)" : "rgba(168,137,62,0.05)",
        padding: "0.95rem 1.05rem" }}>
        <div style={{ ...EYE, fontSize: "0.74rem", color: sandT, marginBottom: "0.35rem" }}>
          what this chapter is asking for
        </div>
        <div style={{ fontFamily: SERIF, fontWeight: 700, fontSize: "clamp(1.2rem,4vw,1.4rem)",
          color: ink, lineHeight: 1.35, marginBottom: "0.4rem" }}>{next.head}</div>
        <div style={{ fontSize: "1.18rem", color: ink2, lineHeight: 1.6 }}>{next.body}</div>
      </div>

      <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", marginTop: "1.1rem" }}>
        <motion.button onClick={onZoomIn} whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}
          style={{ background: col, border: "none", borderRadius: 14,
            padding: "0.8rem 1.3rem", color: "#fff", cursor: "pointer",
            fontFamily: SERIF, fontSize: "1.14rem", fontWeight: 800,
            boxShadow: `0 6px 18px ${col}44` }}>
          Open its {list.length} skill{list.length === 1 ? "" : "s"} on the figure →
        </motion.button>
        {onGo && (
          <motion.button onClick={() => onGo(n)} whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}
            style={{ background: "transparent", border: `1.5px solid ${col}66`,
              borderRadius: 14, padding: "0.8rem 1.3rem", color: col, cursor: "pointer",
              ...MONO, fontSize: "0.94rem", fontWeight: 800, letterSpacing: "0.08em",
              textTransform: "uppercase" }}>
            go to the chapter
          </motion.button>
        )}
      </div>
    </motion.div>
  )
}


// ─────────────────────────────────────────────────────────────────────────
// The observatory. A paragraph, three pills and a wireframe polygon is a
// report about a reader handed to the reader; nothing in it is an EXPERIENCE
// of the thing it is measuring.
//
// This is. There are 193 skills in the app, and this draws all 193 at once,
// as a sky. Every skill is a star. The ones with answers behind them burn, in
// the colour of their chapter, sized by how much evidence there is and
// brightened by the rating; the ones nobody has touched are there too, dark.
// The twenty-two chapters are twenty-two clusters, each in its own place, and
// a chapter with two or more lit skills gets its constellation drawn in.
//
// The point of it is a fact no paragraph could deliver: how much of this sky
// is still dark is visible before a word of it is read. It is also the same
// night as the room and the telescope, which is the world this app is set
// in.
const OBS_W = 900, OBS_H = 430
const GOLD = 2.39996323   // the golden angle, for packing a cluster evenly

// Where every one of the 193 stars sits. Deterministic: it depends on
// nothing but the chapter map, so the sky is in the same place every time it
// opens, which is the whole difference between a sky and a screensaver.
const STARFIELD = (() => {
  const byCh = new Map()
  for (const [tag, n] of Object.entries(SKILL_CHAPTER)) {
    if (!byCh.has(n)) byCh.set(n, [])
    byCh.get(n).push(tag)
  }
  for (const list of byCh.values()) list.sort()
  const chs = [...byCh.keys()].filter(n => n > 0).sort((a, b) => a - b)
  const CX = OBS_W / 2, CY = OBS_H / 2 - 2, RX = OBS_W * 0.425, RY = OBS_H * 0.345
  const out = []
  const clusters = []
  chs.forEach((n, i) => {
    // two rings of clusters, offset, so twenty-two of them have room
    const a = (i / chs.length) * Math.PI * 2 - Math.PI / 2
    const k = i % 2 === 0 ? 1 : 0.55
    const cx = CX + Math.cos(a) * RX * k
    const cy = CY + Math.sin(a) * RY * k
    clusters.push({ n, cx, cy })
    const list = byCh.get(n)
    const pts = list.map((tag, j) => {
      const r = 5 + Math.sqrt(j) * 8.2
      const th = j * GOLD + n * 1.1
      return { tag, ch: n, x: cx + Math.cos(th) * r, y: cy + Math.sin(th) * r * 0.85 }
    })
    out.push(...pts)
  })
  // one loose scatter of tags filed under chapter 0, off at the edges
  const lost = byCh.get(0) || []
  lost.forEach((tag, j) => {
    const a = j * GOLD
    out.push({ tag, ch: 0, x: CX + Math.cos(a) * RX * 1.16, y: CY + Math.sin(a) * RY * 1.2 })
  })
  return { stars: out, clusters }
})()

// The dust between the stars: not data, just a sky that is not empty.
const DUST = Array.from({ length: 130 }, (_, i) => {
  const s = Math.sin(i * 12.9898) * 43758.5453
  const t = Math.sin(i * 78.233) * 12345.6789
  return { x: (s - Math.floor(s)) * OBS_W, y: (t - Math.floor(t)) * OBS_H,
    r: 0.4 + ((s * 7) - Math.floor(s * 7)) * 0.7,
    d: ((t * 11) - Math.floor(t * 11)) * 6 }
})

function CountUp({ to, dur = 1.5 }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    let raf = 0, t0 = 0
    const step = t => {
      if (!t0) t0 = t
      const k = Math.min(1, (t - t0) / (dur * 1000))
      // ease out cubic, so it arrives rather than stops
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))))
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [to, dur])
  return <>{n}</>
}

// `mini` is the same sky with nothing written on it: the card on Home shows
// the reader their own constellations before it says a word about them, which
// is the only version of this card anybody would want to click.
export function Observatory({ skills, overall, tier, lit, attempts, chaptersIn,
  reduce, narrow, mini }) {
  const uid = useId().replace(/:/g, "")
  // Which stars are alight, and how brightly. Evidence sets the size, because
  // a skill answered twenty times is a bigger fact than one answered twice;
  // rating sets the brightness.
  const star = useMemo(() => {
    const m = {}
    for (const st of STARFIELD.stars) {
      const sk = skills[st.tag]
      if (!sk || !(sk.attempts > 0)) { m[st.tag] = null; continue }
      const ev = evidenceOf(sk)
      const r = 1.5 + Math.min(1, (sk.attempts || 0) / 14) * 2.6
      const b = 0.42 + Math.min(1, Math.max(0, (sk.rating - 850) / 900)) * 0.58
      m[st.tag] = { r, b, col: chapterColor(st.ch), solid: ev.level === "measured" }
    }
    return m
  }, [skills])

  // A chapter with two or more lit skills gets a line through them, in the
  // order they sit in the cluster. That line is the whole reason this is a
  // constellation and not a scatter plot: it is the shape YOUR work made.
  const lines = useMemo(() => {
    const byCh = new Map()
    for (const st of STARFIELD.stars) {
      if (!star[st.tag]) continue
      if (!byCh.has(st.ch)) byCh.set(st.ch, [])
      byCh.get(st.ch).push(st)
    }
    const out = []
    for (const [n, list] of byCh) {
      if (list.length < 2) continue
      // join them nearest-neighbour from the leftmost, so the line does not
      // cross itself into a scribble
      const rest = [...list].sort((a, b) => a.x - b.x)
      const path = [rest.shift()]
      while (rest.length) {
        const last = path[path.length - 1]
        let bi = 0, bd = Infinity
        rest.forEach((q, i) => {
          const d = (q.x - last.x) ** 2 + (q.y - last.y) ** 2
          if (d < bd) { bd = d; bi = i }
        })
        path.push(rest.splice(bi, 1)[0])
      }
      out.push({ n, col: chapterColor(n),
        d: path.map((q, i) => `${i ? "L" : "M"}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(" ") })
    }
    return out
  }, [star])

  const named = STARFIELD.clusters.filter(c =>
    (groupByChapter(Object.keys(skills)).get(c.n) || []).length > 0)

  return (
    // At phone width the sky is 350px wide and 167 tall, and a readable layer
    // laid over 167 pixels is a readable layer nobody can read. Narrow stacks
    // instead: the sky on top, the words underneath it, both inside the same
    // night panel.
    <div style={{ position: "relative", borderRadius: mini ? 18 : 26,
      overflow: "hidden", border: "1px solid #2b3552", background: "#080c1a",
      marginBottom: mini ? 0 : "1.4rem",
      boxShadow: mini ? "0 10px 30px rgba(6,10,24,0.3)"
                      : "0 24px 60px rgba(6,10,24,0.45)" }}>
      <svg viewBox={`0 0 ${OBS_W} ${OBS_H}`} role="img"
        aria-label={`A night sky with one star for each of the ${TOTAL_SKILLS} skills in the app. ${lit} are alight: the ones you have answered a question on. The rest are still dark.`}
        style={{ width: "100%", height: "auto", display: "block" }}>
        <defs>
          <radialGradient id={`obsbg${uid}`} cx="0.5" cy="0.45" r="0.72">
            <stop offset="0%" stopColor="#1a2340" />
            <stop offset="60%" stopColor="#0e1428" />
            <stop offset="100%" stopColor="#070a16" />
          </radialGradient>
          <radialGradient id={`glow${uid}`}>
            <stop offset="0%" stopColor="#fff" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          {/* the milky band, on the diagonal, because a real sky has one */}
          <linearGradient id={`band${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#5f74b8" stopOpacity="0" />
            <stop offset="45%" stopColor="#7d90d4" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#5f74b8" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width={OBS_W} height={OBS_H} fill={`url(#obsbg${uid})`} />
        <path d={`M-40 ${OBS_H * 0.82} Q ${OBS_W * 0.5} ${OBS_H * 0.2} ${OBS_W + 40} ${OBS_H * 0.1}`}
          stroke={`url(#band${uid})`} strokeWidth="150" fill="none" />

        {/* the dust: 130 specks that are not skills and never light up */}
        {DUST.map((d, i) => (
          reduce
            ? <circle key={i} cx={d.x} cy={d.y} r={d.r} fill="#b9c6ee" opacity="0.28" />
            : <motion.circle key={i} cx={d.x} cy={d.y} r={d.r} fill="#b9c6ee"
                initial={{ opacity: 0.12 }}
                animate={{ opacity: [0.12, 0.34, 0.12] }}
                transition={{ duration: 5 + d.d, repeat: Infinity, delay: d.d,
                  ease: "easeInOut" }} />
        ))}

        {/* every skill that has never been asked: there, and dark */}
        {STARFIELD.stars.map(st => star[st.tag] ? null : (
          <circle key={st.tag} cx={st.x} cy={st.y} r="1.7" fill="#96a6d4" opacity="0.38" />
        ))}

        {/* the constellations, drawn on once as if somebody were joining
            them */}
        {lines.map((l, i) => (
          <motion.path key={l.n} d={l.d} fill="none" stroke={l.col}
            strokeWidth={mini ? 1.5 : 1.1}
            strokeLinecap="round" strokeLinejoin="round" opacity={mini ? 0.66 : 0.5}
            initial={reduce ? false : { pathLength: 0 }}
            animate={reduce ? false : { pathLength: 1 }}
            transition={{ duration: 1.1, delay: 0.5 + i * 0.13, ease: "easeInOut" }} />
        ))}

        {/* and the stars that are alight */}
        {STARFIELD.stars.map((st, i) => {
          const s = star[st.tag]
          if (!s) return null
          return (
            <g key={st.tag}>
              <circle cx={st.x} cy={st.y} r={s.r * 4.2} fill={`url(#glow${uid})`}
                opacity={s.b * 0.5} />
              <circle cx={st.x} cy={st.y} r={s.r * 2.2} fill={s.col} opacity={s.b * 0.35} />
              {reduce ? (
                <circle cx={st.x} cy={st.y} r={s.r} fill="#fff" opacity={s.b} />
              ) : (
                <motion.circle cx={st.x} cy={st.y} r={s.r} fill="#fff"
                  initial={{ opacity: 0, scale: 0.2 }}
                  animate={{ opacity: [s.b * 0.72, s.b, s.b * 0.72], scale: 1 }}
                  transition={{ opacity: { duration: 2.6 + (i % 5) * 0.6, repeat: Infinity,
                      ease: "easeInOut", delay: (i % 7) * 0.35 },
                    scale: { duration: 0.7, delay: 0.2 + (i % 11) * 0.05, ease: "backOut" } }} />
              )}
              {/* a measured skill gets the four-point flare that says, in
                  every star chart ever drawn, that this one is bright */}
              {s.solid && (
                <path d={`M${st.x - s.r * 3.4} ${st.y} H${st.x + s.r * 3.4} M${st.x} ${st.y - s.r * 3.4} V${st.y + s.r * 3.4}`}
                  stroke="#fff" strokeWidth="0.7" opacity={s.b * 0.55} strokeLinecap="round" />
              )}
            </g>
          )
        })}

        {/* the chapters you have been inside, named where they sit */}
        {!mini && named.map(c => {
          const y = c.cy + 44
          // the two corners the readable layer occupies. A label printed
          // under either one is a label nobody can read.
          const hidden = (y > OBS_H - 104 && (c.cx < 300 || c.cx > OBS_W - 400))
            || y < 78
          if (hidden) return null
          return (
            <text key={c.n} x={c.cx} y={y} textAnchor="middle"
              fontFamily="'DM Mono',monospace" fontSize="10.5" letterSpacing="0.1em"
              fill={chapterColor(c.n)} opacity="0.95"
              stroke="#070a16" strokeWidth="3.4" paintOrder="stroke"
              strokeLinejoin="round" style={{ textTransform: "uppercase" }}>
              {(CHAPTERS[c.n] || {}).short || `ch ${c.n}`}
            </text>
          )
        })}
      </svg>

      {/* Everything readable sits on top as real text, not as SVG type, so it
          scales with the reader's own font size and can be selected. */}
      {!mini && <div style={{ ...(narrow
          ? { position: "relative", gap: "1.1rem" }
          : { position: "absolute", inset: 0, justifyContent: "space-between",
              background: "linear-gradient(180deg, rgba(7,10,22,0.62) 0%, rgba(7,10,22,0) 34%, rgba(7,10,22,0) 52%, rgba(7,10,22,0.78) 100%)" }),
        display: "flex", flexDirection: "column",
        padding: "clamp(0.9rem, 2.6vw, 1.5rem)", pointerEvents: "none" }}>
        <div>
          <div style={{ ...MONO, fontSize: "clamp(0.66rem,1.9vw,0.82rem)",
            letterSpacing: "0.2em", textTransform: "uppercase", color: "#8fa4dd",
            fontWeight: 800 }}>
            every skill in Kaus, all {TOTAL_SKILLS} of them
          </div>
          <div style={{ fontFamily: SERIF, fontWeight: 400, color: "#f2f5ff",
            fontSize: "clamp(1.35rem,4.6vw,2.4rem)", lineHeight: 1.1,
            letterSpacing: "-0.02em", marginTop: "0.2rem", maxWidth: "20ch" }}>
            {lit === 0 ? <>Not one of them is lit.</> : <>You have lit{" "}
              <b style={{ fontWeight: 800, color: "#ffd98a" }}>
                {reduce ? lit : <CountUp to={lit} dur={1.4} />}
              </b>{" "}
              of them.</>}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: narrow ? "flex-start" : "flex-end",
          flexDirection: narrow ? "column" : "row",
          justifyContent: "space-between", gap: narrow ? "0.7rem" : "1rem",
          flexWrap: "wrap" }}>
          {/* with nothing lit there is no overall to print, and a big zero
              under the word OVERALL is a verdict nobody has earned yet */}
          <div style={{ display: lit > 0 ? "block" : "none" }}>
            <div style={{ ...MONO, fontSize: "0.72rem", letterSpacing: "0.18em",
              textTransform: "uppercase", color: "#8fa4dd", fontWeight: 800 }}>
              overall
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: "0.6rem",
              flexWrap: "wrap" }}>
              <div style={{ fontFamily: SERIF, fontWeight: 800, color: "#fff",
                fontSize: "clamp(2rem,7vw,3.2rem)", lineHeight: 1,
                letterSpacing: "-0.03em",
                textShadow: "0 0 26px rgba(255,217,138,0.45)" }}>
                {reduce ? overall : <CountUp to={overall} dur={1.7} />}
              </div>
              <div style={{ ...MONO, fontSize: "clamp(0.78rem,2.4vw,0.95rem)",
                color: tier ? tier.color : "#ffd98a", fontWeight: 800,
                letterSpacing: "0.12em", textTransform: "uppercase" }}>
                {tier ? tier.name : ""}
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap",
            justifyContent: narrow ? "flex-start" : "flex-end" }}>
            {(lit === 0
              ? [[TOTAL_SKILLS, "waiting"]]
              : [[attempts, "answers"], [`${chaptersIn}/22`, "chapters"],
                 ...(TOTAL_SKILLS - lit > 0
                   ? [[`${TOTAL_SKILLS - lit}`, "still dark"]]
                   : [["all", "lit"]])]).map(([n, w], i) => (
              <motion.span key={i}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.7 + i * 0.12, duration: 0.45 }}
                style={{ display: "inline-flex", alignItems: "baseline", gap: "0.35rem",
                  border: "1px solid rgba(143,164,221,0.35)", borderRadius: 999,
                  background: "rgba(10,15,32,0.55)", padding: "0.24rem 0.7rem",
                  backdropFilter: "blur(3px)" }}>
                <b style={{ fontFamily: SERIF, fontSize: "1.05rem", fontWeight: 800,
                  color: "#e9eeff", lineHeight: 1 }}>{n}</b>
                <span style={{ ...MONO, fontSize: "0.72rem", color: "#8fa4dd" }}>{w}</span>
              </motion.span>
            ))}
          </div>
        </div>
      </div>}
    </div>
  )
}

export default function SkillsPage({ darkMode, goHome, onOpenFix, onPutToWork, onOpenRepair }) {
  // One counter shared by the two panels that read the belief model, so the
  // drill below can tell the map above that it has just changed it.
  const [beliefTick, setBeliefTick] = useState(0)
  const ink  = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"
  const card = darkMode ? "#161410" : "#ffffff"
  const warm = darkMode ? "#d4703a" : "#c8602a"
  const sage = darkMode ? "#4a8070" : "#2d5a4e"
  const sandT = darkMode ? "#d8b24a" : "#7f6626"
  const warmT = darkMode ? "#d4703a" : "#b3541f"

  // Opening this page from a card part-way down Home would otherwise land the
  // reader part-way down here.
  useEffect(() => { try { window.scrollTo({ top: 0, behavior: "auto" }) } catch {} }, [])

  const skills = getAllSkills()
  const unlocked = getUnlockedAchievements()
  const unlockedIds = new Set(unlocked.map(a => a.id))
  const ids = Object.keys(skills).sort()                       // stable angles
  const byRating = [...ids].sort((a, b) => skills[b].rating - skills[a].rating)
  // The two ends of the list, found among the numbers that have enough
  // answers to be compared at all. A skill answered once can sit at either
  // end by luck, and a page that calls it "your best" or "the one holding you
  // back" is reporting a coin toss.
  const rankedIds = useMemo(() => ranked(skills, byRating), [skills, byRating])
  const bestReal = rankedIds[0] || null
  const weakReal = rankedIds.length ? rankedIds[rankedIds.length - 1] : null
  const overall = getOverallRating()
  const oTier = tierForRating(overall)
  const attempts = ids.reduce((n, id) => n + (skills[id].attempts || 0), 0)

  // Where the figure is standing. null is the whole mind, one point per
  // chapter; a number is inside that chapter, one point per skill. Everything
  // the instrument prints around itself is computed from the same view the
  // instrument draws, so a legend can never describe a figure that is not on
  // screen.
  const [zoom, setZoom] = useState(null)
  // The chapter profile at the top is a set of doors: clicking a bar zooms
  // the figure below into that chapter and puts it on screen, so the two
  // halves of the page are one instrument rather than two lists.
  const shapeRef = useRef(null)
  const scrollToShape = () => {
    try {
      const el = shapeRef.current
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" })
    } catch {}
  }
  const groups = useMemo(() => groupByChapter(ids), [ids])
  // chapter 0 is the Elsewhere bucket: a rating left behind by a tag that
  // no longer appears in any chapter's questions. It is drawn, because the
  // rating is real, but it is not counted against the twenty-two.
  const chapters = useMemo(() => [...groups.keys()], [groups])
  const realChapters = useMemo(() => chapters.filter(n => n > 0).length, [chapters])
  const view = useMemo(() => viewNodes(skills, ids, zoom), [skills, ids, zoom])
  // the same rule the figure uses: only a point with answers behind it can be
  // called the dent
  const realNodes = view.level === "chapter"
    ? view.nodes.filter(n => !n.virgin)
    : view.nodes.filter(n => n.tries >= PROVISIONAL_AT)
  const weakNode = realNodes.length >= 3
    ? realNodes.reduce((a, b) => (b.rating < a.rating ? b : a)) : null
  const scopeCentre = view.level === "skill" && !view.sole && view.nodes.length
    ? Math.round(view.nodes.reduce((a, n) => a + n.rating, 0) / view.nodes.length)
    : overall
  const targetGain = useMemo(() => {
    const ns = view.level === "chapter"
      ? view.nodes.filter(n => !n.virgin)
      : view.nodes.filter(n => n.tries >= PROVISIONAL_AT)
    if (ns.length < 3) return 0
    const w = ns.reduce((a, b) => (b.rating < a.rating ? b : a))
    const others = ns.filter(n => n.key !== w.key).map(n => n.rating)
    const avg = others.reduce((a, b) => a + b, 0) / others.length
    const d = Math.round(avg - w.rating)
    return d >= 40 ? d : 0
  }, [view])
  // The beliefs panel needs to know where each skill sits in the ranking.
  // Computed here and not in the JSX below: that JSX lives inside a ternary
  // on ids.length, so a useMemo written there would be a conditional hook and
  // would break on the very first answer a new reader gives.
  const skillRank = useMemo(() => {
    const m = {}
    byRating.forEach((id, i) => {
      m[id] = { label: skillLabel(id), rating: Math.round(skills[id].rating),
        rank: i + 1, total: ids.length }
    })
    return m
  }, [byRating, skills, ids])
  // The week's extremes, found once, so a row may only call itself the best
  // or the worst move if it is the one.
  const [weekBest, weekWorst, clearLead] = useMemo(() => {
    const pool = rankedIds.length ? rankedIds : ids
    const d = pool.map(id => Math.round(skills[id].rating - ratingAt(skills[id], Date.now() - WEEK)))
    const lead = rankedIds.length >= 2
      ? Math.round(skills[rankedIds[0]].rating - skills[rankedIds[1]].rating) : 0
    return [d.length ? Math.max(...d) : 0, d.length ? Math.min(...d) : 0, lead]
  }, [ids, skills, rankedIds])
  const moved = useMemo(() => {
    const cut = Date.now() - WEEK
    return view.nodes.filter(n => !n.virgin && Math.abs(n.rating - n.before(cut)) >= 8).length
  }, [view])

  // Reduced motion, and below it what Pi says over the sky. Not a greeting:
  // the one sentence about THIS reader's coverage that could not have been
  // written in advance.
  const reduceMotion = useMemo(() => {
    try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches }
    catch { return false }
  }, [])
  const skyLine = useMemo(() => {
    const solid = ids.filter(id => (skills[id].attempts || 0) >= MEASURED_AT).length
    const dark_ = TOTAL_SKILLS - ids.length
    if (ids.length <= 3) return {
      say: `${ids.length} ${ids.length === 1 ? "answer is" : "answers are"} a start, not a measurement. Every chapter with no bar above is not a verdict on you. It is a list of things nobody has asked you yet.`,
      jsx: <>{ids.length} {ids.length === 1 ? "answer is" : "answers are"} a start, not a
        measurement. Every chapter with no bar above is not a verdict on you, it is a list
        of things nobody has asked you yet.</> }
    if (solid === 0) return {
      say: `Every rating on this page is provisional. Fewer than ${MEASURED_AT} answers sit behind each one, which is not enough for a number to mean anything. Answer one skill ${MEASURED_AT} times and its rating stops guessing and starts measuring.`,
      jsx: <>Every rating on this page is provisional: fewer than {MEASURED_AT} answers sit
        behind each one, which is not enough for a number to mean anything. Answer one
        skill {MEASURED_AT} times and its rating stops guessing and starts measuring.</> }
    if (realChapters === 1) return {
      say: `All ${ids.length} of your ratings sit inside one chapter. That is a real result about that chapter, and it says nothing at all about the other twenty-one. I will keep saying so until you go and answer something somewhere else.`,
      jsx: <>All {ids.length} of your ratings sit inside one chapter. That is a real result
        about that chapter and says nothing at all about the other twenty-one, and this
        page will keep saying so until you go and answer something somewhere else.</> }
    return {
      say: `${solid} of your ${ids.length} ratings have enough answers behind them to be called measurements. The other ${ids.length - solid} are guesses with a number attached`
        + (dark_ > 0 ? `, and ${dark_} skills have never been asked a single question.`
                     : ", and there is nothing left up there that has never been asked."),
      jsx: <>{solid} of your {ids.length} ratings have enough answers behind them to be called
        measurements. The other {ids.length - solid} are guesses with a number attached
        {dark_ > 0
          ? <>, and {dark_} skills have never been asked a single question.</>
          : <>, and there is nothing left up there that has never been asked.</>}</> }
  }, [ids, skills, realChapters])

  // "193 skills" is a claim rather than a fact until the page says what one
  // IS and where it lives. A skill is the tag on a practice question and it
  // lives inside a chapter, and the fastest way to say that is to name six of
  // the ones nobody has asked yet, each with the chapter it sits in. Six real
  // names settle in one glance what a paragraph could not.
  const unasked = useMemo(() => {
    const have = new Set(ids)
    const byCh = new Map()
    for (const [tag, n] of Object.entries(SKILL_CHAPTER)) {
      if (have.has(tag) || n <= 0) continue
      if (!byCh.has(n)) byCh.set(n, [])
      byCh.get(n).push(tag)
    }
    const chs = [...byCh.keys()].sort((a, b) => a - b)
    if (!chs.length) return []
    // one from each of six chapters, spread across the book rather than six
    // from whichever chapter happens to sort first
    const out = []
    for (let k = 0; k < Math.min(6, chs.length); k++) {
      const n = chs[Math.floor(k * chs.length / Math.min(6, chs.length))]
      const list = byCh.get(n)
      const tag = list[(n * 7) % list.length]
      if (!out.some(o => o.tag === tag)) out.push({ tag, ch: n })
    }
    return out
  }, [ids])

  const narrow = useNarrow(620)
  // The page opens where the reader last worked rather than on the weakest
  // skill: with 193 of them the weakest is reliably the one with a single
  // answer behind it, while the point last worked on has evidence, is the one
  // they were thinking about, and is no guess.
  const [picked, setPicked] = useState(() => {
    if (!ids.length) return undefined
    return ids.reduce((a, b) =>
      ((skills[b].lastPracticed || 0) > (skills[a].lastPracticed || 0) ? b : a))
  })
  const [hover, setHover] = useState(null)
  const [showAll, setShowAll] = useState(false)
  // Which chapter the panel is about while the figure is at chapter level.
  // Same rule: the one you touched last, until you click another.
  const [focusCh, setFocusCh] = useState(null)
  const lastCh = useMemo(() => {
    let best = null, t = -1
    for (const [n, list] of groups) {
      const last = Math.max(...list.map(id => skills[id].lastPracticed || 0))
      if (last > t) { t = last; best = n }
    }
    return best
  }, [groups, skills])
  const focus = focusCh && groups.has(focusCh) ? focusCh : lastCh

  // A click on a chapter point opens that chapter's panel. Going INSIDE it
  // is a separate, named act, because the panel has things to say that exist
  // only at chapter level, and a click skipping straight past them would
  // throw them away.
  function pickChapter(n) { setFocusCh(n); setHover(null) }
  function zoomInto(n) {
    setZoom(n)
    setFocusCh(n)
    setShowAll(false)
    const list = (groups.get(n) || []).slice()
      .sort((a, b) => (skills[b].lastPracticed || 0) - (skills[a].lastPracticed || 0))
    if (list.length) setPicked(list[0])
    setHover(null)
  }
  function openChapter(n) { zoomInto(n) }
  function openSkill(id) {
    setPicked(id)
    setFocusCh(chapterOf(id))
    if (chapters.length >= 2) setZoom(chapterOf(id))
    setHover(null)
  }
  const cur = picked && skills[picked] ? skills[picked] : null
  const curT = cur ? tierForRating(cur.rating) : null
  const nextT = cur ? TIERS.find(x => x.min > cur.rating) : null
  const acc = cur && cur.attempts > 0 ? Math.round((cur.correct / cur.attempts) * 100) : null
  // How much evidence stands behind the open skill, and where it sits among
  // the skills of its OWN chapter. Being 147th of 193 says nothing anybody
  // can act on; being third of the seven rated in Quadratics is a fact about
  // a piece of work actually being done.
  const ev = cur ? evidenceOf(cur) : null
  const chOf = picked ? chapterOf(picked) : 0
  const chList = groups.get(chOf) || []
  const chRank = picked
    ? [...chList].sort((a, b) => skills[b].rating - skills[a].rating).indexOf(picked) + 1 : 0

  // The rows the index prints: the chapter you are inside, or the whole set,
  // capped until asked otherwise.
  const rowIds = useMemo(() => {
    const scoped = view.level === "skill" && !view.sole
      ? view.nodes.map(n => n.id).sort((a, b) => skills[b].rating - skills[a].rating)
      : byRating
    return showAll ? byRating : scoped.slice(0, 24)
  }, [view, byRating, skills, showAll])

  const H1 = { fontFamily: SERIF, fontWeight: 400, letterSpacing: "-0.02em",
               color: ink, lineHeight: 1.08 }
  const EY = { ...MONO, fontSize: "0.96rem", letterSpacing: "0.18em",
               textTransform: "uppercase", color: sandT, fontWeight: 800 }

  return (
    // The other two screens already honour the system reduced-motion setting,
    // and this is the page with the most movement on it.
    <MotionConfig reducedMotion="user">
    <div style={{ maxWidth: 940, margin: "0 auto",
      padding: "clamp(1.2rem, 4vh, 2rem) 1.2rem 5rem" }}>

      {/* The back control is a tinted warm pill with a coloured border, an
          arrow that drifts left on its own and a shadow that lifts under the
          cursor: the same language as the chapter buttons, so it reads as
          something to click rather than as a hairline grey label. */}
      <motion.button onClick={goHome}
        whileHover={{ x: -3, boxShadow: `0 8px 22px ${warm}3d` }}
        whileTap={{ scale: 0.97 }}
        style={{ background: darkMode ? `${warm}1e` : `${warm}12`,
          border: `1.5px solid ${warm}66`, borderRadius: 999,
          padding: "0.55rem 1.2rem 0.55rem 1rem", color: warmT,
          ...MONO, fontSize: "0.92rem", fontWeight: 800, letterSpacing: "0.12em",
          textTransform: "uppercase", cursor: "pointer", marginBottom: "1.6rem",
          display: "inline-flex", alignItems: "center", gap: "0.55rem",
          boxShadow: `0 3px 12px ${warm}1f`, transition: "box-shadow 0.2s" }}>
        <motion.span aria-hidden="true"
          animate={{ x: [0, -4, 0] }}
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
          style={{ display: "inline-block", fontSize: "1.05rem" }}>←</motion.span>
        Home
      </motion.button>

      {ids.length === 0 ? (
        /* The empty state draws all 193 skills, every one of them dark,
           rather than an icon over the words "nothing to draw yet". There is
           plenty to draw before a single answer has been given, and a dark
           sky is not a picture of nothing having happened. */
        <div>
          <div style={{ ...EY, marginBottom: "0.9rem" }}>What Kaus is watching for</div>
          <h1 style={{ ...H1, fontSize: "clamp(2rem,7vw,3rem)", margin: "0 0 1.2rem" }}>
            Nothing up there is lit<br />
            <span style={{ color: warm, fontStyle: "italic" }}>yet.</span>
          </h1>
          <Observatory skills={{}} overall={0} tier={null} lit={0} attempts={0}
            chaptersIn={0} reduce={reduceMotion} narrow={narrow} />
          <div style={{ maxWidth: 660 }}>
            <PiSays id="empty" mood="thinking" dark={darkMode} size={52}
              text="One star for every skill in the app. Every practice question you answer is tagged with exactly one of them, and the first answer you give lights the first star. Nothing here is a score until there is something to score.">
              <div style={{ fontFamily: SERIF, fontWeight: 500, color: ink,
                fontSize: "clamp(1.22rem,3.7vw,1.44rem)", lineHeight: 1.55 }}>
                One star for every skill in the app. Every practice question you answer is
                tagged with exactly one of them, and the first answer you give lights the
                first star. Nothing here is a score until there is something to score.
              </div>
            </PiSays>
          </div>
        </div>
      ) : (
        <>
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }} style={{ maxWidth: 640 }}>
            <div style={{ ...EY, marginBottom: "0.9rem" }}>What Kaus has watched you do</div>
            <h1 style={{ ...H1, fontSize: "clamp(2rem,7vw,3rem)", margin: "0 0 1.2rem" }}>
              The map of your<br />
              <span style={{ color: warm, fontStyle: "italic" }}>mathematical mind.</span>
            </h1>
          </motion.div>

          {/* What leads the page: the growth curve and the chapter profile. A
              ring with six points lit out of 193 is a picture of the database
              rather than a reading of a person, and it answers neither "is
              this getting better" nor "where is this strong". The
              constellation is still on the page, further down, where it does
              the one job it is good at: picking a skill. */}
          <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.12 }}
            style={{ border: `1.5px solid ${bdr}`, borderLeft: `8px solid ${oTier.color}`,
                     borderRadius: 22, background: card,
                     padding: "clamp(1.3rem,3.5vw,2.1rem) clamp(1.2rem,3.5vw,2.2rem) clamp(1.5rem,3.5vw,2.2rem)",
                     marginBottom: "1.8rem", maxWidth: 980,
                     boxShadow: darkMode ? "none" : "0 14px 40px rgba(26,24,20,0.07)" }}>
            <MindProfile dark={darkMode} onGo={ch => { setZoom(ch); scrollToShape() }} />
          </motion.div>

          {/* and Pi, saying the one thing about that sky that is worth saying
              to THIS reader, computed rather than written */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
            style={{ marginBottom: "1.5rem", maxWidth: 680 }}>
            <PiSays id="sky" text={skyLine.say} mood="thinking" dark={darkMode} size={52}>
              <div style={{ fontFamily: SERIF, fontWeight: 500, color: ink,
                fontSize: "clamp(1.22rem,3.7vw,1.44rem)", lineHeight: 1.55 }}>
                {skyLine.jsx}
              </div>
            </PiSays>
          </motion.div>

          {/* what a skill actually is, said by naming six */}
          {unasked.length > 0 && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.55 }}
              style={{ marginBottom: "1.6rem", borderRadius: 18,
                border: `1px solid ${bdr}`, padding: "1rem 1.1rem 1.1rem",
                background: darkMode
                  ? "linear-gradient(150deg, rgba(90,110,180,0.10), rgba(255,255,255,0.015))"
                  : "linear-gradient(150deg, rgba(90,110,180,0.07), rgba(0,0,0,0.012))" }}>
              <div style={{ ...EY, fontSize: "0.86rem", marginBottom: "0.45rem" }}>
                what a skill is, and where the other 193 are
              </div>
              <div style={{ fontSize: "1.2rem", color: ink, lineHeight: 1.62,
                marginBottom: "0.8rem" }}>
                A skill is the <b>tag on a practice question</b>, and it lives inside one of
                the 22 chapters. Here are six real ones, with their chapters, that no question
                has put to you yet.
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
                {unasked.map(({ tag, ch }, i) => {
                  const c = chapterColor(ch)
                  const ct = textSafe(c, darkMode)
                  return (
                    <motion.span key={tag}
                      initial={{ opacity: 0, y: 8, scale: 0.94 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      whileHover={{ y: -2 }}
                      transition={{ delay: 0.62 + i * 0.07, duration: 0.38 }}
                      style={{ display: "inline-flex", alignItems: "center",
                        gap: "0.5rem", border: `1.5px solid ${c}66`, borderRadius: 14,
                        background: darkMode
                          ? `linear-gradient(135deg, ${c}26, ${c}0e)`
                          : `linear-gradient(135deg, ${c}18, ${c}07)`,
                        padding: "0.42rem 0.8rem 0.42rem 0.55rem",
                        boxShadow: `0 3px 12px ${c}1f` }}>
                      {/* the chapter's own mark, on its own disc, so the chip
                          reads as a place before it reads as a word */}
                      <span aria-hidden="true" style={{ width: 26, height: 26,
                        borderRadius: 9, flexShrink: 0, display: "grid",
                        placeItems: "center", fontSize: "0.94rem",
                        background: darkMode ? `${c}33` : `${c}1c`,
                        border: `1px solid ${c}44` }}>
                        {chapterMeta(ch).icon || "\u2726"}
                      </span>
                      <span style={{ display: "flex", flexDirection: "column",
                        lineHeight: 1.15 }}>
                        <b style={{ fontSize: "1.04rem", color: ink, fontWeight: 700 }}>
                          {skillLabel(tag)}
                        </b>
                        <span style={{ ...MONO, fontSize: "0.78rem", color: ct,
                          fontWeight: 700, letterSpacing: "0.04em" }}>
                          {chapterMeta(ch).short}
                        </span>
                      </span>
                    </motion.span>
                  )
                })}
                <span style={{ ...MONO, fontSize: "0.9rem", color: ink2,
                  alignSelf: "center", paddingLeft: "0.2rem" }}>
                  and {TOTAL_SKILLS - ids.length - unasked.length} more
                </span>
              </div>
            </motion.div>
          )}

          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.5 }} style={{ maxWidth: 640 }}>
            {/* The intro prints its two counts as figures rather than hiding
                them inside the paragraph at the weight of the words around
                them, and its last line says what the page is FOR instead of
                stopping at what it is. */}
            <p style={{ fontSize: "clamp(1.3rem,3.9vw,1.48rem)", fontWeight: 500, color: ink,
              lineHeight: 1.7, margin: "0 0 1rem" }}>
              Every question you answer is tagged with the <b>one skill</b> it tests, and that
              tag is the only thing that moves.
            </p>
            <p style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 500,
              fontSize: "clamp(1.22rem,3.7vw,1.4rem)", color: ink, lineHeight: 1.55,
              margin: "0 0 1.4rem", maxWidth: 560 }}>
              The dents are not the failures. They are the only part of this page that tells
              you what to do next, and <b style={{ color: warm, fontStyle: "normal" }}>every
              point on it opens</b>.
            </p>
          </motion.div>

          {/* ── the instrument ──────────────────────────────────────────── */}
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1 }}
            style={{ border: `1px solid ${bdr}`, borderRadius: 26,
              padding: "0.6rem 0.8rem 1.1rem", marginBottom: "1.1rem",
              background: darkMode ? `linear-gradient(140deg, ${warm}12, ${sage}0b)`
                                   : `linear-gradient(140deg, ${warm}0b, ${sage}07)` }}>
            {/* There are 193 skill tags in the app, so the figure carries
                chapters and a chapter opens into its own skills. This strip
                is the thing that says which of the two is on screen. It is a
                sentence and a door, not a breadcrumb: a reader who never
                reads it still gets told what a point means before being asked
                to click one. */}
            <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap",
              gap: "0.6rem", padding: "0.55rem 0.4rem 0.7rem" }}>
              {view.level === "skill" && !view.sole && (
                <motion.button onClick={() => { setZoom(null); setHover(null); setShowAll(false) }}
                  whileHover={{ x: -3 }} whileTap={{ scale: 0.97 }}
                  style={{ background: darkMode ? `${warm}1e` : `${warm}12`,
                    border: `1.5px solid ${warm}66`, borderRadius: 999,
                    padding: "0.4rem 0.9rem", color: warmT, cursor: "pointer",
                    ...MONO, fontSize: "0.86rem", fontWeight: 800,
                    letterSpacing: "0.1em", textTransform: "uppercase" }}>
                  ← all chapters
                </motion.button>
              )}
              <div style={{ flex: "1 1 260px", minWidth: 0 }}>
                {view.level === "chapter" ? (
                  <>
                    <div style={{ ...EY, fontSize: "1rem", marginBottom: "0.4rem" }}>
                      The whole mind · {realChapters} of 22 chapters
                    </div>
                    <div style={{ fontFamily: SERIF, fontSize: "clamp(1.3rem,4vw,1.6rem)",
                      fontWeight: 700, color: ink, lineHeight: 1.25,
                      letterSpacing: "-0.015em", marginBottom: "0.5rem" }}>
                      Every chapter pulls the outline out as far as you are good at it.
                    </div>
                    <div style={{ fontSize: "clamp(1.08rem,3.2vw,1.2rem)", color: ink2,
                      lineHeight: 1.6 }}>
                      So the shape is not decoration. A chapter nobody has asked you about
                      cannot pull at all and sits at the centre, which means{" "}
                      <b style={{ color: ink }}>every dent in this outline is a place the work
                      has not reached yet</b>. Click a point and that chapter comes apart into
                      the skills underneath it.
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ ...EY, fontSize: "1rem", marginBottom: "0.4rem",
                      color: chapterColor(view.chapter) }}>
                      {chapterMeta(view.chapter).icon} {chapterMeta(view.chapter).name}
                    </div>
                    <div style={{ fontSize: "clamp(1.08rem,3.2vw,1.2rem)", color: ink2,
                      lineHeight: 1.6 }}>
                      {view.sole
                        ? <>One point per skill, and the further out it sits the better you
                            are at it. There are <b style={{ color: ink }}>{TOTAL_SKILLS}</b>{" "}
                            skills across the twenty-two chapters, far too many to draw at
                            once, so the moment a second chapter has anything in it this
                            figure switches to one point per chapter instead.</>
                        : <>One point per skill, same rule: further out is better.{" "}
                            <b style={{ color: ink }}>{view.nodes.length}</b> of this
                            chapter's {CHAPTER_SIZE[view.chapter]} have been asked about so
                            far.</>}
                    </div>
                  </>
                )}
              </div>
            </div>
            <div ref={shapeRef} style={{ scrollMarginTop: 16 }} />
            <MindShape ids={ids} skills={skills} picked={picked} onPick={openSkill}
              zoom={zoom} onZoom={pickChapter} openCh={focus} noLabels={narrow}
              ink={ink} ink2={ink2} bdr={bdr} card={card} dark={darkMode} />
            {narrow && (
              <div style={{ ...MONO, fontSize: "0.92rem", color: ink2, textAlign: "center",
                lineHeight: 1.5, margin: "0.2rem 0 0.7rem" }}>
                {view.level === "chapter"
                  ? "tap a chapter below to open it in the panel"
                  : "tap a point, or use the list further down, where every one is named"}
              </div>
            )}
            {/* On a phone the figure carries no labels, which at chapter
                level would leave the dots anonymous with no way to tell which
                chapter is which. The chapters come out as chips underneath
                instead, strongest first, and each one is the same door its
                point is. */}
            {narrow && view.level === "chapter" && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem",
                justifyContent: "center", margin: "0 0 1rem" }}>
                {[...view.nodes].sort((a, b) => b.rating - a.rating).map(n => {
                  const t = tierForRating(n.rating)
                  return (
                    <button key={n.key} onClick={() => pickChapter(n.ch)}
                      style={{ display: "inline-flex", alignItems: "baseline", gap: "0.4rem",
                        border: `1.5px solid ${t.color}55`, borderRadius: 999,
                        background: darkMode ? `${t.color}16` : `${t.color}0b`,
                        padding: "0.32rem 0.8rem", cursor: "pointer", fontFamily: "inherit" }}>
                      <span style={{ ...MONO, fontSize: "0.92rem", color: ink }}>{n.label}</span>
                      <b style={{ ...MONO, fontSize: "0.92rem", fontWeight: 800,
                        color: t.color }}>{Math.round(n.rating)}</b>
                    </button>
                  )
                })}
              </div>
            )}
            {/* A legend row is a swatch and a sentence lying loose on a
                background; a legend CARD is an object, and three of them side
                by side are read as three things the picture is showing, which
                is what they are. */}
            {view.nodes.length >= 3 ? (
              <div style={{ display: "grid", gap: "0.8rem", margin: "0.6rem 0 1.3rem",
                gridTemplateColumns: "repeat(auto-fit,minmax(250px,1fr))" }}>
                {[
                  /* These three cards are three MOMENTS, not three
                     properties, so the first one does not repeat the radius
                     rule the strip above it already gives. */
                  { kind: "solid", col: warm, name: "the shape now",
                    say: <>where every point stands{" "}
                      <b style={{ color: ink }}>as of this second</b></> },
                  moved > 0 && { kind: "dashed", col: ink2, name: "a week ago",
                    say: <><b style={{ color: ink }}>{moved} point{moved === 1 ? "" : "s"}</b>{" "}
                      {moved === 1 ? "has" : "have"} moved since. The gap between the two
                      outlines is your week.</> },
                  targetGain > 0 && weakNode && { kind: "dotted",
                    col: tierForRating(weakNode.rating).color, name: "if the dent came out",
                    say: <>the weakest point here, <b style={{ color: ink }}>{weakNode.label}</b>,
                      pulled level with the others, which is{" "}
                      <b style={{ color: ink }}>{targetGain} rating</b> away</> },
                ].filter(Boolean).map(r => (
                  <motion.div key={r.name}
                    initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: 0.3 }}
                    style={{ borderRadius: 14, border: `1.5px solid ${r.col}55`,
                      background: darkMode ? `${r.col}12` : `${r.col}0a`,
                      padding: "1.05rem 1.15rem 1.15rem" }}>
                    <svg width="72" height="16" style={{ display: "block", marginBottom: "0.5rem" }}>
                      <line x1="2" y1="8" x2="70" y2="8" stroke={r.col} strokeWidth="3"
                        strokeLinecap="round"
                        strokeDasharray={r.kind === "dashed" ? "5 6"
                          : r.kind === "dotted" ? "2 7" : undefined} />
                      {r.kind === "solid" && <circle cx="36" cy="8" r="4.5" fill={r.col}
                        stroke={card} strokeWidth="1.8" />}
                    </svg>
                    <div style={{ ...MONO, fontSize: "1rem", fontWeight: 800,
                      letterSpacing: "0.13em", textTransform: "uppercase", color: r.col,
                      marginBottom: "0.42rem" }}>{r.name}</div>
                    <div style={{ fontSize: "clamp(1.06rem,3vw,1.16rem)", color: ink2,
                      lineHeight: 1.58 }}>
                      {r.say}</div>
                  </motion.div>
                ))}
              </div>
            ) : (
              <div style={{ ...MONO, fontSize: "1.08rem", color: ink2, textAlign: "center",
                lineHeight: 1.7, margin: "0.6rem 0 1.2rem" }}>
                {view.level === "chapter"
                  ? `${view.nodes.length === 1 ? "one chapter" : "two chapters"} so far`
                  : view.sole
                    ? `${view.nodes.length === 1 ? "one skill" : "two skills"} rated so far`
                    : `${view.nodes.length === 1 ? "one skill" : "two skills"} rated in this chapter, out of ${CHAPTER_SIZE[view.chapter]}`} ·
                three is where it starts being a shape
              </div>
            )}

            {/* The dashed rings, named. Each chip carries the ring itself,
                so the eye matches it to the figure; the ones already passed
                are filled and the ones ahead are hollow, which turns a key
                into a scoreboard at no extra cost. */}
            <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap",
              gap: "0.5rem", marginBottom: "1.1rem" }}>
              {ringsForValues(view.nodes.map(n => n.rating)).map(t => {
                const past = scopeCentre >= t.min
                return (
                  <span key={t.name} style={{ display: "inline-flex", alignItems: "center",
                    gap: "0.5rem", ...MONO, fontSize: "1.02rem", fontWeight: past ? 800 : 600,
                    color: past ? t.color : ink2,
                    border: `1.5px ${past ? "solid" : "dashed"} ${past ? t.color : bdr}`,
                    background: past ? (darkMode ? `${t.color}18` : `${t.color}0d`) : "transparent",
                    borderRadius: 999, padding: "0.38rem 0.95rem" }}>
                    <svg width="15" height="15" style={{ display: "block", flexShrink: 0 }}>
                      <circle cx="7.5" cy="7.5" r="6" fill="none" stroke={t.color}
                        strokeWidth="1.8" strokeDasharray="2 3" />
                    </svg>
                    {t.name} {t.min}
                  </span>
                )
              })}
            </div>

            {/* the thesis of the whole page, on a line of its own rather than
                sharing one with a caption about which dots are which */}
            {ids.length >= 3 && (
              <div style={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 500,
                fontSize: "clamp(1.32rem,4.2vw,1.62rem)", color: ink, textAlign: "center",
                lineHeight: 1.45, margin: "0.4rem auto 0.5rem", maxWidth: 580 }}>
                No two people ever get the same shape.
              </div>
            )}
          </motion.div>

          {/* ── whichever point is open ─────────────────────────────────── */}
          {/* The panel follows the figure. Outside, the subject is a chapter
              and the questions are coverage and growth; inside, the subject
              is one skill. One panel that changes, never two stacked. */}
          <AnimatePresence mode="wait">
            {view.level === "chapter" && focus && (
              <ChapterPanel key={`ch${focus}`} n={focus} skills={skills}
                list={groups.get(focus) || []} overall={overall}
                pal={{ ink, ink2, bdr, card, sage, sandT, warm, warmT, dark: darkMode }}
                onZoomIn={() => zoomInto(focus)}
                onGo={onOpenFix ? (n => onOpenFix({ mod: n, slide: 0 })) : null}
                onPickSkill={openSkill} />
            )}
            {view.level === "skill" && cur && (
              <motion.div key={picked}
                initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.35 }}
                style={{ background: card, border: `1px solid ${bdr}`,
                  borderTop: `5px solid ${curT.color}`, borderRadius: 22,
                  padding: "1.4rem 1.5rem 1.5rem", marginBottom: "2.2rem" }}>

                {/* Two numbers on one screen with nothing naming either is
                    what makes a reader ask which of them is true. The skill's
                    rating and the overall are named, set side by side, with
                    the distance between them written on the line that joins
                    them, because that distance IS the point of the panel. */}
                {/* This line announces the evidence rather than calling the
                    open skill the dent: on a page of 193 skills the lowest
                    one is nearly always the one with a single answer behind
                    it, and the evidence is what decides how much of the rest
                    of the panel to believe. */}
                <div style={{ ...EY, color: curT.color, marginBottom: "0.5rem" }}>
                  {ev.level === "measured" ? `Measured · ${ev.n} answers`
                    : ev.level === "provisional" ? `${ev.n} answers · measured at ${MEASURED_AT}`
                    : ev.n === 1 ? "One answer so far"
                    : ev.n === 0 ? "Not answered yet" : `${ev.n} answers · too few to rank`}
                </div>
                <div style={{ fontFamily: SERIF, fontSize: "clamp(1.85rem,6vw,2.6rem)",
                  fontWeight: 700, color: ink, lineHeight: 1.12, letterSpacing: "-0.02em",
                  marginBottom: "0.6rem" }}>
                  {skillLabel(picked)}
                </div>
                {/* Among 193 skills the first question a bare skill name
                    raises is which chapter it came from, and the chip answers
                    that and walks the figure there at the same time. */}
                <button onClick={() => openChapter(chapterOf(picked))}
                  style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem",
                    border: `1.5px solid ${chapterColor(chapterOf(picked))}55`,
                    background: darkMode ? `${chapterColor(chapterOf(picked))}16`
                                         : `${chapterColor(chapterOf(picked))}0c`,
                    borderRadius: 999, padding: "0.3rem 0.85rem", cursor: "pointer",
                    fontFamily: "inherit", marginBottom: "1.1rem" }}>
                  <span style={{ fontSize: "1rem" }}>{chapterMeta(chapterOf(picked)).icon}</span>
                  <span style={{ ...MONO, fontSize: "0.9rem", fontWeight: 700,
                    color: chapterColor(chapterOf(picked)) }}>
                    {chapterMeta(chapterOf(picked)).name}
                  </span>
                </button>

                {(() => {
                  const gap = Math.round(cur.rating - overall)
                  return (
                    <div style={{ display: "flex", alignItems: "center", gap: "0.9rem",
                      flexWrap: "wrap", marginBottom: "1.2rem" }}>
                      <div style={{ textAlign: "center", borderRadius: 16, flexShrink: 0,
                        border: `2px solid ${curT.color}`, padding: "0.55rem 1.1rem 0.65rem",
                        background: darkMode ? `${curT.color}1e` : `${curT.color}10` }}>
                        <div style={{ ...MONO, fontSize: "0.76rem", fontWeight: 800,
                          letterSpacing: "0.14em", textTransform: "uppercase", color: curT.color,
                          opacity: 0.85 }}>this skill</div>
                        <div style={{ fontFamily: SERIF, fontSize: "2.9rem", fontWeight: 800,
                          color: curT.color, lineHeight: 1.05 }}>{Math.round(cur.rating)}</div>
                        <div style={{ ...MONO, fontSize: "0.9rem", fontWeight: 800,
                          letterSpacing: "0.12em", textTransform: "uppercase",
                          color: curT.color }}>{curT.name}</div>
                      </div>

                      <div style={{ flex: "1 1 120px", minWidth: 90, textAlign: "center" }}>
                        <div style={{ ...MONO, fontSize: "0.94rem", fontWeight: 800,
                          color: gap === 0 ? ink2 : gap > 0 ? sage : "#A32D2D",
                          marginBottom: "0.2rem" }}>
                          {gap === 0 ? "dead level"
                            : `${Math.abs(gap)} ${gap > 0 ? "above" : "below"}`}
                        </div>
                        <div style={{ height: 2, borderRadius: 1,
                          background: `linear-gradient(90deg, ${curT.color}, ${oTier.color})` }} />
                      </div>

                      <div style={{ textAlign: "center", borderRadius: 16, flexShrink: 0,
                        border: `1.5px dashed ${oTier.color}88`, padding: "0.55rem 1.1rem 0.65rem",
                        background: darkMode ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.015)" }}>
                        <div style={{ ...MONO, fontSize: "0.76rem", fontWeight: 800,
                          letterSpacing: "0.14em", textTransform: "uppercase", color: ink2 }}>
                          all {ids.length} together
                        </div>
                        <div style={{ fontFamily: SERIF, fontSize: "2.3rem", fontWeight: 800,
                          color: ink, lineHeight: 1.05 }}>{overall}</div>
                        <div style={{ ...MONO, fontSize: "0.9rem", fontWeight: 800,
                          letterSpacing: "0.12em", textTransform: "uppercase",
                          color: ink2 }}>{oTier.name}</div>
                      </div>
                    </div>
                  )
                })()}

                <Ladder rating={cur.rating} bdr={bdr} ink={ink} ink2={ink2} dark={darkMode} />

                {/* The same three cells the room uses: a number on a screen
                    with nothing saying what it is a number OF, or what would
                    move it, says nothing. The third cell is arithmetic the
                    page can actually do, not encouragement. */}
                {(() => {
                  const need = nextT ? Math.ceil(nextT.min - cur.rating) : 0
                  const runs = need > 0 ? Math.ceil(need / 32) : 0
                  const cell = (tag, body, c, big) => (
                    <div style={{ flex: "1 1 210px", minWidth: 0, borderRadius: 16,
                      border: `2px solid ${c}55`,
                      background: darkMode ? `${c}12` : `${c}0a`, padding: "0.9rem 1rem" }}>
                      <div style={{ ...MONO, fontSize: "0.74rem", letterSpacing: "0.16em",
                        textTransform: "uppercase", color: c, fontWeight: 800,
                        marginBottom: "0.35rem" }}>{tag}</div>
                      <div style={{ fontFamily: big ? SERIF : "inherit",
                        fontWeight: big ? 700 : 400,
                        fontSize: big ? "clamp(1.24rem,4vw,1.44rem)" : "1.2rem",
                        color: big ? c : ink, lineHeight: 1.45 }}>{body}</div>
                    </div>
                  )
                  return (
                    <div style={{ marginTop: "1.3rem" }}>
                      <div style={{ display: "flex", gap: "0.65rem", flexWrap: "wrap" }}>
                        {cell("what the number is",
                          <>{Math.round(cur.rating)}, built out of {cur.attempts || 0}{" "}
                            answer{(cur.attempts || 0) === 1 ? "" : "s"}
                            {ev.level === "untested"
                              ? <>, which is too few to rank it against anything</>
                              : <>, which is {ordinal(chRank)} of the {chList.length} you have
                                  rated in {chapterMeta(chOf).name}</>}</>, ink2, false)}
                        <div style={{ display: "grid", placeItems: "center", flex: "0 0 auto",
                          color: curT.color, fontSize: "1.7rem", fontWeight: 800,
                          lineHeight: 1 }}>→</div>
                        {cell("which is", <>how reliably you get this right at practice pace,
                          not how much of it you have seen</>, curT.color, true)}
                      </div>
                      <div style={{ marginTop: "0.65rem", borderRadius: 16,
                        border: `2px dashed ${sandT}77`,
                        background: darkMode ? "rgba(216,178,74,0.06)" : "rgba(168,137,62,0.05)",
                        padding: "0.9rem 1rem" }}>
                        <div style={{ ...MONO, fontSize: "0.74rem", letterSpacing: "0.16em",
                          textTransform: "uppercase", color: sandT, fontWeight: 800,
                          marginBottom: "0.35rem" }}>what would move it</div>
                        <div style={{ fontSize: "1.22rem", color: ink, lineHeight: 1.6 }}>
                          {ev.level === "untested"
                            ? <><b style={{ color: sandT }}>{PROVISIONAL_AT - ev.n} more
                                answer{PROVISIONAL_AT - ev.n === 1 ? "" : "s"}</b> and this page
                                will put it in the ranking;{" "}
                                <b>{MEASURED_AT - ev.n}</b> more and it stops calling the number
                                a guess. Nothing else moves it. The tier above can wait.</>
                            : <>A right answer lifts it and a wrong one drops it, never by the
                                same amount. An easy question got right is worth almost nothing;
                                the same question missed is expensive. And every move shrinks as
                                the answers pile up, because a number with evidence under it
                                should not lurch.{" "}</>}
                          {ev.level === "untested" ? null
                            : need > 0
                              ? <>So {need} to reach {nextT.name} is roughly{" "}
                                  <b style={{ color: sandT }}>{runs} clean answer{runs === 1 ? "" : "s"}</b>,
                                  give or take whatever the questions throw at you. A session,
                                  not a project.</>
                              : <>There is no tier above this one, so the number now only moves
                                  if you let it slip.</>}
                        </div>
                      </div>
                    </div>
                  )
                })()}

                {/* The sentence states its point instead of explaining what
                    an average is on the way to it. */}
                {/* The overall is an evidence-weighted mean, so what a gain
                    on one skill does to it turns on how many answers that
                    skill has, not on how low it is: lifting the weakest moves
                    the headline no further than lifting any other. The
                    sentence here is about headroom, not leverage, and it
                    holds only once the number has enough answers to be
                    believed at all. */}
                <div style={{ fontSize: "clamp(1.32rem,4vw,1.5rem)", color: ink,
                  lineHeight: 1.58, margin: "1.4rem 0 0.2rem", maxWidth: 640,
                  fontFamily: SERIF, fontWeight: 500 }}>
                  {ev.level === "untested" ? (
                    <>{ev.n === 1 ? "One answer stands" : `${ev.n} answers stand`} behind this,
                      so what you are looking at is{" "}
                      <b style={{ color: curT.color }}>where everybody starts</b>, nudged{" "}
                      {ev.n === 1 ? "once" : ev.n === 2 ? "twice" : `${ev.n} times`}. Not a
                      weakness. A blank.</>
                  ) : chRank === 1 ? (
                    <>Nothing you have rated in {chapterMeta(chOf).name} is stronger, and it
                      has <b style={{ color: curT.color }}>{ev.n} answers</b> behind it rather
                      than a lucky run.</>
                  ) : (
                    <>{ordinal(chRank)} of the {chList.length} you have rated in{" "}
                      {chapterMeta(chOf).name}.{" "}
                      {nextT ? <>Another <b style={{ color: curT.color }}>{Math.ceil(nextT.min - cur.rating)}</b>{" "}
                        and it crosses into {nextT.name}.</> : <>It is at the top of the ladder.</>}
                    </>
                  )}
                </div>

                {/* Pi reads the numbers and says the one thing they add up
                    to. Every branch below is computed from this skill's own
                    record, never pooled and never flattering: the line about
                    guessing only fires on a real hit rate, the line about one
                    answer only fires when there has genuinely been one. */}
                {(() => {
                  const wk = Math.round(cur.rating - ratingAt(cur, Date.now() - WEEK))
                  const gap = Math.round(cur.rating - overall)
                  const toNext = nextT ? Math.ceil(nextT.min - cur.rating) : null
                  let mood = "thinking", line = null
                  if (cur.attempts < PROVISIONAL_AT) {
                    mood = "idle"
                    line = <>{cur.attempts === 1 ? "One answer" : `${cur.attempts} answers`}.
                      This number is a guess wearing a confident face, and it will not mean
                      anything until you have fed it a few more. That is not a criticism of
                      you, it is how the arithmetic works.</>
                  } else if (wk <= -15) {
                    mood = "thinking"
                    line = <>Down <b style={{ color: "#A32D2D" }}>{Math.abs(wk)}</b> this week.
                      That is usually what it looks like when you start answering faster than
                      you are reading.</>
                  } else if (wk >= 20) {
                    mood = "correct"
                    line = <>Up <b style={{ color: sage }}>{wk}</b> this week, the biggest move
                      on the shape. Whatever you changed, do it again.</>
                  } else if (acc !== null && acc < 55 && cur.attempts >= 5) {
                    mood = "thinking"
                    line = <>{cur.correct} right out of {cur.attempts}. That is not a reading
                      problem. Something specific is going wrong at the same step every time,
                      and the panel underneath probably knows which.</>
                  } else if (chRank === chList.length && chList.length >= 3 && gap < -120) {
                    mood = "thinking"
                    line = <>The lowest of the {chList.length} you have rated in{" "}
                      {chapterMeta(chOf).name}, and more than a hundred under your own overall.
                      Enough answers behind it to be a real gap rather than a blank, which is
                      the polite way of saying you cannot blame the sample size. Worth an
                      afternoon.</>
                  } else if (chRank === 1 && ev.solid) {
                    mood = "correct"
                    line = <>This is the one you come to when you want to feel clever. It is not
                      the one that needs you.</>
                  } else if (toNext !== null && toNext <= 40) {
                    mood = "idle"
                    line = <><b style={{ color: nextT.color }}>{toNext}</b> from {nextT.name}.
                      That is a handful of clean answers, not a project.</>
                  } else if (toNext !== null) {
                    mood = "idle"
                    line = <>{toNext} from {nextT.name}. Nothing dramatic: it is the kind of gap
                      that closes on an ordinary afternoon.</>
                  }
                  if (!line) return null
                  return (
                    <div style={{ display: "flex", alignItems: "flex-start", gap: "0.85rem",
                      flexWrap: "wrap", marginTop: "1.1rem", padding: "0.85rem 1.05rem",
                      borderRadius: 15, border: `1.5px solid ${curT.color}55`,
                      background: darkMode ? `${curT.color}12` : `${curT.color}0a` }}>
                      <div style={{ flexShrink: 0, marginTop: "-0.15rem" }}>
                        <Coach mood={mood} size={50} showBubble={false} autoSpeak={false}
                          dark={darkMode} />
                      </div>
                      <div style={{ flex: "1 1 220px", minWidth: 0, fontSize: "1.14rem",
                        color: ink, lineHeight: 1.65 }}>{line}</div>
                    </div>
                  )
                })()}

                {/* Five numbers in one undifferentiated row read as the same
                    kind of fact, and they are not: one half is a record of
                    what happened and the other half is a forecast. Two
                    groups, and the week's movement carries its own sign
                    colour, because it is the only one of the five that can be
                    bad news. */}
                {(() => {
                  const wk = Math.round(cur.rating - ratingAt(cur, Date.now() - WEEK))
                  const wkCol = wk > 0 ? sage : wk < 0 ? "#A32D2D" : ink2
                  const GROUPS = [
                    { head: "what you have done", col: ink2, items: [
                      ["answered", `${cur.attempts}`, ink],
                      ["got right", acc === null ? "·" : `${cur.correct}`, ink],
                      ["hit rate", acc === null ? "·" : `${acc}%`, ink],
                    ] },
                    { head: "where it is going", col: curT.color, items: [
                      ["this week", wk === 0 ? "level" : (wk > 0 ? `+${wk}` : `${wk}`), wkCol],
                      ["best ever", `${Math.round(cur.bestRating)}`, ink],
                      [nextT ? `to ${nextT.name}` : "headroom",
                        nextT ? `${Math.ceil(nextT.min - cur.rating)}` : "none",
                        nextT ? nextT.color : ink2],
                    ] },
                  ]
                  return (
                    <div style={{ display: "grid", gap: "0.7rem", margin: "1.2rem 0 0.4rem",
                      gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))" }}>
                      {GROUPS.map(g => (
                        <div key={g.head} style={{ borderRadius: 14,
                          border: `1.5px solid ${g.col}44`, padding: "0.8rem 0.95rem",
                          background: darkMode ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.015)" }}>
                          <div style={{ ...MONO, fontSize: "0.82rem", letterSpacing: "0.14em",
                            textTransform: "uppercase", color: g.col, fontWeight: 800,
                            marginBottom: "0.55rem" }}>{g.head}</div>
                          <div style={{ display: "flex", gap: "1.3rem", flexWrap: "wrap" }}>
                            {g.items.map(([k, v, c]) => (
                              <div key={k}>
                                <div style={{ fontFamily: SERIF, fontSize: "1.7rem",
                                  fontWeight: 800, color: c, lineHeight: 1.05 }}>{v}</div>
                                <div style={{ ...MONO, fontSize: "0.84rem", color: ink2,
                                  letterSpacing: "0.06em" }}>{k}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                })()}

                {cur.history && cur.history.length >= 2 ? (
                  <div style={{ marginTop: "0.8rem" }}>
                    <div style={{ ...MONO, fontSize: "0.86rem", letterSpacing: "0.14em",
                      textTransform: "uppercase", color: ink2, marginBottom: "0.45rem" }}>
                      every answer that moved it
                    </div>
                    <Curve history={cur.history} color={curT.color} bdr={bdr} />
                  </div>
                ) : (
                  <div style={{ ...MONO, fontSize: "1rem", color: ink2,
                    marginTop: "0.8rem" }}>
                    a curve needs two answers, and this one has not got there yet
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── the index ───────────────────────────────────────────────── */}
          {/* A ranked list of numbers gives the order and nothing else, and
              the order was never in doubt. Every row that has something true
              to say about itself says it, in one short line, computed from
              that row's own record; the rows with nothing to say stay quiet,
              because a remark attached to every single line is wallpaper
              again. Above the list, Pi says the one thing that is about the
              SET rather than about any row in it. */}
          {/* A flat list of every rated skill would be a wall at 193, so it
              follows the figure: inside a chapter it is that chapter's
              skills, outside it is the whole set, and in either case it stops
              at twenty-four rows until the reader asks for the rest. Every
              row carries the chapter it belongs to, so the list stays
              navigable when it is long. */}
          <div style={{ ...EY, fontSize: "1rem", marginBottom: "0.4rem" }}>
            {rowIds.length === ids.length
              ? <>All {ids.length}, strongest first</>
              : view.level === "skill" && !view.sole && !showAll
                ? <>{chapterMeta(view.chapter).name} · {rowIds.length}{" "}
                    of your {ids.length}, strongest first</>
                : <>The top {rowIds.length} of {ids.length}, strongest first</>}
          </div>
          {/* The order of the reader's own skills is the one thing on this
              page they could have guessed before arriving, so the heading
              does not announce it. What the list is for is the distance
              between the rows and how much evidence each number rests on,
              and the heading says so. */}
          <div style={{ fontFamily: SERIF, fontSize: "clamp(1.45rem,4.6vw,1.9rem)",
            fontWeight: 700, color: ink, letterSpacing: "-0.015em", lineHeight: 1.22,
            marginBottom: "0.55rem", maxWidth: 760 }}>
            The order was never the question.
          </div>
          <div style={{ fontSize: "clamp(1.08rem,3.2vw,1.2rem)", color: ink2,
            lineHeight: 1.62, marginBottom: "1rem", maxWidth: 760 }}>
            You could have named your best chapter before you opened this page. What you
            could not have named is{" "}
            <b style={{ color: ink }}>how far apart these rows really are</b>, and which of
            these numbers have enough answers under them to be worth believing. Both are
            printed on every line.
          </div>

          {/* This sentence is about the rows actually on screen, not about
              the whole set: inside a chapter it must not count the thin
              ratings of all 193 while showing seven. */}
          {rowIds.length >= 3 && (() => {
            const thin = rowIds.filter(id => (skills[id].attempts || 0) < PROVISIONAL_AT).length
            const pool = ranked(skills, rowIds)
              .sort((a, b) => skills[b].rating - skills[a].rating)
            const spread = pool.length >= 2
              ? Math.round(skills[pool[0]].rating - skills[pool[pool.length - 1]].rating) : 0
            let line = null, mood = "thinking"
            if (pool.length < 2) {
              mood = "idle"
              line = <>Nothing here has four answers behind it yet, so there is no spread worth
                reporting. The order on this list is real, the distances between the rows are
                not.</>
            } else if (thin >= 2) {
              mood = "idle"
              line = <><b style={{ color: ink }}>{thin}</b> of these rest on fewer than four
                answers. Their positions are decoration until you give them something to go
                on, and the other {rowIds.length - thin} are the part of this list that is
                actually about you.</>
            } else if (spread >= 300) {
              line = <>Between the measured ones, your best and your worst are{" "}
                <b style={{ color: ink }}>{spread} apart</b>. That distance is not a detail of
                the shape, it is the shape, and it is the reason the middle of this page keeps
                pointing at the same corner.</>
            } else if (spread <= 120) {
              mood = "correct"
              line = <>Everything here is within <b style={{ color: ink }}>{spread}</b> of
                everything else, which is rarer than it sounds. You have no hole to fall in,
                which means the only way up is all of it at once.</>
            } else {
              mood = "idle"
              line = <>An honest spread: <b style={{ color: ink }}>{spread}</b> between top and
                bottom, with nothing collapsed and nothing running away. This is what a shape
                looks like when somebody is actually working on it.</>
            }
            return (
              <div style={{ display: "flex", alignItems: "flex-start", gap: "0.85rem",
                flexWrap: "wrap", marginBottom: "1.1rem", padding: "1.1rem 1.25rem",
                borderRadius: 16, border: `1.5px solid ${sandT}44`,
                background: darkMode ? "rgba(216,178,74,0.08)" : "rgba(168,137,62,0.06)" }}>
                <div style={{ flexShrink: 0, marginTop: "-0.15rem" }}>
                  <Coach mood={mood} size={58} showBubble={false} autoSpeak={false} dark={darkMode} />
                </div>
                <div style={{ flex: "1 1 240px", minWidth: 0,
                  fontSize: "clamp(1.14rem,3.3vw,1.26rem)", color: ink,
                  lineHeight: 1.65 }}>{line}</div>
              </div>
            )
          })()}

          <div style={{ border: `1px solid ${bdr}`, borderRadius: 18, overflow: "hidden",
            marginBottom: "2.2rem" }}>
            <style>{`
              .dskillbar { display:none; }
              @media (min-width:520px) { .dskillbar { display:block; } }
            `}</style>
            {/* Only one row can hold a superlative, so the extremes are found
                once, up here, and a row may claim one only if it is actually
                the one. Without that, every skill that gained 20 in a week
                calls itself the best move on the board, and on a busy week
                the same sentence prints six times in a column. The rest of
                the ordering puts the distinctive facts first and the common
                one last, for the same reason. */}
            {(() => null)()}
            {rowIds.map((id, i) => {
              const sk = skills[id]
              const t = tierForRating(sk.rating)
              const on = id === picked
              const f = Math.max(0, Math.min(1, (sk.rating - R_MIN) / (R_MAX - R_MIN)))
              // one remark per row at most, and only where the data earns it
              const wk = Math.round(sk.rating - ratingAt(sk, Date.now() - WEEK))
              const hit = sk.attempts > 0 ? Math.round((sk.correct / sk.attempts) * 100) : null
              const nx = TIERS.find(x => x.min > sk.rating)
              const isTopMove = wk === weekBest && wk >= 20
              const isWorstMove = wk === weekWorst && wk <= -20
              const rev = evidenceOf(sk)
              let note = null
              if (rev.level === "untested") {
                note = [`${rev.n} answer${rev.n === 1 ? "" : "s"} in, too few to rank it`, ink2]
              } else if (isWorstMove) {
                note = [`the week's worst slide, down ${Math.abs(wk)}`, "#A32D2D"]
              } else if (wk <= -20) {
                note = [`down ${Math.abs(wk)} this week`, "#A32D2D"]
              } else if (id === weakReal && rankedIds.length >= 3) {
                note = ["the lowest of the ones with enough answers", t.color]
              } else if (id === bestReal) {
                note = [clearLead >= 80 ? "your best, and it is not close" : "your best, just",
                  t.color]
              } else if (hit !== null && hit < 55 && sk.attempts >= 5) {
                note = [`${sk.correct} right out of ${sk.attempts}`, "#A32D2D"]
              } else if (nx && nx.min - sk.rating <= 40) {
                note = [`${Math.ceil(nx.min - sk.rating)} from ${nx.name}`, nx.color]
              } else if (isTopMove) {
                note = [`the best move of the week, up ${wk}`, sage]
              } else if (wk >= 20) {
                note = [`up ${wk} this week`, sage]
              }
              return (
                <button key={id} onClick={() => openSkill(id)}
                  onPointerEnter={() => setHover(id)} onPointerLeave={() => setHover(null)}
                  onFocus={() => setHover(id)} onBlur={() => setHover(null)}
                  style={{ display: "flex", alignItems: "center", gap: "0.8rem", width: "100%",
                    textAlign: "left", cursor: "pointer", fontFamily: "inherit",
                    border: "none", borderTop: i ? `1px solid ${bdr}` : "none",
                    borderLeft: on ? `4px solid ${t.color}` : "4px solid transparent",
                    background: (on || hover === id) ? (darkMode ? "#1e1a15" : "#faf6ef") : "transparent",
                    padding: "1.05rem 1.15rem", transition: "background 0.15s" }}>
                  {/* the number is the skill's rank among everything rated,
                      not its position in whatever slice is on screen */}
                  {/* the rank, set as a rank: one glyph, in the tier's own
                      colour, on its own ground */}
                  <span style={{ ...MONO, fontSize: "1.14rem", fontWeight: 800,
                    color: rev.solid ? textSafe(t.color, darkMode) : ink2,
                    width: 36, height: 36, flexShrink: 0, display: "grid",
                    placeItems: "center", borderRadius: 11,
                    background: rev.solid
                      ? (darkMode ? `${t.color}26` : `${t.color}14`)
                      : (darkMode ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.035)"),
                    border: `1px solid ${rev.solid ? `${t.color}4d` : bdr}` }}>
                    {byRating.indexOf(id) + 1}
                  </span>
                  <span style={{ flex: "3 1 280px", minWidth: 0 }}>
                    <span style={{ display: "flex", alignItems: "baseline", gap: "0.55rem",
                      minWidth: 0, flexWrap: "wrap", rowGap: "0.3rem" }}>
                      <span style={{ color: ink, fontSize: "clamp(1.18rem,3.3vw,1.3rem)",
                        fontWeight: on ? 700 : 600, whiteSpace: "nowrap", overflow: "hidden",
                        textOverflow: "ellipsis" }}>
                        {skillLabel(id)}
                      </span>
                      {chapters.length >= 2 && (
                        <span style={{ ...MONO, fontSize: "0.92rem", fontWeight: 700,
                          color: textSafe(chapterColor(chapterOf(id)), darkMode),
                          flexShrink: 0,
                          background: darkMode ? `${chapterColor(chapterOf(id))}1f`
                                               : `${chapterColor(chapterOf(id))}12`,
                          border: `1px solid ${chapterColor(chapterOf(id))}55`,
                          borderRadius: 999, padding: "0.16rem 0.6rem",
                          whiteSpace: "nowrap" }}>
                          {chapterMeta(chapterOf(id)).short}
                        </span>
                      )}
                      {/* Whether a number is worth believing is a word here,
                          next to the name it qualifies, rather than a
                          twelve-pixel dot at the far left of the row. */}
                      <span style={{ ...MONO, fontSize: "0.86rem", fontWeight: 800,
                        letterSpacing: "0.1em", textTransform: "uppercase",
                        flexShrink: 0, whiteSpace: "nowrap",
                        color: rev.level === "measured" ? textSafe(sage, darkMode)
                             : rev.level === "provisional" ? textSafe(sandT, darkMode)
                             : ink2,
                        opacity: rev.level === "untested" ? 0.75 : 1 }}>
                        {/* "provisional" is a word this app made up for an
                            answer count, so the chip carries the rule rather
                            than the label on its own. */}
                        {rev.level === "measured" ? "8+ answers"
                          : rev.level === "provisional" ? "4 to 7 answers" : "under 4 answers"}
                      </span>
                    </span>
                    {note && (
                      <span style={{ display: "block", ...MONO, fontSize: "1.02rem",
                        color: note[1], marginTop: "0.22rem", whiteSpace: "nowrap",
                        overflow: "hidden", textOverflow: "ellipsis" }}>
                        {note[0]}
                      </span>
                    )}
                  </span>
                  <span className="dskillbar"
                    style={{ position: "relative", flex: "0 1 190px", height: 12,
                      borderRadius: 6, minWidth: 40,
                      background: darkMode ? "#241f18" : "#ece4d6", overflow: "hidden" }}>
                    <motion.span
                      initial={{ width: 0 }} animate={{ width: `${f * 100}%` }}
                      transition={{ duration: 0.7, delay: Math.min(i, 10) * 0.035,
                        ease: "easeOut" }}
                      style={{ display: "block", height: "100%", borderRadius: 6,
                        background: `linear-gradient(90deg, ${t.color}99, ${t.color})`,
                        opacity: rev.level === "untested" ? 0.45 : 1 }} />
                  </span>
                  <span style={{ display: "flex", flexDirection: "column",
                    alignItems: "flex-end", width: 76, flexShrink: 0, lineHeight: 1.12 }}>
                    <span style={{ fontFamily: SERIF, fontSize: "clamp(1.4rem,3.8vw,1.58rem)",
                      fontWeight: 800, color: ink, letterSpacing: "-0.02em" }}>
                      {Math.round(sk.rating)}
                    </span>
                    <span style={{ ...MONO, fontSize: "0.84rem", fontWeight: 700,
                      color: textSafe(t.color, darkMode), letterSpacing: "0.06em",
                      textTransform: "uppercase" }}>
                      {t.name}
                    </span>
                  </span>
                </button>
              )
            })}
            {rowIds.length < ids.length && (
              <button onClick={() => setShowAll(true)}
                style={{ display: "block", width: "100%", textAlign: "center",
                  border: "none", borderTop: `1px solid ${bdr}`, cursor: "pointer",
                  background: darkMode ? "#1a1712" : "#faf6ef", padding: "0.85rem 1rem",
                  ...MONO, fontSize: "0.94rem", fontWeight: 800, color: warmT,
                  letterSpacing: "0.08em", textTransform: "uppercase" }}>
                show all {ids.length} ↓
              </button>
            )}
            {showAll && ids.length > 24 && (
              <button onClick={() => setShowAll(false)}
                style={{ display: "block", width: "100%", textAlign: "center",
                  border: "none", borderTop: `1px solid ${bdr}`, cursor: "pointer",
                  background: darkMode ? "#1a1712" : "#faf6ef", padding: "0.85rem 1rem",
                  ...MONO, fontSize: "0.94rem", fontWeight: 800, color: ink2,
                  letterSpacing: "0.08em", textTransform: "uppercase" }}>
                show less ↑
              </button>
            )}
          </div>

          {/* The beliefs panel gets the ranking, so it can say the one thing
              nobody else on this page can: which of the dents in the shape
              above have a reason sitting underneath them. */}
          <MisconceptionsPanel onPutToWork={onPutToWork} darkMode={darkMode} onOpenFix={onOpenFix}
            onOpenRepair={onOpenRepair}
            skillRank={skillRank} refreshKey={beliefTick} />

          {/* The panel above is Kaus naming the learner's own mistakes. This
              is the same vocabulary pointed the other way: somebody else's
              wrong answer, and which of three beliefs produced it. It sits
              here rather than in practice because it belongs to the argument
              this page is making, and because the beliefs it draws on are the
              ones the panel above has just finished listing. */}
          <ReadTheMistake darkMode={darkMode} onOpenFix={onOpenFix}
            onStoreChanged={() => setBeliefTick(t => t + 1)} />

          {/* The third kind of evidence. The two panels above are both built
              out of practice answers, so without this one the room and the
              sky, the surfaces nothing else in this field has, contribute
              nothing at all to the picture this page paints. */}

          {/* ── the shelf, compact, earned first ────────────────────────── */}
          {/* A row of thirteen grey pills with a count over it never says the
              one thing anybody scanning a shelf wants: which is next, and how
              far. Where the answer is computable from what this page already
              knows, it says it. */}
          <div style={{ ...EY, margin: "2.2rem 0 0.5rem" }}>
            The shelf · {unlocked.length} of {ACHIEVEMENTS.length}
          </div>
          {(() => {
            const locked = ACHIEVEMENTS.filter(a => !unlockedIds.has(a.id))
            if (!locked.length) {
              return (
                <div style={{ fontSize: "1.14rem", color: ink, lineHeight: 1.6,
                  marginBottom: "0.9rem", fontFamily: SERIF, fontWeight: 500 }}>
                  All thirteen. There is nothing left on the shelf, which means the only
                  thing still keeping score is the shape at the top of this page.
                </div>
              )
            }
            const best = ids.length ? Math.max(...ids.map(id => skills[id].rating)) : 0
            const DIST = {
              "five-skills":   5 - ids.length > 0 ? `${5 - ids.length} more skill${5 - ids.length === 1 ? "" : "s"} to track` : null,
              "ten-skills":    10 - ids.length > 0 ? `${10 - ids.length} more skill${10 - ids.length === 1 ? "" : "s"} to track` : null,
              "trained-tier":  overall < 1050 ? `${Math.ceil(1050 - overall)} rating away` : null,
              "skilled-tier":  overall < 1200 ? `${Math.ceil(1200 - overall)} rating away` : null,
              "advanced-tier": overall < 1400 ? `${Math.ceil(1400 - overall)} rating away` : null,
              "elite-tier":    overall < 1600 ? `${Math.ceil(1600 - overall)} rating away` : null,
              "mastery":       best < 1500 ? `${Math.ceil(1500 - best)} away on your strongest` : null,
            }
            const measurable = locked.find(a => DIST[a.id]) || locked[0]
            const how = DIST[measurable.id]
            return (
              <div style={{ fontSize: "1.1rem", color: ink2, lineHeight: 1.6,
                marginBottom: "0.9rem", maxWidth: 620 }}>
                Next off the shelf:{" "}
                <b style={{ color: ink }}>{measurable.icon} {measurable.name}</b>
                {how
                  ? <>, <b style={{ color: oTier.color }}>{how}</b>. {measurable.desc}</>
                  : <>. {measurable.desc}</>}
              </div>
            )
          })()}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem",
            alignItems: "center" }}>
            {[...ACHIEVEMENTS].sort((a, b) =>
              (unlockedIds.has(b.id) ? 1 : 0) - (unlockedIds.has(a.id) ? 1 : 0)).map(a => {
              const got = unlockedIds.has(a.id)
              return (
                <span key={a.id} title={`${a.name}: ${a.desc}`}
                  style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem",
                    border: `1px ${got ? "solid" : "dashed"} ${got ? `${oTier.color}66` : bdr}`,
                    background: got ? card : "transparent", borderRadius: 999,
                    padding: got ? "0.35rem 0.85rem 0.35rem 0.6rem" : "0.35rem 0.7rem",
                    opacity: got ? 1 : 0.5 }}>
                  <span style={{ fontSize: "1.25rem", lineHeight: 1,
                    filter: got ? "none" : "grayscale(1)" }}>{a.icon}</span>
                  <span style={{ fontSize: "1.05rem", color: got ? ink : ink2,
                    fontWeight: got ? 600 : 400 }}>{a.name}</span>
                </span>
              )
            })}
          </div>

        </>
      )}
    </div>
    </MotionConfig>
  )
}
