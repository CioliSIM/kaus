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
