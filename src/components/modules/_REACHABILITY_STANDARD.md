# Reachability standard (Round 89, 2026-09-29)

The fifth standard, and the only one that is not about writing. The other four
say how a slide should teach, read, sound and explain. This one says the thing
that has to be true before any of that matters: **the learner has to be able to
get there.**

It exists because of a specific failure, twice in one session.

---

## What happened

Round 88 reported that Limits practice had no hints, and wired them in. Round 89
reported that Probability practice had no hints, wrote eight, and rendered the
button. Both reports were correct about the code they read. Both fixes went into
a component that cannot run.

Every chapter file carried its own `PracticeMode` and an
`if (view === "practice")` branch that rendered it. `view` could only become
`"practice"` if the `mode` prop said so, and `Module.jsx` mounts every chapter as
`<ModuleComponent mode="learn">`, hard-coded. Nothing in twenty-two files ever
set it otherwise. The real practice is `PracticeSession`, mounted by `Module.jsx`
one level up, reading `PRACTICE_QUESTIONS`, and its questions all had hints
already.

So the audit was not wrong about the file. It was wrong about the app.

The cost was not only the wasted rounds. The dead banks kept talking. Every
chapter's landing card described *them*: "Eight questions from across the
chapter", "Timed practice with lives, streaks, and XP", "Eight typed answers".
The real session is fourteen to sixteen questions, all multiple choice, three
lives, two hints, and no clock anywhere in the project. Proofs was the clearest
case: its card read `${PQ.length} questions`, counting the dead array, so the
card promised eight and the run delivered sixteen. Nobody could have caught that
by reading the card, because the card was reading a real variable. It was
reading the wrong real variable.

---

## Rule 1 — a claim about the app is checked in the app

Before writing or correcting any sentence that describes what the learner will
get (how many questions, how many lives, whether there is a timer, what happens
when you run out), open the running app and look. Not the component that seems
to be responsible. The screen.

A number in copy that comes from an interpolated `.length` is not safer than a
number typed by hand. It is more dangerous, because it looks verified.

## Rule 2 — find the mount before you edit the component

The question is never "does this file define it". It is "who renders it, with
what props, from where". Two greps settle it:

    grep -rn "<ComponentName" src/          # who mounts it
    grep -rn "setView(\"practice\")" src/   # who can reach that branch

If the answer is "nobody", the fix is not to improve the component. The fix is
to delete it, or to mount it.

## Rule 3 — unreachable code is not neutral, it is a liar

Dead code in this project has never sat quietly. `TodaySessionCard` in Home.jsx
carried its own description of the rating engine, and that description went
stale when the engine was rewritten, so a pass over the app's claims had to find
and correct sentences no reader could ever have seen. The chapter practice banks
did worse: they fed numbers into copy that learners *did* see.

The rule is therefore not "tidy it up eventually". It is: **the moment a
component is found to be unreachable, it comes out.** Anything it was feeding
gets its number written out in plain words, and anything that was only alive
because it fed it comes out with it.

## Rule 4 — check the whole class, not the instance

Probability had a dead practice. That was the instance. The class was
twenty-two chapters with the same dead practice, a whole unmounted chapter file
(`OlympiadModule.jsx`, 145 KB, superseded by `OlympicModule` and never imported),
a weekly-challenge feature in two rival copies with nothing importing either,
and a step-drill feature nobody wired.

After fixing one instance, ask what else has that shape, and answer it with a
script rather than a hunch. The scan that found all of this is four lines of
acorn: parse each file, list the top-level declarations, count the identifier
references, keep the ones whose count is one.

## Rule 5 — an affordance the keyboard cannot reach is unreachable too

The same round found Pi's "Got it" chip built as a `motion.span` with
`cursor: pointer`, working only because the card behind it carried the click.
Nothing could focus it, so a keyboard user could not get past the coach, and the
coach stands between the learner and every slide in the project.

Reachability is not only "is this branch ever rendered". It is also "can every
input reach this control". If it looks pressable, it is a `<button>`.

## Rule 6 — a dead file is removed even when the idea in it was good

Round 92 (2026-10-01). `FirstMinute.jsx`, 679 lines, was the door: a first-time
visitor invents eighty coin flips and Kaus reads the strip back and tells them
it is invented. `TheCase.jsx` replaced it in Round 90d and from that day nothing
mounted it. Only a lab harness did.

The temptation is to keep it, because it is not a duplicate of anything and it
is one of the better ideas the project has had. Rule 6 says no, for the reason
the whole standard exists: Rounds 88 and 89 spent two full rounds improving
hints, copy and diagrams inside a `PracticeMode` no reader could reach, and the
only thing that made that possible was a good file sitting unmounted. A file
nobody can open is not a feature, it is a trap for the next round.

So the file goes, and the idea does not. Before deleting it, write the idea down
where ideas live: what it did, the two rules it must not break, and the measured
numbers it was built on, into section 8 of `DELTA_POSITION.md`. The tree stays
honest and the idea stays buildable. Deleting the file without recording it
first is the one way to get this rule wrong.

---

## The one-line version

**Read the mount, not the file. Look at the screen, not the source. If nothing
can reach it, it does not get improved, it gets removed.**
