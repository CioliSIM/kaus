// repairs.js: the guided repair for a named mistake.
//
// Every entry here is written for ONE belief. Nothing is shared by accident:
// the chain is the reasoning that particular belief produces, the machine is
// configured with that belief's own numbers, and the task inside the machine
// is the one action that cannot be completed while still holding it. If a
// reader can finish the task without giving the belief up, the entry is
// wrong and should be rewritten rather than softened.
//
// What a belief does NOT need an entry for: the diagnosis and the retest,
// both of which are built from the question bank at run time and are
// therefore available for all 204. An entry adds the third act, the machine.
// So this file growing is the project getting better, and a belief missing
// from it is a repair with two acts rather than a broken page.
//
//   chain   what the belief makes a reader do, in order, ending at the
//           wrong answer
//   watch   the one sentence to carry out of the room
//   machine { kind, ...config }: kind is "signline" | "parabola" | "vieta"
//
// Keep `chain` to three steps at most. It is a chain of consequence, not a
// list of rules: every step has to be caused by the one above it.

export const REPAIRS = {

  // ── the sign line ─────────────────────────────────────────────────────────

  "root-is-the-constant": {
    chain: [
      "The equation ends in a number, so you read that number as the answer.",
      "x² − 9 = 0 becomes x = 9, and the squaring is never undone.",
    ],
    watch: "The constant is what x² has to reach. x is whatever squares to it.",
    machine: {
      kind: "signline",
      expr: "x² − 9 = (x − 3)(x + 3)",
      factors: [{ text: "x − 3", root: 3 }, { text: "x + 3", root: -3 }],
      task: {
        want: "zero",
        say: "Find an x where the whole thing is exactly zero. There are two of them, and 9 is not one.",
        then: "Zero happens where a bracket dies, at 3 and at −3. The 9 never appears on the line at all, because 9 is what x² has to reach, not what x has to be.",
      },
    },
  },

  "factor-signs-equal-root-signs": {
    chain: [
      "You copy the roots into the brackets with the signs they already have.",
      "Roots 2 and 3 become (x + 2)(x + 3), which is the quadratic whose roots are −2 and −3.",
      "The constant still comes out 6, so nothing looks wrong until the middle term.",
    ],
    watch: "A bracket has to vanish at its root, and only (x − 2) is zero at x = 2.",
    machine: {
      kind: "signline",
      expr: "(x − 2)(x − 3)",
      factors: [{ text: "x − 2", root: 2 }, { text: "x − 3", root: 3 }],
      task: {
        want: "zero",
        say: "Put x on a root and watch which bracket dies. Then ask what (x + 2) would have been worth there.",
        then: "At x = 2 the bracket (x − 2) is zero, which is the whole reason it is written with a minus. (x + 2) would have been 4 there: a factor that is not zero at the root is not a factor of this quadratic.",
      },
    },
  },

  "root-sign-from-bracket": {
    chain: [
      "You read the sign printed inside the bracket as the sign of the root.",
      "(x − 2)² is reported as zero at x = −2, where it is actually worth 16.",
    ],
    watch: "The bracket is zero when what is inside it is zero, and x − 2 is zero at +2.",
    machine: {
      kind: "signline",
      expr: "(x − 2)²",
      factors: [{ text: "x − 2", root: 2 }, { text: "x − 2", root: 2 }],
      // THE TASK ASKED FOR A PLACE THE LINE DID NOT HAVE.
      // The line is drawn from the roots, which here are both 2, so it ran
      // from −0.4 to 4.4 while the first sentence of the task says to drag
      // x to −2. The reader could push the dot to the end of the line and
      // never reach the number they were told to stand on, which is the
      // worst thing a machine can do: it makes the instruction look wrong
      // when the instruction is the whole point of the belief.
      domain: [-3.6, 4.6],
      task: {
        want: "zero",
        say: "Drag x to −2 first and read the value. Then find where it is really zero.",
        then: "At x = −2 the bracket is −4 and the square is 16, nowhere near zero. The only zero is at +2. And notice what the bands say: a repeated factor touches zero and comes straight back, so the sign never changes there.",
      },
    },
  },

  "inside-vs-outside": {
    chain: [
      "You remember that a quadratic inequality answers with the stretch between the roots.",
      "So you hand back the inside whatever the symbol says and whatever a is doing.",
      "Half the questions in the chapter agree with you, which is why it survives.",
    ],
    watch: "With a > 0 the expression is negative only between the roots, and positive on the two arms.",
    machine: {
      kind: "signline",
      expr: "(x + 1)(x − 4)",
      factors: [{ text: "x + 1", root: -1 }, { text: "x − 4", root: 4 }],
      task: {
        want: "negative",
        say: "Find an x where the product is negative. Then try to find one outside the two roots.",
        then: "Negative only happens between −1 and 4, because that is the only place where exactly one bracket is negative. Outside, both brackets share a sign and the product is positive. Inside and outside are not a convention, they are a count of minus signs.",
      },
    },
  },

  "forgets-the-other-arm": {
    chain: [
      "You find where the expression is positive, spot one stretch, and stop.",
      "The answer you give is true, and it is half the solution.",
    ],
    watch: "Outside the roots is two pieces joined by ‘or’, not one.",
    machine: {
      kind: "signline",
      expr: "(x + 1)(x − 4)",
      factors: [{ text: "x + 1", root: -1 }, { text: "x − 4", root: 4 }],
      task: {
        want: "positive",
        say: "Find a positive value. Then find a second one that is nowhere near the first.",
        then: "There are two separate regions, x < −1 and x > 4, and no single interval contains both without also containing the dip in the middle. That is why the answer needs an ‘or’.",
      },
    },
  },

  "strict-inequality-keeps-its-endpoint": {
    chain: [
      "The root is where the expression turns, so you keep it in the answer.",
      "> and ≥ end up meaning the same thing to you, and the two answers differ by exactly one number.",
    ],
    watch: "At a root the expression is 0, and > 0 asks for more than zero.",
    machine: {
      kind: "signline",
      expr: "(x + 2)(x − 3)",
      factors: [{ text: "x + 2", root: -2 }, { text: "x − 3", root: 3 }],
      task: {
        want: "zero",
        say: "Stand exactly on a root and read the product.",
        then: "It is 0. Not ‘nearly 0', not ‘the edge of positive’. So > 0 cannot have it and ≥ 0 can. The root marks the edge of the region rather than living inside it.",
      },
    },
  },

  "nonneg-confused-with-nonpos": {
    chain: [
      "A square is never negative, so you treat ‘square ≤ 0' as a condition nothing can fail.",
      "The answer comes back as all real numbers, when it is a single point.",
    ],
    watch: "Never negative means always at or above zero, so ‘at or below zero’ can only be met where the two meet.",
    machine: {
      kind: "signline",
      expr: "(x − 2)²",
      factors: [{ text: "x − 2", root: 2 }, { text: "x − 2", root: 2 }],
      task: {
        want: "zero",
        say: "Find every x where this is at or below zero. Try a few first.",
        then: "Everywhere except x = 2 it is strictly positive, so ‘at or below zero’ is satisfied at exactly one point. ‘Never negative’ and ‘always ≤ 0' are opposite claims, and only one of them is about this expression.",
      },
    },
  },

  "larger-root-by-digits": {
    chain: [
      "You compare the two roots by their digits and ignore the signs.",
      "−3 is reported as the larger because 3 is bigger than 2.",
    ],
    watch: "The digit is the size, the sign is the side, and only the side settles which is larger.",
    machine: {
      kind: "signline",
      expr: "(x + 3)(x − 2)",
      factors: [{ text: "x + 3", root: -3 }, { text: "x − 2", root: 2 }],
      task: {
        want: "negative",
        say: "Put x between the two roots, then look at which root you had to pass on the way.",
        then: "Everything between them sits to the right of −3 and to the left of 2, which is only possible if −3 is the smaller of the two. On the line there is no argument to have: every negative is left of every positive.",
      },
    },
  },

  // ── the parabola ──────────────────────────────────────────────────────────

  "disc-never-negative": {
    chain: [
      "A negative discriminant looks like an arithmetic slip, so you repair it.",
      "The sign gets flipped to whichever one makes the root work.",
      "Two roots come back from an equation that has none.",
    ],
    watch: "b² − 4ac is an ordinary subtraction, and 4ac is allowed to be the bigger one.",
    machine: {
      kind: "parabola",
      start: { a: 1, b: 2, c: -3 },
      sliders: ["c"],
      task: {
        kind: "delta", want: "<0",
        say: "Lift the curve with c until it misses the axis completely, then read Δ.",
        then: "Nothing went wrong in the arithmetic. The curve genuinely never reaches the axis, and a negative Δ is this app telling you so, not a sign to be corrected.",
      },
    },
  },

  "disc-forgets-4ac": {
    chain: [
      "The discriminant is remembered as b², and the rest of the formula drops off.",
      "a and c stop mattering, so two completely different equations get the same verdict.",
    ],
    watch: "It is a contest between b² and 4ac. Throwing 4ac away throws away both other coefficients.",
    machine: {
      kind: "parabola",
      start: { a: 1, b: 4, c: 1 },
      sliders: ["a", "c"],
      task: {
        kind: "delta", want: "<0",
        say: "Leave b exactly where it is. Using only a and c, make the curve miss the axis.",
        then: "b² never moved, and the verdict went from two crossings to none. Whatever decided that, it was not b².",
      },
    },
  },

  "always-two-crossings": {
    chain: [
      "A parabola is pictured as a U that always cuts the axis twice.",
      "So every quadratic is reported with two roots, including the ones with one or none.",
    ],
    watch: "Twice, once, or never, and Δ says which before anything is drawn.",
    machine: {
      kind: "parabola",
      start: { a: 1, b: -4, c: 3 },
      sliders: ["c"],
      task: {
        kind: "delta", want: "=0",
        say: "Slide c until the two crossings become exactly one.",
        then: "At that point Δ is 0 and the curve touches and turns back without passing through. Keep going and there are none at all. Two is one of three possibilities, not the rule.",
      },
    },
  },

  "delta-zero-vs-negative": {
    chain: [
      "Δ = 0 and Δ < 0 both read as ‘no useful roots’, so they collapse into one case.",
      "The answer then loses, or keeps, exactly one value more than it should.",
    ],
    watch: "Δ = 0 reaches zero at one point. Δ < 0 never reaches it.",
    machine: {
      kind: "parabola",
      start: { a: 1, b: -2, c: -2 },
      sliders: ["c"],
      task: {
        kind: "delta", want: "=0",
        say: "Find the exact c where the curve just kisses the axis, and hold it there.",
        then: "Here the expression is 0 at one single x, so ‘never positive’ and ‘never zero’ stop agreeing. One more nudge of c and that point disappears. The two cases differ by one number, and one number is enough to change the answer.",
      },
    },
  },

  "4ac-sign-ignored": {
    chain: [
      "4ac is treated as something to subtract, whatever sign a and c carry.",
      "With a negative a the subtraction is really an addition, and the verdict comes out backwards.",
    ],
    watch: "−4ac adds when ac is negative. The sign of the product is part of the subtraction.",
    machine: {
      kind: "parabola",
      start: { a: 1, b: 2, c: 3 },
      sliders: ["a"],
      task: {
        kind: "delta", want: ">0",
        say: "Without touching b or c, make the curve cross the axis.",
        then: "With a negative, 4ac went negative, and subtracting a negative added to b². The same three numbers, the opposite verdict, decided entirely by a sign you were discarding.",
      },
    },
  },

  "delta-condition-reversed": {
    chain: [
      "‘Always positive’ sounds like a strong condition, so it gets the strong-looking Δ > 0.",
      "But Δ > 0 is exactly the case that crosses, and anything that crosses goes negative somewhere.",
    ],
    watch: "Never touching the axis is Δ < 0, and that is what ‘always positive’ asks for.",
    machine: {
      kind: "parabola",
      start: { a: 1, b: 2, c: -2 },
      sliders: ["c"],
      region: ">0",
      task: {
        kind: "region", want: "everything",
        say: "Make the shaded band cover the whole axis: positive for every single x.",
        then: "Check Δ now. It is negative, and it had to be: the moment Δ is positive the curve crosses, and on one side of that crossing the expression is negative. ‘Always positive’ and ‘no real roots’ are the same sentence.",
      },
    },
  },

  "boundary-instead-of-interval": {
    chain: [
      "You set the condition to equality, solve it, and hand the answer back.",
      "What you solved was the moment the behaviour changes, not where it holds.",
    ],
    watch: "Δ = 0 is the boundary. The question asked for the side of it.",
    machine: {
      kind: "parabola",
      start: { a: 1, b: -2, c: -3 },
      sliders: ["c"],
      task: {
        kind: "delta", want: "<0",
        say: "First find the c where Δ is exactly 0. Then keep going past it.",
        then: "That single c is the boundary, and on one side of it the condition holds for a whole range of values. Solving the equality found the door. The question was about the room.",
      },
    },
  },

  "ignores-sign-of-a": {
    chain: [
      "The region is chosen from the inequality symbol alone.",
      "A negative leading coefficient flips the curve upside down and you hand back the same region as before.",
      "Every single interval in the answer is then the wrong one.",
    ],
    watch: "Flip a and every sign on the line flips with it.",
    machine: {
      kind: "parabola",
      start: { a: 1, b: 0, c: -4 },
      sliders: ["a", "c"],
      region: ">0",
      task: {
        kind: "region", want: "inside",
        say: "Right now the answer is the two outer arms. Make it the dip between the crossings instead. One slider will not be enough.",
        then: "Flipping a on its own threw the crossings away entirely, which is the first thing worth knowing: a does not just swap the region, it decides whether there is one. Bring the crossings back and the shaded band is now the inside. Same symbol in the question, opposite answer, decided by a.",
      },
    },
  },

  "square-plus-positive-can-be-negative": {
    chain: [
      "x² + 1 < 0 is treated as an ordinary inequality with an interval waiting at the end.",
      "An interval gets invented, because the question looked like it had one.",
    ],
    watch: "A square is never below zero, so x² + 1 is never below one. ‘No solution’ is a real answer.",
    machine: {
      kind: "parabola",
      start: { a: 1, b: 0, c: -4 },
      sliders: ["c"],
      region: "<0",
      task: {
        kind: "region", want: "nothing",
        say: "Lift the curve with c until there is no x at all where it dips below zero.",
        then: "The shaded band is gone, and it is not gone because the question was badly written. The lowest the curve ever gets is its vertex, and once that is above the axis, below zero is somewhere the expression never goes.",
      },
    },
  },

  "minimum-counts-as-below": {
    chain: [
      "The smallest value of the expression is found correctly.",
      "Smallest gets read as ‘small enough’, and the point where it happens is handed back as the solution.",
    ],
    watch: "Smallest is not the same as small enough. The minimum of x² + 4 is 4.",
    machine: {
      kind: "parabola",
      start: { a: 1, b: 0, c: -4 },
      sliders: ["c"],
      region: "<0",
      task: {
        kind: "region", want: "nothing",
        say: "Raise c until nothing is shaded, then look at the vertex, which is still the lowest point.",
        then: "The vertex is still the minimum, and it is now a positive number. Being the smallest value an expression takes says nothing at all about which side of zero it is on.",
      },
    },
  },

  "confuses-x-with-y": {
    chain: [
      "‘The expression is positive’ is read as a statement about x.",
      "Negative inputs get ruled out of an answer they belong to.",
    ],
    watch: "x is the input and the expression is the output. They are free to disagree.",
    machine: {
      kind: "parabola",
      start: { a: 1, b: 0, c: 10 },
      sliders: ["b"],
      region: ">0",
      task: {
        kind: "vertex", at: -3,
        say: "Slide the curve sideways until its lowest point sits at x = −3, and watch the shaded band.",
        then: "The whole curve is sitting at negative x values now, and every one of its outputs is still positive. The sign of x and the sign of the expression are two different questions, and only one of them was asked.",
      },
    },
  },

  "vertex-drops-the-minus": {
    chain: [
      "The turning point is recalled as b/2a and the minus never makes it onto the page.",
      "The vertex is reported on the wrong side of the axis, and with a negative a it is wrong twice.",
    ],
    watch: "It is −b/2a. The minus is what sends the vertex left when b grows.",
    machine: {
      kind: "parabola",
      start: { a: 1, b: 0, c: -2 },
      sliders: ["b"],
      task: {
        kind: "vertex", at: -1.5,
        say: "Put the turning point at x = −1.5 using b alone, then read b.",
        then: "b came out positive 3, and the vertex went left. A positive b moving the vertex left is exactly what the minus in −b/2a does, and dropping it would have sent you to +1.5, a point the question never mentioned.",
      },
    },
  },

  "forgets-to-divide-by-2a": {
    chain: [
      "The formula is carried as far as −b ± √Δ and the division is left off.",
      "Both roots come out scaled by 2a, so they no longer straddle the vertex.",
    ],
    watch: "All of −b ± √Δ sits over 2a, and the two roots must straddle −b/2a.",
    machine: {
      kind: "parabola",
      start: { a: 1, b: -4, c: 0 },
      sliders: ["a"],
      task: {
        kind: "vertex", at: 1,
        say: "Without touching b, move the turning point from x = 2 to x = 1.",
        then: "Doubling a halved the distance, because 2a is underneath. The same denominator sits under the whole of −b ± √Δ, which is why leaving it off does not shift the answer a little: it scales it.",
      },
    },
  },

  // ── the two relations ─────────────────────────────────────────────────────

  "vieta-sum-sign": {
    chain: [
      "The sum of the roots is read straight off b.",
      "Every equation with a negative b comes back with the sum the wrong way round.",
    ],
    watch: "It is −b/a. x² − 8x + 7 has roots adding to +8.",
    machine: {
      kind: "vieta",
      start: { r1: -1, r2: 1 },
      task: {
        want: { b: -8 },
        say: "Move the roots until the x coefficient reads −8.",
        then: "The roots had to add to +8 to make b come out at −8. The minus is not a convention to memorise: it falls out of multiplying two brackets that each already carry one.",
      },
    },
  },

  "vieta-swaps-sum-and-product": {
    chain: [
      "Sum and product are both recalled as ‘something to do with the coefficients’.",
      "Whichever one is needed gets taken off whichever coefficient is nearest.",
    ],
    watch: "The sum comes from b, the product from c. They sit in different places because they do different jobs.",
    machine: {
      kind: "vieta",
      start: { r1: 0, r2: 1 },
      task: {
        want: { sum: 5, product: 6 },
        say: "Make the sum 5 and the product 6 at the same time.",
        then: "b came out −5 and c came out 6. They cannot be swapped, because b is built from an addition and c from a multiplication, and the expansion above shows exactly where each one is produced.",
      },
    },
  },

  "vieta-forgets-leading-coeff": {
    chain: [
      "The product of the roots is taken as c.",
      "When a is not 1 the whole equation has been scaled, and the answer is out by that factor.",
    ],
    watch: "It is c/a. a multiplies both relations, not one.",
    machine: {
      kind: "vieta",
      start: { r1: 1, r2: 1, a: 1 },
      withA: true,
      task: {
        want: { product: 3, c: 6 },
        say: "Make the constant come out 6 while the roots still multiply to 3.",
        then: "That needed a = 2. The constant is a × product, so reading the product straight off c is only ever right when a happens to be 1. Notice it moved b as well: a scales both relations.",
      },
    },
  },

  "factor-ignores-sum": {
    chain: [
      "A pair of numbers that multiplies to the constant is found, and the search stops there.",
      "The brackets multiply back out to the right constant and the wrong middle term.",
    ],
    watch: "Two conditions, not one: multiply to the constant AND add to the middle coefficient.",
    machine: {
      kind: "vieta",
      start: { r1: 1, r2: 12 },
      task: {
        want: { product: 12, sum: 7 },
        say: "Find a pair that multiplies to 12. Then keep going until it also adds to 7.",
        then: "1 and 12 multiply to 12. So do 2 and 6. Only 3 and 4 also add to 7, and the middle coefficient is what tells the three pairs apart.",
      },
    },
  },
}

export function getRepair(id) {
  return REPAIRS[id] || null
}
export function hasMachine(id) {
  return !!(REPAIRS[id] && REPAIRS[id].machine)
}
export const REPAIR_IDS = Object.keys(REPAIRS)
