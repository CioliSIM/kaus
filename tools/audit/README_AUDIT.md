# tools/audit — the Round 92 bank audit

Seven scripts that read `src/components/Module.jsx` and
`src/components/misconceptions.js` statically, with acorn, and check the claims
the project makes about itself. None of them needs a browser and none of them
needs the dev server. Run any of them with node from the project root:

    node tools/audit/why.mjs

They exist because Round 92 found eight belief tags that pointed at options the
belief could not have produced, one question with two right answers, eleven
facts printing their own markup, and five wrong numbers in the documentation.
Four of those classes are now impossible to reintroduce silently, because these
scripts fail loudly on them.

| script | what it refuses to let through |
|---|---|
| `why.mjs` | a `why` key that is not an option of its question, a key that IS the correct answer, a belief id that is not in the catalogue, a catalogue entry no question offers, a missing `you`, `but`, `skill` or `fix`, a `fix.mod` out of range, two entries with the same sentence |
| `why2.mjs` | reports where a belief's skill differs from its question's skill, and where one belief is tagged on two options of one question. Both are legal; both are worth reading |
| `bank.mjs` | a `correct` index out of range, two options that read the same, a missing `explanation`, `hint`, `point`, `how` or `skill`, a skill `skillChapters.js` has never heard of, a difficulty outside 1 to 5, a hint that prints its own answer, an em dash or an exclamation mark in learner-facing copy, a question with no diagram |
| `arith.mjs` | any arithmetic claim written in prose, anywhere in the bank or the catalogue, that does not hold. It evaluates them |
| `viz.mjs` | a marked point that does not sit on the curve it is drawn against, and a mark or tangent outside the drawn window. `open` marks are holes and centres and are skipped on purpose |
| `viz2.mjs` | a highlighted sequence term that is not the answer, a highlight index past the end, a number-line point outside its own line, a triangle whose sides cannot close, probabilities outside 0 to 1 |
| `byid.mjs` | nothing automatically. It prints every option attributed to a belief, grouped by belief and ordered by how many options each carries, so the attribution can be read and judged. `node byid.mjs 0 20` shows the twenty most-used |

`blindall.mjs` lives beside them and is the one script that lifts shipped code
rather than reading data: it takes `blindNormal`, `blindable`, `blindValue` and
`blindMatch` verbatim out of `PracticeSession.jsx` and runs them over every
question in the bank, so the typed-answer mode cannot drift from what it grades.
It proves that all 174 blindable questions grade their own correct answer
correctly, that every option resolves to itself, and that a unit-carrying answer
grades the same typed bare as typed in full.

The expected output of a clean tree, for comparison:

    why.mjs      345 questions, 806 wrong options, 620 tagged, 185 fully tagged
                 204 catalogue entries, 204 offered, all of A to E at zero
    bank.mjs     noHow 0, correctRange 0, unknownSkill 0, dash 0, bang 0, noViz 1
    arith.mjs    60 claims checked, 0 that do not hold
    viz.mjs      178 plots, 291 marked points, 0 off the curve
    blindall.mjs 174 blindable, 0 misgraded, 0 ambiguous

`viz2.mjs` reporting three highlighted terms that are not the answer is also
the clean state: the infinite-series slide highlights the last partial sum
because the point is that it approaches 16 without reaching it, the binomial
slide highlights the Pascal entry 6 because the question asks where the 216
comes from, and the pigeonhole slide highlights the 4 a colour is forced to
reach rather than the 10 draws it takes.

`bank.mjs` reporting `dupOpt: 2` and `noViz: 1` is the clean state. The two
duplicate pairs are `f(b)−f(a)` against `F(b)−F(a)`, which differ by case, and
an inequality whose angle brackets the script's own tag-stripper eats. The one
question with no diagram is Gödel, which has no honest picture in this kit.
