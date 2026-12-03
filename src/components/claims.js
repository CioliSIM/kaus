// ── claims.js ─────────────────────────────────────────────────────────────────
// What a belief PREDICTS, so that reality can disagree with it in front of
// the reader.
//
// This is not another practice question. A practice question asks the reader
// to produce an answer and then says whether it matched. A belief is not an
// answer: it is a claim about how things behave, and such a claim can be put
// to work, because if it were true something specific would happen.
//
// So a trial here is three things and no others:
//
//   1. a situation the belief has an opinion about
//   2. a gesture the reader uses to put that opinion on the screen, with no
//      options to choose between, so they cannot be right by elimination
//   3. an arithmetic the page then performs in the open, one value at a time
//
// Nobody is graded. The page never says wrong. What it says is: here is x,
// here is what the expression is worth at x, and here is the place the reader
// shaded. The contradiction is theirs to see, and it is specific: not "you
// made a mistake" but "at x = 0 you said it works, and 0² − 4 is −4".
//
// Which belief a reader holds comes from `useMisconceptions`. `CLAIM_IDS` is
// what the rest of the app tests a belief id against before offering a trial.
//
// Every entry carries `kind: "shade"`: a number line, a region painted by
// hand, and a probe that walks the line evaluating as it goes. It fits any
// belief whose error is about WHERE something is true. Nothing branches on
// `kind` yet, because shading is so far the only machine.

import { L as tr } from "./lang"

export const CLAIMS = {
  "inside-vs-outside": {
    kind: "shade",
    expr: "x² − 4 > 0",
    f: x => x * x - 4,
    fText: "x² − 4",
    holds: v => v > 0,
    xmin: -6, xmax: 6,
    roots: [-2, 2],
    // What the belief itself would paint, so the page can name the prediction
    // before the reader makes it and cannot be accused of inventing it after.
    get predicts() { return tr("the stretch between the two roots", "il tratto tra le due radici") },
    // The one value that settles it fastest, used for the sentence after.
    witness: 0,
  },
  "forgets-the-other-arm": {
    kind: "shade",
    expr: "x² − 4 > 0",
    f: x => x * x - 4,
    fText: "x² − 4",
    holds: v => v > 0,
    xmin: -6, xmax: 6,
    roots: [-2, 2],
    get predicts() { return tr("one stretch of the line", "un solo tratto della retta") },
    witness: -4,
  },
  "ignores-sign-of-a": {
    kind: "shade",
    expr: "−x² + x + 6 > 0",
    f: x => -x * x + x + 6,
    fText: "−x² + x + 6",
    holds: v => v > 0,
    xmin: -5, xmax: 6,
    roots: [-2, 3],
    get predicts() { return tr("the same two outer arms a positive leading term would give", "gli stessi due bracci esterni che darebbe un coefficiente direttore positivo") },
    witness: 0,
  },
  "strict-inequality-keeps-its-endpoint": {
    kind: "shade",
    expr: "x² − 5x + 6 < 0",
    f: x => x * x - 5 * x + 6,
    fText: "x² − 5x + 6",
    holds: v => v < 0,
    xmin: -1, xmax: 6,
    roots: [2, 3],
    get predicts() { return tr("the roots themselves included", "le radici stesse comprese") },
    witness: 2,
  },
  "confuses-x-with-y": {
    kind: "shade",
    expr: "x² + 4 > 0",
    f: x => x * x + 4,
    fText: "x² + 4",
    holds: v => v > 0,
    xmin: -6, xmax: 6,
    roots: [],
    get predicts() { return tr("only the x that are themselves positive", "solo le x che sono positive") },
    witness: -3,
  },
  "every-zero-of-the-bottom-is-an-asymptote": {
    kind: "shade",
    expr: "(x + 3) / (x² − 9) > 0",
    f: x => (x + 3) / (x * x - 9),
    fText: "(x + 3) / (x² − 9)",
    holds: v => Number.isFinite(v) && v > 0,
    xmin: -6, xmax: 6,
    roots: [-3, 3],
    get predicts() { return tr("a wall at both of the places that make the bottom zero", "un muro in tutti e due i punti che annullano il denominatore") },
    witness: -4,
  },
}

export function claimFor(id) { return CLAIMS[id] || null }
export const CLAIM_IDS = Object.keys(CLAIMS)
