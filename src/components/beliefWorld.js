import { italianWorld } from "./beliefsIt"
// beliefWorld.js — where a named mistake would cost you something real.
//
// WHY THIS FILE EXISTS.
//
// misconceptions.js holds 330 beliefs, each with the sentence a reader is
// acting on and the one line that breaks it. Both of those are true and both
// of them are about the mathematics. What no surface in this app ever said is
// why anybody outside a maths lesson should care that the belief is wrong.
//
// Simone, on what this project is for: «voglio che i concetti matematici
// insegnati qui siano interessantissimi nell'approccio, nel vedere e
// approcciarsi con la matematica non come tabelle, numeri o formule, ma come
// concetti divertenti, visibili in tutto il mondo, con miliardi di possibili
// applicazioni della loro essenza e che ti stimolino solo ad impararne di
// più. ecco, adesso voglio che questo approccio tu lo applichi o migliori in
// tutto il progetto, tutti i moduli, e le funzioni come skills e mistakes.»
//
// A wrong belief is the sharpest possible place to do that, because it is not
// an application bolted onto a topic: it is the moment the mathematics stops
// being decoration. "A discriminant cannot come out negative" is a fact about
// a formula until you are told that the negative answer is the ball clearing
// the wall, and then it is a fact about the world.
//
// THE THREE RULES EVERY LINE HERE FOLLOWS.
//
//   1. It names a place, not a field. Not "this matters in engineering" but
//      the dish, the bridge cable, the bank statement, the collision check.
//      A field is a label; a place is something the reader can picture.
//   2. It says what GOES WRONG, not what the topic is used for. The belief is
//      the subject of the sentence. A line that would read the same under a
//      different belief has not earned its place.
//   2b. IT IS A THOUGHT, NOT AN ENTRY. The first pass wrote these as two
//      sentences, the first repeating the mechanism `but` had already given.
//      Cutting that left one clipped statement of fact per line, which was
//      worse: Simone called it «sintetiche, ma a mo' di robotico, tabella
//      senza vita», and he is right, a table of facts is the thing this
//      project exists to be the opposite of. A line here puts the reader
//      somewhere, turns on something they did not expect, and lands on a
//      consequence they can picture. Length is not the measure. Every word
//      has to be motivating, intriguing or clarifying, and any word that is
//      none of those comes out whatever the total.
//   3. It is true. Every number and every claim in this file was checked, and
//      where a check could not be made the line says less rather than more.
//      Nothing here is a flourish: the reader is being told why to care, and
//      a reason that turns out to be invented is worse than no reason.
//
// It is a separate file rather than a `world` field inside misconceptions.js
// on purpose. That file is the vocabulary the learner model is written in, it
// is loaded wherever an answer is graded, and it is the one file in this
// project that must not grow a second job. This one is read only by the
// surfaces that show a reader their own beliefs.

export const BELIEF_WORLD = {

  // ── chapter 1 ─────────────────────────────────────────────────────────
  "disc-never-negative":
    "You are aiming a ball over a wall and solving for where the two meet. A negative discriminant is the answer: it clears. Force the sign and you get two impact points on a wall nothing ever touched.",
  "disc-forgets-4ac":
    "This is how a game decides whether a bullet has hit a sphere. Keep only b² and every shot reports a hit, including the ones that sailed past the target and off the map.",
  "root-is-the-constant":
    "Nine square metres of floor, and the walls are three metres, not nine. The carpenter who orders by the 9 finds out when three times too much skirting turns up at the door.",
  "factor-signs-equal-root-signs":
    "Build the brackets from the signs you can see and the curve you have written down crosses zero at the mirror image of where it really does. Your break-even month comes out on the wrong side of the year.",
  "factor-ignores-sum":
    "Two conditions, not one, is what makes factoring a search instead of a lookup. Match the product alone and the x term comes out wrong while everything on the page still looks tidy.",
  "vieta-sum-sign":
    "Engineers read the sum of the roots straight off the coefficients to see how fast a circuit settles. Drop the minus and the circuit you promised would die away quietly is the one that rings.",
  "vieta-swaps-sum-and-product":
    "Those two coefficients are what let you check an answer without solving anything, which is the only free check in the chapter. Read them off the same place and the check passes a wrong answer.",
  "vieta-forgets-leading-coeff":
    "Switch a model from metres to centimetres and nothing about the world has changed, but every root has. The leading coefficient is where that switch is being kept.",
  "always-two-crossings":
    "One crossing is the ball that grazes the rim, the rate that just reaches zero, the moment of exact contact. Insist on two and you have erased the one case engineers care about most.",
  "root-sign-from-bracket":
    "A squared bracket is how a model says distance from here, and here is the number being subtracted. Read the sign off the page and every distance you measure starts from the wrong landmark.",
  "complete-square-forgets-constant":
    "This is how you find the cheapest version of something. Skip the putting-back and you know exactly where the minimum sits and have no idea what it costs, which is the half nobody asked for.",
  "complete-square-uses-b-not-half":
    "Expanding a squared bracket doubles the middle term on the way out, so going back in you halve it. Miss that and a lens ground to your curve focuses somewhere behind the sensor.",

  // ── chapter 2 ─────────────────────────────────────────────────────────
  "larger-root-by-digits":
    "An overdraft of −3 is worse than a balance of 2, and a temperature of −3 is colder. The digit tells you the size, the sign tells you which way, and only the pair names a position.",

  // ── chapter 1 ─────────────────────────────────────────────────────────
  "square-root-only-positive":
    "A spec that caps the squared error at 36 allows the part six under or six over, which is exactly why it is written as a square. Keep only the plus and half of the failures walk out of the factory with your signature on them.",
  "forgets-to-take-root":
    "An area of 36 square metres is a six metre square. Treating it as 36 metres is the difference between a room and a street, and the arithmetic will not stop you.",
  "difference-used-unsquared":
    "Every spread in statistics is built out of squared differences, from a standard deviation to the error a fitting routine is trying to kill. Feed in the gap unsquared and your spread is the square root of the truth.",
  "stops-before-last-step":
    "Nobody is paid for 4k. This is how a page of perfectly correct work still arrives as a wrong answer, and why it is so hard to spot when you reread it.",
  "answers-the-other-quantity":
    "You chose the letter. The question chose the quantity, and they were never the same thing. It is the commonest way flawless algebra scores zero, in an exam and in a report.",

  // ── chapter 2 ─────────────────────────────────────────────────────────
  "inside-vs-outside":
    "Safe between these two speeds, and dangerous outside them, are different instructions to a pilot. Nothing in the arithmetic will tell you which one you meant. That is decided before you start.",
  "forgets-the-other-arm":
    "A tolerance band fails on both sides, too small and too large. Keep one arm and half the defective parts walk past inspection with your certificate attached.",
  "and-instead-of-or":
    "Under 18 or over 65 is a group of people. Under 18 and over 65 is nobody at all, and the query comes back empty while you go looking for a problem with the database.",
  "confuses-smallest-largest":
    "A solution set has two ends and the question always wants one of them, the earliest date it works or the latest. Read the other end and you have answered something nobody asked.",
  "strict-inequality-keeps-its-endpoint":
    "A bridge rated to carry under 40 tonnes is not rated to carry 40. Strict and non-strict are the difference between a limit you may reach and one you may not, and every safety standard is written on it.",
  "confuses-x-with-y":
    "The input and the output are free to disagree, which is the whole reason a function is interesting at all. A perfectly positive quantity can be losing you money on every unit.",
  "square-plus-positive-can-be-negative":
    "No solution is a finding, not a failure. An optimiser told to drive a sum of squares below zero has been asked for something impossible, and the right thing to do is say so and stop.",
  "minimum-counts-as-below":
    "A component at its best-case temperature can still be over the limit, and a design signed off on the best case fails everywhere else.",
  "ignores-sign-of-a":
    "Flip the leading coefficient and every region on the line flips with it. Same two break-even points, and you have drawn the loss curve instead of the profit one.",
  "delta-condition-reversed":
    "A control system is stable exactly when this condition holds. Read it backwards and you have certified the one design that oscillates, with the arithmetic agreeing all the way.",
  "delta-zero-vs-negative":
    "That single touching point is not a curiosity. It is the critically damped case, the fastest a thing can respond without overshooting, and engineers aim at it on purpose.",
  "boundary-instead-of-interval":
    "This is the difference between knowing that ice melts at zero and knowing which temperatures keep your freezer safe. One is a single number, the other is the range you actually live in.",

  // ── chapter 1 ─────────────────────────────────────────────────────────
  "ignores-linear-term":
    "Assume it is not there and you have answered, carefully and correctly, a question about a curve nobody drew.",

  // ── chapter 2 ─────────────────────────────────────────────────────────
  "square-read-as-linear":
    "Squaring throws the sign away, which is exactly why a least-squares fit treats an error of −3 and an error of +3 as the same mistake. The bracket and its square are not the same object.",
  "nonneg-confused-with-nonpos":
    "A tolerance written this way permits exactly one value, and that is almost never what the author meant.",
  "length-from-one-endpoint":
    "Length is a difference, which is why a journey from −1 to 3 covers 4. Measure from the far end alone and a timeline from 15 BC to AD 15 comes out as fifteen years.",

  // ── chapter 3 ─────────────────────────────────────────────────────────
  "satisfies-one-equation":
    "A delivery route that meets the weight limit and ignores the volume limit is a van that cannot be loaded.",
  "subtracts-before-scaling":
    "Subtract them as written and both unknowns survive the operation. That is a computer doing work, reporting success and solving nothing, which is the worst of the three outcomes.",
  "left-side-is-the-equation":
    "An equation is one claim stretched across both sides. Scale a recipe on the ingredients and leave the yield alone, and you have cooked for the wrong number of people.",
  "two-equations-always-cross":
    "Two sensors that never agree, two formulas that turn out to have been the same formula all along. Both of those happen constantly, and neither has a crossing point.",
  "two-formulas-cannot-agree":
    "Supply and demand disagree at every price except one, and that one price is the market. Rules that conflict almost everywhere still have to meet somewhere, and the meeting is the answer.",
  "slots-dont-matter":
    "A position is not a number, it is a number in a slot. Latitude and longitude swapped puts a shipping container in the middle of the wrong ocean, and the arithmetic never complains.",
  "cancelling-is-the-licence":
    "That is what lets a solver make a million combinations and check none of them.",
  "combining-can-lose-the-answer":
    "That is the reason a computer can run elimination on a million equations and never once verify the result.",
  "near-miss-counts":
    "There is no partial credit here. Nearly satisfies is how a structure passes one check, misses another by a little, and falls down anyway.",
  "aims-at-the-wrong-column":
    "Aiming at the mismatch is effort that cannot remove anything, however long you spend on it.",
  "adding-is-the-default":
    "Pick by habit instead of by looking and a correct method produces a wrong line.",
  "pouring-uses-up-the-equation":
    "Half an answer is not an answer to a question that asked for both.",
  "tidier-means-closer":
    "Substitution usually makes the numbers uglier while making the problem smaller, and that is it working. Progress in algebra is counted in unknowns removed, never in digits saved.",
  "det-reads-the-constants":
    "It is built from the coefficients and nothing else, which is why a structural model tested against a hundred different loads factors the matrix once and reuses it for all hundred.",
  "matrix-form-is-only-notation":
    "Separating what stays from what changes is the whole gain. It is why a graphics card applies one transformation to a million points, and why a solver inverts the matrix once and lives off it all day.",

  // ── chapter 4 ─────────────────────────────────────────────────────────
  "degree-from-any-number":
    "At large inputs the top term is the only thing left standing and everything else is decoration. It is why a cubic algorithm loses to a quadratic one at every size of input you will ever meet.",
  "divides-term-by-term":
    "Long division of ordinary numbers carries for the same reason, and no spreadsheet can do it column by column.",
  "substitutes-without-the-signs":
    "Lose it and a root test reports nothing at a number that is a root, so the search for the one value that works finds none.",

  // ── chapter 5 ─────────────────────────────────────────────────────────
  "no-restriction-unless-stated":
    "A program that divides without checking for zero is one data row away from a crash, and nobody wrote that rule down there either.",
  "root-and-fraction-ask-the-same":
    "One leaves a hole in your data, the other leaves a region where the model has nothing to say.",
  "machine-sees-x-not-the-bracket":
    "A machine only ever sees what it is handed, which is the entire idea behind a pipeline. Every image filter, audio effect and compiler pass works because each stage knows nothing about the one before it.",
  "composition-order-ignored":
    "Rotate then move lands somewhere different from move then rotate. A robot arm handed those two instructions the wrong way round arrives somewhere nobody intended, confidently.",
  "inner-value-is-the-answer":
    "Report it and a two-stage conversion hands back Celsius to a question that asked for Fahrenheit.",
  "even-and-odd-are-one-symmetry":
    "They are two different symmetries and the difference is physical. An even signal is unchanged in a mirror, an odd one is turned upside down by it, and a loudspeaker cone never confuses the two.",
  "inverse-is-the-rule-run-forwards":
    "Which input produced this output is the question every decoder, every unit conversion and every password check is really asking. It has an answer only when nothing was thrown away on the way out.",
  "constant-is-decoration":
    "A constant is sea level in an altitude reading and the zero point on a thermometer. Shift it and every number anybody reports moves with it, while the shape of the curve does not change at all.",
  "two-functions-not-one":
    "Tax brackets, postage bands and shipping rates are all one function written in pieces, and the conditions are what make it one. Every input satisfies exactly one of them, which is the point.",
  "approach-is-arrival":
    "A disc brake approaches a stop and the model has nothing at all to say at the stop itself, where the arithmetic reports zero over zero. Settling against a value is not landing on it.",

  // ── chapter 6 ─────────────────────────────────────────────────────────
  "counts-terms-not-gaps":
    "Ten fence panels need eleven posts, and every closed form in this chapter is built on that one off-by-one.",
  "first-term-not-counted":
    "Leave it out of a repayment schedule and the loan comes up exactly one payment short and never closes.",
  "endless-means-unbounded":
    "How many terms there are settles nothing. How fast they shrink settles everything, which is why a bouncing ball manages infinitely many bounces in a finite number of seconds.",
  "verdict-read-off-the-visible-run":
    "The opening of a sequence is not its verdict, because the answer is decided by what is still coming. Every forecast that extrapolated the visible run learned that the expensive way.",
  "difference-read-as-ratio":
    "A wage rise of £50 and a rise of 5 per cent mean the same thing to one person in the room and nothing like it to everybody else.",
  "equal-shares-per-step":
    "Equal shares per step is what adding does. Growth that multiplies spreads as a root instead, which is why a threefold rise over three years is nowhere near a hundred per cent a year.",

  // ── chapter 7 ─────────────────────────────────────────────────────────
  "a-zero-in-the-fraction-makes-it-zero":
    "Zero over zero is the one shape in arithmetic that can come out as anything at all, which is exactly why it is useful. Every derivative ever taken is a zero over a zero that turned out to have an answer.",
  "limit-is-the-value-at-the-point":
    "That ban is the only reason a speedometer can show you a speed at an instant, when at a single instant nothing has moved.",
  "limit-is-the-approach-point":
    "Where you are standing and what you are reading are two different numbers. Confusing them is answering a question about the temperature with the time of day, politely and precisely.",
  "a-break-means-the-sides-disagree":
    "Both sides can still be heading for the same number, which is the difference between a hole you can fill and a jump you cannot.",
  "two-limits-need-not-agree":
    "Two destinations are not a limit, they are a jump, and a jump is physically real: the pressure across a shock wave, the price the instant a market opens.",
  "x-grows-so-the-expression-grows":
    "Growth on top gets spent cancelling growth underneath, so a ratio can climb for ever and never pass 2. That is how a population settles at a carrying capacity instead of exploding.",
  "one-coefficient-instead-of-the-ratio":
    "That single number is what a system settles down to after everything transient has died away, which is usually the only thing anybody wanted.",
  "no-limit-in-a-factor-kills-the-limit":
    "A shrinking envelope silences a signal that is still wobbling exactly as fast as it ever was.",
  "standard-limit-recalled-not-checked":
    "The small-angle approximation behind every optics calculation is one of them, and it is only true at the right order.",
  "bottom-to-zero-means-it-blows-up":
    "When both thin out at the same rate the ratio settles, and that balance is what every rate of change in physics actually is.",

  // ── chapter 8 ─────────────────────────────────────────────────────────
  "reads-the-other-coordinate":
    "Swap them and a plotted route lands in the sea, which is exactly how latitude and longitude errors happen.",
  "triangle-side-before-scaling":
    "Skip the division and every distance you work out from an angle is wrong by a factor of two.",
  "one-triangle-for-every-angle":
    "Those two are why 30, 45 and 60 degrees turn up in every roof and every bolt head ever made.",
  "double-angle-identity-swapped":
    "Mix them and a signal mixer produces a tone nobody asked for.",
  "double-angle-drops-the-two":
    "Lose it and the amplitude comes out halved, which in an audio chain is six decibels of sound that should be there and is not.",
  "identity-not-a-constant":
    "It is the one thing in trigonometry that never moves, and every other identity leans on it.",
  "first-quadrant-is-the-whole-circle":
    "A motor controller that believes otherwise drives the shaft one way only.",
  "ratio-either-way-up":
    "A gradient and a pitch are the same two numbers the other way up, and builders and mathematicians have argued over which is which for centuries.",
  "operations-split-over-sums":
    "This is the most expensive assumption in all of mathematics, and the reason 3 and 4 give a side of 5 and not 7.",

  // ── chapter 9 ─────────────────────────────────────────────────────────
  "distance-adds-the-legs":
    "Three across and four up is a straight five, which is why cutting the corner across a park saves real distance. The diagonal is always shorter than the two sides and longer than either one.",
  "slope-skips-the-division":
    "It is why a road sign says one in ten and not a height in metres.",
  "slope-upside-down":
    "Turn the fraction over and the undefined case would have to be a flat road, which it plainly is not.",
  "halved-one-time-too-many":
    "In a land survey that is an acre of somebody else’s field.",
  "skips-the-halving":
    "Skip it and the area you report belongs to a shape with twice the corners.",
  "answer-is-already-on-the-page":
    "A midpoint is a place no measurement ever visited, and in a search for something lost between two sightings it is the first place anybody looks.",
  "coefficient-read-as-position":
    "Put the input at zero and the steepness term vanishes completely, which is why the intercept is the one number a multiplier cannot touch.",
  "right-side-is-the-radius":
    "Read it straight off and a five metre turning circle gets drawn as twenty-five.",
  "right-angle-ignores-the-minus":
    "A set square has that negative reciprocal built into it in brass, and a corner marked without the minus is not a corner.",

  // ── chapter 10 ─────────────────────────────────────────────────────────
  "power-count-off-by-one":
    "A stack of ten sheets has nine gaps, and a doubling that reaches 1024 took ten steps, not eleven.",
  "log-as-division":
    "How big a share is and how many times you doubled are different questions with different answers. Only the second one explains why searching a million records takes about twenty steps.",
  "divides-by-the-base-not-its-log":
    "Divide by the base itself and a half-life comes out wrong by a factor nobody notices until the doses stop working.",
  "base-and-argument-swapped":
    "The gap between 3 and a third is the gap between a program that finishes and one that does not.",
  "log-passes-the-operation-through":
    "Changing the operation is the entire point of a log, and it is why slide rules worked. Sliding two lengths together adds them, adding logs multiplies the numbers, and three centuries of navigation ran on that.",
  "log-rules-swapped":
    "Swap them and a sum of decibels turns into a difference, which is the same sound getting quieter instead of louder.",
  "quotient-of-logs-is-log-of-quotient":
    "One asks about a ratio, the other changes the scale you are measuring on. It is the difference between comparing two earthquakes and switching from Richter to something else entirely.",
  "exponent-is-a-multiplier":
    "It is why compound interest beats simple interest, and why an epidemic is not a queue.",
  "power-and-value-interchangeable":
    "Every password hash in the world depends on one of those being easy and the other impossible.",

  // ── chapter 11 ─────────────────────────────────────────────────────────
  "adds-instead-of-multiplying":
    "That is why a menu with a handful of options can advertise thousands of combinations and be telling the truth.",
  "order-counted-when-none-was-asked":
    "A podium cares who came first and a team does not, and the ratio between the two counts is exactly the correction.",
  "multiplying-stops-early":
    "A run that stops early is not approximately right, it is smaller by every factor it skipped, which is how 120 gets reported as 20.",
  "pool-never-shrinks":
    "Whether the pool shrinks is the difference between a password that may repeat characters and a lottery draw that may not, and the counts are nowhere near each other.",
  "corrects-only-one-repeat":
    "It is why the anagrams of a word collapse so fast once letters repeat, and why shuffling identical tiles is not a shuffle at all.",
  "overcount-needs-no-correction":
    "Reaching everything is not the same as reaching everything once. Counting the people who play both sports twice is how a club with 26 members confidently reports 33.",
  "edge-case-not-counted":
    "At least two includes two, and a pizza with no toppings is still on the menu.",
  "at-least-means-exactly":
    "Every specification written that way means it, which is why it is written that way.",
  "combination-is-the-default":
    "Gold, silver and bronze break the first, a PIN breaks the second, and each one changes the count enormously.",

  // ── chapter 12 ─────────────────────────────────────────────────────────
  "outcomes-equally-likely-by-default":
    "A total of 7 on two dice is six times likelier than a total of 2, and the two of them look equally innocent sitting on the page.",
  "denominator-need-not-be-the-whole":
    "Get it wrong and you can report a chance above 1, which is the arithmetic refusing to lie for you.",
  "complement-swapped-for-the-event":
    "Counting the easy side is the standard trick, and forgetting to take it off one is the standard way the trick fails.",
  "and-confused-with-or":
    "And needs both at once, so it is always at most as likely. Any answer outside those two bounds is wrong before you check it.",
  "condition-does-not-change-the-whole":
    "The red ball is in your hand and not in the bag any more, and that is why the second draw is a different question from the first.",
  "extra-flips-leave-the-chance-alone":
    "It is why a run of five heads is surprising and a run of two is not.",
  "counts-the-result-not-the-ways":
    "Count the result once and you have flattened the middle of a bell curve into a straight line.",
  "average-describes-a-single-trial":
    "That is the whole of the gambler’s fallacy, and a roulette table prints the last dozen numbers because people cannot believe it.",

  // ── chapter 13 ─────────────────────────────────────────────────────────
  "i-squared-is-positive":
    "Refuse it and half of electrical engineering has no language to be written in.",
  "i-squared-stays-imaginary":
    "That crossing is how an alternating current, which only ever goes round and round, delivers real heat into a radiator.",
  "i-squared-is-nothing":
    "Drop it and an impedance calculation loses the resistance entirely, leaving a circuit that cannot dissipate anything at all.",
  "adds-the-points-instead-of-subtracting":
    "A gap is a subtraction, on the complex plane exactly as on a map.",
  "parts-add-into-one-number":
    "It is the same reason three blocks east and four blocks north leaves you five blocks from home and not seven.",
  "sign-does-not-move-the-point":
    "In a signal that is a phase shift, and a phase shift is audible.",
  "part-labels-interchangeable":
    "Two numbers with the parts swapped are two different points, a reflection apart, and only one of them answers the question.",
  "lengths-follow-angles":
    "That split is the whole reason one complex multiplication can describe a thing that is spinning and growing at once, which is every oscillation in physics.",

  // ── chapter 14 ─────────────────────────────────────────────────────────
  "lengths-subtracted-instead-of-squares":
    "It looks like arithmetic done properly, and the diagonal brace you cut to that length will not reach the corner.",
  "sides-add-like-lengths":
    "The hypotenuse is the shortcut, and the gap between the two is exactly why a diagonal path through a square is worth taking.",
  "area-grows-in-step-with-length":
    "A pizza twice the diameter is four times the pizza, and doubling a photograph’s width quadruples the ink.",
  "area-formula-constant-is-decoration":
    "The π is how much more a circle holds than the square on its radius. Drop either and everything you order is out by a fixed factor.",
  "adds-where-it-should-multiply":
    "One of them buys the skirting board and the other buys the carpet, and the same slip fences a field when it meant to plant it.",
  "angle-sum-is-a-number-to-recall":
    "See that once and you never have to remember the number for any polygon again.",
  "a-crossing-makes-four-equal-angles":
    "A surveyor measures one angle at a crossing and knows the other three, and that works because the guarantee is a straight line and not a right angle.",
  "any-two-angles-make-a-straight-line":
    "Assume otherwise and a roof truss gets cut to the wrong angle.",
  "centre-and-rim-see-the-same-angle":
    "A camera anywhere on the circle frames the same two posts identically, which is how a lost viewpoint gets found again.",
  "inscribed-angle-doubles-the-central":
    "The centre sits closest to the arc, so it holds the larger angle. Double instead of halve and the answer can run past a full turn, which is the arithmetic telling you the picture was wrong.",

  // ── chapter 15 ─────────────────────────────────────────────────────────
  "one-test-fits-every-divisor":
    "Know where each one comes from and you never have to guess again.",
  "whole-numbers-not-primes":
    "Two gears with 12 and 18 teeth meet the same pair of teeth again after 36 have passed, not 216. The primes they share set that cycle, so multiplying the two counts predicts a service interval six times too long.",
  "stops-at-a-common-divisor":
    "Only the greatest one carries every prime the pair shares at full strength, which is what reduces a fraction in a single step instead of four.",
  "gcd-and-lcm-swapped":
    "Gears meeting again and two timetables coinciding are the other kind, and that one always lands at or above both numbers rather than below.",
  "everything-reduces-by-the-modulus":
    "The exponent may not, because it counts multiplications, and reducing it collapses a cryptographic key into nonsense.",
  "powers-come-back-to-one":
    "Finding where in the lap you are is the single step that turns an astronomically large power into a one-line answer.",
  "prime-is-a-search-that-comes-up-empty":
    "Prime means exactly two divisors, which is a definition and not a hunt that failed, and the hunt itself stops at the square root. One half keeps factorisation unique, the other makes primality testing fast enough to secure the internet.",

  // ── chapter 16 ─────────────────────────────────────────────────────────
  "rate-times-term":
    "Over thirty years that gap between adding and compounding is most of a pension.",
  "rate-applied-once":
    "It is why a one per cent annual charge quietly takes about a quarter of a long-term investment.",
  "returns-subtract":
    "Up fifty and down fifty leaves you a quarter down, which is why a fund’s average return is not what its investors got.",
  "schedule-does-not-matter":
    "Interest credited earlier starts earning earlier, so the same quoted rate pays two different amounts. That is the entire reason lenders are made to publish an annual equivalent rate next to the headline one.",
  "money-earns-from-arrival":
    "The last payment into a savings plan has earned nothing, which is why the total is never the simple sum times a growth factor.",
  "factor-direction-does-not-matter":
    "Every valuation of a business, a bond or a lease rests on getting that direction right.",

  // ── chapter 17 ─────────────────────────────────────────────────────────
  "x-and-t-interchangeable":
    "The parameter has to be recovered before it can be used, because the two are related and not equal. In animation it is the clock and x is where the thing is, and confusing them is confusing the time with the place.",
  "trig-pair-is-always-unit":
    "The multiplier is the reach, so two different multipliers draw an ellipse and not a circle. That is the difference between a wheel and a cam, and a cam is what opens the valves in an engine.",
  "slope-ratio-inverted":
    "Upside down it tells you how far across you went per unit up, which on a nearly flat stretch is an enormous number where a tiny one belongs.",
  "minus-sign-is-decoration":
    "In a velocity it is the difference between arriving and leaving.",

  // ── chapter 18 ─────────────────────────────────────────────────────────
  "minus-is-just-punctuation":
    "Drop it inside a dot product and two surfaces facing away from each other get reported as facing the same way.",
  "dot-product-is-already-the-answer":
    "That is why a lighting calculation normalises its vectors before it trusts the result.",
  "length-is-the-parts-added-up":
    "It is Pythagoras one dimension further on, and how a GPS turns three differences into one distance.",
  "third-coordinate-does-not-count":
    "Leave it out and a flight path is worked out as though aircraft could not climb.",
  "plane-is-fixed-by-its-points":
    "The tilt has to arrive separately, which is why a surveyor needs three points and not two to define a surface.",
  "all-vector-products-are-one-move":
    "One returns a single number, one returns an arrow at right angles to both, one returns a displacement. They do not even agree on what comes back, and picking by habit is how a torque calculation returns a scalar.",
  "cross-product-ignores-the-angle":
    "Two arrows pointing the same way span nothing, and a hinge pushed along its own axis does not turn.",

  // ── chapter 19 ─────────────────────────────────────────────────────────
  "examples-count-as-proof":
    "Every case you did not try is carrying the full risk still, which is why a program that passes a thousand tests can fail on the next input. The industries that cannot afford a failure pay to prove instead of test.",
  "base-case-is-enough":
    "Every recursive function ever written is an induction, and one that checks only its starting condition is a crash waiting for a larger input.",
  "converse-comes-free":
    "It is the error behind every false positive: positive when you are ill is not the same claim as ill when the test is positive.",
  "negation-leaves-the-shape-alone":
    "It is why a contract clause and its denial have to be drafted carefully, and why a misplaced not returns the opposite of what you searched for.",
  "unproved-means-undecided":
    "The encryption protecting your messages is either safe or broken right now, today, regardless of what anybody has managed to prove about it.",
  "assumes-what-it-proves":
    "It is the commonest flaw in an argument that feels completely convincing, in mathematics and in everything else.",

  // ── chapter 20 ─────────────────────────────────────────────────────────
  "possible-looking-means-possible":
    "A colouring argument rules out every arrangement at once, which is how you prove a tiling is impossible instead of searching for ever.",
  "left-free-means-undetermined":
    "Unspecified is not the same as undetermined. A point free to slide anywhere on a circle, and an angle that refuses to change as it slides, is the kind of fact that collapses a whole problem in one line.",
  "pigeonhole-is-about-even-spread":
    "More items than boxes forces some box to hold two, which is why any two people in a city share a hair count and why a hash table must handle collisions.",
  "equality-case-is-an-accident":
    "Equal values are where a bound is actually met, which is why an optimum is almost always a symmetry. A fixed sum releases its largest product at the midpoint, and a soap film finds its shape for the same reason.",
  "the-tool-needs-special-numbers":
    "The pigeonhole principle asks nothing of the boxes except that there are fewer of them than items, and a statement that assumes almost nothing applies almost everywhere.",

  // ── chapter 21 ─────────────────────────────────────────────────────────
  "derivative-is-the-same-function":
    "Position and speed are two separate readings, which is why a car carries both a milometer and a speedometer.",
  "exponent-does-one-job":
    "Lose either half of the move and the rate you report is wrong by a factor that grows with the power, so the bigger the thing you are modelling, the further out you are.",
  "chain-rule-inner-at-speed-one":
    "It is a unit conversion that drops the conversion: the answer comes out looking reasonable and is wrong by whatever the inside was doing.",
  "product-rule-single-term":
    "Revenue is price times quantity, and when both are changing you need both terms to know which way revenue is actually going.",

  // ── chapter 22 ─────────────────────────────────────────────────────────
  "integral-reads-f-at-the-bounds":
    "The integral is asking for an accumulator, which is why a flow meter reports litres and the tap reports litres per second.",
  "divides-by-the-old-exponent":
    "Integrate a cubic flow and dividing by the 3 you can see rather than the 4 you land on reports a third more volume than ever went down the pipe. Every total built that way inherits the factor, and nothing downstream will query it.",
  "raises-the-power-and-stops":
    "Skip it and every distance you work out from a speed comes out too large, by more as the power grows.",
  "integrating-is-differentiating-again":
    "Differentiating and integrating undo each other, and that one fact is the reason the whole subject hangs together.",
  "trig-antiderivative-signs-guessed":
    "Get a sign wrong in an oscillation and your model is a quarter of a cycle out of step, which in a power grid is a serious fault.",
  "reverses-the-subtraction":
    "Area is gathered from left to right, so it is the later reading minus the earlier one, exactly the way a bank statement works out what came in.",
  "exponential-treated-as-a-constant":
    "Pull it outside and you have told the integral that the fastest-moving thing in the expression is standing still. On a dose infused while it decays that is the one term that cannot be held fixed, and the total comes back for a different drug.",

  // ── chapter 1 ─────────────────────────────────────────────────────────
  "vertex-drops-the-minus":
    "The vertex is where a projectile is highest and where a cost is lowest. Lose the minus and both of those moments land on the wrong side of the start.",
  "4ac-sign-ignored":
    "In a model of when a balance crosses zero, it widens the very window you were trying to pin down.",
  "forgets-to-divide-by-2a":
    "There is a free check that catches it every time: the two roots have to sit either side of the vertex, and yours will not.",
  "optimum-is-not-the-square":
    "Fix the fence and the square is the field with the most grass in it. The same argument is why a soap bubble is a sphere. Nature finds the optimum whether or not anybody believes in it.",
  "perimeter-read-as-one-pair":
    "Read it as a pair and you order double the fence and still get the field wrong.",

  // ── chapter 21 ─────────────────────────────────────────────────────────
  "ignores-the-free-side":
    "Every real optimisation has a constraint like this, and the constraint is usually where the interesting answer is.",
  "optimum-is-always-a-square":
    "A tin of beans is not the shape that uses least metal, because the lid and the base cost more than the curved side, and the answer moves with the price.",
  "quotient-differentiated-top-and-bottom":
    "Differentiating top and bottom separately is a different rule with a licence attached, and the licence is a zero over zero. Used where it does not apply it hands back a number that looks perfectly reasonable.",
  "lhopital-differentiates-the-quotient":
    "Differentiating the whole fraction is harder work answering a different question.",

  // ── chapter 22 ─────────────────────────────────────────────────────────
  "log-integral-starts-from-zero":
    "The log of 0 does not exist at all, which is why an integral of one over x can never start at the origin.",
  "reads-the-integrand-as-the-answer":
    "A height of about a half sustained over a stretch gathers a total unrelated to the half, which is the difference between a dose rate and a dose.",

  // ── chapter 3 ─────────────────────────────────────────────────────────
  "picks-the-other-unknown":
    "This is how a complete, correct solve still puts a wrong number in the summary.",
  "splits-the-total-evenly":
    "The money is what pins the mix, and assuming halves gives a breakdown that looks plausible and is wrong.",

  // ── chapter 4 ─────────────────────────────────────────────────────────
  "rational-root-lists-swapped":
    "The numerator has to divide the constant and the denominator the leading coefficient, because of where each one has to clear. Swap them and you test every candidate except the one that was waiting for you.",
  "rational-root-must-be-whole":
    "The theorem says rational, and with a 2 in front of the leading term a root of three halves is as legitimate as a 3. Insist on whole numbers and a factorisation that was there all along is declared impossible.",

  // ── chapter 13 ─────────────────────────────────────────────────────────
  "conjugate-negates-the-wrong-part":
    "It is the move that strips the complex part out of a denominator, and it only works because the reflection is exactly that one.",
  "conjugate-flips-both-signs":
    "A polynomial with real coefficients cannot tell i from −i, so its complex roots always arrive in mirror pairs. Every one of them, always, which is why a real filter never carries a single complex pole.",

  // ── chapter 4 ─────────────────────────────────────────────────────────
  "cancelled-factor-is-the-asymptote":
    "Cancelling is precisely the thing that removes the blow up, and what is left behind is a hole, not a wall. A plotting routine that calls it an asymptote draws a vertical line through empty space.",
  "every-zero-of-the-bottom-is-an-asymptote":
    "This separates a value a system cannot survive from one it merely cannot be told about, and a controller treats those two completely differently. Only the zeros the numerator does not cancel are walls.",

  // ── chapter 6 ─────────────────────────────────────────────────────────
  "constant-sequence-is-not-arithmetic":
    "A flat line is the arithmetic sequence that matters most in practice: the steady dose, the fixed payment, the level that holds. Ruling it out would rule out most of what sequences are used for.",

  // ── chapter 7 ─────────────────────────────────────────────────────────
  "continuity-is-about-being-defined":
    "A sensor that jumps between two readings has a value at every instant and is still unusable, because what makes it usable is the two sides agreeing.",

  // ── chapter 9 ─────────────────────────────────────────────────────────
  "equal-denominators-read-as-circle":
    "Every planetary orbit is that stretch, and the Earth’s is small enough to look like a circle and large enough to make seasons.",

  // ── chapter 10 ─────────────────────────────────────────────────────────
  "amplitude-read-as-energy":
    "The energy goes up about 32 times per point, which is why two points on the Richter scale is a thousand times the energy and not a hundred.",
  "richter-is-linear":
    "It is why magnitude 6 and magnitude 8 are the difference between a damaged town and a flattened region.",

  // ── chapter 11 ─────────────────────────────────────────────────────────
  "binomial-forgets-the-coefficients":
    "Both numbers in the bracket get raised to powers of their own. Skip them and a probability model is wrong by a factor that grows with every term you write down.",
  "divides-by-the-wrong-orderings":
    "For four that is 24 and not 4, so the two answers differ by a factor of six.",
  "ordered-count-is-the-set-count":
    "Picking a relay team and deciding who runs which leg are two separate jobs, and coaches treat them as two separate jobs for a reason.",

  // ── chapter 12 ─────────────────────────────────────────────────────────
  "one-side-counted-for-both":
    "Thirty-four per cent is one side of the mean only, and a band reaching both ways adds two halves. That is why 68 is the number quoted for one standard deviation and 34 is not.",
  "one-sigma-read-as-two":
    "One standard deviation is about 68 per cent, two is about 95. Those two numbers decide whether a manufacturing tolerance lets through one part in three or one in twenty.",

  // ── chapter 13 ─────────────────────────────────────────────────────────
  "bounded-orbit-means-whole-numbers":
    "The Mandelbrot set is drawn by running that test a few million times, and neatness is never the test.",

  // ── chapter 15 ─────────────────────────────────────────────────────────
  "mod-returns-the-divisor":
    "That one guarantee is what makes a hash table work at all.",
  "digit-sum-rule-read-backwards":
    "Divisibility runs downhill through the factors, always, and that is what makes the digit sum worth checking.",
  "prime-exponents-guessed":
    "There is exactly one right answer, and that is unique factorisation doing its job.",
  "divisor-count-counts-primes":
    "It is the same counting as a menu of independent options, which is why the exponents plus one get multiplied together.",

  // ── chapter 16 ─────────────────────────────────────────────────────────
  "rule-of-72-multiplies":
    "At nine per cent your money doubles in eight years, and you can check it on the back of a receipt.",
  "risk-adds-like-money":
    "Risk adds in squares when two holdings move independently, so two twenty per cent swings combine to about fourteen. That gap is diversification, and it is the only free lunch anybody has found in finance.",

  // ── chapter 17 ─────────────────────────────────────────────────────────
  "parametric-reads-as-a-graph":
    "The parameter is not an axis at all here. It drives both coordinates at once and a point moves, which is why this is how every animation, every orbit and every robot path is actually written down.",
  "eliminating-is-substituting-zero":
    "It is the track rather than the ride along it, which is why a crash test asks for the path of the car and not for where it was at four seconds.",
  "vertical-line-test-read-as-shape":
    "The test is whether one input can carry two outputs, and smoothness has nothing to do with it. A circle is smooth everywhere and fails, which is precisely why circles need parameters.",

  // ── chapter 18 ─────────────────────────────────────────────────────────
  "reads-the-wrong-axis":
    "Read the wrong one and a coordinate conversion puts the drill hole on the wrong face of the part.",
  "midpoint-keeps-the-endpoint":
    "Answer with an endpoint and you have handed back a number you were already given, which is the clue that nothing was computed.",

  // ── chapter 19 ─────────────────────────────────────────────────────────
  "cases-need-not-cover-everything":
    "It is the same gap as an untested branch in a program, and that is exactly where the bug is living.",

  // ── chapter 20 ─────────────────────────────────────────────────────────
  "square-of-a-sum-forgets-the-cross-term":
    "The middle term is where the information is hiding. It is the same slip that makes a variance come out wrong, since a variance is built entirely out of a squared sum.",

  // ── chapter 6 ─────────────────────────────────────────────────────────
  "gauss-sum-off-by-a-pair":
    "Pair the ends and a sum of a million terms becomes one multiplication. The check takes a second: the average term, times how many there are, and nothing else.",

  // ── chapter 15 ─────────────────────────────────────────────────────────
  "units-digit-cycle-misread":
    "It is the cheapest demonstration of the whole idea: an enormous question answered by a very small remainder.",

  // ── chapter 1 ─────────────────────────────────────────────────────────
  "divides-by-x-and-loses-a-root":
    "Dividing by x quietly assumes x is not zero, and zero is usually the answer that mattered: the moment of launch, the price at which nothing sells. Factor instead and nothing gets thrown away.",

  // ── chapter 2 ─────────────────────────────────────────────────────────
  "one-exception-empties-the-set":
    "A rule that holds everywhere except at a single point is how a pendulum works, how a lens works, and how almost every physical law is written.",

  // ── chapter 3 ─────────────────────────────────────────────────────────
  "determinant-adds-instead-of-subtracting":
    "The subtraction is the entire test, because it is what says whether the two lines actually cross. Add instead and a solver cheerfully reports a unique solution for a system that has none.",
  "one-solution-per-equation":
    "Two surveys of the same boundary can agree everywhere, nowhere, or on exactly one post, and the number of surveys says nothing about which.",
  "coefficient-matrix-keeps-the-constants":
    "The constants are deliberately left outside so the matrix can be questioned on its own. Its determinant says whether a crossing exists before anybody has decided what the loads will be.",
  "clearing-read-as-demand-zero":
    "Set demand to zero and you have found the price at which nobody buys, which is the opposite of a market price.",
  "scaling-misses-a-term":
    "Scale a recipe and leave one ingredient where it was, and you have written a different recipe.",
  "scales-by-adding":
    "Enlarging a photograph and cropping it are not the same operation, and only one of them leaves the faces the right shape.",

  // ── chapter 4 ─────────────────────────────────────────────────────────
  "cube-factorisation-signs-swapped":
    "Multiply the brackets back out and a swapped sign shows at once: x³ − 8 turns into something that is not x³ − 8. Leave it and a solver hands back the crossings of a curve nobody wrote, with every step after this one correct.",
  "degrees-multiply":
    "Two cubics give a sextic, not a ninth-degree curve, and getting that wrong misprices the cost of every polynomial multiplication you plan.",

  // ── chapter 5 ─────────────────────────────────────────────────────────
  "even-needs-both-symmetries":
    "Most curves in the world fail both, and that is a finding rather than a gap in the working.",

  // ── chapter 6 ─────────────────────────────────────────────────────────
  "first-term-counted-twice":
    "The error survives every reread, because every line of the arithmetic is right.",
  "radius-is-always-one":
    "For the series behind the exponential the radius is infinite, which is why your calculator will take any input at all and answer instantly. The radius is whatever the test returns, not a constant.",
  "shrinking-terms-guarantee-a-sum":
    "Ever-thinner slices can still add up to anything at all, which is why no engineer accepts a series without testing whether it converges.",
  "geometric-sum-forgets-the-one-minus":
    "It is the multiplier in economics, the total dose of a repeated medicine, and the reason two facing mirrors do not go on for ever.",

  // ── chapter 7 ─────────────────────────────────────────────────────────
  "one-sided-limit-takes-the-other-side":
    "A price reached by a rising market and the same price reached by a falling one are not the same event, and only the approach says which.",
  "constant-read-as-the-value":
    "Every term takes its turn, including the ones that look like they have nothing to do with anything. Read the constant off and you have answered what the rule does at zero, which was a different question.",

  // ── chapter 8 ─────────────────────────────────────────────────────────
  "reciprocal-names-mixed-up":
    "Navigation tables and surveying instruments are labelled with the exact one, because a borrowed name is a wrong bearing.",
  "period-multiplies-where-it-should-divide":
    "It is why a note an octave up has half the wavelength and not twice.",
  "every-quadrant-gives-a-solution":
    "Count four where there are two and a solver returns angles the mechanism cannot reach.",
  "periodic-means-every-solution-counts":
    "A tide table is a finite answer to an infinitely repeating question, and the window is the day you care about.",
  "vanishing-term-leaves-its-size":
    "At a right angle the cosine is zero and it takes the whole correction with it, which is how the cosine rule turns back into Pythagoras. Keep the term at full size and you have answered about a different triangle.",
  "vanishing-term-leaves-its-sign":
    "At a right angle the correction leaves entirely, sign and all, which is how the cosine rule turns back into Pythagoras. Keep a stray minus and the brace you cut for a square corner comes out short.",

  // ── chapter 9 ─────────────────────────────────────────────────────────
  "distance-subtracts-the-legs":
    "Subtract them and your diagonal comes out shorter than one of the walls.",
  "minus-without-the-flip":
    "A minus on its own gives a line that leans the other way and still is not square to anything.",
  "perpendicular-read-as-parallel":
    "A crossroads and a dual carriageway are two readings of the same pair of directions, and the dot product is what tells them apart.",
  "area-keeps-the-orientation-sign":
    "That sign records which way round you listed the corners, which is how a graphics card decides whether a surface is facing you. An area, though, is never negative, so the modulus is not optional.",
  "vertex-flips-both-numbers":
    "Flip the outside number too and the turning point comes back at the right place and the wrong height, which on a cost curve is the correct month beside the wrong figure in the budget.",
  "conic-read-off-one-feature":
    "An orbit that comes back and one that leaves for ever are separated by a single sign in the equation.",
  "rotation-just-flips-the-sign":
    "Negating a single coordinate is a mirror, not a turn, which is why a mirrored part cannot be bolted on where a rotated one goes.",

  // ── chapter 10 ─────────────────────────────────────────────────────────
  "inverse-pair-cancels-to-one":
    "An undo button returns you to where you were, not to nothing.",
  "power-rule-operation-guessed":
    "A log turns multiplication into addition, so a cube inside becomes a 3 in front. It is why multiplying by a thousand always adds the same amount to a decibel reading, whatever you started from.",
  "natural-log-read-as-base-ten":
    "Mix them and you get the quiet error in every growth calculation that came out plausible and was off by a factor of 2.3.",

  // ── chapter 11 ─────────────────────────────────────────────────────────
  "counting-and-chance-confused":
    "A probability is a share of something and can never pass one. Any answer above 1 is the arithmetic telling you which of the two you actually computed.",
  "complement-misses-a-case":
    "Missing one of them is how the clever route, which is usually the short one, produces a confidently wrong number.",
  "repeats-silently-forbidden":
    "Ten thousand against five thousand and forty is the whole security of a bank card.",
  "overlap-added-instead-of-subtracted":
    "Every database query on overlapping sets has to be written around this.",
  "base-and-exponent-swapped":
    "Six on-or-off toppings is two to the sixth, which is why a short list of switches makes a menu nobody can write out.",

  // ── chapter 12 ─────────────────────────────────────────────────────────
  "or-means-certain":
    "Or covers the outcomes in one or the other and nothing else, so it can be well short of certainty. Two chances that do not overlap simply add, and adding does not have to reach one.",
  "complement-read-as-certain":
    "Ruling an outcome out leaves the rest, not everything. Not rolling a six is five faces out of six: likely, not certain, and that distinction is the whole of risk management.",
  "only-the-count-shrinks":
    "Holding the denominator fixed is sampling with replacement, which is a different experiment answering a different question.",
  "conditional-multiplies-instead-of-dividing":
    "This is the step that lets a test be 99 per cent accurate and still be wrong about you most of the time.",
  "expectation-must-be-a-face":
    "No household has ever had 2.4 children, and the number of school places a country builds is worked out from exactly that kind of average.",
  "band-confused-with-half-the-curve":
    "A band around the mean is a different question entirely, and the answer is the one that reaches out in both directions.",

  // ── chapter 13 ─────────────────────────────────────────────────────────
  "parts-subtract-into-one-number":
    "Subtracting gives a number smaller than either part, which no distance has ever been.",
  "escape-read-as-a-cycle":
    "An escape never does. Telling those two apart, point by point, is what produces the most famous picture in mathematics.",
  "arguments-combined-the-wrong-way":
    "Multiply the turns instead and 50 degrees followed by 70 lands at 3500, which is nearly ten full revolutions from the answer.",
  "real-roots-are-all-the-roots":
    "The two roots off the real line are not bookkeeping. They are the frequencies the system will ring at, and the engineer who leaves them out finds out later, usually loudly.",

  // ── chapter 14 ─────────────────────────────────────────────────────────
  "hypotenuse-is-the-difference":
    "Any answer smaller than a leg was impossible before you even checked it.",
  "length-takes-the-area-factor":
    "A model at one tenth scale needs a hundredth of the paint and a thousandth of the material.",
  "squaring-read-as-doubling":
    "Carpet, paint, fabric and tiles are all sold by area, so a room four times as long on every side needs sixteen times the material. Quote it at four and the job stops halfway.",

  // ── chapter 15 ─────────────────────────────────────────────────────────
  "remainder-assumed-zero":
    "Every clock, every calendar and every scheduling loop lives on the remainders that are not zero.",
  "definition-treated-as-a-convention":
    "It is a consequence, not a choice. Let 1 in and any number could be written in infinitely many ways, and unique factorisation, which the whole subject stands on, is gone.",
  "sieve-runs-past-the-square-root":
    "That single observation cuts the work from a hundred checks to four, and it is why primality testing is practical.",
  "divisor-count-is-half-the-number":
    "Divisors are sparse, and the count comes from the exponents rather than from the size. A number in the millions can have a handful of divisors, and finding them is the hard part.",
  "large-odd-assumed-composite":
    "Not being in a times table you happen to remember is a fact about you, not about the number.",

  // ── chapter 16 ─────────────────────────────────────────────────────────
  "compounding-splits-the-rate":
    "More often is always more, which is exactly why credit cards compound monthly.",
  "discounting-confused-with-indexing":
    "One is about what the money could have earned meanwhile, the other about what prices have done since. Swap them and a project appraisal approves the wrong project with every number correct.",
  "doubling-time-from-one-hundred":
    "Use 100 instead of 72 and you overstate every doubling time by nearly forty per cent.",
  "deposits-are-the-balance":
    "Each deposit starts earning the moment it lands, so the earliest ones are worth more than their face value by the end. Adding the deposits up is the one number guaranteed to be too small.",
  "more-often-means-without-limit":
    "The ceiling it reaches is e, which is where that number comes from and why it turns up in everything that grows continuously.",
  "the-loss-is-the-whole-story":
    "Each move acts on whatever is there at the time, so a rise and an equal fall never cancel, whichever order they come in. The outcome is always a loss, and that is what volatility quietly costs.",

  // ── chapter 17 ─────────────────────────────────────────────────────────
  "eliminating-confused-with-differentiating":
    "Differentiating asks how fast the point is moving along it. A roller coaster has one track and many possible rides, and those are the two questions.",
  "landmark-wave-value-guessed":
    "Checking it on the circle takes two seconds and never goes wrong, which is why the circle is worth carrying in your head.",

  // ── chapter 18 ─────────────────────────────────────────────────────────
  "a-direction-fixes-a-plane":
    "The constant is what says which one, and that is the whole distance from the floor to the ceiling.",
  "perpendicularity-depends-on-length":
    "Perpendicular is a fact about directions alone, which is why it survives any change of units.",
  "angle-divided-by-one-length":
    "One division leaves a number that still depends on how big you drew the picture.",
  "projection-divided-by-the-wrong-length":
    "Every shaded surface in a game, and every question of the form how much of this force acts along that direction, is this one division. Get the length wrong and you are handed the arrow instead of the amount, in units of nothing.",
  "plane-constant-left-out":
    "Skip the subtraction and every point in space is reported at the same distance from every parallel plane, because the constant is the only thing that tells two of them apart.",

  // ── chapter 19 ─────────────────────────────────────────────────────────
  "step-without-a-base":
    "A chain of perfect reasoning anchored to nothing is how a plausible argument reaches an absurd conclusion.",
  "a-condition-must-be-the-only-cause":
    "Mix them up and a diagnosis, a legal test or a safety requirement gets read backwards, and the two readings call for opposite actions.",
  "every-proof-is-a-contradiction-proof":
    "Reaching for it every time is how a two-line direct argument turns into a page of nothing.",
  "converse-and-contrapositive-confused":
    "The other is the same claim and comes free with it. On the page they look almost identical.",
  "negation-swaps-the-subject":
    "Not every prime is odd needs one even prime, and there is exactly one, which is a whole argument ended by a single number.",
  "consistency-and-completeness-confused":
    "A system that proved its own unprovable sentence would not be complete, it would be inconsistent. That trade is Gödel’s result, and it is why no single formal system gets the last word on arithmetic.",

  // ── chapter 20 ─────────────────────────────────────────────────────────
  "am-gm-compares-the-numbers-themselves":
    "That single inequality is why a steady return beats a volatile one with exactly the same average.",
  "extremal-means-calculus":
    "You take the largest one and show it cannot be beaten, which is the same argument a scheduler uses to prove no better order exists.",
  "opposite-angles-assumed-equal":
    "Put all four corners on a circle and the opposite angles add to 180 instead, which is what lets a surveyor know a fourth point lies on the same circle.",
  "angles-complete-a-right-angle":
    "Reaching for the nearest familiar total is how a correct method lands on a number borrowed from a different theorem.",
  "symmetry-assumed-to-be-regularity":
    "Neat and special are different properties, and assuming one gives the other proves a general claim for one picture.",
  "euclid-number-assumed-prime":
    "The proof that there are infinitely many primes works without ever producing a single prime, and that is what makes it beautiful.",
  "size-mistaken-for-the-invariant":
    "An invariant is a quantity that survives every move, and finding one is how you prove a puzzle has no solution at all.",
  "counting-the-whole-instead-of-one-vertex":
    "A majority across the whole figure proves nothing about any single vertex. Fix one person and look only at their own connections, which is how the party of six is actually proved.",

  // ── chapter 21 ─────────────────────────────────────────────────────────
  "linear-term-dropped":
    "Drop it and a model of a cost that is falling reports it as flat, and the decision that follows is the wrong one.",
  "second-derivative-read-as-direction":
    "A car braking hard is slowing down and still going forwards, and those two facts live in different derivatives. Read the second one as direction and you report a car that has stopped.",
  "second-derivative-sign-read-backwards":
    "Read the sign backwards and the dish you build scatters the signal instead of gathering it at the focus.",
  "inner-function-differentiated-in-place":
    "On a dose that decays or a signal that oscillates, the answer is then not merely out by a factor, it is the wrong shape: the right curve for a function nobody asked about.",

  // ── chapter 22 ─────────────────────────────────────────────────────────
  "integral-hands-back-the-integrand":
    "That check is free and it has never once failed to catch the error.",
  "the-integral-is-a-number":
    "It is the reading on a water meter, and its rate of change is the flow.",
  "factor-used-twice-in-substitution":
    "Use it twice and you have double counted, inflating the answer by exactly the factor you reused.",

  // ── chapter 5 ─────────────────────────────────────────────────────────
  "inverse-flips-the-sign":
    "Coat off before jumper. The order matters far more than any sign ever could.",

  // ── chapter 6 ─────────────────────────────────────────────────────────
  "series-shape-recalled-not-built":
    "Every coefficient is computed from the derivatives at a single point, never recalled. That is the astonishing part: what a function does near one place is enough to rebuild it everywhere.",
  "factorial-loses-to-the-power":
    "That is why the series for the exponential converges everywhere, and why your calculator answers whatever you type.",

  // ── chapter 7 ─────────────────────────────────────────────────────────
  "substitutes-into-one-term":
    "Substitute into the half that still works and a perfectly real answer comes back reported as nonsense. It is how a limit that exists ends up written down as undefined.",
  "fast-wobble-means-unbounded":
    "How fast something shakes and how far it travels are independent. A tuning fork rings 440 times a second and moves almost nothing, and the sine stays between −1 and 1 however frantic it looks.",

  // ── chapter 15 ─────────────────────────────────────────────────────────
  "smallest-combination-is-the-smaller-number":
    "The smallest positive one they can reach is the greatest common divisor, and that fact is what lets a key be inverted at all.",

  // ── chapter 20 ─────────────────────────────────────────────────────────
  "cross-term-counted-twice":
    "The middle term is twice the product, and when the two factors are reciprocals that product is 1. Counting it twice is the arithmetic equivalent of paying a bill two times and not noticing.",

  // ── chapter 5 ─────────────────────────────────────────────────────────
  "the-owning-piece-settles-it":
    "That gap is where a tariff jumps by a pound at exactly the boundary, and why the people on the boundary are the ones who complain.",

  // ── chapter 19 ─────────────────────────────────────────────────────────
  "restating-is-not-trading":
    "The contrapositive swaps the two halves and negates both, and only that hands you a different thing to open with, which is the whole reason to reach for it.",

  // ── THE THIRTY-NINE THAT HAD NONE ────────────────────────────────────────
  // This file was written when misconceptions.js held 330 beliefs. It now
  // holds 369, and the thirty-nine added since arrived with no line here, so
  // the WHERE IT COSTS YOU block simply did not render for them: invisible
  // unless you put two cards side by side, and eight of the nineteen in
  // Polynomials alone. Written to the same three rules as the rest: a place
  // and not a field, the belief as the subject of the sentence, and nothing
  // claimed that is not true. Grouped by the chapter the belief belongs to.

  // ── chapter 3 ─────────────────────────────────────────────────────────
  "any-letter-is-as-good-to-isolate":
    "An engineer rearranging a pair of equations by hand goes for the letter with a 1 in front of it for the same reason a joiner cuts along the grain: every line after this one inherits whatever you start with, sevenths included.",
  "exact-method-needs-no-check":
    "Nobody checks a ledger by adding the same column a second time. Every audit anywhere is built on that one rule, and it is the rule being skipped here.",
  "zero-equals-zero-read-as-a-contradiction":
    "Read it as a contradiction and you report that there is no answer, when the arithmetic has just said there is a whole line of them. For a robot arm being told where to put its hand, those two reports could not be further apart.",
  "swapping-breaks-one-equation":
    "A sum and a product name a pair, not an order, which is why a rectangle with a known perimeter and a known area always has two answers that are the same rectangle turned on its side.",

  // ── chapter 4 ─────────────────────────────────────────────────────────
  "multiplicity-ignored-at-the-crossing":
    "Crossing the axis and touching it and turning back are the difference between a balance that goes negative and one that just reaches zero, and the exponent on the bracket is the only thing on the page that tells them apart.",
  "corner-sign-chosen-for-convenience":
    "A page of synthetic divisions looks equally tidy whichever sign went in the corner: every column adds up, and the roots it reports belong to somebody else’s polynomial.",
  "corner-number-copied-from-the-divisor":
    "This is the cheapest way there is to evaluate a polynomial, and it is what the chip in your calculator does. Feed it the number as written rather than the root and it answers a question nobody asked, very quickly.",
  "every-divisor-is-a-factor":
    "A checksum, a leap year and a pack of twelve all turn on what is left over rather than on the division coming out whole. Assuming the remainder is zero is assuming the thing you were asked to find.",
  "vieta-product-keeps-the-constant-sign":
    "Read the product of the roots with the wrong sign and a model reports that a temperature, a charge or a balance settles at +6 when it settles at −6. In every one of those the sign is the entire content of the answer.",
  "no-rational-root-means-no-root":
    "Most of the numbers that answer real questions are irrational, the diagonal of a square among them. Conclude no rational root, therefore no root, and you have declared that diagonal impossible to reach.",
  "remainder-may-match-the-divisor":
    "Change at a till follows the same rule: what you hand back has to be smaller than the coin you were dividing into. Break it and the till is still holding money that belongs in the answer.",
  "the-input-read-back-as-the-output":
    "Feed a number into a cost model and what comes back is the cost, not the number. Reading the input back out is how a spreadsheet ends up printing its own assumptions as results.",

  // ── chapter 5 ─────────────────────────────────────────────────────────
  "a-failed-inverse-cannot-be-repaired":
    "Every square root key and every arcsin on your calculator is this repair, already made: the domain was cut so the answer could be a single number. Treat the failure as final and you lose a tool that was one restriction away from working.",
  "one-direction-proves-an-inverse":
    "A key that turns the lock but will not turn it back is not a pair. Test one direction only and you ship an undo button that restores most of the document.",
  "opposite-looking-rules-are-inverses":
    "Encrypt then decrypt has to come back to the message for every message, not for the convenient one. A pair tested in one direction, on one example, has not been tested.",

  // ── chapter 6 ─────────────────────────────────────────────────────────
  "sum-formula-fits-every-series":
    "A formula used outside its range does not complain, it answers. That answer then travels, into a spreadsheet, into a report, into a decision, and nothing between here and there will ask whether the terms were shrinking.",
  "recursion-only-one-step-deep":
    "Ask a program for the fiftieth Fibonacci number the recursive way and it sets off to build all forty-nine underneath it. That walk is what a closed form buys you out of, and it is why anybody bothers to hunt for one.",
  "recursive-rule-read-as-a-formula":
    "Interest on a balance, a population next year, the payment left on a loan: all of them are written in terms of where you already are. Read one as a formula in n and you get a number instantly, and it is not the one you wanted.",

  // ── chapter 7 ─────────────────────────────────────────────────────────
  "lhopital-works-on-any-fraction":
    "Differentiate top and bottom of a fraction that was never indeterminate and out comes an answer, a wrong one, with every line looking correct and nothing downstream to flag it.",
  "continuity-demands-smoothness":
    "A bouncing ball, a rectified signal and a tax band all have corners and none of them is broken. Rule a corner out as a break and you have ruled out most of the functions the world is actually made of.",

  // ── chapter 8 ─────────────────────────────────────────────────────────
  "double-angle-parts-added":
    "No sine ever leaves the stretch between −1 and 1, so 1.4 is not a near miss, it is a number no wave can reach. Hand that to an oscillator as an amplitude and you have asked for something that does not exist.",
  "identity-always-lands-on-one":
    "Carry the 1 across to the rearranged version and a quantity that should move with the angle comes out frozen. On a roof pitch or a dish alignment that is the error nobody catches, because a constant looks like stability.",
  "three-numbers-settle-a-triangle":
    "This is the ambiguous case and it is real: a radar return, a sightline, a survey from two stations can leave two triangles standing, and nothing in the arithmetic picks between them. Report one and you have tossed a coin.",
  "sine-rule-is-the-default":
    "Two walls and the corner they make is the commonest thing anybody actually knows about a shape, and the rule that handles it is the one most people reach for second.",
  "both-rules-want-an-opposite-pair":
    "Walk the corner of a field with a tape and you come back holding two sides and the angle between them. Go looking for the opposite pair that is not there and you will conclude the field cannot be measured.",

  // ── chapter 9 ─────────────────────────────────────────────────────────
  "any-turn-pattern-will-do":
    "Every rotation on a screen runs one of these patterns. Reach for the wrong one and the picture turns the wrong way, or flips, which is how a robot arm reaches to the wrong side of itself.",
  "swapping-counts-as-turning":
    "A reflected logo reads backwards and a turned one does not, which is the whole difference. Tell a machine to turn a part and hand it a flip, and what comes out is a mirror image that will not fit.",
  "dot-product-depends-on-order":
    "The shading on every surface you have ever seen rendered is a dot product, written once, in whichever order the code happened to use. If the order mattered, half the lighting in every game would be wrong.",
  "special-case-read-as-the-reason":
    "In a survey that is a fix nobody can use, and in a dataset it is three readings that have fallen onto one line. Naming one way it could have happened is not the same as knowing which.",
  "negative-dot-means-a-small-angle":
    "A lighting calculation uses that sign to decide whether a surface faces the lamp at all. Read a negative one as a small angle and you light the back of everything in the scene.",

  // ── chapter 10 ─────────────────────────────────────────────────────────
  "two-minuses-left-uncancelled":
    "A dating lab, a pharmacist and a pathologist all read a time off this one line. The sign is the one part of the answer anybody can check at a glance, and it is the part nobody checks.",

  // ── chapter 12 ─────────────────────────────────────────────────────────
  "conditional-swap-blamed-on-accuracy":
    "This is the prosecutor’s fallacy, and it has put people in prison: the chance of the evidence if the accused is innocent is not the chance of innocence given the evidence, and a better laboratory does not close the gap.",
  "exclusive-and-independent-unrelated":
    "A risk model that calls two failures mutually exclusive and then multiplies their chances has put a positive number on something it has just said cannot happen. Safety cases get signed off on numbers like that.",

  // ── chapter 13 ─────────────────────────────────────────────────────────
  "conjugate-aimed-at-the-top":
    "Working a current out from a voltage is this division, every time, in every circuit carrying alternating current. Aim the conjugate at the top and the bottom still has an i in it, so there is no size and no phase to read off.",
  "conjugate-singled-out-by-keeping-the-value":
    "Remember the wrong reason and you reach for the wrong multiplier, and the fraction stays unreadable. A digital filter’s coefficients come out of divisions like this one, and they are no use until the bottom is a plain number.",
  "pairing-read-as-a-convention":
    "A real circuit cannot carry a lone complex root, which is why the pairing is not notation: a designer who treats it as a convention draws a filter that cannot be built out of real components.",

  // ── chapter 15 ─────────────────────────────────────────────────────────
  "euclid-algorithm-approximates":
    "Your browser runs this to set up an encrypted connection and it needs the answer exactly. An approximate gcd is not a key, it is a handshake that fails.",

  // ── chapter 22 ─────────────────────────────────────────────────────────
  "parts-keeps-the-harder-factor":
    "The total dose of a drug that decays while it is being infused is this integral. Hold on to the exponential and the next one is worse than the first; hold on to the t and it is finished in one more step.",
  "parts-choice-does-not-matter":
    "Every Fourier coefficient of a sawtooth is an integral of x against a sine, done by parts. Choose to differentiate the sine and the x grows instead of the integral closing, and the formula gives no warning either way.",

}

// The line for a belief, or null. Null is a real answer: a surface that shows
// one of these has to be able to show nothing, because a belief added to
// misconceptions.js tomorrow will arrive here a moment later, and a reader
// should never meet the word "undefined" on a page about their own thinking.
export function worldFor(id) {
  if (!id) return null
  const v = BELIEF_WORLD[id]
  return typeof v === "string" && v.length ? italianWorld(id, v) : null
}
