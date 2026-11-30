# Teaching standard (Round 19, 2026-09-17)

Third standard document for this project, and the most important one.

- `_PROPAGATION_STANDARD.md` covers **interaction mechanics** (what a question
  does, what a playground may not do, what must never be removed).
- `_SLIDE_CRAFT_STANDARD.md` (Round 18) covers **how a slide reads**: kill
  instruction prose, hero sizing, show don't assert, live payoffs, one idea per
  beat, colour discipline, one-sentence coach lines.
- **This one covers what the slide actually TEACHES, and how every piece of text
  on it behaves.** Round 18 fixed the exposition. Simone's verdict after it was
  that the exposition improved but the *substance* thinned out, and the text is
  still flat. That is what this document is for.

Read his words first. Everything below is an answer to them.

> "mi sembra quasi che tu non stia cercando veramente di insegnare agli utenti
> la matematica, non spieghi i concetti veramente importanti, le formule
> essenziali, o meglio solo alcune, o magari non gli dai il peso che meritano e
> non spieghi tutto ciò che si può fare con quelle... spieghi solo le cose più
> carine nel modo più carino possibile... ora si sono persi un pò i contenuti,
> quelle spiegazioni matematiche di alto livello che invece c'erano prima."

And, separately, about the text itself:

> "non mi piace proprio che il testo sia così sciapo, tutto uguale, non si deve
> stare a leggere righe di testo tutto uguale, ma il testo deve essere
> differenziato, diversificato, divertito, devi evidenziare le parti importanti
> con colori, ingrandire il testo, renderlo in grassetto... ogni singolo testo
> deve avere alti e bassi, entusiasmare ed interessare mentre si legge."

Important nuance, because it is easy to overcorrect: he is NOT asking to go back
to the old style. He explicitly says the old one was worse.

> "io prima ti avevo corretto perchè tu spiegavi quelle cose ma in maniera
> sbagliata e noiosa, con step, tabelle, memorizzazioni, esercizi noiosi a step
> e solo applicare formule, invece al contrario questo nuovo modo di approccio
> che abbiamo trovato mi piace molto di più, solo che ora si sono persi i
> contenuti."

So: keep the discovery-first, play-first approach. Put the mathematics back
INTO it. Depth and delight are not a trade-off here, and any slide that reads
as if they were has been built wrong.

---

## PART 1 — SUBSTANCE

### Rule 1. Every slide must name its load-bearing idea, and give it weight

For each slide, answer: **what would a strong student write in their notes after
this slide?** If the honest answer is "nothing, it was a nice animation", the
slide is decoration and must be fixed.

The load-bearing idea is usually a formula, a criterion, a definition, or a
technique. It gets:
- a hero treatment (2.2-2.6rem, its own card or band, never buried mid-sentence);
- a plain statement of what it MEANS, not a restatement of its symbols;
- at least one line on **when you reach for it** and what it buys you.

A formula that appears only as the answer to an exercise has not been taught.

### Rule 2. Teach the technique that actually solves the exercise

Simone's example, and the reason this rule exists: a quadratic-inequality
question asked the user to decide where `x² − x − 6 > 0`, and the module had
never taught the rule that makes that answerable without re-deriving everything
(the relation between the sign of the leading coefficient, the direction of the
inequality, and whether the solution lies inside or outside the roots).

> "non ricordo che tu lo avevi fatto, anche se mi chiedo perchè, dovresti
> insegnarlo chiaramente, i segni concordi e discordi."

**Hard rule: a question may not require a rule the module has not taught on
screen.** When auditing a slide, look at every question it asks and trace each
one back to the slide (or an earlier one) that teaches what it needs. If the
chain breaks, either teach the missing piece properly or change the question.

### Rule 3. Go past the school-book layer

> "anche nella maniera un pò meno ortodossa e che non ti spiegano sui libri di
> scuola, ma con ingegno, curiosità e dedizione."

Where there is a shortcut, a reframing, a way of seeing it that makes the result
obvious rather than memorised, that is the thing worth teaching. Concretely:
prefer the argument that makes the formula inevitable over the statement of the
formula; show what the object is *for*; show the case that breaks a naive
reading. One genuinely clever observation is worth more than three paragraphs of
correct but inert prose.

### Rule 4. A playground must be taught, not just provided

Every interactive element states, in one short line each: what it lets you
change, what to watch while you change it, and what it proves. If a playground
cannot answer the third one, it is a toy and either earns a real point or goes.

"Play with the graph and discover something" is exactly the failure this rule
exists to kill.

---

## PART 2 — TEXT CRAFT

### Rule 5. Never more than four lines of flat text. No exceptions.

> "non voglio più vedere più di 4 righe di testo nei moduli che siano presentate
> in modo standard e noioso, perchè qualsiasi concetto potresti spiegarlo molto
> meglio e in modo più interessante di così."

Past four lines, restructure. The tools, in order of preference:
1. **Cards with real borders** for ideas that are parallel or contrasted. Two
   contrasted things become two bordered cards side by side, each with its own
   colour, never one paragraph containing "whereas".
2. **A hero line** for the single sentence that carries the point, with the
   supporting detail demoted under it.
3. **Chips / rows** for a list of consequences.
4. **A drawn referent** (Round 18 rule 3) when the claim is visual.

### Rule 6. Inside any surviving paragraph, text must have relief

Flat text is banned even when short. Every block gets a deliberate hierarchy:
- the load-bearing words in the slide's accent colour AND heavier weight;
- the quantity or symbol being discussed in the colour it wears in the graphic
  above (Round 18 rule 6);
- the rest at normal weight, quieter colour (`pal.ink2`);
- a size step between the sentence that matters and the sentence that supports it.

The bar Simone named himself is the Home intro and the "Why I built this"
section: read those, that is the texture to reproduce. A reader skimming should
be able to get the point from the highlighted fragments alone.

### Rule 7. Explanation panels get internal structure

> "ok, ma devi organizzare molto meglio la spiegazione, dovresti evidenziare le
> parti più importanti, suddividere la spiegazione in parti più chiare e
> precise."

The post-answer explanation is not one paragraph. It has up to three zones,
visually distinct, in this order:
1. **What is true here** — the computed values, the substitution, the concrete
   numbers. Monospace, tinted (the `.mcq-explain strong` pill from Round 16
   already does this automatically for marked-up values).
2. **Why** — the reasoning in prose, with the load-bearing clause highlighted.
3. **What to keep** — one short line, visually set apart (a tinted strip, a
   left border), stating the generalisable takeaway.

Not every explanation needs all three, but no explanation may be a wall.

### Rule 8. The hint reveal must be worth opening

The button was fixed in Round 18. The revealed content was not:

> "la spiegazione e presentazione dell'indizio dopo aver cliccato il tasto è
> ancora troppo piccola, poco animata e carina, molto noiosa e blanda."

The revealed hint gets: body text at 1.15rem minimum, the key term highlighted
in the accent colour, a staggered entrance rather than a plain fade, and, where
the hint names a formula or a rule, that fragment set apart on its own line
rather than inline in a sentence.

### Rule 9. Question text gets the same treatment as everything else

Round 18 enlarged question prompts but did not improve them.

> "il testo delle domande non lo hai cambiato di una virgola, ne migliorato, lo
> hai solo ingrandito."

A prompt must highlight what it is actually asking and the values it gives you:
the given expression in its own colour and weight, the asked-for quantity
emphasised, any constraint set apart. A prompt longer than two lines gets
restructured like any other text.

### Rule 10. No stage directions dressed as labels

> "è stupido e brutto specificare in ogni domanda No graph this time."

`topic` labels like "No graph this time", "No dragging this time", "Just the
numbers" describe the absence of a tool. Replace them with what the question is
ABOUT ("Reading a, b, c", "Sign of the discriminant"), or drop the label.

---

## PART 3 — THE COACH

### Rule 11. The coach teaches; it does not cheer

> "ritengo siano alla lunga troppo ripetitive e fastidiose, un paio di volte a
> modulo ci possono stare, per il resto cerca di far intervenire il coach e
> fargli dire cose più utili e importanti, piuttosto che solo incoraggiamenti
> futili e frasi prive di significato."

The line Pi says as a question opens should usually carry something the user can
USE on that specific question:
- the rule that applies, in one clause ("opens up, so positive outside the roots");
- the trap ("the minus sign belongs to b, not to the x");
- what to look at ("read the sign of a first, everything follows from it");
- a callback to the thing they just did with their hands.

Generic encouragement ("Let's find out what you've really got") is allowed at
most a couple of times per module, and never twice in a row. Write these per
question, not per module: a shared pool of generic lines is exactly what this
rule forbids.

### Rule 12. Pi must be visible where Pi speaks

The challenge-header Coach was rendering at 40px beside a 380px bubble, which
reads as absent. It is 78px now. When adding a Coach anywhere, check it has real
presence relative to what sits next to it.

---

## What NOT to do

- Do not delete content to satisfy rule 5. Restructure it. A concept that took a
  paragraph becomes two cards, it does not become one sentence that says less.
- Do not add mathematical claims you have not checked. Where a restatement might
  change what is true, keep the original wording and restructure around it.
- Do not reintroduce the old failure mode: step-by-step tables, "memorise this",
  drills that are pure formula application. Depth means the idea behind the
  technique, not more procedure.
- Do not regress Round 16 or Round 18 work (the CHALLENGE banner, `autoSpeak={false}`
  on the challenge intro Coach, `.mcq-explain`, the `visited` persistent render,
  enlarged titles, hero equations, action pills, drawn referents).
- No em-dashes in any new user-facing text.

## The audit question, per slide

Before you touch a slide, write down the answers. If any is weak, that is your
work item:

1. What is the ONE thing this slide teaches?
2. What on screen makes the user FEEL it? (Round 18)
3. What would a strong student write in their notes afterwards?
4. Does every question on this slide only need things already taught on screen?
5. Is there any block of more than four flat, uniform lines?
6. Does Pi say anything on this slide that a user would actually use?

---

## Rules 5 and 6, measured (2026-11-19)

Rules 5 and 6 were written as judgements and were never counted, so they drifted
back. They are now measurable. A probe (`flat.mjs`, run against the dev server at
390px) walks every slide of every chapter, finds each element whose own children
are inline, that is, real running prose rather than a layout box, counts its
RENDERED lines as height divided by line-height, and asks whether anything inside
it carries relief: a child with a different colour, weight, family or size. A
block over four lines with no relief anywhere in it is a violation. Blocks that
are the body of a bordered or tinted card are not counted, because the card is
the structure rule 5 asks for.

The sweep found 70 of them across the twenty-two chapters. Probability and
Combinatorics carried a dozen each, and the Limits chapter had one at the top of
every single slide: the thread box, five to eight lines, set in one ink at one
weight. All of them are closed. The fix is never to cut the prose, which rule 5
explicitly forbids: it is one phrase per block in the accent, at weight 800, the
clause a reader skimming should come away with. Where a block was genuinely two
ideas, it became two blocks or a pair of cards, which is what happened to the
bijective paragraph in Function Analysis and to the f-inverse notation trap under
it.

**Two blocks are left on purpose, and should stay.** Both are question prompts:
the four-tile ordering question in Combinatorics and the handshake claim in
Olympiad. A prompt is the one place relief is not free, because emphasising a
phrase inside a question tells the reader which phrase the answer turns on. Rule
9 asks prompts to highlight what they are ASKING for and the values they GIVE,
which both of these already do; it does not ask them to underline the reasoning.

While that sweep ran, a structural bug turned up in the same place: all eight
thread boxes in `LimitsModule.jsx` were nested INSIDE the hero headline div
rather than following it, because the closing tag sat after the thread instead
of before it. Each one therefore inherited the headline's `letterSpacing:
-0.015em`, and read tighter than the identical box in every other chapter. The
lesson is the one `_REACHABILITY_STANDARD` already states in another form: a
block that looks right in the source can still be in the wrong place in the
tree, and only the mount says which.

---

## Rule 13. Answer the question the reader is actually holding (2026-11-20)

Simone, looking at the end of the first Quadratics slide, where `ax² + bx + c = 0`
arrived and the next sentence explained what the phrase "quadratic equation"
means:

> "dopo l'equazione gli puoi dire, ti starai chiedendo cosa sono queste tre
> lettere insieme ad x, ecco, sono dei parametri, identificano una parabola in
> particolare rispetto ad un'altra, andiamo a vedere cosa fa ciascuno dei tre.
> [...] metterti nei panni dell'utente e farlo sentire compreso, e rendere più
> logiche e interessanti le spiegazioni che invece di essere solo nozioni
> iniziano a diventare ragionamenti divertenti e frutto di curiosità."

The sentence that was there was true. It answered a question nobody was asking.
A reader who has just followed a thrown stone and two numbers and is now looking
at three new letters is thinking one thing: **where did a, b and c come from,
and why are they letters if they are not what I am looking for?**

So: when a new object arrives, write down the question the reader is holding at
that exact moment, and answer that one. Not what the thing is called, not what
the symbols say. Three tests for whether a block is doing this:

1. Could the reader have written this sentence themselves before reading it? If
   yes, it is spending a line on something they already have. A complaint about
   school is the commonest version.
2. Does it name the unease? "If that sounds invented", "if your hand went to
   subtract", "and yes, you have seen those brackets before". Naming it is what
   makes the answer land, and it is most of what "farlo sentire compreso" means.
3. Does it say which part is genuinely arbitrary? A reader who suspects the
   whole thing of being arbitrary is disarmed by being shown the one piece that
   actually is. The right-hand rule is the clearest case in the project.

### What the sweep found, and the lens that found it

Four lenses were run over all 22 chapters and most of what they flagged was
already right: naming happens after building, hero formulas carry their
derivations, notation gets glossed where it is first written. The lens that
found the real gaps counts how often a chapter speaks to the reader's own
experience ("nobody ever tells you that", "it took me a fortnight", "feels like
cheating"). Integrals, Financial Math and Trigonometry score highest and read
best. Seven chapters scored zero, and reading those is where the work was.

Eight places were fixed, each at a point where a reader genuinely stalls:

| Where | The question that was going unanswered |
|---|---|
| Quadratics, slide 1 | what are a, b and c, if x is the one I am looking for |
| Derivatives, the notation card | is dy/dx a fraction, and do the d's cancel |
| Trigonometry, radians | why would anyone measure an angle this way |
| Inequalities, interval notation | why is (−2, 3) written exactly like the point (−2, 3) |
| Combinatorics, 60 ÷ 6 | why divide, when removing duplicates sounds like subtracting |
| Number Theory, the FTA | why is 1 thrown out of the primes, other than to suit somebody |
| Geometry 3D, the cross product | why would a product point at right angles to both inputs |
| Geometry 3D, the right-hand rule | why is a piece of mathematics settled with my hand |

The last two are a pair on purpose: the first says the perpendicular direction
is forced, the second says which single thing on the slide is a convention. A
reader told plainly that one step is arbitrary trusts the rest of the slide more,
not less.

### The second pass: the fourteen chapters read line by line (2026-11-20)

The table above came out of four automated lenses plus a read of the chapters
they flagged. That left most of the project judged by a density metric rather
than read, so every remaining chapter was then read end to end as a reader
reads it, with one question held open the whole way: **at this exact point,
what is the reader holding that nothing on the page answers?**

The method, which is the part worth keeping:

1. Dump the chapter as a reader meets it (`ux/dumpch.mjs`, then `dedupe.py` to
   drop the lines each slide inherits from the one before it). Read that, not
   the source. The source hides what arrives together on a screen.
2. Walk the dump looking only for places where the page creates a question and
   then moves on. Three kinds turned up again and again:
   - **a symbol that collides with one the reader already owns** (f(3) reads as
     multiplication, (−2, 3) is both an interval and a point, (4, 3) is both a
     point and a vector, the arrow in x → ∞ is not the arrow in x → 2);
   - **a name that looks arbitrary or hostile** (why −1 for an inverse, why ε
     and δ, why *imaginary*, why *geometric* mean, which base a bare log has);
   - **the project contradicting itself across chapters**, which is the worst
     kind, because a careful reader concludes that one of the two slides was
     lying to them.
3. Fix the point, not the chapter. Nine of the fifteen are one paragraph.

What the second pass found, in reading order:

| Chapter | The question that was going unanswered |
|---|---|
| Systems | what does it mean to multiply a grid by a column |
| Polynomials | three roots or three crossings, and where a missing one goes |
| Functions | f(3) is not f times 3, and nobody warns you |
| Functions | why the mark for an inverse is a −1 of all things |
| Sequences | so is 0.999… equal to 1, or does it never arrive |
| Limits | what is x walking towards in x → ∞, if infinity is not a place |
| Limits | why those two Greek letters |
| Logarithms | what base does a bare log have (and the world disagrees) |
| Probability | slide one said not a feeling, so why is this one a belief |
| Complex | if they are useful, why are they called imaginary |
| Integrals | du = 2x dx is the move Derivatives forbade |
| Geometry 2D | if a point and a vector are both (4, 3), how do I tell |
| Euclidean | ≅ and ~ are two squiggles to keep apart, or are they |
| Parametric | the dt cancelled, and Derivatives said it could not |
| Olympiad | there is no geometry in a square root, so why *geometric* |

### The three that were contradictions, and the rule they share

Derivatives states plainly that dy/dx is not a fraction and that the d's do not
cancel. Integrals then splits du/dx = 2x into du = 2x dx, and Parametric
cancels dt top and bottom. Proofs says nothing is taken on faith, two lines
under a definition that starts from axioms accepted without proof. Probability
says a probability is a count and not a feeling, and four slides later calls
the same number a belief.

Every one of those is a real tension that a reader can see, and in every case
the resolution is more interesting than either half. The rule that came out of
it: **when two slides of this project appear to disagree, the reader is right
and the fix is never to soften one of them.** Say what each one is actually
claiming, name the thing that reconciles them (a theorem, a conditional, a
count), and the pair ends up teaching more than either did alone.

### The third pass: the seven chapters the first pass only sampled (2026-11-20)

The first round fixed the eight points the density lens had pointed at, in
seven chapters, without reading those chapters the way the second pass read
the other fifteen. So all seven were then read end to end with the same
method, and every one of them still had something. Which is the lesson: a
chapter that already does the move somewhere is not a chapter that does it
everywhere, and only reading finds the difference.

| Chapter | The question that was going unanswered |
|---|---|
| Quadratics | why is there a square in it at all |
| Inequalities | where is the rule school taught me, the one about flipping the sign |
| Derivatives | the headcount only covers whole n, so why does n = 1/2 hold |
| Trigonometry | what does the word *sine* mean, if *cosine* means something |
| Trigonometry | tan, sec, cot and csc arrive in two lines, undefined |
| Combinatorics | what is the stacked bracket everyone else writes for C(n,k) |
| Number Theory | why is φ(n) equal to (p−1)(q−1) |
| Geometry 3D | where do the six products in a × b come from |

Four of those are worth naming as a class of their own, because they are not
gaps in the reasoning. They are **notation the project uses privately**. Kaus
writes C(n,k), says sine without ever glossing it, prints tan²θ + 1 = sec²θ
with four undefined names in it, and hands over φ(n) as a formula. Each one is
locally clear and leaves a reader who closes the tab and opens a textbook
unable to recognise what they just learned. The rule: **a name the rest of the
world writes differently has to be shown in both costumes, once, where the
object is acquired.**

### Two fixes that were measured rather than read

Quadratics slide 1 was the longest unbroken read in the chapter: 2652px of
3340, with the throw as the only thing to touch, and the first round had
lengthened it. The question "why is there a square in it" was going to make
that worse as prose, so it went in as a call instead, placed where the reader
has just watched the stone fall rather than where the x² is named. The reader
answers from what they saw, the fall comes out as 1, 4, 9, 16, and the x² two
beats later lands as something they were expecting. 2652 → 1839px, and the
equation's caption now collects the debt in one clause.

Derivatives had flagged its own unease and left it: "n = 1/2 turns up, and
n = −3, where there are no copies to count and the formula holds anyway. That
part took me a good deal longer to accept than the rule did." Naming an unease
and never answering it leaves the reader exactly where the author was. The
answer needs eˣ, ln x and the chain rule, which arrive two slides later, so
the power rule slide now says the debt is paid in three lines shortly, and the
rules slide pays it: xⁿ = e^(n ln x), differentiate, tidy, done, with nothing
counted anywhere. **A debt the project names out loud has to be collected
somewhere, even if it cannot be collected where it is incurred.**

---

## The repair layer, and a probe that was lying (2026-11-20)

Every misconception in `beliefs/bN.js` carries `fix: {mod, slide, what}`: the
chapter, the route index, and a sentence naming what the reader will find when
they get there. `ux/fixdest.mjs` opens each destination and looks for the words
of `fix.what`. It had a flaw that made its output worth less than it looked:
**it clicked the slide's way on**, which is labelled with whatever the NEXT
slide is about, and then searched that slide instead. The text filter could
never catch it, because a way on reads "Where does the product land? →". It is
caught by the attribute the app stamps on it, `data-kaus-next`, and a route
check now puts the probe back if anything else navigates.

With the probe honest, chapter 13 gave up two beliefs about the **conjugate**
pointing at the plane slide, which does not contain the word. The conjugate had
been rebuilt as a card on the multiplication slide when the rotation slide was
deleted, and these two were left one short, with a `fix.what` describing an
angle readout that no longer exists. Three more in the same chapter named
things the slide never says ("the powers grid", "evenly spaced points"); the
destinations were right and the promises were stale, so only the wording moved.

### Two signals, and only the pair means anything

`fix.what` is a paraphrase, so a low word overlap usually means nothing worse
than different wording, and a fix is allowed to point at a slide that never
prints the skill's name: the discriminant slide says Δ. **It is the two
together**, the skill absent AND most of `fix.what` absent, that says the reader
has been sent somewhere the belief is not about. Everything else on that
probe's list has to be read, not acted on.

### The mis-tag is worse than the wrong slide

Two beliefs in chapter 1 were filed under the skill `discriminant`: one about
reading a root off `(x − 2)²`, one about keeping both signs when a square is
undone. Neither touches b² − 4ac. A reader holding either had their
**discriminant** rating docked and the skills map pointed at a gap they did not
have. Both now carry the skill their own `fix` was already pointing at,
`factoring` and `completing-the-square`.

The check is cheap and worth repeating after any edit to a belief file: every
belief's skill must be one the same chapter's pool actually asks. Across all
330 the only two survivors are `gauss-sum` and `units-digit-cycles`, taught in
chapters 6 and 15 and declared in 20 because that is where the pool asks them,
which is the file's own rule and not a defect.

**And after editing any `beliefs/bN.js`, run `node tools/sync-counts.mjs`.**
The build refuses with "Counts are stale in: src/components/beliefSpine.js"
otherwise, and the message names the generated file rather than the one that
was edited.

### The tic that only shows up when you read all of them (2026-11-20)

Twenty-four rule 13 blocks were written across the project, one per stall
point, each judged on its own and each reading fine. Pulled out and read as a
list, **eighteen of the twenty-four opened with "And" or "Which"**. Alone that
is a conversational hinge. Twenty-four times it is a formula, and a formula is
the one thing Simone keeps sending back: *"io non mi interesso dell'ordine, so
che tu lo stai provando ad analizzare per riportare in ogni altra slide"*. A
reader going through several chapters feels the same hinge arrive every time,
and the move starts announcing itself before it has said anything.

So the content stayed and the twenty-four ways in were made twenty-four. No
opener now accounts for more than four of them, and the shapes vary: a
condition ("If taking that apart looked illegal"), a flat noun phrase ("One
word about that word"), a question ("Do real returns actually behave like
this?"), second person ("You have probably had an argument about this one"),
an imperative pause ("Before any of that, the thing about the arrow").

**The check is worth repeating after any pass that writes the same kind of
block more than about six times**: extract just the openings, put them in one
column, and look. Nothing on a single slide can show it.

### Four that were first drafts, and read like it

Written in one pass each, they went back:

- **Parametric** carried a fifth paragraph cross-referencing Integrals. It
  repeated the point already made and told the reader about another chapter
  instead of saying anything new, which is the summary Simone had removed from
  every slide in round 113. Cut.
- **Sequences** restated its own first paragraph before delivering the sharp
  version ("Never arrives is about the list. Equals 1 is about the limit.").
  The restatement went and the antithesis leads.
- **Probability** opened a four-sentence paragraph with "is worth one line",
  a stage direction, and a false one. The substance leads instead.
- **Trigonometry** said "twelve centuries of people have said sine". The
  translation is from about 1150, so it is eight, and a project that corrects
  Einstein, Gauss and L'Hôpital does not get to round its own history up.

## The hero line of a chapter's first slide

Slide one is the only page every reader sees, and its hero is the one
sentence that decides whether the rest gets read. Two of the twenty-two were
brochure copy, and they were invisible until the twenty-two were read in a
column, the same way the openings tic was.

- **Quantitative Finance** opened "The mathematics that moves markets, prices
  risk, and builds wealth." Three virtues in a list, no reader in the
  sentence, nothing to want. The slide underneath it is a bank statement that
  will not print until the reader has guessed where €10,000 lands after forty
  years, so the hero now asks exactly that: *"You put €10,000 away and never
  touch it again. Forty years later, how much is there?"* The ticker tiles
  below still carry mortgages, bonds, options and pensions, so the breadth is
  shown rather than announced.
- **Olympiad Mathematics** opened "The mathematics that makes you fall in love
  with thinking." A slogan cannot make anybody fall in love with anything; it
  can only claim the chapter will. What the reader actually needs on that
  screen is permission to be stuck: *"You are not meant to know what to do when
  you first read the question."* The two cards under it already say the subject
  hands you no method, so the hero says what that means for the reader instead
  of saying it a third time.

**The rule that comes out of it:** a hero that would still be true with the
chapter's name swapped for another chapter's is not a hero, it is a label.

### And the trap under the first attempt

The first finance rewrite was *"Leave €10,000 alone for forty years and it
comes back €15,000. Somewhere else, €150,000."* Concrete, second person, a
real ten-fold gap, and it printed the answer to the multiple choice sitting
four inches below it, which the slide deliberately withholds until the reader
has committed to a number. It was caught by rendering the slide and looking at
it, not by reading the diff. **Any line added above a gated question has to be
read against what the gate is protecting.**

## Two chapters closing with one sentence

Analytic Geometry 2D and Trigonometry both ended on "You started with X.
You've arrived at the mathematics that <three things>. That's Y." Same card,
same colours, same skeleton. Trigonometry's list is the one the chapter earns
hardest (sound, electricity, orbits, digital signals), so Analytic Geometry
took the rewrite: it now names the three cards sitting directly above it, and
the third is the screen the reader is holding.

## Coach Pi, read as one column instead of one slide at a time

The 191 coach beats were extracted and sorted by their opening word. Sixty-four
of them, a third, opened by counting: "One idea...", "Four triangles...",
"Every integer...", "Two bets...". The shape is a good one, it sets a scope and
plants a hook in a dozen words, and it is not the problem on any single slide.
It is the problem in a run. Probability opened four slides in a row that way
and Quadratic Inequalities closed on four, which is a reader meeting the same
rhetorical move every time they turn a page.

Eight beats were rewritten, chosen so the best lines in each run survived:
"Five assumptions. Everything else in this chapter is borrowed against them."
stays, and the "Four angles on that board" two slides later became "There is
only one number on that board, wearing four different angles." No chapter now
has three counting openers in a row, and none repeats a first word more than
twice.

**The measurement, repeatable:** pull every `text:` out of every `<SlideIntro>`,
tag each by its first word, and print one line per chapter as a run of marks.
A run of three is the threshold worth touching, because that is where a shape
stops being a choice and starts being a habit. The content was not changed in
a single one of them.

## The 182 way-on labels, in one column

The button at the foot of a slide is the most-clicked text in the project and
the last thing a reader sees before deciding to carry on. Read all 182 together
and the house style is clear and almost everywhere kept: a label names
something specific and makes you want it. "Why the average lies", "When
substitution dies", "What a guarantee costs", "The one input it refuses."

Six were not labels of that kind, they were an index:

- Olympiad Mathematics ran "Area 1: algebra", "Area 2: geometry", "Area 3:
  number theory", "Area 4: combinatorics" on four slides in a row, a numbered
  table of contents in the chapter whose subject is wanting to think. They now
  promise what is actually on the slide: "The best way to cut ten in two", "An
  angle that will not change", "The remainders a square can never leave", "The
  argument no amount of checking can match." None of the four gives the method
  away, which matters here more than anywhere.
- "Start: Time Value of Money" and "Begin: what is a proof?" announced a
  section heading with a colon, and two chapters out of twenty-two did it.
  They became "Two euros that only look alike" and "Turn a word into something
  you can compute with."

**The test for a way-on label:** it has to be worth clicking to somebody who
has not read the slide it leads to, and it must not spend the discovery that
slide is built around. A heading, a number and a colon fail the first. A
label naming the technique fails the second.

## "is the whole", a hundred times

The strongest move this project has is naming the one thing that carries a
whole idea: "That dodge is the whole invention", "That trailing dy/dx is the
whole of implicit differentiation", "That second half is the whole of it." It
lands hard the first time and it was being used a hundred times. Derivatives
and Function Analysis had eight each, Financial Math and Quadratic Equations
seven, which in a nine-slide chapter is roughly once a page. Limits said the
identical sentence, "that gap is the whole subject", three separate times.

Sixty-one were rewritten so that each chapter keeps at most three, and the
three it keeps are the ones where the claim really is the hinge. The content
of every rewritten sentence is unchanged; only the shape of the emphasis is.
Some examples of what replaced it:

- "Spotting the composition is the whole skill" → "Spotting the composition is
  the skill; the differentiating that follows it is routine."
- "that one look is the whole difference between 2/3 and 5/6" → "that one look
  is the difference between 2/3 and 5/6." (The emphasis was never in the word.)
- "a single evaluation is the whole test" → "a single evaluation settles it."
- "That independence is the whole reason this is practical" → "That
  independence is what makes this practical."
- "Here is the whole of it: take one row of A" → "Here it is, complete: take
  one row of A."

**Two rules that came out of it.** A superlative is a currency and inflation is
real: once a chapter has said *this one thing is everything* three times, the
reader has stopped believing the fourth. And when a tic is removed, the
replacements have to be counted too: five of these had been quietly replaced
with another fixed phrase before the count caught it. The project's remaining
"is the whole" uses in the question bank were left alone deliberately, because
a bank is read one question at a time, and because "the domain is the whole
line" is arithmetic, not rhetoric.
