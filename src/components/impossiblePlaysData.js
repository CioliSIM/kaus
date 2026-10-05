// impossiblePlaysData.js: the "Impossible Play" catalog.
//
// Each entry is one hard problem framed as a move that is out of reach, tied
// to a single technique rather than to a topic.
//
// A play targets a `requiredSkill`, which matches the skill ids used by
// `PRACTICE_QUESTIONS` in `Module.jsx`, and a `minRatingToAttempt`. Below
// that rating `getPlayStatus` reports the play as locked and returns how
// many points are still missing, so the card can name the skill to train.
// At or above it the play unlocks and can be attempted.

export const IMPOSSIBLE_PLAYS = [
  {
    id: "play-vieta-shortcut",
    moduleN: 1,
    requiredSkill: "vieta-formulas",
    minRatingToAttempt: 1050,
    title: "The shortcut nobody shows you",
    teaser: "A quadratic with roots nobody wants to factor by hand. There's a two-line solution; most people never find it.",
    problem: "Find the sum of the squares of the roots of 3x²−12x+7=0, without ever solving for the roots themselves.",
    hint: "You already know the sum and product of the roots from Vieta's formulas. (sum)² − 2(product) gets you there.",
    solution: "Sum of roots = 12/3 = 4. Product = 7/3. Sum of squares = (sum)² − 2(product) = 16 − 14/3 = 34/3 ≈ 11.33. The move: never solve for the roots at all. Vieta's formulas let you compute things ABOUT the roots without ever finding them.",
    answer: "11.333333",
  },
  {
    id: "play-discriminant-family",
    moduleN: 1,
    requiredSkill: "discriminant",
    minRatingToAttempt: 1100,
    title: "The parameter trap",
    teaser: "An entire family of equations, and you need to find which ones even have real solutions. Plugging in numbers one by one will take forever.",
    problem: "For which values of k does x²−4x+k=0 have two distinct real roots? Give the upper bound on k.",
    hint: "Distinct real roots means the discriminant must be strictly positive: Δ>0.",
    solution: "Δ = 16−4k > 0 → k < 4. The move: treat the discriminant as an inequality in the unknown parameter, not a single number. This turns 'does this equation have solutions' into algebra you can solve once, for every case at the same time.",
    answer: "4",
  },
  {
    id: "play-limit-infinity-rates",
    moduleN: 7,
    requiredSkill: "limit-at-infinity",
    minRatingToAttempt: 1100,
    title: "Racing to infinity",
    teaser: "Two expressions both blow up as x grows. Which one wins the race? Most people guess. There's a way to know for certain.",
    problem: "Find lim(x→∞) (3x²+5x)/(x²−2x+1).",
    hint: "Divide every term, top and bottom, by the highest power of x in the denominator.",
    solution: "Divide every term by x²: (3+5/x)/(1−2/x+1/x²). As x→∞, every term with 1/x or 1/x² vanishes, leaving 3/1=3. The move: when both top and bottom blow up, the ratio of their leading coefficients is the limit. You never need to guess which one 'wins'.",
    answer: "3",
  },
  {
    id: "play-derivative-optimization",
    moduleN: 21,
    requiredSkill: "optimization",
    minRatingToAttempt: 1150,
    title: "The fence problem nobody warns you about",
    teaser: "A farmer has 100m of fencing and wants to enclose the largest possible rectangular field against a straight river (no fence needed on that side). Most people set this up wrong before they even start.",
    problem: "With 100m of fence and one side free (the river), what's the maximum area that can be enclosed?",
    hint: "Let the two equal sides be x. The side parallel to the river is then 100−2x. Area = x(100−2x). Maximize it.",
    solution: "A(x) = x(100−2x) = 100x−2x². A'(x) = 100−4x = 0 → x=25. Then the river side = 100−50=50. Max area = 25×50=1250 m². The move: optimization problems hide in plain language. The real skill is translating a word problem into a single-variable function before you ever touch a derivative.",
    answer: "1250",
  },
  {
    id: "play-integral-area-between",
    moduleN: 22,
    requiredSkill: "definite-integral",
    minRatingToAttempt: 1150,
    title: "The area between two curves",
    teaser: "Not the area under one curve, but the area trapped between two of them. The setup is where everyone gets stuck, not the integration.",
    problem: "Find the area enclosed between y=x² and y=2x for x between their intersection points.",
    hint: "First find where the curves meet by setting x²=2x. Then integrate (top curve − bottom curve) between those points.",
    solution: "x²=2x → x(x−2)=0 → x=0 or x=2. Between them, 2x is on top: ∫₀² (2x−x²)dx = [x²−x³/3]₀² = (4−8/3)−0 = 4/3. The move: area-between-curves is just one integral of (top minus bottom). The hard part is always identifying which function is on top.",
    answer: "1.333333",
  },
  {
    id: "play-pigeonhole-trick",
    moduleN: 20,
    requiredSkill: "pigeonhole-principle",
    minRatingToAttempt: 1100,
    title: "The proof with no calculation",
    teaser: "Prove something is guaranteed to happen, using zero algebra. This is the kind of move that wins olympiads, and it feels like cheating the first time you see it.",
    problem: "In any group of 13 people, prove that at least two share a birth month.",
    hint: "There are only 12 months. What happens if you try to give every person a different one?",
    solution: "There are 12 possible birth months (the 'pigeonholes') and 13 people (the 'pigeons'). If each person had a different month, you'd need at least 13 months, but only 12 exist. So at least two people must share one. The move: the Pigeonhole Principle proves existence without ever calculating anything. Just count the boxes and the items.",
    answer: null, // proof type: no input box, straight to the solution
  },
  {
    id: "play-probability-bayes-style",
    moduleN: 12,
    requiredSkill: "independent-events",
    minRatingToAttempt: 1100,
    title: "The test that lies to you",
    teaser: "A medical test is 99% accurate. You test positive. What's the real chance you're actually sick? The answer surprises almost everyone the first time.",
    problem: "A disease affects 1 in 1000 people. A test for it is 99% accurate (both for true positives and true negatives). If you test positive, what is the probability (as a %) that you actually have the disease? Round to the nearest whole number.",
    hint: "Out of 1000 people, about 1 has the disease and tests positive. About 999 don't have it, but 1% of those (≈10) test positive anyway. Compare true positives to all positives.",
    solution: "Out of 1000 people: ~1 true positive, ~10 false positives (1% of 999). P(disease | positive) = 1/(1+10) ≈ 9%. The move: accuracy of a test is NOT the same as the probability you're sick given a positive result. This gap is exactly why doctors run a second test before panicking.",
    answer: "9",
  },
]

// Reports whether a play is unlocked at the current rating on its required
// skill. A locked play comes back with the exact points still needed, so the
// card can name what is missing instead of only saying it is unavailable.
export function getPlayStatus(play, skillRating) {
  const rating = skillRating ?? 1000 // untouched skill starts at 1000
  if (rating >= play.minRatingToAttempt) {
    return { locked: false }
  }
  return {
    locked: true,
    pointsNeeded: play.minRatingToAttempt - rating,
  }
}
