// ── voices.js ────────────────────────────────────────────────────────────────
// What people have actually said about Kaus. Today: nothing, because nobody
// has used it yet, and an empty list is the honest state of a site that has
// not launched.
//
// THE RULE, AND IT IS NOT NEGOTIABLE. An entry goes in here only when a
// real person sent a real message through the box at the bottom of the home
// page AND ticked the line that says their words may be quoted. Not a
// paraphrase of something somebody said out loud, not a sentence written by
// anybody who built this, not a friend asked to produce one, not a
// composite, not a "representative example". One invented line here would
// make every other claim on the site worth nothing, and there are enough
// real claims that it is not needed: the chapters, the questions and the
// named ideas can all be checked by anybody in ten minutes.
//
// THE WORDS ARE NOT EDITED. Fix nothing, tighten nothing, cut nothing except
// a trailing greeting. If a quote needs improving it is not a quote, it is
// copywriting, and it belongs somewhere else or nowhere.
//
// WHAT A GOOD ENTRY LOOKS LIKE. The parts of a message worth printing are
// the ones that describe what happened to the person, not the ones that
// praise the site. "It told me the thing I had been doing for six years"
// is evidence. "Great app" is noise, and noise in this file reads as
// filler, which is worse than an empty section.
//
//   {
//     words: "exactly what they wrote, unedited",
//     who:   "whatever name they gave, or empty for none",
//     role:  "optional, only if they said it themselves: student, teacher",
//     when:  "2026-11",   // year and month, from the message
//   }
//
// Voices.jsx renders nothing at all while this list is empty, so the site
// never shows an empty testimonials panel waiting to be filled.
export const VOICES = []
