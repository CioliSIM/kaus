// ── misconceptions.js ─────────────────────────────────────────────────────────
// The catalogue of named beliefs.
//
// useSkillRating.js remembers SKILLS: an Elo per skill, updated by
// recordAnswer() on every practice answer. What a score cannot say is WHAT
// IS BELIEVED. "Weak at sign-analysis" is a score; "the solution of
// x² − 4 > 0 lies between the roots" is a sentence, and it is the sentence
// that can be argued with.
//
// The sentence is available because every wrong option in this app is a
// NAMED slip rather than a plausible-looking number. Most apps throw that
// away at grading time, because their distractors mean nothing. Here each
// one is evidence about a specific belief, and this file is the vocabulary
// that evidence is written in.
//
// Each entry:
//   id     stable key, also the key the learner model stores against
//   you    the belief in the learner's own voice, present tense. This is
//          what the page prints, so it has to be a claim a person could
//          argue with, never a topic ("area and length") and never a grade
//          ("weak at ...").
//   but    the one line that breaks it. Not a rule to memorise: the reason.
//   skill  the skill id (useSkillRating.js) this belief corrupts, so the
//          two models can be read side by side.
//   fix    where in Learn the belief is taken apart: { mod, slide, what }.
//          `mod` is the module number used by PRACTICE_QUESTIONS and
//          MODULE_MAP.
//
// A misconception is only listed when a real wrong option encodes it. Not
// every wrong answer earns an entry: misreading which root was asked for is
// a slip, not a belief, and inventing a belief out of it would make the map
// say things the evidence never showed.
//
// Ids are shared across modules ON PURPOSE. `root-is-the-constant` is
// offered by a Quadratic question and an Inequalities question, and a
// learner who holds it trips on both, which is the first thing this model
// can show that a per-skill score structurally cannot.

export const MISCONCEPTIONS = {

  // ── Quadratic ───────────────────────────────────────────────────────────────
  "disc-never-negative": {
    you: "A discriminant cannot come out negative, so I take whichever sign makes it positive.",
    but: "b² − 4ac is a subtraction like any other, and 4ac is allowed to be the bigger of the two. The negative answer is not a slip to correct, it is the case with no real roots.",
    skill: "discriminant",
    fix: { mod: 1, slide: 2, what: "the discriminant slide, where Δ decides how many times the curve meets the axis" },
  },
  "disc-forgets-4ac": {
    you: "The discriminant is b², and the rest of the formula is decoration.",
    but: "b² alone says nothing: it is the contest between b² and 4ac that decides, and dropping 4ac throws away both other coefficients. In x² + 2x + 5 the 4 loses to the 20, so Δ is −16 and the curve never reaches the axis.",
    skill: "discriminant",
    fix: { mod: 1, slide: 2, what: "the Δ strip that recomputes live while you drag the curve" },
  },
  "root-is-the-constant": {
    you: "The number sitting on its own in the equation is the root.",
    but: "In x² − 9 = 0 the 9 is what x² has to reach, not what x has to be. x is whatever squares to it.",
    skill: "solving-by-roots",
    fix: { mod: 1, slide: 3, what: "reading roots by eye, where a root is found rather than read off" },
  },
  "factor-signs-equal-root-signs": {
    you: "If the roots are 2 and 3, the factors are (x + 2)(x + 3).",
    but: "A factor vanishes AT its root, so the root has to cancel the number inside: x = 2 needs (x − 2). The sign flips on the way in.",
    skill: "factoring",
    fix: { mod: 1, slide: 6, what: "factoring by inspection, where the bracket is built from the root" },
  },
  "factor-ignores-sum": {
    you: "Any pair that multiplies to the constant will factor it.",
    but: "There are two conditions, not one: the pair must multiply to the constant AND add to the middle coefficient. Pick a pair on the product alone and the x term comes out wrong.",
    skill: "factoring",
    fix: { mod: 1, slide: 6, what: "factoring by inspection, where both conditions are checked at once" },
  },
  "vieta-sum-sign": {
    you: "The sum of the roots is b.",
    but: "It is −b/a. The minus is not decoration: x² − 8x + 7 has roots that add to +8, and reading b straight off gives the answer the wrong way round every time b is negative.",
    skill: "vieta-formulas",
    fix: { mod: 1, slide: 4, what: "Vieta's formulas, drawn on the curve rather than stated" },
  },
  "vieta-swaps-sum-and-product": {
    you: "Sum and product both come off the same coefficient.",
    but: "b carries the sum and c carries the product, so they cannot be read off the same place. For x² − 5x + 6 the roots 2 and 3 add to 5 and multiply to 6, and the curve shows the two jobs apart: b slides it sideways, c lifts it.",
    skill: "vieta-formulas",
    fix: { mod: 1, slide: 4, what: "Vieta's formulas, with the two readings side by side" },
  },
  "vieta-forgets-leading-coeff": {
    you: "The product of the roots is c.",
    but: "It is c/a. When a is not 1 the whole equation has been scaled, and the roots were scaled with it.",
    skill: "vieta-formulas",
    fix: { mod: 1, slide: 4, what: "Vieta's formulas with a leading coefficient that is not 1" },
  },
  "always-two-crossings": {
    you: "A parabola meets the x-axis twice.",
    but: "Twice, once, or never, and Δ says which before you draw anything. x² − 4x + 4 is a perfect square: it touches and turns back.",
    skill: "discriminant",
    fix: { mod: 1, slide: 2, what: "the discriminant slide, with the three cases walked one at a time" },
  },
  "root-sign-from-bracket": {
    you: "(x − 2)² is zero at x = −2.",
    but: "The bracket is zero when what is inside is zero, and x − 2 vanishes at x = +2. The sign you see is the one being subtracted, not the root.",
    skill: "discriminant",
    fix: { mod: 1, slide: 6, what: "factoring by inspection, where each bracket is emptied at its own root" },
  },
  "complete-square-forgets-constant": {
    you: "Completing the square is (b/2)², and that is the answer.",
    but: "(b/2)² is what you add to make the square. It has to be taken straight back out, and the constant already in the equation comes along: that bookkeeping is what lands on the right-hand side.",
    skill: "completing-the-square",
    fix: { mod: 1, slide: 5, what: "completing the square as an area, with the added tile visible" },
  },
  "complete-square-uses-b-not-half": {
    you: "The number inside the bracket is b.",
    but: "It is b/2. Expanding (x − k)² gives −2kx, so the middle coefficient arrives doubled: to go back you halve it.",
    skill: "completing-the-square",
    fix: { mod: 1, slide: 5, what: "completing the square, with the expansion run backwards" },
  },
  "larger-root-by-digits": {
    you: "−3 is larger than 2, because 3 is larger than 2.",
    but: "On the number line every negative sits left of every positive, so −3 is the smaller of the two and 2 is the larger. The digit is the size, the sign is the side, and only the side settles which is larger.",
    skill: "quadratic-formula",
    fix: { mod: 2, slide: 1, what: "the number line the whole Inequalities chapter is read off" },
  },
  "square-root-only-positive": {
    you: "If k² = 36 then k = 6.",
    but: "Squaring destroys the sign, so going back has to restore both: k = ±6. Both +6 and −6 give a perfect square here, and dropping one loses half the answer.",
    skill: "discriminant",
    fix: { mod: 1, slide: 2, what: "the discriminant condition solved for a coefficient" },
  },
  "forgets-to-take-root": {
    you: "If k² = 36 then k = 36.",
    but: "The equation is about k², not k. Until the square is undone the answer is still one step away.",
    skill: "discriminant",
    fix: { mod: 1, slide: 3, what: "reading roots by eye, undoing the square one step at a time" },
  },
  "stops-before-last-step": {
    you: "Once the equation is solved for the thing I was computing, I am done.",
    but: "The question asked for k, and 4k = 40 is a statement about 4k. The last division is not a formality, it is the answer.",
    skill: "vieta-formulas",
    fix: { mod: 1, slide: 4, what: "the worked Vieta problem, read back against what was asked" },
  },
  "answers-the-other-quantity": {
    you: "Once I have found the unknown I set up, the problem is answered.",
    but: "You chose the letter; the question chose the quantity. If n is the smaller integer and the question asks for the larger, there is one more step after the algebra ends.",
    skill: "word-problems",
    fix: { mod: 1, slide: 8, what: "structural fluency, where the letter and the ask are deliberately different" },
  },

  // ── Inequalities ────────────────────────────────────────────────────────────
  "inside-vs-outside": {
    you: "The solution of a quadratic inequality is the stretch between the roots.",
    but: "Between or outside is decided before you look: compare the sign of a with the side of zero the symbol points at. Agree, and the answer is the two outer arms; disagree, and it is the dip between them.",
    skill: "sign-analysis",
    fix: { mod: 2, slide: 3, what: "the slide where the same brackets with one minus swap every region" },
  },
  "forgets-the-other-arm": {
    you: "The answer is one stretch of the line.",
    but: "Outside the roots is two pieces, not one, and they are joined by 'or'. Dropping the left arm keeps an answer that is true but not whole.",
    skill: "sign-analysis",
    fix: { mod: 2, slide: 5, what: "the interval builder, where a two-piece answer has to be assembled by hand" },
  },
  "and-instead-of-or": {
    you: "Two conditions in one answer are joined by 'and'.",
    but: "'and' keeps only what satisfies both, so x < −2 and x > 3 keeps nothing at all. Two separated pieces need 'or': a number qualifies by being in either one.",
    skill: "quadratic-inequality-basic",
    fix: { mod: 2, slide: 8, what: "the AND / OR playground, where one of the two lets every number through" },
  },
  "confuses-smallest-largest": {
    you: "Either endpoint answers a question about the extreme of a solution set.",
    but: "The set runs from one endpoint to the other, so the smallest and the largest are its two ends. Which one is asked for decides which end you read.",
    skill: "sign-analysis",
    fix: { mod: 2, slide: 5, what: "the interval builder, where each endpoint is settled separately" },
  },
  // The largest-integer question offers 3, which is not about ignoring the
  // sign of a: the endpoints are the same pair either way round, so picking
  // 3 is keeping an endpoint that a strict inequality has just thrown out.
  // The question's own explanation says so.
  "strict-inequality-keeps-its-endpoint": {
    you: "A root belongs to the solution whether the sign reads > or ≥, because it is where the expression turns.",
    but: "At a root the expression is exactly 0, and > asks for more than 0. The root marks the edge of the region rather than sitting inside it, so a strict sign leaves it out and only ≥ lets it back in. On −x²+x+6>0 that one distinction is the whole difference between 3 and 2.",
    skill: "sign-analysis",
    fix: { mod: 2, slide: 5, what: "the interval builder, where each endpoint is settled separately" },
  },
  "confuses-x-with-y": {
    you: "For the expression to be positive, x has to be positive.",
    but: "x is the input, the expression is the output, and they are free to disagree. x² + 4 is positive at x = −100 as happily as at x = 100.",
    skill: "quadratic-inequality-discriminant",
    fix: { mod: 2, slide: 1, what: "the sign probe, which reads the output while you move the input" },
  },
  "square-plus-positive-can-be-negative": {
    you: "x² + 1 < 0 has solutions somewhere.",
    but: "A square is never below zero, so x² + 1 is never below one. Asking it to be negative asks for a number that does not exist, and 'no solution' is a real answer.",
    skill: "no-real-solution",
    fix: { mod: 2, slide: 4, what: "the Δ < 0 case, where the curve never reaches the axis" },
  },
  "minimum-counts-as-below": {
    you: "Where the expression is at its smallest, the strict inequality is satisfied.",
    but: "Smallest is not the same as small enough. At x = 0 the value of x² + 4 is 4, which is its minimum and still nowhere near negative.",
    skill: "quadratic-inequality-discriminant",
    fix: { mod: 2, slide: 4, what: "the vertex reading, where the lowest point is printed against the target" },
  },
  "ignores-sign-of-a": {
    you: "Whether the leading coefficient is positive or negative does not change which region answers.",
    but: "It changes all of them. Flip a and every sign on the line flips with it: not one region survives the change.",
    skill: "downward-parabola",
    fix: { mod: 2, slide: 3, what: "the two curves built from the same brackets, one minus apart" },
  },
  "delta-condition-reversed": {
    you: "For an expression to stay positive everywhere, the discriminant has to be positive.",
    but: "A positive discriminant means it crosses, and something that crosses is negative on one side. Never touching the axis is Δ < 0, and that is what 'always positive' asks for.",
    skill: "discriminant-condition",
    fix: { mod: 2, slide: 4, what: "the three Δ cases walked in order" },
  },
  "delta-zero-vs-negative": {
    you: "Δ < 0 and Δ = 0 describe the same picture.",
    but: "Δ = 0 touches the axis at one point, so the expression reaches zero there. Δ < 0 never reaches it at all. One loses a single value, the other loses none.",
    skill: "quadratic-inequality-discriminant",
    fix: { mod: 2, slide: 4, what: "the three cases, where the middle one costs exactly one point" },
  },
  "boundary-instead-of-interval": {
    you: "Solving the condition gives the answer.",
    but: "Setting Δ = 0 finds the boundary, the moment the behaviour changes. The question asked where the behaviour holds, which is the interval that boundary encloses, not the boundary itself.",
    skill: "discriminant-condition",
    fix: { mod: 2, slide: 4, what: "the parameter condition, solved and then read as a range" },
  },
  "ignores-linear-term": {
    you: "A quadratic is symmetric about zero.",
    but: "It is symmetric about its vertex, and the linear term is what moves the vertex off zero. Drop the −6x and you have answered about a different curve.",
    skill: "quadratic-formula",
    fix: { mod: 1, slide: 5, what: "completing the square, which is the move that finds the centre" },
  },
  "square-read-as-linear": {
    you: "(x − 3)² ≤ 0 says the same as x − 3 ≤ 0.",
    but: "Squaring throws away the sign, so the bracket being negative does not make the square negative. A square can only reach zero, never go under it, so ≤ 0 leaves exactly one point standing.",
    skill: "quadratic-inequality-double-root",
    fix: { mod: 2, slide: 4, what: "the repeated-root case, where the solution set is a single point" },
  },
  "nonneg-confused-with-nonpos": {
    you: "A square is never negative, so 'square ≤ 0' is satisfied everywhere.",
    but: "Never negative means it is always at or above zero, so 'at or below zero' can only be met where the two meet: at the root, and nowhere else.",
    skill: "quadratic-inequality-double-root",
    fix: { mod: 2, slide: 4, what: "the repeated-root case" },
  },
  "length-from-one-endpoint": {
    you: "The length of an interval is the number at its far end.",
    but: "Length is a difference, so it is the far end minus the near one. From −1 to 3 that is 3 − (−1) = 4, and the two minus signs are why it is not 2.",
    skill: "quadratic-inequality-basic",
    fix: { mod: 2, slide: 5, what: "the number line, where an interval is measured rather than read" },
  },

  // ── Systems ───────────────────────────────────────────────────
  "satisfies-one-equation": {
    you: "A pair that satisfies one of the two equations is the solution of the system.",
    but: "The second equation is not a restatement of the first, it is a second demand, and a pair only counts by meeting both. 2 and 6 multiply to 12 but add to 8, so xy = 12 is satisfied and x + y = 7 is not, which makes the pair wrong rather than nearly right.",
    skill: "substitution",
    fix: { mod: 3, slide: 2, what: "the closing check of the elimination slide, where the pair found is fed back into the other equation and has to agree" },
  },
  "left-side-is-the-equation": {
    you: "The left-hand side is what an equation really says, and the number after the equals sign follows along on its own.",
    but: "Both sides are one claim. Treble 2x + 5y and leave the 9 where it is and the line has not been rescaled, it has been swapped for a different one. And once two left sides match, the right sides are the only thing left to decide whether the lines lie on top of each other or never meet.",
    skill: "elimination",
    fix: { mod: 3, slide: 5, what: "the special cases slide, where one equation is scaled first and the right sides are then all that separates 0 = 0 from 0 = 2" },
  },
  "two-equations-always-cross": {
    you: "Two equations in two unknowns pin down exactly one point, because that is what solving a pair means.",
    but: "One crossing is the usual case, not a guaranteed one. Lines of equal gradient either never meet or are the same line all along, and a curve meets a line wherever their difference has a root, which can be twice or not at all.",
    skill: "system-classification",
    fix: { mod: 3, slide: 6, what: "the determinant slide, where one number settles before any solving whether a single crossing exists at all" },
  },
  "two-formulas-cannot-agree": {
    you: "Two different rules for the same quantity contradict each other, so a system built from them has nothing that satisfies it.",
    but: "Rules that disagree almost everywhere still agree somewhere, and that place is precisely what the system asks for: 2p − 4 and 20 − 2p differ at every price except 6. Rules that never disagree at all, because one is the other scaled up, hand back a whole line of agreement rather than none.",
    skill: "nonlinear-systems",
    fix: { mod: 3, slide: 1, what: "the crossing slide, where each equation is run as a machine and the two are caught agreeing at the point that solves them" },
  },
  "slots-dont-matter": {
    you: "The numbers are what a system is made of, so the order they are read in is presentation rather than meaning.",
    but: "Every slot asks a different question. Reading 3x + 2y = 12 down the columns describes a system nobody wrote, and (3, 2) is not (2, 3): 3x + y = 9 is true at one of them and false at the other.",
    skill: "elimination",
    fix: { mod: 3, slide: 4, what: "the matrix slide, where each equation is stripped to a row in reading order and the right side is set aside as b" },
  },

  // ── Polynomials ───────────────────────────────────────────────
  "degree-from-any-number": {
    you: "The degree is one of the numbers written in the polynomial, so 3x⁴ − 2x² + x − 7 can be read as degree 7.",
    but: "Only one number in 3x⁴ − 2x² + x − 7 is a power of x at all, and that is the 4. Pull the top term out in front and every other coefficient ends up divided by a growing power of x, so far out the polynomial behaves like 3x⁴ and nothing else: the top power is the degree, and it is what settles the shape and both ends.",
    skill: "degree-identification",
    fix: { mod: 4, slide: 1, what: "the end behaviour slide, where the top power is pulled out in front and every other term is divided into irrelevance" },
  },
  "divides-term-by-term": {
    you: "Dividing a polynomial by (x − 1) goes one term at a time, the way dividing a sum by 3 does.",
    but: "Multiplying a quotient back by (x − 1) mixes every term with the one below it, so the division that undoes that cannot be split up: each subtraction changes what the next step still has to divide. It is why x³ − 1 over x − 1 comes to x² + x + 1, whose middle term no single term of x³ − 1 paid for.",
    skill: "polynomial-division",
    fix: { mod: 4, slide: 6, what: "the remainder theorem slide, where p(x) = (x − a)·Q(x) + R is written out and the quotient has to multiply the whole bracket" },
  },
  "substitutes-without-the-signs": {
    you: "Once a number goes in for x the terms are added up, because the minus signs belong to the way the polynomial was written.",
    but: "A minus sign is a subtraction and it survives the substitution intact, which is what lets terms cancel. At x = 1 the four terms of x³ + 2x² − x − 2 are 1, 2, −1 and −2 and come to nothing; add them as though every sign were a plus and the answer is 6, which belongs to a different polynomial.",
    skill: "factor-theorem",
    fix: { mod: 4, slide: 6, what: "the root probe, where each candidate is put through p(x) and the leftover comes back carrying its own sign" },
  },

  // ── Function Analysis ─────────────────────────────────────────
  "no-restriction-unless-stated": {
    you: "A rule takes in every real number and gives back every real number, unless a restriction is written down somewhere.",
    but: "A restriction does not have to be announced, it is built into the arithmetic. A denominator that can vanish and a root of a negative refuse inputs on their own, and a square that never drops below zero refuses outputs on its own, so both sets come out smaller than the whole line.",
    skill: "domain",
    fix: { mod: 5, slide: 0, what: "the input, rule, output plate, where the domain is what the machine will accept and the range is only what actually comes out" },
  },
  "root-and-fraction-ask-the-same": {
    you: "A root and a fraction make the same demand on what sits inside them, so either way the domain comes out the same shape.",
    but: "They demand opposite things. A fraction turns away zero alone and is content with every negative, so it removes a single point; a root turns away every negative and is content with zero, since √0 = 0 is an output like any other, so it keeps a half line with its end included.",
    skill: "domain",
    fix: { mod: 5, slide: 0, what: "the domain card, which lists division by zero and roots of negatives as two separate refusals" },
  },
  "machine-sees-x-not-the-bracket": {
    you: "Each machine works on x itself, and whatever else is written beside x inside the brackets is dealt with afterwards.",
    but: "A machine only ever sees what it is handed. f∘g hands f the output of g, √(x−7) hands the root x−7 rather than x, and (x−4)² squares the whole bracket rather than squaring x and taking 4 off the answer.",
    skill: "composition",
    fix: { mod: 5, slide: 2, what: "the composition slide, where f∘g is unwrapped from the inside out and the inner machine's output is all the outer one ever receives" },
  },
  // The composition question offers 25, and its own explanation says where
  // 25 comes from: running the two machines the other way round. That is an
  // order belief, not the "sees x, not the bracket" one.
  "composition-order-ignored": {
    you: "f∘g and g∘f are the same chain written two ways, so which machine goes first does not matter.",
    but: "Only the inner machine ever meets the input, and the outer one sees nothing but what it is handed. At 2, f∘g squares first and reaches 9 while g∘f doubles and adds one first and reaches 25. The two orders answer different questions and agree only by accident.",
    skill: "composition",
    fix: { mod: 5, slide: 2, what: "the two-order slider, where each chain is run right through to the number the outer machine returns" },
  },
  "inner-value-is-the-answer": {
    you: "The number the first machine produces is the answer the question was after.",
    but: "That number is only what the next machine is about to be handed. g(2) = 4 is where f starts work rather than where the chain ends, and the cube root inside f(f⁻¹(9)) is there to be undone by the very next step.",
    skill: "composition",
    fix: { mod: 5, slide: 2, what: "the two-order slider, where each chain is run right through to the number the outer machine returns" },
  },
  "even-and-odd-are-one-symmetry": {
    you: "Even and odd are two words for the same thing, a graph that is symmetric.",
    but: "They are two different symmetries. Even folds the curve across the y-axis, so two opposite inputs share one output; odd turns it a half turn about the origin, so every output keeps to itself. That is why an even function cannot be run backwards and an odd one can.",
    skill: "even-odd-functions",
    fix: { mod: 5, slide: 1, what: "the mirror round, where f(−3) and f(3) are worked out side by side and the pair sharing one output is what breaks the inverse later" },
  },
  "inverse-is-the-rule-run-forwards": {
    you: "Undoing a rule is the same work as doing it, so f⁻¹(4) is whatever f returns when it is handed 4, and no rule can fail to have an inverse.",
    but: "The inverse asks the opposite question: which input produced this output. That is 3x − 5 = 4 rather than 3(4) − 5, and it has an answer only when no two inputs share an output, which is exactly what x² − 1 cannot promise.",
    skill: "inverse-functions",
    fix: { mod: 5, slide: 4, what: "the inverse builder, where every step is undone in reverse order and only a one-to-one rule closes the round trip" },
  },
  "constant-is-decoration": {
    you: "A constant term is decoration: the part of the rule with the x in it is the function.",
    but: "Every output feels it. Taking 4 off drops the whole curve by four, and adding 1 lifts a curve clear of the origin so that opposite inputs stop giving opposite answers. A constant changes nothing about the shape and everything about where it sits.",
    skill: "composition",
    fix: { mod: 5, slide: 5, what: "the k lever, where a constant on its own slides every point of the curve and leaves the shape untouched" },
  },
  "two-functions-not-one": {
    you: "A piecewise rule is two functions written together, so each piece can be read on its own.",
    but: "It is one function, and the conditions are what make it one: every input satisfies exactly one of them, so at x = 5 only 3x − 4 has anything to say. At the seam continuity is a claim about the two pieces meeting, which neither piece can settle by itself.",
    skill: "piecewise-functions",
    fix: { mod: 5, slide: 7, what: "the seam, where the limit from the left, the limit from the right and the value at the join are set against each other" },
  },
  "approach-is-arrival": {
    you: "A value the curve settles against is a value the function takes.",
    but: "Settling against it is not landing on it. (x²−9)/(x−3) closes in on 6 as x nears 3, while at 3 itself the arithmetic is 0/0 and reports nothing, and 2ˣ shrinks towards 0 without ever reaching it, so 2ˣ−4 never actually equals −4.",
    skill: "range",
    fix: { mod: 5, slide: 6, what: "the limit slide, where x = 3 stays off limits while both sides close in on 6" },
  },

  // ── Sequences ─────────────────────────────────────────────────
  "counts-terms-not-gaps": {
    you: "Counting the terms and counting the steps between them come to the same thing.",
    but: "They differ by one, always. a₁ is already in place before a single step is taken, so n terms have n − 1 gaps between them, and every closed form applies the step once per gap rather than once per term.",
    skill: "arithmetic-sequence",
    fix: { mod: 6, slide: 1, what: "the two rules built side by side, where getting from a₁ to aₙ is shown to cross n − 1 gaps" },
  },
  "first-term-not-counted": {
    you: "The first term is where the sequence starts from, so it is not one of the things being counted or added.",
    but: "a₁ is a term like any other and belongs to every total. Left out, a sum comes up exactly a₁ short, and a term reads as the distance travelled rather than as where you have arrived.",
    skill: "geometric-series",
    fix: { mod: 6, slide: 2, what: "the sum slide, where both closed forms are assembled with a₁ as the first of the n terms" },
  },
  "endless-means-unbounded": {
    you: "Anything that runs for ever runs away, so there is no finite number waiting at the end of it.",
    but: "How many terms there are settles nothing; how fast they shrink settles everything. In 8+4+2+1+… whatever is still to be added halves at every step, so the running total never gets past 16 however long it runs.",
    skill: "infinite-geometric-series",
    fix: { mod: 6, slide: 4, what: "the infinite series slide, where an endless sum lands exactly on 2 and the p-test names how fast the terms must fall" },
  },
  "verdict-read-off-the-visible-run": {
    you: "Where a run has got to by the terms I can see is what it comes to.",
    but: "Those values are only the opening of a sequence that is still going, so the answer is decided by what is left rather than by what has arrived. 8+4+2 has reached 14 with exactly 2 still to come.",
    skill: "sequence-limits",
    fix: { mod: 6, slide: 3, what: "the limits slide, where the verdict is read off the gap still left rather than off the terms already on screen" },
  },
  // The d=0 option reads "Geometric with common ratio 0", which is false and
  // is exactly the belief below. "Geometric" alone would be TRUE, since a
  // constant run is geometric with ratio 1, and would leave the question
  // with two right answers.
  "difference-read-as-ratio": {
    you: "One number drives a sequence, so a common difference of 0 is a common ratio of 0.",
    but: "Adding 0 leaves a term exactly where it was, while multiplying by 0 destroys it. A constant run of 4s has d=0 and r=1, and those are the neutral numbers of two different operations, so neither can stand in for the other. The flat run really is geometric, and its ratio is 1.",
    skill: "common-ratio",
    fix: { mod: 6, slide: 1, what: "the two rules side by side, where an added step and a multiplied step are applied over the same n − 1 gaps" },
  },
  "equal-shares-per-step": {
    you: "The growth between two terms is shared out in equal amounts, one for each step.",
    but: "That holds only for a sequence built by adding, and only while the difference really does repeat. A factor of 8 spread over three steps is the cube root of 8 and not a third of it, because each step multiplies whatever the last one left.",
    skill: "common-ratio",
    fix: { mod: 6, slide: 1, what: "the two rules side by side, where an added step and a multiplied step are applied over the same n − 1 gaps" },
  },

  // ── Limits ────────────────────────────────────────────────────
  "a-zero-in-the-fraction-makes-it-zero": {
    you: "A zero turning up anywhere in the fraction drags the whole thing down to zero.",
    but: "Zero on top and zero underneath pull in opposite directions, and neither wins by simply being there. x/x holds at 1 all the way in, x²/x sinks to 0 and x/x² runs away, so what settles the answer is which of the two vanishes faster.",
    skill: "limit-by-factoring",
    fix: { mod: 7, slide: 2, what: "the solving toolkit, where the form substitution hands back chooses the rewrite instead of being the answer" },
  },
  "limit-is-the-value-at-the-point": {
    you: "The limit at a is whatever the function is at a, so if nothing is there the limit is undefined too.",
    but: "The limit reads the neighbours of a and is not allowed to read a itself. (x²−4)/(x−2) has no value at all at 2 and still heads to 4 from both sides, which is why a missing point costs the limit nothing.",
    skill: "limits-definition",
    fix: { mod: 7, slide: 4, what: "the three continuity pictures, where the same limit survives f(2) being missing and then being wrong" },
  },
  "limit-is-the-approach-point": {
    you: "The limit is the number x is heading towards, since that is the number the question puts in front of you.",
    but: "x → 2 says where you are standing, not what you are reading. The answer is the height the curve is heading for, and the two are free to differ: with x near 2 the value of (x²−4)/(x−2) is near 4.",
    skill: "limit-by-factoring",
    fix: { mod: 7, slide: 1, what: "the two gap readouts, |x−2| on the input and |f(x)−4| on the output, shrinking side by side" },
  },
  "a-break-means-the-sides-disagree": {
    you: "Where the rule changes or the graph breaks, the two sides must be heading somewhere different, so there is nothing to approach.",
    but: "A break only reports that the point itself is missing or misplaced. Both sides can still aim at the same number: x+1 and 3−x are different formulas and both arrive at 2 as x reaches 1.",
    skill: "piecewise-limits",
    fix: { mod: 7, slide: 3, what: "one-sided limits at the seam, where two different formulas are watched meeting at one shared value" },
  },
  "x-grows-so-the-expression-grows": {
    you: "Once x runs off to infinity everything built out of x runs off with it, so the limit is infinity.",
    but: "x sits on the top and on the bottom, and growth in one is spent cancelling growth in the other. (2x+1)/(x+3) climbs the whole way and never passes 2, because both halves grow at the same rate.",
    skill: "limit-at-infinity",
    fix: { mod: 7, slide: 7, what: "limits at infinity, where growth on top is measured against growth underneath rather than assumed to win" },
  },
  "one-coefficient-instead-of-the-ratio": {
    you: "At infinity the answer is the leading coefficient sitting in front of you, so read it off.",
    but: "Only the ratio of the two leading coefficients survives, and only once the degrees match. In (2x+1)/(x+3) the 2 above and the 1 below both count, and in 1/x the degrees do not match at all, so no single coefficient is the answer.",
    skill: "limits-infinity",
    fix: { mod: 7, slide: 7, what: "limits at infinity, where the degrees are compared first and the coefficients only matter when they tie" },
  },
  "standard-limit-recalled-not-checked": {
    you: "The 0/0 limits worth knowing have fixed answers, so the move is to recall whichever one looks nearest.",
    but: "Each standard result is tied to its exact shape: sin x/x is 1, (1−cos x)/x² is 1/2 and (1−cos x)/x is 0. Change what sits underneath and the race between top and bottom changes with it, so the remembered number belongs to a different question.",
    skill: "standard-limits",
    fix: { mod: 7, slide: 5, what: "the L'Hôpital worked example, which takes (1−cos x)/x down to 0 rather than to the remembered 1/2" },
  },
  "bottom-to-zero-means-it-blows-up": {
    you: "A denominator heading to zero is enough on its own: the fraction runs off to infinity.",
    but: "It only runs off if the top is not vanishing alongside it. In (1−cos x)/x² the top thins out at the same x² rate, so the two shrinkings cancel and the value settles at 1/2 instead of escaping.",
    skill: "limits-continuity",
    fix: { mod: 7, slide: 1, what: "the 0/0 slide, where top and bottom are watched collapsing to zero at the same moment" },
  },

  // ── Trigonometry ──────────────────────────────────────────────
  "reads-the-other-coordinate": {
    you: "A point is given by two numbers and either of them will do, so whichever one I have to hand is the answer.",
    but: "The two carry different meanings, one across and one up, and they agree only where the point sits exactly on the diagonal. Everywhere else the other number is a true fact about a different question: at 30° the height is 0.5 and the reach is 0.866, and handing over the reach answers about a different angle entirely.",
    skill: "unit-circle",
    fix: { mod: 8, slide: 1, what: "the naming step at the bottom of the circle, where each of the point's two numbers is given its own name" },
  },
  "triangle-side-before-scaling": {
    you: "The value of sin or cos is a side of the standard triangle: 1, √2 or √3.",
    but: "Those sides belong to a triangle whose hypotenuse is 2 or √2, and the ratio is the side measured against that hypotenuse. Dividing by it is what lands the point on a circle of radius 1, and it is why no sine or cosine ever climbs above 1.",
    skill: "standard-angles",
    fix: { mod: 8, slide: 2, what: "the two triangles, each divided by its own hypotenuse before any value is read off" },
  },
  "one-triangle-for-every-angle": {
    you: "The standard angles share one set of values, so any of the stock numbers fits any of them.",
    but: "Two different triangles supply them. Half an equilateral gives 0.5 and 0.866 to 30° and 60°, while a square cut corner to corner gives 0.707 to 45°, and which triangle the angle comes from decides which number it gets.",
    skill: "standard-angles",
    fix: { mod: 8, slide: 2, what: "the two triangles the whole table is rebuilt from, one angle at a time" },
  },
  "double-angle-drops-the-two": {
    you: "The 2 in sin(2θ) = 2sinθcosθ is bookkeeping, so it can be dropped or carried along as convenient.",
    but: "It is there because the addition formula returns the same product twice, sinθcosθ + cosθsinθ. Losing it halves the answer and keeping a spare one doubles it, so 2(0.6)(0.8) is 0.96 and not 0.48.",
    skill: "double-angle-formulas",
    fix: { mod: 8, slide: 3, what: "the double angle panel, where sin(2θ) is built by setting A = B in the addition formula" },
  },
  "identity-not-a-constant": {
    you: "sin²θ + cos²θ is an expression like any other, so its value moves as θ moves.",
    but: "Those two numbers are the coordinates of one point on a circle of radius 1, so squaring and adding them is the circle's own equation, x² + y² = 1. When one of them grows the other shrinks by exactly as much, and the total never leaves 1.",
    skill: "pythagorean-identity",
    fix: { mod: 8, slide: 3, what: "the Pythagorean panel, where the identity is read straight off x² + y² = 1" },
  },
  "first-quadrant-is-the-whole-circle": {
    you: "The first quarter of the circle settles every value, and the rest of the turn simply repeats it.",
    but: "The point does not repeat itself, it keeps turning. Left of centre the across number goes negative, so cos(180°) is −1 rather than 1, and a height such as √3/2 is met twice in one lap, once climbing on the right and once falling on the left.",
    skill: "unit-circle",
    fix: { mod: 8, slide: 5, what: "the size then sign method, where the reference angle fixes how far round and the sign of the value fixes which half of the circle" },
  },
  "ratio-either-way-up": {
    you: "Which quantity goes on top of a ratio is a matter of taste, so tan is cos over sin as happily as sin over cos.",
    but: "Turning a fraction over inverts what it measures. sin/cos runs away without limit where cos dies, while cos/sin falls to nothing in the same place. At 60° the two readings are √3 and a third of it, one above 1 and one below. That same flip in the sine rule hands the side facing the larger angle the shorter length.",
    skill: "tan-definition",
    fix: { mod: 8, slide: 3, what: "the identity panel, where dividing sin²θ + cos²θ = 1 by cos²θ puts sin over cos and calls it tan" },
  },
  "operations-split-over-sums": {
    you: "What is done to a whole can be done to its pieces, so a² = b² + c² gives a = b + c, and sin(3x) is three times sin(x).",
    but: "Squaring and sine both bend whatever goes into them, so the pieces do not come through untouched. With b = 3 and c = 4 the side a is 5 and not 7, and the 3 inside the sine speeds the angle up, fitting three waves where one used to sit rather than making one wave three times as tall.",
    skill: "trig-graphs",
    fix: { mod: 8, slide: 4, what: "the wave builder, where the number in front of the sine sets the height and the number inside it sets the pace" },
  },

  // ── Analytic Geometry 2D ──────────────────────────────────────
  "distance-adds-the-legs": {
    you: "Two points 3 across and 4 up are 7 apart, because the two gaps add.",
    but: "Going 3 across and then 4 up is the long way round the corner. The straight route is the hypotenuse of that right triangle and is always the shorter one, so it is √(9+16)=5 and never 7.",
    skill: "distance-formula",
    fix: { mod: 9, slide: 1, what: "the live grid, where Δx and Δy are drawn as the two legs and the segment joining the points is their hypotenuse" },
  },
  "slope-skips-the-division": {
    you: "The slope is how far the line climbs between the two points, so a climb of 4 makes the slope 4.",
    but: "The climb on its own depends on how far you travelled: the next pair of points on the same line would climb 8. Slope is climb per single unit across, so the run has to divide it, and 4/2 = 2 is the number every pair agrees on.",
    skill: "slope-formula",
    fix: { mod: 9, slide: 1, what: "the m = Δy/Δx row, with both gaps labelled on the grid and the ratio recomputed as the two points move" },
  },
  "slope-upside-down": {
    you: "Slope is run over rise, so 2 across and 4 up gives 0.5.",
    but: "The rise sits on top. A vertical line makes that plain: it has no run at all, and it is the slope that goes undefined, which can only happen if the run is the one doing the dividing.",
    skill: "slope",
    fix: { mod: 9, slide: 1, what: "the slope row, where dragging the points onto a vertical line makes Δx = 0 and the slope undefined" },
  },
  "skips-the-halving": {
    you: "The divide-by-two at the end of a coordinate formula is tidying up, so the number before it is already the answer.",
    but: "Each halving is doing a job. Halving the sum of two endpoints is what puts the point between them, and halving the shoelace sum is what cuts the parallelogram down to the triangle inside it. Drop it and the answer is exactly twice the size of anything that could be right.",
    skill: "midpoint-formula",
    fix: { mod: 9, slide: 1, what: "the midpoint row, where halfway is built as the average of the two numbers and M is drawn sitting on the segment" },
  },
  "answer-is-already-on-the-page": {
    you: "The answer to a coordinate question is one of the numbers already printed in it.",
    but: "These formulas make new numbers. Halfway between 2 and 6 is 4, which neither endpoint offered, and a quarter turn sends (3,4) to (−4,3), where the old x has gone completely. A number copied off the question is the one thing the working cannot produce.",
    skill: "midpoint-formula",
    fix: { mod: 9, slide: 1, what: "the midpoint row, where M is recomputed as the points are dragged and lands between them rather than on either one" },
  },
  "coefficient-read-as-position": {
    you: "The number in front of the variable is the one being asked for, so y = 2x + 3 crosses the axis at 2.",
    but: "A multiplier sets how steep or how narrow a curve is, not where it sits. Put x = 0 into y = 2x + 3 and the 2x term vanishes completely, which is why the crossing is the 3 left behind.",
    skill: "line-equation",
    fix: { mod: 9, slide: 2, what: "the three forms of one line, where m tilts it and b is the dot drawn where it crosses the y-axis" },
  },
  "right-side-is-the-radius": {
    you: "The number on the right of a circle equation is the radius.",
    but: "That side got there by squaring the distance formula, so it holds the radius times itself. A radius of 5 has to be written as 25, and a 25 already sitting there is announcing a radius of 5.",
    skill: "circle-equation",
    fix: { mod: 9, slide: 4, what: "the standard form built from the distance formula, where squaring both sides is the move that puts r² on the right" },
  },
  "right-angle-ignores-the-minus": {
    you: "A right angle is carried by the sizes of the numbers, so a minus sign along the way is incidental.",
    but: "The minus is the right angle. Two slopes that both climb can never cross squarely, a dot product only reaches zero because one of its products came out negative and cancelled the other, and a quarter turn only leaves the quadrant it started in because a coordinate changes sign.",
    skill: "perpendicular-lines",
    fix: { mod: 9, slide: 2, what: "the ⊥ toggle, where the perpendicular slope is −Δx/Δy and the two slopes multiply to −1" },
  },

  // ── Logarithms ────────────────────────────────────────────────
  "log-as-division": {
    you: "log₂(8) is 8 divided by 2, because the small number underneath is what the big one gets shared by.",
    but: "The base is what gets multiplied, not what gets divided into. log₂(8) counts how many 2s multiply together to reach 8, and 2 × 2 × 2 is three of them, so the answer is 3 however tidy 4 looks.",
    skill: "log-evaluation",
    fix: { mod: 10, slide: 1, what: "the counting slide, where log₂(x) is read as 'how many times must I multiply 2 to get x'" },
  },
  "base-and-argument-swapped": {
    you: "Which of the two numbers is the base does not change the answer, so log₂(8) and log₈(2) count the same thing and a change-of-base fraction can go either way up.",
    but: "They are opposite questions, and their answers are exact reciprocals: log₂(8) is 3 and log₈(2) is a third. Getting the order wrong does not shift the answer a little, it turns it upside down. The base always goes underneath.",
    skill: "log-change-of-base",
    fix: { mod: 10, slide: 6, what: "the translator dial, where log₂(64) is routed through a new base and checked against the 6 you had already counted by hand" },
  },
  "log-passes-the-operation-through": {
    you: "Whatever operation joins two logs joins the numbers inside them unchanged, so log(a) + log(b) is log(a + b) and log(x³) is log(x) cubed.",
    but: "Changing the operation is the whole point of a log. Multiplying two numbers adds their exponents, and a log is an exponent, so multiplication outside arrives as addition inside. If the sign passed straight through, a log would be doing nothing at all.",
    skill: "log-product-rule",
    fix: { mod: 10, slide: 2, what: "the three laws built out of one idea, where multiplication goes in and addition comes out" },
  },
  "quotient-of-logs-is-log-of-quotient": {
    you: "log(a) ÷ log(b) and log(a) − log(b) say the same thing, so a change-of-base fraction can just as well be written as a subtraction.",
    but: "The two sit at different levels. Subtracting logs divides the numbers inside and answers a question about a/b in the base you started in. Dividing logs changes the base itself, and no amount of subtracting will ever do that.",
    skill: "log-quotient-rule",
    fix: { mod: 10, slide: 6, what: "the change-of-base check, where the tempting subtraction is shown to answer a different question altogether" },
  },
  "exponent-is-a-multiplier": {
    you: "3ˣ means 3 times x, so 3ˣ = 50 is solved by dividing 50 by 3.",
    but: "An exponent counts repeated multiplication rather than a single one. Three doublings give 2 × 2 × 2 = 8, not 2 × 3 = 6, and the gap widens with every step because one side grows by its own current size while the other only ever adds the same amount again.",
    skill: "log-solve-exponential",
    fix: { mod: 10, slide: 8, what: "the model slide, where the exponential curve is drawn beside the straight line that leaves the same point at the same starting rate" },
  },
  "power-and-value-interchangeable": {
    you: "The exponent and the number it produces are interchangeable, so log₂(8) means 2⁸ and eˣ = 20 gives x = 20.",
    but: "One asks what a power makes, the other asks which power made it, and the answers sit on opposite sides of the mirror. 2⁸ is 256 while log₂(8) is 3, so reading it the wrong way round does not cost a little accuracy, it changes the size of the answer entirely.",
    skill: "log-exp-inverse",
    fix: { mod: 10, slide: 4, what: "the mirror slide, where every point on eˣ reappears on ln(x) with its coordinates swapped and e^(ln 5) is read inside out" },
  },

  // ── Combinatorics ─────────────────────────────────────────────
  "adds-instead-of-multiplying": {
    you: "Choices made at separate stages are added up: 3 breads, 4 fillings and 2 sauces give 3 + 4 + 2 sandwiches.",
    but: "Every bread survives into the filling stage and carries all 4 fillings with it, so the count is already 12 before a sauce is reached. Adding would only be right if one stage had to be picked and the others abandoned.",
    skill: "permutations",
    fix: { mod: 11, slide: 1, what: "the outfit tree, where one branch fans into a whole set of branches at the next stage instead of sitting beside them" },
  },
  "order-counted-when-none-was-asked": {
    you: "Picking 2 items from 5 is counted slot by slot, so the answer is 5 × 4.",
    but: "Slot by slot counts A then B and B then A as two results, though only one pair was ever chosen. Every selection of k items is sitting in that count k! times, and dividing by k! is what turns arrangements back into selections.",
    skill: "combinations",
    fix: { mod: 11, slide: 4, what: "the team slide, where six orderings of the same three names collapse into one choice" },
  },
  "multiplying-stops-early": {
    you: "The count is the first two or three factors: 5! is 5 × 4, and whatever follows is too small to matter.",
    but: "Each slot still to be filled multiplies the whole count again, and 5 × 4 has filled only two of the five. A run that stops early has answered a smaller question: it is how many ways two of the five can be lined up, not five.",
    skill: "factorial",
    fix: { mod: 11, slide: 2, what: "the factorial ladder, where the count is rebuilt one runner at a time and every factor down to the last has its turn" },
  },
  "pool-never-shrinks": {
    you: "Nothing is used up when a place is filled, so the next place still faces all n choices: 8 sprinters and 3 medals give 8 × 8 × 8.",
    but: "The sprinter who takes gold is not available for silver, so the pool is one smaller at every step and the product is 8 × 7 × 6. A pool that keeps its size is the special case, and it happens only when what was chosen is genuinely put back, the way a PIN digit is.",
    skill: "arrangements-with-repetition",
    fix: { mod: 11, slide: 5, what: "the password slide, where one line of the rules decides between nᵏ and a pool that shrinks by one each time" },
  },
  "overcount-needs-no-correction": {
    you: "Once every possibility has been reached, the count is finished, whether or not some of them were reached twice.",
    but: "The 7 who play both sports sit inside the 18 and inside the 15, and BANANA's three A's can be swapped without the word changing. A second route to an outcome is not a second outcome, so the repeats have to come back out before the total counts anything real.",
    skill: "arrangements-with-repetition",
    fix: { mod: 11, slide: 8, what: "the closing rule of the overlap slide: count everything, then correct for whatever was counted more than once" },
  },
  "edge-case-not-counted": {
    you: "The case at the very edge is not one of the possibilities: 'at least 2' starts above 2, a pizza with no toppings is not a pizza, and a child given nothing has not been given a share.",
    but: "Each of those phrases names its edge on purpose, because that is the case which gets quietly dropped. 'At least 2' includes 2, the bare base is one of the 2ⁿ topping choices, and the child given nothing is one of the shares. Leaving an edge out costs the count exactly the number of ways it could have happened.",
    skill: "combinatorics-with-constraints",
    fix: { mod: 11, slide: 6, what: "the stars and bars slide, where a bin allowed to be empty and a bin needing at least one are two different counts" },
  },
  "at-least-means-exactly": {
    you: "'At least 2 women' picks out the committees that have exactly 2 women.",
    but: "At least 2 is satisfied by 2, by 3 and by 4, and those are different committees that all belong in the answer. A phrase that names a floor covers everything above it, so the count is a sum of cases rather than a single case.",
    skill: "combinatorics-with-constraints",
    fix: { mod: 11, slide: 8, what: "the 'at least one' takeaway, where the phrase is read as every case above the floor, or as everything minus none" },
  },
  "combination-is-the-default": {
    you: "Anything that picks k things out of n is C(n,k), and that formula can be written down before the rest of the question is read.",
    but: "C(n,k) has two assumptions inside it: the order of the pick is thrown away, and nothing is put back. Gold, silver and bronze are three different prizes, so the orders are the whole point, and dividing them away throws five sixths of the answer out.",
    skill: "permutations",
    fix: { mod: 11, slide: 7, what: "the decision table, where two questions, does order matter and may things repeat, pick the cell before a formula is written" },
  },

  // ── Probability ───────────────────────────────────────────────
  "outcomes-equally-likely-by-default": {
    you: "Whatever outcomes a question names, they share the chance out equally between them.",
    but: "Equal shares are earned, not assumed: they only hold when each outcome is built from the same number of equally likely cases. A total of 7 on two dice is built from six ordered pairs and a total of 2 from a single one, so the eleven totals are nothing like equal.",
    skill: "basic-probability",
    fix: { mod: 12, slide: 2, what: "the sample space card, where Ω is written out before any fraction is, because a wrong Ω makes every later number wrong" },
  },
  "denominator-need-not-be-the-whole": {
    you: "The bottom of the fraction is whatever the outcomes I want are being set against.",
    but: "A probability is a share of everything that could happen, so the bottom has to be the whole and the top has to sit inside it. Set three reds against two blues and you get odds, 1.5, already past the 1 no probability can reach; count 9 caught cases against the 10 who are ill and you have answered about the ill, not about the people holding a positive result.",
    skill: "basic-probability",
    fix: { mod: 12, slide: 2, what: "P(A) = |A|/|Ω| read straight off the sample space, beside the card that fixes 0 and 1 as hard walls" },
  },
  "complement-swapped-for-the-event": {
    you: "An event and its opposite are two sides of one count, so whichever of them is easier to work out gives the answer.",
    but: "They are tied together, not equal: between them they share the whole of certainty, one taking what the other leaves. Counting the easy side is the middle of the job, and the subtraction from 1 is the end of it, so handing the easy side in answers the other question instead.",
    skill: "complement-rule",
    fix: { mod: 12, slide: 2, what: "the complement card, where P(Aᶜ) is worked out first on purpose and then taken off 1" },
  },
  "and-confused-with-or": {
    you: "'Both of them' and 'either of them' pick out the same cases, so the same arithmetic answers either question.",
    but: "'Or' is satisfied by one on its own, so it is at least as likely as each piece; 'and' needs the two at once, so it is at most as likely as the smaller. Adding is for alternatives, multiplying is for a pair that has to happen together, and swapping them answers the question that was not asked.",
    skill: "mutually-exclusive",
    fix: { mod: 12, slide: 2, what: "the union and intersection cards held side by side, each with the one line saying what it is for" },
  },
  "condition-does-not-change-the-whole": {
    you: "Being told that something has already happened does not change what the fraction is measured against.",
    but: "What you learn deletes outcomes from Ω. The red ball is in your hand and not in the bag, and the students who play no sport have left the question, so nine balls become the whole and the 60 who play sport become the whole. The number moves because the denominator moved, and that is the whole of what conditioning is.",
    skill: "conditional-probability",
    fix: { mod: 12, slide: 3, what: "the same box drawn twice, with the ball put back and without, ending on conditioning as a smaller Ω" },
  },
  "extra-flips-leave-the-chance-alone": {
    you: "However many times the coin is flipped, a question about heads still comes out at one in two.",
    but: "Each extra flip doubles the list of equally likely sequences, so three flips have eight of them and five have thirty-two. One half is what a single flip is worth, and every longer question is answered by counting inside that longer list.",
    skill: "independent-events",
    fix: { mod: 12, slide: 6, what: "the sequence you tap out yourself, where five trials are laid out as the full run of equally likely sequences before anything is counted" },
  },
  "counts-the-result-not-the-ways": {
    you: "A result is worth one outcome, however many different ways it could have come about.",
    but: "Three heads can land in ten different orders and a total of 7 arrives as six ordered pairs, and each of those is its own member of the equally likely list. Collapsing them into one result counts a fat outcome as though it were a thin one, which is exactly what the count of arrangements exists to prevent.",
    skill: "basic-probability",
    fix: { mod: 12, slide: 6, what: "the arrangement counter, where C(5,3) = 10 orders are listed one at a time before anything is multiplied" },
  },
  "average-describes-a-single-trial": {
    you: "What happens on average is what happens each time.",
    but: "An average belongs to the whole pile of results and to no single member of it. Nothing inside the coin recorded the last five flips, 3.5 is where a long run of rolls balances rather than anything one roll could show, and three heads in five is one result among many rather than a chance of three fifths.",
    skill: "independent-events",
    fix: { mod: 12, slide: 1, what: "the simulation that settles near 51.8%, followed by the question asking what that settled figure says about the very next roll" },
  },

  // ── Complex Numbers ───────────────────────────────────────────
  "i-squared-is-positive": {
    you: "i² comes out +1, because squaring a number can never leave it negative.",
    but: "i exists for exactly the opposite reason: it is the number built to square to −1, and nothing on the real line will do that job. Read i² as +1 and i is only ±1 in disguise, the second axis never opens, and (5−2i)(5+2i) lands on 21 instead of 29.",
    skill: "imaginary-unit",
    fix: { mod: 13, slide: 2, what: "the ×i button, where pressing it twice walks 1 to i to −1 and shows two quarter turns have nowhere else to land" },
  },
  "i-squared-stays-imaginary": {
    you: "An i never leaves: multiplying i by itself, however often, still leaves an i in the answer.",
    but: "Squaring i is the one move that steps off the imaginary axis, because i² is the plain real number −1. That crossing is what lets the two axes mix, and it is why i¹⁰⁰ is 1 and why a number times its conjugate comes out with no imaginary part at all.",
    skill: "powers-of-i",
    fix: { mod: 13, slide: 2, what: "the four step walk 1, i, −1, −i, where every second press lands the point back on the real axis" },
  },
  "i-squared-is-nothing": {
    you: "The i² term is neither one thing nor the other, so it can be left out of the expansion.",
    but: "i² has a value, and the value is −1, so that term is the one place a product gains a real number it did not start with. Drop it from (5−2i)(5+2i) and 29 falls to 25, losing exactly the part that made multiplying by the conjugate worth doing.",
    skill: "complex-multiplication",
    fix: { mod: 13, slide: 2, what: "the rotation card, which gives i² a definite address on the plane instead of leaving it an awkward leftover" },
  },
  "parts-add-into-one-number": {
    you: "The i is only a label, so the 3 and the 4 in 3+4i are two ordinary numbers that total 7.",
    but: "They run at right angles, so they never queue up end to end. Across and up combine only along the diagonal, which is why the length of 3+4i is √(9+16)=5, and why a sum keeps its two parts on separate axes rather than pooling them.",
    skill: "modulus",
    fix: { mod: 13, slide: 3, what: "the two track playground, where a and b are separate controls and the distance r is rebuilt from both at once" },
  },
  "sign-does-not-move-the-point": {
    you: "A minus in front of a part is bookkeeping, so flipping one does not really move the number.",
    but: "Each sign says which side of the origin that coordinate sits on, so flipping one carries the point into another quadrant with a different argument. It is why −1+i has argument 135° while 1−i has −45°, and why the mirror a conjugate asks for is allowed to move the height and nothing else.",
    skill: "conjugate",
    fix: { mod: 13, slide: 3, what: "the a and b sliders with the live angle readout, where changing one sign walks the point into a different quadrant" },
  },
  "part-labels-interchangeable": {
    you: "Which of the two numbers is the real part and which is the imaginary part is a matter of order, not of meaning.",
    but: "The i is a tag saying its number is measured upwards, so 3+2i and 2+3i are different points and only one of them answers. Swapping the labels moves the number, and the imaginary part of 5+i is the 1 that is wearing the i, never the 5.",
    skill: "complex-arithmetic",
    fix: { mod: 13, slide: 3, what: "the two coordinates named separately, where a is how far right and the i marks the number measured vertically" },
  },
  "lengths-follow-angles": {
    you: "Whatever a multiplication does to the angle, it does to the length as well.",
    but: "They are two separate actions happening in the same instant: the lengths multiply while the angles add. Angles are periodic and lengths are not, so (1+i)⁸ comes home to the direction it set off in and still arrives at 16 rather than at 1.",
    skill: "complex-multiplication",
    fix: { mod: 13, slide: 4, what: "the drag playground, where lengthening a vector without turning it and turning it without lengthening it shows the two effects never mixing" },
  },

  // ── Euclidean Geometry ────────────────────────────────────────
  "sides-add-like-lengths": {
    you: "The two legs of a right triangle add up to the hypotenuse, so legs of 6 and 8 give 14.",
    but: "The lengths do not add, the squares standing on them do. Walking out along both legs really is 14, and the hypotenuse is the short cut across, which is why it always comes out shorter than the two legs together.",
    skill: "pythagorean-theorem",
    fix: { mod: 14, slide: 1, what: "the four-triangle proof, where the square on the hypotenuse is refilled by the squares on the two legs" },
  },
  "area-grows-in-step-with-length": {
    you: "Area keeps step with length, so multiplying every side by 4 multiplies the area by 4.",
    but: "An area is two lengths multiplied together, so the stretch is applied twice over and the area goes up by 4 × 4. It is the same gap that separates a circle's rim, which grows like r, from the region inside it, which grows like r².",
    skill: "similar-triangles-area-ratio",
    fix: { mod: 14, slide: 3, what: "the similarity panel, where the side factor and the area factor are printed side by side while you drag the scale" },
  },
  "area-formula-constant-is-decoration": {
    you: "The number in front of an area formula is decoration: base times height is the triangle, and r² is the circle.",
    but: "Each of those constants is doing a job. The half is the second triangle that would be needed to finish the rectangle, and π is how many squares of side r a disc actually covers, which is a little over three of them.",
    skill: "triangle-area",
    fix: { mod: 14, slide: 6, what: "the area slide, where the triangle is laid against the parallelogram it is half of and the circle is cut into wedges" },
  },
  "adds-where-it-should-multiply": {
    you: "Two numbers handed over by a geometry question are put together by adding them.",
    but: "Adding keeps you on the line you started on, while multiplying is what builds the region or the enlargement. A base of 10 and a height of 6 make 60 square units of rectangle rather than 16 of anything, and a scale factor of 3 that was added instead would bend the shape as well as resize it.",
    skill: "triangle-area",
    fix: { mod: 14, slide: 6, what: "the area slide, where the base and the height build a rectangle that the triangle then halves" },
  },
  "angle-sum-is-a-number-to-recall": {
    you: "A shape's angles add to a number I have learnt, and that number has nothing to do with how many corners the shape has.",
    but: "The total is built out of the corners: one diagonal splits a quadrilateral into two triangles and shares every corner between them, so it carries twice a triangle's 180°. Count the triangles a shape breaks into and the total is settled.",
    skill: "polygon-angles",
    fix: { mod: 14, slide: 2, what: "the crossing slide, where the triangle's 180° is traced back to the parallel postulate rather than recited" },
  },
  "any-two-angles-make-a-straight-line": {
    you: "Given one angle in a figure, the angle being asked for is whatever is left of 180°.",
    but: "180° belongs to a straight line, and to a triangle's three corners taken together, not to any two angles that happen to share a picture. Two angles fill 180° only when they genuinely sit side by side on one line.",
    skill: "triangle-angle-sum",
    fix: { mod: 14, slide: 2, what: "the crossing slide, where the neighbour completes the straight line and the opposite angle simply matches" },
  },
  "centre-and-rim-see-the-same-angle": {
    you: "Where the vertex sits makes no difference: an arc of 80° is seen as 80° from the centre and from the rim alike.",
    but: "A vertex on the rim stands further from the arc than the centre does, so its two rays open at a shallower spread and take in exactly half. That factor of two is the difference between the two viewpoints, not a flourish in the formula.",
    skill: "inscribed-angle-theorem",
    fix: { mod: 14, slide: 4, what: "the circle slide, where the angle at P is measured live from the picture while P is dragged round the rim" },
  },
  "inscribed-angle-doubles-the-central": {
    you: "An inscribed angle is twice the arc it stands on.",
    but: "It is half of it. The centre holds the larger angle because it sits closest to the arc, and doubling a 100° central angle would demand 200°, wider than a straight line and so impossible anywhere inside a circle.",
    skill: "inscribed-angle-theorem",
    fix: { mod: 14, slide: 4, what: "the circle slide, whose ratio readout holds at 2 with the centre on top however far P is moved" },
  },

  // ── Number Theory ─────────────────────────────────────────────
  "one-test-fits-every-divisor": {
    you: "A divisibility check is a general trick: add up the digits, or look at the ending, and the same move settles whichever factor question comes along.",
    but: "Every rule comes from what 10 is worth modulo its own divisor. Ten leaves 1 mod 3 and mod 9, which is why digit sums work there; it leaves −1 mod 11, so 11 needs an alternating sum; it leaves 0 mod 2, 5 and 10, so only the ending matters there. Pointed at a divisor it was never derived for, a rule answers about a different number.",
    skill: "divisibility-rules",
    fix: { mod: 15, slide: 1, what: "the divisibility slide, where every rule is derived from the single value of 10 mod m" },
  },
  "whole-numbers-not-primes": {
    you: "Two numbers can be weighed against each other as they stand: multiply them, or see which one goes into which, without ever breaking either into primes.",
    but: "Everything a pair shares is carried by their primes. Fifteen is 3 × 5, so 9 shares its 3 without going into 15 at all, and multiplying 4 by 6 counts the 2 they both carry twice over, which is why 24 overshoots the 12 they already meet at.",
    skill: "gcd",
    fix: { mod: 15, slide: 0, what: "the gcd and lcm playground, where 12 and 18 are read one prime at a time instead of as whole numbers" },
  },
  "stops-at-a-common-divisor": {
    you: "Any number that divides both of them is the greatest common divisor, so the first one that turns up is the answer.",
    but: "Common is cheap and greatest is the work: 1, 2, 3 and 6 all divide 12 and 18. The greatest one carries every prime the pair shares, each to the smaller of its two powers, so a divisor that drops even one of those shared primes is common and nothing more.",
    skill: "gcd",
    fix: { mod: 15, slide: 0, what: "the prime by prime reading of the gcd, where each shared prime is taken to the smaller of its two exponents" },
  },
  "gcd-and-lcm-swapped": {
    you: "Greatest common divisor and least common multiple are two names for the number two numbers have in common, so either reading answers either question.",
    but: "They are opposite readings of the same prime list. The gcd takes the smaller power of each shared prime, so it lands at or below the smaller number; the lcm takes the larger power, so it lands at or above the bigger one. For 12 and 18 that is 6 and 36, and an answer sitting on the wrong side of both numbers is the giveaway.",
    skill: "lcm",
    fix: { mod: 15, slide: 0, what: "the playground where the same exponents give the gcd by minimum and the lcm by maximum" },
  },
  "everything-reduces-by-the-modulus": {
    you: "Working modulo 7 means replacing every number in sight by its remainder on division by 7, the exponent included, and reading off what is left.",
    but: "The base may be reduced as often as you like, because its remainder carries everything arithmetic mod 7 can see about it. The exponent may not: it counts multiplications, and those repeat on a lap of length p − 1, which is 6 here rather than 7. Turning 7 into 2 also leaves the cubing still to do.",
    skill: "modular-arithmetic",
    fix: { mod: 15, slide: 3, what: "Fermat's slide, where a huge exponent is measured against the cycle length rather than against the modulus" },
  },
  "powers-come-back-to-one": {
    you: "Fermat's theorem says the powers come back to 1, so a large power is 1 and the exponent stops mattering.",
    but: "They come back to 1 only at whole multiples of the lap, and mod 7 that lap is six long. One hundred is four past a multiple of six, so 3¹⁰⁰ sits exactly where 3⁴ sits, at 4. Landing on 1 is one case in six, not the rule.",
    skill: "modular-arithmetic",
    fix: { mod: 15, slide: 3, what: "the power cycle mod 7, walked round to the point where it returns to 1 and then carried on past it" },
  },
  "prime-is-a-search-that-comes-up-empty": {
    you: "Prime is the verdict a number gets when the hunt for a divisor finds nothing, so 1 qualifies and the hunting has to run all the way up to the number itself.",
    but: "Neither half is settled by searching. Prime means exactly two divisors and 1 has a single one, which is why the unique factorisation theorem says 'above 1'. And a composite splits into two factors that cannot both exceed the square root, so once the primes pass √n there is nowhere left for a factor to hide: after 7, the first uncrossed multiple of 11 is already 121.",
    skill: "primality",
    fix: { mod: 15, slide: 0, what: "the sieve, where 1 is struck out before the counting starts and the crossing stops at √N" },
  },

  // ── Financial Maths ───────────────────────────────────────────
  "rate-times-term": {
    you: "Growth of 10% a year for three years comes to 30% in total, because every year works on the sum I started with.",
    but: "Each year multiplies whatever is in the account now, so the years stack into a power rather than a product with the count. Three years of 10% is 1.1³, which is 33.1%, and the gap widens every year the money is left alone.",
    skill: "compound-vs-simple",
    fix: { mod: 16, slide: 2, what: "the compound interest slide, where the curve is drawn against the straight line of rate times term and the gap between the two is measured live" },
  },
  "rate-applied-once": {
    you: "One go of the rate settles it, whatever number of years the question names.",
    but: "The term is what says how many times the factor acts. Two years at 5% pay interest twice, and an annual fee is charged in each of its thirty years, so one application quietly answers a one period question that nobody asked.",
    skill: "simple-interest",
    fix: { mod: 16, slide: 2, what: "the year by year table, where the same rate is applied again for every single year of the term" },
  },
  "returns-subtract": {
    you: "Percentage changes combine by adding and subtracting them, so a 50% gain and a 50% loss leave the money where it started.",
    but: "Each change multiplies whatever is there at the time, and the second one acts on a different amount from the first. 1.5 × 0.5 = 0.75, so the loss falls on the enlarged pot and a quarter of the money has gone.",
    skill: "compound-vs-simple",
    fix: { mod: 16, slide: 1, what: "the two trips panel, where one factor adds more going forward than it takes off coming back, because each move acts on a different amount" },
  },
  "schedule-does-not-matter": {
    you: "The rate is the rate, so when the interest is actually credited cannot change what a year comes to.",
    but: "Interest credited earlier starts earning earlier. The same 5% adds $100 over two years while the deal stays simple and $102.50 once it is credited yearly, and 5% a month compounds to 79.6% in a year rather than the 60% on the advert.",
    skill: "compound-interest",
    fix: { mod: 16, slide: 9, what: "the credit card rate, where a monthly 5% is turned into what a year of it actually costs" },
  },
  "money-earns-from-arrival": {
    you: "Money earns a full period of interest from the moment it arrives, so a deposit made today already has a year on it.",
    but: "Interest is paid for time that has passed, and none has passed yet. The last of three $200 deposits is still worth exactly $200 at the moment of valuation, while the first, with two years behind it, has reached $220.50. Handing the newcomer a period anyway credits the account with a year the calendar never supplied.",
    skill: "annuity-future-value",
    fix: { mod: 16, slide: 5, what: "the cost of waiting slide, where every euro counts for exactly the number of months it has been in the account" },
  },
  "factor-direction-does-not-matter": {
    you: "Growing money and discounting it are the same move, so which way round the factor goes makes no difference.",
    but: "One multiplies by (1+r)ᵗ and the other divides by it, so the two answers land on opposite sides of the sum you started with, and which quantity goes on top decides which of them is being measured. A present value looks back to today, and multiplying sends the promise further away instead.",
    skill: "present-value",
    fix: { mod: 16, slide: 1, what: "the discounting challenge, where the option that multiplies instead of dividing is named as the commonest slip in the subject" },
  },

  // ── Parametric ────────────────────────────────────────────────
  "x-and-t-interchangeable": {
    you: "x and t are two names for the same number, so the value of x drops straight into wherever t appears.",
    but: "x = 2t says x is twice t, not that it is t, and x = t + 1 says t is one less than x rather than one more. The parameter has to be recovered from the x equation first, because every later step is about the t that x pins down and not about x itself.",
    skill: "parametric-substitution",
    fix: { mod: 17, slide: 0, what: "the frame where t enters as a third variable that drives x and y and answers to neither" },
  },
  "trig-pair-is-always-unit": {
    you: "cos and sin always draw the unit circle, so a number multiplying them changes nothing.",
    but: "The multiplier is the reach: 5cos(t) gets out to 5 while 3sin(t) only gets to 3, so the identity comes back as (x/5)² + (y/3)² = 1 rather than x² + y² = 1. The identity is about cos and sin themselves, and whatever stands in front of them has to be carried through it.",
    skill: "elimination",
    fix: { mod: 17, slide: 2, what: "the elimination worked on x = 2cos(t), y = 2sin(t), where the 2 survives and arrives squared as 4" },
  },
  "slope-ratio-inverted": {
    you: "dy/dx for a parametric curve is dx/dt divided by dy/dt.",
    but: "Slope is rise over run, so the rise has to sit on top: dy/dt over dx/dt. Upside down it answers how far x moves per unit of y, which is the reciprocal of the gradient and agrees with it only where both happen to be 1.",
    skill: "parametric-derivative",
    fix: { mod: 17, slide: 3, what: "the tick-cancelling derivation, where rise over run puts dy/dt above dx/dt and the shared tick divides out" },
  },
  "minus-sign-is-decoration": {
    you: "A minus sign is decoration on a number rather than part of its value, so once the size is right the answer is right.",
    but: "The sign says which side of zero a value sits on. Dropping it still produces a number, which is exactly why it feels harmless, and that number belongs to a different problem: the point ends up on the opposite side of the turn, or the quantity comes back as its own reflection.",
    skill: "parametric-basics",
    fix: { mod: 17, slide: 1, what: "the t scrubber, where the printed value of cos(t) turns negative as the point crosses to the left half" },
  },

  // ── Analytic Geometry 3D ──────────────────────────────────────
  "minus-is-just-punctuation": {
    you: "A minus sign in front of a component is punctuation, and the number underneath it is what goes into the working.",
    but: "In space the minus is the direction itself: (2,−3,6) leans the opposite way to (2,3,6). Drop it inside a dot product and a total of zero, which is what a right angle looks like, becomes a total of ten, which looks like nothing of the kind.",
    skill: "dot-product",
    fix: { mod: 18, slide: 3, what: "the lighting slide, where the sign of a dot product is the whole difference between a lit face and a dark one" },
  },
  "dot-product-is-already-the-answer": {
    you: "A dot product is the finished quantity, so the lengths underneath it are tidying up rather than part of the answer.",
    but: "Stretch either arrow and the dot product grows while the angle between them and the distance to the plane stay exactly where they were, so by itself it cannot be reporting either one. Dividing by the lengths is what takes those sizes back out.",
    skill: "dot-product",
    fix: { mod: 18, slide: 7, what: "the point to plane slide, where the raw numerator climbs and climbs while the real distance flatly refuses to move" },
  },
  "length-is-the-parts-added-up": {
    you: "The size of an arrow is whatever its entries come to when they are added up.",
    but: "The three entries run along directions square to one another, so they never simply add: each one contributes its square, and the root at the end turns that total back into a length. (2,3,6) adds to 11 and is 7 long.",
    skill: "vector-magnitude",
    fix: { mod: 18, slide: 1, what: "the distance slide, where the third square is built by hand out of Pythagoras used a second time" },
  },
  "third-coordinate-does-not-count": {
    you: "The third coordinate is a label attached to a point rather than another direction that has to be reckoned with.",
    but: "z stands at right angles to both of the others, so it never folds into them and never quietly cancels. Leave it out and the answer describes the shadow the arrow casts on the floor rather than the arrow itself.",
    skill: "3d-distance",
    fix: { mod: 18, slide: 1, what: "the distance slide, where moving one coordinate moves only its own leg and still changes d" },
  },
  "plane-is-fixed-by-its-points": {
    you: "A plane is pinned down by the points it passes through, and which way it faces is not a separate thing to be stated.",
    but: "Two points fix only a line, and a whole family of planes still turns about that line. The tilt has to arrive as a normal vector, which is why the coefficients of 2x−3y+6z=12 are the direction while the intercepts are merely three of the points it happens to contain.",
    skill: "plane-definition",
    fix: { mod: 18, slide: 6, what: "the room of planes, where a plane is everything perpendicular to one arrow and the constant only slides it" },
  },
  "all-vector-products-are-one-move": {
    you: "Dot, cross and sum are three names for putting two vectors together, so any of them answers when two vectors have to be combined.",
    but: "They do not even agree on what comes back. A dot product is one number saying how much the two agree, a cross product is an arrow square to both whose length is an area, and a sum is the two walks taken one after the other. On the same pair they give three different answers.",
    skill: "cross-product",
    fix: { mod: 18, slide: 2, what: "the three operations set out side by side: one walk, one number and one fresh perpendicular arrow" },
  },
  "cross-product-ignores-the-angle": {
    you: "The parallelogram two vectors span has an area of one length times the other, whatever angle they happen to sit at.",
    but: "Only the part of the second arrow standing away from the first builds any area, so the product of the lengths is the most it could ever reach and it reaches it only at a right angle. Slide the two together and the area drains to nothing while both lengths stay exactly as they were.",
    skill: "cross-product",
    fix: { mod: 18, slide: 4, what: "the angle slider, where the shaded parallelogram peaks square on and vanishes the moment the two line up" },
  },

  // ── Proofs ────────────────────────────────────────────────────
  "examples-count-as-proof": {
    you: "A claim about every number is settled once enough cases have been tried and they all work.",
    but: "Trying cases tests the claim only where it was evaluated, and every case left untried carries the full risk still. n² + n + 41 survives forty straight checks and then breaks at n = 40, so the run of successes was never doing the work it appeared to be doing.",
    skill: "counterexample",
    fix: { mod: 19, slide: 1, what: "the Evidence and Proof columns, where 'many examples all work' is filed on the side that settles nothing" },
  },
  "base-case-is-enough": {
    you: "Once the statement is checked at the first value, induction carries it the rest of the way.",
    but: "The base case pins one rung and nothing above it. What reaches the rest of the ladder is the inductive step, the argument that truth at k forces truth at k+1, and without it the first rung is only one more checked example.",
    skill: "proof-by-induction",
    fix: { mod: 19, slide: 5, what: "the two-step card, where the base case pushes the first domino and the step is what makes each one knock over the next" },
  },
  "converse-comes-free": {
    you: "If P forces Q, then Q forces P as well.",
    but: "'If P then Q' rules out one combination only, P true with Q false, and says nothing about Q arriving by some other route. x = 2 gives x² = 4, and yet x² = 4 happens at x = −2 too, so the reverse reading is a fresh claim that has to be earned separately.",
    skill: "converse",
    fix: { mod: 19, slide: 2, what: "the rewrite gate, where the converse of 'divisible by 4 implies even' is killed off by n = 6" },
  },
  "negation-leaves-the-shape-alone": {
    you: "Negating a statement means negating its pieces and leaving its shape as it was.",
    but: "The shape is the first thing the negation acts on. ¬ crossing 'every x' leaves 'some x does not', not 'every x does not', and flipping an arrow reverses it as well as negating it. Keep the shape and you hold a different claim: 'every prime is even' dies at 3, and 'not divisible by 4 implies not even' dies at 6.",
    skill: "contrapositive",
    fix: { mod: 19, slide: 2, what: "the negation gate, where you fill in what ¬ leaves behind on a quantifier before the same flip is run on an arrow" },
  },
  "unproved-means-undecided": {
    you: "A statement nobody has proved is neither true nor false yet.",
    but: "Truth is not handed out by proofs. n² + n + 41 was already false at n = 40 long before anyone checked it, and Gödel's sentence is true precisely because the system cannot prove it. What runs short is the reach of proof, never the fact of the matter.",
    skill: "proof-by-contradiction",
    fix: { mod: 19, slide: 7, what: "the two columns of what Gödel does and does not mean, where 'anything can be true or false' is set against truth being larger than proof" },
  },
  "assumes-what-it-proves": {
    you: "A proof may lean on the statement it is setting out to establish.",
    but: "Anything resting on the conclusion shows only that the conclusion agrees with itself. The √2 argument closes against 'in lowest terms', a condition imposed in the setup, and an induction spends a hypothesis granted for one k, so in both cases what breaks is something assumed rather than the thing being proved.",
    skill: "proof-by-contradiction",
    fix: { mod: 19, slide: 4, what: "the √2 walkthrough, where the contradiction lands on the 'no common factors' written into the setup before a line of algebra was done" },
  },

  // ── Olympiad ──────────────────────────────────────────────────
    "possible-looking-means-possible": {
    you: "If nothing I try rules a thing out, some arrangement of it must exist.",
    but: "Failing to find the obstruction and there being none are different things. A domino covers one square of each colour wherever it lands, so the colour count rules out every arrangement at once, before a single one has been attempted.",
    skill: "invariant-argument",
    fix: { mod: 20, slide: 0, what: "Loyd's sliding puzzle, where a whole country was sure a solution existed and one parity count showed it never could" },
  },
  "left-free-means-undetermined": {
    you: "A quantity the problem leaves free to move is free to come out differently.",
    but: "Unspecified is not the same as undetermined. The third point can be dropped anywhere on the circle and the inscribed angle never shifts, because the arc it faces was fixed before the point was chosen, and the last number on the board is odd however the moves fall, because the parity of the total was fixed in the same way.",
    skill: "inscribed-angle-theorem",
    fix: { mod: 20, slide: 3, what: "the circle where P is dropped again and again and the angle refuses to move" },
  },
  "pigeonhole-is-about-even-spread": {
    you: "Items dropped into boxes spread out evenly, so the principle is about every box getting its share.",
    but: "The principle exists because they do not spread evenly. More items than boxes forces some box to hold two or more, and that is the whole of it: the run to count against is the one that keeps every box just short, not the one that fills them all.",
    skill: "pigeonhole-principle",
    fix: { mod: 20, slide: 5, what: "the five points dropped in a square, where one quarter is forced to take two however evenly they are spread" },
  },
  "equality-case-is-an-accident": {
    you: "Equal values are one case among many, with nothing special about them.",
    but: "Equal values are where a bound is actually met. A sum fixed at 10 releases its largest product at 5 and 5 and nowhere else, and a²+b²+c² comes down to ab+bc+ca only when all three agree, which is why setting every variable equal is the first thing worth testing.",
    skill: "am-gm-inequality",
    fix: { mod: 20, slide: 2, what: "the split bar, where the product tops out at the even cut and touches the gold lid exactly once" },
  },
  "the-tool-needs-special-numbers": {
    you: "A principle this powerful must carry conditions about what it may be used on: primes, positive numbers, boxes of the same size.",
    but: "Reach is the point of these tools. Pigeonhole asks nothing of the boxes except that there are fewer of them than there are items, and a²+b²+c² ≥ ab+bc+ca is built out of a sum of squares, so no real triple escapes it, negative ones included.",
    skill: "am-gm-inequality",
    fix: { mod: 20, slide: 2, what: "the AM-GM panel, where the statement is written out with the one condition it really carries" },
  },

  // ── Derivatives ───────────────────────────────────────────────
  "derivative-is-the-same-function": {
    you: "Differentiating hands the same curve back, so the derivative at a point is just what the function is worth there.",
    but: "f′ is a different function, and its height at each x is how steeply f is climbing there. x² − 4x is worth −3 at x = 3 while its slope is 2, and sine turns into cosine rather than staying sine.",
    skill: "power-rule",
    fix: { mod: 21, slide: 1, what: "the power-rule slide, where three slope readings are taken off f by hand and f′ is only drawn afterwards, through them" },
  },
  "exponent-does-one-job": {
    you: "Differentiating xⁿ is a single move, so the exponent either comes down in front or steps down by one, not both.",
    but: "Both happen, and neither is optional. The n out front counts how many copies of x a nudge disturbs, and the step down upstairs is the one copy that nudge spends, so an answer missing either half is the derivative of some other curve.",
    skill: "power-rule",
    fix: { mod: 21, slide: 1, what: "the power-rule slide, where the same rule is dragged through n = 1 to 5 and each half-done answer is named" },
  },
  "chain-rule-inner-at-speed-one": {
    you: "The derivative of a bracket is the derivative of the outside, and whatever sits inside comes along untouched.",
    but: "A composition carries two rates and they multiply, like gears in series. Leave the inner one out and you have quietly declared that the inside moves at speed one, or on x² + y² = 50 that y does not move with x at all, and neither is true.",
    skill: "chain-rule",
    fix: { mod: 21, slide: 2, what: "the two-gear card, where the outer rate and the inner rate multiply and the forgotten gear is named" },
  },
  "product-rule-single-term": {
    you: "The derivative of a product is a single term, because only one thing is really changing at a time.",
    but: "Both factors move at once and each movement is worth counting on its own, so the answer is a sum. Every term the rule produces has exactly one factor differentiated and the other left exactly as it was, which is a shape you can check before you check any arithmetic.",
    skill: "product-rule",
    fix: { mod: 21, slide: 2, what: "the product rule card, where each part takes a turn differentiating while the other stands still" },
  },
  
  // ── Integrals ─────────────────────────────────────────────────
  "integral-reads-f-at-the-bounds": {
    you: "A definite integral is the function's own value at the top bound minus its value at the bottom one.",
    but: "Those are two heights, and a difference of heights is still a height, not an area. The integral asks for an accumulator whose growth rate is f, and it is the difference in what that accumulator has gathered that measures the region.",
    skill: "fundamental-theorem",
    fix: { mod: 22, slide: 2, what: "the Fundamental Theorem slide, where F is built as the area gathered so far and only then read at the two ends" },
  },
  "divides-by-the-old-exponent": {
    you: "Integrating a power means dividing by the exponent that is already showing.",
    but: "The divisor has to be the exponent you land on, not the one you set off from: differentiating xⁿ⁺¹ brings n+1 down in front, and only dividing by that same n+1 cancels it. Divide by whatever was showing and even eˣ, whose exponent is the variable itself, gets carved up.",
    skill: "power-rule-integration",
    fix: { mod: 22, slide: 3, what: "the power rule run backwards, where the division uses the new exponent and the answer is checked by differentiating it back" },
  },
  "raises-the-power-and-stops": {
    you: "Integrating a power is done by raising the exponent by one.",
    but: "Raising alone overshoots: differentiate x⁴ and 4x³ comes back, four times the x³ that was wanted. The division by the new exponent is there to cancel the factor the power rule drops out front, so it is half of the move rather than a tidying step.",
    skill: "power-rule-integration",
    fix: { mod: 22, slide: 3, what: "the power rule as two separate moves, with the free check that catches the dropped division" },
  },
  "integrating-is-differentiating-again": {
    you: "Integration is the derivative rules applied once more, so the exponent still comes down in front.",
    but: "It is the same relationship read from the other end, not run a second time. Differentiating x³ gives 3x², so 3x² cannot also be the thing x³ came from: the antiderivative is whatever differentiates back into x³.",
    skill: "basic-antiderivatives",
    fix: { mod: 22, slide: 3, what: "the table where every rule is a derivative read in reverse, each line checked by differentiating the answer back" },
  },
  // The integral of cosine offers a negated cosine, which is not a stray
  // minus sign: a negated cosine is the antiderivative of SINE, so the
  // neighbouring line of the table has been read and its sign carried
  // across. That is a different belief and it has its own name.
  "trig-antiderivative-signs-guessed": {
    you: "Integrating sine or cosine swaps the two and drops a minus somewhere, and which of them gets it is a coin toss.",
    but: "Nothing is left to guess, because every line is a derivative read backwards. Differentiating sin gives +cos, so ∫cos dx is +sin; differentiating cos gives −sin, so ∫sin dx is −cos. Differentiating your own answer back settles the sign every time.",
    skill: "basic-antiderivatives",
    fix: { mod: 22, slide: 3, what: "the table where every rule is a derivative read in reverse, each line checked by differentiating the answer back" },
  },
  "reverses-the-subtraction": {
    you: "Which way round a subtraction goes is not worth checking, since the two orders differ only by a sign.",
    but: "That sign is the answer's direction. Area is gathered from left to right, so it is the top reading minus the bottom one, and the gap between two curves is the upper minus the lower. Reverse either and the answer comes back as the exact negative of the truth.",
    skill: "definite-integral",
    fix: { mod: 22, slide: 2, what: "the three steps of the Fundamental Theorem, where the last one subtracts in a fixed order" },
  },
  "exponential-treated-as-a-constant": {
    you: "eˣ is a fixed number multiplying the integrand, so it can be left outside while the rest is integrated on its own.",
    but: "A constant walks out of an integral precisely because it does not move when x does, and eˣ moves faster than anything standing beside it. Pulled outside ∫x·eˣ dx it would leave eˣ·x²/2, whose derivative by the product rule carries an extra eˣ·x²/2 that the integrand never had.",
    skill: "exponential-integral",
    fix: { mod: 22, slide: 5, what: "integration by parts, where a product is traded for a simpler integral rather than split into two" },
  },
  // ── Untagged distractors ─────────────────────────────────────────────────────
  // The beliefs behind distractors on questions that would otherwise teach
  // this model nothing, because a wrong answer with no `why` entry is
  // evidence about nobody. A few carry no `fix`: the belief is real and the
  // evidence for it is real, but no slide in the project currently takes it
  // apart, and pointing at a slide that does not is worse than saying
  // nothing. Those are the honest gaps, and they are a list of slides to
  // write.

  "vertex-drops-the-minus": {
    you: "The turning point sits at b/2a, so I read its sign straight off b.",
    but: "It is −b/2a. The minus is not decoration: it is what sends the vertex left when b grows, and the bare fraction sends it the other way. With a negative too, dropping it flips the answer twice and lands you somewhere that was never on the curve.",
    skill: "completing-the-square",
    fix: { mod: 1, slide: 5, what: "completing the square, which is the move that finds the centre" },
  },
  "4ac-sign-ignored": {
    you: "b² − 4ac says subtract, so I subtract 4ac whatever sign c is carrying.",
    but: "When c is negative, 4ac is already negative, and subtracting a negative adds. In x²−4x−1 that is 16−(−4)=20, not 12, so the roots come out further apart rather than closer. A negative c always widens a parabola's crossings, never narrows them.",
    skill: "quadratic-formula",
    fix: { mod: 1, slide: 5, what: "completing the square, with the expansion run backwards" },
  },
  "forgets-to-divide-by-2a": {
    you: "Once the square root is worked out, the answer is −b ± √Δ.",
    but: "All of −b ± √Δ sits over 2a, and skipping the division doubles both roots at once. You can catch it without redoing anything: the two answers have to straddle the vertex at −b/2a, and 4±√20 does not sit either side of 2.",
    skill: "quadratic-formula",
    fix: { mod: 1, slide: 5, what: "completing the square, with the expansion run backwards" },
  },
  "optimum-is-not-the-square": {
    you: "The biggest rectangle you can build from a fixed perimeter is some ordinary one, not the square.",
    but: "Fix the perimeter and the area is itself a downward parabola in the side length, with its peak exactly where the two sides meet. Every step away from the square shortens one side faster than it lengthens the other, so it costs area in both directions.",
    skill: "word-problems",
    fix: { mod: 1, slide: 8, what: "structural fluency, where the letter and the ask are deliberately different" },
  },
  "perimeter-read-as-one-pair": {
    you: "A perimeter of 20 lets the sides be 10 and 10.",
    but: "Twenty is all four sides, and 10 by 10 would need forty. Half the perimeter is what one long side and one short side share, so here they share 10 and the best the square can do is 5 by 5.",
    skill: "word-problems",
    fix: { mod: 1, slide: 8, what: "structural fluency, where the letter and the ask are deliberately different" },
  },

  "ignores-the-free-side": {
    you: "Two hundred metres of fence encloses the same field whether or not a river runs along one edge.",
    but: "The river pays for one side, so the fence only has to cover three, and that changes which shape spends it best. With four sides the answer is a square; with three it is twice as wide as it is deep, and the area it buys is half as much again.",
    skill: "optimization",
    fix: { mod: 21, slide: 3, what: "the optimisation slide, where f′ = 0 finds the suspects and f″ decides which of them is the maximum" },
  },
  "optimum-is-always-a-square": {
    you: "Whatever the setup, the most area for a given length of fence is a square.",
    but: "The square wins only when all four sides cost the same. Change what is being spent and the winner changes with it: one free side makes it a 2:1 rectangle, and a fixed diagonal makes it something else again. The shape is an answer, not a rule.",
    skill: "optimization",
    fix: { mod: 21, slide: 3, what: "the optimisation slide, where the shape that wins is read off the function being maximised rather than assumed" },
  },
  "lhopital-differentiates-the-quotient": {
    you: "L'Hôpital means differentiate the whole fraction and then take the limit.",
    but: "It replaces the top with the derivative of the top and the bottom with the derivative of the bottom, separately. Differentiating the quotient instead brings in the quotient rule and answers a different question entirely, usually one with no 0/0 left in it to fix.",
    skill: "lhopital-rule",
    fix: { mod: 21, slide: 7, what: "the L’Hôpital card, where the top and the bottom are differentiated separately and the quotient rule never enters" },
  },
  "log-integral-starts-from-zero": {
    you: "An integral that comes back as a logarithm starts counting from zero, so the lower limit contributes nothing.",
    but: "ln(1) is zero, not ln(0), and that is the only reason this one is tidy. The area under 1/x from 1 to e is ln(e) − ln(1) = 1, and the lower limit is doing work: it is where the running total was set to zero in the first place.",
    skill: "log-integral",
    fix: { mod: 22, slide: 2, what: "the Fundamental Theorem slide, where F is built as the area gathered so far and only then read at the two ends" },
  },
  "reads-the-integrand-as-the-answer": {
    you: "The value of a definite integral is roughly the size of the numbers inside it.",
    but: "An integral is an accumulated area, not a reading of the expression. Between 1 and e the height 1/x falls from 1 to about 0.37 across a width of 1.718, and the area those two build together is exactly 1, which is neither the width nor any height on the way.",
    skill: "log-integral",
    fix: { mod: 22, slide: 2, what: "the three steps of the Fundamental Theorem, where the last one subtracts in a fixed order" },
  },
  "picks-the-other-unknown": {
    you: "Once the system is solved, the first number that comes out is the answer.",
    but: "A system hands you both unknowns and the question only asked for one. Here x comes out as the child tickets and the question wanted adults, so solving perfectly and answering the wrong letter looks exactly like arithmetic that went wrong.",
    skill: "word-problems",
    fix: { mod: 3, slide: 2, what: "the closing check of the elimination slide, where the pair found is fed back into the other equation and has to agree" },
  },
  "splits-the-total-evenly": {
    you: "If 120 tickets brought in 780, the split is near half and half.",
    but: "Half and half would bring in 780 only if the two prices were equal. They are not, so the number of dearer tickets is pinned by the money, not by the count: every adult ticket swapped for a child one costs exactly three, and the gap from the all-child total decides how many there are.",
    skill: "word-problems",
    fix: { mod: 3, slide: 2, what: "the closing check of the elimination slide, where the pair found is fed back into the other equation and has to agree" },
  },
  // "rational-root-ignores-the-constant" ("any small whole number is a
  // candidate") is deliberately absent. A reader holding it would call both
  // 3 and 5 candidates and so could not pick either, which means no wrong
  // option in this bank encodes it, and the rule at the top of this file
  // says an entry has to be earned by one.
  //
  // The 3 on the rational-root question is not that belief: under it 5 is a
  // candidate too, so it cannot be what makes a reader call 3 impossible.
  // Reading the two lists the wrong way round does exactly that, and it is
  // its own belief, below.
  "rational-root-lists-swapped": {
    you: "The top of a candidate comes from the leading coefficient and the bottom from the constant.",
    but: "It is the other way round, and the reason is where each one has to divide. A root p/q clears the equation only when p divides the constant and q divides the leading coefficient, so 2x³−x²+3x−6 puts ±1,2,3,6 on top over ±1,2 underneath. Swap the lists and 3 looks impossible when it is one of the strongest candidates there is.",
    skill: "rational-root-theorem",
    fix: { mod: 4, slide: 6, what: "the root probe, where each candidate is put through p(x) and the leftover comes back carrying its own sign" },
  },
  "rational-root-must-be-whole": {
    you: "A rational root candidate has to be a whole number.",
    but: "The theorem says rational, and the denominator comes from the leading coefficient. With a 2 in front, 3/2 is exactly as legitimate a candidate as 3, which is the whole reason the leading coefficient appears in the statement at all.",
    skill: "rational-root-theorem",
    fix: { mod: 4, slide: 6, what: "the root probe, where each candidate is put through p(x) and the leftover comes back carrying its own sign" },
  },
  "conjugate-flips-both-signs": {
    you: "The partner of 2+i is −2−i, because a conjugate flips the sign.",
    but: "It flips only the imaginary part. Real coefficients mean the polynomial cannot tell i from −i, so swapping them has to leave it unchanged, and that swap touches the i and nothing else: 2+i pairs with 2−i.",
    skill: "factor-theorem",
    fix: { mod: 13, slide: 3, what: "the a and b sliders with the live angle readout, where changing one sign walks the point into a different quadrant" },
  },
  "every-zero-of-the-bottom-is-an-asymptote": {
    you: "Every value that makes the denominator zero is a vertical asymptote.",
    but: "Only the ones the numerator does not cancel. In (x+3)/(x²−9) the bottom factors as (x−3)(x+3) and the +3 bracket cancels, so at x=−3 the graph has a hole rather than a wall. A zero denominator says something is wrong there; it does not say what.",
    skill: "polynomial-division",
    fix: { mod: 4, slide: 1, what: "the end behaviour slide, where the top power is pulled out in front and every other term is divided into irrelevance" },
  },
  "constant-sequence-is-not-arithmetic": {
    you: "A sequence that never changes is not really arithmetic, since nothing is being added.",
    but: "Zero is a common difference like any other, and adding it every step is exactly what makes the sequence constant. Ruling d=0 out would also rule out the one case every arithmetic rule has to keep working on, which is the test of whether the rule was stated properly.",
    skill: "arithmetic-sequence",
    fix: { mod: 6, slide: 1, what: "the two rules built side by side, where getting from a₁ to aₙ is shown to cross n − 1 gaps" },
  },
  "continuity-is-about-being-defined": {
    you: "A function is continuous at a point as long as it has a value there.",
    but: "Having a value is one of three things needed, and the one that does the work is that the limit agrees with it. A jump has a perfectly good value on both sides and is still broken, because the approach and the arrival disagree.",
    skill: "continuity",
    fix: { mod: 7, slide: 4, what: "the three continuity pictures, where the same limit survives f(2) being missing and then being wrong" },
  },
  "equal-denominators-read-as-circle": {
    you: "An ellipse with different denominators is really a circle written awkwardly.",
    but: "The denominators are the two radii squared, so equal ones give a circle and different ones give an ellipse stretched along whichever axis carries the bigger number. Here 9 and 4 mean three across and two up, which no circle does.",
    skill: "conic-sections",
    fix: { mod: 9, slide: 3, what: "the conic gallery, where circle, ellipse, parabola and hyperbola are put side by side and the denominators are read as the two radii" },
  },
  "richter-is-linear": {
    you: "Two steps up the Richter scale is roughly twice the energy.",
    but: "It is a logarithmic scale, so a step is a multiplication rather than an addition. Each unit is about thirty-two times the energy released, which puts two units at roughly a thousand times, and that is why a 7 and a 5 are not neighbours in any sense a building notices.",
    skill: "log-scale-applications",
    fix: { mod: 10, slide: 1, what: "the counting slide, where log₂(x) is read as 'how many times must I multiply 2 to get x'" },
  },
  "binomial-forgets-the-coefficients": {
    you: "In (2x+3)⁴ the binomial coefficient is the whole story, so the 2 and the 3 come along unchanged.",
    but: "Each term is C(4,k)·(2x)^k·3^(4−k), and both numbers get raised to a power of their own. For the x² term that is 6·4·9, which is 216, and dropping either power loses most of it.",
    skill: "binomial-theorem",
    fix: { mod: 11, slide: 7, what: "the decision table, where two questions, does order matter and may things repeat, pick the cell before a formula is written" },
  },
  "divides-by-the-wrong-orderings": {
    you: "To turn orderings into sets, divide by how many were picked.",
    but: "Divide by how many ways those picks can be ARRANGED, which for four is 4! = 24, not 4. Every set of four appears once per running order, so 3024/24 = 126, and dividing by 4 or by 6 leaves several copies of each set still standing.",
    skill: "permutations",
    fix: { mod: 11, slide: 4, what: "the team slide, where six orderings of the same three names collapse into one choice" },
  },
  "ordered-count-is-the-set-count": {
    you: "The number of ways to pick four athletes is the number of ways to pick and order them.",
    but: "Every set of four shows up once for each running order, and four runners can be ordered 24 ways. So 3024 orderings are 3024/24 = 126 distinct sets, and dividing by the orderings is the whole difference between a permutation and a combination.",
    skill: "permutations",
    fix: { mod: 11, slide: 4, what: "the team slide, where six orderings of the same three names collapse into one choice" },
  },
  "one-sigma-read-as-two": {
    you: "One standard deviation either side of the mean covers about 95%.",
    but: "One sigma is about 68% and two is about 95%. Here 162 and 178 are exactly one deviation out from 170, so the answer is the smaller figure, and the two are worth keeping apart because the gap between them is most of the tail you were asked about.",
    skill: "basic-probability",
    fix: { mod: 12, slide: 2, what: "the sample space card, where Ω is written out before any fraction is, because a wrong Ω makes every later number wrong" },
  },
  "bounded-orbit-means-whole-numbers": {
    you: "An orbit made of whole numbers is a tidy orbit, so the point is inside the set.",
    but: "Inside means the orbit stays bounded forever, and 0, 1, 2, 5, 26 is already doubling and then squaring away. Whole numbers are a coincidence of c=1, not evidence of anything: the test is whether the terms stay put, and these are leaving.",
    skill: "complex-arithmetic",
    fix: { mod: 13, slide: 2, what: "the four step walk 1, i, −1, −i, where every second press lands the point back on the real axis" },
  },
  "mod-returns-the-divisor": {
    you: "n mod m is about m, so the answer is m or something close to it.",
    but: "It is the remainder left after taking out as many whole m as will fit, so it is always strictly smaller than m. Fifteen holds three fours with three left over, and an answer of 4 would mean another four still fits.",
    skill: "modular-arithmetic",
    fix: { mod: 15, slide: 1, what: "the divisibility slide, where every rule is derived from the single value of 10 mod m" },
  },
  "digit-sum-rule-read-backwards": {
    you: "If the digits add to a multiple of 9 the number is divisible by 9 and not by 3.",
    but: "Nine is a multiple of three, so anything divisible by 9 is divisible by 3 as well. The digits of 342 add to 9, which settles both at once, and the two rules are the same rule read at two strengths rather than two rival verdicts.",
    skill: "divisibility-rules",
    fix: { mod: 15, slide: 1, what: "the divisibility slide, where every rule is derived from the single value of 10 mod m" },
  },
  "prime-exponents-guessed": {
    you: "Once the right primes are found, the exponents can be arranged to taste.",
    but: "Each exponent counts how many times that prime actually divides in, and the product has to come back to the original. 2×3²×5 is 90 and 2×3×5² is 150, so only 2²×3×5 returns 60, and multiplying the answer back is the free check.",
    skill: "prime-factorization",
    fix: { mod: 15, slide: 0, what: "the prime by prime reading of the gcd, where each shared prime is taken to the smaller of its two exponents" },
  },
  "divisor-count-counts-primes": {
    you: "The number of divisors is the number of primes in the factorisation, or of the factors written down.",
    but: "Every divisor is a choice of how much of each prime to take, including none. 72 is 2³×3², so the choices are four for the 2 and three for the 3, giving 4×3 = 12 divisors, which is why the exponents get a +1 before they multiply.",
    skill: "prime-factorization",
    fix: { mod: 15, slide: 0, what: "the playground where the same exponents give the gcd by minimum and the lcm by maximum" },
  },
  "rule-of-72-multiplies": {
    you: "The Rule of 72 pairs with the rate directly, so 8% gives about 8 years, or 72 and 8 multiply.",
    but: "It divides: 72/8 is 9 years. The division is what makes it a rule at all, since doubling time has to fall as the rate rises, and only the quotient does that.",
    skill: "rule-of-72",
    fix: { mod: 16, slide: 2, what: "the year by year table, where the same rate is applied again for every single year of the term" },
  },
  "risk-adds-like-money": {
    you: "Two holdings that each swing 20% make a portfolio that swings 20%, or the average of the two.",
    but: "Risk adds in squares, not in line, when the two move independently. Half of each gives √(0.1²+0.1²) ≈ 14.1%, and that gap between 20 and 14.1 is the entire reason anybody diversifies.",
    skill: "portfolio-risk",
    fix: { mod: 16, slide: 2, what: "the compound interest slide, where the curve is drawn against the straight line of rate times term and the gap between the two is measured live" },
  },
  "parametric-reads-as-a-graph": {
    you: "x=cos(t), y=sin(t) is a graph, so it draws a wave like cos and sin do.",
    but: "A wave is what you get plotting either one against t. Here t is not an axis at all: it drives both coordinates at once, and a point whose x² + y² stays at 1 for every t has nowhere to go but round a circle.",
    skill: "circle-parametrization",
    fix: { mod: 17, slide: 0, what: "the frame where t enters as a third variable that drives x and y and answers to neither" },
  },
  "eliminating-is-substituting-zero": {
    you: "Eliminating the parameter means setting t to zero and seeing what is left.",
    but: "Setting t=0 gives one point on the curve, not the curve. Eliminating means finding the relation between x and y that holds for every t at once, which is why the usual move is an identity like cos²+sin²=1 rather than a number.",
    skill: "eliminating-parameter",
    fix: { mod: 17, slide: 2, what: "the elimination worked on x = 2cos(t), y = 2sin(t), where the 2 survives and arrives squared as 4" },
  },
  "vertical-line-test-read-as-shape": {
    you: "A curve fails to be a function when it is curved, or when it has a break in it.",
    but: "The test is whether one x can carry two y values. x=t, y=1/t has a break and passes; a circle is smooth everywhere and fails, because almost every vertical line through it meets it twice. Shape has nothing to do with it.",
    skill: "vertical-line-test",
    fix: { mod: 17, slide: 0, what: "the frame where t enters as a third variable that drives x and y and answers to neither" },
  },
  // The z-coordinate question offers 3, which is not a skipped halving: 3 is
  // the midpoint of the y pair, so the arithmetic is right and the slot is
  // wrong. That is its own belief, and it is the reason this question asks
  // for one coordinate rather than three.
  "reads-the-wrong-axis": {
    you: "The coordinates of a point in space are interchangeable, so the one I work out first answers the question.",
    but: "Each slot runs its own arithmetic and reports on its own direction. Averaging 0 and 8 gives the midpoint's z, which is 4, while averaging 0 and 6 gives 3: a true fact about y and no answer at all about z. Getting the arithmetic right in the wrong column is still the wrong column.",
    skill: "3d-midpoint",
    fix: { mod: 18, slide: 1, what: "the distance slide, where moving one coordinate moves only its own leg and still changes d" },
  },
  "midpoint-keeps-the-endpoint": {
    you: "The midpoint of a segment carries the far end's coordinate, or its full length.",
    but: "Each coordinate of the midpoint is the average of the two, so the z between 0 and 8 is 4. Answering 8 gives back the endpoint you started from, and a midpoint that equals an endpoint would mean the segment had no length.",
    skill: "3d-midpoint",
    fix: { mod: 18, slide: 1, what: "the distance slide, where moving one coordinate moves only its own leg and still changes d" },
  },
  "cases-need-not-cover-everything": {
    you: "Splitting into positive and negative covers every integer, since every number is one or the other.",
    but: "Zero is neither, so that split leaves a case unproved, and a proof with a gap proves nothing about the gap. Even and odd covers every integer with nothing left over, which is what makes it a legitimate split and the other one not.",
    skill: "direct-proof",
    fix: { mod: 19, slide: 1, what: "the Evidence and Proof columns, where 'many examples all work' is filed on the side that settles nothing" },
  },
  "square-of-a-sum-forgets-the-cross-term": {
    you: "Squaring x + 1/x gives x² + 1/x², so the answer is just 3² = 9.",
    but: "(x + 1/x)² is x² + 2·x·(1/x) + 1/x², and that middle term is exactly 2. So 9 is two too many: x² + 1/x² = 9 − 2 = 7, and the cross term is the whole trick the problem is built on.",
    skill: "algebraic-manipulation",
    fix: { mod: 20, slide: 2, what: "the AM-GM panel, where the statement is written out with the one condition it really carries" },
  },
  "gauss-sum-off-by-a-pair": {
    you: "1 to 10 pairs up into 45, or into 65, depending on how the ends are matched.",
    but: "Five pairs each adding to 11 gives 55. Forty-five is the same trick stopped at 9, and the check is instant: the average term is 5.5 and there are ten of them.",
    skill: "gauss-sum",
    fix: { mod: 6, slide: 2, what: "the sum slide, where both closed forms are assembled with a₁ as the first of the n terms" },
  },
  "units-digit-cycle-misread": {
    you: "The last digit of a big power is whatever the last digit of the exponent suggests.",
    but: "Powers of 7 cycle 7, 9, 3, 1 and then start again, so what matters is the exponent modulo 4. 2023 leaves 3, which lands on the third in the cycle, 3. Reading the exponent's own last digit answers a different question.",
    skill: "units-digit-cycles",
    fix: { mod: 15, slide: 3, what: "the power cycle mod 7, walked round to the point where it returns to 1 and then carried on past it" },
  },
}

// Every id, for iteration and for validating tags at build time.
export const MIS_IDS = Object.keys(MISCONCEPTIONS)

export function getMisconception(id) {
  return MISCONCEPTIONS[id] || null
}

// ── Reading a question's tags ────────────────────────────────────────────────
// A tagged question carries `why`, a map from OPTION TEXT to misconception
// id. Keyed by text rather than by index on purpose: several question
// components in this project shuffle their options at mount, and an
// index-keyed map would silently attach the wrong belief to the wrong answer
// the moment it ran anywhere but here.
//
// Two readings are needed, and they are not the same:
//   offeredBy(q)          every belief this question could catch, so its
//                         correct answer is evidence AGAINST all of them
//   tagForOption(q, text) the belief the learner actually acted on

export function offeredBy(q) {
  if (!q || !q.why) return []
  const out = []
  for (const id of Object.values(q.why)) {
    if (id && MISCONCEPTIONS[id] && !out.includes(id)) out.push(id)
  }
  return out
}

export function tagForOption(q, optionText) {
  if (!q || !q.why || optionText == null) return null
  const id = q.why[optionText]
  return id && MISCONCEPTIONS[id] ? id : null


}
