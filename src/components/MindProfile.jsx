// MindProfile.jsx: the analysis, not the decoration.
//
// A ring of 193 points with six of them lit is a picture of a database, not
// a reading of a person: it cannot say whether the reader is getting
// better, it cannot say which part of them is strong, and it cannot be
// compared with itself a week later. This file is what sits at the top of
// the page instead.
//
// Two instruments, and nothing else:
//
//   THE CURVE   the overall rating, replayed answer by answer out of the
//               same weighted formula the headline number uses, so it is
//               that number's own past rather than a second opinion. Tier
//               boundaries are drawn across it, so crossing one is visible.
//
//   THE PROFILE one row per chapter answered in, sorted, each bar carrying
//               a mark at the reader's own overall rating. Above the mark
//               is where they are ahead of themselves, below it is where
//               they are behind. That comparison is the whole point: an
//               absolute number tells a beginner nothing, a number against
//               their own average tells them where to go next.
//
// Nothing here is invented. A chapter with fewer than four answers is drawn
// but never ranked, a delta is only printed where there is history on both
// sides of the cutoff, and a reader with fewer than two answers gets an
// empty state that says so rather than a flat line.
import { L } from "./lang"
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { motion } from "framer-motion"
// THE CURVE ON THIS SCREEN IS THE READER'S OWN RATING, not a skill's, so
// the bands across it are the rank ladder and not the belt ladder. It used
// to draw RANKS, which named the same 1000 "Novice" while the training card
// on the home page called it "First Principles". One number, one name: a
// skill wears a tier, the reader wears a rank. See rankBandOf in ui.jsx.
import { getAllSkills, getOverallRating, rankForPoints, RANKS, overallFrom } from "./useSkillRating"
import { chapterOf, chapterMeta, chapterColor, CHAPTER_SIZE, CHAPTERS } from "./skillChapters"
import { textSafe } from "./PlayCard"

const MONO = { fontFamily: "'DM Mono',monospace" }
const SERIF = "'Fraunces',serif"
const MEASURED_AT = 8, PROVISIONAL_AT = 4
// the three constants getOverallRating is built from, kept in step with it
const START = 1000
const WEEK = 7 * 24 * 60 * 60 * 1000

// Every date in the store is an ISO string, and every cutoff computed in the
// app is a number. Comparing the two directly is always false, which is a bug
// this project has shipped more than once: it makes "moved this week" quietly
// report the all-time change instead. Everything here goes through this.
function ts(d) {
  if (typeof d === "number") return d
  const n = Date.parse(d)
  return Number.isFinite(n) ? n : 0
}

function eventsOf(skills) {
  const ev = []
  for (const id of Object.keys(skills)) {
    for (const p of (skills[id].history || [])) {
      const t = ts(p.date)
      if (t) ev.push({ t, id, rating: p.rating })
    }
  }
  ev.sort((a, b) => a.t - b.t)
  return ev
}

// The formula lives in useSkillRating and this calls it. It used to be
// written out here a second time, correctly, which is the dangerous kind of
// duplicate: a third copy in SkillsMap had already drifted into something
// else and printed a wrong number for weeks. One definition, three readers.
function weigh(entries) {
  return overallFrom([...entries].map(v => ({ rating: v.rating, attempts: v.n })))
}

// The overall rating as it stood after each answer. Capped to `maxPoints` by
// dropping intermediate samples, never the first or the last.
function overallSeries(skills, maxPoints = 72) {
  const ev = eventsOf(skills)
  if (ev.length < 2) return []
  const cur = new Map()
  const out = []
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i]
    const c = cur.get(e.id) || { rating: START, n: 0 }
    c.rating = e.rating; c.n += 1
    cur.set(e.id, c)
    out.push({ t: e.t, n: i + 1, rating: weigh(cur.values()) })
  }
  if (out.length <= maxPoints) return out
  const step = (out.length - 1) / (maxPoints - 1)
  const thin = []
  for (let k = 0; k < maxPoints; k++) thin.push(out[Math.round(k * step)])
  thin[thin.length - 1] = out[out.length - 1]
  return thin
}

// Per-skill state as it stood at a moment, for the week delta.
function stateAt(skills, cutoff) {
  const m = new Map()
  for (const e of eventsOf(skills)) {
    if (e.t > cutoff) break
    const c = m.get(e.id) || { rating: START, n: 0 }
    c.rating = e.rating; c.n += 1
    m.set(e.id, c)
  }
  return m
}

export function chapterRows(skills, cutoff) {
  const past = cutoff ? stateAt(skills, cutoff) : null
  const byCh = new Map()
  for (const id of Object.keys(skills)) {
    const ch = chapterOf(id)
    if (!ch || ch <= 0) continue
    const s = skills[id]
    const a = s.attempts || 0
    if (!a) continue
    const e = byCh.get(ch) || { w: 0, sum: 0, answers: 0, tags: 0, measured: 0,
                                pw: 0, psum: 0, had: 0 }
    e.w += a; e.sum += (s.rating || START) * a; e.answers += a; e.tags += 1
    if (a >= MEASURED_AT) e.measured += 1
    const p = past && past.get(id)
    if (p) { e.pw += p.n; e.psum += p.rating * p.n; e.had += 1 }
    byCh.set(ch, e)
  }
  return [...byCh.entries()].map(([ch, e]) => {
    const rating = Math.round(e.sum / e.w)
    const before = e.had && e.pw ? Math.round(e.psum / e.pw) : null
    return {
      ch, rating, answers: e.answers, tags: e.tags,
      size: CHAPTER_SIZE[ch] || e.tags,
      measured: e.measured,
      evidence: e.answers >= MEASURED_AT ? "measured"
        : e.answers >= PROVISIONAL_AT ? "provisional" : "thin",
      delta: before === null ? null : rating - before,
      name: chapterMeta(ch).short, full: chapterMeta(ch).name,
      cat: chapterMeta(ch).cat, hue: chapterColor(ch),
    }
  }).sort((a, b) => b.rating - a.rating)
}

// ── the curve ────────────────────────────────────────────────────────────────
// x is the answer, not the date: a reader who trains in bursts has week-long
// gaps, and a time axis spends most of its width drawing the days they were
// not here. The dates of the two ends are printed underneath, so nothing is
// hidden by the choice.
// en-GB, like every other number and date the app prints. Left to the
// browser this comes out "13 nov" on an Italian machine and "13. Nov." on
// a German one, inside a page written in English. Lifted out of TheCurve
// because the foot's layout has to know how long its own labels are
// before the pads are settled.
const whenShort = t => {
  try { return new Date(t).toLocaleDateString(L("en-GB", "it-IT"), { day: "numeric", month: "short" }) }
  catch { return "" }
}

function TheCurve({ series, overall, ink, ink2, bdr, dark, h = 200 }) {
  const uid = useId().replace(/:/g, "")
  // The figure measures its own box and sets the viewBox to match, so one
  // unit is one pixel and a 12 point label is 12 points wherever it is
  // drawn. A media query is the wrong measurement here: this chart sits in
  // a column on the home card and full width on the map, and the window
  // says nothing about either.
  const wrapRef = useRef(null)
  const [cw, setCw] = useState(0)
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const read = () => setCw(Math.round(el.getBoundingClientRect().width))
    read()
    let ro = null
    try { ro = new ResizeObserver(read); ro.observe(el) }
    catch { window.addEventListener("resize", read) }
    return () => {
      try { if (ro) ro.disconnect() } catch {}
      window.removeEventListener("resize", read)
    }
  }, [])
  // THE VIEWBOX IS THE REAL WIDTH, OR THE TEXT SHRINKS WITH THE CARD. The
  // svg is drawn at width:100% over a viewBox of W, so any W wider than the
  // column scales everything down, type included: a 240 floor on a card
  // measuring 171 at 320px rendered the band names at 8.2px against this
  // project's 11.5 floor for text inside a figure, and the axis labels at
  // 8.9. Measured in the browser, not read off the file. The floor is now
  // low enough that it never bites on a real phone, and when it does the
  // geometry is degenerate anyway.
  const W = Math.max(120, cw || 640)
  const tight = W < 430
  // padB went from 26 to 30 with the axis labels: at 12.5px the old
  // bottom pad left the baseline of "57 answers later" two pixels from the
  // edge of the box.
  // padR carries the end dot and its halo: at 24 the marker sat half
  // outside the plot box, which reads as the chart running off the card.
  // THE BAND NAMES GO INSIDE THE PLOT, AT EVERY WIDTH, and that is why the
  // left pad is 10 everywhere now. The wide layout used to set the names in
  // a 60px gutter, right-aligned, ending nine pixels left of the plot: that
  // was room for "Trained" and "Skilled", the belt ladder this chart used to
  // draw. It draws the RANK ladder now, and "PATTERN SEEKER" at 12.5px needs
  // about 115px, so every name ran off the left edge of the card and was cut
  // by it. Simone: «le scritte escono di poco dalla schermata a sinistra e
  // sono tagliate». Inside the plot each name sits on its own band, where
  // the band is as wide as the card, and the gutter it needed goes back to
  // the curve.
  // THE TWO AXIS LABELS COLLIDED AT 320 AND PRINTED OVER EACH OTHER. One
  // is anchored at the left end of the plot and one at the right, and at
  // 320 the card gives this svg a viewBox of about 171: "1 Sept · 1000"
  // wants 98px and "72 answers later" 120, so the reader was shown
  // "17Zeptswel190Qater", two sentences overprinted into one unreadable
  // line. MEASURED: DM Mono at 12.5px advances 7.5px a glyph, so the pair
  // fits when their two lengths plus a gap of three characters fit between
  // the pads. When they do not, they stack, and the bottom pad grows by
  // one line to make room rather than the plot losing its floor.
  const footL = `${whenShort(series[0].t)} \u00b7 ${series[0].rating}`
  const footR = L(`${series.length} ${series.length === 1 ? "answer" : "answers"} later`, series.length === 1 ? "una risposta dopo" : `${series.length} risposte dopo`)
  const padL = 10, padR = tight ? 34 : 56, padT = 20
  const stackFoot = (footL.length + footR.length + 3) * 7.5 > W - padL - padR
  const padB = stackFoot ? 46 : 30
  const rs = series.map(p => p.rating)
  let lo = Math.min(...rs), hi = Math.max(...rs)
  const mid = (lo + hi) / 2
  if (hi - lo < 120) { lo = mid - 60; hi = mid + 60 }
  const bounds = RANKS.map(t => t.min).filter(m => m > lo && m < hi)
  if (!bounds.length) {
    const near = RANKS.map(t => t.min).reduce((a, b) =>
      Math.abs(b - mid) < Math.abs(a - mid) ? b : a)
    lo = Math.min(lo, near - 40); hi = Math.max(hi, near + 40)
  }
  const pad = (hi - lo) * 0.14
  lo -= pad; hi += pad
  // Reach up to the next boundary when it is close enough to matter. The
  // window used to be the data and nothing else, so a reader sixty points
  // from the next tier was shown a climb with no top to it: the one thing
  // on this chart worth wanting was cropped out of the frame. If the next
  // boundary sits within about half a window, the window grows to include
  // it, and the band above the line becomes the place the line is going.
  const above = RANKS.map(t => t.min).filter(m => m > hi).sort((a, b) => a - b)[0]
  if (above != null && above - hi < (hi - lo) * 0.55) hi = above + (hi - lo) * 0.09
  const X = i => padL + (i / Math.max(1, series.length - 1)) * (W - padL - padR)
  const Y = r => padT + (1 - (r - lo) / (hi - lo)) * (h - padT - padB)
  const pts = series.map((p, i) => [X(i), Y(p.rating)])
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ")
  const area = `${d} L ${pts[pts.length - 1][0].toFixed(1)} ${h - padB} L ${padL} ${h - padB} Z`
  const col = rankForPoints(overall).color
  const rings = RANKS.filter(t => t.min > lo && t.min < hi)
  // One band per tier the plot can see, clipped to the plot box. `here` is
  // the band the reader is standing in, and it is the only one washed hard
  // enough to read as a place rather than as paper.
  const hereName = rankForPoints(overall).name
  const bands = RANKS.map((t, i) => {
    const top = RANKS[i + 1] ? RANKS[i + 1].min : hi + 1
    const y0 = Y(Math.min(hi, top)), y1 = Y(Math.max(lo, t.min))
    return { name: t.name, color: t.color, here: t.name === hereName,
             y0: Math.max(padT, y0), y1: Math.min(h - padB, y1) }
  }).filter(b => b.y1 > b.y0 + 0.5)
  let cross = null
  for (let i = 1; i < series.length; i++) {
    for (const t of RANKS) {
      if (series[i - 1].rating < t.min && series[i].rating >= t.min) cross = { i, t }
    }
  }
  return (
    <div ref={wrapRef} style={{ width: "100%" }}>
      <svg viewBox={`0 0 ${W} ${h}`} role="img"
        aria-label={L(`Overall rating across your last ${series.length} ${series.length === 1 ? "answer" : "answers"}, now ${overall}`, `Rating complessivo sulle tue ultime ${series.length} risposte, ora ${overall}`)}
        style={{ width: "100%", height: "auto", display: "block", overflow: "visible" }}>
        <defs>
          {/* the fill under the line falls away, so the eye follows the edge
              rather than reading a shaded box */}
          <linearGradient id={`g${uid}`} x1="0" y1="0" x2="0" y2="1">
            {/* A wash, not a block: the spec is about a tenth, and at 28%
                the fill was competing with the line that defines it. */}
            <stop offset="0%" stopColor={col} stopOpacity={dark ? 0.18 : 0.13} />
            <stop offset="100%" stopColor={col} stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* The tiers as BANDS, not as dashed rules.
            Dashing is noise: it reads as a projection or a guess, and these
            boundaries are neither. A band also answers the question a line
            cannot, which is not "where is the boundary" but "which one am I
            inside": the reader's own tier is washed in its colour at 7%,
            every other band at 3.5%, and a hairline sits on each boundary.
            The chart stops being a line in an empty box and becomes a line
            moving through named country. */}
        {/* The bands are drawn in INK, not in the tier's own colour. They
            were washed in it, and the reader's own band is by definition the
            tier the line is in, so that wash and the wash under the line
            were the same hue at almost the same strength: the two merged
            into one pink region and the area fill, which is the only thing
            on the chart that belongs to the data, stopped being readable as
            a separate thing. The boundary hairlines and the tier names
            still carry the colour, which is where a tier's identity is
            actually needed. */}
        {bands.map(b => (
          <rect key={`b${b.name}`} x={padL} y={b.y0} width={Math.max(0, W - padL - padR)}
            height={Math.max(0, b.y1 - b.y0)} fill={dark ? "#ffffff" : "#1a1814"}
            fillOpacity={b.here ? (dark ? 0.07 : 0.055) : (dark ? 0.03 : 0.02)} />
        ))}
        {rings.map(t => (
          <g key={t.name}>
            <line x1={padL} x2={W - padR} y1={Y(t.min)} y2={Y(t.min)}
              stroke={t.color} strokeOpacity={dark ? 0.42 : 0.34} strokeWidth="1" />
            {/* THE BAND'S NAME IS TEXT, SO IT IS DRAWN THE WAY THIS PROJECT
                DRAWS TEXT. It was the raw rank colour at 0.8 opacity, which
                is a mark's treatment, and these are words. MEASURED on
                the band wash it is actually printed on: eight of the nine
                were under 4.5 in the light theme, worst the gold at
                2.28:1, and in the dark theme the opacity went the other
                way and EVERY one but the gold failed, worst the indigo at
                1.69:1. textSafe is the project's own walk along lightness
                until the hue clears the surface it is printed on, and it
                answers for both themes, so the opacity trick is gone with
                it: worst case now 5.31 light and 5.15 dark. The hairline under the name keeps the raw hue:
                that one IS a mark, and a recessive one on purpose. */}
            <text x={padL + 3} y={Y(t.min) - 5}
              style={{ ...MONO, fontSize: tight ? 11.5 : 12, fontWeight: 800,
                       letterSpacing: "0.1em" }}
              fill={textSafe(t.color, dark)}>
              {t.name.toUpperCase()}
            </text>
          </g>
        ))}
        {/* The floor of the plot, so the wash under the line ends on a rule
            rather than fading into the card. */}
        <line x1={padL} x2={W - padR} y1={h - padB} y2={h - padB}
          stroke={bdr} strokeWidth="1" />
        <motion.path d={area} fill={`url(#g${uid})`}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.7 }} />
        {/* 2px, round. Three was a marker pen over a figure this size, and
            it swallowed the two or three point moves that most answers
            make. */}
        <motion.path d={d} fill="none" stroke={col} strokeWidth="2" strokeLinecap="round"
          strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
          transition={{ duration: 1.1, ease: "easeOut" }} />
        {/* The crossing: the moment the line entered the tier it is in. It
            used to drop a rule to the floor, which reads as an axis nobody
            asked for. The dot sits on the boundary hairline, which is the
            only place it could mean anything, and the ring is the surface
            colour so it survives the line passing under it. */}
        {cross && (
          <circle cx={X(cross.i)} cy={Y(series[cross.i].rating)} r="4.5"
            fill={dark ? "#161410" : "#fff"} stroke={cross.t.color} strokeWidth="2" />
        )}
        {/* Where it started. The number moved to the axis line under the
            plot, where it sits beside the date it belongs to instead of
            floating over the climb with a halo cut out behind it. */}
        <circle cx={pts[0][0]} cy={pts[0][1]} r="3.5" fill={dark ? "#161410" : "#fff"}
          stroke={ink2} strokeOpacity="0.75" strokeWidth="2" />
        <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="13" fill={col}
          fillOpacity={dark ? 0.26 : 0.14} />
        <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="6" fill={col}
          stroke={dark ? "#161410" : "#ffffff"} strokeWidth="2" />
        {/* the end value, only where there is room beside the dot. In the
            narrow panel the same number is already the biggest thing
            above. */}
        {!tight && (
          <text x={pts[pts.length - 1][0] + 11} y={pts[pts.length - 1][1] + 5}
            style={{ ...MONO, fontSize: 15, fontWeight: 800, paintOrder: "stroke" }} fill={col}
            stroke={dark ? "#161410" : "#ffffff"} strokeWidth="3.4" strokeLinejoin="round">
            {overall}
          </text>
        )}
        <text x={padL} y={h - (stackFoot ? 22 : 6)}
          style={{ ...MONO, fontSize: 12.5, fontWeight: 600 }} fill={ink2}>
          {footL}
        </text>
        <text x={stackFoot ? padL : W - padR} y={h - 6}
          textAnchor={stackFoot ? "start" : "end"}
          style={{ ...MONO, fontSize: 12.5, fontWeight: 600 }} fill={ink2}>
          {footR}
        </text>
      </svg>
    </div>
  )
}

// ── one chapter ──────────────────────────────────────────────────────────────
function Row({ r, lo, hi, overall, ink, ink2, bdr, dark, onGo }) {
  const pct = v => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100))
  // rankForPoints is no longer read on a row: the bar and the dot carry the
  // chapter and the number is ink. Left out rather than computed and ignored.
  const Tag = onGo ? "button" : "div"
  return (
    <Tag onClick={onGo ? () => onGo(r.ch) : undefined}
      style={{ display: "block", width: "100%", textAlign: "left", background: "none",
               borderTop: "none", borderRight: "none", borderLeft: "none", padding: "0.85rem 0 0.9rem", cursor: onGo ? "pointer" : "default",
               fontFamily: "inherit", borderBottom: `1px solid ${bdr}55` }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: "0.6rem",
                    marginBottom: "0.45rem", flexWrap: "wrap" }}>
        <span style={{ width: 12, height: 12, borderRadius: 4, background: r.hue,
                       display: "inline-block", flexShrink: 0 }} />
        <span style={{ fontFamily: SERIF, fontSize: "clamp(1.2rem,3.4vw,1.4rem)",
                       fontWeight: 700, color: ink, letterSpacing: "-0.01em" }}>
          {r.name}
        </span>
        {/* The number is ink. It wore the tier's colour, which put a third
            colour system on a row that already has the chapter's hue on the
            dot and the bar and a green or red on the move beside it, and it
            was teaching nobody the tier: the word itself is never printed on
            these rows, so an orange 1180 and a gold 1031 said only that two
            numbers were different colours. */}
        <span style={{ ...MONO, fontSize: "clamp(1.15rem,3.4vw,1.35rem)", fontWeight: 800,
                       color: ink, marginLeft: "auto" }}>
          {r.rating}
        </span>
        {r.delta !== null && Math.abs(r.delta) >= 4 && (
          <span style={{ ...MONO, fontSize: "1rem", fontWeight: 800,
                         color: r.delta > 0 ? "#2d7a4e" : "#b3541f" }}>
            {r.delta > 0 ? "+" : ""}{r.delta}
          </span>
        )}
      </div>
      <div style={{ position: "relative", height: 14, borderRadius: 999,
                    background: dark ? "#ffffff0e" : "#0000000d" }}>
        <motion.div initial={{ width: 0 }} animate={{ width: `${pct(r.rating)}%` }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          // The bar wears the CHAPTER's colour, not the tier's. It wore the
          // tier's, which meant the square beside the chapter's name and the
          // bar under it were two different colours on the same row: an
          // orange dot over a green bar on Quadratics, a green dot over an
          // orange bar on Derivatives. Colour was carrying no information
          // and contradicting itself while it did so. The chapter owns the
          // hue everywhere on this page; the tier is said by the number's
          // own colour, which is the thing a tier is about.
          style={{ position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 999,
                   background: r.hue, opacity: r.evidence === "thin" ? 0.42 : 1 }} />
        {/* Your own average, on every bar, because a rating only means
            something against the rest of you. It was a 2.5px hairline at 45%
            and the caption above calls it the whole point of the figure, so
            it is now a solid rule the full height of the bar with a notch
            over it: on screen, the one thing every bar has in common has to
            look like the one thing every bar has in common. */}
        <div style={{ position: "absolute", left: `${pct(overall)}%`, top: -7, bottom: -7,
                      width: 3, marginLeft: -1.5, background: ink,
                      opacity: dark ? 0.85 : 0.7, borderRadius: 2 }} />
      </div>
      <div style={{ ...MONO, fontSize: "0.95rem", color: ink2, marginTop: "0.42rem",
                    lineHeight: 1.5 }}>
        {r.answers} {r.answers === 1 ? "answer" : "answers"} · {r.tags} of {r.size} skills touched
        {r.evidence === "thin" ? " · too thin to rank" : r.measured ? ` · ${r.measured} measured` : ""}
      </div>
    </Tag>
  )
}

// ── the block ────────────────────────────────────────────────────────────────
// the one media query this file needs, as state, because the figure's viewBox
// has to change and CSS cannot reach inside an SVG's coordinate system
function useNarrow(px = 620) {
  const [narrow, setNarrow] = useState(() => {
    try { return window.matchMedia(`(max-width:${px}px)`).matches } catch { return false }
  })
  useEffect(() => {
    let mq
    try { mq = window.matchMedia(`(max-width:${px}px)`) } catch { return }
    const on = e => setNarrow(e.matches)
    setNarrow(mq.matches)
    try { mq.addEventListener("change", on) } catch { mq.addListener(on) }
    return () => { try { mq.removeEventListener("change", on) } catch { mq.removeListener(on) } }
  }, [px])
  return narrow
}

export default function MindProfile({ dark = false, compact = false, onGo = null,
                                      title = "Where you are, and which way you are moving" }) {
  const skills = useMemo(() => getAllSkills(), [])
  const overall = useMemo(() => getOverallRating(), [])
  const series = useMemo(() => overallSeries(skills), [skills])
  const rows = useMemo(() => chapterRows(skills, Date.now() - WEEK), [skills])
  const narrow = useNarrow(compact ? 760 : 620)

  const ink  = dark ? "#e8e0d4" : "#1a1814"
  const ink2 = dark ? "#9e9080" : "#4a4540"
  const bdr  = dark ? "#2a2620" : "#ddd5c8"
  const tier = rankForPoints(overall)
  const next = RANKS.find(t => t.min > overall)

  // the week's movement, read off the same series the curve draws
  const cut = Date.now() - WEEK
  const older = [...series].reverse().find(p => p.t <= cut)
  const d7 = older ? overall - older.rating : null
  const answers = rows.reduce((n, r) => n + r.answers, 0)
  // MEASURED, NOT OPENED. `rows` is one row per chapter that has answers
  // behind it, and the heading built from it said "N of 22 chapters
  // opened", which is a different fact and usually a much smaller number:
  // reading a chapter end to end records no answer. The count was right
  // and the word was wrong, and the word is the part anybody reads.
  const measured = rows.length
  const untouched = Object.keys(CHAPTERS).filter(n => Number(n) > 0).length - measured

  if (series.length < 2) {
    return (
      <div style={{ border: `1.5px solid ${bdr}`, borderRadius: 18, padding: "1.2rem 1.3rem" }}>
        <div style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.15em",
                      textTransform: "uppercase", color: ink2, marginBottom: "0.55rem" }}>
          {L("nothing to plot yet", "ancora niente da disegnare")}
        </div>
        <div style={{ fontSize: "1.14rem", color: ink2, lineHeight: 1.62 }}>
          {L("This draws your overall rating across every answer you give, with the ranks behind it, so a week of work is a shape and not a number you have to remember. It starts at your second answer.",
             "Qui si disegna il tuo rating complessivo a ogni risposta che dai, con i gradi dietro, così una settimana di lavoro è una forma e non un numero da ricordare. Comincia dalla tua seconda risposta.")}
        </div>
      </div>
    )
  }

  const ahead = rows.filter(r => r.rating >= overall)
  const all = rows.map(r => r.rating)
  const lo = Math.min(900, Math.min(...all) - 40, overall - 40)
  const hi = Math.max(1350, Math.max(...all) + 60, overall + 60)

  // Three objects rather than four numbers in a row at four sizes: the
  // rating with its tier worn as a badge, the week as a pill that says
  // which way it went, and the distance to the next tier drawn as the bar
  // it actually is, so "28 to Skilled" stops being a number to hold in the
  // head and becomes a gap that can be watched closing.
  const prev = [...RANKS].reverse().find(t => t.min <= overall) || RANKS[0]
  const spanTo = next ? Math.max(1, next.min - prev.min) : 1
  const intoTier = next ? Math.max(0, Math.min(1, (overall - prev.min) / spanTo)) : 1
  const headline = (
    <div style={{ marginBottom: compact ? "0.7rem" : "1rem" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.8rem",
                    flexWrap: "wrap", marginBottom: next ? "0.7rem" : 0 }}>
        <span style={{ ...MONO, fontSize: compact ? "clamp(2.5rem,7.4vw,3.2rem)"
                                                   : "clamp(3rem,9vw,4.4rem)",
                       fontWeight: 800, color: tier.color, lineHeight: 0.92,
                       letterSpacing: "-0.03em" }}>
          {overall}
        </span>
        <span style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.14em",
                       // The tier colour DEEPENED, as a fill carrying white
                       // type. Raw, Trained measures 4.07:1 under near-white
                       // at 12px bold, which is under the floor, and it has
                       // been that way on the home card and the top of the
                       // skills page since the badge was drawn. textSafe
                       // returns a colour untouched when it already clears
                       // the bar and darkens it when it does not, which is
                       // exactly the move a white-on-colour pill needs.
                       textTransform: "uppercase", color: "#fff",
                       background: textSafe(tier.color, dark),
                       borderRadius: 999, padding: "0.26rem 0.8rem", whiteSpace: "nowrap" }}>
          {tier.name}
        </span>
        {d7 !== null && Math.abs(d7) >= 1 && (
          // 4.42 AGAINST THE 4.5 THIS SIZE NEEDS. Both hues clear the bar
          // against the paper and dip under it on their own six per cent
          // wash, which is the trap this project keeps meeting: a colour is
          // only guaranteed against the paper. Both are a step deeper, and
          // the wash and the border keep the brighter value so the chip
          // looks the same.
          // A JSX COMMENT CANNOT GO HERE. The brace form is for JSX
          // CHILDREN; directly after the ( of a conditional it is a JS
          // expression position and the parser stops at the first attribute
          // with "Expected ) but found style". Caught by esbuild, which does
          // see a syntax error even though it does not see a missing name.
          <span style={{ ...MONO, fontSize: "1.05rem", fontWeight: 800, whiteSpace: "nowrap",
                         color: d7 > 0 ? "#276943" : "#9c4718", borderRadius: 999,
                         border: `1.5px solid ${d7 > 0 ? "#2d7a4e" : "#b3541f"}55`,
                         background: dark ? `${d7 > 0 ? "#2d7a4e" : "#b3541f"}1e`
                                          : `${d7 > 0 ? "#2d7a4e" : "#b3541f"}0f`,
                         padding: "0.26rem 0.75rem" }}>
            {d7 > 0 ? "▲" : "▼"} {Math.abs(d7)} {L("this week", "questa settimana")}
          </span>
        )}
      </div>
      {next && (
        <div>
          {/* THE RANK'S NAME WAS PRINTED TWICE, SIXTY PIXELS APART. This
              row opened with prev.name, and prev is rankForPoints(overall),
              which is the same rank the badge beside the rating already
              wears: the card read SOLVER, then SOLVER, then "55 to Pattern
              Seeker". The badge is where the rank is named; what this row
              has to say is the distance left inside it, and the bar under
              it is that distance drawn. */}
          <div style={{ marginBottom: "0.3rem" }}>
            <span style={{ ...MONO, fontSize: "0.95rem", color: ink2 }}>
              <b style={{ color: textSafe(next.color, dark) }}>{Math.ceil(next.min - overall)}</b> {L("to", "a")}{" "}
              {next.name}
            </span>
          </div>
          <div style={{ position: "relative", height: 9, borderRadius: 999,
                        background: dark ? "#ffffff0e" : "#0000000d", overflow: "hidden" }}>
            <motion.div initial={{ width: 0 }} animate={{ width: `${intoTier * 100}%` }}
              transition={{ duration: 0.9, ease: "easeOut" }}
              style={{ position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 999,
                       background: `linear-gradient(90deg, ${tier.color}88, ${next.color})` }} />
          </div>
        </div>
      )}
    </div>
  )

  if (compact) {
    return (
      <div>
        {headline}
        <TheCurve series={series} overall={overall} ink={ink} ink2={ink2} bdr={bdr}
          dark={dark} h={narrow ? 150 : 190} />
      </div>
    )
  }

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}>
      <div style={{ fontFamily: SERIF, fontSize: "clamp(1.65rem,5.2vw,2.15rem)", fontWeight: 700,
                    color: ink, letterSpacing: "-0.015em", lineHeight: 1.22,
                    marginBottom: "1rem" }}>
        {title}
      </div>
      {headline}
      <TheCurve series={series} overall={overall} ink={ink} ink2={ink2} bdr={bdr} dark={dark}
        h={narrow ? 190 : 250} />
      <div style={{ fontSize: "clamp(1.1rem,3.2vw,1.22rem)", color: ink2, lineHeight: 1.62,
                    margin: "0.9rem 0 2rem" }}>
        {d7 === null
          ? <>Every answer behind this line was given in the last seven days, so the line is
              a start rather than a trend.</>
          : d7 > 0
            ? <>Up <b style={{ color: ink }}>{d7}</b> over the last seven days. The bands
                behind the line are the tiers, and they are the only thing on this chart you
                did not put there yourself.</>
            : d7 < 0
              ? <>Down <b style={{ color: ink }}>{-d7}</b> over the last seven days. A rating
                  falls when answers go wrong and also when a week goes by without any, and
                  both are worth knowing.</>
              : <>Flat over the last seven days, which after {answers} {answers === 1 ? "answer" : "answers"} means the
                  questions are landing where you already are.</>}
      </div>

      <div style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.16em",
                    textTransform: "uppercase", color: tier.color, marginBottom: "0.5rem" }}>
        {measured} of 22 chapters measured
      </div>
      <div style={{ fontFamily: SERIF, fontSize: "clamp(1.5rem,4.6vw,1.95rem)", fontWeight: 700,
                    color: ink, letterSpacing: "-0.015em", lineHeight: 1.22,
                    marginBottom: "0.7rem" }}>
        Your mathematical mind
      </div>
      <div style={{ fontSize: "clamp(1.1rem,3.2vw,1.22rem)", color: ink2, lineHeight: 1.62,
                    marginBottom: "1.2rem" }}>
        One bar per chapter you have answered in, and the upright mark standing on every one of
        them is the same number, <b style={{ color: ink }}>your overall {overall}</b>. Reaching
        past it is you being better than your own average. Stopping short of it is where a
        single afternoon buys the most rating you will ever buy.
      </div>

      {/* One list, sorted, with the crossing drawn where it happens.
          It was two lists under two headings, "ahead of your own average"
          and "behind it, and cheaper to move", and the overall is dragged
          down by the prior that a thinly answered account carries, so the
          usual reading was seven chapters under the first heading and one
          under the second. A heading that holds seven of eight rows is not
          a finding, and on the first chapters opened it leaves one of the
          two sections empty under its own title. The split is still here,
          and it is still the point, but it is drawn where the bars
          themselves cross the mark rather than announced twice in words. */}
      {rows.map((r, i) => (
        <div key={r.ch}>
          {i === ahead.length && ahead.length > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: "0.65rem",
                          flexWrap: "wrap", margin: "1.15rem 0 0.1rem" }}>
              <span aria-hidden="true" style={{ flex: "1 1 20px", height: 1, background: ink,
                                                opacity: dark ? 0.5 : 0.35 }} />
              <span style={{ ...MONO, fontSize: "max(12.4px, 0.88rem)", fontWeight: 800,
                             letterSpacing: "0.11em", textTransform: "uppercase", color: ink2 }}>
                below your overall of {overall}, and cheaper to move
              </span>
              <span aria-hidden="true" style={{ flex: "1 1 20px", height: 1, background: ink,
                                                opacity: dark ? 0.5 : 0.35 }} />
            </div>
          )}
          <Row r={r} lo={lo} hi={hi} overall={overall}
            ink={ink} ink2={ink2} bdr={bdr} dark={dark} onGo={onGo} />
        </div>
      ))}
      {/* The last line of the bars hands over to the figure underneath,
          which is the one place those missing chapters are visible. Set in
          the body face: it was a three-line paragraph in the mono, which is
          a typewriter asked to do a job it is bad at. */}
      {untouched > 0 && (
        <div style={{ fontSize: "clamp(1.06rem,3vw,1.14rem)", color: ink2, marginTop: "1.1rem",
                      lineHeight: 1.65 }}>
          {untouched} {untouched === 1 ? "chapter has" : "chapters have"} no bar because nothing
          in {untouched === 1 ? "it" : "them"} has been asked. They are not zeros, they are
          blanks, and the figure below is where you can see them.
        </div>
      )}
    </motion.div>
  )
}
