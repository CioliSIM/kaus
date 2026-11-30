# Kaus

Most math apps tell you what you got wrong. This one tells you what in your
reasoning made that answer look right.

Twenty-two chapters, from quadratics to integrals. React 19, Vite,
framer-motion. No backend: every answer is graded in the reader's own browser,
and everything the app learns about them stays there too. The only traffic that
leaves the page is a feedback message, if the reader chooses to send one. Even
the voice is the browser's own, so nothing the coach says is sent anywhere to
be spoken.

---

## The idea

Most learning software models one thing about you: whether your answers are
right. It turns that into a bar, a percentage or an experience-point total, and
the bar only ever goes up.

Kaus keeps two models side by side, and they answer different questions.

**`useSkillRating.js`, how good are you at this.** A real Elo rating per skill
across 178 tagged skills. Questions carry a difficulty, difficulties carry a
rating, and the expected score is the ordinary logistic. New skills move on a
large K and settle onto a small one; the rounding remainder is carried rather
than thrown away; ratings decay toward a resting value after a week of silence,
with a floor. It goes down, and it says how much it trusts itself: a number
built on three answers is labelled as such instead of being printed with the
confidence of one built on thirty.

**`useMisconceptions.js`, what do you currently believe that is not true.** 369
named misconceptions, each written as a sentence in the learner's own voice:
not "weak at sign analysis" but "you think the solution of x² − 4 > 0 lies
between the roots". A score cannot be argued with. A sentence can.

The second model is the one the project exists for.

---

## How the belief model is kept honest

It would be easy to make this model say a great deal and mean nothing. Three
rules stop it, and they are the actual design of the thing:

**Only an act creates a belief.** The only event that can raise a belief is
choosing an option that encodes it. Not being slow, not opening a hint, not
missing the question next door. All 542 practice questions carry a belief map,
and 1201 of their 1201 wrong options are tagged with the idea that produces
it, drawn from a catalogue of 369 named ideas. The tag is the only thing the
model reads: nothing else about an answer, and nothing about how it was
arrived at, can create a belief. A model that fills itself from weak signals
ends up telling you that you believe things you never showed any sign of
believing, and then it cannot be trusted about the things you do.

**Evidence is asymmetric.** Choosing the wrong option is an act: you did
something only somebody holding that belief would do. Answering correctly is an
absence, equally consistent with having shed the belief and with elimination,
luck, or remembering this particular question. So one hit can raise a belief and
one clean answer can never retire one. Retirement takes cumulative weight (a
fast, unhinted answer is worth a whole one and a slow or hinted one less),
across three different days, at least seventy-two hours after the last hit, and
at least one of those clears has to come from answering a question rather than
from the diagnosis drill below.

**Only a question that offered the trap can clear it.** A correct answer to a
question that never put the belief on the table proves nothing about that
belief, so the model is handed the whole tag list of each question rather than
just the option that was clicked.

---

## The part no other product does

Every mainstream learning product ships an *inspectable* model at best: here is
what we think of you, take it or leave it. Several are moving the other way
(Duolingo removed the skill tree in 2022; Khan Academy removed Course Mastery in
2026). The research on open learner models says the measurable gains in
self-assessment accuracy come from the *negotiable* form, where the learner can
contest the model's claim.

Kaus lets you contest it. Any belief the map still holds carries a control
that says, in effect, *this is not what I think*. Taking it up does not edit the
model, which would make the map worthless. It opens a case: the hardest question
in the project that offers that exact trap and has not already caught you, or
the next one down on a repeat argument, hint withheld, one answer.

- Answer it and the belief retires immediately, and the map records that you
  argued for it and won.
- Take the trap again and it lands at the heaviest weight the model has, with
  the clock ignored: hesitating does not soften a belief you had just finished
  defending.
- Get it wrong some other way, without taking that particular trap, and nothing
  is written down at all. A miss is not evidence about the belief you were
  arguing over, and the argument stays open.

The asymmetry argument above is what licenses the fast path. A correct answer
in the ordinary run is an absence. A correct answer under a declared stake,
against an item chosen to catch this specific belief, is an act.

There is a second drill built on the same data, **Read the mistake**: here is a
question, here is the answer somebody actually gave, and here are three beliefs,
one of which produced it. It asks for a diagnosis rather than an answer, which
is a different act: you have to pick the wrong idea up and name it instead of
stepping round it. A correct diagnosis clears at the same reduced weight as a
slow or hinted answer, and it can never close a case on its own: a retirement
needs at least one clear that came from actually answering. A wrong diagnosis
creates nothing at all.

On any question whose options are all plain numbers, or all one number wearing
the same unit, and that is 193 of the 542, you can **cover the options and type
instead**. What you type is matched
back to the options, so a typed wrong answer that happens to be one of the traps
is graded exactly as picking that trap would be, belief and all, and a typed
answer that matches nothing is simply wrong and raises no belief. Nothing about
the scoring changes. It is offered per question and never forced.

---

## What the model decides to show you

Every adaptive engine in this field schedules a **topic**: the thing you are
weakest at, or the node whose repetition is due. Kaus schedules a **sentence**,
and it says why.

- A belief one clean answer from closing comes first, because finishing
  something is worth more than one more answer nudging a settled rating, which
  moves it by about nine points.
- A belief that has caught the same person three or more times comes next: that
  is the most expensive item on the board whatever the ratings say.
- Behind everything still open, a belief closed three weeks ago or more comes
  back as a **recheck**. Nothing special happens on one. If the trap catches you
  again the ordinary rules raise the belief and the card reads "came back after
  closing", which is truer than a permanent tick. A map that can only ever close
  things is the monotone bar this project exists to argue against.

Alongside that queue, and not in it, a skill you were measurably better at that
nothing has asked in a fortnight is named with both numbers and the silence
between them.

The home page carries the top of that queue with its reason attached, and a
six-question run assembled from the queue itself: at most two questions per
belief, so three due beliefs fill a run between them instead of one belief
taking it over. When fewer are due the rest comes from the skills that have gone
quiet, and then from the ordinary weakness-biased pool.

## What a session leaves you with

Every practice question carries a `point`: one line saying what the question is
actually about, written as a claim rather than a procedure. It used to appear
once, under an answer, and never again.

A run now ends with **the ideas you got right**, those sentences collected in
the order you met them, because three numbers and a rating delta are what the
session did to the model rather than what you came for. They outlive the
session, and days later the home page puts one back in front of you with the day
you earned it. One line, no button, nothing asked: a self-report is exactly the
kind of weak evidence the belief model refuses on principle, and asking would
turn a reminder into a small exam.

---

## What else is in here

- **A first run that is an argument, not an onboarding.** Three thousand years
  of replaced instruments, one clay tablet that never needed a version two, and
  the three things people are told about mathematics that are not true.
- **A page where reality disagrees with you by name.** Kaus states a belief it
  has actually caught you holding, in your own voice. It says what that belief
  predicts here, before you touch anything, so the prediction cannot be fitted to
  the result afterwards. Then you commit it by hand: you drag along a number line
  and shade every x you say makes `x² − 4 > 0` true. There are no options, so
  nobody is right by elimination. Then a probe walks the line and works the
  expression out at every step with the arithmetic in the open, and what comes
  back is not a verdict but a number: *at x = 0 you shaded, and x² − 4 is −4*.
  Nothing says wrong, because a fact about a number is the only thing that can
  honestly contradict a belief. This is the one surface in the project that no
  competitor can copy, and the reason is not cleverness: opening it requires
  knowing which belief is yours, and that is the belief map.

- **A staircase you can take to a hundred.** The opening page used to tell
  before it showed. Now the first screen asks for the sum of 1 to 7, draws it as
  a staircase, and lets you drop a second staircase in upside down: two
  staircases make a rectangle, a rectangle has an area, and Gauss arrives as
  something the reader did rather than something they were handed.
- **A claim you can test before you believe it.** The opening essay ends by
  asserting that this app goes and gets the cause of a wrong answer. Directly
  under that sentence is one real question out of the practice bank, and
  whichever answer you press, the page names the idea behind it. Two of its
  three wrong answers carry the same idea, which is the whole argument in one
  interaction: the answer is the symptom.
- **A reason to come back that was already in the model.** A belief cannot
  retire today however well you answer: it needs three clears, on three
  different days, with one of them seventy-two hours after the last hit. So the
  home page says which of your cases cannot close before Thursday, and why.
  There is no streak, no notification and no account.
- **A card of what you believe.** The belief map draws itself as a poster, in
  the page, on a canvas, and you can save it, share it or copy the words. It
  carries the sentences and no score. Nothing is uploaded: the card goes
  nowhere until you send it.
- **An address for every chapter.** A hash router, so the site still works
  dropped on any static host, with a URL for each of the 22 chapters, the map
  and the opening essay, and a back button that goes back one screen instead of
  leaving.
- **A quotes panel that does not exist yet.** `voices.js` ships empty and
  `VoicesPanel.jsx` renders nothing while it is. A quote goes in only when
  somebody sent one through the feedback box and ticked the line that allows
  it, and it is printed unedited. There are no invented testimonials and no
  usage numbers anywhere on the site.

- **Pi**, a coach who speaks out loud, reacts to what you actually did, and is
  allowed to be blunt about a mistake you have made three times.
- **The mind figure**, a 22-spoke shape on the skills page where every chapter
  is a spoke and its length is what you have shown. Untouched chapters sit at
  the centre rather than being hidden, so the shape is honest about what it does
  not know.

---

## Running it

```
npm install
npm run dev      # http://localhost:5173
npm run build    # vite, then the chapter pages, then the reference check
```

No API keys, no server, no account. Progress lives in `localStorage`, under
`mathtutor_*` (ratings, achievements, chapter progress, beliefs, seen questions)
and `delta*` (the world, the kept ideas, the first-run screens, the voice
setting).

### The tools

A handful of scripts in `tools/`, none of which run at page load and all of
which can be read in a sitting.

```
node tools/sync-counts.mjs           # recount the bank, rewrite everything that quotes it
node tools/sync-counts.mjs --check   # say whether anything is stale (the build runs this)
node tools/prerender.mjs             # one real HTML file per chapter, after a build
node tools/linkcheck.mjs             # every file the built pages ask for, asked for by name
node tools/lazycheck.mjs             # look for a screen that reads a chapter file too early
node tools/collector.mjs             # a destination for the counters, see below
node tools/collector.mjs --report    # the funnel, out of what it collected
```

`npm run build` is three steps, and the second and third are the two above:
vite builds the application, `prerender` writes the chapter pages, the
sitemap and the `Sitemap:` line in `robots.txt`, and `linkcheck` refuses to
finish if any page names a file that is not in `dist`. `npm run build:app`
is the first step alone, which is the right thing while developing and the
wrong thing to upload.

`sync-counts` owns five generated files and three sentences: `siteCounts.js`
(the numbers the interface prints), `poolIndex.js` (what the question picker
selects against), `beliefSpine.js` (every belief's skill and chapter),
`showcaseBelief.js` (the one belief the home page works through for a reader
who has none of their own), the meta description in `index.html`, the counts
in this README, and `tools/og.html`, which is the page the social card is
rendered from at 1200x630. **The build fails on a stale count**, because the
card said 352 questions for weeks while the bank held 368.

`lazycheck` is the standing guard on the one mistake the per-chapter split
invited. The question bank and the belief sentences arrive after the screen
that wants them has already drawn once, so a screen can report on something it
has not got, and the report is confident and wrong: a reader with four open
causes was told that nothing of theirs was on file, the home page's worked
example was missing from every first visit, and pressing the door to the
repair file threw into the error page. All three had a shape in the source,
and this reads the source for those shapes. It is not run by the build, since
it is a heuristic rather than a proof.

`split-pool.mjs` and `split-beliefs.mjs` are the one-time cuts that put the
question bank and the belief catalogue into one file per chapter. They are
kept because they document how the split was made, not because they need
running again: edit the chapters in `src/components/pool/` and
`src/components/beliefs/` and run `sync-counts` after.

### Measurement

Off. `src/components/measure.js` sends nothing anywhere unless a destination
is given at build time, and a build from a fresh clone has none:

```
VITE_MEASURE_URL=http://127.0.0.1:8787/collect npm run build   # with tools/collector.mjs running
```

Nine counters, listed in that file and shown to the reader in the record card
when measurement is on: the opening seen and touched, the home reached, a
chapter opened and read through, a run begun and finished, a session built
from what is due, a copy of the record taken. A chapter number and a four-word
band are the only values that travel. No identifier is created, so two visits
by the same person are two unrelated rows. Do Not Track, Global Privacy
Control and the reader's own switch all stop it.

## Putting it live

One decision, and it is the domain. Everything that cannot be right without
it is wired to a single string, `SITE_FALLBACK` at the top of
`vite.config.js`. Fill it in once and every build is correct, whoever runs
it and on whatever shell:

```js
const SITE_FALLBACK = 'https://your.domain'
```

A one-off build can pass it in the environment instead, which is the same
value by another route:

```
bash          SITE_URL=https://your.domain npm run build
PowerShell    $env:SITE_URL="https://your.domain"; npm run build
cmd.exe       set SITE_URL=https://your.domain && npm run build
```

That build writes `og:image` and `twitter:image` as absolute URLs, which is
what most scrapers need before they will show a preview card at all, adds
`og:url` and a canonical link, writes `dist/sitemap.xml`, and appends the
`Sitemap:` line to `dist/robots.txt`. Build without it and all four are left
exactly as they are in the source, because a preview card or a sitemap
pointing at the wrong host is worse than none.

### A page per chapter

`routes.js` says the router exists so that somebody can send a friend to a
chapter. The hash gave the address; it could not give the name or the
picture, because a fragment never reaches a server and no scraper runs
JavaScript, so every chapter anybody pasted anywhere showed the site's own
card and the site had one address to index rather than twenty-three.

`tools/prerender.mjs`, the second step of the build, writes a real file at
`dist/chapter/<slug>/` for each of the twenty-two chapters. Each one carries
that chapter's `<title>`, description, preview card, canonical link and a
`<noscript>` body that says what the chapter is. The numbers in the
description are counted out of the bank, not written by hand: *Limits on
Kaus: 16 practice questions, and 16 named misconceptions behind the wrong
answers.*

A person opening one of those links runs a single line in the head, which
rewrites the address to the hash form and hands the path back to the front
door before the bundle is parsed. One copy of the application still runs, at
one address, and `siteRoot()` keeps naming the front door rather than
whichever chapter the reader arrived at. `replaceState` rather than a
redirect: a redirect costs a second round trip on a phone and leaves a page
in the back history whose only job is to leave again.

The preview IMAGE is still the site's one card on every chapter page. Twenty-
two cards would mean twenty-two renders of `tools/og.html`, which is a
separate piece of work and a separate decision.

The output in `dist/` is static files. Any static host serves them, no
rewrite rule required: the router is a hash router for exactly that reason.
It does assume the site sits at the root of its host. A project page served
from a sub-path would need vite's `base`, the manifest's `start_url` and the
absolute icon paths in `index.html` moved together.

The build refuses to produce anything when two files in one folder have
names a case-insensitive disk cannot tell apart once the extension is
dropped. That is a bug Linux cannot see: `Voices.jsx` beside `voices.js`
passed every test here and broke every page load on Windows, because
`import Voices from "./Voices"` tries `.js` before `.jsx` and a
case-insensitive disk answers that `Voices.js` exists. It used to be a thing
to remember to run, which is a thing not run on the build that matters.
`python3 tools/casecheck.py` is still here and still takes a directory,
which is what to reach for while moving files around.

Nothing counts visitors today: no analytics, no cookies, no third-party
script, and the only network call the app makes is the feedback form when
somebody presses send. `index.html` carries the order to try if a count is
ever wanted, starting with the host's own edge logs, which need no script on
the page at all.

---

## Where the decisions are written down

Design decisions live next to the code they govern, in
`src/components/modules/`:

| File | What it governs |
|---|---|
| `_TEACHING_STANDARD.md` | What a slide has to teach, and what counts as teaching it |
| `_SLIDE_CRAFT_STANDARD.md` | Showing the invariant rather than asserting it |
| `_EXPLANATION_STANDARD.md` | The explanation kit, hints, coach lines, layout |
| `_VOICE_STANDARD.md` | Who is talking, and the read-aloud test |
| `_REACHABILITY_STANDARD.md` | Read the mount, not the file |
| `_COMMENT_STANDARD.md` | What a comment explains, and what it never records |

---

## Things that were tried and are not here

Keeping this list is the point of it. Every entry cost real work.

**A rating engine that was not Elo.** The first version moved a fixed amount per
answer with no expectation term, which meant it was unbounded: simulating a
thousand answers at 95% accuracy produced a rating of 29,800. Replaced with real
Elo, provisional K, and a carried rounding remainder, and verified against
theory by simulation before it shipped.

**`coachTip` as a dead prop.** More than two hundred coach lines were written,
and twenty-one question components across the modules destructured the prop and
never put it on screen. The fix was not to write more lines; it was a component
that reads them, and then a second pass over every call site that accepted the
prop and dropped it.

**A monotone mastery bar.** Rejected because it would have been the one thing
everything else here argues against: a number that only goes up is a number
that overclaims, and learners know it.

**A second practice engine per chapter.** Every one of the 22 chapter files
carried its own practice mode behind a branch that could never render, because
the parent mounts chapters in learn mode only. It had its own question bank, its
own scoring, and its own copy, and the landing cards were describing *it* rather
than the practice a learner actually gets. About 675 KB of unreachable code,
removed, and `_REACHABILITY_STANDARD.md` written so it does not happen again.

**An LLM tutor in a side panel.** Deliberately not built. Khan Academy has
fifteen million tutoring threads and their best published result is a 6.1%
improvement in *next-item* correctness, which is an engagement proxy that
improves when the tutor helps more. It is the most crowded idea in the field and
the ceiling is low.

---

## How this was built

School hands you formulas to memorize, aimed at nothing beyond that topic's
exercises and the test at the end of it. Nothing sticks, because nothing was
ever asked to mean anything.

Math isn't the hard, boring subject school makes it look like. It's fun and
simple once it's explained well, and it describes every phenomenon in the
universe, so being in control of it means having some mastery over the laws
that run the world. And when you're really working through something, your
mind locks onto the reasoning so hard it can't wander anywhere else. Everything
in here is built to give people that.

I designed how it teaches and wrote the standards above. The code was written
with an AI assistant working to them. Ask me about any of it.
