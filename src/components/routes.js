// routes.js: the whole of the app's URL vocabulary, in one small file.
//
// WHY THIS EXISTS. Until now the app lived at exactly one URL. Every screen
// was a piece of React state, which is simple and works, and costs four
// things that matter the moment anybody else is meant to find the site:
//
//   nobody can send a friend to a chapter,
//   the back button leaves the site instead of going back one screen,
//   a search engine has one page to index rather than twenty-five,
//   and every link anybody shares shows the same preview card.
//
// It is a hash router and not a path router on purpose. A hash needs no
// server rewrite rule, so the site can be dropped on any static host, moved
// between them, or opened from a file, and a deep link still resolves. The
// cost is that the hash never reaches the server, which matters for nothing
// here because there is no server.
//
// Kept deliberately small: three screens have URLs, and the sub-flows that
// open on top of one (a belief on trial, the repair file, the onboarding
// questions) do not, because they are states of a conversation rather than
// places, and a URL for them would be a URL that cannot be returned to.

import { CHAPTERS } from "./skillChapters"
import { L, chName } from "./lang"

// The slug is what a person reads in a shared link, so it is written out
// rather than generated: "analytic-geometry-2d" is better than a machine's
// transliteration of "Analytic Geometry 2D", "logarithms" is better than
// "logarithms-exp", and these strings must never change once anybody has
// pasted one somewhere.
export const CHAPTER_SLUGS = {
  1: "quadratic-equations",
  2: "quadratic-inequalities",
  3: "systems-of-equations",
  4: "polynomials",
  5: "function-analysis",
  6: "sequences",
  7: "limits",
  8: "trigonometry",
  9: "analytic-geometry-2d",
  10: "logarithms",
  11: "combinatorics",
  12: "probability",
  13: "complex-numbers",
  14: "euclidean-geometry",
  15: "number-theory",
  16: "financial-math",
  17: "parametric-equations",
  18: "analytic-geometry-3d",
  19: "mathematical-proofs",
  20: "olympiad-mathematics",
  21: "derivatives",
  22: "integrals",
}

const BY_SLUG = Object.fromEntries(
  Object.entries(CHAPTER_SLUGS).map(([n, s]) => [s, Number(n)]))

export function slugFor(n) { return CHAPTER_SLUGS[n] || null }
export function moduleForSlug(s) { return BY_SLUG[String(s || "").toLowerCase()] || null }

// The four views the map can open on.
//
// THE BAR AND THE SCREEN WERE CALLING THEM DIFFERENT THINGS. These four
// slugs are what a URL carries; SkillsMap.jsx names its own views map,
// shape, skills and beliefs. Two of the four therefore never matched:
// /#/skills/evidence handed the screen the word "evidence", which is not one
// of its views, and /#/skills/mind handed it "mind". Nothing crashed, which
// is why it survived: the screen fell back to the map, so a link to the
// evidence opened the map and said nothing about it. The other half of the
// same break was that pressing a view never wrote to the bar at all, so the
// address stayed on /#/skills whatever was on screen and the back button
// could not step between the four.
//
// One table, read in both directions, and it lives here because routes.js is
// the only file in this project allowed to know what a hash looks like.
const SKILL_VIEWS = ["map", "mind", "evidence", "beliefs"]

const VIEW_FOR_SLUG = { map: "map", mind: "shape", evidence: "skills", beliefs: "beliefs" }
const SLUG_FOR_VIEW = { map: "map", shape: "mind", skills: "evidence", beliefs: "beliefs" }

// Both directions fall back to the map rather than returning nothing, because
// an unknown value here would paint an empty screen under a full header.
export function skillsViewFromSlug(slug) { return VIEW_FOR_SLUG[slug] || "map" }
export function slugForSkillsView(view) { return SLUG_FOR_VIEW[view] || "map" }

// ── reading the bar ─────────────────────────────────────────────────────────
// Returns the same shape the app holds in state, so the caller never has to
// know what a hash looks like. Anything unrecognised reads as the home page,
// which is the only safe way to fail: a mistyped link should land somewhere
// rather than on a blank screen.
export function parseHash(hash) {
  const raw = String(hash || "").replace(/^#/, "").replace(/^\/+/, "").replace(/\/+$/, "")
  if (!raw) return { screen: "home" }
  const parts = raw.split("/").filter(Boolean)
  if (parts[0] === "skills") {
    const v = SKILL_VIEWS.includes(parts[1]) ? parts[1] : "map"
    return { screen: "skills", skillsView: v }
  }
  // ── /#/about ────────────────────────────────────────────────────────────
  // The one page here anybody is likely to want to link ON ITS OWN: why the
  // thing was built, in the first person. It is a section of the home rather
  // than a screen, so this does not name a new screen: it names the home and
  // the anchor to land on, and App.jsx scrolls there once the home is up.
  // Without it there is no address to paste into an application form.
  if (parts[0] === "about") return { screen: "home", at: "about" }
  // ── /#/train ────────────────────────────────────────────────────────────
  // THE PLACE AND THE PAGE ABOUT THE PLACE ARE TWO ADDRESSES NOW.
  // The home used to be both at once: the case for the subject, how the
  // machinery works and why it was built, and underneath all of it the
  // twenty-two chapters and the day's work. Simone, comparing it with
  // Brilliant: that app captures you and puts you to work, and ours reads
  // like an introduction you have to get through first. He proposed the
  // split himself: the explanation becomes a front page you can always come
  // back to, and the training is somewhere you go, through the three
  // questions the first time.
  // So #/ is the front page and #/train is the training ground. A chapter's
  // way out, the skills page's way out and the day's work all lead here.
  if (parts[0] === "train") return { screen: "train" }
  if (parts[0] === "chapter") {
    const n = moduleForSlug(parts[1])
    if (!n) return { screen: "home" }
    // A third segment names a slide inside the chapter. Nothing in the app
    // ever WRITES one (hashFor below cannot produce it), and App.jsx honours
    // it only in a development build: it exists so a check can open all 196
    // slides one by one instead of pressing its way through them. In a
    // production build the field is read by nobody.
    const at = parts[2] != null && /^\d+$/.test(parts[2]) ? Number(parts[2]) : null
    return at != null ? { screen: "module", module: n, slide: at }
                      : { screen: "module", module: n }
  }
  return { screen: "home" }
}

// ── writing the bar ─────────────────────────────────────────────────────────
// The inverse, and the only place a hash string is ever built.
// THE THREE THAT ARE NOT PLACES, AND WHY THEY GET AN ADDRESS ANYWAY.
//
// The repair file, a belief on trial and the onboarding questions open on
// top of where you were. They cannot be returned to cold (two of the three
// need to know WHICH belief), so parseHash above deliberately does not know
// these words: a link to one of them, or a reload while inside one, lands on
// the home page, which is the honest answer.
//
// They are still written to the address bar, and that is the whole point.
// Measured on a phone: open the repair file from the home page and press the
// system back gesture, and you LEAVE THE SITE, because the flow had opened
// without putting a step in the history for back to undo. On a phone, back
// is how people close things. An address gives the flow its step, and the
// browser needs no new code to use it: the hash goes back on its own and
// this app already turns a hash into a screen.
const FLOW_HASH = { repair: "#/repair", claim: "#/claim", onboarding: "#/start" }

export function hashFor(screen, { module: n, skillsView } = {}) {
  if (FLOW_HASH[screen]) return FLOW_HASH[screen]
  if (screen === "skills") return skillsView && skillsView !== "map"
    ? `#/skills/${skillsView}` : "#/skills"
  if (screen === "module") { const s = slugFor(n); return s ? `#/chapter/${s}` : "#/" }
  if (screen === "train") return "#/train"
  return "#/"
}

// ── what the tab says ───────────────────────────────────────────────────────
// Measured on all six route shapes before this existed: the title was the
// single word "Kaus" on every one of them. So three chapters open in three
// tabs were three tabs called Kaus, the back menu was a column of Kaus, a
// bookmark of chapter 14 was called Kaus, and the headline a search engine
// prints for a chapter was the site's name. The file at the top of this one
// says the router exists so that "nobody can send a friend to a chapter" and
// so that twenty-five pages can be told apart; a URL that nothing is named
// after only does half of that.
//
// It lives here because the title is a property of the ADDRESS, and this
// file is the only one allowed to know what an address is. The chapter names
// come from skillChapters, which already holds them for the map and the
// cards, so there is no second list to keep in step.
//
// The front door keeps the bare name. A reader who has just arrived is
// looking at the site, not at a page of it, and "The opening · Kaus" on a
// first load would be naming a thing they have not been shown yet.
// Keyed on the SLUG, because the slug is what App holds in state and hands
// to hashFor beside this: the screen's own four words for the same views
// (map, shape, skills, beliefs) never leave SkillsMap. Keyed on those, three
// of the four titles would have silently fallen back to "The map".
const SKILLS_TITLE = {
  map: "The map", mind: "Your mind", evidence: "The evidence", beliefs: "What you believe",
}
// The same four, in Italian, the words the skills page itself uses.
const SKILLS_TITLE_IT = {
  map: "La mappa", mind: "La tua mente", evidence: "Le prove", beliefs: "Quello che credi",
}
// THE FRONT DOOR'S TITLE IS SET IN TWO PLACES AND THEY HAVE TO AGREE.
// index.html carries it for the first paint and for anything that reads the
// page without running it; this function carries it from the moment the app
// takes over. They were "Kaus · train your mathematical mind" and "Kaus", so
// a crawler that executes the page saw the short one replace the long one a
// second after it loaded, which is the version it would have kept.
const HOME_TITLE = "Kaus \u00b7 Learn maths by doing, and see why you were wrong"
export function titleFor(screen, { module: n, skillsView } = {}) {
  const site = "Kaus"
  if (screen === "module") {
    const name = CHAPTERS[n] && chName(CHAPTERS[n], n)
    return name ? `${name} \u00b7 ${site}` : site
  }
  if (screen === "skills") {
    const T = L(SKILLS_TITLE, SKILLS_TITLE_IT)
    const v = T[skillsView] || T.map
    return `${v} \u00b7 ${site}`
  }
  if (screen === "train") return `${L("Training", "Allenamento")} \u00b7 ${site}`
  return L(HOME_TITLE, "Kaus \u00b7 Impara la matematica facendola, e scopri perché hai sbagliato")
}

// The address of the site itself, with no hash on it: what goes at the foot
// of a shared card, so that a link somebody pastes opens the front door
// rather than whichever screen the sharer happened to be on. It lives here
// because this is the file that owns what an address looks like, and the
// first version of it was written out by hand inside BeliefShare.jsx.
//
// This used to be absoluteUrl(hash), which could build a link to any screen
// and was called from nowhere. A helper written for a caller that does not
// exist is a guess about the future, and the four tests Euclid put his own
// postulates through are in chapter 14 of this project: one of them is that
// nothing spare survives.
// It is the ORIGIN plus "/", not the current path: a reader who arrived on a
// chapter's own page (/chapter/<slug>/) stays on that path for the whole
// visit, because moving it read as a redirect to search engines.
export function siteRoot() {
  try { return window.location.origin + "/" }
  catch { return "" }
}
