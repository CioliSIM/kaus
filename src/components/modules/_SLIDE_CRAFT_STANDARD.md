# Slide craft standard (Round 18, 2026-09-16)

This is the second standard document for this project. `_PROPAGATION_STANDARD.md`
covers **interaction mechanics** (what a question does, what a playground may not
do, what must never be removed). This one covers **how a slide reads**.

It exists because of one piece of feedback from Simone, and every rule below is a
direct consequence of it. Read his words first, in his own language, because the
rules only make sense as answers to them:

> "questo progetto sembra più un libro interattivo ben organizzato piuttosto che
> un sistema per giocare e divertirsi con la matematica mentre impari, c'è testo
> piccolo e non dai più importanza alle cose veramente importanti ma lasci righe
> intere di testo per spiegare dei concetti nel modo più lungo possibile, devi
> essere immediato, chiaro, se c'è l'equazione di una parabola nel grafico,
> evidenziala, e spiega bene cosa vuoi insegnare."

And, about one specific block of text:

> "tu hai perso 5 righe di testo per dirgli solo grab the point and drag it, ora
> mi devi spiegare a cosa serve, fa schifo così, e il problema è che non è questo
> l'unico caso in cui succede, questa cosa succede in ogni singola slide di ogni
> singolo modulo del progetto, il problema non sono nè i concetti spiegati nelle
> slide, nè i contenuti, ma è come li esponi."

The content is not the problem. The exposition is.

---

## The one-sentence test

Before you change anything on a slide, answer this out loud:

**"What is the ONE thing this slide teaches, and what on screen makes the user
FEEL it?"**

If the answer to the second half is "the paragraph explains it", the slide fails
and needs the work below. If it is "the number changes sign exactly when the
picture changes", the slide passes.

---

## Rule 1 — never spend prose on instructions

Instructions are not teaching. They are overhead. Overhead gets compressed to the
smallest possible thing that still works: a two or three word imperative, ideally
on a pill or a chip, ideally with a small looping motion cue on the control
itself (a pulsing halo, a bobbing arrow) so the affordance is visual rather than
written.

**Before** (real, from QuadraticModule QuadS2 — the block Simone quoted):

> The curve is x²−3x+c. Right now it's floating above. **Grab the solid dot and
> pull it down, stop when it touches the x-axis once. Then keep going, see it
> cross twice. Then go back up.** After, we'll show you how one number predicts
> this.

Five lines. Four of them are stage directions. The fifth is a promise to teach
later.

**After** (what is in the file now, go read it):

- the equation as a 2.5rem hero, with `c` live inside it, popping on every change
- one line: "How many times does it meet the axis?"
- a pill: "↕ Drag the vertex"
- a pulsing halo on the handle until the first drag

Same slide, same mechanic, same lesson. The user now reads eleven words instead
of sixty, and the screen does the rest.

## Rule 2 — the mathematical object is the hero, at hero size

If the slide is about an equation, that equation is the biggest thing on screen
(2.2rem to 2.6rem, Fraunces, weight 700+), not a 1.1rem phrase inside a
paragraph. The part of it the slide is actually about is a different colour from
the rest and animates when it changes (`key={value}` + a spring scale pop is the
project's house move for this).

Body text baseline is **1.15rem minimum**, 1.25rem where it carries the idea.
Anything at 0.9rem or below must be a genuine caption, never a concept.

SVG text: 12px floor for axis numbers, 13px+ for labels that carry meaning,
18px+ for live values the user is meant to watch.

## Rule 3 — show the invariant, never assert it

The worst failure mode in this project, and the reason a playground feels
"noioso": the prose claims something is remarkable, and the screen does not show
it.

Real example, QuadS4 (Vieta). The old text said "no matter how wildly you drag
them apart, **something about the pair refuses to change**". But while you
dragged, every visible number changed. The claim had no referent on screen, so it
read as a riddle, and dragging felt pointless.

The fix was not better words. It was finding what each quantity **already is** in
the picture and drawing it:

- the sum is twice the midpoint of the roots, so the axis of symmetry is drawn as
  a dashed line that tracks it live
- the product is where the curve cuts the y-axis, so that crossing is marked with
  a dot carrying the value

Now the two formulas are just the names of two things the user is already
watching move. Do this everywhere: **find the visual referent, or cut the claim.**

## Rule 4 — deliver the payoff live, never as a later paragraph

The old QuadS2 promised "after, we'll show you how one number predicts this", and
then, once the exercise was over, printed the formula in a box. The payoff
arrived as reading material.

It now lives under the graph and recomputes while the user keeps dragging, so the
sign of Δ visibly flips at the exact frame the curve starts crossing. Same
information, but felt.

Pattern: once a concept has been earned, **pin it next to the thing it describes
and keep it live.** Do not print it once and move on.

## Rule 5 — one idea per beat, stacked, not one paragraph carrying four

A paragraph that contains a setup, a definition, a historical note and a
consequence is four beats wearing a trench coat. Split it: a short lead line, the
object at hero size, a card per consequence. Cards over commas.

Where a recap genuinely needs two sentences, it gets two sentences, not six.

## Rule 6 — colour carries meaning, and the same meaning every time

Within a slide, a colour means one thing. If `sand` marks the midpoint line in
the graph, the sum card is `sand` too. The user should be able to connect a
number to its picture by colour alone, without reading either label.

## Rule 7 — the coach says the smallest true thing

Simone: *"i messaggi del coach li devi migliorare, sono troppo lunghi e dicono
cose poi che all'utente non interessano, un coach deve dire solo le cose giuste,
non straparlare."*

A coach line is **one sentence**, occasionally two when the second is a real
pointer. No throat-clearing ("Alright, so now what we're going to do here is"),
no restating what is already on screen, no promises about later slides. If the
line would still be true and useful with its first half deleted, delete it.

Reaction lines after an answer stay short and specific to what the user just did.

## What NOT to do

- Do not delete content, mechanics, or teaching steps. This is a re-exposition
  pass, not a cull. Every concept that was taught is still taught.
- Do not rewrite a correct explanation into a vaguer shorter one. Compress
  narration and stage directions, not substance.
- Do not invent new mathematical claims while rephrasing. If you are unsure a
  restatement is exactly true, keep the original wording.
- Do not touch the protected code listed in `_PROPAGATION_STANDARD.md` and in the
  per-module notes you are given.
- Do not add an em-dash while rewriting. Simone's own rule: keep them only where
  genuinely right, otherwise use commas, colons, semicolons, periods, or
  parentheses.

## Worked reference

`QuadraticModule.jsx` is the reference implementation, as always. For this
standard specifically, read:

- `QuadS2` — the hero equation, the two word instruction, the pulsing handle, the
  vertex as the drag target, and the live Δ strip under the graph (Rules 1, 2, 4)
- `QuadS4` / `VietaPlayground` — the midpoint line and the y-axis dot as the
  visual referents for sum and product, plus the two colour matched readout cards
  (Rules 3, 6)

Those two slides are the bar. Bring every slide in your assigned modules to it.
