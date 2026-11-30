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

## Rule 8 — say it once, and let the screen say it where it can

Added 2026-11-24, after Simone quoted a whole panel back (QuadS2, the
discriminant) with:

> "e troppo, nessuno lo legge e poi dirai tante cose inutili, voglio che tu
> organizzi le cose e le spieghi in modo migliore e piu breve, meglio farle
> vivere le cose che descriverle, e questo vale per ogni chapter e ogni slide,
> non solo qui"

Length is almost never written in one place. It accumulates, because each piece
was added on its own and each one was defensible:

1. **The same fact told by three components in a row.** On that slide the live
   reading box said "below the axis, so the curve crosses it twice", a tick box
   under it said "Correct: two crossings. The curve dipped below the axis", and
   Pi said it a third time in his bubble. Each was written by somebody solving a
   real problem. Together they are a wall. RULE: after an answer, ONE
   confirmation. If a live readout is already on screen saying it, the
   confirmation box is the one that goes.
2. **A paragraph that re-tells what the reader just did with their hands.** The
   reader dragged the vertex; they do not need a paragraph opening "Everything
   you read off that picture was one thing". Name the reading in three words and
   move to the thing they do not know yet.
3. **Two structures carrying one set of facts.** Three sign cards (Δ > 0 / two
   roots) with three worked cases under them (c=0 → Δ = 9 / crosses twice) is
   six boxes for three facts. Merge: one card per case, carrying the rule and
   its instance together.
4. **A closing line that argues for the idea after it has been shown.** "which
   is the difference between a wasted page of algebra and none" is a sales
   pitch at the end of a demonstration that already made the point.

The measurement for this is the ARRIVAL HEIGHT at 390px, which is what the
reader is handed before touching anything: `/home/claude/ux/heights.mjs` walks
every slide of every chapter and ranks them. Median is about 3100px. Anything
past 5000 is a slide to read by hand; it is not automatically wrong, but it is
where the four shapes above are hiding.

What this rule is NOT: a licence to cut teaching. The substance stays, and the
"What NOT to do" list below still governs. What goes is the second and third
telling of the same thing, and prose that describes what the screen is already
showing.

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

---

## The density standard (2026-11-27), and the number that decides it

Simone, reading Combinatorics after everything above had already been done:

> "c'è un accozzaglia di scritte, e il problema è che sono tutte attaccate
> l'una all'altra, non c'è un percorso lineare per procedere a leggere e
> comprendere, sono solo tantissime informazioni condensate in una slide e tu
> devi memorizzarle tutte, ma è sbagliatissimo, perchè invece di soffermarsi
> su una cosa alla volta e comprenderla portandola fino in fondo... come ti ho
> fatto vedere per esempio in quadratics o inequalities, lì c'è un percorso
> verso la conoscenza e comprensione, qui no, solo un'accozzaglia di roba,
> troppa."

He names the two chapters that are right, so the standard is not a matter of
taste any more: it is whatever those chapters measure, and `ux/density.mjs`
measures it. Per slide, at 430px, on arrival:

```
chapter                 med chars   med panels   med height
quadratic-equations           680            1        1880     <- the model
quadratic-inequalities       1040            1        2959     <- the model
function-analysis             797            1        1932
logarithms                    902            1        2452
...
combinatorics                2400            7        3984     <- the complaint
probability                  1258            8        2742
analytic-geometry-3d         1759            7        3758
limits                       2957            1        5070
```

**The rule, in three numbers.** A slide arrives with at most **1,700
characters**, at most **14 framed boxes**, and under **3,800px** of height.
Those are the WORST slides of the two chapters Simone holds up as right, not
their medians: the point is that nothing in those chapters goes past them.
Their medians, 680 to 1,040 characters, are what to aim at.

A framed box is anything with its own border or its own fill that holds text,
counted all the way down. The first version of this measurement counted only
the outermost of each nest and was measuring the wrong thing entirely:
Quadratics wraps a whole slide in one card and scored 1, while Combinatorics,
which frames its sections separately, scored 7 for the same amount of
material. Counted properly the two read 11 and 37.

**The rule, in one sentence.** ONE SLIDE, ONE IDEA, CARRIED TO THE END. If a
slide teaches two things, it is two slides. Splitting is not deleting: nothing
is cut, the second idea gets its own screen and its own ending, and the reader
gets to finish the first one before the second one starts.

**Two things that follow from it.**

- *A gate comes before what it gates.* The repetition slide had its 2ⁿ
  argument sitting between the keypad and the note that said the keypad still
  had to be played. A reader cannot follow a path whose signpost is behind
  them.
- *A revealed explanation must not move the page.* `index.css` used to set
  `overflow-anchor: none` on html and body, which switched off the browser's
  own compensation when content is inserted above the viewport. That is
  exactly what these slides do all day. It is back on, and `ux/jump.mjs`
  measures it: it taps everything on every slide and reports any tapped
  element that then moved on the page.

**How to work on a chapter.** Run `node ux/density.mjs SLUGS=<slug>` first and
write the numbers down. Split the slides that are over, by idea and never by
length. Run it again. A chapter is done when its median is inside the three
numbers above and `ux/jump.mjs` reports nothing for it.

**And run `node ux/allslides.mjs SLUGS=<slug>` after every single split.**
A moved block almost always uses something the parent declared, a ref, a
tally, a piece of state, and a missing identifier inside JSX is a RUNTIME
fault: the build compiles it, scopecheck passes it, and the chapter refuses
to open. Measured twice in one afternoon, once on a component the deck
referenced and the file never defined, and once on a figure whose `figRef`
stayed behind. allslides loads every slide and reports page errors, so it is
the only thing in the toolchain that sees either of them.

`ux/split.py` does the four edits and, before it writes anything, prints
every identifier the block uses that the parent declares. It refuses to
invent the declarations: pass them with `--decl`.

**Worked example, the chapter this standard was written against.** Limits was
the heaviest in the app: 2,957 characters, 27 boxes and 5,070px per slide,
against Quadratics at 680, 7 and 1,880. Five splits, by idea and with nothing
cut:

```
                        before            after
median characters        2,957            1,627
median boxes                27               14
median height            5,070px          3,005px
longest slide            3,688            2,478
slides                       9               15
```

The five: Zeno left the limit slide, the four ways continuity breaks left the
definition of continuity, the worked example left L'Hôpital, the derivative
primer left it too, and the growth ladder left limits-at-infinity. Every one
of them is a thing the reader LOOKS at or DOES, taken off a screen that was
already asking them to understand something else.

---

## The pass that cleared the height alarm (2026-11-27, pre-publication)

`ux/allslides.mjs` raises **TALL** on any slide arriving past 4,800px. Before
this pass, 28 of 196 slides were over it, the worst at 6,713px. After it:
**231 slides walked, one TALL left**, and that one is Olympiad 5, which is
not touched by Simone's standing rule.

Twenty-seven splits across thirteen chapters. The medians that moved most:

```
chapter               chars           boxes          height
limits             2,957 → 1,503   27 → 14   5,070px → 2,794px
number-theory      2,427 → 1,323   20 → 11   4,816px → 2,885px
combinatorics      2,400 → 1,754   17 → 12   3,984px → 3,240px
financial-math     2,227 → 1,587   15 →  9   3,926px → 2,547px
systems            1,944 → 1,396   16 → 13   4,166px → 3,180px
parametric         2,021 → 1,689   21 → 18   3,848px → 3,231px
euclidean          1,491 → 1,195   15 → 10   3,349px → 2,549px
```

Slides over the aspirational budget: 100 of 232, down from 100 of 196.

### THE PROBE THAT SHOULD BE RUN FIRST, EVERY TIME: `ux/blocks.mjs`

Two of the first splits in this pass bought **nothing**, because the block
that came out was behind a gate and therefore was never on screen when
allslides measured the slide. allslides measures the state a reader ARRIVES
in, so the block to cut is the tallest block that is VISIBLE on arrival, and
that is a measurement, not a reading of the source.

```
SLUG=euclidean-geometry AT=6 node blocks.mjs      # top-level blocks, with heights
SLUG=euclidean-geometry AT=6 PICK=0 node blocks.mjs   # descend into the tallest
SLUG=euclidean-geometry AT=6 PICK=0,0 node blocks.mjs # and again
```

It prints each block's height, character count, controls and first words. The
2,027px proof card inside a 4,989px slide is invisible in the source and
obvious here.

### What goes wrong in a split, in the order it goes wrong

1. **A dependency left behind.** The new component references a `const` the
   parent declared and nothing says so: the build, scopecheck and rendercheck
   all pass and the chapter refuses to open. Five of the twenty-seven did
   this (`guessLocked`, `ruleName`, `dragPick`, `ok`, `SlideEyebrow` in a
   module that never imported it). **allslides on that chapter is the only
   thing that sees it.** `ux/cut.py` prints every identifier the block needs
   from the parent before it writes anything, and refuses to guess them.
2. **A comment cut in half.** Choosing a start line inside a `{/* ... */}`
   leaves an opener with no closer in the parent and a closer with no opener
   in the child. Pick the line of the opening `{/*`, not the first line of
   JSX.
3. **A wrapper left unbalanced.** Cutting from inside a `<motion.div>` leaves
   the parent a tag short, which esbuild catches, and leaves the child one
   long, which it also catches. Run esbuild after every cut, before anything
   else.
4. **The finale moved.** When the block taken out is the end of the last
   slide, the new component inherits `onGoToPractice` and the old one gets an
   ordinary way on. Check the deck line, not just the component.
5. **A way-on label that now lies.** The label on the parent's `<Next>`
   described where the cut block went, not where the reader now goes.

### The order, every single time

```
python3 ux/cut.py FILE --start N --end M --name X --before "function Y(" --dry
python3 ux/cut.py ...            # with --decl from what --dry printed
# add the new component to the chapter's deck BY HAND
npx esbuild --loader:.jsx=jsx --outfile=/dev/null THEMODULE.jsx
node tools/scopecheck.js && node tools/rendercheck.js && npm run build
SLUGS=<slug> node ux/allslides.mjs      # the only check that sees a runtime fault
```

---

## The order pass (2026-11-27, after the splits)

Simone, with the density work done: *"fai un altro check su tutto il progetto
per ogni singola cosa, ordine, come sono poste, precisamente tutto con
precisione e attenzione, come piace a me, c'è tanto lavoro da fare anche qui,
soprattutto dentro le slides."*

Twenty-seven splits moved blocks between slides and left five classes of
damage behind, none of which the build, scopecheck, rendercheck or allslides
can see, because every one of them is about where a thing SITS rather than
whether it runs.

### 1. A slide with no way out

`NT_S6` had its `<Next>` cut out of it along with the Bézout block. A reader
who reached it could not go on. It compiled, it rendered, it passed every
probe in the project, and `ux/escape.mjs` found it by pressing.

**The check that is reliable is in the source**, not in a browser:
`ux/deadgate.py` reports a mounted slide with no `<Next>` and no practice
door, which is a fact about the file. `escape.mjs` presses its way through
every slide and is a READING AID ONLY: measured on quadratic-equations, the
chapter this project holds up as its model, five of eight slides come back
STUCK and none of them is. They want a drag, or steps in one order. A STUCK
line is a prompt to look.

### 2. A way-on label describing where the BLOCK went

The parent keeps the label it had, and the label now names the slide that
left. Twenty-three of them were stale after one pass. `ux/chain.mjs` reads
every label out of the SOURCE (most are gated and never on screen, and the
in-slide steps end in the same arrow, so the page cannot be asked), reads
what the next slide OPENS with out of the browser, and prints the pairs
worth reading. Its MISS flag is a word test: a label can keep its promise in
other words, so sixteen of them are correct and are left alone.

### 3. Two slides wearing the same name

The eyebrow and the headline get copied rather than divided, and a chapter
ends up with two consecutive slides reading "Volatility & Risk / Average
return alone tells you almost nothing". `ux/heads.mjs` prints what all 232
slides are called and flags NO EYEBROW, NO HEADING and TWIN.

### 4. A slide with no name at all

The other half of the same mistake: the heading leaves with the block and
the slide opens on its first card. Two were live, and the one in Limits had
no title anywhere on it.

### 5. A slide that ends twice, or ends in the middle

`Lim_S5` printed its badge and its way on, then printed the same badge and
a DIFFERENT way on directly underneath: two doors to one place, promising
two different things. `Lim_S7` offered a way on with a third of the slide
still underneath it, so a reader who took it never met the part that lets
them drive the move. Both are found by counting: a mounted slide with two
different `<Next>` labels, or the same `<LevelBadge>` twice.

### And one that was not a split

`ux/echo.mjs` compares every adjacent pair of slides for a repeated
sentence, which is what a copied coach beat looks like. Two were live after
the pass; the sweep is clean now at 210 pairs.

### The order to run them in

```
python3 ux/deadgate.py          # no way out, dead gates, dead state
node ux/heads.mjs               # every slide's name, twins, missing ones
node ux/chain.mjs               # every way-on label against what it opens
node ux/echo.mjs                # the same sentence on two slides in a row
node ux/allslides.mjs           # errors, tiny text, missing alt, height
```

## The order INSIDE one slide

The pass above asks whether the chapter is in order. This one asks whether
each slide is: whether its parts are where a reader meets them in the order
the slide needs them met. Four more classes, each with a check, and all four
compile, render and pass everything above.

### 6. A reveal that opens ABOVE the control that opened it

Source order is page order. So in a slide that unfolds a block at a time,
the gate numbers must only ever rise as you read down the component. In
`Deriv_S1` they did not: the two closing cards, "What you just did" and
"What it was worth", were gated on phase 3 and stood ABOVE the `CallIt`
whose commit REACHES phase 3. Pressing it opened a two-card panel above the
thing just pressed, pushed it and the question after it down the page, and
printed the conclusion of the slide before the definition it concludes.

`ux/reveals.py` reads every mounted component and reports a gate whose
numbers go down the page. Three shapes read as gates and are not, and all
three were in its first run:

- `{x>=2 ? a : b}` is a slot that SWAPS content. Nothing moves.
- `{x>=100 && x<400 && …}` is a BAND. Three bands in a row are one slot
  whose text changes as a count climbs, in any order on the page.
- anything inside `<svg>` is PAINT order, not page order. A marker gated at
  stage 4 drawn before one gated at stage 1 is a z-index.
- and `{x>=0 && …}` gates nothing at all: every counter here starts at 0.

### 7. Content under the way on

`ux/order.mjs` measures it in the browser: it takes the lowest
`[data-kaus-next]` and the lowest leaf with text or a figure, and reports
the pixels between them. **Every module's `<Next>` renders
`data-kaus-next`**, which is what makes this a measurement: the in-slide
steps end in the same arrow and carry nothing, so the attribute separates
them exactly. (chain.mjs's header says a probe cannot tell a way-on from a
step. It can, this way; chain reads the source for a different reason, that
most way-ons are gated and never on screen on arrival.)

It is honest about its reach: the way on is gated on most slides, and on 110
of 232 no amount of clicking by a probe makes one appear. So the same
question is also asked of the source, where there are no gaps:
`ux/endslast.py` counts the elements rendered AFTER the last `<Next>`. A
negated gate is the other state and not content underneath (`QuadS4` closes
with `{!played && …}` while the way on lives in `{played && …}`), and that
is the only exception. It found `Fn_S4`, whose line saying what the two
sends are for was rendered after the block carrying the way on: a reader who
had done the work met the way on and then one more sentence below it. It
sits with the tester it is about now.

### 8. A sentence pointing at a slide that is no longer there

A split moves a block, and every sentence elsewhere that said "a moment
ago", "the slide before", "on the next slide" now points at the wrong
distance. `ux/backref.py` prints every cross-slide reference with the
slide's position in the deck, and the reader checks it. Sixty-seven in the
app: `Deriv_S2` promised the cost of fractional exponents was "paid for on
the next slide, in three lines, as soon as the chain rule is on the table",
and the split that made `Deriv_S2B` put the chain rule two slides on. The
distance claim is gone; the landmark does the work.

The pattern list matters more than the script. Started with "before you" and
"the one before" in it, the report was 209 lines of which nine were about
another slide at all: "before you count" and "each term is the one before
it" are about the maths on this screen.

### 9. A control wearing the way on's clothes

`Log_S1` carried `<Next dark={dark} onClick={()=>setPhase(1)}/>` with no
label, so it rendered the chapter's way-on badge reading "Continue →" in the
place the way on sits, and took the reader to the rest of the same slide.
`ux/lastdoor.py` reports every `<Next>` whose onClick is not the deck's own
`next`, and the practice door's position: a non-last slide that calls
`onGoToPractice`, or a last slide with neither a door nor a `<Next>`. Two
endings are both right, and a check that knows only one of them accused ten
chapters: Limits and Systems put a practice button on the last slide, and
the rest end on `<Next onClick={next}>`, which Module.jsx turns into
`onComplete`. Also: the prop is not the door. Every slide of those two
chapters destructures `onGoToPractice` whether it uses it or not.

### 10. The badge over the question

`<LevelBadge>` states the rule the slide established, so it belongs under
the question, not over it. `ux/badgefirst.py` reports any badge that appears
before a question component in the same slide. Zero, across the app: this
one is a confirmation rather than a repair.

### A warning about the scripts themselves, which cost an hour

All of these strip comments before reading the source, and the obvious way
to do it is wrong twice over. Replacing a block comment with a single space
JOINS the lines around it, and then every line number the script prints is
off by the comment's length: `reveals.py` pointed at four lines that had no
gate on them. Replacing it with newlines instead pushes whatever followed
`*/` on that line onto a line of its own, and a `}` that lands there alone
ENDS THE COMPONENT EARLY, which silently emptied the whole report and made
the script look like a clean pass. Blank each comment character to a space
and leave every newline where it is.

### The order to run them in

```
python3 ux/reveals.py           # reveals that open above their own control
python3 ux/endslast.py          # content after the way on, from the source
python3 ux/lastdoor.py          # the practice door, and every Next handler
python3 ux/backref.py           # every sentence pointing at another slide
python3 ux/badgefirst.py        # a rule printed over the question it answers
node    ux/order.mjs            # the same geometry, measured on the page
```
