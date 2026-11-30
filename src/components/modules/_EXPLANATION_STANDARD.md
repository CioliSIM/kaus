# _EXPLANATION_STANDARD.md

Round 20d, 2026-09-17. The fourth standard document of the project, after
`_PROPAGATION_STANDARD.md` (interaction mechanics), `_SLIDE_CRAFT_STANDARD.md`
(how a slide reads) and `_TEACHING_STANDARD.md` (what a slide teaches).

This one is narrower and concrete: it governs **the three things that surround a
question** (the hint, the question itself, and the explanation that follows the
answer) and it exists because Simone said the same thing three times in one
message:

> "se ha 10 righe di testo davanti come spiegazione si annoia a leggerle, se
> invece le organizzi tra cards, step, colori, evidenze, animazioni, allora la
> spiegazione diventa più interessante, ma non lo sto dicendo solo per questa,
> ma anche per tutte quelle che si trovano nelle altre slide e anche negli altri
> moduli che hanno questo stesso problema."

> "ti avevo chiesto di organizzarli meglio [gli indizi], non solo ingrandire il
> testo ma presentarli anche meglio... e nel caso anche il coach Pi direttamente
> a dare l'indizio poteva essere un'ottima idea."

> "è brutto proprio il modo in cui compaiono le challenge, devi scorrere sotto,
> leggere la domanda, che a volte è poco chiara, andare a scorrere tra le
> opzioni, è un pò troppo statico e noioso."

And the model he pointed at, approvingly, was the "What you just proved" block on
QuadS3: three small cards for a, b and c, then the formula they hand you, then
one line on when to reach for it.

**The one rule that outranks everything below: preserve the originality of each
explanation.** Simone said it explicitly. These pieces are a vocabulary, not a
template. An explanation that needs one `ExSteps` gets one `ExSteps`; the next
one may be a single `ExFormula` and nothing else. If every explanation in a
module ends up with the same components in the same order, the work is wrong even
if each one is individually fine.

---

## PART 1 — The explanation kit

Four components, defined once per module (the project's convention: every module
owns its own copy of its components). The reference implementation is in
`QuadraticModule.jsx`, directly above `HintButton`. Copy it into the module you
are working on, adapting only the palette accessor if that module's palette is
non-standard.

```jsx
<ExFacts dark={dark} accent={col} items={[
  { term:"a < 0", does:"Flips it over", note:"the parabola opens downward" },
  { term:"|a| bigger", does:"Pinches it", note:"the arms close in" },
  { term:"a alone", does:"Never moves it", note:"the vertex stays put", color:pal.sage },
]}/>
```
**Use it when two to four things are being contrasted in parallel.** a vs b vs c.
Sum vs product. Convergent vs divergent. `term` is short and mathematical,
`does` is the verb in three or four words, `note` is the consequence. `color`
per item is optional and is for when one of them is the odd one out.

```jsx
<ExSteps dark={dark} accent={col} steps={[
  <>Let b grow with a positive. The top of the fraction, <strong>−b</strong>, gets more negative.</>,
  <>So the whole value drops, and the vertex <strong>slides left</strong>.</>,
]}/>
```
**Use it when the explanation is an argument that has to be walked in order.**
Two to four steps. Each step is ONE move, not a paragraph. If a step needs a
second sentence it is really two steps.

```jsx
<ExFormula dark={dark} accent={col} formula="x = −b / 2a"
  caption={<>The x of the vertex, for any parabola at all.</>}/>
```
**Use it for the one expression the whole explanation reduces to.** Exactly one
per explanation, never two. The caption says what it is FOR, not how it was
derived. If an explanation has no formula worth hero-sizing, it does not get this
component; a decorative formula callout is worse than none.

```jsx
<ExNote dark={dark} accent={col} label="Watch out">
  The minus signs are part of b and c, not something you handle separately.
</ExNote>
```
**Use it for the trap, the common slip, or the "notice what you did not have to
do".** The `label` is overridable and should be specific: "Notice what you did
not do", "Why this is the point", "Nothing new happened". Never more than one per
explanation.

### Rules for composing them

1. **Two components is the normal size of an explanation. Three is the ceiling.**
   One is often right. If you reach for four, the explanation is doing two
   questions' worth of work and the slide has a structure problem, not a
   formatting one.
2. **Never wrap prose that was already fine.** Some explanations are one true
   sentence. A single sentence stays a single sentence; it does not get promoted
   into a two-step `ExSteps` to look busy.
3. **The `takeaway` prop is unchanged and still separate.** It is the
   generalisable line, it renders in its own "Worth keeping" strip, and it is not
   part of the kit. Do not move takeaway content into an `ExNote`.
4. **`<strong>` still works inside every piece** and still gets the tinted
   monospace pill from `.mcq-explain`. Keep marking the computed values and the
   load-bearing phrase, one per step, not three.
5. **The accent must be the one the surrounding question component was given.**
   Check the enclosing function actually has that variable in scope: `accent` is
   a prop of `MCQ`, not of the component that renders it, so inside a challenge
   component you usually want `pal.<something>` and not a bare `accent`, which
   will throw at runtime while compiling perfectly.

### The `why` block (the 💡 line before a question)

Where a module shows an explanatory line BEFORE the question (Quadratic's
`QUAD_VARS[].why`, and the equivalent elsewhere), that line follows the same
rules, with one addition: **it must not say the same thing the explanation
says.** `why` states the rule going in; the explanation walks the argument coming
out and lands on what it hands you. If you can swap them without anyone noticing,
rewrite one of them.

Module-level data objects are evaluated outside a component, so `why` and
`explanation` become **functions of `dark`** there, unwrapped at EVERY call site:

```jsx
explanation={typeof q.explanation === "function" ? q.explanation(dark) : q.explanation}
```

Miss one call site and that question crashes at runtime.

---

## PART 2 — The hint

A hint is not a smaller explanation. It is the one thing you would say to someone
staring at the question, and it should point at a move, not summarise the answer.

- **Pi delivers it.** The reveal shows a 62px `<Coach mood="thinking">` beside
  the text, silent (`autoSpeak={false}`): the coach is the messenger, the text is
  the message, and a second voice reading it over the challenge coach would be
  two Pis talking at once.
- **Every sentence is a numbered beat**, staggered in, when there is more than
  one. A two-sentence hint should read as two moves you can make.
- **A hint that restates the question, or performs the calculation, is not a
  hint.** "Watch the curve while you drag only the a bar. Does its position ever
  change?" became "Drag only the a bar and keep your eye on the vertex. Ask one
  thing: did the curve move, or only change form?" Same length, but it names what
  to look at and what question to ask about it.
- `<strong>` inside a hint still gets the pill, so a formula inside a hint reads
  as a formula.

---

## PART 3 — The challenge arena

The MCQ presentation, rebuilt in `QuadraticModule.jsx`. Copy the structure.

1. **The challenge is a panel, not a passage.** Bordered, tinted in the slide's
   accent, with a soft radial glow in one corner. The point is that you can SEE
   where the reading stops and the test starts without reading a word.
2. **The question gets its own card**, with a small "THE QUESTION" eyebrow above
   it and the prompt at 1.55rem in serif. It is never just another paragraph.
3. **Options are a grid, not a column**: `repeat(auto-fit,minmax(255px,1fr))`.
   Four short options become two rows instead of four screens of scrolling. Long
   options still take a full row on their own, automatically.
4. **Every letter has its own hue.** `OPT_HUES(dark)` gives orange, blue, gold
   and violet, cycling past four. They are deliberately NOT the sage green or the
   red used for correct and incorrect, because an option must not look like it is
   telling you the answer before you have picked.
5. **The options deal themselves in**, staggered by 70ms, and a wrong pick shakes
   while the others dim to 55%. The panel says `Pick one of 4`, then `Try
   another`, then `Solved`.
6. **Pi speaks the heads-up line**, via `autoSpeak speakOnVisible`. See below.
7. **The order inside the panel is fixed and it matters**:

   ```
   🎯 CHALLENGE banner   →   THE QUESTION card   →   Pi's read of it   →   hint   →   options
   ```

   Pi used to come second, above the card. Simone, Round 20g: *"non puoi far
   parlare il coach per dire qualcosa sulla domanda, il che succede dopo,
   l'utente non comprende."* He is right, and it invalidates a whole class of
   line: "the word KIND is doing real work in that question" is unreadable to
   somebody who has not reached the question yet. **Pi never speaks before the
   thing he is speaking about is on screen.** In a module where the banner is a
   shared component, this means the banner renders the banner only and a separate
   `CoachRead` renders Pi after the question card. Do not merge them back.

When you wrap a question component's return in an `<Arena>`, remember its final
`</div>` has to become `</Arena>`. This mistake compiles as a JSX error and has
been shipped twice already.

---

## PART 4 — The speech rule that comes with this

`<Coach>` has a prop, `speakOnVisible`. A coach with it says nothing until its own
DOM node is actually on screen, and then **enqueues rather than interrupts**.

Every challenge coach uses `autoSpeak speakOnVisible`. The old
`autoSpeak={false}` on those 40 instances is gone, and must not come back: it was
a Round 18 workaround for a queue problem that visibility gating now solves
properly.

Do NOT add `speakOnVisible` to:
- the reaction coach inside a feedback box (it must interrupt: you just clicked),
- the silent decorative Pi in the hint reveal (`autoSpeak={false}`, no message),
- any coach with no `message`, since a mood-only coach picks a random line and a
  visibility-triggered random line is noise.

---

## PART 5 — What Pi actually says (`coachTip`)

Round 20g. The placement fix above buys nothing if the line itself is weak, and
Simone asked for both in the same breath: *"e poi inoltre il messaggio del coach
puoi farlo meglio."*

`coachTip` is **Pi's read of a question the user has just read**. One sentence,
two at the absolute most. It does exactly ONE of these four jobs:

| job | what it sounds like |
|---|---|
| **(a) name why the options are hard to separate** | "These four differ by a single sign, which makes pattern-matching useless." |
| **(b) name the trap** | "Solving that equation would settle it, and solving it is exactly what you do not need to do here." |
| **(c) name what is really being tested** | "This is not arithmetic. It is whether your instinct for exponential growth is calibrated." |
| **(d) connect it to something already on screen or already proved** | "You derived that formula two blocks up. Everything this needs is already inside it." |

It never:

1. **Comments on the question's wording.** "The word KIND is doing real work in
   that question" is about the exam-writer, not about the mathematics. This is
   the line Simone pointed at, and it is the failure to hunt for first.
2. **Restates the question.** If deleting the question would not change what Pi's
   line means, the line is a paraphrase and has to go.
3. **Names the correct option, or its content, or performs any step of the work.**
   Round 20d's audit found ~50 of these; they are the most damaging kind, because
   the question is then over before the options are read.
4. **Duplicates the hint.** The hint is the *move* (what to do, where to look).
   The tip is the *frame* (why this is being asked, what makes it non-obvious).
   Read them together out loud: if the second one adds nothing, rewrite the tip,
   not the hint.
5. **Encourages.** "Let's see what you've got" is the pooled fallback, and the
   fallback is a fallback. A real question deserves a real line.

The test, applied to the tip alone: **could a reader who has not seen the options
still not guess the answer, and yet now know what kind of decision they are
about to make?** If yes, it is a good tip.

---

## PART 5 — Round 57 (2026-09-22): how the block is laid out

Part 1 gave the explanation a vocabulary. This part fixes the *shape* of the
block those pieces sit in, because Simone read one of them in full and found
four faults at once:

> "vanno sia ingrandite ma anche migliorate nella loro presentazione, i valori
> che vengono presentati con lo sfondo grigio per essere evidenziati... se tu
> evidenzi un valore senza far comprendere il contesto è tutto inutile...
> lo fai tutto in piccolo, a step, senza essere diretto, chiaro, pulito, far
> capire direttamente le cose importanti... essere sempre lineare e logico senza
> mai sembrare noioso o confusionario"

### 1. The point leads

The order inside the feedback block is now, always:

```
Pi's reaction      →  THE POINT  →  📐 HOW IT FOLLOWS  →  (ExNote, if any)
```

`takeaway` used to be the last thing on the page, under the working, in a small
strip, and only on a correct answer. It is the first thing now, at heading size
(`clamp(1.26rem,4.6vw,1.46rem)` Fraunces 700, label `The point`), and it shows on
a wrong answer too wherever the module reveals the explanation at all. Somebody
who has just got it wrong is the reader who most needs the conclusion stated
outright before the working explains where it comes from.

Modules whose MCQ keeps a wrong pick retryable and withholds the explanation
until the answer is right KEEP that gate. The rule is about order inside the
block, not about revealing an answer early.

### 2. Sizes

| piece | before | after |
|---|---|---|
| reasoning body | 1.22rem / 1.85 | **1.3rem / 1.75** |
| ExSteps line | 1.15rem | **1.3rem** |
| ExFacts `does` / `note` | 1.1 / 0.98rem | **1.22 / 1.1rem** |
| ExFormula caption | 1.05rem | **1.18rem** |
| ExNote body | 1.08rem | **1.22rem** |

The header reads **How it follows**, not "Here's the reasoning": the point has
already been made above it, so this block is the derivation, not the answer.

### 3. No numbered boxes

`ExSteps` is a chain, not a checklist: one accent rail, a hollow dot per line, a
filled dot on the last one, and the last line carries `fontWeight:700` because
that is where the answer lands. A number told the reader nothing that the order
of the lines was not already telling them, and the boxes made every argument look
like an assembly manual.

### 4. Emphasis stays inside its sentence

The `.mcq-explain strong` (and `.hint-body strong`) rule is:

```css
font-family:'DM Mono',monospace; font-weight:800; padding:0 0.06em 0.06em;
border-bottom:2.5px solid color-mix(in srgb, currentColor 38%, transparent);
```

Not a grey block. A block around a number cuts the sentence into pieces and says
only "this is a number" — the reader still has to recover the meaning from the
words either side, and those words have just been visually demoted. A coloured
rule under the value marks it without removing it from the sentence that gives it
its meaning.

Which also means: **do not wrap a bare number in `<strong>` unless the sentence
around it says what the number is.** `<strong>−1.5</strong>, negative, which is
what < 0 asks for` is right. `= <strong>−1.5</strong>` on its own is not worth
marking at all.

### 5. ExNote

A solid 5px left bar and a tint, not a dashed box on four sides. One accent edge
reads as an aside; a dashed rectangle reads as a second card competing with the
explanation it is attached to.

---

## PART 6 — Round 150 (2026-10-08): the explanation reads like a person

Simone read one reveal in full and named three things at once:

> "intanto perchè il grigio? ci sono 5000 colori migliori... questa a me sembra
> più una tabella di tutte le cose che servivano notare per risolvere
> l'esercizio piuttosto che una spiegazione logica e guidata... non voglio un
> how it works che mi schematizza le cose da tenere in conto, ma un reale genio
> della matematica che mi spiega le prime cose che dovevo andare a guardare,
> cosa dovevo notare e come affrontare problemi simili in futuro."

And, about the sentence above it:

> "se mi vuoi esprimere il point... me lo devi esprimere molto più bello e
> chiaro di così... e con una card più evidente, così me lo fai capire e mi ci
> dai importanza ai miei occhi."

He is right on all of it, and none of it was a content problem: the mathematics
in the bank was already a chain of consequence. It was the shape the pieces were
poured into.

### 1. A reading is one sentence. `does` and `note` are gone.

`ExFacts` took `{ term, does, note }` and drew three fragments in three sizes on
one row. Read aloud, that is a database record:

> Product +6. Rules out mixed signs. The pair has to match.

The shape is now `{ term, read }`, where `read` is a clause that **continues
grammatically from the term** and ends in a full stop:

```jsx
{ term:"Product +6", read:"rules out one of each sign, so the pair has to match." }
```

> **Product +6** rules out one of each sign, so the pair has to match.

The term keeps its place inside the sentence that gives it its meaning, marked
with the monospace-plus-underline treatment rather than lifted out into a
heading. All **370** readings in the project, 253 in the practice bank and 117
across the 22 chapters, were rewritten in one pass; there is no fallback for the
old shape in either renderer, so an item without a `read` is a bug in the
question, not a shape to draw around. `color` is unchanged and still marks the
odd one out.

The layout is a list, not a grid of cards: one dot, one term, one sentence,
wrapping naturally. A grid forced every reading to be about the same length,
which is a constraint on the mathematics coming from the furniture.

### 2. Each piece says what kind of thing it is, and none of them is grey

A single `📐 HOW IT FOLLOWS` header over everything made observations, a
derivation and a warning read as one undifferentiated table. Each piece now
arrives under its own named beat, on a rail in its own colour:

| piece | beat | colour | what it is |
|---|---|---|---|
| `facts` | 🔍 **What to notice** | blue `#2f6d96` / `#6fa8cf` | what you read off the problem before any work starts |
| `steps` | 📐 **How it follows** | sage | the argument |
| `formula` | ∴ **What it reduces to** | sand | the one expression it comes down to |
| `note` | its own label | warm | the trap |
| `championMove` | 🥋 **Next time** | plum | what to do when this turns up again |

Blue is new and it exists because the first beat needed a name and a hue of its
own: it is the answer to *"le prime cose che dovevo andare a guardare"*. Grey is
gone. An item with no `color` used to fall back to `#4a4540`, which meant the
common case, a reading that is not the odd one out, was drawn in the one hue in
the palette that means nothing. It takes the beat's own accent now.

`The champion move` is called **Next time**, because that is its job: the only
part of a worked answer worth anything away from the question it came from.

### 3. The order is the order the question declared

`HowBlock` always drew facts before steps, whatever the data said. A question
whose readings are the two branches a derivation splits into ("k = 6 gives…",
"k = −6 gives…") therefore printed its branches before the derivation that
produced them, which is the argument backwards. Object keys preserve insertion
order in JS, so the data already knew: the renderer walks `Object.keys(how)`.

**Write `how` in the order the reasoning actually runs.**

### 4. THE POINT is a card

It was a faintly tinted box with a 0.92rem label, at the same weight as the
beats under it, so the one line worth keeping looked like a fourth section. It
is now its own surface: a filled banner carrying the **∴** that is Kaus's own
mark, a 1.5px sand border, a soft shadow, and the sentence at
`clamp(1.3rem,5vw,1.62rem)` Fraunces 700, which nothing else on the panel comes
near.

### 5. The reveal is modal

The panel used to float over a live page: the question and its options stayed
clickable behind it, the wheel still scrolled them, and a tab key walked
straight into them. Simone:

> "perchè le spiegazioni del coach compaiono con schede sopra la slide... per lo
> meno lascia le slides solo come sottofondo, non consentire all'utente ancora
> di cliccare dentro le slides sotto e di muovere lo schermo."

`CoachBanner` now dims and blurs the page behind it, locks `overflow` on both
`html` and `body` plus `touch-action` on body for iOS, marks `#root` `inert` so
pointer, keyboard and assistive tech all stop at the panel, and moves focus to
Continue. The backdrop absorbs clicks and does **not** dismiss: the reveal is a
step in the session and Continue is how it ends. Every one of those is restored
on unmount, and the `inert` attribute is only removed by the mount that set it.

### 6. The practice kit and the chapter kit are the same object now

`CoachMessage.jsx` was still drawing `ExSteps` as numbered boxes, the shape Part
5 §3 retired for the chapters in Round 57. A reveal in practice and a reveal in
a chapter are built the same way: one accent rail, a hollow dot per line, a
filled dot on the last, and weight on the last line because that is where the
answer lands.
