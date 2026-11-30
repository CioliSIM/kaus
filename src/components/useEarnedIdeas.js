// ── useEarnedIdeas.js ─────────────────────────────────────────────────────────
// Every practice question carries a `point`: one line saying what the
// question is actually about, written as a claim rather than a procedure. A
// session ends by collecting the points of the questions answered correctly,
// which is already worth more than ending on a score, and this file is the
// other half: those sentences outlive the session that produced them.
//
// It is deliberately NOT an assessment. Nothing here asks "do you still know
// this", because a self-report is exactly the kind of weak evidence the
// belief model refuses on principle, and asking would turn a pleasant
// reminder into a small exam standing between somebody and the thing they
// came to do. It is a record and a resurfacing, nothing else: one line, the
// date it was earned, and no button.

import { noteWriteFailure, noteWriteSuccess } from "./storageHealth"

import { carryOver } from "./kausStorage"

const KEY = carryOver("delta_earned_ideas_v1", "kaus_earned_ideas_v1")
const MAX = 400          // bounded storage; the oldest go first
// Twenty hours rather than a day: long enough that somebody opening the app
// morning and evening does not see the same sentence twice, short enough
// that the sentence comes back by the next morning rather than skipping a
// day.
const SHOWN_GAP_MS = 20 * 3600 * 1000

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}")
    if (!raw || typeof raw !== "object" || !raw.ideas || typeof raw.ideas !== "object") {
      return { ideas: Object.create(null), version: 1 }
    }
    // A null-prototype copy, because the keys here are whole English
    // sentences and a sentence that happened to read "constructor" would
    // otherwise collide with Object.prototype and silently fail to record.
    const ideas = Object.create(null)
    for (const k of Object.keys(raw.ideas)) ideas[k] = raw.ideas[k]
    return { ...raw, ideas }
  } catch { return { ideas: Object.create(null), version: 1 } }
}
function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); noteWriteSuccess() }
  catch (err) { noteWriteFailure("the ideas you have earned", err) }
}

// The sentence itself is the key: two chapters that happen to land on the
// same claim have landed on the same claim, and it is kept once.
export function recordIdeas(list = []) {
  if (!Array.isArray(list) || !list.length) return 0
  const state = load()
  const now = new Date().toISOString()
  let added = 0
  for (const e of list) {
    if (!e || !e.point) continue
    if (state.ideas[e.point]) continue         // first earned is the date
    state.ideas[e.point] = { at: now, skill: e.skill || null, mod: e.mod ?? null, shown: null }
    added++
  }
  const keys = Object.keys(state.ideas)
  let trimmed = false
  if (keys.length > MAX) {
    // A record whose date will not parse sorts to the front and is evicted
    // first, which is the right place for it.
    const t = k => { const v = new Date(state.ideas[k].at).getTime(); return Number.isFinite(v) ? v : -1 }
    keys.sort((a, b) => t(a) - t(b))
    for (const k of keys.slice(0, keys.length - MAX)) delete state.ideas[k]
    trimmed = true
  }
  if (added || trimmed) save(state)
  return added
}

export function ideaCount() {
  return Object.keys(load().ideas).length
}

// One idea worth putting back in front of somebody: old enough that it is a
// reminder rather than an echo, and not one already shown today. Returns null
// rather than inventing something when there is nothing old enough, because a
// line that resurfaces what you did four minutes ago is noise wearing the
// clothes of memory.
export function ideaToResurface({ minDays = 3 } = {}) {
  const state = load()
  const now = Date.now()
  const age = iso => { const t = new Date(iso).getTime(); return Number.isFinite(t) ? (now - t) / 86400000 : null }
  const rows = Object.entries(state.ideas)
    .map(([point, e]) => ({ point, ...e }))
    .filter(e => {
      // Fails closed on a date that will not parse: an idea whose age cannot
      // be established is not one to put in front of somebody under a line
      // that claims to say when they earned it.
      const a = age(e.at)
      if (!(a >= minDays)) return false
      if (e.shown) { const sh = new Date(e.shown).getTime()
        if (!Number.isFinite(sh) || now - sh < SHOWN_GAP_MS) return false }
      return true
    })
  if (!rows.length) return null
  // Least recently surfaced first, so nobody is handed the same sentence over
  // and over while the rest go unsaid; among the ones never yet surfaced, all
  // tied at zero, the oldest earned comes first; among ideas earned in the
  // same session, which share one timestamp, the order they were met in.
  // Every key is meaningful, none of it is insertion order by accident.
  const shownAt = e => { const t = new Date(e.shown || 0).getTime(); return Number.isFinite(t) ? t : 0 }
  const earnedAt = e => { const t = new Date(e.at).getTime(); return Number.isFinite(t) ? t : 0 }
  rows.sort((a, b) => shownAt(a) - shownAt(b) || earnedAt(a) - earnedAt(b))
  return rows[0]
}

export function markIdeaShown(point) {
  if (!point) return
  const state = load()
  if (!state.ideas[point]) return
  state.ideas[point].shown = new Date().toISOString()
  save(state)
}
