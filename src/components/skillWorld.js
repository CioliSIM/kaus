import { isIt } from "./lang"
// skillWorld.js — what a skill is FOR, in one line.
//
// A skill on the map is a name, a bar and a number: "Sign Analysis, 1150".
// That is a complete answer to "how good am I at this" and no answer at all
// to "why would I want to be". Twenty-two chapters of those, ranked, is the
// receipt Simone named: «non come tabelle, numeri o formule, ma come concetti
// divertenti, visibili in tutto il mondo».
//
// So every one of the 178 skill tags carries a line saying what it buys you
// outside this site. The line is short on purpose: it sits under a name in a
// list, it is read at a glance, and a skill that needed a paragraph to be
// worth learning would not be worth learning.
//
// THE RULES.
//   1. Name the use, not the topic. "Deciding which side of a threshold you
//      are on" rather than "working with inequalities".
//   2. Somewhere real, whenever there is one: the collision check, the road
//      sign, the hash table, the tax band. A skill with no use outside
//      mathematics says what it unlocks INSIDE it, which is still a reason.
//   3. One line. If it will not fit on one line it is two skills.
//
// Kept separate from skillChapters.js because that file is the grouping the
// figure is drawn from and is imported by nearly everything; this is prose,
// read only by the surfaces that show a reader a list of skills.

export const SKILL_WORLD = {

  // ── 18. Analytic Geometry 3D
  "3d-distance":
    "Pythagoras one dimension further on, which is how a GPS fix is computed.",
  "3d-midpoint":
    "Halfway between two points in a room, worked out one axis at a time.",

  // ── 20. Olympiad Mathematics
  "algebraic-manipulation":
    "Rewriting until the answer is visible, which is a craft rather than a formula.",
  "am-gm-inequality":
    "The arithmetic mean never below the geometric one, and why a steady return beats a volatile one.",

  // ── 16. Financial Math
  "annuity-future-value":
    "What regular payments come to, where each one earns from the moment it lands.",

  // ── 17. Parametric Equations
  "arc-point":
    "Where on the curve you are at a given instant, which is the frame an animation draws.",

  // ── 6. Sequences
  "arithmetic-sequence":
    "Steady steps: a fixed repayment, a level dose, a flight of stairs.",
  "arithmetic-series":
    "The total of steady steps, which Gauss reduced to one multiplication.",

  // ── 11. Combinatorics
  "arrangements-with-repetition":
    "When letters repeat, and why a word with three A’s has far fewer anagrams.",

  // ── 22. Integrals
  "basic-antiderivatives":
    "Reading every derivative backwards, and the check is free: differentiate your answer.",

  // ── 12. Probability
  "basic-probability":
    "A share of everything that could happen, which is the only thing a probability ever is.",

  // ── 11. Combinatorics
  "binomial-theorem":
    "Expanding a power of a sum, which is where the bell curve comes from.",

  // ── 21. Derivatives
  "chain-rule":
    "Two rates multiplying, like gears in series. Every unit conversion is one.",

  // ── 14. Euclidean Geometry
  "circle-area":
    "Why π is not decoration: it is how much more a circle holds than the square on its radius.",

  // ── 9. Analytic Geometry 2D
  "circle-equation":
    "A whole circle in three numbers, which is how a screen draws one.",

  // ── 17. Parametric Equations
  "circle-parametrization":
    "A point going round, which is how every wheel and orbit is actually computed.",

  // ── 11. Combinatorics
  "combinations":
    "Picking a set when the order does not matter, which is a team rather than a podium.",
  "combinatorics-with-constraints":
    "Counting what is allowed, which is the shape of every scheduling problem.",

  // ── 6. Sequences
  "common-ratio":
    "The factor between one term and the next, which is what growth really means.",

  // ── 12. Probability
  "complement-rule":
    "Counting the easy side and taking it off one, which is usually the shorter route.",

  // ── 1. Quadratic Equations
  "completing-the-square":
    "Finding the lowest point of a cost, or the highest point of a throw, without trying values.",

  // ── 13. Complex Numbers
  "complex-arithmetic":
    "Two numbers at right angles, which is how every alternating signal is written.",
  "complex-division":
    "Clearing the imaginary part out of the bottom, which is what the conjugate is for.",
  "complex-multiplication":
    "Lengths multiply while angles add, which is a rotation and a stretch in one move.",

  // ── 5. Function Analysis
  "composition":
    "Chaining machines so each sees only what it is handed, which is what a pipeline is.",

  // ── 16. Financial Math
  "compound-interest":
    "Interest earning interest, which is the whole difference a pension makes.",
  "compound-vs-simple":
    "The same quoted rate paying two different amounts, which is why lenders must publish both.",

  // ── 12. Probability
  "conditional-probability":
    "What you learn deletes outcomes, which is why a 99 per cent accurate test can still be mostly wrong.",

  // ── 9. Analytic Geometry 2D
  "conic-sections":
    "Four orbits, four shapes, one family: whether a thing comes back or leaves for ever.",

  // ── 13. Complex Numbers
  "conjugate":
    "A reflection across the real axis, and the reason complex roots arrive in pairs.",

  // ── 7. Limits
  "continuity":
    "Whether a thing can jump, which is the difference between a smooth stop and a snapped cable.",

  // ── 19. Mathematical Proofs
  "contrapositive":
    "Swap and negate both halves, and it is always true with the original. Free, and often easier.",
  "converse":
    "Swap without negating, and it is a fresh claim that has to be earned.",
  "counterexample":
    "One case ends a universal claim, which is why a single input can kill a release.",

  // ── 21. Derivatives
  "critical-points":
    "Where the slope is zero, which is where a maximum or a minimum can hide.",

  // ── 18. Analytic Geometry 3D
  "cross-product":
    "Two arrows giving a third at right angles to both, which is torque and surface normal.",

  // ── 17. Parametric Equations
  "cycloid":
    "The path of a point on a rolling wheel, and the fastest ramp between two points.",

  // ── 22. Integrals
  "definite-integral":
    "An accumulated total between two points: litres, not litres per second.",

  // ── 4. Polynomials
  "degree-identification":
    "The one fact that survives at large inputs, and what decides whether an algorithm scales.",

  // ── 19. Mathematical Proofs
  "direct-proof":
    "Starting from what is given and arriving, which is the route most things take.",

  // ── 1. Quadratic Equations
  "discriminant":
    "Deciding whether two things ever meet, which is how a collision check answers before it draws anything.",

  // ── 2. Quadratic Inequalities
  "discriminant-condition":
    "Proving something stays positive everywhere, which is what a stability check actually asks.",

  // ── 9. Analytic Geometry 2D
  "distance-formula":
    "Pythagoras on a map, which is what every nearest-branch search computes.",

  // ── 15. Number Theory
  "divisibility-rules":
    "Shortcuts that come from what ten is worth modulo the divisor, not from memory.",

  // ── 5. Function Analysis
  "domain":
    "What a rule refuses to take, which is the check a program needs before it crashes.",

  // ── 18. Analytic Geometry 3D
  "dot-product":
    "How much two directions agree, which is what every lighting calculation asks.",

  // ── 8. Trigonometry
  "double-angle":
    "Turning one angle into another, which is how a signal mixer produces new frequencies.",

  // ── 2. Quadratic Inequalities
  "downward-parabola":
    "Flip the leading sign and every region flips with it: profit becomes loss on the same two points.",

  // ── 17. Parametric Equations
  "eliminating-parameter":
    "Getting the track back out of the ride, so the shape can be seen on its own.",

  // ── 3. Systems of Equations
  "elimination":
    "Removing one unknown at a time, which is how a computer solves a million equations at once.",

  // ── 17. Parametric Equations
  "ellipse-parametrization":
    "A stretched circle, which is the shape of every orbit including this planet’s.",

  // ── 8. Trigonometry
  "eulers-formula":
    "Rotation, growth and waves written as one thing, which is the deepest identity in mathematics.",

  // ── 5. Function Analysis
  "even-odd-functions":
    "Whether a thing is unchanged in a mirror or turned upside down by it.",

  // ── 21. Derivatives
  "exponential-derivatives":
    "The one function that is its own rate of change, which is why it is everywhere.",

  // ── 10. Logarithms & Exp
  "exponential-growth":
    "Savings, epidemics and radioactivity all bending along the same curve.",

  // ── 22. Integrals
  "exponential-integral":
    "The function that integrates to itself, which is why growth problems stay tractable.",

  // ── 20. Olympiad Mathematics
  "extremal-principle":
    "Take the largest or smallest one and show it cannot be beaten. No calculus needed.",

  // ── 4. Polynomials
  "factor-theorem":
    "A root and a factor are the same fact, which is how one guess unlocks the rest.",

  // ── 11. Combinatorics
  "factorial":
    "Every possible order, and it grows faster than almost anything else in mathematics.",

  // ── 1. Quadratic Equations
  "factoring":
    "Breaking something into the pieces that make it vanish, which is where every root hides.",

  // ── 22. Integrals
  "fundamental-theorem":
    "Differentiating and integrating undo each other, which is what holds calculus together.",

  // ── 20. Olympiad Mathematics
  "gauss-sum":
    "Pairing the ends, which turns a million additions into one multiplication.",

  // ── 15. Number Theory
  "gcd":
    "The largest thing two numbers share, which is how a fraction reduces in one step.",

  // ── 6. Sequences
  "geometric-series":
    "Repeated multiplication added up: the multiplier in economics, the total of a repeated dose.",

  // ── 8. Trigonometry
  "identity-simplification":
    "Making an expression say what it means, which is most of the work in any derivation.",

  // ── 13. Complex Numbers
  "imaginary-unit":
    "The number built to square to −1, because nothing on the real line would do it.",

  // ── 21. Derivatives
  "implicit-differentiation":
    "A rate for a curve that was never solved for y, which is most curves worth drawing.",

  // ── 12. Probability
  "independent-events":
    "When one thing tells you nothing about another, and the rare case where you may multiply.",

  // ── 6. Sequences
  "infinite-geometric-series":
    "Endlessly many terms landing on a finite number, which is how a bouncing ball stops.",

  // ── 14. Euclidean Geometry
  "inscribed-angle-theorem":
    "Every viewpoint on a circle frames the same two posts identically.",

  // ── 22. Integrals
  "integral-as-area":
    "Infinitely thin strips adding to an exact total, not an approximate one.",
  "integration-by-parts":
    "The product rule read backwards, which is how most awkward integrals fall.",
  "u-substitution":
    "Renaming the inside so the integral becomes one you already know.",

  // ── 20. Olympiad Mathematics
  "invariant-argument":
    "A quantity that survives every move, which is how you prove a puzzle has no solution.",

  // ── 5. Function Analysis
  "inverse-functions":
    "Asking which input produced this output, which is what every decoder does.",

  // ── 8. Trigonometry
  "law-of-cosines":
    "Finding a side when the angle is not a right angle, which is most angles.",
  "law-of-sines":
    "Measuring what you cannot walk to, which is how surveying and navigation are done.",

  // ── 15. Number Theory
  "lcm":
    "When two cycles coincide: gears, timetables, planetary alignments.",

  // ── 21. Derivatives
  "lhopital-rule":
    "When top and bottom both vanish, the race between their rates decides the answer.",

  // ── 7. Limits
  "limit-at-infinity":
    "What a system settles to once everything transient has died away.",
  "limit-by-factoring":
    "The shared zero is cancelled out, and the value that was hiding behind it is already there.",
  "limit-by-rationalizing":
    "Moving the awkward root to the other side so the cancellation becomes visible.",
  "limits-definition":
    "Reading the neighbours and never the point itself, which is how an instant can have a speed.",

  // ── 9. Analytic Geometry 2D
  "line-equation":
    "Two numbers that fix a direction and a position, which is the simplest model there is.",

  // ── 10. Logarithms & Exp
  "log-product-rule":
    "Multiplying becomes adding, which is why slide rules worked and why decibels add.",
  "log-evaluation":
    "Counting how many times you multiplied, which is what a log always answers.",
  "log-change-of-base":
    "Moving between scales, which is how any calculator answers a log it was not built for.",
  "log-exp-inverse":
    "The undo button: one function putting back exactly what the other did.",

  // ── 22. Integrals
  "log-integral":
    "Where one over x goes, and the only antiderivative the power rule cannot reach.",

  // ── 10. Logarithms & Exp
  "log-power-rule":
    "A power inside becomes a multiplier outside, which is why a thousandfold always adds the same.",
  "log-quotient-rule":
    "Division becomes subtraction, which is how two earthquakes are compared.",
  "log-scale-applications":
    "Richter, decibels and pH: the scales the world uses when the range is too wide for a ruler.",
  "log-solve-exponential":
    "Getting the exponent out, which is how you find a half-life or a doubling time.",

  // ── 19. Mathematical Proofs
  "logical-fallacies":
    "The moves that feel like reasoning and are not, which is most of what persuades people.",

  // ── 9. Analytic Geometry 2D
  "midpoint-formula":
    "The average of two ends, which is how a binary search halves a problem.",

  // ── 15. Number Theory
  "modular-arithmetic":
    "Clock arithmetic, which is how every hash, checksum and calendar works.",

  // ── 13. Complex Numbers
  "modulus":
    "The size of a complex number, which in a signal is its amplitude.",

  // ── 12. Probability
  "mutually-exclusive":
    "Events that cannot both happen, which is the only time you may simply add.",

  // ── 10. Logarithms & Exp
  "natural-log-solving":
    "The base that undoes continuous growth, and the one that turns up in every rate law.",

  // ── 19. Mathematical Proofs
  "necessary-sufficient":
    "Enough on its own, or nothing else will do: two conditions that call for opposite actions.",

  // ── 2. Quadratic Inequalities
  "no-real-solution":
    "Reporting that nothing qualifies, which is an answer and not a failure.",

  // ── 3. Systems of Equations
  "nonlinear-systems":
    "Where a curve meets a line: an orbit crossing a path, a supply curve meeting a price.",

  // ── 7. Limits
  "one-sided-limits":
    "From above and from below, which can be two different answers.",

  // ── 21. Derivatives
  "optimization":
    "The most for the least, which is the question behind every engineering decision.",

  // ── 9. Analytic Geometry 2D
  "parabola-vertex-form":
    "Where the turning point is, read straight off the brackets.",

  // ── 17. Parametric Equations
  "parametric-basics":
    "Letting a clock drive both coordinates, which is how motion is written down.",
  "parametric-derivative":
    "The slope of the track, found from two rates rather than one.",
  "parametric-substitution":
    "Recovering the clock from one coordinate so the other can be asked about the same instant.",

  // ── 6. Sequences
  "pattern-recognition":
    "Seeing the rule behind the run, which is the whole of extrapolation and most of science.",

  // ── 11. Combinatorics
  "permutations":
    "Picking and ordering, which is a password, a podium, a running order.",

  // ── 9. Analytic Geometry 2D
  "perpendicular-lines":
    "Negative reciprocal, which is the right angle written as arithmetic.",

  // ── 5. Function Analysis
  "piecewise-functions":
    "One rule in several bands, which is how tax, postage and shipping are all written.",

  // ── 7. Limits
  "piecewise-limits":
    "Where two rules meet, and whether they agree at the seam.",

  // ── 20. Olympiad Mathematics
  "pigeonhole-principle":
    "More items than boxes forces a double, which is why hash collisions are guaranteed.",

  // ── 18. Analytic Geometry 3D
  "plane-definition":
    "A direction it faces and a position, and both are needed.",

  // ── 9. Analytic Geometry 2D
  "point-slope-form":
    "Building a line from one point and a direction, which is how a tangent is written.",

  // ── 17. Parametric Equations
  "polar":
    "An angle and a distance, which is what a radar screen reports.",

  // ── 14. Euclidean Geometry
  "polygon-angles":
    "Built from the corners by splitting into triangles, so no number has to be remembered.",

  // ── 4. Polynomials
  "polynomial-division":
    "Taking a known piece out so what is left is small enough to solve.",
  "polynomial-long-division":
    "Dividing when the terms refuse to separate, so each one carries into the next.",

  // ── 16. Financial Math
  "portfolio-risk":
    "Risk adds in squares, not in line, which is the only free lunch in finance.",

  // ── 21. Derivatives
  "power-rule":
    "The exponent comes down and steps down, and both parts are doing a job.",

  // ── 22. Integrals
  "power-rule-integration":
    "Up one and divide by the new exponent, and the division is not optional.",

  // ── 13. Complex Numbers
  "powers-of-i":
    "A four-step cycle, which is one full turn of the plane broken into quarters.",

  // ── 16. Financial Math
  "present-value":
    "What a future amount is worth now, which is how every investment is appraised.",

  // ── 15. Number Theory
  "primality":
    "Whether a number has any factors, and the search stops at the square root.",
  "prime-factorization":
    "The unique fingerprint of a number, and the hard problem RSA is built on.",

  // ── 21. Derivatives
  "product-rule":
    "Both factors moving at once, which is why revenue has two terms and not one.",

  // ── 17. Parametric Equations
  "projectile-motion-parametric":
    "The arc with a clock attached, so you know not just where but when.",

  // ── 19. Mathematical Proofs
  "proof-by-contradiction":
    "Assume the opposite and watch it break, for when the negation is the half you can write.",
  "proof-by-induction":
    "A first rung and a rule for climbing, which is every recursive program ever written.",

  // ── 8. Trigonometry
  "pythagorean-identity":
    "The circle’s own equation, and the one trigonometric fact that never changes.",

  // ── 14. Euclidean Geometry
  "pythagorean-theorem":
    "The shortcut across the corner, and the reason a diagonal path is worth taking.",

  // ── 13. Complex Numbers
  "quadratic-complex-roots":
    "The roots that are not on the real line, which are the frequencies a system rings at.",

  // ── 1. Quadratic Equations
  "quadratic-formula":
    "The one route that works when nothing factors, and it never fails.",

  // ── 2. Quadratic Inequalities
  "quadratic-inequality-basic":
    "Finding the whole stretch where something holds, not just the moment it changes.",
  "quadratic-inequality-discriminant":
    "Deciding the shape of the answer before any arithmetic, from the sign of two numbers.",
  "quadratic-inequality-double-root":
    "The case of exact contact, which is the threshold every tolerance is written around.",

  // ── 5. Function Analysis
  "range":
    "What can actually come out, which is the set a reading will never leave.",

  // ── 2. Quadratic Inequalities
  "rational-inequality":
    "Where a ratio stays in range, which is how a dosage or a gear ratio is specified.",

  // ── 4. Polynomials
  "rational-root-theorem":
    "Turning an infinite search into a short list you can actually test.",

  // ── 6. Sequences
  "recursive-sequence":
    "A rule that refers to itself, which is how every recursive program is built.",

  // ── 4. Polynomials
  "remainder-theorem":
    "Evaluating at a point and dividing are the same question, which saves most of the work.",

  // ── 9. Analytic Geometry 2D
  "rotations":
    "Swapping coordinates and changing one sign, which is every turn a screen ever draws.",

  // ── 16. Financial Math
  "rule-of-72":
    "Doubling time in your head, from one division you can do on a receipt.",

  // ── 12. Probability
  "sampling-without-replacement":
    "The ball leaves the bag, so both numbers drop. Card games live here.",

  // ── 21. Derivatives
  "second-derivative":
    "The rate the slope is changing, which is acceleration and which way a curve bends.",

  // ── 6. Sequences
  "sequence-limits":
    "Where a run is going, decided by what is left rather than by what has arrived.",
  "series-convergence":
    "Whether a pile stops growing, and shrinking terms alone are not enough.",

  // ── 2. Quadratic Inequalities
  "sign-analysis":
    "Deciding which side of a threshold you are on, which is every safety limit ever written.",

  // ── 14. Euclidean Geometry
  "similar-triangles":
    "Same shape, different size, which is how a shadow measures a building.",
  "similar-triangles-area-ratio":
    "Lengths scale once and areas scale twice, which is why a model needs a hundredth of the paint.",

  // ── 16. Financial Math
  "simple-interest":
    "Interest on the original only, which is the baseline everything else is measured against.",

  // ── 9. Analytic Geometry 2D
  "slope":
    "Rise per step across: a road sign, a growth rate, a gradient.",

  // ── 1. Quadratic Equations
  "solving-by-roots":
    "Getting back from an area to a length, from energy to speed, from a square to a side.",

  // ── 8. Trigonometry
  "special-angles":
    "The values that come from two shapes: half an equilateral, and a square cut corner to corner.",

  // ── 17. Parametric Equations
  "speed":
    "How fast the point is moving along the track, which the shape alone cannot tell you.",

  // ── 8. Trigonometry

  // ── 7. Limits
  "standard-limits":
    "The small-angle results behind every optics and pendulum calculation.",

  // ── 3. Systems of Equations
  "substitution":
    "Pouring one equation into another, trading two unknowns for one.",

  // ── 4. Polynomials
  "synthetic-division":
    "The same division stripped to its numbers, which is how it is done by hand and in code.",

  // ── 3. Systems of Equations
  "system-classification":
    "Telling one answer from none from infinitely many, before spending any effort on it.",

  // ── 8. Trigonometry
  "tan-definition":
    "A gradient, a pitch, a slope: the ratio engineers and roofers actually measure.",

  // ── 6. Sequences
  "taylor-series":
    "Rebuilding a whole function from its behaviour at a single point, which is what calculators do.",

  // ── 3. Systems of Equations
  "three-variable-systems":
    "Three demands at once, which is the shape of almost every real allocation problem.",

  // ── 14. Euclidean Geometry
  "triangle-angle-sum":
    "The 180 that holds on any flat surface, and stops holding on a sphere.",
  "triangle-area":
    "Half a rectangle, and the half is the second triangle that would finish it.",

  // ── 9. Analytic Geometry 2D
  "triangle-area-coordinates":
    "Area from corners alone, which is how a mapping system measures a field.",

  // ── 21. Derivatives
  "trig-derivatives":
    "How fast a wave is changing, which is velocity in every oscillation there is.",

  // ── 8. Trigonometry
  "trig-equations":
    "Finding every angle that reaches a value, in the window the question is about.",
  "trig-graphs":
    "Amplitude, period and shift: the three numbers behind every wave you will ever meet.",

  // ── 22. Integrals
  "trig-integral":
    "The sines and cosines of accumulation, which is every alternating quantity summed.",

  // ── 8. Trigonometry
  "unit-circle":
    "One point going round one circle, which is where every wave comes from.",

  // ── 20. Olympiad Mathematics
  "units-digit-cycles":
    "Last digits repeat, so an enormous power is answered by a small remainder.",

  // ── 18. Analytic Geometry 3D
  "vector-magnitude":
    "How far an arrow actually reaches, from three numbers that never simply add.",

  // ── 14. Euclidean Geometry
  "vertical-angles":
    "Opposite angles match, which lets a surveyor measure one and know all four.",

  // ── 17. Parametric Equations
  "vertical-line-test":
    "Whether one input can carry two outputs, which is why a circle needs a parameter.",

  // ── 1. Quadratic Equations
  "vieta-formulas":
    "Reading the sum and product of the answers off the question, before solving it.",
  "word-problems":
    "Turning a situation in the world into an equation, which is the step nobody can do for you.",
}

// The line for a skill, or null. A tag with no line is not an error: a new
// question can introduce one at any time, and every surface that shows these
// has to render without it rather than print an empty row.
// The same lines in Italian, read when the reader has chosen Italian.
const SKILL_WORLD_IT = {
 "3d-distance": "Pitagora con una dimensione in più, ed è così che si calcola una posizione GPS.",
 "3d-midpoint": "A metà strada fra due punti in una stanza, un asse alla volta.",
 "algebraic-manipulation": "Riscrivere finché la risposta non si vede, che è un mestiere più che una formula.",
 "am-gm-inequality": "La media aritmetica mai sotto quella geometrica, ed è per questo che un rendimento costante batte uno instabile.",
 "annuity-future-value": "A quanto arrivano dei versamenti regolari, dove ognuno rende dal momento in cui entra.",
 "arc-point": "Dove ti trovi sulla curva in un dato istante, che è il fotogramma disegnato da un'animazione.",
 "arithmetic-sequence": "Passi regolari: una rata fissa, una dose costante, una rampa di scale.",
 "arithmetic-series": "Il totale di passi regolari, che Gauss ridusse a una sola moltiplicazione.",
 "arrangements-with-repetition": "Quando le lettere si ripetono, e perché una parola con tre A ha molti meno anagrammi.",
 "basic-antiderivatives": "Leggere ogni derivata al contrario, e il controllo è gratis: deriva la tua risposta.",
 "basic-probability": "Una parte di tutto quello che può succedere, che è l'unica cosa che una probabilità sia mai.",
 "binomial-theorem": "Sviluppare la potenza di una somma, da cui nasce la curva a campana.",
 "chain-rule": "Due velocità che si moltiplicano, come ingranaggi in serie. Ogni conversione di unità è una di queste.",
 "circle-area": "Perché π non è decorazione: è quanto in più contiene un cerchio rispetto al quadrato costruito sul raggio.",
 "circle-equation": "Un cerchio intero in tre numeri, ed è così che uno schermo lo disegna.",
 "circle-parametrization": "Un punto che gira, ed è così che si calcola davvero ogni ruota e ogni orbita.",
 "combinations": "Scegliere un gruppo quando l'ordine non conta, che è una squadra e non un podio.",
 "combinatorics-with-constraints": "Contare ciò che è permesso, che è la forma di ogni problema di orari.",
 "common-ratio": "Il fattore fra un termine e il successivo, che è quello che crescita vuol dire davvero.",
 "complement-rule": "Contare il lato facile e toglierlo da uno, che di solito è la strada più corta.",
 "completing-the-square": "Trovare il punto più basso di un costo, o il più alto di un lancio, senza provare valori.",
 "complex-arithmetic": "Due numeri ad angolo retto, ed è così che si scrive ogni segnale alternato.",
 "complex-division": "Togliere la parte immaginaria dal denominatore, che è a cosa serve il coniugato.",
 "complex-multiplication": "Le lunghezze si moltiplicano e gli angoli si sommano: una rotazione e un allungamento in una mossa.",
 "composition": "Mettere in fila delle macchine, ognuna vede solo quello che riceve, che è cos'è una catena di lavorazione.",
 "compound-interest": "Interessi che fruttano interessi, che è tutta la differenza che fa una pensione.",
 "compound-vs-simple": "Lo stesso tasso dichiarato che paga due cifre diverse, ed è per questo che le banche devono pubblicarle entrambe.",
 "conditional-probability": "Quello che scopri cancella dei casi, ed è per questo che un test accurato al 99 per cento può sbagliare quasi sempre.",
 "conic-sections": "Quattro orbite, quattro forme, una famiglia: se una cosa torna indietro o se ne va per sempre.",
 "conjugate": "Un riflesso rispetto all'asse reale, e il motivo per cui le radici complesse arrivano in coppia.",
 "continuity": "Se una cosa può saltare, che è la differenza fra una frenata dolce e un cavo che si spezza.",
 "contrapositive": "Scambia e nega le due metà, ed è sempre vera insieme all'originale. Gratis, e spesso più facile.",
 "converse": "Scambia senza negare, ed è un'affermazione nuova che va guadagnata.",
 "counterexample": "Un solo caso fa cadere un'affermazione universale, ed è per questo che un solo input può bloccare un rilascio.",
 "critical-points": "Dove la pendenza è zero, che è dove può nascondersi un massimo o un minimo.",
 "cross-product": "Due frecce che ne danno una terza perpendicolare a entrambe, che è il momento di una forza e la normale a una superficie.",
 "cycloid": "La traiettoria di un punto su una ruota che rotola, e la discesa più veloce fra due punti.",
 "definite-integral": "Un totale accumulato fra due punti: litri, non litri al secondo.",
 "degree-identification": "L'unico dato che sopravvive per input grandi, e quello che decide se un algoritmo regge.",
 "direct-proof": "Partire da quello che è dato e arrivare, che è la strada che prendono quasi tutte le cose.",
 "discriminant": "Decidere se due cose si incontrano mai, ed è così che un controllo di collisione risponde prima di disegnare qualsiasi cosa.",
 "discriminant-condition": "Dimostrare che qualcosa resta positivo ovunque, che è quello che chiede davvero un controllo di stabilità.",
 "distance-formula": "Pitagora su una mappa, che è quello che calcola ogni ricerca della filiale più vicina.",
 "divisibility-rules": "Scorciatoie che vengono da quanto vale dieci modulo il divisore, non dalla memoria.",
 "domain": "Quello che una regola si rifiuta di accettare, che è il controllo che un programma deve fare prima di bloccarsi.",
 "dot-product": "Quanto vanno d'accordo due direzioni, che è la domanda di ogni calcolo di illuminazione.",
 "double-angle": "Trasformare un angolo in un altro, ed è così che un mixer di segnali produce frequenze nuove.",
 "downward-parabola": "Cambia il segno del primo coefficiente e ogni zona si ribalta: il guadagno diventa perdita sugli stessi due punti.",
 "eliminating-parameter": "Ricavare il percorso dal viaggio, così la forma si vede da sola.",
 "elimination": "Togliere un'incognita alla volta, ed è così che un computer risolve un milione di equazioni insieme.",
 "ellipse-parametrization": "Un cerchio stirato, che è la forma di ogni orbita, compresa quella di questo pianeta.",
 "eulers-formula": "Rotazione, crescita e onde scritte come una cosa sola, che è l'identità più profonda della matematica.",
 "even-odd-functions": "Se una cosa resta uguale in uno specchio o viene capovolta.",
 "exponential-derivatives": "L'unica funzione che è la propria velocità di cambiamento, ed è per questo che è ovunque.",
 "exponential-growth": "Risparmi, epidemie e radioattività che si piegano tutti lungo la stessa curva.",
 "exponential-integral": "La funzione che integrata dà se stessa, ed è per questo che i problemi di crescita restano trattabili.",
 "extremal-principle": "Prendi il più grande o il più piccolo e mostra che non può essere battuto. Niente analisi.",
 "factor-theorem": "Una radice e un fattore sono lo stesso fatto, ed è così che un'ipotesi sblocca il resto.",
 "factorial": "Ogni ordine possibile, e cresce più in fretta di quasi qualsiasi altra cosa in matematica.",
 "factoring": "Spezzare una cosa nei pezzi che la fanno annullare, che è dove si nasconde ogni radice.",
 "fundamental-theorem": "Derivare e integrare si annullano a vicenda, che è ciò che tiene insieme l'analisi.",
 "gauss-sum": "Accoppiare gli estremi, che trasforma un milione di addizioni in una sola moltiplicazione.",
 "gcd": "La cosa più grande che due numeri hanno in comune, ed è così che una frazione si semplifica in un passo.",
 "geometric-series": "Moltiplicazioni ripetute sommate: il moltiplicatore in economia, il totale di una dose ripetuta.",
 "identity-simplification": "Far dire a un'espressione quello che significa, che è quasi tutto il lavoro di ogni passaggio.",
 "imaginary-unit": "Il numero costruito apposta per avere quadrato −1, perché nessun numero reale ci riesce.",
 "implicit-differentiation": "Una velocità per una curva mai risolta in y, che sono quasi tutte le curve che vale la pena disegnare.",
 "independent-events": "Quando una cosa non ti dice niente di un'altra, e il caso raro in cui puoi moltiplicare.",
 "infinite-geometric-series": "Infiniti termini che arrivano a un numero finito, ed è così che una palla che rimbalza si ferma.",
 "inscribed-angle-theorem": "Da ogni punto della circonferenza i due pali si vedono sotto lo stesso angolo.",
 "integral-as-area": "Strisce infinitamente sottili che danno un totale esatto, non approssimato.",
 "integration-by-parts": "La regola del prodotto letta al contrario, ed è così che cadono quasi tutti gli integrali scomodi.",
 "u-substitution": "Dare un nome nuovo alla parte interna così l'integrale diventa uno che conosci già.",
 "invariant-argument": "Una quantità che sopravvive a ogni mossa, ed è così che si dimostra che un rompicapo non ha soluzione.",
 "inverse-functions": "Chiedersi quale input ha prodotto questo output, che è quello che fa ogni decodificatore.",
 "law-of-cosines": "Trovare un lato quando l'angolo non è retto, che è il caso di quasi tutti gli angoli.",
 "law-of-sines": "Misurare ciò che non puoi raggiungere a piedi, ed è così che si fanno topografia e navigazione.",
 "lcm": "Quando due cicli coincidono: ingranaggi, orari, allineamenti dei pianeti.",
 "lhopital-rule": "Quando sopra e sotto si annullano entrambi, decide la gara fra le loro velocità.",
 "limit-at-infinity": "Dove si assesta un sistema quando tutto ciò che è transitorio si è spento.",
 "limit-by-factoring": "Lo zero in comune si semplifica, e il valore nascosto dietro di lui è già lì.",
 "limit-by-rationalizing": "Spostare la radice scomoda dall'altra parte così la semplificazione diventa visibile.",
 "limits-definition": "Leggere i vicini e mai il punto stesso, ed è così che un istante può avere una velocità.",
 "line-equation": "Due numeri che fissano una direzione e una posizione, che è il modello più semplice che esista.",
 "log-product-rule": "Moltiplicare diventa sommare, ed è per questo che i regoli calcolatori funzionavano e i decibel si sommano.",
 "log-evaluation": "Contare quante volte hai moltiplicato, che è la domanda a cui risponde sempre un logaritmo.",
 "log-change-of-base": "Passare da una scala all'altra, ed è così che una calcolatrice risponde a un logaritmo per cui non è stata costruita.",
 "log-exp-inverse": "Il tasto annulla: una funzione che rimette a posto esattamente quello che ha fatto l'altra.",
 "log-integral": "Dove va a finire uno su x, e l'unica primitiva che la regola delle potenze non raggiunge.",
 "log-power-rule": "Una potenza dentro diventa un fattore fuori, ed è per questo che moltiplicare per mille aggiunge sempre la stessa quantità.",
 "log-quotient-rule": "La divisione diventa sottrazione, ed è così che si confrontano due terremoti.",
 "log-scale-applications": "Richter, decibel e pH: le scale che il mondo usa quando l'intervallo è troppo ampio per un righello.",
 "log-solve-exponential": "Tirare fuori l'esponente, ed è così che trovi un tempo di dimezzamento o di raddoppio.",
 "logical-fallacies": "Le mosse che sembrano ragionamenti e non lo sono, che è quasi tutto ciò che convince la gente.",
 "midpoint-formula": "La media dei due estremi, ed è così che una ricerca binaria dimezza un problema.",
 "modular-arithmetic": "L'aritmetica dell'orologio, ed è così che funzionano ogni hash, ogni codice di controllo e ogni calendario.",
 "modulus": "La grandezza di un numero complesso, che in un segnale è la sua ampiezza.",
 "mutually-exclusive": "Eventi che non possono succedere entrambi, che è l'unico caso in cui puoi semplicemente sommare.",
 "natural-log-solving": "La base che annulla la crescita continua, e quella che compare in ogni legge di velocità.",
 "necessary-sufficient": "Basta da solo, oppure non si può fare senza: due condizioni che chiedono azioni opposte.",
 "no-real-solution": "Dire che niente va bene, che è una risposta e non un fallimento.",
 "nonlinear-systems": "Dove una curva incontra una retta: un'orbita che taglia un percorso, una curva di offerta che incontra un prezzo.",
 "one-sided-limits": "Da sopra e da sotto, che possono dare due risposte diverse.",
 "optimization": "Il massimo con il minimo, che è la domanda dietro ogni decisione di ingegneria.",
 "parabola-vertex-form": "Dove sta il vertice, letto direttamente dalle parentesi.",
 "parametric-basics": "Lasciare che un orologio guidi entrambe le coordinate, ed è così che si scrive il movimento.",
 "parametric-derivative": "La pendenza del percorso, trovata da due velocità invece che da una.",
 "parametric-substitution": "Ricavare l'orologio da una coordinata così si può chiedere all'altra dello stesso istante.",
 "pattern-recognition": "Vedere la regola dietro la sequenza, che è tutta l'estrapolazione e quasi tutta la scienza.",
 "permutations": "Scegliere e ordinare, che è una password, un podio, un ordine di partenza.",
 "perpendicular-lines": "Antireciproco, che è l'angolo retto scritto come aritmetica.",
 "piecewise-functions": "Una regola diversa per ogni fascia, ed è così che sono scritte tasse, francobolli e spedizioni.",
 "piecewise-limits": "Dove si incontrano due regole, e se sono d'accordo sulla cucitura.",
 "pigeonhole-principle": "Più oggetti che cassetti obbliga un doppione, ed è per questo che le collisioni di hash sono garantite.",
 "plane-definition": "Una direzione verso cui guarda e una posizione, e servono entrambe.",
 "point-slope-form": "Costruire una retta da un punto e una direzione, ed è così che si scrive una tangente.",
 "polar": "Un angolo e una distanza, che è quello che riporta lo schermo di un radar.",
 "polygon-angles": "Costruiti dagli angoli dividendo in triangoli, così nessun numero va ricordato.",
 "polynomial-division": "Togliere un pezzo noto così quello che resta è abbastanza piccolo da risolvere.",
 "polynomial-long-division": "Dividere quando i termini non si separano, così ognuno si porta dietro nel successivo.",
 "portfolio-risk": "Il rischio si somma in quadrati, non in linea, che è l'unico pranzo gratis della finanza.",
 "power-rule": "L'esponente scende e cala di uno, e tutte e due le parti fanno un lavoro.",
 "power-rule-integration": "Su di uno e dividi per il nuovo esponente, e la divisione non è facoltativa.",
 "powers-of-i": "Un ciclo di quattro passi, che è un giro completo del piano diviso in quarti.",
 "present-value": "Quanto vale oggi una cifra futura, ed è così che si valuta ogni investimento.",
 "primality": "Se un numero ha dei fattori, e la ricerca si ferma alla radice quadrata.",
 "prime-factorization": "L'impronta digitale unica di un numero, e il problema difficile su cui è costruito RSA.",
 "product-rule": "Due fattori che si muovono insieme, ed è per questo che il ricavo ha due termini e non uno.",
 "projectile-motion-parametric": "L'arco con un orologio attaccato, così sai non solo dove ma quando.",
 "proof-by-contradiction": "Supponi il contrario e guardalo crollare, per quando la negazione è la metà che sai scrivere.",
 "proof-by-induction": "Un primo gradino e una regola per salire, che è ogni programma ricorsivo mai scritto.",
 "pythagorean-identity": "L'equazione stessa della circonferenza, e l'unico fatto trigonometrico che non cambia mai.",
 "pythagorean-theorem": "La scorciatoia attraverso l'angolo, e il motivo per cui vale la pena tagliare in diagonale.",
 "quadratic-complex-roots": "Le radici che non stanno sulla retta reale, che sono le frequenze a cui vibra un sistema.",
 "quadratic-formula": "L'unica strada che funziona quando niente si scompone, e non sbaglia mai.",
 "quadratic-inequality-basic": "Trovare tutto il tratto in cui una cosa vale, non solo il momento in cui cambia.",
 "quadratic-inequality-discriminant": "Decidere la forma della risposta prima di qualsiasi calcolo, dal segno di due numeri.",
 "quadratic-inequality-double-root": "Il caso del contatto esatto, che è la soglia intorno a cui è scritta ogni tolleranza.",
 "range": "Quello che può davvero uscire, che è l'insieme da cui una lettura non uscirà mai.",
 "rational-inequality": "Dove un rapporto resta entro i limiti, ed è così che si specifica un dosaggio o un rapporto di trasmissione.",
 "rational-root-theorem": "Trasformare una ricerca infinita in una lista corta che puoi davvero provare.",
 "recursive-sequence": "Una regola che rimanda a se stessa, ed è così che è costruito ogni programma ricorsivo.",
 "remainder-theorem": "Calcolare in un punto e dividere sono la stessa domanda, e questo risparmia quasi tutto il lavoro.",
 "rotations": "Scambiare le coordinate e cambiare un segno, che è ogni rotazione che uno schermo abbia mai disegnato.",
 "rule-of-72": "Il tempo di raddoppio a mente, con una divisione che puoi fare sul retro di uno scontrino.",
 "sampling-without-replacement": "La pallina esce dal sacchetto, quindi calano entrambi i numeri. Qui vivono i giochi di carte.",
 "second-derivative": "La velocità con cui cambia la pendenza, che è l'accelerazione e il verso in cui si piega una curva.",
 "sequence-limits": "Dove sta andando una successione, deciso da quello che resta e non da quello che è già arrivato.",
 "series-convergence": "Se un mucchio smette di crescere, e termini che rimpiccioliscono non bastano.",
 "sign-analysis": "Decidere da che parte di una soglia ti trovi, che è ogni limite di sicurezza mai scritto.",
 "similar-triangles": "Stessa forma, grandezza diversa, ed è così che un'ombra misura un palazzo.",
 "similar-triangles-area-ratio": "Le lunghezze scalano una volta e le aree due, ed è per questo che un modellino richiede un centesimo della vernice.",
 "simple-interest": "Interessi solo sul capitale iniziale, che è il riferimento con cui si misura tutto il resto.",
 "slope": "Salita per passo in avanti: un cartello stradale, un tasso di crescita, una pendenza.",
 "solving-by-roots": "Tornare da un'area a una lunghezza, dall'energia alla velocità, da un quadrato a un lato.",
 "special-angles": "I valori che vengono da due figure: mezzo triangolo equilatero, e un quadrato tagliato in diagonale.",
 "speed": "Quanto veloce si muove il punto lungo il percorso, cosa che la forma da sola non ti dice.",
 "standard-limits": "I risultati per angoli piccoli dietro ogni calcolo di ottica e di pendolo.",
 "substitution": "Versare un'equazione nell'altra, scambiando due incognite con una.",
 "synthetic-division": "La stessa divisione ridotta ai numeri, ed è così che si fa a mano e nel codice.",
 "system-classification": "Distinguere una soluzione da nessuna e da infinite, prima di spenderci fatica.",
 "tan-definition": "Un gradiente, un'inclinazione, una pendenza: il rapporto che ingegneri e carpentieri misurano davvero.",
 "taylor-series": "Ricostruire una funzione intera dal suo comportamento in un solo punto, che è quello che fanno le calcolatrici.",
 "three-variable-systems": "Tre richieste insieme, che è la forma di quasi ogni vero problema di allocazione.",
 "triangle-angle-sum": "Il 180 che vale su ogni superficie piana, e smette di valere su una sfera.",
 "triangle-area": "Mezzo rettangolo, e la metà mancante è il secondo triangolo che lo completerebbe.",
 "triangle-area-coordinates": "L'area dai soli vertici, ed è così che un sistema di mappe misura un campo.",
 "trig-derivatives": "Quanto in fretta cambia un'onda, che è la velocità in ogni oscillazione che esista.",
 "trig-equations": "Trovare ogni angolo che raggiunge un valore, nella finestra di cui parla la domanda.",
 "trig-graphs": "Ampiezza, periodo e traslazione: i tre numeri dietro ogni onda che incontrerai.",
 "trig-integral": "I seni e i coseni dell'accumulo, che è ogni grandezza alternata sommata.",
 "unit-circle": "Un punto che gira su una circonferenza, che è da dove viene ogni onda.",
 "units-digit-cycles": "Le ultime cifre si ripetono, quindi una potenza enorme si risolve con un piccolo resto.",
 "vector-magnitude": "Quanto arriva lontano una freccia, da tre numeri che non si sommano mai semplicemente.",
 "vertical-angles": "Gli angoli opposti coincidono, e questo permette a un topografo di misurarne uno e conoscerli tutti e quattro.",
 "vertical-line-test": "Se un input può portare due output, ed è per questo che una circonferenza ha bisogno di un parametro.",
 "vieta-formulas": "Leggere somma e prodotto delle soluzioni direttamente dalla domanda, prima di risolverla.",
 "word-problems": "Trasformare una situazione del mondo in un'equazione, che è il passo che nessuno può fare al posto tuo."
}

export function skillWorld(id) {
  if (!id) return null
  const v = isIt() && SKILL_WORLD_IT[id] ? SKILL_WORLD_IT[id] : SKILL_WORLD[id]
  return typeof v === "string" && v.length ? v : null
}
