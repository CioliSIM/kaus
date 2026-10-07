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
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { motion } from "framer-motion"
import { getAllSkills, getOverallRating, tierForRating, TIERS } from "./useSkillRating"
import { chapterOf, chapterMeta, chapterColor, CHAPTER_SIZE, CHAPTERS } from "./skillChapters"

const MONO = { fontFamily: "'DM Mono',monospace" }
const SERIF = "'Fraunces',serif"
const MEASURED_AT = 8, PROVISIONAL_AT = 4
// the three constants getOverallRating is built from, kept in step with it
const K_PROVISIONAL_UNTIL = 12, PRIOR_SKILLS = 3, START = 1000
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

function weigh(entries) {
  let num = START * PRIOR_SKILLS, den = PRIOR_SKILLS
  for (const v of entries) {
    const w = Math.min(1, (v.n + 1) / (K_PROVISIONAL_UNTIL + 1))
    num += v.rating * w; den += w
  }
  return Math.round(num / den)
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
  const W = Math.max(240, cw || 640)
  const tight = W < 430
  const padL = tight ? 10 : 56, padR = tight ? 24 : 54, padT = 20, padB = 26
  const rs = series.map(p => p.rating)
  let lo = Math.min(...rs), hi = Math.max(...rs)
  const mid = (lo + hi) / 2
  if (hi - lo < 120) { lo = mid - 60; hi = mid + 60 }
  const bounds = TIERS.map(t => t.min).filter(m => m > lo && m < hi)
  if (!bounds.length) {
    const near = TIERS.map(t => t.min).reduce((a, b) =>
      Math.abs(b - mid) < Math.abs(a - mid) ? b : a)
    lo = Math.min(lo, near - 40); hi = Math.max(hi, near + 40)
  }
  const pad = (hi - lo) * 0.14
  lo -= pad; hi += pad
  const X = i => padL + (i / Math.max(1, series.length - 1)) * (W - padL - padR)
  const Y = r => padT + (1 - (r - lo) / (hi - lo)) * (h - padT - padB)
  const pts = series.map((p, i) => [X(i), Y(p.rating)])
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ")
  const area = `${d} L ${pts[pts.length - 1][0].toFixed(1)} ${h - padB} L ${padL} ${h - padB} Z`
  const col = tierForRating(overall).color
  const rings = TIERS.filter(t => t.min > lo && t.min < hi)
  let cross = null
  for (let i = 1; i < series.length; i++) {
    for (const t of TIERS) {
      if (series[i - 1].rating < t.min && series[i].rating >= t.min) cross = { i, t }
    }
  }
  const when = t => {
    try { return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" }) }
    catch { return "" }
  }
  return (
    <div ref={wrapRef} style={{ width: "100%" }}>
      <svg viewBox={`0 0 ${W} ${h}`} role="img"
        aria-label={`Overall rating across your last ${series.length} answers, now ${overall}`}
        style={{ width: "100%", height: "auto", display: "block", overflow: "visible" }}>
        <defs>
          {/* the fill under the line falls away, so the eye follows the edge
              rather than reading a shaded box */}
          <linearGradient id={`g${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={col} stopOpacity={dark ? 0.36 : 0.28} />
            <stop offset="100%" stopColor={col} stopOpacity="0" />
          </linearGradient>
        </defs>
        {rings.map(t => (
          <g key={t.name}>
            <line x1={padL} x2={W - padR} y1={Y(t.min)} y2={Y(t.min)}
              stroke={t.color} strokeOpacity={dark ? 0.4 : 0.32} strokeWidth="1"
              strokeDasharray="3 5" />
            {tight ? (
              <text x={padL + 2} y={Y(t.min) - 5}
                style={{ ...MONO, fontSize: 10.5, fontWeight: 800, letterSpacing: "0.07em" }}
                fill={t.color} fillOpacity={dark ? 0.95 : 0.85}>
                {t.name.toUpperCase()}
              </text>
            ) : (
              <text x={padL - 9} y={Y(t.min) + 4} textAnchor="end"
                style={{ ...MONO, fontSize: 11.5, fontWeight: 800, letterSpacing: "0.06em" }}
                fill={t.color} fillOpacity={dark ? 0.95 : 0.85}>
                {t.name.toUpperCase()}
              </text>
            )}
          </g>
        ))}
        <motion.path d={area} fill={`url(#g${uid})`}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.7 }} />
        <motion.path d={d} fill="none" stroke={col} strokeWidth="3" strokeLinecap="round"
          strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
          transition={{ duration: 1.1, ease: "easeOut" }} />
        {cross && (
          <g>
            <line x1={X(cross.i)} x2={X(cross.i)} y1={Y(series[cross.i].rating)} y2={h - padB}
              stroke={cross.t.color} strokeWidth="1.5" strokeOpacity="0.5" />
            <circle cx={X(cross.i)} cy={Y(series[cross.i].rating)} r="4.5"
              fill={dark ? "#161410" : "#fff"} stroke={cross.t.color} strokeWidth="2.5" />
          </g>
        )}
        <circle cx={pts[0][0]} cy={pts[0][1]} r="4" fill={ink2} fillOpacity="0.6" />
        {/* The opening rating went above its own dot and centred on the left
            edge of the plot, which put it half outside the box and directly
            under a line that, on any account worth drawing, is climbing.
            It now sits on whichever side of the dot the line is not going,
            starts rather than centres so nothing hangs off the edge, and
            carries a halo so a crossing is survivable rather than fatal. */}
        {(() => {
          const rising = series.length > 1 && series[1].rating >= series[0].rating
          const y = rising
            ? Math.min(h - padB - 4, pts[0][1] + 16)
            : Math.max(padT + 2, pts[0][1] - 10)
          return (
            <text x={pts[0][0] + 7} y={y} textAnchor="start"
              style={{ ...MONO, fontSize: 11, fontWeight: 700, paintOrder: "stroke" }}
              fill={ink2} fillOpacity="0.9"
              stroke={dark ? "#161410" : "#ffffff"} strokeWidth="3.2" strokeLinejoin="round">
              {series[0].rating}
            </text>
          )
        })()}
        <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="13" fill={col}
          fillOpacity={dark ? 0.26 : 0.16} />
        <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="6.5" fill={col}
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
        <text x={padL} y={h - 6} style={{ ...MONO, fontSize: 11, fontWeight: 600 }} fill={ink2}>
          {when(series[0].t)}
        </text>
        <text x={W - padR} y={h - 6} textAnchor="end"
          style={{ ...MONO, fontSize: 11, fontWeight: 600 }} fill={ink2}>
          {series.length} answers later
        </text>
      </svg>
    </div>
  )
}

// ── one chapter ──────────────────────────────────────────────────────────────
function Row({ r, lo, hi, overall, ink, ink2, bdr, dark, onGo }) {
  const pct = v => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100))
  const tier = tierForRating(r.rating)
  const ahead = r.rating >= overall
  const Tag = onGo ? "button" : "div"
  return (
    <Tag onClick={onGo ? () => onGo(r.ch) : undefined}
      style={{ display: "block", width: "100%", textAlign: "left", background: "none",
               border: "none", padding: "0.85rem 0 0.9rem", cursor: onGo ? "pointer" : "default",
               fontFamily: "inherit", borderBottom: `1px solid ${bdr}55` }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: "0.6rem",
                    marginBottom: "0.45rem", flexWrap: "wrap" }}>
        <span style={{ width: 12, height: 12, borderRadius: 4, background: r.hue,
                       display: "inline-block", flexShrink: 0 }} />
        <span style={{ fontFamily: SERIF, fontSize: "clamp(1.2rem,3.4vw,1.4rem)",
                       fontWeight: 700, color: ink, letterSpacing: "-0.01em" }}>
          {r.name}
        </span>
        <span style={{ ...MONO, fontSize: "clamp(1.15rem,3.4vw,1.35rem)", fontWeight: 800,
                       color: tier.color, marginLeft: "auto" }}>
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
          style={{ position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 999,
                   background: tier.color, opacity: r.evidence === "thin" ? 0.42 : 1 }} />
        {/* your own average, on every bar, because a rating only means
            something against the rest of you */}
        <div style={{ position: "absolute", left: `${pct(overall)}%`, top: -5, bottom: -5,
                      width: 2.5, background: ink, opacity: dark ? 0.6 : 0.45,
                      borderRadius: 2 }} />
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
  const tier = tierForRating(overall)
  const next = TIERS.find(t => t.min > overall)

  // the week's movement, read off the same series the curve draws
  const cut = Date.now() - WEEK
  const older = [...series].reverse().find(p => p.t <= cut)
  const d7 = older ? overall - older.rating : null
  const answers = rows.reduce((n, r) => n + r.answers, 0)
  const opened = rows.length
  const untouched = Object.keys(CHAPTERS).filter(n => Number(n) > 0).length - opened

  if (series.length < 2) {
    return (
      <div style={{ border: `1.5px solid ${bdr}`, borderRadius: 18, padding: "1.2rem 1.3rem" }}>
        <div style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.15em",
                      textTransform: "uppercase", color: ink2, marginBottom: "0.55rem" }}>
          nothing to plot yet
        </div>
        <div style={{ fontSize: "1.14rem", color: ink2, lineHeight: 1.62 }}>
          This draws your overall rating across every answer you give, with the tier lines
          across it, so a week of work is a shape and not a number you have to remember.
          It starts at your second answer.
        </div>
      </div>
    )
  }

  const ahead = rows.filter(r => r.rating >= overall)
  const behind = rows.filter(r => r.rating < overall)
  const all = rows.map(r => r.rating)
  const lo = Math.min(900, Math.min(...all) - 40, overall - 40)
  const hi = Math.max(1350, Math.max(...all) + 60, overall + 60)

  // Three objects rather than four numbers in a row at four sizes: the
  // rating with its tier worn as a badge, the week as a pill that says
  // which way it went, and the distance to the next tier drawn as the bar
  // it actually is, so "28 to Skilled" stops being a number to hold in the
  // head and becomes a gap that can be watched closing.
  const prev = [...TIERS].reverse().find(t => t.min <= overall) || TIERS[0]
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
                       textTransform: "uppercase", color: "#fff", background: tier.color,
                       borderRadius: 999, padding: "0.26rem 0.8rem", whiteSpace: "nowrap" }}>
          {tier.name}
        </span>
        {d7 !== null && Math.abs(d7) >= 1 && (
          <span style={{ ...MONO, fontSize: "1.05rem", fontWeight: 800, whiteSpace: "nowrap",
                         color: d7 > 0 ? "#2d7a4e" : "#b3541f", borderRadius: 999,
                         border: `1.5px solid ${d7 > 0 ? "#2d7a4e" : "#b3541f"}55`,
                         background: dark ? `${d7 > 0 ? "#2d7a4e" : "#b3541f"}1e`
                                          : `${d7 > 0 ? "#2d7a4e" : "#b3541f"}0f`,
                         padding: "0.26rem 0.75rem" }}>
            {d7 > 0 ? "▲" : "▼"} {Math.abs(d7)} this week
          </span>
        )}
      </div>
      {next && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline",
                        gap: "0.6rem", flexWrap: "wrap", marginBottom: "0.3rem" }}>
            <span style={{ ...MONO, fontSize: "0.88rem", fontWeight: 700, color: ink2,
                           letterSpacing: "0.06em" }}>
              {prev.name.toUpperCase()}
            </span>
            <span style={{ ...MONO, fontSize: "0.95rem", color: ink2 }}>
              <b style={{ color: next.color }}>{Math.ceil(next.min - overall)}</b> to{" "}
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
            ? <>Up <b style={{ color: ink }}>{d7}</b> over the last seven days. The dashed
                lines are the tier boundaries, and they are the only thing on this chart you
                did not put there yourself.</>
            : d7 < 0
              ? <>Down <b style={{ color: ink }}>{-d7}</b> over the last seven days. A rating
                  falls when answers go wrong and also when a week goes by without any, and
                  both are worth knowing.</>
              : <>Flat over the last seven days, which after {answers} answers means the
                  questions are landing where you already are.</>}
      </div>

      <div style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.16em",
                    textTransform: "uppercase", color: tier.color, marginBottom: "0.5rem" }}>
        {opened} of 22 chapters opened
      </div>
      <div style={{ fontFamily: SERIF, fontSize: "clamp(1.5rem,4.6vw,1.95rem)", fontWeight: 700,
                    color: ink, letterSpacing: "-0.015em", lineHeight: 1.22,
                    marginBottom: "0.7rem" }}>
        And what that number is made of.
      </div>
      <div style={{ fontSize: "clamp(1.1rem,3.2vw,1.22rem)", color: ink2, lineHeight: 1.62,
                    marginBottom: "1.2rem" }}>
        One bar per chapter, and the upright mark across every one of them is{" "}
        <b style={{ color: ink }}>the number above</b>, drawn in the same place on each.
        Everything that reaches past it is you being better than your own average. Everything
        short of it is where a single afternoon buys the most rating you will ever buy.
      </div>

      {ahead.length > 0 && (
        <>
          <div style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.15em",
                        textTransform: "uppercase", color: "#2d7a4e",
                        margin: "1rem 0 0.2rem" }}>
            ahead of your own average
          </div>
          {ahead.map(r => <Row key={r.ch} r={r} lo={lo} hi={hi} overall={overall}
            ink={ink} ink2={ink2} bdr={bdr} dark={dark} onGo={onGo} />)}
        </>
      )}
      {behind.length > 0 && (
        <>
          <div style={{ ...MONO, fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.15em",
                        textTransform: "uppercase", color: "#b3541f",
                        margin: "1.6rem 0 0.2rem" }}>
            behind it, and cheaper to move
          </div>
          {behind.map(r => <Row key={r.ch} r={r} lo={lo} hi={hi} overall={overall}
            ink={ink} ink2={ink2} bdr={bdr} dark={dark} onGo={onGo} />)}
        </>
      )}
      {untouched > 0 && (
        <div style={{ ...MONO, fontSize: "1rem", color: ink2, marginTop: "1.2rem",
                      lineHeight: 1.65 }}>
          {untouched} {untouched === 1 ? "chapter has" : "chapters have"} no bar because nothing
          in {untouched === 1 ? "it" : "them"} has been asked. They are not zeros, they are
          blanks, and this page will not pretend otherwise.
        </div>
      )}
    </motion.div>
  )
}
