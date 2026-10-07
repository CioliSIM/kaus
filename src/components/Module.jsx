import { useState, useEffect, useMemo, lazy, Suspense } from "react"
import { motion, AnimatePresence } from "framer-motion"
import PracticeSession from "./PracticeSession"
import { markModuleVisited, markLearnCompleted, markIntroSeen, getModuleStats, saveLearnPosition, getLearnPosition } from "./useProgress"
import { pickAdaptivePool } from "./useSkillRating"
import { SKILL_CHAPTER } from "./skillChapters"
import { MISCONCEPTIONS } from "./misconceptions"

// The 22 chapters are imported dynamically. Held statically they are
// roughly six megabytes of source welded into the entry bundle, so the
// landing page carries all 22 chapters before it can draw a single word.
// Each one is its own chunk here and arrives when it is opened. The map
// below still reads the same from the render, because lazy() returns a
// component.
const DerivativesModule = lazy(() => import("./modules/DerivativesModule"))
const LimitsModule = lazy(() => import("./modules/LimitsModule"))
const IntegralsModule = lazy(() => import("./modules/IntegralsModule"))
const QuadraticModule = lazy(() => import("./modules/QuadraticModule"))
const InequalitiesModule = lazy(() => import("./modules/InequalitiesModule"))
const SystemsModule = lazy(() => import("./modules/SystemsModule"))
const PolynomialsModule = lazy(() => import("./modules/PolynomialsModule"))
const FunctionModule = lazy(() => import("./modules/FunctionModule"))
const SequencesModule = lazy(() => import("./modules/SequencesModule"))
const TrigonometryModule = lazy(() => import("./modules/TrigonometryModule"))
const LogarithmsModule = lazy(() => import("./modules/LogarithmsModule"))
const CombinatoricsModule = lazy(() => import("./modules/CombinatoricsModule"))
const ProbabilityModule = lazy(() => import("./modules/ProbabilityModule"))
const ComplexModule = lazy(() => import("./modules/ComplexModule"))
const EuclideanModule = lazy(() => import("./modules/EuclideanModule"))
const NumberTheoryModule = lazy(() => import("./modules/NumberTheoryModule"))
const FinancialMathModule = lazy(() => import("./modules/FinancialMathModule"))
const ParametricModule = lazy(() => import("./modules/ParametricModule"))
const Geom3DModule = lazy(() => import("./modules/Geom3DModule"))
const ProofsModule = lazy(() => import("./modules/ProofsModule"))
const OlympicModule = lazy(() => import("./modules/OlympicModule"))
const AnalyticGeom2DModule = lazy(() => import("./modules/AnalyticGeom2DModule"))
import BackPill from "./BackPill"

const MODULE_MAP = {
  1:  QuadraticModule,
  2:  InequalitiesModule,
  3:  SystemsModule,
  4:  PolynomialsModule,
  5:  FunctionModule,
  6:  SequencesModule,
  7:  LimitsModule,
  8:  TrigonometryModule,
  9:  AnalyticGeom2DModule,
  10: LogarithmsModule,
  11: CombinatoricsModule,
  12: ProbabilityModule,
  13: ComplexModule,
  14: EuclideanModule,
  15: NumberTheoryModule,
  16: FinancialMathModule,
  17: ParametricModule,
  18: Geom3DModule,
  19: ProofsModule,
  20: OlympicModule,
  21: DerivativesModule,
  22: IntegralsModule,
}

// Practice questions per module
const PRACTICE_QUESTIONS = {
  1: [
    { type:"mcq", q:"Discriminant of x²+2x+5=0:", options:["−16","16","4"], correct:0, why:{"16": "disc-never-negative", "4": "disc-forgets-4ac"},
      explanation:"Here b²=4 while 4ac=20, so b²−4ac lands at <strong>−16</strong> and the square root in the formula has no real number to give back. Without that root there is nothing to add or subtract either side of the vertex, so the two crossings never separate out, and the curve bottoms out at a height of 4 above the axis instead of touching it.", skill:"discriminant", difficulty:1, hint:"Compute Δ=b²−4ac first. Its sign alone tells you how many real roots exist.", visual:"parabola",
      point:"A negative discriminant is not a calculation to fix, it is the curve sitting clear of the axis with nothing to cross.",
      viz:{ kind:"plot", f:x=>x*x+2*x+5, xmin:-6, xmax:4, marks:[{ x:-1, y:4, label:"lowest point 4", color:"sand" }] },
      how:{ steps:["Here b² is only <strong>4</strong> while 4ac reaches 20, so the subtraction runs the other way.", "b²−4ac therefore lands at <strong>−16</strong>, and the square root has no real number to give back.", "Nothing is left to add or subtract either side of the vertex, so the crossings never separate and the curve bottoms out <strong>4</strong> above the axis."] } },
    { type:"mcq", q:"Solve x²−9=0. Positive root:", options:["9","3","−3"], correct:1, why:{"9": "root-is-the-constant"},
      explanation:"Adding 9 to both sides leaves x²=9, and the number whose square is 9 is <strong>3</strong>, together with −3. The equation has both, so asking for the positive one is a choice between them rather than a second calculation.", skill:"solving-by-roots", difficulty:1, hint:"Isolate x² first, then take the square root of both sides; remember it asks for the positive root only.", visual:"parabola",
      point:"Isolating x² turns one quadratic into a question about squares, and squares always answer twice.",
      viz:{ kind:"plot", f:x=>x*x-9, xmin:-6, xmax:6, marks:[{ x:-3, y:0, label:"−3" }, { x:3, y:0, label:"3" }, { x:0, y:-9, label:"vertex", color:"sand" }] },
      how:{ steps:["Adding 9 to both sides leaves x²=<strong>9</strong>, which asks which number squares to 9 rather than what x itself is.", "Two numbers do: 3 and −3. The question picks between them, so <strong>3</strong> costs no further work."] } },
    { type:"mcq", q:"x²−5x+6=0 factors as:", options:["(x−2)(x−3)","(x+2)(x+3)","(x−1)(x−6)"], correct:0, why:{"(x+2)(x+3)": "factor-signs-equal-root-signs", "(x−1)(x−6)": "factor-ignores-sum"},
      explanation:"Two numbers multiplying to 6 and adding to <strong>−5</strong> have to be negative together, since a positive product rules out one of each sign and a negative sum rules out both positive, and −2 with −3 is the only such pair. That fixes the brackets as (x−2)(x−3), and a product is zero only when one bracket is, so the curve meets the axis at 2 and at 3.", skill:"factoring", difficulty:1, hint:"Look for two numbers that multiply to the constant term and add to the middle coefficient.", visual:"parabola",
      point:"The numbers inside the brackets are the roots with their signs flipped, so a factorisation is a pair of roots already written down.",
      viz:{ kind:"plot", f:x=>x*x-5*x+6, xmin:-1, xmax:6, marks:[{ x:2, y:0, label:"2" }, { x:3, y:0, label:"3" }] },
      how:{ facts:[{ term:"Product +6", does:"Rules out mixed signs", note:"the pair has to match" }, { term:"Sum −5", does:"Rules out both positive", note:"so both are negative" }], steps:["The only negative pair multiplying to 6 is <strong>−2 and −3</strong>, which fixes the brackets as (x−2)(x−3).", "A product is zero only when one bracket is, so the curve meets the axis at <strong>2</strong> and at 3."] } },
    { type:"mcq", q:"Sum of roots of x²−8x+7=0:", options:["−8","7","6","8"], correct:3, why:{"−8": "vieta-sum-sign", "7": "vieta-swaps-sum-and-product"},
      explanation:"Every parabola is symmetric about x=−b/2a, which here is <strong>4</strong>, so whatever the roots turn out to be they lie the same distance to the left and right of it. Their average is therefore 4 and their sum is twice that, 8, which is what −b/a reports directly, and the drawn crossings at 1 and 7 are two such distances of 3.", skill:"vieta-formulas", difficulty:2, hint:"Vieta's formula gives the sum of roots directly from the coefficients: no solving required.", visual:"parabola", championMove:"Most people solve the quadratic formula first, find both roots, then add them. The champion move: skip solving entirely. Sum of roots = −b/a always, for ANY quadratic, no matter how ugly the numbers. This works even when the roots are irrational or complex.",
      point:"Two roots sit at equal distances either side of the axis of symmetry, so their sum is decided by that axis alone and never needs the roots themselves.",
      viz:{ kind:"plot", f:x=>x*x-8*x+7, xmin:-1, xmax:9, marks:[{ x:1, y:0, label:"1" }, { x:7, y:0, label:"7" }, { x:4, y:-9, label:"axis at 4", color:"sand" }] },
      how:{ steps:["Here −b/2a is 8/2, so the axis of symmetry stands at <strong>x=4</strong>.", "The crossings land at 1 and 7, one distance of <strong>3</strong> either side of it.", "Their average is that same 4, and their sum is twice it at <strong>8</strong>."], formula:"r₁ + r₂ = −b/a", caption:"The sum read straight off the coefficients, with neither root ever found." } },
    { type:"mcq", q:"y=x²−4x+4 touches x-axis at:", options:["x=−2","x=2","x=0 and x=4"], correct:1, why:{"x=−2": "root-sign-from-bracket", "x=0 and x=4": "always-two-crossings"},
      explanation:"x²−4x+4 is (x−2)² exactly, and a square is zero only where the thing being squared is, which pins the single root at <strong>x=2</strong>. The discriminant agrees at 16−16=0, and zero there means the vertex has settled precisely onto the axis, so the curve grazes it and turns back rather than passing through to a second crossing.", skill:"discriminant", difficulty:2, hint:"Check whether the expression is a perfect square. That tells you about the discriminant without computing it.", visual:"parabola",
      point:"When the vertex is the root, a parabola has one place to meet the axis rather than two, and a zero discriminant is that same fact written in coefficients.",
      viz:{ kind:"plot", f:x=>x*x-4*x+4, xmin:-1, xmax:5, marks:[{ x:2, y:0, label:"x=2" }] },
      how:{ facts:[{ term:"x²−4x+4", does:"Is (x−2)² exactly", note:"and a square is zero only where x−2 is, at <strong>2</strong>" }, { term:"b²−4ac", does:"Comes to 16−16", note:"zero, so there is no ± to separate two roots" }], note:{ label:"What touching looks like", text:"The curve reaches the axis at its vertex, turns there, and goes back up without ever passing through." } } },
    { type:"mcq", q:"Product of roots of 2x²−3x+1=0:", options:["1","1.5","0.5"], correct:2, why:{"1": "vieta-forgets-leading-coeff", "1.5": "vieta-swaps-sum-and-product"},
      explanation:"Taking 2 outside gives 2(x²−1.5x+0.5), and a quadratic with leading coefficient 1 is (x−r₁)(x−r₂) whose constant is exactly the product of its roots. That product is therefore c/a=<strong>0.5</strong> and not c on its own, which the drawn crossings at 0.5 and 1 confirm, since reading c=1 straight off would claim a product of 1.", skill:"vieta-formulas", difficulty:2, hint:"Product of roots = c/a: plug the coefficients in directly, no need to solve for the roots.", visual:"parabola", championMove:"The slow way: solve for both roots with the quadratic formula, then multiply. The fast way: product of roots = c/a, always; derived directly from Vieta's formulas, zero solving required.",
      point:"Dividing through by a is what turns the constant term into a product of roots, so the leading coefficient has to be carried even when it looks like a bystander.",
      viz:{ kind:"plot", f:x=>2*x*x-3*x+1, xmin:-0.5, xmax:2, marks:[{ x:0.5, y:0, label:"0.5" }, { x:1, y:0, label:"1" }] },
      how:{ steps:["Taking the 2 outside leaves 2(x²−1.5x+<strong>0.5</strong>), and only the bracket carries the roots.", "A quadratic with leading coefficient 1 is (x−r₁)(x−r₂), whose constant is the product of its roots.", "That product is c/a=<strong>0.5</strong>, which the drawn crossings at 0.5 and 1 confirm."], note:{ label:"Where c alone goes wrong", text:"Reading c=1 off the front would claim a product of 1, twice what those crossings show." } } },
    { type:"mcq", q:"Completing square: x²−6x+5=0 becomes:", options:["(x−3)²=4","(x−3)²=9","(x−6)²=31"], correct:0, why:{"(x−3)²=9": "complete-square-forgets-constant", "(x−6)²=31": "complete-square-uses-b-not-half"},
      explanation:"Half of −6 is −3, and (x−3)² carries a constant of 9 that the original never had, so handing the surplus back leaves x²−6x+5=(x−3)²−4. Setting that to zero reads (x−3)²=<strong>4</strong>, the 4 being the depth of the vertex at (3,−4) below the axis, and the roots are the two points 3±2 where the curve has climbed that far back up.", skill:"completing-the-square", difficulty:2, hint:"Take half the x-coefficient and square it to find the constant needed to complete the square.", visual:"parabola",
      point:"Completing the square rewrites a quadratic as a distance from its own vertex, which is why the number left on the right is how deep that vertex sits.",
      viz:{ kind:"plot", f:x=>x*x-6*x+5, xmin:-1, xmax:7, marks:[{ x:3, y:-4, label:"(3,−4)", color:"sand" }, { x:1, y:0, label:"1" }, { x:5, y:0, label:"5" }] },
      how:{ steps:["Half of −6 is <strong>−3</strong>, so the square being built is (x−3)².", "(x−3)² carries a constant of <strong>9</strong> the original never had, and the surplus is handed back as (x−3)²−4.", "Setting that to zero reads (x−3)²=<strong>4</strong>, the depth of the vertex (3,−4) below the axis.", "The roots are the two points <strong>3±2</strong> where the curve has climbed that far back up."] } },
    { type:"mcq", q:"x²+x−6=0. Larger root:", options:["−3","3","2"], correct:2, why:{"−3": "larger-root-by-digits"},
      explanation:"The discriminant is 1+24=25, a perfect square, so the roots come out whole from (−1±5)/2 as 2 and −3. On the axis −3 lies well to the left of <strong>2</strong>, and the question compares position rather than size, so the bigger digit belongs to the root that loses.", skill:"quadratic-formula", difficulty:2, hint:"Solve using the quadratic formula or factoring, then compare the two roots.", visual:"parabola",
      point:"Larger means further right along the axis, so a negative root with the bigger digit is still the smaller of the two.",
      viz:{ kind:"plot", f:x=>x*x+x-6, xmin:-5, xmax:4, marks:[{ x:-3, y:0, label:"−3" }, { x:2, y:0, label:"2" }] },
      how:{ steps:["The discriminant 1+24=<strong>25</strong> is a perfect square, so (−1±5)/2 comes out whole: 2 and −3.", "On the axis −3 sits to the left of <strong>2</strong>, so the bigger digit belongs to the smaller root."], note:{ label:"Where this goes wrong", text:"Larger is a position on the line, never the size of the digit." } } },
    { type:"mcq", q:"For what value(s) of k does x²+kx+9=0 have equal (repeated) roots?", options:["k=6 only","k=36","k=6 or k=−6"], correct:2, why:{"k=6 only": "square-root-only-positive", "k=36": "forgets-to-take-root"},
      explanation:"Whether the two roots coincide is decided entirely by Δ=k²−36, so the repeated case is precisely where that curve meets zero, and it does so at <strong>k=6 and k=−6</strong> because squaring discards the sign of k. Both readings are real equations, x²+6x+9 being (x+3)² and x²−6x+9 being (x−3)², each with its single repeated root.", skill:"discriminant", difficulty:2, hint:"Set the discriminant to zero and solve for k; remember squaring hides the sign.", visual:"parabola",
      point:"Setting a discriminant to zero leaves an equation in its own right, and an equation that squares the unknown answers twice.",
      viz:{ kind:"plot", f:k=>k*k-36, xmin:-8, xmax:8, marks:[{ x:-6, y:0, label:"k=−6" }, { x:6, y:0, label:"k=6" }, { x:0, y:-36, label:"Δ=−36", color:"sand" }] },
      how:{ steps:["Whether the roots coincide is decided by Δ=k²−36 alone, so the repeated case is where that lands on <strong>zero</strong>.", "Solving k²=36 hands back both <strong>k=6</strong> and k=−6, since squaring loses the sign of k."], facts:[{ term:"k = 6", does:"Gives x²+6x+9", note:"which is (x+3)², repeating the root −3" }, { term:"k = −6", does:"Gives x²−6x+9", note:"which is (x−3)², repeating the root 3" }] } },
    { type:"mcq", q:"The roots of x²−7x+k=0 differ by 3. Find k:", options:["40","10","11.5"], correct:1, why:{"40": "stops-before-last-step"},
      explanation:"Vieta holds the sum at 7 whatever k does, so a gap of 3 puts the roots symmetrically at 3.5±1.5, that is 5 and 2. Their product is the constant term, so k=<strong>10</strong>, and the identity (r₁−r₂)²=(r₁+r₂)²−4k reaches it in one line as 9=49−4k without either root being named.", skill:"vieta-formulas", difficulty:3, hint:"Use (r₁−r₂)²=(r₁+r₂)²−4·(product): you already know the sum and the difference.", visual:"parabola", championMove:"Don't solve for the individual roots and subtract them. The identity (r₁−r₂)²=(r₁+r₂)²−4r₁r₂, equivalently (r₁−r₂)²=Δ/a², lets you go straight from 'sum' and 'difference' info to k in one line, with no quadratic formula and no factoring required.",
      point:"A sum and a gap pin two numbers down completely, so a condition on the spacing of the roots is already a condition on the constant term.",
      viz:{ kind:"plot", f:x=>x*x-7*x+10, xmin:-1, xmax:8, marks:[{ x:2, y:0, label:"2" }, { x:5, y:0, label:"5" }, { x:3.5, y:-2.25, label:"midpoint 3.5", color:"sand" }] },
      how:{ steps:["Vieta holds the sum at <strong>7</strong> whatever k turns out to be.", "A gap of 3 then places the roots symmetrically at 3.5±1.5, namely <strong>5 and 2</strong>.", "Their product is the constant term, so k=<strong>10</strong>."], formula:"(r₁ − r₂)² = (r₁ + r₂)² − 4k", caption:"Reaches the same 10 in one line, 9=49−4k, without either root being named." } },
    { type:"mcq", q:"The product of two consecutive positive even integers is 168. Find the larger integer:", options:["12","16","14"], correct:2, why:{"12": "answers-the-other-quantity"},
      explanation:"Calling the smaller integer n makes the pair n and n+2, and n(n+2)=168 rearranges to n²+2n−168=0 with roots 12 and −14. Only <strong>12</strong> is positive, so the pair is 12 and 14, and since n was the smaller one the answer the question wants is 14 rather than the root itself.", skill:"word-problems", difficulty:3, hint:"Let n be the smaller even integer and n+2 the next one, then set up n(n+2)=168.", visual:"parabola",
      point:"An equation answers the quantity you chose to name, so the last move is reading that name back against what was actually asked.",
      viz:{ kind:"plot", f:x=>x*x+2*x-168, xmin:-18, xmax:16, marks:[{ x:-14, y:0, label:"−14 rejected" }, { x:12, y:0, label:"n=12" }] },
      how:{ steps:["Naming the smaller integer n makes the pair n and n+2, so n(n+2)=<strong>168</strong>.", "That rearranges to n²+2n−168=0, whose roots are <strong>12</strong> and −14.", "Only the positive one stands, and n was the smaller, so the pair is 12 and <strong>14</strong>."] } },
    // Added so a short bank stops recycling itself.
    { type:"mcq", q:"The graph of y=−2x²+8x−3 has:", options:["a maximum at x=2", "a minimum at x=2", "a maximum at x=−2"], correct:0, why:{"a minimum at x=2": "ignores-sign-of-a", "a maximum at x=−2": "vertex-drops-the-minus"}, point:"The sign of a decides whether the turning point is the top of the curve or the bottom, and −b/2a decides only where along the axis it sits.", explanation:"The axis of symmetry is at −b/2a, here −8/(−4), so the curve turns at x=<strong>2</strong> and nowhere else. Because a is −2 the parabola opens downward, which makes that turning point the highest the curve ever reaches rather than the lowest, at a height of 5.", hint:"Read the sign of a before you locate the turning point: it settles which kind of turning point you are looking for.", skill:"completing-the-square", difficulty:1, visual:"parabola", viz:{ kind:"plot", f:x=>-2*x*x+8*x-3, xmin:-1, xmax:5, marks:[{ x:2, y:5, label:"highest point", color:"sand" }] },
      how:{ facts:[{ term:"−b/2a", does:"Places the turn", note:"−8/(−4), so the curve turns at <strong>x=2</strong> and nowhere else" }, { term:"a = −2", does:"Opens it downward", note:"so that turn is the highest the curve reaches, at 5", color:"warm" }] } },
    { type:"mcq", q:"Solve 3x²=12x. The complete solution set is:", options:["x=0 and x=4", "x=4 only", "x=0 and x=−4"], correct:0, why:{ "x=0 and x=−4":"root-sign-from-bracket" }, point:"Dividing by the unknown is not a tidying step, because it quietly assumes the very thing that might be zero.", explanation:"Bringing everything to one side gives 3x(x−4)=0, and a product is zero exactly when one of its factors is, so the two factors hand back <strong>x=0</strong> and x=4. Cancelling the x from 3x²=12x would have thrown the first of those away, that cancellation being valid only where x is not zero.", hint:"Move every term to one side before anything else, then factor rather than cancel.", skill:"factoring", difficulty:1, visual:"parabola", viz:{ kind:"plot", f:x=>3*x*x-12*x, xmin:-2, xmax:6, marks:[{ x:0, y:0, label:"0" }, { x:4, y:0, label:"4" }] },
      how:{ steps:["Bringing every term to one side gives <strong>3x(x−4)=0</strong>.", "A product is zero exactly when one factor is, so the two factors hand back <strong>x=0</strong> and x=4."], note:{ label:"What cancelling loses", text:"Dividing 3x²=12x through by x returns x=4 on its own, and the root at 0 is simply gone." } } },
    { type:"mcq", q:"Which monic quadratic has roots 3 and −5?", options:["x²+2x−15=0", "x²−2x−15=0", "x²+2x+15=0"], correct:0, why:{ "x²−2x−15=0":"vieta-sum-sign" }, point:"Roots build the equation as readily as the equation gives the roots, the sum entering negated and the product entering as it stands.", explanation:"A monic quadratic is (x−r₁)(x−r₂), so its middle coefficient is the negated sum of the roots and its constant is their product. The sum here is <strong>−2</strong> and therefore enters as +2, while the product 3×(−5) stays negative at −15, which leaves x²+2x−15.", hint:"Write down the factorisation the two roots force, and only then expand it.", skill:"vieta-formulas", difficulty:2, visual:"parabola", viz:{ kind:"plot", f:x=>x*x+2*x-15, xmin:-7, xmax:5, marks:[{ x:-5, y:0, label:"−5" }, { x:3, y:0, label:"3" }] },
      how:{ facts:[{ term:"Sum 3+(−5)", does:"Enters negated", note:"<strong>−2</strong> becomes the +2 sitting in front of x" }, { term:"Product 3×(−5)", does:"Enters as it stands", note:"−15 stays negative as the constant term" }], formula:"(x − r₁)(x − r₂)", caption:"The monic quadratic two roots force, here x²+2x−15." } },
    { type:"mcq", q:"The roots of x²−4x−1=0 are:", options:["2±√5", "2±√3", "4±√20"], correct:0, why:{"2±√3": "4ac-sign-ignored", "4±√20": "forgets-to-divide-by-2a"}, point:"The entire numerator of the formula is divided by 2a, so the square root is halved along with the term in front of it.", explanation:"With c=−1 the term −4ac adds instead of subtracting, so Δ=16+4=<strong>20</strong> and the roots read (4±√20)/2. Since √20 is 2√5 that halves cleanly to 2±√5, putting one root a little to the left of zero and the other past 4, which is where the curve is drawn crossing.", hint:"Check what the sign of c does inside b²−4ac, then divide the whole numerator by 2a.", skill:"quadratic-formula", difficulty:2, visual:"parabola", viz:{ kind:"plot", f:x=>x*x-4*x-1, xmin:-2, xmax:6, marks:[{ x:-0.2360679774997898, y:0, label:"2−√5" }, { x:4.23606797749979, y:0, label:"2+√5" }, { x:2, y:-5, label:"vertex", color:"sand" }] },
      how:{ steps:["With c=−1 the term −4ac adds instead of subtracting, so Δ=16+4=<strong>20</strong>.", "The formula reads (4±√20)/2, and √20 is <strong>2√5</strong>, so the halving runs clean.", "That leaves <strong>2±√5</strong>, which is where the curve is drawn crossing, just left of zero and past 4."] } },
    { type:"mcq", q:"A rectangle has perimeter 20 cm. The largest area it can have is:", options:["25 cm²", "24 cm²", "100 cm²"], correct:0, why:{"24 cm²": "optimum-is-not-the-square", "100 cm²": "perimeter-read-as-one-pair"}, point:"A quantity written as a quadratic in one variable turns a question about the best case into a question about where a parabola turns.", explanation:"A perimeter of 20 makes the two sides sum to 10, so an area of x(10−x) is a downward parabola in x whose greatest value sits at the vertex <strong>x=5</strong>. The rectangle is then 5 by 5 with an area of 25, and every other split lies on the curve below that, 4 by 6 reaching only 24.", hint:"Name one side x, express the other through the perimeter, and let the area become a function of x alone.", skill:"word-problems", difficulty:3, visual:"parabola", viz:{ kind:"plot", f:x=>x*(10-x), xmin:0, xmax:10, marks:[{ x:5, y:25, label:"5 by 5", color:"sand" }, { x:4, y:24, label:"4 by 6" }] },
      how:{ steps:["A perimeter of 20 makes the two sides sum to <strong>10</strong>, so one side x forces the other to 10−x.", "The area x(10−x) is a downward parabola, greatest at its vertex <strong>x=5</strong>.", "The rectangle is 5 by 5 with area <strong>25</strong>, while 4 by 6 sits lower on the curve at 24."] } },
  ],
  21: [
    { type:"mcq", q:"(x⁵)'  =", options:["5x⁴","5x⁵","4x⁵"], correct:0,
      explanation:"x⁵ is five copies of x multiplied together, and a nudge in x disturbs each copy in turn, so <strong>5</strong> separate contributions pile up. Every one of those contributions leaves the other four copies standing, so what survives is 5 lots of x⁴ rather than 5 lots of x⁵, which the tangent at x=1 shows by climbing <strong>5</strong> units for each one across.", skill:"power-rule", difficulty:1, hint:"Bring the exponent down as a coefficient, then subtract one from it.", visual:"tangent-line",
      point:"The exponent counts how many factors of x are in play, and differentiating spends one of them while leaving the count behind as a multiplier.",
      viz:{ kind:"plot", f:x => x ** 5, xmin:-1.5, xmax:1.5, tangentAt:1, marks:[{ x:1, y:1, label:"slope 5" }] },
      why:{"5x⁵": "exponent-does-one-job", "4x⁵": "exponent-does-one-job"},
      how:{ steps:["x⁵ is five copies of x multiplied together, and a nudge in x disturbs each copy in turn, so <strong>5</strong> separate contributions pile up.", "Every one of those contributions leaves the other four copies standing, so what survives is 5 lots of <strong>x⁴</strong> and not 5 lots of x⁵.", "The tangent at x=1 shows it, climbing <strong>5</strong> units for every one across."] } },
    { type:"mcq", q:"Slope of y=x²−4x at x=3", options:["6","2","-3","10"], correct:1,
      explanation:"Differentiating x²−4x gives 2x−4, a slope that grows steadily with x instead of staying fixed, so the curve falls on the left and rises on the right. Feeding <strong>3</strong> into that rule gives 2(3)−4=<strong>2</strong>, so the tangent there rises two units for every one across, which the vertex at x=2 was not yet doing.", skill:"power-rule", difficulty:2, hint:"Find the derivative function first, then plug x=3 into it to get the slope.", visual:"tangent-line",
      point:"A curve has no single slope, so asking for one is always asking about one point, and the derivative is the rule that answers for whichever point you name.",
      viz:{ kind:"plot", f:x => x * x - 4 * x, xmin:-1, xmax:5, tangentAt:3, marks:[{ x:3, y:-3, label:"(3, −3)" }] },
      why:{"10": "minus-sign-is-decoration", "-3": "derivative-is-the-same-function"},
      how:{ steps:["Differentiating x²−4x gives <strong>2x−4</strong>, a slope that grows steadily with x instead of staying fixed, so the curve falls on the left and rises on the right.", "Feeding x=3 into that rule gives 2(3)−4=<strong>2</strong>, so the tangent there rises two units for every one across."], note:{ label:"Back at the vertex", text:"At x=2 the same rule returns 0, so the curve was not yet rising there." } } },
    { type:"mcq", q:"(sin x)' =", options:["−cos x","cos x","sin x"], correct:1,
      explanation:"Sine is climbing hardest where it crosses zero and is momentarily flat at its crests, so its slope peaks at x=<strong>0</strong> and vanishes at the turning points. The curve that does exactly that, sitting at <strong>1</strong> where sine crosses and at 0 where sine turns, is cosine, drawn dashed here, and the tangent at the origin has that slope of 1.", skill:"trig-derivatives", difficulty:1, hint:"Recall the standard derivative of sine: it's one of the basic trig derivatives to memorize.", visual:"tangent-line",
      point:"Differentiating sine does not produce a new shape, it shifts the same wave a quarter turn, which is why four derivatives bring it back to itself.",
      viz:{ kind:"plot", f:x => Math.sin(x), g:x => Math.cos(x), dashG:true, xmin:-3.2, xmax:3.2, tangentAt:0, marks:[{ x:0, y:0, label:"slope 1" }] },
      why:{"−cos x": "minus-sign-is-decoration", "sin x": "derivative-is-the-same-function"},
      how:{ facts:[{ term:"sin x at x=0", does:"Climbs at its hardest", note:"so its slope peaks there" }, { term:"sin x at a crest", does:"Goes momentarily flat", note:"so its slope vanishes at every turning point" }, { term:"cos x", does:"Does exactly that", note:"sitting at <strong>1</strong> where sine crosses and at 0 where sine turns", color:"sage" }], note:{ label:"On the plot", text:"Cosine is the dashed curve, and the tangent drawn at the origin has that slope of 1." } } },
    { type:"mcq", q:"f'(x) of eˣ at x=0", options:["0","1","e"], correct:1,
      explanation:"eˣ is the one exponential whose slope at each point equals its own height there, so the slope at x=0 is simply whatever the curve is worth at x=0. The curve passes through e⁰=<strong>1</strong>, so the tangent leaves that point climbing at exactly <strong>1</strong>, one unit up for one across, and not at e.", skill:"exponential-derivatives", difficulty:1, hint:"Remember which function is famously its own derivative, then evaluate it at x=0.", visual:"tangent-line",
      point:"For eˣ the height and the steepness are the same number at every point, so reading one off the curve tells you the other without any working.",
      viz:{ kind:"plot", f:x => Math.exp(x), xmin:-2, xmax:2, tangentAt:0, marks:[{ x:0, y:1, label:"(0, 1)" }] },
      why:{"e": "stops-before-last-step"},
      how:{ formula:"(eˣ)′ = eˣ", caption:"The one curve whose slope at every point is its own height there.", note:{ label:"So the value falls out", text:"At x=0 the height is e⁰=<strong>1</strong>, so the slope there is 1 and not e." } } },
    { type:"mcq", q:"f''(x)>0 means the curve is:", correct:1,
      options:["Concave down","Concave up","Decreasing"],
      explanation:"f'' measures how f' itself changes, so f''>0 means each tangent is less steeply falling, or more steeply rising, than the one before it. The slopes on this curve climb from <strong>−6.25</strong> toward zero without ever turning positive, so it drops the whole way across while bending upward away from its tangents, which is what <strong>concave up</strong> means.", skill:"second-derivative", difficulty:2, hint:"Think about how the slope itself behaves when the second derivative is positive.", visual:"wavy-curve",
      point:"Concave up describes the direction the slope is travelling, not the direction the curve is, so something can be falling everywhere and still be concave up.",
      viz:{ kind:"plot", f:x => 1 / x, xmin:0.4, xmax:3, ymin:0, ymax:2.8, tangentAt:1, marks:[{ x:1, y:1, label:"slope −1" }] },
      why:{"Decreasing": "derivative-is-the-same-function"},
      how:{ steps:["f'' measures how f' itself changes, so f''>0 means each tangent is less steeply falling, or more steeply rising, than the one before it.", "The slopes on this curve climb from <strong>−6.25</strong> toward zero without ever turning positive, so it drops the whole way across.", "It bends upward away from its tangents the entire time, which is what <strong>concave up</strong> means."] } },
    { type:"mcq", q:"At what x does x²−6x have its minimum?", options:["6","3","-3"], correct:1,
      explanation:"The slope of x²−6x is 2x−6, negative while x is below 3 and positive above it, so the curve falls and then rises. The one place it does neither is where 2x−6=0, that is x=<strong>3</strong>, and because the x² coefficient is positive the turn there is a low point, sitting at height <strong>−9</strong>.", skill:"optimization", difficulty:2, hint:"Set the first derivative equal to zero to find the critical point.", visual:"parabola",
      point:"A minimum is the instant a curve has stopped falling and not yet started rising, and zero slope is the only fingerprint that instant leaves.",
      viz:{ kind:"plot", f:x => x * x - 6 * x, xmin:-1, xmax:7, tangentAt:3, marks:[{ x:3, y:-9, label:"min at x=3", color:"sand" }] },
      why:{"6": "stops-before-last-step"},
      how:{ facts:[{ term:"x < 3", does:"Slope 2x−6 is negative", note:"the curve is still falling" }, { term:"x > 3", does:"Slope 2x−6 is positive", note:"the curve is rising again" }, { term:"x = 3", does:"Slope is exactly zero", note:"the one place it does neither", color:"sand" }], note:{ label:"Low, not high", text:"The x² coefficient is positive, so that turn is a bottom, sitting at height <strong>−9</strong>." } } },
    { type:"mcq", q:"f(x)=(x²+1)(x−3). Find f'(2) using the product rule.", options:["1","-4","5"], correct:0,
      explanation:"When x moves, x²+1 changes at rate 2x while x−3 still contributes its whole value, and x−3 changes at rate 1 while x²+1 still contributes its whole value, so f'(x)=2x(x−3)+(x²+1). At x=<strong>2</strong> the first contribution is 4(−1)=−4 and the second is 5, and they very nearly cancel, leaving a tangent of slope <strong>1</strong>.", skill:"product-rule", difficulty:2, hint:"Apply the product rule (uv)'=u'v+uv' before substituting x=2.", visual:"tangent-line",
      point:"A product does not inherit the product of the slopes, because each factor changes while the other is still handing over its full value.",
      viz:{ kind:"plot", f:x => (x * x + 1) * (x - 3), xmin:-1, xmax:4, tangentAt:2, marks:[{ x:2, y:-5, label:"slope 1" }] },
      why:{"5": "product-rule-single-term", "-4": "product-rule-single-term"},
      how:{ facts:[{ term:"x²+1 moving", does:"Changes at rate 2x", note:"while x−3 still hands over its whole value" }, { term:"x−3 moving", does:"Changes at rate 1", note:"while x²+1 still hands over its whole value" }], formula:"f'(x) = 2x(x−3) + (x²+1)", caption:"The two contributions added, one for each factor taking its turn.", note:{ label:"They nearly cancel", text:"At x=2 the first contribution is 4(−1)=−4 and the second is 5, leaving a tangent of slope <strong>1</strong>." } } },
    { type:"mcq", q:"f(x)=(3x+1)⁴. Find f'(1) using the chain rule.", options:["256","768","64"], correct:1,
      explanation:"Treating 3x+1 as a single block, the fourth power contributes 4 blocks cubed, while the block itself moves <strong>3</strong> times as fast as x, and the two rates multiply to give f'(x)=12(3x+1)³. At x=1 the block is worth 4, so the slope is 12×64=<strong>768</strong>, three times the 256 that dropping the inner rate would have left.", skill:"chain-rule", difficulty:3, hint:"Differentiate the outer power first, then multiply by the derivative of the inner expression.", visual:"tangent-line", championMove:"Don't expand (3x+1)⁴ first. Treat the inner expression as a single block and differentiate outside-in: 4·(block)³ times the derivative of the block.",
      point:"A power of a bracket grows at the bracket's own pace as well as its own, so the inner derivative multiplies the answer instead of being absorbed into it.",
      viz:{ kind:"plot", f:x => (3 * x + 1) ** 4, xmin:0.5, xmax:1.5, tangentAt:1, marks:[{ x:1, y:256, label:"(1, 256)" }] },
      why:{"64": "exponent-does-one-job", "256": "chain-rule-inner-at-speed-one"},
      how:{ steps:["Treating 3x+1 as a single block, the fourth power contributes 4 blocks cubed, while the block itself moves <strong>3</strong> times as fast as x.", "The two rates multiply, so f'(x)=12(3x+1)³, and at x=1 the block is worth 4.", "That leaves a slope of 12×64=<strong>768</strong>, three times the 256 that dropping the inner rate would have given."] } },
    { type:"mcq", q:"A farmer has 200m of fencing to enclose a rectangular field bordering a straight river (no fence needed along the river). What is the maximum possible area, in m²?", options:["5000","10000","2500"], correct:0, why:{"10000": "ignores-the-free-side", "2500": "optimum-is-always-a-square"},
      explanation:"The fence has to cover x+2y=200 because the river replaces one side, so x can be written as 200−2y and the area collapses to A(y)=200y−2y², a single downward parabola rather than two free lengths. Its slope 200−4y is zero at y=<strong>50</strong>, and with A''=−4 that turn is a maximum, giving x=100 and an area of <strong>5000</strong> m².", skill:"optimization", difficulty:3, hint:"Express the area as a function of one variable, then maximize it by setting its derivative to zero.", visual:"parabola",
      point:"An optimisation becomes a derivative problem only once the quantity is a function of one variable, and the constraint is what performs that reduction.",
      viz:{ kind:"plot", f:y => 200 * y - 2 * y * y, xmin:0, xmax:100, tangentAt:50, marks:[{ x:50, y:5000, label:"5000 at y=50", color:"sand" }] },
      how:{ steps:["The river replaces one side, so the fencing only has to cover x+2y=200 and x can be rewritten as <strong>200−2y</strong>.", "Area then collapses to A(y)=200y−2y², a single downward parabola rather than two free lengths.", "Its slope 200−4y is zero at y=<strong>50</strong>, and A''=−4 makes that turn a maximum.", "The other side is then x=100, so the largest area available is <strong>5000</strong> m²."] } },
    { type:"mcq", q:"d/dx[x⁵] = ?", options:["5x⁴","x⁴","5x⁵","4x⁵"], correct:0,
      explanation:"Each of the five x factors takes its turn being the one that moves, and each turn leaves the other four multiplied together, so the slope is built from <strong>5</strong> copies of x⁴ and not from x⁵ again. The dashed curve is that slope read as a function: at x=1 it sits at <strong>5</strong>, which is exactly how steeply the solid x⁵ is climbing as it passes through (1, 1).", skill:"power-rule", difficulty:1, hint:"Multiply by the exponent, then reduce the exponent by one.", visual:"tangent-line",
      point:"Differentiating a power does not merely shrink an exponent, it hands back a whole new function whose height at every x is the old curve's steepness there.",
      viz:{ kind:"plot", f:x => x ** 5, g:x => 5 * x ** 4, dashG:true, xmin:-1.3, xmax:1.3, ymin:-5, ymax:15, marks:[{ x:1, y:1, label:"(1, 1)" }] },
      why:{"x⁴": "exponent-does-one-job", "5x⁵": "exponent-does-one-job", "4x⁵": "exponent-does-one-job"},
      how:{ steps:["Each of the five x factors takes its turn being the one that moves, and each turn leaves the other four multiplied together.", "The slope is therefore built from <strong>5</strong> copies of x⁴ rather than from x⁵ again."], note:{ label:"Read the dashed curve", text:"That slope drawn as a function sits at <strong>5</strong> when x=1, which is how steeply the solid x⁵ climbs through (1, 1)." } } },
    { type:"mcq", q:"d/dx[x²·cos x] using the product rule:", options:["2x·cos x − x²·sin x","2x·cos x + x²·sin x","−2x·sin x","x²·cos x"], correct:0,
      explanation:"x² changes at rate 2x while cos x still supplies its full value, which gives 2x·cos x, and cos x changes at rate <strong>−sin x</strong> while x² still supplies its full value, which gives −x²·sin x. That minus survives the addition, so at x=1 the climb of 2cos1=1.08 is almost entirely eaten by −sin1=−0.84 and the tangent is nearly flat at <strong>0.24</strong>.", skill:"product-rule", difficulty:2, hint:"Apply the product rule term by term; remember the derivative of cos x is −sin x.", visual:"tangent-line",
      point:"The minus in the answer is not a sign slip to be tidied away, it is the derivative of cosine arriving intact inside the product.",
      viz:{ kind:"plot", f:x => x * x * Math.cos(x), xmin:-1, xmax:5, tangentAt:1, marks:[{ x:1, y:0.5403023058681398, label:"slope 0.24" }] },
      why:{"2x·cos x + x²·sin x": "minus-sign-is-decoration", "−2x·sin x": "product-rule-single-term", "x²·cos x": "derivative-is-the-same-function"},
      how:{ steps:["x² changes at rate 2x while cos x still supplies its full value, which gives 2x·cos x.", "cos x changes at rate <strong>−sin x</strong> while x² still supplies its full value, which gives −x²·sin x.", "That minus survives the addition, so at x=1 the climb of 2cos1=1.08 is almost entirely eaten by −sin1=−0.84 and the tangent is nearly flat at <strong>0.24</strong>."] } },
    { type:"mcq", q:"d/dx[sin(x³)] using the chain rule:", options:["cos(x³)·3x²","cos(x³)","3x²·sin(x³)","cos(3x)"], correct:0,
      explanation:"The outer sine contributes the cosine of whatever it was handed, namely cos(x³), while the inner x³ is itself moving <strong>3x²</strong> times as fast as x. The wave therefore packs its cycles closer and closer as x grows, which is the 3x² becoming visible, and multiplying the two rates gives cos(x³)·3x², worth <strong>1.62</strong> at x=1.", skill:"chain-rule", difficulty:2, hint:"Differentiate the outer sine function, then multiply by the derivative of the inner x³.", visual:"tangent-line",
      point:"The inner function sets the pace at which the outer one is travelled, so a wave whose input accelerates has a slope that grows with it.",
      viz:{ kind:"plot", f:x => Math.sin(x ** 3), xmin:0, xmax:2.2, tangentAt:1, marks:[{ x:1, y:0.8414709848078965, label:"slope 1.62" }] },
      why:{"cos(x³)": "chain-rule-inner-at-speed-one", "3x²·sin(x³)": "derivative-is-the-same-function"},
      how:{ facts:[{ term:"Outer sine", does:"Hands back cos(x³)", note:"the cosine of whatever it was given" }, { term:"Inner x³", does:"Moves at <strong>3x²</strong>", note:"which is why the wave packs its cycles closer as x grows" }, { term:"The two rates", does:"Multiply, never add", note:"giving cos(x³)·3x², worth <strong>1.62</strong> at x=1", color:"sage" }] } },
    { type:"mcq", q:"f(x)=3x²−12x+1. At the minimum, f(x) = ?", options:["-11","2","13"], correct:0,
      explanation:"The slope 6x−12 vanishes only at x=<strong>2</strong>, and f''=6 is positive there, so the curve is bending upward and that point is the bottom rather than a peak. The question asks for the height of that bottom, which only f can supply: 3(4)−12(2)+1=<strong>−11</strong>.", skill:"critical-points", difficulty:2, hint:"Find the critical point from f′=0, then substitute it back into f(x) itself.", visual:"parabola",
      point:"The derivative reports where a turn happens and never how high it is, so the value at a minimum always costs a second trip back into f itself.",
      viz:{ kind:"plot", f:x => 3 * x * x - 12 * x + 1, xmin:-1, xmax:5, tangentAt:2, marks:[{ x:2, y:-11, label:"(2, −11)", color:"sand" }] },
      why:{"2": "answers-the-other-quantity"},
      how:{ steps:["The slope 6x−12 vanishes only at x=<strong>2</strong>, and f''=6 is positive there, so that point is the bottom and not a peak.", "Substituting x=2 back into f gives 3(4)−12(2)+1=<strong>−11</strong>, which is the height the question asked for."] } },
    { type:"mcq", q:"x²+y²=50. At (5,5), dy/dx = ?", options:["−1","1","0","−5/5"], correct:0,
      explanation:"Differentiating x²+y²=50 with y treated as a function of x gives 2x+2y·dy/dx=0, so the slope anywhere on the circle is −x/y and no square root is needed. At (5,5) that is −5/5=<strong>−1</strong>, a tangent falling at forty five degrees, exactly perpendicular to the radius that reaches the point along the line y=<strong>x</strong>.", skill:"implicit-differentiation", difficulty:2, hint:"Differentiate both sides with respect to x, treating y as a function of x, then solve for dy/dx.", visual:"coordinate-plane",
      point:"A circle is not a function, yet every point on it still has exactly one tangent, and implicit differentiation reaches that tangent without ever solving for y.",
      viz:{ kind:"plot", f:x => Math.sqrt(50 - x * x), g:x => -Math.sqrt(50 - x * x), xmin:-7.5, xmax:7.5, ymin:-8, ymax:8, tangentAt:5, marks:[{ x:5, y:5, label:"(5, 5)" }] },
      why:{"0": "chain-rule-inner-at-speed-one", "1": "minus-sign-is-decoration"},
      how:{ steps:["Differentiating both sides with y treated as a function of x gives 2x+2y·dy/dx=0, and no square root appears anywhere.", "At (5,5) that lands on −5/5=<strong>−1</strong>, a tangent falling at forty five degrees, square to the radius along y=<strong>x</strong>."], formula:"dy/dx = −x/y", caption:"The slope at any point of the circle x²+y²=50." } },
    { type:"mcq", q:"lim(x→0) tan(x)/x using L'Hôpital:", options:["1","0","∞","tan(0)"], correct:0, why:{"0": "lhopital-differentiates-the-quotient", "tan(0)": "limit-is-the-value-at-the-point"},
      explanation:"Both tan x and x arrive at <strong>0</strong> together, so the fraction at that point says nothing and only the rates of arrival can settle it. Approaching zero, tan x is moving at sec²x and x is moving at 1, and sec²(0)=<strong>1</strong> means they leave zero at matching speed, so the ratio flattens onto 1 either side of a point where it is never actually defined.", skill:"lhopital-rule", difficulty:3, hint:"This is a 0/0 form: differentiate numerator and denominator separately, then take the limit.", visual:"approaching-point",
      point:"L'Hôpital never evaluates the fraction, it replaces both parts by how fast they are leaving zero, because in a 0/0 form the speeds are the only thing left to compare.",
      viz:{ kind:"plot", f:x => Math.tan(x) / x, xmin:-1.2, xmax:1.2, ymin:0.6, ymax:2.4, hlines:[1], marks:[{ x:0, y:1, label:"1", open:true }] },
      how:{ steps:["Both tan x and x arrive at <strong>0</strong> together, so the fraction at that point says nothing and only the rates of arrival can settle it.", "Approaching zero, tan x is moving at sec²x while x is moving at 1, and sec²(0)=<strong>1</strong> means they leave at matching speed.", "The ratio therefore flattens onto 1 either side of a point where it is never actually defined."] } },
  ],
  22: [
    { type:"mcq", q:"∫₀¹ x² dx =", options:["1/2","1/3","1"], correct:1,
      explanation:"Reversing the power rule sends x² to <strong>x³/3</strong>, so the area gathered from 0 out to any x is exactly a third of that x cubed. At the right-hand bound x=1 the running total has reached <strong>1/3</strong>, and at x=0 nothing had been gathered yet, so the shaded strip keeps the whole third.", skill:"definite-integral", difficulty:1, hint:"Find the antiderivative using the power rule for integration, then evaluate at the two bounds.", visual:"area-under-curve",
      point:"A definite integral is not a new kind of sum, it is the patch of area the curve fences off with the axis between the two bounds.",
      viz:{ kind:"plot", f:x => x * x, xmin:-1.4, xmax:1.4, area:{ from:0, to:1 }, marks:[{ x:1, y:1, label:"(1, 1)" }] },
      why:{"1": "integral-reads-f-at-the-bounds", "1/2": "divides-by-the-old-exponent"},
      how:{ steps:["Reversing the power rule sends x² to <strong>x³/3</strong>, so the area out to any x is exactly a third of that x cubed.", "At the right-hand bound the running total has reached <strong>1/3</strong>, and nothing had been gathered at x=0, so the strip keeps the whole third."] } },
    { type:"mcq", q:"∫ eˣ dx =", options:["eˣ+C","xeˣ+C","eˣ/x+C"], correct:0,
      explanation:"Differentiating <strong>eˣ</strong> returns eˣ untouched, so running that arrow backwards has to land back on eˣ, and the dashed tangent at x=1 rises at the same rate as the curve stands tall there. Nothing else survives that round trip, and because every constant differentiates to zero the answer has to carry <strong>+C</strong> to hold the whole family of curves with that slope.", skill:"exponential-integral", difficulty:1, hint:"Recall which function is its own antiderivative as well as its own derivative.", visual:"area-under-curve",
      point:"eˣ is the one curve whose height and slope are the same number everywhere, which is why integrating it changes nothing but the constant.",
      viz:{ kind:"plot", f:x => Math.exp(x), xmin:-2, xmax:2, tangentAt:1, marks:[{ x:1, y:2.718281828459045, label:"height = slope" }] },
      why:{"xeˣ+C": "exponential-treated-as-a-constant", "eˣ/x+C": "divides-by-the-old-exponent"},
      how:{ steps:["Differentiating eˣ hands back <strong>eˣ</strong> unchanged, so running the arrow backwards has to land on eˣ again.", "Every constant differentiates to zero, so the answer carries <strong>+C</strong> and names a whole family of curves, not one."] } },
    { type:"mcq", q:"∫₀^π sin(x) dx =", options:["2","−2","0"], correct:0,
      explanation:"The antiderivative of sin(x) is <strong>−cos(x)</strong>, so the area is read off the cosine curve with its sign flipped. Cosine travels from 1 down to −1 across the hump, a fall of 2, and flipping that sign turns the fall into a gain of <strong>2</strong> for the shaded region.", skill:"trig-integral", difficulty:2, hint:"The antiderivative of sin(x) is −cos(x); don't forget that negative sign when evaluating.", visual:"area-under-curve",
      point:"One hump of sine is worth exactly 2, a whole number falling out of a shape with no straight edge anywhere on it.",
      viz:{ kind:"plot", f:x => Math.sin(x), xmin:-0.6, xmax:3.741592653589793, area:{ from:0, to:3.141592653589793 }, marks:[{ x:1.5707963267948966, y:1, label:"peak 1" }] },
      why:{"0": "integral-reads-f-at-the-bounds", "−2": "minus-sign-is-decoration"},
      how:{ steps:["The antiderivative of sin(x) is <strong>−cos(x)</strong>, so the area is read off the cosine curve with its sign flipped.", "Cosine falls from 1 to −1 across the hump, a drop of 2, and the flipped sign turns that drop into a gain of <strong>2</strong>."] } },
    { type:"mcq", q:"FTC: ∫ₐᵇ f(x)dx =", options:["f(b)−f(a)","F(b)−F(a)","f'(b)−f'(a)"], correct:1,
      explanation:"Any F with F′=f accumulates area as x travels, so F(b) holds everything collected up to b while F(a) holds everything collected up to a. Subtracting throws away the shared history and leaves only the stretch between the dashed lines, which is why the answer is <strong>F(b)−F(a)</strong> and why <strong>f(b)−f(a)</strong>, a difference of two heights, measures no area at all.", skill:"fundamental-theorem", difficulty:1, hint:"Recall the Fundamental Theorem connects the definite integral to any antiderivative evaluated at the two bounds.", visual:"area-under-curve",
      point:"The definite integral never asks for f at the bounds, it asks for an antiderivative there, and the difference between those two readings is the area.",
      viz:{ kind:"plot", f:(x) => 3 + Math.sin(1.1 * x), xmin:-1, xmax:7, area:{ from:1, to:5 }, vlines:[1, 5], marks:[{ x:1, y:3.8912073600614354, label:"a" }, { x:5, y:2.294459674429608, label:"b" }] },
      why:{"f(b)−f(a)": "integral-reads-f-at-the-bounds", "f'(b)−f'(a)": "integrating-is-differentiating-again"},
      how:{ facts:[{ term:"F(b)", does:"Holds the area up to b", note:"everything gathered from the left-hand edge" }, { term:"F(a)", does:"Holds the area up to a", note:"the shared history, thrown away to leave only the stretch between the dashed lines" }, { term:"f(b)−f(a)", does:"Compares two heights", note:"which measures <strong>no area at all</strong>", color:"warm" }], formula:"∫ₐᵇ f(x) dx = F(b) − F(a)", caption:"Any F with F′=f will do, since a shift up or down cancels in the subtraction." } },
    { type:"mcq", q:"∫₀² x³ dx =", options:["16","5.33","4"], correct:2,
      explanation:"Reversing the power rule takes x³ to <strong>x⁴/4</strong>, which reads 16/4 at x=2 and nothing at x=0, so the shaded region holds <strong>4</strong>. That is a quarter of the 16 a rectangle of height 8 and width 2 would hold, because the cube spends almost all of its run far below the height it reaches at the very end.", skill:"definite-integral", difficulty:1, hint:"Antiderivative of xⁿ is xⁿ⁺¹/(n+1): apply it, then evaluate at the bounds.", visual:"area-under-curve",
      point:"A curve can finish far higher than the area beneath it suggests, because height at the finish says nothing about height along the way.",
      viz:{ kind:"plot", f:x => x * x * x, xmin:-2.3, xmax:2.3, area:{ from:0, to:2 }, marks:[{ x:2, y:8, label:"(2, 8)" }] },
      why:{"16": "raises-the-power-and-stops", "5.33": "divides-by-the-old-exponent"},
      how:{ steps:["Reversing the power rule takes x³ to <strong>x⁴/4</strong>, which reads 16/4 at x=2 and nothing at x=0.", "So the shaded region holds <strong>4</strong>, a quarter of the 16 a rectangle of height 8 and width 2 would hold."], note:{ label:"Why it falls so far short", text:"The cube spends almost all of its run far below the height it only reaches at the very end." } } },
    { type:"mcq", q:"∫₁^e (1/x) dx =", options:["1.718","0","1"], correct:2, why:{"1.718": "reads-the-integrand-as-the-answer", "0": "log-integral-starts-from-zero"},
      explanation:"Area under 1/x accumulates as <strong>ln x</strong>, so this strip measures ln(e) minus ln(1). A logarithm of its own base is 1 and a logarithm of 1 is 0, leaving <strong>1</strong>, and the curve has dropped to about 0.37 by the far edge yet the widening base makes up for exactly that loss.", skill:"log-integral", difficulty:2, hint:"Recall the antiderivative of 1/x is ln|x|, then use ln(e)=1 and ln(1)=0.", visual:"log-curve",
      point:"e is not a number picked for convenience, it is the exact point at which the area under 1/x, started at 1, first reaches one unit.",
      viz:{ kind:"plot", f:x => 1 / x, xmin:0.2, xmax:3.2, ymin:0, ymax:5, area:{ from:1, to:2.718281828459045 }, marks:[{ x:1, y:1, label:"1" }, { x:2.718281828459045, y:0.36787944117144233, label:"e" }] },
      how:{ steps:["Area under 1/x accumulates as <strong>ln x</strong>, so the strip measures ln(e) minus ln(1).", "A logarithm of its own base is 1 and a logarithm of 1 is 0, which leaves <strong>1</strong>."], note:{ label:"Worth noticing", text:"The curve has fallen to about 0.37 by the far edge, and the widening base makes up for exactly that loss." } } },
    { type:"mcq", q:"∫₀⁴ (x/2) dx =", options:["8","4","2"], correct:1,
      explanation:"The line has climbed only to <strong>2</strong> by the time x reaches 4, so the shaded region is a right triangle on a base of 4 with that height, giving half of 4 times 2. Antidifferentiating to x²/4 and reading it at the bounds gives 16/4, the same <strong>4</strong>, because the integral was never measuring anything other than that triangle.", skill:"integral-as-area", difficulty:2, hint:"This is the area of a triangle under the line y=x/2: sketch it, or integrate directly.", visual:"area-under-curve", championMove:"For a straight-line integrand, skip antidifferentiation altogether: sketch the region (usually a triangle or trapezoid) and use elementary area formulas directly.",
      point:"When the integrand is a straight line the region is a triangle, and a triangle needs no calculus to measure.",
      viz:{ kind:"plot", f:x => x / 2, xmin:-0.6, xmax:5, area:{ from:0, to:4 }, marks:[{ x:4, y:2, label:"(4, 2)" }] },
      why:{"2": "integral-reads-f-at-the-bounds", "8": "raises-the-power-and-stops"},
      how:{ facts:[{ term:"The region", does:"Is a right triangle", note:"on a base of 4, and the line has climbed only to <strong>2</strong> by then" }, { term:"x²/4", does:"Read at the bounds", note:"gives 16/4, the same <strong>4</strong> as half of 4 times 2" }], note:{ label:"Notice what you did not do", text:"The integral was never measuring anything other than that triangle, so no antiderivative was needed." } } },
    { type:"mcq", q:"∫₀¹ 2x·e^(x²) dx =", options:["2.718282","−1.718282","1.718282"], correct:2,
      explanation:"Setting u=x² makes du equal <strong>2x dx</strong>, precisely the factor already sitting in the integrand, so this steep region becomes a plain eᵘ running from u=0 to u=1. That tame strip has area e−1, about <strong>1.718282</strong>, and all the steepness visible here is absorbed by the change of variable rather than fought with.", skill:"integration-by-substitution", difficulty:3, hint:"Try u-substitution with u=x²; notice du=2x dx already matches part of the integrand exactly.", visual:"area-under-curve",
      point:"The 2x in front is not clutter to work around, it is the derivative of the exponent, and that is the only reason the substitution closes.",
      viz:{ kind:"plot", f:x => 2 * x * Math.exp(x * x), xmin:-0.3, xmax:1.25, area:{ from:0, to:1 }, marks:[{ x:1, y:5.43656365691809, label:"2e" }] },
      why:{"2.718282": "stops-before-last-step", "−1.718282": "reverses-the-subtraction"},
      how:{ steps:["Setting u=x² makes du equal <strong>2x dx</strong>, precisely the factor already sitting in the integrand.", "So this steep region becomes a plain eᵘ running from u=0 out to u=1.", "That tame strip has area e−1, about <strong>1.718282</strong>, and the steepness is absorbed by the change of variable rather than fought with."] } },
    { type:"mcq", q:"∫ x³ dx = ?", options:["x⁴/4 + C","x⁴ + C","3x² + C","x³/3 + C"], correct:0,
      explanation:"Differentiating x⁴ returns 4x³, four times more than wanted, so dividing by that new exponent trims it back to x³ exactly and leaves <strong>x⁴/4</strong>, the dashed curve whose steepness at each x matches the solid one's height. Shifting it up or down changes no slope anywhere, so the whole family is closed off with <strong>+C</strong>.", skill:"power-rule-integration", difficulty:1, hint:"Use the power rule for integration: raise the exponent by one and divide by the new exponent.", visual:"area-under-curve",
      point:"Antidifferentiating a power is the power rule read backwards, so the exponent goes up and the new exponent becomes the divisor.",
      viz:{ kind:"plot", f:x => x * x * x, g:x => (x * x * x * x) / 4, dashG:true, xmin:-2, xmax:2 },
      why:{"x⁴ + C": "raises-the-power-and-stops", "3x² + C": "integrating-is-differentiating-again", "x³/3 + C": "divides-by-the-old-exponent"},
      how:{ steps:["Differentiating x⁴ returns 4x³, four times more than wanted, so dividing by that new exponent trims it back to x³ exactly.", "What is left is <strong>x⁴/4</strong>, the dashed curve whose steepness at each x matches the solid one's height."], formula:"∫ xⁿ dx = xⁿ⁺¹/(n+1) + C", caption:"Every power at once, with +C because shifting a curve up or down changes no slope anywhere." } },
    { type:"mcq", q:"∫₀² x³ dx = ?", options:["4","16","8"], correct:0,
      explanation:"The area gathered by x⁴/4 between 0 and 2 comes to 16/4, so the shaded region holds <strong>4</strong>. Spread flat across a base of 2 that is an average height of <strong>2</strong>, marked by the dashed level, and the cube only climbs past it at about x=1.26, more than half way through the run.", skill:"definite-integrals", difficulty:1, hint:"Raise the power by one, divide by the new exponent, then evaluate at the limits.", visual:"area-under-curve",
      point:"Any definite integral can be traded for a single rectangle on the same base, and the height of that rectangle is the average the curve manages.",
      viz:{ kind:"plot", f:x => x * x * x, xmin:-0.4, xmax:2.4, area:{ from:0, to:2 }, hlines:[2], marks:[{ x:1.2599210498948732, y:2, label:"average height 2" }] },
      why:{"8": "integral-reads-f-at-the-bounds", "16": "raises-the-power-and-stops"},
      how:{ steps:["The area gathered by x⁴/4 between 0 and 2 comes to 16/4, so the shaded region holds <strong>4</strong>.", "Spread flat across a base of 2 that is an average height of <strong>2</strong>, drawn here as the dashed level.", "The cube only climbs past that level at about <strong>x=1.26</strong>, more than half way through the run."] } },
    { type:"mcq", q:"∫ cos(x) dx = ?", options:["sin(x)+C","−sin(x)+C","cos(x)+C","−cos(x)+C"], correct:0,
      explanation:"Sine has slope cos(x) at every point along it, so running the arrow backwards from cos(x) can only land on <strong>sin(x)</strong>. Where cosine crosses zero, at x=π/2, the dashed sine flattens out, which is that relationship made visible, and <strong>+C</strong> covers every vertical shift that leaves all of those slopes alone.", skill:"basic-antiderivatives", difficulty:1, hint:"Think about which function's derivative gives you cos(x).", visual:"area-under-curve",
      point:"Derivative and antiderivative are one relationship read from opposite ends, so the zeros of one curve are the turning points of the other.",
      viz:{ kind:"plot", f:x => Math.cos(x), g:x => Math.sin(x), dashG:true, xmin:-3.2, xmax:6.4, marks:[{ x:1.5707963267948966, y:0, label:"cos = 0" }] },
      why:{"−sin(x)+C": "integrating-is-differentiating-again", "−cos(x)+C": "trig-antiderivative-signs-guessed"},
      how:{ facts:[{ term:"sin(x)", does:"Has slope cos(x)", note:"at every point along it, so the backward arrow can only land here" }, { term:"cos(x) = 0", does:"Flattens the sine", note:"at <strong>x=π/2</strong>, which is that relationship made visible" }, { term:"+C", does:"Changes no slope", note:"so every vertical shift of the sine is an answer too", color:"sand" }] } },
    { type:"mcq", q:"d/dx[∫₀ˣ t³ dt] = ?", options:["x³","x⁴/4","3x²","0"], correct:0,
      explanation:"Pushing the upper limit from x out by a sliver adds a thin strip of that width and of height <strong>x³</strong>, the integrand read at the edge. Dividing the gain by the width leaves the height on its own, so differentiation undoes the accumulation and returns <strong>x³</strong> without the antiderivative x⁴/4 ever having to be written down.", skill:"fundamental-theorem-calculus", difficulty:2, hint:"The Fundamental Theorem of Calculus (Part 1) says differentiating an integral just gives back the integrand.", visual:"tangent-line",
      point:"Area only ever grows at its moving edge, so the rate it grows is simply the height of the curve where that edge happens to be.",
      viz:{ kind:"plot", f:x => x * x * x, xmin:-0.3, xmax:2.2, area:{ from:0, to:1.5 }, vlines:[1.5], marks:[{ x:1.5, y:3.375, label:"growth rate x³" }] },
      why:{"x⁴/4": "stops-before-last-step", "3x²": "integrating-is-differentiating-again"},
      how:{ steps:["Pushing the upper limit out by a sliver adds a thin strip of that width and of height <strong>x³</strong>, the integrand read at the edge.", "Dividing the gain by the width leaves that height on its own, so the answer is <strong>x³</strong> and x⁴/4 never has to be written down."] } },
    { type:"mcq", q:"∫₀¹ (x − x²) dx = ?", options:["-1/6","1/6","1/2"], correct:1,
      explanation:"Subtracting before integrating turns two curves into the single arch x−x², which opens at 0, closes again at 1 and never rises above <strong>0.25</strong> in between, so the answer was always going to be small. Term by term the antiderivative is x²/2 minus x³/3, and at x=1 that is a half less a third, leaving <strong>1/6</strong>.", skill:"definite-integrals", difficulty:2, hint:"Integrate term by term (antiderivative of x is x²/2, and of x² is x³/3), then evaluate at the bounds.", visual:"area-under-curve",
      point:"The gap between a line and the parabola under it is itself a curve, and its area here is one sixth of the unit square.",
      viz:{ kind:"plot", f:x => x - x * x, xmin:-0.3, xmax:1.3, area:{ from:0, to:1 }, marks:[{ x:0.5, y:0.25, label:"peak 0.25" }] },
      why:{"-1/6": "reverses-the-subtraction", "1/2": "stops-before-last-step"},
      how:{ steps:["Subtracting before integrating turns two curves into the single arch x−x², which opens at 0 and closes again at 1.", "It never rises above <strong>0.25</strong> in between, so the answer was always going to be small.", "Term by term the antiderivative is x²/2 minus x³/3, and at x=1 that is a half less a third, leaving <strong>1/6</strong>."] } },
    { type:"mcq", q:"For ∫ 2x·e^(x²) dx, let u=x². Result:", options:["e^(x²)+C","2e^(x²)+C","x²e^(x²)+C","e^x+C"], correct:0,
      explanation:"With u=x² the piece du=<strong>2x dx</strong> is already present, so the integral collapses to ∫eᵘdu and that is eᵘ. Putting x² back in place of u gives <strong>e^(x²)+C</strong>, the solid curve, and differentiating it by the chain rule hands back the dashed 2x·e^(x²) it came from.", skill:"u-substitution", difficulty:2, hint:"Let u equal the inner function x² and notice its derivative is already sitting in the integral.", visual:"area-under-curve",
      point:"Substitution is the chain rule read in reverse, so the answer is whatever function the chain rule would have produced that integrand from.",
      viz:{ kind:"plot", f:x => Math.exp(x * x), g:x => 2 * x * Math.exp(x * x), dashG:true, xmin:-1.3, xmax:1.3, marks:[{ x:1, y:2.718281828459045, label:"e" }] },
      why:{"x²e^(x²)+C": "exponential-treated-as-a-constant"},
      how:{ steps:["With u=x² the piece du=<strong>2x dx</strong> is already present, so the integral collapses to ∫eᵘdu and that is eᵘ.", "Putting x² back in place of u gives <strong>e^(x²)+C</strong>, the solid curve drawn here."], note:{ label:"The check that costs nothing", text:"Differentiating e^(x²) by the chain rule hands back the dashed 2x·e^(x²) it came from." } } },
    { type:"mcq", q:"∫ x·eˣ dx using IBP (u=x, dv=eˣdx):", options:["xeˣ−eˣ+C","xeˣ+eˣ+C","eˣ+C","x²eˣ/2+C"], correct:0,
      explanation:"Choosing u=x makes du a bare dx, so uv minus ∫v du becomes x·eˣ minus <strong>∫eˣdx</strong>, and that leftover is an integral already known. It evaluates to eˣ, so the answer is <strong>xeˣ−eˣ+C</strong>, which factors as eˣ(x−1) and, as the dashed curve shows, levels off exactly where x·eˣ crosses zero.", skill:"integration-by-parts", difficulty:3, hint:"Use integration by parts with u=x and dv=eˣdx; remember the formula uv−∫v du.", visual:"area-under-curve",
      point:"Integration by parts swaps one integral for another, and it is only worth doing when the one you get back is easier than the one you had.",
      viz:{ kind:"plot", f:x => x * Math.exp(x), g:x => Math.exp(x) * (x - 1), dashG:true, xmin:-3, xmax:1.5, marks:[{ x:0, y:0, label:"x·eˣ = 0" }] },
      why:{"xeˣ+eˣ+C": "minus-sign-is-decoration", "x²eˣ/2+C": "exponential-treated-as-a-constant"},
      how:{ steps:["Choosing u=x makes du a bare dx, so uv minus ∫v du becomes x·eˣ minus <strong>∫eˣdx</strong>.", "That leftover is an integral already known, and it evaluates to eˣ, so the answer is <strong>xeˣ−eˣ+C</strong>.", "It factors as <strong>eˣ(x−1)</strong> and, as the dashed curve shows, levels off exactly where x·eˣ crosses zero."] } },
    { type:"mcq", q:"∫₁² (1/x) dx = ?", options:["-0.6931","0.3010","0.6931"], correct:2,
      explanation:"Area under 1/x accumulates as <strong>ln x</strong>, so the shaded strip measures ln2 minus ln1, and ln1 is zero. What is left is ln2, about <strong>0.6931</strong>, and the identical figure would come back from 2 to 4 or from 10 to 20 because the height of this curve falls at exactly the rate the base widens.", skill:"basic-antiderivatives", difficulty:2, hint:"Antiderivative of 1/x is the natural log ln|x|; evaluate at both bounds and subtract.", visual:"log-curve",
      point:"Doubling the input adds the same area under 1/x wherever the doubling starts, and that fixed amount is ln 2.",
      viz:{ kind:"plot", f:x => 1 / x, xmin:0.3, xmax:3, ymin:0, ymax:3.5, area:{ from:1, to:2 }, marks:[{ x:1, y:1, label:"1" }, { x:2, y:0.5, label:"0.5" }] },
      why:{"-0.6931": "reverses-the-subtraction"},
      how:{ facts:[{ term:"ln x", does:"Accumulates the area", note:"so the shaded strip measures ln2 minus ln1" }, { term:"ln 1", does:"Contributes nothing", note:"leaving ln2 on its own, about <strong>0.6931</strong>" }, { term:"2 to 4", does:"Returns the same figure", note:"as does 10 to 20, since the height falls exactly as fast as the base widens", color:"sage" }] } },
  ],
  2: [
    { type:"mcq", q:"Solution set of x²−4>0:", options:["x<−2 or x>2","−2<x<2","x>2"], correct:0, why:{"−2<x<2": "inside-vs-outside", "x>2": "forgets-the-other-arm"},
      explanation:"x²−4 is (x−2)(x+2), so the curve meets the axis at <strong>−2</strong> and at 2 and nowhere else. Between those crossings one bracket has turned positive while the other has not, which drags the product below zero, leaving only the two outside regions where both brackets agree in sign. Both endpoints are refused because the value there is exactly <strong>0</strong>, which is not more than 0.", skill:"sign-analysis", difficulty:1, hint:"Factor as a difference of squares and think about where the parabola sits above the x-axis.", visual:"numberline",
      point:"An upward parabola is above the axis on both of its outer arms, so a strict > has to answer with two separate pieces rather than one stretch.",
      viz:{ kind:"numberline", xmin:-6, xmax:6, points:[{ x:-2, open:true, label:"−2" }, { x:2, open:true, label:"2" }], intervals:[{ to:-2 }, { from:2 }] },
      how:{ facts:[{ term:"x < −2", does:"Both brackets negative", note:"negative times negative, so the product is positive" }, { term:"−2 < x < 2", does:"The brackets disagree", note:"which drags the product below zero", color:"warm" }, { term:"x > 2", does:"Both brackets positive", note:"positive times positive, so the product is positive" }, { term:"x = ±2", does:"Product is exactly zero", note:"<strong>0</strong> is not more than 0, so both ends are refused" }], formula:"x²−4 = (x−2)(x+2)", caption:"The two brackets whose signs settle every region of the line at once." } },
    { type:"mcq", q:"Smallest integer satisfying x²−5x+6≤0:", options:["3","2","0"], correct:1, why:{"3": "confuses-smallest-largest", "0": "confuses-x-with-y"},
      explanation:"The factors (x−2) and (x−3) disagree in sign only between <strong>2</strong> and 3, so that is the one stretch where their product falls below zero. The ≤ also admits the value 0, which pulls both roots into the set and closes it at each end, giving 2≤x≤3. Its left end is already a whole number, so nothing smaller qualifies and the answer is <strong>2</strong>.", skill:"sign-analysis", difficulty:2, hint:"Factor the quadratic and find the interval between the roots where the product is ≤0.", visual:"numberline",
      point:"A ≤ keeps the roots themselves, so the smallest solution is an endpoint of the interval and not the first number past it.",
      viz:{ kind:"numberline", xmin:0, xmax:6, points:[{ x:2, label:"2" }, { x:3, label:"3" }], intervals:[{ from:2, to:3 }] },
      how:{ steps:["The brackets (x−2) and (x−3) disagree in sign only between <strong>2</strong> and 3, so that is the one stretch where their product falls below zero.", "The ≤ also admits a value of 0, which pulls both roots into the set and closes it at each end as 2≤x≤3.", "Its left end is already a whole number, so nothing smaller qualifies and the answer is <strong>2</strong>."] } },
    { type:"mcq", q:"x²+1<0 has solution:", options:["No real solutions","All real x","x=0"], correct:0, why:{"All real x": "square-plus-positive-can-be-negative", "x=0": "minimum-counts-as-below"},
      explanation:"A square never drops below zero, so x² is at least <strong>0</strong> for every real x and x²+1 is held at 1 or above. The smallest value the expression can take is therefore <strong>1</strong>, reached at x=0, and that is already on the wrong side of the 0 the inequality demands. Nothing lower is available to try, so the set of solutions is empty.", skill:"no-real-solution", difficulty:1, hint:"Think about the smallest possible value x² can ever take.", visual:"numberline",
      point:"The lowest point a curve reaches decides what an inequality can ever achieve, so a minimum above the target closes the question before any solving starts.",
      viz:{ kind:"plot", f:x=>x*x+1, xmin:-3, xmax:3, ymin:-1, ymax:10, marks:[{ x:0, y:1, label:"lowest 1", color:"sand" }] },
      how:{ steps:["A square never drops below zero, so x² is at least <strong>0</strong> for every real x.", "That holds x²+1 at <strong>1</strong> or above, already on the wrong side of the 0 the inequality demands."], note:{ label:"Why there is nothing to try", text:"The smallest value available is reached at x=0 and it still fails, so no x can work." } } },
    { type:"mcq", q:"For x²−9≤0, the largest valid x:", options:["−3","9","3"], correct:2, why:{"−3": "confuses-smallest-largest", "9": "root-is-the-constant"},
      explanation:"Writing x²−9 as (x−3)(x+3) puts the crossings at −3 and <strong>3</strong>, and the curve dips under the axis only between them, where the two brackets carry opposite signs. The ≤ takes that dip together with the crossings at its ends, so the solution is the closed stretch −3≤x≤3. A closed right end is a member of the set, which makes <strong>3</strong> itself the largest x that works.", skill:"sign-analysis", difficulty:2, hint:"Solve x²≤9 by thinking about the interval between the negative and positive square roots.", visual:"numberline",
      point:"Squaring folds the line about zero, so x²≤9 is never just x≤3, it is everything within 3 of the origin on either side.",
      viz:{ kind:"numberline", xmin:-6, xmax:6, points:[{ x:-3, label:"−3" }, { x:3, label:"3" }], intervals:[{ from:-3, to:3 }] },
      how:{ steps:["As (x−3)(x+3), the curve dips under the axis only between the crossings at −3 and <strong>3</strong>, where the brackets carry opposite signs.", "The ≤ takes that dip together with its two ends, so the solution is the closed stretch −3≤x≤3."], note:{ label:"Where the largest lives", text:"A closed end is a member of the set, so <strong>3</strong> itself is the largest x and not the last number before it." } } },
    { type:"mcq", q:"Solution set of (x−1)/(x+2) ≥ 0:", options:["x<−2 or x≥1","−2<x≤1","x≥1"], correct:0, why:{"−2<x≤1": "inside-vs-outside", "x≥1": "forgets-the-other-arm"},
      explanation:"The quotient can only change sign where the top or the bottom passes through zero, which is at <strong>−2</strong> and at 1. Left of −2 both parts are negative and their ratio is positive, between them the parts disagree, and beyond 1 both are positive again, so the two outer regions are the ones that qualify. The ≥ then collects x=<strong>1</strong>, where the quotient is 0, while −2 is refused because the expression has no value there at all.", skill:"rational-inequality", difficulty:1, hint:"Mark the critical points on a number line and test the sign of the quotient in each region.", visual:"numberline",
      point:"A zero of the denominator is a hole rather than an endpoint, so it stays out of the answer even when the inequality is not strict.",
      viz:{ kind:"numberline", xmin:-6, xmax:6, points:[{ x:-2, open:true, label:"−2 undefined" }, { x:1, label:"1" }], intervals:[{ to:-2 }, { from:1 }] },
      how:{ facts:[{ term:"x < −2", does:"Top and bottom negative", note:"their ratio comes out positive" }, { term:"−2 < x < 1", does:"The two disagree", note:"the ratio turns negative", color:"warm" }, { term:"x > 1", does:"Top and bottom positive", note:"the ratio is positive again" }], note:{ label:"The two critical points differ", text:"At x=<strong>1</strong> the quotient is 0, which a ≥ is happy to collect, while at −2 there is no value to collect at all." } } },
    { type:"mcq", q:"Largest integer solution of −x²+x+6>0:", options:["3","-2","2"], correct:2, why:{"3": "strict-inequality-keeps-its-endpoint", "-2": "confuses-smallest-largest"},
      explanation:"The expression is −(x−3)(x+2), so it stands above zero exactly where (x−3)(x+2) stands below zero, and that product is negative only between <strong>−2</strong> and 3. The arms of this parabola point downwards, which is the same fact seen as a shape. A strict > drops x=3, where the value is exactly 0, so the largest whole number left inside the interval is <strong>2</strong>.", skill:"downward-parabola", difficulty:2, hint:"Factor out the negative leading coefficient carefully: it flips which region satisfies the inequality.", visual:"numberline",
      point:"Taking a negative leading coefficient outside the brackets turns the question inside out, so the region that used to be negative becomes the region you want.",
      viz:{ kind:"plot", f:x=>-x*x+x+6, xmin:-4, xmax:5, area:{ from:-2, to:3 }, marks:[{ x:-2, y:0, label:"−2" }, { x:3, y:0, label:"3" }, { x:2, y:4, label:"2", color:"sage" }] },
      how:{ steps:["The expression is −(x−3)(x+2), so it stands above zero exactly where (x−3)(x+2) stands below it.", "That product is negative only between <strong>−2</strong> and 3, which is the same stretch the downward arms mark out on the graph.", "A strict > drops x=3, where the value is 0, so the largest whole number still inside is <strong>2</strong>."] } },
    { type:"mcq", q:"For which values of k is x²+kx+9>0 true for every real x?", options:["−6<k<6","k<−6 or k>6","k=6"], correct:0, why:{"k<−6 or k>6": "delta-condition-reversed", "k=6": "boundary-instead-of-interval"},
      explanation:"An upward parabola can only fail to be positive somewhere by touching or crossing the axis, so x²+kx+9>0 everywhere means no real root and therefore <strong>k²−36<0</strong>. That holds for k strictly between −6 and 6, drawn here as the stretch where the discriminant curve dips under zero. The ends go because at k=6 the expression becomes the perfect square (x+3)², which reaches <strong>0</strong> at x=−3 instead of staying above it.", skill:"discriminant-condition", difficulty:2, hint:"For an upward parabola to stay entirely above the x-axis, its discriminant must be negative.", visual:"numberline", championMove:"Don't solve for roots at all. For 'always positive' or 'always negative' questions, jump straight to the discriminant condition (b²−4ac<0 for a>0) and you're done in one line.",
      point:"Asking a curve to stay strictly above the axis is a statement about roots, which the discriminant settles without a single root ever being found.",
      viz:{ kind:"plot", f:k=>k*k-36, xmin:-9, xmax:9, area:{ from:-6, to:6 }, marks:[{ x:-6, y:0, label:"−6" }, { x:6, y:0, label:"6" }, { x:0, y:-36, label:"Δ=−36", color:"sand" }] },
      how:{ steps:["An upward parabola can only fail to be positive by touching or crossing the axis, so this is asking for no real root at all.", "No real root is exactly a negative discriminant, which here reads <strong>k²−36</strong> and forces k strictly between −6 and 6."], formula:"k² − 36 < 0", caption:"The whole condition, once staying above the axis is traded for having no root.", note:{ label:"Why the ends go", text:"At k=6 the expression is the perfect square (x+3)², which reaches <strong>0</strong> at x=−3 instead of staying above it." } } },
    { type:"mcq", q:"Solution set of x²−6x+4≤0:", options:["3−√5 ≤ x ≤ 3+√5","x≤3−√5 or x≥3+√5","−√5≤x≤√5"], correct:0, why:{"x≤3−√5 or x≥3+√5": "inside-vs-outside", "−√5≤x≤√5": "ignores-linear-term"},
      explanation:"No pair of integers multiplies to 4 and adds to −6, so the roots come from the formula instead and land at <strong>3±√5</strong>, about 0.76 and 5.24 on the line. The leading coefficient is positive, so the curve falls under the axis only between those two crossings and rises outside them. The ≤ keeps the crossings, giving the closed stretch <strong>3−√5 ≤ x ≤ 3+√5</strong>, kept in surd form because rounding would move the endpoints.", skill:"quadratic-formula", difficulty:3, hint:"This doesn't factor nicely. Use the quadratic formula, then think about where the upward parabola dips below zero.", visual:"numberline",
      point:"Roots that refuse to be whole numbers change nothing about the shape of the answer, which is still the stretch that runs from one of them to the other.",
      viz:{ kind:"numberline", xmin:-1, xmax:7, points:[{ x:0.7639320225002102, label:"3−√5" }, { x:5.23606797749979, label:"3+√5" }], intervals:[{ from:0.7639320225002102, to:5.23606797749979 }] },
      how:{ steps:["No pair of integers multiplies to 4 and adds to −6, so the roots come from the formula and land at <strong>3±√5</strong>.", "That is about 0.76 and 5.24 on the line, and a positive leading coefficient puts the curve under the axis only between them.", "The ≤ keeps both crossings, so the answer is the closed stretch <strong>3−√5 ≤ x ≤ 3+√5</strong>."], note:{ label:"Leave the surds alone", text:"Rounding either endpoint would move it, so the answer is written in surd form and stays there." } } },
    { type:"mcq", q:"x²−x−6>0. The roots are x=−2 and x=3. Solution set:", options:["x<−2 or x>3","x>−2 and x<3","−2<x<3"], correct:0, why:{"x>−2 and x<3": "inside-vs-outside", "−2<x<3": "inside-vs-outside"},
      explanation:"The brackets (x+2) and (x−3) disagree in sign only between <strong>−2</strong> and 3, which is the one region where their product is negative and the curve sits under the axis. Everywhere outside it the brackets agree and the product is positive, so a strict > collects those two outer regions and refuses both roots, where the value is exactly <strong>0</strong>. The answer is two rays pointing in opposite directions, not one interval.", skill:"quadratic-inequality-basic", difficulty:1, hint:"An upward-opening parabola is positive outside its roots.", visual:"numberline",
      point:"Two roots cut the line into three regions and a sign can only flip as you cross one, so one look at the shape settles all three at once.",
      viz:{ kind:"numberline", xmin:-6, xmax:6, points:[{ x:-2, open:true, label:"−2" }, { x:3, open:true, label:"3" }], intervals:[{ to:-2 }, { from:3 }] },
      how:{ steps:["The brackets (x+2) and (x−3) disagree in sign only between <strong>−2</strong> and 3, so that is the one region sitting under the axis.", "Everywhere outside it the brackets agree and the product is positive, which is where a strict > has to look.", "Both roots are refused because the value there is exactly <strong>0</strong>, leaving two rays pointing opposite ways rather than one interval."] } },
    { type:"mcq", q:"x²−5x+6<0. Roots x=2, x=3. Solution:", options:["2<x<3","x<2 or x>3","x<2 and x>3"], correct:0, why:{"x<2 or x>3": "inside-vs-outside", "x<2 and x>3": "and-instead-of-or"},
      explanation:"Past <strong>2</strong> the first bracket has turned positive while the second stays negative until <strong>3</strong>, and a product of unlike signs is negative, so the curve is under the axis across that whole stretch and nowhere else. Its lowest point, at 2.5, is only 0.25 below the axis, which is why the dip is narrow rather than deep. The inequality is strict, so the roots stay out and the solution is the open interval 2<x<3.", skill:"quadratic-inequality-basic", difficulty:1, hint:"An upward-opening parabola is negative between its roots.", visual:"numberline",
      point:"An upward parabola dips below the axis exactly once, so a strict < can only ever answer with the single open stretch between the roots.",
      viz:{ kind:"plot", f:x=>x*x-5*x+6, xmin:0, xmax:5, area:{ from:2, to:3 }, marks:[{ x:2, y:0, label:"2" }, { x:3, y:0, label:"3" }, { x:2.5, y:-0.25, label:"lowest", color:"sand" }] },
      how:{ steps:["Past <strong>2</strong> the first bracket has turned positive while the second stays negative until 3, and unlike signs multiply to something negative.", "So the curve is under the axis across that whole stretch and nowhere else, and the strict < keeps the roots out, giving 2<x<3."], note:{ label:"Read the depth of the dip", text:"Its lowest point, at 2.5, is only <strong>0.25</strong> below the axis, which is why the dip is narrow rather than deep." } } },
    { type:"mcq", q:"Discriminant Δ<0 and leading coefficient>0. Then x²+bx+c:", options:["Always positive: no real roots","Always negative","Zero at one point"], correct:0, why:{"Always negative": "ignores-sign-of-a", "Zero at one point": "delta-zero-vs-negative"},
      explanation:"A sign change requires passing through zero, and Δ<0 says the curve never reaches the axis, so whatever sign the expression has at one value of x it keeps at every other. A positive leading coefficient sends both arms upwards, which makes that permanent sign positive and puts the vertex at the smallest value ever taken. The drawn case x²+2x+5 has discriminant <strong>−16</strong> and bottoms out at <strong>4</strong>, comfortably clear of the axis.", skill:"quadratic-inequality-discriminant", difficulty:2, hint:"No real roots plus an upward-opening parabola means the graph never dips to or below the x-axis.", visual:"numberline",
      point:"With no real roots there is no place where the sign can change, and which way the arms point then fixes that one sign for the whole line.",
      viz:{ kind:"plot", f:x=>x*x+2*x+5, xmin:-5, xmax:3, ymin:-2, marks:[{ x:-1, y:4, label:"lowest 4", color:"sand" }] },
      how:{ facts:[{ term:"Δ < 0", does:"Removes every crossing", note:"with no zero to pass through, the sign can never change" }, { term:"a > 0", does:"Points both arms up", note:"so the one permanent sign is a positive one" }, { term:"the vertex", does:"Marks the smallest value", note:"and even that still sits above the axis", color:"sage" }], note:{ label:"The case drawn here", text:"x²+2x+5 has discriminant <strong>−16</strong> and bottoms out at <strong>4</strong>, comfortably clear of the axis." } } },
    { type:"mcq", q:"(x−1)/(x+2)>0. Critical points x=1 (numerator) and x=−2 (denominator, excluded). Which region?", options:["x<−2 or x>1","x>1 only","−2<x<1"], correct:0, why:{"x>1 only": "forgets-the-other-arm", "−2<x<1": "inside-vs-outside"},
      explanation:"Crossing <strong>−2</strong> flips the denominator and crossing 1 flips the numerator, so those two places are the only points at which the quotient can change sign. A single test in each region settles all three: at x=−3 the ratio is 4, at x=0 it is <strong>−0.5</strong>, and at x=2 it is back to a quarter. The strict > keeps the two positive outer regions and drops both critical points, one because the quotient is zero there and the other because it is undefined.", skill:"rational-inequality", difficulty:3, hint:"Build a sign chart around the critical points x=−2 and x=1, remembering the denominator can't be zero.", visual:"numberline",
      point:"One test value per region is enough, because nothing between two critical points can flip a sign.",
      viz:{ kind:"plot", f:x=>(x-1)/(x+2), xmin:-7, xmax:5, ymin:-4, ymax:4, vlines:[-2], marks:[{ x:1, y:0, label:"1", open:true }, { x:0, y:-0.5, label:"negative here", color:"sage" }] },
      how:{ steps:["Crossing −2 flips the denominator and crossing 1 flips the numerator, so those two places are the only ones where the quotient can change sign.", "One test in each region settles all three: 4 at x=−3, <strong>−0.5</strong> at x=0, and a quarter at x=2.", "The strict > keeps the two positive outer regions and drops both critical points, one for being zero and one for being undefined."] } },
    { type:"mcq", q:"x²+4>0 for:", options:["All real x","x>0 only","x≠0"], correct:0, why:{"x>0 only": "confuses-x-with-y", "x≠0": "minimum-counts-as-below"},
      explanation:"The discriminant is 0−16, that is <strong>−16</strong>, so x²+4 never reaches the axis and so never changes sign, and the positive leading coefficient makes that unbroken sign a positive one. Its smallest value is <strong>4</strong>, taken at x=0, which is the value most often wrongly excluded: 0²+4 is 4, and 4 is above zero like every other output. So every real x belongs, and the shaded line has no gaps in it.", skill:"quadratic-inequality-discriminant", difficulty:1, hint:"Check the discriminant: if it's negative with a positive leading coefficient, the expression never touches zero.", visual:"numberline",
      point:"When a curve clears the axis everywhere, the solution set is the whole line rather than the whole line with a few values carved out of it.",
      viz:{ kind:"numberline", xmin:-6, xmax:6, intervals:[{  }] },
      how:{ steps:["The discriminant is 0−16, that is <strong>−16</strong>, so x²+4 never reaches the axis and so never changes sign.", "A positive leading coefficient makes that unbroken sign a positive one, so every real x belongs and the shaded line has no gaps."], note:{ label:"The value people carve out", text:"At x=0 the expression is <strong>4</strong>, and 4 is above zero like every other output, so 0 stays in." } } },
    { type:"mcq", q:"x²−2x−3<0. The smaller root is x=−1, larger is x=3. Length of solution interval:", options:["2","4","3"], correct:1, why:{"2": "minus-sign-is-decoration", "3": "length-from-one-endpoint"},
      explanation:"The parabola opens upward, so it lies under the axis only between the roots and the solution is the stretch from <strong>−1</strong> to 3. Its length is the right end minus the left, 3−(−1), and the two minus signs turn that into an addition worth <strong>4</strong>. Whether the ends are included makes no difference to the measurement, since a single point has no width.", skill:"quadratic-inequality-basic", difficulty:2, hint:"Length of the interval is the larger root minus the smaller root; watch the signs.", visual:"numberline",
      point:"A length on the line is always the right end minus the left, and a left end that is negative makes that subtraction lengthen the interval rather than shorten it.",
      viz:{ kind:"numberline", xmin:-6, xmax:6, points:[{ x:-1, open:true, label:"−1" }, { x:3, open:true, label:"3" }], intervals:[{ from:-1, to:3 }] },
      how:{ steps:["The parabola opens upward, so it dips under the axis only between the roots, from <strong>−1</strong> to 3.", "Length is the right end minus the left, 3−(−1), and the two minus signs make that an addition worth <strong>4</strong>."] } },
    { type:"mcq", q:"Which inequality has no solution?", options:["x²+1<0","x²−1<0","x²>0"], correct:0,
      explanation:"x² is never negative, so x²+1 is pinned at <strong>1</strong> or above and can never be under zero, which leaves that one inequality with nothing at all to satisfy it. The other two are satisfied somewhere: the dashed curve x²−1 dips under the axis for every x between −1 and 1, and x²>0 holds everywhere except the single point <strong>0</strong>. Having no solution is therefore a property of the range of the expression, not of the difficulty of the algebra.", skill:"quadratic-inequality-discriminant", difficulty:1, hint:"Think about which expression can never be negative, no matter what x is.", visual:"numberline",
      point:"Comparing candidates by their lowest point is quicker than solving any of them, since an inequality fails outright only when the entire range sits on the wrong side.",
      viz:{ kind:"plot", f:x=>x*x+1, g:x=>x*x-1, dashG:true, xmin:-3, xmax:3, ymin:-2, ymax:10, marks:[{ x:0, y:1, label:"lowest 1", color:"sand" }] },
      why:{"x²−1<0": "delta-condition-reversed"},
      how:{ facts:[{ term:"x²+1 < 0", does:"Cannot reach the target", note:"x² is never negative, so the value is pinned at <strong>1</strong> or above", color:"warm" }, { term:"x²−1 < 0", does:"Dips under the axis", note:"true for every x between −1 and 1" }, { term:"x² > 0", does:"Holds almost everywhere", note:"every real x except the single point <strong>0</strong>" }] } },
    { type:"mcq", q:"x²−6x+9≤0. Note: x²−6x+9=(x−3)². Solution:", options:["x=3 only","x≤3","All real x"], correct:0, why:{"x≤3": "square-read-as-linear", "All real x": "nonneg-confused-with-nonpos"},
      explanation:"The expression is the square (x−<strong>3</strong>)², and a square is never negative, so the strict part of ≤ can never be met by any x. That leaves only the equality, which needs (x−3)²=0 and therefore x−3=0. The whole solution set is the single value <strong>3</strong>, and the curve says the same thing by grazing the axis at that one point and rising on both sides of it.", skill:"quadratic-inequality-double-root", difficulty:2, hint:"Recognize this as a perfect square: a square is never negative, so think about when it can equal zero.", visual:"numberline",
      point:"A repeated root is the one place a parabola touches the axis without going through it, so a below-or-equal set collapses from an interval to a single number.",
      viz:{ kind:"plot", f:x=>(x-3)*(x-3), xmin:0, xmax:6, ymin:-1, marks:[{ x:3, y:0, label:"3" }] },
      how:{ steps:["The expression is the perfect square <strong>(x−3)²</strong>, and a square is never negative, so the strict part of ≤ can never be met.", "That leaves only the equality, which needs (x−3)²=0 and therefore x−3=0.", "The whole solution set is the single value <strong>3</strong>, where the curve grazes the axis and rises on both sides of it."] } },
  ],
  3: [
    { type:"mcq", q:"Solve x+y=5, x−y=1. Find x:", options:["6","2","3"], correct:2,
      explanation:"The two equations describe a falling line y = 5 − x and a rising line y = x − 1, so there is one place where both hold at once. Adding the equations removes y entirely and leaves 2x = <strong>6</strong>, which fixes that crossing at x = 3, and x + y = 5 then leaves y no choice but 2.", skill:"elimination", difficulty:1, hint:"Add the two equations directly: the y terms will cancel out.", visual:"intersecting-lines",
      point:"Two lines with different gradients meet at exactly one point, and naming that point is the whole job of a pair of simultaneous equations.",
      viz:{ kind:"plot", f:x=>5-x, g:x=>x-1, xmin:-1, xmax:7, marks:[{ x:3, y:2, label:"(3, 2)" }] },
      why:{"2": "answers-the-other-quantity", "6": "stops-before-last-step"},
      how:{ facts:[{ term:"x + y = 5", does:"Falls as x grows", note:"the line y = 5 − x" }, { term:"x − y = 1", does:"Rises as x grows", note:"the line y = x − 1" }], steps:["Adding the two equations removes y entirely and leaves 2x = <strong>6</strong>.", "That fixes the crossing at x = 3, and x + y = 5 then leaves y no choice but <strong>2</strong>."] } },
    { type:"mcq", q:"2x+y=7, x−y=2 has solution:", options:["x=3,y=1","x=1,y=5","x=2,y=3"], correct:0,
      explanation:"Adding 2x + y = 7 to x − y = 2 cancels y and leaves 3x = <strong>9</strong>, so x = 3, and x − y = 2 then pins y at 1. The rising line y = x − 2 and the falling line y = 7 − 2x cross nowhere else, which is why no other pair can satisfy both.", skill:"elimination", difficulty:1, hint:"Add the equations to eliminate y, then back-substitute to find y.", visual:"intersecting-lines",
      point:"A candidate is the solution only if it satisfies both equations, so a pair that fits one and fails the other is simply wrong rather than close.",
      viz:{ kind:"plot", f:x=>7-2*x, g:x=>x-2, xmin:-1, xmax:6, marks:[{ x:3, y:1, label:"(3, 1)" }] },
      why:{"x=1,y=5": "satisfies-one-equation", "x=2,y=3": "satisfies-one-equation"},
      how:{ steps:["The y terms are already opposite, so adding the two equations cancels y and leaves 3x=<strong>9</strong>.", "That fixes x=3, and x−y=2 then pins y at <strong>1</strong> with nothing left to choose."] } },
    { type:"mcq", q:"3x−2y=4, x+2y=8. Find x:", options:["12","2.5","3"], correct:2,
      explanation:"The y terms are −2y and +2y, so adding the two equations wipes them out and leaves 4x = <strong>12</strong>, fixing x at 3. Feeding 3 back into x + 2y = 8 gives 2y = 5, so the lines y = (3x − 4)/2 and y = (8 − x)/2 meet at the single point (3, 2.5).", skill:"elimination", difficulty:2, hint:"Add the two equations so the y terms cancel, then solve for x.", visual:"intersecting-lines",
      point:"Elimination never needs matching coefficients, only opposite ones, and a −2y sitting opposite a +2y is already the pair that cancels.",
      viz:{ kind:"plot", f:x=>(3*x-4)/2, g:x=>(8-x)/2, xmin:-1, xmax:7, marks:[{ x:3, y:2.5, label:"(3, 2.5)" }] },
      why:{"12": "stops-before-last-step", "2.5": "answers-the-other-quantity"},
      how:{ steps:["The y terms are −2y and +2y, so adding the two equations wipes them out and leaves 4x = <strong>12</strong>.", "That fixes x at <strong>3</strong>, and feeding it back into x + 2y = 8 gives 2y = 5.", "The lines y = (3x − 4)/2 and y = (8 − x)/2 therefore meet at the single point <strong>(3, 2.5)</strong>."] } },
    { type:"mcq", q:"A system with two parallel, non-coincident lines has:", options:["No solutions","One solution","Infinite solutions"], correct:0,
      explanation:"Equal gradients keep a constant gap, so y = 2x + 1 stays exactly <strong>4</strong> above y = 2x − 3 however far either one runs. Nothing ever closes that gap, so no pair (x, y) lies on both lines, and elimination collapses the system to 0 = 4, a falsehood rather than a value for x.", skill:"system-classification", difficulty:2, hint:"Think about whether two parallel lines that never touch can share any point.", visual:"intersecting-lines",
      point:"Parallel lines are not a system that has gone wrong, they are a system whose two demands are consistent with each other only by never being met together.",
      viz:{ kind:"plot", f:x=>2*x+1, g:x=>2*x-3, xmin:-4, xmax:4 },
      why:{"One solution": "two-equations-always-cross", "Infinite solutions": "left-side-is-the-equation"},
      how:{ facts:[{ term:"Equal gradients", does:"Hold the gap open", note:"y = 2x + 1 stays exactly <strong>4</strong> above y = 2x − 3, however far either runs" }, { term:"No shared point", does:"Leaves nothing to find", note:"no pair (x, y) lies on both lines" }, { term:"Elimination", does:"Collapses to 0 = 4", note:"a falsehood rather than a value for x", color:"warm" }] } },
    { type:"mcq", q:"y=2x−1 and 3x+y=9 has solution:", options:["x=2,y=3","x=3,y=2","x=1,y=1"], correct:0,
      explanation:"y is already written as 2x − 1, so the second equation may carry that expression in y's place and becomes 3x + (2x − 1) = 9, or 5x = <strong>10</strong>. That gives x = 2, and y = 2x − 1 lifts it to y = 3, which is exactly the height of the falling line y = 9 − 3x at x = 2.", skill:"substitution", difficulty:1, hint:"Substitute the expression for y directly into the second equation.", visual:"intersecting-lines",
      point:"Once a variable stands alone on one side, the expression facing it is licensed to travel wherever that variable appears, which is all substitution ever is.",
      viz:{ kind:"plot", f:x=>2*x-1, g:x=>9-3*x, xmin:-1, xmax:5, marks:[{ x:2, y:3, label:"(2, 3)" }] },
      why:{"x=3,y=2": "slots-dont-matter", "x=1,y=1": "satisfies-one-equation"},
      how:{ steps:["y is already written as 2x−1, so it can travel into the second equation in y's place: 3x+(2x−1)=9, or 5x=<strong>10</strong>.", "That gives x=2, and y=2x−1 lifts it to y=<strong>3</strong>, the height of 9−3x at the same x."] } },
    { type:"mcq", q:"A theater sells adult tickets for $8 and child tickets for $5. If 120 tickets were sold for a total of $780, how many adult tickets were sold?", options:["70","50","60"], correct:2, why:{"70": "picks-the-other-unknown", "50": "splits-the-total-evenly"},
      explanation:"The count of 120 tickets fixes the line a + c = 120 and the takings of 780 dollars fix the line 8a + 5c = 780, so the sale is the one point lying on both. Had all 120 been child tickets the takings would have been 600 dollars, and every adult ticket sold instead adds <strong>3</strong> dollars, so closing the 180 dollar shortfall takes 60 adult tickets.", skill:"word-problems", difficulty:2, hint:"Set up two equations (one for the ticket count, one for total revenue), then substitute.", visual:"intersecting-lines",
      point:"Two unknowns need two independent facts, and a worded problem is only awkward until you notice it has quietly handed you exactly two.",
      viz:{ kind:"plot", f:a=>120-a, g:a=>(780-8*a)/5, xmin:30, xmax:90, ymin:0, ymax:120, marks:[{ x:60, y:60, label:"60 adult, 60 child" }] },
      how:{ facts:[{ term:"120 tickets", does:"Fixes the count line", note:"a + c = 120" }, { term:"780 dollars", does:"Fixes the takings line", note:"8a + 5c = 780" }], steps:["All 120 sold as child tickets would take 600 dollars, leaving a shortfall of <strong>180</strong>.", "Every adult ticket sold instead adds <strong>3</strong> dollars, so closing that gap takes 60 adult tickets."] } },
    { type:"mcq", q:"How many solutions does the system y=x², y=x+2 have?", options:["0","1","2"], correct:2,
      explanation:"Both graphs hand back a y for the same x, so they can only meet where x² = x + 2, that is where x² − x − 2 vanishes. That quadratic has discriminant <strong>9</strong>, comfortably positive, so it carries two distinct real roots and the parabola cuts the line once at (−1, 1) and again at (2, 4).", skill:"nonlinear-systems", difficulty:2, hint:"Set the two expressions for y equal and count how many real solutions the resulting equation has.", visual:"parabola", championMove:"You don't have to solve the quadratic fully to count solutions: just check its discriminant. Rewriting as x²−x−2=0 gives b²−4ac=(−1)²−4(1)(−2)=1+8=9, which is positive, so there must be exactly two real solutions.",
      point:"Counting where two graphs meet is the same as counting the real roots of their difference, which is why a discriminant can answer a question about a picture.",
      viz:{ kind:"plot", f:x=>x*x, g:x=>x+2, xmin:-3, xmax:3, marks:[{ x:-1, y:1, label:"(−1, 1)" }, { x:2, y:4, label:"(2, 4)" }] },
      why:{"0": "two-formulas-cannot-agree", "1": "two-equations-always-cross"},
      how:{ formula:"x² − x − 2 = 0", caption:"What x must satisfy for the parabola and the line to agree.", steps:["Its discriminant is <strong>9</strong>, comfortably positive, so there are two distinct real roots.", "The parabola therefore cuts the line twice, at <strong>(−1, 1)</strong> and again at (2, 4)."] } },
    { type:"mcq", q:"Solve x+y+z=6, x−y+z=2, x+y−z=0. Find x:", options:["2","3","1"], correct:2,
      explanation:"Adding the first two equations cancels y and leaves x + z = 4, while subtracting the third from the first cancels x and y together and leaves z = <strong>3</strong>. Those two survivors are ordinary lines once y is gone, crossing at a single point, and with z held at 3 the relation x + z = 4 can only give x = 1.", skill:"three-variable-systems", difficulty:3, hint:"Add or subtract pairs of equations to eliminate two variables at a time.", visual:"intersecting-lines",
      point:"A third unknown calls for no new method, only one more pairing, since the sum or difference of two true equations is another true equation carrying fewer letters.",
      viz:{ kind:"plot", f:x=>4-x, g:x=>3, xmin:-2, xmax:5, marks:[{ x:1, y:3, label:"x=1, z=3" }] },
      why:{"2": "answers-the-other-quantity", "3": "answers-the-other-quantity"},
      how:{ steps:["Adding the first two equations cancels y and leaves x + z = <strong>4</strong>.", "Subtracting the third from the first cancels x and y together and leaves z = <strong>3</strong>.", "Those two survivors are ordinary lines once y has gone, so they cross at a single point.", "Holding z at 3 leaves x + z = 4 no room, so x is <strong>1</strong>."] } },
    // Added so a short bank stops recycling itself.
    { type:"mcq", q:"For 3x+5y=11 and 2x+4y=8, the determinant ad−bc is:", options:["2", "7", "22", "−2"], correct:0, point:"The determinant is built from the coefficients alone, which is how one number can judge a system before anybody has solved it.", explanation:"Reading across the top row and then the bottom gives a=3, b=5, c=2 and d=4, so the two diagonal products are 3×4=12 and 5×2=10 and the determinant is their difference, <strong>2</strong>. Being other than zero it says the two rows pull in different directions, and the drawing agrees, since the lines cross once and only at (2, 1).", hint:"Take the four coefficients in reading order and write both diagonal products down before you combine them.", skill:"system-classification", difficulty:1, visual:"intersecting-lines", viz:{ kind:"plot", f:x=>(11-3*x)/5, g:x=>(8-2*x)/4, xmin:-1, xmax:5, marks:[{ x:2, y:1, label:"(2, 1)" }] },
      why:{"−2": "slots-dont-matter"},
      how:{ facts:[{ term:"a × d", does:"Makes 12", note:"3 × 4, down the leading diagonal" }, { term:"b × c", does:"Makes 10", note:"5 × 2, down the other" }, { term:"ad − bc", does:"Takes the difference", note:"<strong>2</strong>, and not zero", color:"sage" }], note:{ label:"What a non-zero reading buys", text:"It says the two rows pull in different directions, and the drawing agrees, since the lines cross once and only at (2, 1)." } } },
    { type:"mcq", q:"x+3y=5 and 2x+6y=10 has:", options:["Infinitely many solutions", "No solutions", "Exactly one solution", "Exactly two solutions"], correct:0, point:"Proportional left sides fix only the gradient, so it is the right sides that decide between no solution at all and an endless supply of them.", explanation:"The second equation is the first multiplied through by <strong>2</strong>, right side as well as left, so it asks for nothing the first had not already asked for. One line has been written down twice rather than two lines crossing, every point on it satisfies both, and elimination ends at 0 = 0 instead of at a value for x.", hint:"Multiply the first equation by 2 and compare every term, the right-hand side included.", skill:"system-classification", difficulty:2, visual:"intersecting-lines", viz:{ kind:"plot", f:x=>(5-x)/3, g:x=>(10-2*x)/6, xmin:-1, xmax:7 },
      why:{"No solutions": "two-formulas-cannot-agree", "Exactly one solution": "two-equations-always-cross"},
      how:{ steps:["The second equation is the first multiplied through by <strong>2</strong>, right side as well as left.", "It asks for nothing the first had not already asked for, so one line has been written twice rather than two lines crossing."], note:{ label:"Where elimination stops", text:"Every point on that line satisfies both equations, and elimination ends at 0 = 0 instead of at a value for x." } } },
    { type:"mcq", q:"In 4x+3y=18 and 3x+2y=13 nothing cancels as written. Find x:", options:["3", "5", "−5", "2"], correct:0, point:"Elimination does not need a system that already cancels, only coefficients you are willing to scale a whole equation to match.", explanation:"Doubling the first equation and tripling the second turns both y terms into 6y, so subtracting one from the other leaves x alone against 39 − 36 and fixes x at <strong>3</strong>. Feeding that back into 4x + 3y = 18 leaves 3y = 6, so the two lines meet once, at (3, 2), and nowhere else.", hint:"Find the smallest number both y coefficients divide into, and scale each equation whole to reach it.", skill:"elimination", difficulty:2, visual:"intersecting-lines", viz:{ kind:"plot", f:x=>(18-4*x)/3, g:x=>(13-3*x)/2, xmin:-1, xmax:6, marks:[{ x:3, y:2, label:"(3, 2)" }] },
      why:{"2": "answers-the-other-quantity", "5": "left-side-is-the-equation", "−5": "left-side-is-the-equation"},
      how:{ steps:["Doubling the first equation and tripling the second turns both y terms into <strong>6y</strong>.", "Subtracting one from the other leaves x alone against 39 − 36, which fixes x at <strong>3</strong>.", "Feeding that back into 4x + 3y = 18 leaves 3y = 6, so the lines meet once, at <strong>(3, 2)</strong>."] } },
    { type:"mcq", q:"Written as Ax=b, the system 3x+2y=12, x−4y=−10 has coefficient matrix A:", options:["rows [3, 2] and [1, −4]", "rows [3, 1] and [2, −4]", "rows [2, 3] and [−4, 1]", "rows [3, 2, 12] and [1, −4, −10]"], correct:0, point:"The coefficient matrix keeps a system's shape and throws its right-hand side away, which is why one matrix stands for every system sharing those coefficients.", explanation:"Each equation gives one row in reading order, so the top row holds the first equation's coefficients, 3 and <strong>2</strong>, and the row beneath holds 1 and −4. The constants 12 and −10 belong to b rather than to A, and reading the coefficients down the columns instead would describe a different machine altogether.", hint:"Take one equation at a time and read its coefficients left to right, then decide separately where the constants live.", skill:"elimination", difficulty:1, visual:"intersecting-lines", viz:{ kind:"plot", f:x=>(12-3*x)/2, g:x=>(x+10)/4, xmin:-2, xmax:6, marks:[{ x:2, y:3, label:"(2, 3)" }] },
      why:{"rows [3, 1] and [2, −4]": "slots-dont-matter", "rows [2, 3] and [−4, 1]": "slots-dont-matter"},
      how:{ facts:[{ term:"Row one", does:"Reads the first equation", note:"the entries <strong>3</strong> and 2" }, { term:"Row two", does:"Reads the second equation", note:"the entries 1 and −4" }, { term:"12 and −10", does:"Never enter A", note:"those constants belong to b", color:"warm" }], note:{ label:"Why reading downwards fails", text:"Taking the coefficients down the columns instead of across would describe a different machine altogether." } } },
    { type:"mcq", q:"Solve x+y=4, y+z=7, x+z=9. Find z:", options:["6", "16", "5", "3"], correct:0, point:"When every equation carries two of three unknowns, adding the lot is faster than chasing them one at a time, provided you notice what that total actually counts.", explanation:"Adding all three equations gives 2x + 2y + 2z = 20, and since each unknown has been counted twice the real total x + y + z is <strong>10</strong>. Taking x + y = 4 away from that leaves z = 6 outright, and the same subtraction against the other two pairs hands back x = 3 and y = 1.", hint:"Add all three equations together, then count how many times each letter turns up in the result.", skill:"three-variable-systems", difficulty:3, visual:"intersecting-lines", viz:{ kind:"plot", f:x=>x+3, g:x=>9-x, xmin:-1, xmax:9, marks:[{ x:3, y:6, label:"x=3, z=6" }] },
      why:{"3": "answers-the-other-quantity", "16": "stops-before-last-step"},
      how:{ steps:["Adding all three equations gives 2x + 2y + 2z = <strong>20</strong>.", "Each unknown has been counted twice, so the real total x + y + z is <strong>10</strong>.", "Taking x + y = 4 away from that leaves z = <strong>6</strong>, and the same subtraction against the other pairs hands back x = 3 and y = 1."] } },
    { type:"mcq", q:"A stall's supply is q=2p−4 and its demand is q=20−2p, with p the price in pounds. At what price does the market clear?", options:["£6", "£8", "£10", "There is no clearing price"], correct:0, point:"A market clears where two different rules for the same quantity agree, so an equilibrium is an intersection wearing an economic name.", explanation:"Both rules hand back a quantity for a given price, so they can only agree where 2p − 4 = 20 − 2p, and carrying the −2p across turns that into 4p = <strong>24</strong>. The price settles at 6 pounds, and the 8 units both rules then return is the quantity traded rather than the price the question asked for.", hint:"Both rules already give q on their own, so set their right-hand sides against each other and gather the p terms on one side.", skill:"word-problems", difficulty:3, visual:"intersecting-lines", viz:{ kind:"plot", f:p=>2*p-4, g:p=>20-2*p, xmin:0, xmax:12, ymin:-6, ymax:22, marks:[{ x:6, y:8, label:"£6, 8 units" }] },
      why:{"£8": "answers-the-other-quantity", "There is no clearing price": "two-formulas-cannot-agree"},
      how:{ steps:["Setting the two rules against each other gives 2p − 4 = 20 − 2p, and carrying the −2p across makes it 4p = <strong>24</strong>.", "The price therefore settles at <strong>6</strong> pounds."], note:{ label:"The 8 is the quantity", text:"Both rules return 8 units at that price, which is what gets traded rather than the price the question asked for." } } },
    { type:"mcq", q:"Solve xy=12, x+y=7. Which pair works?", options:["3 and 4", "2 and 6", "5 and 2", "−3 and −4"], correct:0, point:"A pair counts as a solution only by answering both equations at once, so a candidate that fits the product and misses the sum has been guessed rather than found.", explanation:"Writing y = 7 − x and putting it into xy = 12 gives x(7 − x) = 12, so x² − 7x + 12 = 0 and the numbers wanted must multiply to 12 while adding to <strong>7</strong>. Only 3 and 4 manage both, which is why the curve meets the line exactly twice, at (3, 4) and again at (4, 3).", hint:"Use the linear equation to write one letter in terms of the other, then carry that expression into the product.", skill:"nonlinear-systems", difficulty:3, visual:"intersecting-lines", viz:{ kind:"plot", f:x=>12/x, g:x=>7-x, xmin:0.5, xmax:8, ymin:0, ymax:14, marks:[{ x:3, y:4, label:"(3, 4)" }, { x:4, y:3, label:"(4, 3)" }] },
      why:{"2 and 6": "satisfies-one-equation", "5 and 2": "satisfies-one-equation", "−3 and −4": "satisfies-one-equation"},
      how:{ formula:"x² − 7x + 12 = 0", caption:"What x must satisfy once y = 7 − x is carried into xy = 12.", steps:["The two numbers must multiply to 12 while adding to <strong>7</strong>, and only 3 and 4 manage both.", "That is why the curve meets the line exactly twice, at <strong>(3, 4)</strong> and again at (4, 3)."] } },
    { type:"mcq", q:"Multiplying 2x+5y=9 through by 3 gives:", options:["6x+15y=27", "6x+15y=9", "6x+5y=27", "5x+8y=12"], correct:0, point:"Scaling an equation does not move its line, which is what makes the move safe and what makes leaving a single term behind fatal.", explanation:"Multiplying by 3 means multiplying every term by 3, so 2x becomes 6x, 5y becomes 15y and the 9 on the right becomes <strong>27</strong>. Nothing is being claimed that was not true already, and the picture shows why: 6x + 15y = 27 lies exactly on top of 2x + 5y = 9, sharing every point on it including (2, 1).", hint:"Count the terms in the equation, the right-hand side among them, and check that each one has felt the 3.", skill:"elimination", difficulty:1, visual:"intersecting-lines", viz:{ kind:"plot", f:x=>(9-2*x)/5, g:x=>(27-6*x)/15, xmin:-2, xmax:6, marks:[{ x:2, y:1, label:"(2, 1) on both" }] },
      why:{"6x+15y=9": "left-side-is-the-equation"},
      how:{ facts:[{ term:"2x", does:"Triples to 6x", note:"the x coefficient" }, { term:"5y", does:"Triples to 15y", note:"the y coefficient" }, { term:"9", does:"Triples to <strong>27</strong>", note:"the constant on the right", color:"warm" }], note:{ label:"Where the new line sits", text:"6x + 15y = 27 lies exactly on top of 2x + 5y = 9, sharing every point on it including (2, 1)." } } },
  ],
  4: [
    { type:"mcq", q:"Degree of polynomial 3x⁴−2x²+x−7:", options:["2","7","4"], correct:2,
      explanation:"Every term after 3x⁴ carries a lower power, so once x grows at all the x⁴ term outruns the others and sets the shape by itself. That makes the degree <strong>4</strong>, which is why the curve leaves upwards at both ends and is allowed at most four crossings of the axis, here spending only two of them.", skill:"degree-identification", difficulty:1, hint:"The degree is the highest exponent of x that has a nonzero coefficient; scan all the terms.", visual:"wavy-curve",
      point:"The degree is fixed by a single term, so the rest of the polynomial can be as long as it likes without changing it.",
      viz:{ kind:"plot", f:x=>3*x**4-2*x*x+x-7, xmin:-2, xmax:2, marks:[{ x:-1.4291161514936386, y:0, label:"−1.43" }, { x:1.3224336840998796, y:0, label:"1.32" }] },
      why:{"2": "degree-from-any-number", "7": "degree-from-any-number"},
      how:{ steps:["Every term after 3x⁴ carries a lower power, so once x grows at all the x⁴ term outruns the others and sets the shape by itself.", "That leaves the degree at <strong>4</strong>, an even one, which is why the curve leaves upwards at both ends."], note:{ label:"How many crossings that allows", text:"Degree 4 permits at most four meetings with the axis, and this curve spends only two of them." } } },
    { type:"mcq", q:"(x³−1)÷(x−1) equals:", options:["x²+x+1","x²−x+1","x²+1"], correct:0,
      explanation:"x³−1 is zero at x=1, so (x−1) goes into it with nothing left over, and the difference of cubes identity names the partner factor as <strong>x²+x+1</strong>. The quotient therefore sits exactly on that parabola at every x except 1, where the original fraction was never defined and the curve keeps a hole.", skill:"polynomial-division", difficulty:2, hint:"Recognize this as a difference of cubes and use the standard factoring identity.", visual:"wavy-curve",
      point:"A division that comes out exactly is a factorisation read backwards.",
      viz:{ kind:"plot", f:x=>(x**3-1)/(x-1), g:x=>x*x+x+1, dashG:true, xmin:-3, xmax:3, marks:[{ x:1, y:3, label:"hole", open:true }] },
      why:{"x²+1": "divides-term-by-term"},
      how:{ steps:["x³−1 is zero at x=1, so (x−1) goes into it with nothing left over.", "The partner factor <strong>x²+x+1</strong> is what the division hands back, and the quotient sits on that parabola at every x except 1, where the original fraction keeps a hole."], formula:"x³ − 1 = (x − 1)(x² + x + 1)", caption:"The difference of cubes, which names the quotient before any dividing starts." } },
    { type:"mcq", q:"Value of x³+2x²−x−2 at x=1:", options:["1","4","0"], correct:2,
      explanation:"At x=1 the four terms are 1, 2, −1 and −2, which cancel in pairs and leave <strong>0</strong>. A value of zero is the curve meeting the axis, so (x−1) divides the cubic, and the same test at −1 and −2 turns up the other two roots and accounts for the whole of it.", skill:"factor-theorem", difficulty:2, hint:"Just substitute x=1 into every term and simplify.", visual:"wavy-curve",
      point:"Putting a number into a polynomial and testing whether it is a factor are the same act, not two.",
      viz:{ kind:"plot", f:x=>x**3+2*x*x-x-2, xmin:-3, xmax:2, marks:[{ x:1, y:0, label:"f(1)=0" }, { x:-1, y:0, label:"−1", color:"sage" }, { x:-2, y:0, label:"−2", color:"sage" }] },
      why:{"4": "substitutes-without-the-signs"},
      how:{ steps:["At x=1 the four terms are 1, 2, −1 and −2, which cancel in pairs and leave <strong>0</strong>.", "A value of zero is the curve meeting the axis, so (x−1) divides the cubic.", "The same test at −1 and at −2 comes to zero as well, and those three roots account for the whole of it."] } },
    { type:"mcq", q:"Remainder when x²+3x+2 is divided by (x+1):", options:["0","2","4"], correct:0,
      explanation:"(x+1) is zero at x=−1, and there the quadratic comes to 1−3+2, which is <strong>0</strong>. Nothing is left over, so (x+1) is a factor rather than merely a divisor, and the curve settles it by passing through the axis at −1 instead of clearing it above or below.", skill:"remainder-theorem", difficulty:2, hint:"By the Remainder Theorem, just evaluate the polynomial at the root of the divisor.", visual:"wavy-curve",
      point:"A remainder is nothing more than the polynomial's value at the number that kills the divisor.",
      viz:{ kind:"plot", f:x=>x*x+3*x+2, xmin:-4, xmax:1, marks:[{ x:-1, y:0, label:"f(−1)=0" }, { x:-2, y:0, label:"−2", color:"sage" }] },
      why:{"2": "divides-term-by-term"},
      how:{ steps:["(x+1) vanishes at x=<strong>−1</strong>, and the remainder is whatever the polynomial is worth there.", "1−3+2 comes to <strong>0</strong>, so nothing is left over and (x+1) is a factor rather than merely a divisor."] } },
    { type:"mcq", q:"According to the Rational Root Theorem, which of these is NOT a possible rational root of 2x³−x²+3x−6?", options:["3","5","3/2"], correct:1, why:{"3": "rational-root-lists-swapped", "3/2": "rational-root-must-be-whole"},
      explanation:"A rational root in lowest terms needs its top to divide the constant −6 and its bottom to divide the leading 2, which lets 3 and 3/2 onto the list while <strong>5 does not divide 6</strong>. So 5 is excluded before a single substitution is attempted, and the survivors still have to earn their place one by one.", skill:"rational-root-theorem", difficulty:1, hint:"A valid candidate must have its numerator divide the constant term and its denominator divide the leading coefficient.", visual:"wavy-curve",
      point:"The theorem never finds a root, it only shortens the list of numbers worth testing.",
      viz:{ kind:"numberline", xmin:0, xmax:7, points:[{ x:1.5, label:"3/2" }, { x:3, label:"3" }, { x:6, label:"6" }, { x:5, label:"5", open:true }] },
      how:{ facts:[{ term:"3", does:"Passes both tests", note:"3 divides the constant 6, and 1 divides the leading 2" }, { term:"3/2", does:"Passes both tests", note:"3 divides 6, and the 2 underneath divides the leading 2" }, { term:"5", does:"Fails at the top", note:"5 divides nothing in 6, so it never joins the list", color:"warm" }], note:{ label:"Notice what you did not do", text:"The list is drawn up from the two end coefficients alone, so <strong>5</strong> is gone before a single substitution is attempted." } } },
    { type:"mcq", q:"Remainder when x³+2x²−5x+1 is divided by (x−2) using long division:", options:["27","3","7"], correct:2,
      explanation:"Written as (x−2)Q(x)+r, the cubic loses its quotient term entirely at x=2 whatever Q turns out to be, so r=f(2)=8+8−10+1=<strong>7</strong>. The long division arrives at the same 7 after three subtractions because it is assembling that identity a term at a time, not finding anything the substitution missed.", skill:"polynomial-long-division", difficulty:2, hint:"By the Remainder Theorem, you can skip the long division entirely and just evaluate f(2).", visual:"wavy-curve", championMove:"No need to grind through long division at all: by the Remainder Theorem the remainder is just f(2)=2³+2(2)²−5(2)+1=8+8−10+1=7, found in one substitution.",
      point:"Every division statement hides an identity, and setting x to the divisor's root erases all of it but the remainder.",
      viz:{ kind:"plot", f:x=>x**3+2*x*x-5*x+1, xmin:-4, xmax:3, vlines:[2], marks:[{ x:2, y:7, label:"f(2)=7" }] },
      why:{"27": "substitutes-without-the-signs"},
      how:{ steps:["At x=2 the cubic loses its quotient term entirely, whatever Q turns out to be, so r=f(2)=8+8−10+1=<strong>7</strong>.", "The long division arrives at the same 7 after three subtractions, because it is assembling that identity a term at a time."], formula:"f(x) = (x − 2)·Q(x) + r", caption:"The identity hiding inside any division, with r the only part that survives x=2." } },
    { type:"mcq", q:"Using synthetic division, the remainder when 3x³+5x²−4x+2 is divided by (x+1):", options:["6","4","8"], correct:2,
      explanation:"(x+1) vanishes at x=−1, so that is the value the coefficients 3, 5, −4, 2 are run against, and the alternating signs bring the total to −3+5+4+2=<strong>8</strong>. Using +1 instead would have returned 6, an answer tidy enough to look right and belonging to a different divisor.", skill:"synthetic-division", difficulty:2, hint:"For synthetic division by (x+1), use root x=−1, not +1 (a common sign slip).", visual:"wavy-curve",
      point:"The number a synthetic division is fed is the root of the divisor, not the number printed inside it.",
      viz:{ kind:"plot", f:x=>3*x**3+5*x*x-4*x+2, xmin:-3, xmax:2, vlines:[-1], marks:[{ x:-1, y:8, label:"f(−1)=8" }, { x:1, y:6, label:"f(1)=6", color:"sand" }] },
      why:{"6": "root-sign-from-bracket"},
      how:{ steps:["(x+1) vanishes at x=−1, so that is the value the coefficients 3, 5, −4 and 2 are run against.", "The alternating signs bring the total to −3+5+4+2=<strong>8</strong>."], note:{ label:"The tidy wrong answer", text:"Feeding it +1 instead returns <strong>6</strong>, clean enough to look right and belonging to a different divisor." } } },
    { type:"mcq", q:"For the cubic 2x³−6x²+4x−8=0 with roots p, q, r, the value of p+q+r is:", options:["3","-3","4"], correct:0,
      explanation:"Expanding a(x−p)(x−q)(x−r) leaves −a(p+q+r) sitting in the x² place, so matching it against 2x³−6x² gives p+q+r=−(−6)/2=<strong>3</strong>. This particular cubic touches the axis only once and hides its other two roots in the complex numbers, yet the sum is still 3, and the curve shows it by being symmetric about x=1, that sum divided by three.", skill:"vieta-formulas", difficulty:3, hint:"Vieta's formulas give the sum of all roots directly from the leading coefficients.", visual:"wavy-curve", championMove:"You never have to actually solve the cubic to find this sum: Vieta's formula reads it straight off the coefficients.",
      point:"A symmetric function of the roots is already stored in the coefficients, so it can be read even when the roots themselves are out of reach.",
      viz:{ kind:"plot", f:x=>2*x**3-6*x*x+4*x-8, xmin:-1, xmax:4, marks:[{ x:2.7963219032594413, y:0, label:"only real root" }, { x:1, y:-8, label:"centre x=1", color:"sand" }] },
      why:{"4": "vieta-swaps-sum-and-product", "-3": "vieta-sum-sign"},
      how:{ steps:["Expanding a(x−p)(x−q)(x−r) leaves −a(p+q+r) sitting in the x² place.", "Matching that against 2x³−6x² gives p+q+r=−(−6)/2=<strong>3</strong>."], formula:"p + q + r = −b / a", caption:"The sum of all three roots, for any cubic at all.", note:{ label:"Where the other two roots went", text:"This cubic touches the axis once and keeps its other roots complex, yet the sum is still 3, and the curve is symmetric about x=1." } } },
    // Added so a short bank stops recycling itself.
    { type:"mcq", q:"End behaviour of f(x)=−2x³+5x−1 as x→±∞:", options:["Left end rises to +∞, right end falls to −∞", "Left end falls to −∞, right end rises to +∞", "Both ends fall to −∞"], correct:0, point:"Two reads off a single term settle both ends: the degree says whether they agree, the sign says which way they point.", explanation:"Far from the origin the 5x and the −1 are negligible beside <strong>−2x³</strong>, so the ends belong to that term alone. An odd power sends the two ends opposite ways, and the negative coefficient decides which gets which, leaving the curve high on the left and falling away on the right.", hint:"Only the leading term survives out there; read its degree and its sign as two separate facts.", skill:"degree-identification", difficulty:1, visual:"wavy-curve", viz:{ kind:"plot", f:x => -2 * x ** 3 + 5 * x - 1, xmin:-3, xmax:3, marks:[{ x:-3, y:38, label:"left end up" }, { x:3, y:-40, label:"right end down" }] },
      why:{"Left end falls to −∞, right end rises to +∞": "ignores-sign-of-a", "Both ends fall to −∞": "degree-from-any-number"},
      how:{ steps:["Far from the origin the 5x and the −1 are negligible beside <strong>−2x³</strong>, so the ends belong to that term alone.", "An odd power sends the two ends opposite ways, and the negative coefficient leaves the curve high on the left and falling away on the right."] } },
    { type:"mcq", q:"The monic quadratic whose roots sum to 5 and multiply to 6:", options:["x²−5x+6", "x²+5x+6", "x²−5x−6"], correct:0, point:"A monic quadratic stores minus the sum of its roots and plus their product, so the two facts never travel across with the same sign.", explanation:"Expanding (x−p)(x−q) gives x²−(p+q)x+pq, which reverses the sign of the sum on its way into the middle coefficient and leaves the product as it stands. A sum of 5 therefore fixes that coefficient at <strong>−5</strong> while the product keeps its +6, and the pair 2 and 3 confirms it.", hint:"Expand (x−p)(x−q) with letters first and watch which coefficient picks up the minus.", skill:"vieta-formulas", difficulty:1, visual:"wavy-curve", viz:{ kind:"plot", f:x => x * x - 5 * x + 6, xmin:0, xmax:5, marks:[{ x:2, y:0, label:"2" }, { x:3, y:0, label:"3" }, { x:2.5, y:-0.25, label:"centre 2.5", color:"sand" }] },
      why:{"x²+5x+6": "vieta-sum-sign"},
      how:{ formula:"x² − (p + q)x + pq", caption:"Any monic quadratic, written straight from its two roots.", note:{ label:"Check it against the pair", text:"A sum of 5 fixes the middle coefficient at <strong>−5</strong> while the product keeps its +6, and the roots 2 and 3 confirm it." } } },
    { type:"mcq", q:"At x=1 the graph of f(x)=(x−1)²(x+2):", options:["touches the axis and turns back without crossing", "crosses the axis once, changing sign", "crosses the axis twice in quick succession"], correct:0, point:"The multiplicity of a root settles the shape of the meeting, not merely how many times the root is counted.", explanation:"Just either side of 1 the factor (x−1)² is a square and so cannot be negative, which hands the sign of f entirely to (x+2), and that stays positive there. The curve arrives at the axis and departs on the same side, so only the single root at <strong>−2</strong> is where f actually changes sign.", hint:"Ask what signs (x−1)² can take on the two sides of 1.", skill:"factor-theorem", difficulty:2, visual:"wavy-curve", viz:{ kind:"plot", f:x => (x - 1) * (x - 1) * (x + 2), xmin:-3, xmax:3, marks:[{ x:1, y:0, label:"double root" }, { x:-2, y:0, label:"−2", color:"sage" }] },
      why:{"crosses the axis once, changing sign": "square-read-as-linear", "crosses the axis twice in quick succession": "always-two-crossings"},
      how:{ facts:[{ term:"(x−1)²", does:"Never goes negative", note:"the curve arrives at the axis and leaves on the same side" }, { term:"(x+2)", does:"Changes sign at −2", note:"the one place where f itself changes sign", color:"sage" }], note:{ label:"Why it turns back", text:"Just either side of 1 the square cannot be negative, so the sign of f is left to (x+2), which stays <strong>positive</strong> there." } } },
    { type:"mcq", q:"Quotient when x³−2x²−5x+6 is divided by (x−3):", options:["x²+x−2", "x²−5x+10", "x²−2x−5"], correct:0, point:"A division hands back a whole polynomial, and the remainder theorem only ever looks at the last entry of it.", explanation:"Running the coefficients 1, −2, −5, 6 against the root <strong>3</strong> builds 1, 1, −2 with nothing left over, so the cubic is (x−3)(x²+x−2). That quotient factors again into (x+2)(x−1), which is why the graph meets the axis at three separate places instead of one.", hint:"Synthetic division is fed the value that makes the divisor vanish; write that number down before anything else.", skill:"synthetic-division", difficulty:2, visual:"wavy-curve", viz:{ kind:"plot", f:x => x ** 3 - 2 * x * x - 5 * x + 6, xmin:-3, xmax:4, marks:[{ x:3, y:0, label:"divisor's root" }, { x:1, y:0, label:"1", color:"sage" }, { x:-2, y:0, label:"−2", color:"sage" }] },
      why:{"x²−5x+10": "root-sign-from-bracket", "x²−2x−5": "divides-term-by-term"},
      how:{ steps:["Running the coefficients 1, −2, −5 and 6 against the root <strong>3</strong> builds 1, 1, −2 with nothing left over.", "The cubic is therefore (x−3)(x²+x−2), and the quotient is <strong>x²+x−2</strong>.", "That quotient factors again into (x+2)(x−1), which is why the graph meets the axis at three separate places."] } },
    { type:"mcq", q:"A cubic with real coefficients has 2+i as a root. Another of its roots must be:", options:["2−i", "−2+i", "−2−i"], correct:0, why:{"−2+i": "conjugate-flips-both-signs", "−2−i": "conjugate-flips-both-signs"}, point:"Real coefficients cannot tell the two square roots of a negative apart, so complex roots can only ever arrive in pairs.", explanation:"When every coefficient is real, conjugating the number you put in conjugates the value that comes out, so f(2+i)=0 drags <strong>f(2−i)=0</strong> along with it. The pair sits as mirror images across the real axis, and with two of the three roots spoken for the last one has no partner left and must itself be real.", hint:"Think about what happens to a polynomial's value when you conjugate its input.", skill:"factor-theorem", difficulty:3, visual:"wavy-curve", viz:{ kind:"complexplane", points:[{ re:2, im:1, label:"2+i" }, { re:2, im:-1, label:"2−i" }] },
      how:{ steps:["When every coefficient is real, conjugating the number you put in conjugates the value that comes out.", "So f(2+i)=0 drags <strong>f(2−i)=0</strong> along with it, and the pair sits as mirror images across the real axis."], note:{ label:"What is left for the third", text:"Two of the three roots are now spoken for, and the last one has no partner available, so it must itself be real." } } },
    { type:"mcq", q:"Vertical asymptote(s) of f(x)=(x+3)/(x²−9):", options:["x=3 only", "x=3 and x=−3", "x=−3 only"], correct:0, why:{"x=3 and x=−3": "every-zero-of-the-bottom-is-an-asymptote", "x=−3 only": "every-zero-of-the-bottom-is-an-asymptote"}, point:"A vanishing denominator is only a candidate, because the numerator has a vote and where both vanish the blow up is cancelled away.", explanation:"The denominator factors as (x−3)(x+3) and the numerator cancels one of those, so everywhere except −3 the function is simply 1/(x−3). That leaves <strong>x=3</strong> as the only place with a nonzero top over a vanishing bottom, while x=−3 is a single missing point with the perfectly finite value −1/6 sitting on both sides of it.", hint:"Factor the denominator and check whether anything in the numerator matches a factor of it.", skill:"polynomial-division", difficulty:3, visual:"wavy-curve", viz:{ kind:"plot", f:x => (x + 3) / (x * x - 9), xmin:-6, xmax:6, ymin:-5, ymax:5, vlines:[3], marks:[{ x:-3, y:-0.16666666666666666, label:"hole at −3", open:true }] },
      how:{ facts:[{ term:"x=3", does:"Becomes an asymptote", note:"a nonzero top over a vanishing bottom" }, { term:"x=−3", does:"Leaves only a hole", note:"top and bottom vanish together and cancel", color:"sage" }], note:{ label:"After the cancelling", text:"The denominator is (x−3)(x+3), so away from −3 the function is just <strong>1/(x−3)</strong>, which sits at the finite −1/6 on both sides of the gap." } } },
    { type:"mcq", q:"Degree of the product (x³−1)(x⁵+2x):", options:["8", "15", "5"], correct:0, point:"Degrees add under multiplication because only the two leading terms can reach the top power, and nothing else gets near it.", explanation:"The highest power available is x³ times x⁵, and no other pairing of terms comes close, so the product opens with x⁸ and the degree is <strong>8</strong>. Being even, that degree sends both ends of the graph the same way, upwards, even though the factors separately did not.", hint:"Ask which single pair of terms, one from each bracket, produces the highest power.", skill:"degree-identification", difficulty:1, visual:"wavy-curve", viz:{ kind:"plot", f:x => (x ** 3 - 1) * (x ** 5 + 2 * x), xmin:-1.5, xmax:1.5, marks:[{ x:0, y:0, label:"x=0" }, { x:1, y:0, label:"x=1" }] },
      why:{"5": "degree-from-any-number"},
      how:{ facts:[{ term:"x³ × x⁵", does:"Sets the degree", note:"exponents add, giving <strong>x⁸</strong>" }, { term:"Every other pairing", does:"Lands lower", note:"nothing else can reach the eighth power" }, { term:"Degree 8", does:"Sends both ends up", note:"an even degree gives the two arms the same direction", color:"sage" }] } },
    { type:"mcq", q:"(x−2) is a factor of x³−kx²+2x−4 when k equals:", options:["2", "−4", "−2"], correct:0, point:"A named root turns an unknown coefficient into a single equation, so the factor condition can be run backwards.", explanation:"Being a factor means the cubic vanishes at 2, and there it comes to 8−4k+4−4, which is 8−4k. That is zero only when k=<strong>2</strong>, and with that value the cubic collapses to (x−2)(x²+2), whose second factor stays above the axis and accounts for the single crossing on the graph.", hint:"Find the value of x that kills the divisor, then insist the polynomial is zero there.", skill:"factor-theorem", difficulty:3, visual:"wavy-curve", viz:{ kind:"plot", f:x => x ** 3 - 2 * x * x + 2 * x - 4, xmin:-1, xmax:3.5, marks:[{ x:2, y:0, label:"f(2)=0" }] },
      why:{"−4": "root-sign-from-bracket", "−2": "substitutes-without-the-signs"},
      how:{ steps:["Being a factor means the cubic vanishes at 2, and there it comes to 8−4k+4−4, which is 8−4k.", "That is zero only when k=<strong>2</strong>.", "With that value the cubic collapses to (x−2)(x²+2), whose second factor stays above the axis and accounts for the single crossing."] } },
  ],
  5: [
    { type:"mcq", q:"Domain of f(x)=1/(x−3):", options:["All x≠3","All real x","x>3"], correct:0,
      explanation:"Division needs a denominator that is not zero, and x−3 is zero at <strong>x=3</strong> alone, so that one input has no output to give. Nothing else in the expression can fail, so every other real number stays and the domain is the whole line with a single point removed rather than a half of it.", skill:"domain", difficulty:1, hint:"Think about what value of x would make the denominator zero.", visual:"function-machine",
      point:"A domain is not chosen, it is whatever survives once the arithmetic that cannot be done is taken out.",
      viz:{ kind:"plot", f:x=>1/(x-3), xmin:-3, xmax:9, ymin:-5, ymax:5, vlines:[3], marks:[{ x:3, y:0, open:true, label:"3 excluded" }] },
      why:{"All real x": "no-restriction-unless-stated", "x>3": "root-and-fraction-ask-the-same"},
      how:{ facts:[{ term:"x=3", does:"Empties the denominator", note:"that one input has no output to give", color:"warm" }, { term:"every other x", does:"Passes straight through", note:"nothing else in the expression can fail" }], note:{ label:"A point, not a half", text:"The domain is the whole line with <strong>x=3</strong> missing, rather than one side of it." } } },
    { type:"mcq", q:"f(x)=2x+1, g(x)=x². Find (f∘g)(2):", options:["25","4","9"], correct:2,
      explanation:"In f∘g the g sits nearest the input, so 2 becomes <strong>4</strong> before f is consulted at all, and f doubles that and adds one to reach 9. Taking the two the other way round would square 2(2)+1 and land on 25, so the order written in the symbol is carrying real information.", skill:"composition", difficulty:2, hint:"Work from the inside out: apply g first, then plug that result into f.", visual:"function-machine",
      point:"Composition is ordered because the inner function's output is the only thing the outer one ever sees.",
      viz:{ kind:"plot", f:x=>2*x*x+1, g:x=>x*x, dashG:true, xmin:-3, xmax:3, ymin:-1, ymax:20, vlines:[2], marks:[{ x:2, y:9, label:"9" }] },
      why:{"4": "inner-value-is-the-answer", "25": "composition-order-ignored"},
      how:{ steps:["In f∘g the g sits nearest the input, so 2 is squared to <strong>4</strong> before f is consulted at all.", "f doubles that and adds one, which lands the composite at <strong>9</strong>.", "Taking the two the other way round would square 2(2)+1 and reach 25, so the order written in the symbol carries real information."] } },
    { type:"mcq", q:"f(x)=x² is:", options:["Even","Odd","Neither"], correct:0,
      explanation:"Substituting −x gives (−x)²=<strong>x²</strong>, the squaring destroying the sign before it can reach the output, so f(−x) and f(x) are the same number at every x. Two inputs either side of zero therefore share one height, and the curve folds exactly onto itself across the y-axis.", skill:"even-odd-functions", difficulty:1, hint:"Compare f(−x) with f(x). Are they equal, opposite, or neither?", visual:"function-machine",
      point:"Calling a function even is a claim about symmetry in its graph, not about its outputs being even numbers.",
      viz:{ kind:"plot", f:x=>x*x, xmin:-3.2, xmax:3.2, ymin:-1, ymax:11, marks:[{ x:-2, y:4, label:"(−2, 4)" }, { x:2, y:4, label:"(2, 4)", color:"sage" }] },
      why:{"Odd": "even-and-odd-are-one-symmetry"},
      how:{ steps:["Substituting −x gives (−x)²=<strong>x²</strong>, the squaring destroying the sign before it reaches the output.", "So f(−x) and f(x) agree at every x, and the curve folds onto itself across the <strong>y-axis</strong>."] } },
    { type:"mcq", q:"If f(x)=3x−5, find f⁻¹(4):", options:["7","-3","3"], correct:2,
      explanation:"f⁻¹(4) names the input whose output is 4, so 3x−5=4 is the whole of the work and it yields x=<strong>3</strong>. Running 3 forwards through f returns 4, which confirms the pair rather than adding a step, while 7 is what appears if the rule is applied to 4 in the forward direction by mistake.", skill:"inverse-functions", difficulty:2, hint:"Set f(x) equal to 4 and solve for x; that gives the inverse value directly.", visual:"function-machine",
      point:"An inverse asks the forward question backwards, so evaluating one never requires a formula for f⁻¹ itself.",
      viz:{ kind:"plot", f:x=>3*x-5, xmin:-2, xmax:6, ymin:-12, ymax:14, hlines:[4], vlines:[3], marks:[{ x:3, y:4, label:"(3, 4)" }] },
      why:{"7": "inverse-is-the-rule-run-forwards"},
      how:{ steps:["f⁻¹(4) names the input whose output is 4, so 3x−5=4 is the whole of the work.", "That yields x=<strong>3</strong>, and running 3 forwards through f returns 4, which confirms the pair rather than adding a step."], note:{ label:"Where 7 comes from", text:"Applying the rule to 4 in the forward direction gives 7, which is the answer to the question asked backwards." } } },
    { type:"mcq", q:"Domain of f(x)=√(x+5):", options:["x≥−5","x>−5","All real x"], correct:0,
      explanation:"A real square root exists exactly when what sits beneath it is not negative, so x+5≥0 and the curve can only begin at <strong>−5</strong>. At that end the expression is √0, an output of 0 like any other, so the boundary is included and the inequality never becomes strict.", skill:"domain", difficulty:1, hint:"A square root needs a non-negative expression underneath it.", visual:"function-machine",
      point:"The boundary of a square root's domain belongs to it, because zero has a root even though negatives do not.",
      viz:{ kind:"plot", f:x=>Math.sqrt(x+5), xmin:-8, xmax:6, ymin:-1, ymax:4, vlines:[-5], marks:[{ x:-5, y:0, label:"−5" }] },
      why:{"x>−5": "root-and-fraction-ask-the-same", "All real x": "no-restriction-unless-stated"},
      how:{ steps:["A real square root exists exactly when what sits beneath it is not negative, so x+5≥0 and the curve can only begin at <strong>−5</strong>.", "At that end the expression is √0, an output of 0 like any other, so the boundary is included and the inequality never becomes strict."] } },
    { type:"mcq", q:"Range of f(x)=x²+3:", options:["y≥3","All real y","y≤3"], correct:0,
      explanation:"x² is never negative and reaches 0 at x=0, so the least output the rule can produce is <strong>3</strong>, arriving at the vertex. Above that the square grows without limit on both sides and passes through every value on the way, so the outputs fill y≥3 and stop nowhere higher.", skill:"range", difficulty:2, hint:"Think about the smallest value x² can take, then shift it by the added constant.", visual:"parabola",
      point:"A range is the domain seen through the function, and a squared term fixes the floor before any constant lifts it.",
      viz:{ kind:"plot", f:x=>x*x+3, xmin:-4, xmax:4, ymin:-1, ymax:20, hlines:[3], marks:[{ x:0, y:3, label:"lowest 3" }] },
      why:{"All real y": "no-restriction-unless-stated", "y≤3": "square-plus-positive-can-be-negative"},
      how:{ facts:[{ term:"x²", does:"Never drops below zero", note:"and it does reach 0, at x=0" }, { term:"+3", does:"Lifts the floor", note:"the least output the rule can produce is <strong>3</strong>" }, { term:"large |x|", does:"Climbs without limit", note:"every height above that floor is passed through", color:"sage" }] } },
    { type:"mcq", q:"f(x)=x+1 for x≤2, and f(x)=3x−4 for x>2. Find f(5).", options:["6","15","11"], correct:2,
      explanation:"5 fails x≤2 and satisfies x>2, so the only rule with a claim on it is 3x−4, which gives <strong>11</strong>. The other piece is not a rival answer but a rule about different inputs, so x+1 evaluated at 5 has nothing to do with f(5) and its value of 6 belongs to no part of the function.", skill:"piecewise-functions", difficulty:2, hint:"Check which condition 5 satisfies first, then use only that piece of the function.", visual:"function-machine",
      point:"A piecewise rule is still one function, and its conditions decide which arithmetic is even relevant to a given input.",
      viz:{ kind:"plot", f:x=>(x<=2 ? x+1 : 3*x-4), xmin:-2, xmax:7, ymin:-2, ymax:18, vlines:[2], marks:[{ x:2, y:3, label:"3" }, { x:5, y:11, label:"11" }] },
      why:{"6": "two-functions-not-one", "15": "constant-is-decoration"},
      how:{ facts:[{ term:"x≤2", does:"Has no claim on 5", note:"the 6 its x+1 returns belongs to no part of f" }, { term:"x>2", does:"Owns the input 5", note:"3x−4 gives f(5)=<strong>11</strong>", color:"sage" }] } },
    { type:"mcq", q:"f(x)=2x+3. If (f∘g)(x)=2x²+7, find g(x):", options:["g(x)=x²+2","g(x)=2x²+4","g(x)=x²+7"], correct:0,
      explanation:"f∘g is 2·g(x)+3 by definition, so 2·g(x)+3=2x²+7 forces 2·g(x)=2x²+4 and therefore g(x)=<strong>x²+2</strong>. The halving is the step that gets dropped, and keeping 2x²+4 instead would send the composite to 4x²+11 rather than the 2x²+7 the question fixed.", skill:"composition", difficulty:3, hint:"Write out f(g(x)) symbolically and match it term by term to the given result.", visual:"function-machine", championMove:"Since f is invertible, you can skip the algebra entirely: apply f⁻¹ to both sides of f(g(x))=2x²+7 to get g(x)=f⁻¹(2x²+7) directly. Here f⁻¹(y)=(y−3)/2, so g(x)=((2x²+7)−3)/2=(2x²+4)/2=x²+2. Same answer, one clean substitution.",
      point:"When the outer function is known and reversible, an unknown inner one can be peeled out of the composition rather than guessed at.",
      viz:{ kind:"plot", f:x=>2*x*x+7, g:x=>x*x+2, dashG:true, xmin:-2.5, xmax:2.5, ymin:-1, ymax:21, marks:[{ x:0, y:7, label:"7" }] },
      why:{"g(x)=2x²+4": "stops-before-last-step", "g(x)=x²+7": "constant-is-decoration"},
      how:{ steps:["f∘g is 2·g(x)+3 by definition, so the given result reads 2·g(x)+3=2x²+7.", "Moving the 3 across leaves 2·g(x)=2x²+4, and halving both sides gives g(x)=<strong>x²+2</strong>."], note:{ label:"The halving gets dropped", text:"Stopping at 2x²+4 would send the composite to 4x²+11 rather than the 2x²+7 the question fixed." } } },
    // Added so a short bank stops recycling itself.
    { type:"mcq", q:"Which of these is an odd function?", options:["f(x)=x³−4x", "f(x)=x³+1", "f(x)=x²−4"], correct:0, point:"Odd means the graph turns onto itself through a half turn about the origin, which a lone constant destroys however odd the powers above it look.", explanation:"Replacing x by −x in x³−4x gives −x³+4x, which is <strong>−f(x)</strong> exactly, because every term carries an odd power and so every sign flips together. A constant term has no sign to flip and a squared term flips none of its own, so of the three only the first sends each pair of opposite inputs to opposite outputs.", hint:"Substitute −x into each one and compare what comes back with the original, sign included.", skill:"even-odd-functions", difficulty:1, visual:"function-machine", viz:{ kind:"plot", f:x=>x*x*x-4*x, xmin:-3, xmax:3, ymin:-16, ymax:16, marks:[{ x:-1, y:3, label:"(−1, 3)" }, { x:1, y:-3, label:"(1, −3)", color:"sage" }] },
      why:{"f(x)=x³+1": "constant-is-decoration", "f(x)=x²−4": "even-and-odd-are-one-symmetry"},
      how:{ facts:[{ term:"x³−4x", does:"Flips every sign", note:"it comes back as <strong>−f(x)</strong> exactly", color:"sage" }, { term:"x³+1", does:"Leaves the 1 behind", note:"a constant has no sign to flip" }, { term:"x²−4", does:"Flips nothing at all", note:"an even power absorbs the minus" }] } },
    { type:"mcq", q:"The graph of g(x)=(x−4)² compared with f(x)=x²:", options:["Shifted right 4", "Shifted left 4", "Shifted down 4"], correct:0, point:"A number inside the bracket reaches the input before the function ever does, so it moves the graph the opposite way to the way it reads.", explanation:"The machine still squares whatever it is handed, and what it is handed is x−4, so the zero it used to receive when x was 0 now only arrives once x is <strong>4</strong>. Every feature of the old curve therefore turns up four further along, which is why the vertex sits at 4 in spite of the minus sign.", hint:"Ask which input now hands the squaring machine the same number that x=0 used to hand it.", skill:"composition", difficulty:2, visual:"parabola", viz:{ kind:"plot", f:x=>(x-4)*(x-4), g:x=>x*x, dashG:true, xmin:-4, xmax:8, ymin:-2, ymax:18, marks:[{ x:4, y:0, label:"vertex at 4" }, { x:0, y:16, label:"(0, 16)", color:"sand" }] },
      why:{"Shifted left 4": "root-sign-from-bracket", "Shifted down 4": "machine-sees-x-not-the-bracket"},
      how:{ steps:["The machine still squares whatever it is handed, and what it is handed is x−4.", "The zero it used to receive when x was 0 now only arrives once x is <strong>4</strong>.", "Every feature of the old curve therefore turns up four further along, the vertex among them, in spite of the minus sign."] } },
    { type:"mcq", q:"f(x)=√x and g(x)=x−7. Domain of f∘g:", options:["x≥7", "x≥0", "All x≠7"], correct:0, point:"A composition takes its domain from what the inner function hands over, not from the outer rule read on its own.", explanation:"(f∘g)(x) is √(x−7), so the condition a square root imposes lands on x−7 rather than on x, and x−7≥0 forces <strong>x≥7</strong>. Anything smaller reaches the root as a negative number and has no real output to give, so the curve does not begin at all until 7.", hint:"Write the composition out as a single expression before deciding what it forbids.", skill:"domain", difficulty:3, visual:"function-machine", viz:{ kind:"plot", f:x=>Math.sqrt(x-7), xmin:0, xmax:16, ymin:-1, ymax:4, vlines:[7], marks:[{ x:7, y:0, label:"7" }, { x:16, y:3, label:"(16, 3)", color:"sage" }] },
      why:{"x≥0": "machine-sees-x-not-the-bracket", "All x≠7": "root-and-fraction-ask-the-same"},
      how:{ formula:"(f∘g)(x) = √(x−7)", caption:"The single expression the domain question is really about.", steps:["The condition a square root imposes lands on x−7 rather than on x, so x−7≥0 forces <strong>x≥7</strong>.", "Anything smaller reaches the root as a negative number and has no real output to give, so the curve does not begin at all until 7."] } },
    { type:"mcq", q:"f(x)=(x²−9)/(x−3). At x=3 this function:", options:["Has no value, though the graph approaches 6 there", "Equals 6", "Equals 0"], correct:0, point:"Cancelling a shared factor rewrites the formula but not the function, so the hole it appears to remove is still there.", explanation:"Substituting 3 into the fraction gives 0/0, which is no number at all, so 3 lies outside the domain however tidy the expression can be made to look. The factorisation (x−3)(x+3)/(x−3) may be cancelled only where x is not 3, so x+3 describes the same curve at every other point and carries it towards <strong>6</strong> from both sides without ever filling the gap.", hint:"Substitute 3 into the original fraction before you simplify anything.", skill:"domain", difficulty:3, visual:"function-machine", viz:{ kind:"plot", f:x=>(x*x-9)/(x-3), xmin:-2, xmax:8, ymin:0, ymax:12, marks:[{ x:3, y:6, open:true, label:"hole at (3, 6)" }] },
      why:{"Equals 6": "approach-is-arrival"},
      how:{ steps:["Substituting 3 into the fraction gives <strong>0/0</strong>, which is no number at all, so 3 lies outside the domain.", "The factorisation (x−3)(x+3)/(x−3) may be cancelled only where x is not 3, so x+3 describes the same curve at every other point.", "That curve carries the graph towards <strong>6</strong> from both sides without ever filling the gap."] } },
    { type:"mcq", q:"Range of f(x)=2ˣ−4:", options:["y>−4", "y≥−4", "All real y"], correct:0, point:"A level that a curve only ever approaches marks the boundary of the range without belonging to it.", explanation:"2ˣ is positive at every x and never actually reaches zero, however far left you go, so subtracting 4 leaves every output strictly above <strong>−4</strong>. Going the other way the outputs climb without limit and pass through everything above that level on the way, so the range is open at its floor rather than closed as a parabola's is.", hint:"Settle what values 2ˣ itself can take before the constant is subtracted.", skill:"range", difficulty:2, visual:"function-machine", viz:{ kind:"plot", f:x=>Math.pow(2,x)-4, xmin:-6, xmax:4, ymin:-6, ymax:12, hlines:[-4], marks:[{ x:2, y:0, label:"(2, 0)" }] },
      why:{"y≥−4": "approach-is-arrival", "All real y": "no-restriction-unless-stated"},
      how:{ steps:["2ˣ is positive at every x and never actually reaches zero, however far left you go.", "Subtracting 4 therefore leaves every output strictly above <strong>−4</strong>.", "Upward the outputs climb without limit and pass through everything above that level on the way."] } },
    { type:"mcq", q:"Which of these has no inverse over all real numbers?", options:["f(x)=x²−1", "f(x)=x³", "Each of them has an inverse"], correct:0, point:"A function can be perfectly well defined and still have no inverse, because running it backwards needs one input per output rather than one output per input.", explanation:"x²−1 sends both 2 and −2 to <strong>3</strong>, so a machine asked to undo it from 3 has two candidates and nothing to choose between them, which is what failing one-to-one means. Cubing never repeats an output, since it keeps the inputs in order, so x³ can be run backwards without ambiguity and its inverse exists.", hint:"Try to find two different inputs that one of these sends to the same output.", skill:"inverse-functions", difficulty:2, visual:"parabola", viz:{ kind:"plot", f:x=>x*x-1, xmin:-3, xmax:3, ymin:-2, ymax:9, hlines:[3], marks:[{ x:-2, y:3, label:"(−2, 3)" }, { x:2, y:3, label:"(2, 3)", color:"sage" }] },
      why:{"f(x)=x³": "even-and-odd-are-one-symmetry", "Each of them has an inverse": "inverse-is-the-rule-run-forwards"},
      how:{ steps:["x²−1 sends both 2 and −2 to <strong>3</strong>, so a machine asked to undo it from 3 has two candidates and nothing to choose between them.", "Cubing never repeats an output, since it keeps the inputs in order, so x³ can be run backwards without ambiguity."] } },
    { type:"mcq", q:"f(x)=x³+2. Find f(f⁻¹(9)):", options:["9", "731", "∛7"], correct:0, point:"A function and its inverse compose to leave the input untouched, so a round trip is answered by reading it rather than by computing it.", explanation:"f⁻¹(9) is by definition the input whose image under f is 9, so handing that number straight back to f can return nothing but <strong>9</strong>. The cube root that f⁻¹ produces never has to be worked out, because the step immediately after it undoes it.", hint:"Read the two machines in the order they act and ask what the second one is undoing.", skill:"inverse-functions", difficulty:1, visual:"function-machine", viz:{ kind:"plot", f:x=>x*x*x+2, xmin:-2, xmax:3, ymin:-8, ymax:30, hlines:[9], marks:[{ x:1.9129311827723892, y:9, label:"f⁻¹(9)" }] },
      why:{"731": "inverse-is-the-rule-run-forwards", "∛7": "inner-value-is-the-answer"},
      how:{ note:{ label:"Notice what you did not do", text:"f⁻¹(9) is by definition the input f sends to 9, so handing it straight back to f can return nothing but <strong>9</strong>. The cube root never has to be worked out, because the next step undoes it." } } },
    { type:"mcq", q:"f(x)=x+3 for x<2, and f(x)=x² for x≥2. Is f continuous at x=2?", options:["No: the left side heads for 5 while f(2)=4", "Yes, both pieces are continuous on their own", "No, f has no value at x=2"], correct:0, point:"Continuity is only ever in doubt at a seam, and it survives there when the piece that does not own the seam still arrives at the same number.", explanation:"Coming from the left the x<2 rule is the one in force, so the outputs head for 5, while the seam itself belongs to the x≥2 rule and f(2) is <strong>4</strong>. Those two numbers are not the same, so the curve arrives at a height it does not then continue from and the graph jumps by one at that single point.", hint:"Work out what each piece gives as x reaches 2, and check which piece the boundary itself belongs to.", skill:"piecewise-functions", difficulty:3, visual:"function-machine", viz:{ kind:"plot", f:x=>(x<2 ? x+3 : x*x), xmin:-1, xmax:4, ymin:0, ymax:17, marks:[{ x:2, y:4, label:"f(2)=4" }, { x:2, y:5, open:true, label:"left heads for 5" }] },
      why:{"Yes, both pieces are continuous on their own": "two-functions-not-one", "No, f has no value at x=2": "two-functions-not-one"},
      how:{ facts:[{ term:"from the left", does:"Heads for 5", note:"the x<2 rule is the one in force there" }, { term:"at x=2 itself", does:"Gives <strong>4</strong>", note:"the seam belongs to the x≥2 rule", color:"warm" }], note:{ label:"A jump of one", text:"The curve arrives at a height it does not then continue from, so the graph breaks at that single point." } } },
  ],
  6: [
    { type:"mcq", q:"7th term of arithmetic sequence: a₁=3, d=4", options:["24","31","27"], correct:2,
      explanation:"Starting at 3, each step forward adds 4, and arriving at the seventh term costs only <strong>six</strong> of those steps. Six steps of 4 is 24, so the seventh term lands at 3+24=<strong>27</strong> rather than at the 31 a seventh step would give.", skill:"arithmetic-sequence", difficulty:1, hint:"Use aₙ=a₁+(n−1)d; careful with the (n−1), not n.", visual:"sequence-dots",
      point:"An arithmetic sequence takes one step fewer than the term number, because the first term is already in place before any step is taken.",
      viz:{ kind:"sequence", terms:[3, 7, 11, 15, 19, 23, 27], highlight:[6] },
      why:{"24": "first-term-not-counted", "31": "counts-terms-not-gaps"},
      how:{ steps:["With n=7 the bracket (n−1) gives <strong>6</strong> steps of 4, which is 24.", "Adding that onto a₁=3 lands the seventh term at <strong>27</strong>, where 31 is what a seventh step would have given."], formula:"aₙ = a₁ + (n−1)d", caption:"The term at any position, without walking out to it." } },
    { type:"mcq", q:"Sum of first 5 terms of geometric sequence 2,6,18,...:", options:["242","240","244"], correct:0,
      explanation:"Each term is three times the one before, so the run climbs 2, 6, 18, 54, <strong>162</strong>, and the four earlier terms together come to only 80. The closed form Sₙ=a₁(rⁿ−1)/(r−1) replaces all that adding with 2(3⁵−1)/2, and 3⁵=243 leaves the sum at <strong>242</strong>.", skill:"geometric-series", difficulty:2, hint:"Use the geometric series sum formula Sₙ=a₁(rⁿ−1)/(r−1) with the ratio you spot from the pattern.", visual:"sequence-dots",
      point:"In a geometric sum the last term outweighs everything before it, so the total sits just beyond that final term rather than being spread evenly.",
      viz:{ kind:"sequence", terms:[2, 6, 18, 54, 162], highlight:[0, 1, 2, 3, 4] },
      why:{"240": "first-term-not-counted"},
      how:{ steps:["Each term is three times the one before, so the run climbs 2, 6, 18, 54, <strong>162</strong>.", "The four terms before it add up to only <strong>80</strong>, and 80 with 162 is the whole sum.", "The closed form Sₙ=a₁(rⁿ−1)/(r−1) does that adding in one move: 2(3⁵−1)/2 with 3⁵=243 gives <strong>242</strong>."] } },
    { type:"mcq", q:"In sequence 1,4,9,16,..., the 6th term is:", options:["25","30","36"], correct:2,
      explanation:"The gaps run 3, 5, 7, growing by two each time, and a difference that grows by a constant is the signature of squaring rather than of adding. So the term at position n is <strong>n²</strong>, and position 6 gives 36.", skill:"pattern-recognition", difficulty:1, hint:"Notice each term is a perfect square: figure out the n² pattern, then plug in n=6.", visual:"sequence-dots",
      point:"A sequence with no fixed difference and no fixed ratio can still be perfectly regular, when the pattern lives in the position number itself.",
      viz:{ kind:"sequence", terms:[1, 4, 9, 16, 25, 36], highlight:[5] },
      why:{"25": "counts-terms-not-gaps", "30": "equal-shares-per-step"},
      how:{ facts:[{ term:"Same gap", does:"Would make it arithmetic", note:"but the gaps run 3, 5, 7" }, { term:"Same ratio", does:"Would make it geometric", note:"but 4/1 and 9/4 disagree" }, { term:"Gap rising by 2", does:"Puts the pattern in the position", note:"so the term is <strong>n²</strong> and the sixth is 36", color:"sage" }] } },
    { type:"mcq", q:"An arithmetic sequence with d=0 is:", options:["Constant","Always increasing","Geometric with common ratio 0"], correct:0, why:{"Always increasing": "constant-sequence-is-not-arithmetic", "Geometric with common ratio 0": "difference-read-as-ratio"},
      explanation:"The rule aₙ₊₁=aₙ+d adds d at every step, so a difference of <strong>0</strong> means nothing is ever added and each term simply repeats the one before. The sequence therefore holds still at its first value, which is what constant means. It happens to be geometric as well, with ratio <strong>1</strong>, since multiplying by 1 leaves a term where it was for the same reason adding 0 does, and a ratio of 0 would wipe every term after the first.", skill:"arithmetic-sequence", difficulty:1, hint:"Think about what adding zero to each term repeatedly does to the sequence.", visual:"sequence-dots",
      point:"Zero is a perfectly legal common difference, and the flat sequence it produces is arithmetic just as much as a rising one is.",
      viz:{ kind:"sequence", terms:[4, 4, 4, 4, 4, 4] },
      how:{ steps:["The rule aₙ₊₁=aₙ+d adds d at every step, so d=<strong>0</strong> means nothing is ever added.", "Each term repeats the one before, and the run holds still at its <strong>first value</strong>."],
        note:{ label:"It is geometric too", text:"With ratio <strong>1</strong>, because 1 is to multiplying what 0 is to adding. A ratio of 0 is a different thing entirely and would leave 4, 0, 0, 0." } } },
    { type:"mcq", q:"A sequence is defined by a₁=1, a₂=1, and aₙ=aₙ₋₁+aₙ₋₂ for n≥3. Find a₈.", options:["13","34","21"], correct:2,
      explanation:"Every term is the sum of the two before it, so the sequence can only be built forwards: 1, 1, 2, 3, 5, 8, <strong>13</strong>. The eighth term is then that 13 plus the 8 beside it, giving <strong>21</strong>, and 13 itself is only the seventh.", skill:"recursive-sequence", difficulty:1, hint:"Build up the sequence term by term using aₙ=aₙ₋₁+aₙ₋₂ until you reach the 8th term.", visual:"sequence-dots",
      point:"A recursive rule offers no shortcut to a distant term, since each value is the only route to the one after it.",
      viz:{ kind:"sequence", terms:[1, 1, 2, 3, 5, 8, 13, 21], highlight:[7] },
      why:{"13": "counts-terms-not-gaps", "34": "counts-terms-not-gaps"},
      how:{ steps:["Each term is the sum of the two before it, so the run reads 1, 1, 2, 3, 5, 8, <strong>13</strong>.", "The eighth term is that 13 plus the 8 beside it, which is <strong>21</strong>."], note:{ label:"Where 13 comes from", text:"13 is the seventh term, one place short of the one asked for." } } },
    { type:"mcq", q:"Sum of the first 10 terms of the arithmetic sequence 5, 7, 9, 11, ...:", options:["140","130","150"], correct:0,
      explanation:"Adding 2 nine more times carries 5 up to a₁₀=<strong>23</strong>, and first plus last is 28. Moving one term in raises the low end by exactly what it lowers the high end, so all five pairs come to 28 and the total is 5×28=<strong>140</strong>.", skill:"arithmetic-series", difficulty:2, hint:"Find the 10th term first, then use Sₙ=n/2·(a₁+aₙ).", visual:"sequence-dots", championMove:"Pair the terms from the outside in, Gauss-style: (5+23)+(7+21)+(9+19)+(11+17)+(13+15) gives five pairs that each sum to 28, so the total is 5×28=140 without adding ten numbers one at a time.",
      point:"The terms of an arithmetic sum pair off from the outside in, so the average of first and last does the work of every term between them.",
      viz:{ kind:"sequence", terms:[5, 7, 9, 11, 13, 15, 17, 19, 21, 23], highlight:[0, 9] },
      why:{"130": "counts-terms-not-gaps", "150": "counts-terms-not-gaps"},
      how:{ steps:["Adding 2 nine more times carries 5 up to a₁₀=<strong>23</strong>, so first plus last is 28.", "Moving one term inwards raises the low end by what it lowers the high end, so all five pairs come to 28 and the total is 5×28=<strong>140</strong>."] } },
    { type:"mcq", q:"In a geometric sequence, a₂=6 and a₅=48. Find the common ratio r.", options:["8","2.67","2"], correct:2,
      explanation:"Going from a₂ to a₅ is <strong>three</strong> steps, so the factor between those terms is r³ and not r, which turns the given values into r³=48/6=8. The cube root of 8 is <strong>2</strong>, and the run 6, 12, 24, 48 puts a₅ exactly where it was asked to be.", skill:"common-ratio", difficulty:2, hint:"The ratio between terms three steps apart is r³: find r³ first, then take the cube root.", visual:"sequence-dots",
      point:"A ratio compounds once per step and not once per term, so it is the gap between two terms, not their positions, that pins it down.",
      viz:{ kind:"sequence", terms:[3, 6, 12, 24, 48], highlight:[1, 4] },
      why:{"8": "forgets-to-take-root", "2.67": "equal-shares-per-step"},
      how:{ steps:["Going from a₂ to a₅ is <strong>three</strong> steps, so the factor between them is r³ and not r.", "The given values then read r³=48/6=8, whose cube root is <strong>2</strong>.", "The run 6, 12, 24, 48 puts a₅ exactly where the question asked for it."] } },
    { type:"mcq", q:"Sum of the infinite geometric series 8+4+2+1+...:", options:["16","14","∞"], correct:0,
      explanation:"Each term is half the one before, so the running totals 8, 12, 14, 15 always fall short of 16 by exactly the <strong>next term</strong>. That shortfall shrinks towards nothing rather than settling anywhere, which is what S=a₁/(1−r)=8/0.5=<strong>16</strong> records.", skill:"infinite-geometric-series", difficulty:3, hint:"Identify the common ratio, check it's between −1 and 1, then use S=a₁/(1−r).", visual:"sequence-dots",
      point:"An endless sum can still be finite, because what is left to add halves at the same rate as the terms do.",
      viz:{ kind:"sequence", terms:[8, 12, 14, 15, 15.5, 15.75, 15.875], highlight:[6] },
      why:{"14": "verdict-read-off-the-visible-run", "∞": "endless-means-unbounded"},
      how:{ steps:["Each term is half the one before, so the running totals 8, 12, 14, 15 fall short of 16 by exactly the <strong>next term</strong>.", "That shortfall shrinks towards nothing rather than settling anywhere, which the formula records as 8/0.5=<strong>16</strong>."], formula:"S = a₁ / (1 − r)", caption:"The total of an endless run, whenever r lies between −1 and 1." } },
    { type:"mcq", q:"20th term of the arithmetic sequence 10, 7, 4, 1, ...:", options:["−47","−44","−50"], correct:0,
      explanation:"Each step subtracts 3, and the twentieth term is <strong>19</strong> steps along rather than twenty, which is where the near miss at −44 comes from. Nineteen steps of −3 is −57, so the sequence falls from 10 to <strong>−47</strong>.", skill:"arithmetic-sequence", difficulty:1, hint:"The common difference is negative here. Apply aₙ=a₁+(n−1)d carefully with the sign.", visual:"sequence-dots",
      point:"A negative common difference is still a common difference, so one formula carries an arithmetic sequence straight through zero without any change of method.",
      viz:{ kind:"plot", f:x=>10-3*(x-1), xmin:1, xmax:20, marks:[{ x:1, y:10, label:"a₁=10" }, { x:4, y:1, label:"a₄=1", color:"sage" }, { x:20, y:-47, label:"a₂₀=−47" }] },
      why:{"−44": "counts-terms-not-gaps", "−50": "counts-terms-not-gaps"},
      how:{ steps:["Each step subtracts 3, and the twentieth term sits <strong>19</strong> steps along rather than twenty.", "Nineteen steps of −3 is −57, so the sequence falls from 10 to <strong>−47</strong>."], note:{ label:"The two near misses", text:"−50 is twenty steps taken instead of nineteen, and −44 is only eighteen." } } },
    { type:"mcq", q:"Sum of the first 4 terms of the geometric sequence 3, 6, 12, 24, ...:", options:["45","48","42"], correct:0,
      explanation:"Each term doubles, so r=2 and the denominator of Sₙ=a₁(rⁿ−1)/(r−1) is 1, collapsing the whole sum to 3(2⁴−1)=<strong>45</strong>. That is the fifth term 48 less the first term <strong>3</strong>, which is why the answer is not the round 48 it sits beside.", skill:"geometric-series", difficulty:2, hint:"Spot the common ratio first, then apply Sₙ=a₁(rⁿ−1)/(r−1).", visual:"sequence-dots",
      point:"With a ratio of 2 the sum of any opening run falls exactly one first term short of the term that would come next.",
      viz:{ kind:"sequence", terms:[3, 6, 12, 24, 48], highlight:[0, 1, 2, 3] },
      why:{"42": "first-term-not-counted"},
      how:{ steps:["Each term doubles, so r=2 and the denominator r−1 in Sₙ=a₁(rⁿ−1)/(r−1) is <strong>1</strong>.", "The sum therefore collapses to 3(2⁴−1), which is <strong>45</strong>.", "That is the fifth term 48 less the first term <strong>3</strong>, not the round 48 sitting beside it."] } },
    { type:"mcq", q:"Limit of (3n+2)/n as n→∞:", options:["∞","5","3"], correct:2,
      explanation:"Dividing through by n rewrites the terms as 3+2/n, which separates a fixed piece from a fading one. The <strong>2/n</strong> drops below any size you care to name as n grows, so the value is squeezed down onto <strong>3</strong> and never reaches 5 or runs away.", skill:"sequence-limits", difficulty:2, hint:"Divide every term by n first; see what happens to 2/n as n grows without bound.", visual:"approaching-point",
      point:"A limit at infinity is decided by the part of the expression that refuses to shrink, not by the parts that do.",
      viz:{ kind:"plot", f:x=>(3*x+2)/x, xmin:1, xmax:20, ymin:0, ymax:6, hlines:[3], marks:[{ x:1, y:5, label:"n=1" }, { x:20, y:3.1, label:"3.1", color:"sage" }] },
      why:{"5": "verdict-read-off-the-visible-run", "∞": "endless-means-unbounded"},
      how:{ steps:["Dividing every term by n rewrites the sequence as <strong>3+2/n</strong>, with the n left in one place only.", "The 2/n drops below any size you care to name, so the value is squeezed down onto <strong>3</strong>."], note:{ label:"Where 5 comes from", text:"5 is the value at n=1, and the run only falls from there, never climbing away." } } },
    { type:"mcq", q:"Does ∑ 1/n² converge?", options:["Yes, p-series p=2>1","No, diverges","Cannot determine"], correct:0,
      explanation:"The partial sums 1, 1.25, 1.36 keep climbing but by less each time, because 1/n² shrinks far faster than 1/n does. The p-test is a measure of exactly that speed, and <strong>p=2</strong> lying above 1 is the condition for the total to stay finite.", skill:"series-convergence", difficulty:2, hint:"Compare it to the general p-series test: what value of p is here, and how does that compare to 1?", visual:"sequence-dots",
      point:"Infinitely many positive terms can still add to a finite number, provided the terms fall away fast enough for the leftovers to vanish.",
      viz:{ kind:"sequence", terms:[1, 1.25, 1.361, 1.424, 1.464, 1.491, 1.512], highlight:[6] },
      why:{"No, diverges": "endless-means-unbounded", "Cannot determine": "verdict-read-off-the-visible-run"},
      how:{ facts:[{ term:"1/n", does:"Shrinks too slowly", note:"p=1, and the total never settles" }, { term:"1/n²", does:"Shrinks fast enough", note:"p=2, so the total stays finite", color:"sage" }], steps:["The partial sums 1, 1.25, 1.36 keep climbing, but by <strong>less each time</strong>.", "The p-test measures exactly that speed, and <strong>p=2</strong> sitting above 1 is the condition for a finite total."] } },
    { type:"mcq", q:"First 2 terms of Taylor series for eˣ at x=0:", options:["2","0","1"], correct:2,
      explanation:"The expansion of eˣ begins 1+x, which is the straight line that touches the curve at the origin, since e⁰ and its slope there are both <strong>1</strong>. Putting x=0 into 1+x removes the linear term and leaves that constant, so the value asked for is <strong>1</strong>.", skill:"taylor-series", difficulty:3, hint:"Write out the first two terms symbolically first (1 + x), then substitute x=0.", visual:"sequence-dots",
      point:"The opening terms of a Taylor series at zero are chosen to copy the function's height and slope at that single point.",
      viz:{ kind:"plot", f:x=>Math.exp(x), g:x=>1+x, dashG:true, xmin:-2, xmax:2, marks:[{ x:0, y:1, label:"(0, 1)" }] },
      why:{"0": "first-term-not-counted"},
      how:{ steps:["The expansion opens <strong>1+x</strong>, the straight line that touches the curve at the origin, since e⁰ and the slope there are both 1.", "Putting x=0 into 1+x removes the linear term and leaves the constant <strong>1</strong>."] } },
    { type:"mcq", q:"The geometric series ∑(1/3)ⁿ (n from 0) converges to:", options:["3/2","3","1/2","∞"], correct:0,
      explanation:"Because n begins at <strong>0</strong>, the opening term is (1/3)⁰=1 and every later term is a third of its predecessor. The running totals 1, 1.33, 1.44 close on S=a₁/(1−r)=1/(2/3)=<strong>3/2</strong>, approaching it from below without ever reaching 3.", skill:"geometric-series", difficulty:2, hint:"Use S=a₁/(1−r) with the first term corresponding to n=0.", visual:"sequence-dots",
      point:"Where the index starts decides the first term, and the first term is the whole scale of a geometric total.",
      viz:{ kind:"sequence", terms:[1, 1.333, 1.444, 1.481, 1.494, 1.498], highlight:[5] },
      why:{"1/2": "first-term-not-counted", "∞": "endless-means-unbounded"},
      how:{ steps:["The index starts at <strong>0</strong>, so the opening term is (1/3)⁰=1 and not 1/3.", "Every later term is a third of the one before, so the running totals 1, 1.33, 1.44 close in from below.", "With a₁=1 and r=1/3 the form a₁/(1−r) gives 1/(2/3)=<strong>3/2</strong>, never the 3 standing beside it."] } },
  ],
  7: [
    { type:"mcq", q:"lim(x→2) (x²−4)/(x−2):", options:["4","0","undefined","2"], correct:0,
      explanation:"Substituting 2 gives 0/0, which reports that both parts vanish together rather than that the ratio is meaningless. The numerator factors as (x−2)(x+2), so for every x other than 2 the expression is simply <strong>x+2</strong>, and agreeing with that line everywhere nearby forces the limit to be 2+2=<strong>4</strong>.", skill:"limit-by-factoring", difficulty:2,
      hint:"It's a 0/0 form: factor the numerator as a difference of squares and cancel first.", visual:"approaching-point",
      point:"Cancelling a factor changes the function at exactly one point, and that one point is the only place a limit never looks.",
      viz:{ kind:"plot", f:x=>(x*x-4)/(x-2), xmin:-2, xmax:6, marks:[{ x:2, y:4, label:"4", open:true }] },
      why:{"0": "a-zero-in-the-fraction-makes-it-zero", "2": "limit-is-the-approach-point", "undefined": "limit-is-the-value-at-the-point"},
      how:{ steps:["Substituting 2 gives <strong>0/0</strong>, which reports that both parts vanish together rather than that the ratio is meaningless.", "The numerator factors as (x−2)(x+2), so for every x other than 2 the expression is simply <strong>x+2</strong>.", "Agreeing with that line everywhere nearby forces the limit to 2+2=<strong>4</strong>."] } },
    { type:"mcq", q:"lim(x→∞) 1/x =", options:["0","1","∞"], correct:0,
      explanation:"The numerator is fixed at 1 while the denominator grows past every bound, so the value falls from 1 at x=1 to <strong>0.2</strong> at x=5 and 0.05 at x=20. Any target above zero is eventually undercut and never regained, which leaves <strong>0</strong> as the only value the curve settles towards.", skill:"limit-at-infinity", difficulty:1, championMove:"Plugging in huge numbers (x=1000000...) to 'see' the pattern works, but it's slow and unreliable. The real move: recognize that ANY positive power of x in the denominator forces the whole fraction toward 0 as x→∞. No calculation needed, just the shape of the expression.",
      hint:"Ask what a fraction with a fixed numerator and an ever-growing denominator approaches.", visual:"approaching-point",
      point:"A limit of zero does not mean the expression ever reaches zero, only that no gap above zero survives.",
      viz:{ kind:"plot", f:x=>1/x, xmin:0.5, xmax:22, ymin:-0.3, ymax:2.2, hlines:[0], marks:[{ x:1, y:1, label:"1" }, { x:5, y:0.2, label:"0.2" }, { x:20, y:0.05, label:"0.05" }] },
      why:{"1": "one-coefficient-instead-of-the-ratio", "∞": "x-grows-so-the-expression-grows"},
      how:{ steps:["The top is pinned at 1 while the bottom grows past every bound, so the quotient can only shrink: <strong>0.2</strong> at x=5, 0.05 at x=20.", "Any target above zero is eventually undercut and never regained, which leaves <strong>0</strong> as the only value left to settle on."] } },
    { type:"mcq", q:"lim(x→0) sin(x)/x =", options:["0","1","undefined"], correct:1,
      explanation:"Both parts vanish at 0, so the ratio is decided by how fast each one shrinks rather than by either one alone. The sine curve leaves the origin with slope <strong>1</strong> and the line x has slope 1 too, so the two shrink at a matching rate and the quotient approaches <strong>1</strong> from both sides while remaining undefined at 0 itself.", skill:"standard-limits", difficulty:2,
      hint:"This is one of the standard limits worth memorizing: think squeeze theorem, not direct substitution.", visual:"approaching-point",
      point:"Near zero an angle and its sine differ by less than any fraction you care to name, which is why their ratio closes on one.",
      viz:{ kind:"plot", f:x=>Math.sin(x)/x, xmin:-10, xmax:10, ymin:-0.4, ymax:1.25, hlines:[1], marks:[{ x:0, y:1, label:"1", open:true }] },
      why:{"0": "a-zero-in-the-fraction-makes-it-zero", "undefined": "limit-is-the-value-at-the-point"},
      how:{ steps:["Both parts vanish at 0, so the ratio is decided by how fast each one shrinks rather than by either one alone.", "The sine curve leaves the origin with slope <strong>1</strong> and the line x has slope 1 too, so the two shrink at a matching rate.", "The quotient therefore approaches <strong>1</strong> from both sides while remaining undefined at 0 itself."] } },
    { type:"mcq", q:"A function is continuous at x=a if:", correct:0, why:{"f(a) is undefined": "continuity-is-about-being-defined", "f has a jump at a": "continuity-is-about-being-defined"},
      options:["lim(x→a)f(x)=f(a)","f(a) is undefined","f has a jump at a"],
      explanation:"A limit can exist while f(a) is missing altogether or sits somewhere else entirely, so the limit on its own rules out neither a hole nor a jump. Continuity asks for both quantities to be present and identical, which is exactly what <strong>lim(x→a)f(x)=f(a)</strong> records, while an undefined f(a) or a jump each name a way that agreement fails.", skill:"continuity", difficulty:1,
      hint:"Continuity ties together two things: what the function approaches, and what it actually equals there.", visual:"approaching-point",
      point:"Continuity is an agreement between two separate facts, the value a function approaches and the value it actually takes.",
      viz:{ kind:"plot", f:x=>x*x-2*x, xmin:-2, xmax:4, vlines:[2], marks:[{ x:2, y:0, label:"f(a) = lim" }] },
      how:{ facts:[{ term:"f(a) undefined", does:"Leaves a hole", note:"the limit can exist with nothing there to match" }, { term:"f jumps at a", does:"Breaks the agreement", note:"both numbers exist and they differ" }, { term:"lim(x→a)f(x)=f(a)", does:"Records the agreement", note:"both present and <strong>identical</strong>, which is continuity", color:"sage" }] } },
    { type:"mcq", q:"lim(x→∞) (2x+1)/(x+3) =", options:["1","2","∞"], correct:1,
      explanation:"Dividing through by x turns the fraction into (2+1/x)/(1+3/x), where the added pieces are the only parts that still depend on x. Both of those shrink to nothing as x grows, so what survives is the ratio of leading coefficients, <strong>2/1</strong>, and the curve climbs onto the line y=<strong>2</strong> from below without ever reaching it.", skill:"limit-at-infinity", difficulty:1,
      hint:"Divide every term by the highest power of x present, then see what vanishes as x→∞.", visual:"approaching-point",
      point:"At infinity a polynomial is only its leading term, because every lower power has been outgrown by the time it matters.",
      viz:{ kind:"plot", f:x=>(2*x+1)/(x+3), xmin:0, xmax:40, ymin:0, ymax:2.6, hlines:[2], marks:[{ x:2, y:1, label:"1" }, { x:37, y:1.875, label:"1.875" }] },
      why:{"1": "one-coefficient-instead-of-the-ratio", "∞": "x-grows-so-the-expression-grows"},
      how:{ steps:["Dividing through by x turns the fraction into <strong>(2+1/x)/(1+3/x)</strong>, where the added pieces are the only parts that still depend on x.", "Both of those shrink to nothing as x grows, so what survives is the ratio of leading coefficients, <strong>2/1</strong>.", "The curve climbs onto the line y=<strong>2</strong> from below without ever reaching it."] } },
    { type:"mcq", q:"lim(x→3⁺) 1/(x−3) =", options:["∞","−∞","0"], correct:0,
      explanation:"Approaching from the right keeps x above 3, so x−3 stays positive while shrinking, and the quotient is 2 at x=3.5 and already <strong>8</strong> at x=3.125. Dividing 1 by a positive quantity that beats every bound below produces values that beat every bound above, so the limit is <strong>+∞</strong>, whereas the same sizes carry a minus sign on the left and send it to −∞.", skill:"one-sided-limits", difficulty:2,
      hint:"Check the sign of (x−3) as x approaches from the right; that sign decides +∞ or −∞.", visual:"approaching-point",
      point:"A one-sided limit is settled by a sign, since the size of the denominator sets how big the value grows and its sign sets which way.",
      viz:{ kind:"plot", f:x=>1/(x-3), xmin:0, xmax:6, ymin:-12, ymax:12, vlines:[3], marks:[{ x:3.5, y:2, label:"2" }, { x:3.125, y:8, label:"8" }, { x:2.5, y:-2, label:"−2", color:"sage" }] },
      why:{"0": "a-zero-in-the-fraction-makes-it-zero"},
      how:{ facts:[{ term:"x → 3⁺", does:"Keeps x−3 positive", note:"the quotient reads 2, then <strong>8</strong>, then past every bound" }, { term:"x → 3⁻", does:"Makes x−3 negative", note:"the same sizes arrive carrying a minus sign", color:"warm" }], note:{ label:"Why it is +∞", text:"Dividing 1 by a positive quantity that beats every bound below produces values that beat every bound above, so the limit is <strong>+∞</strong> and the left side is −∞." } } },
    { type:"mcq", q:"For f(x)=x+1 if x<1, and f(x)=3−x if x≥1, find lim(x→1) f(x):", options:["1","3","2","Does not exist (two different pieces)"], correct:2,
      explanation:"The left piece x+1 heads for 1+1=<strong>2</strong> as x rises towards 1, and the right piece 3−x heads for 3−1=2 as x falls towards 1. Those two one-sided values match, so the limit exists and equals <strong>2</strong>, and a change of formula is not by itself a break.", skill:"piecewise-limits", difficulty:2,
      hint:"Evaluate each piece as x approaches 1 from its own side, then compare the two results.", visual:"approaching-point",
      point:"Two different formulas can still describe one unbroken curve, provided they agree at the seam where the rule changes.",
      viz:{ kind:"plot", f:x=>(x<1?x+1:3-x), xmin:-2, xmax:4, vlines:[1], marks:[{ x:1, y:2, label:"2" }] },
      why:{"1": "limit-is-the-approach-point", "Does not exist (two different pieces)": "a-break-means-the-sides-disagree"},
      how:{ facts:[{ term:"x+1, from the left", does:"Rises towards 1+1", note:"the values close on <strong>2</strong>" }, { term:"3−x, from the right", does:"Falls towards 3−1", note:"the values close on 2 as well" }], note:{ label:"Why it exists anyway", text:"The two one-sided values match, so the limit exists and equals <strong>2</strong>." } } },
    { type:"mcq", q:"lim(x→0) (√(x+4)−2)/x =", options:["0.5","0","−0.25","0.25"], correct:3,
      explanation:"Multiplying top and bottom by √(x+4)+2 turns the numerator into (x+4)−4=<strong>x</strong>, which cancels the x underneath and clears the 0/0 completely. What is left is 1/(√(x+4)+2), a function with no trouble at 0 at all, so substituting gives 1/(2+2)=<strong>0.25</strong>.", skill:"limit-by-rationalizing", difficulty:3, championMove:"Rationalizing works, but there's a faster read: this expression is exactly the difference quotient [f(0+h)−f(0)]/h for f(x)=√(x+4), so the limit is simply f′(0). Since f′(x)=1/(2√(x+4)), plugging in x=0 gives 1/(2·2)=1/4 instantly, no conjugate multiplication needed.",
      hint:"It's 0/0 with a square root: multiply top and bottom by the conjugate to clear it.", visual:"approaching-point",
      point:"A square root that refuses to cancel can be moved to the other side of the fraction, where it stops being in the way.",
      viz:{ kind:"plot", f:x=>(Math.sqrt(x+4)-2)/x, xmin:-3, xmax:3, marks:[{ x:0, y:0.25, label:"0.25", open:true }] },
      why:{"0": "a-zero-in-the-fraction-makes-it-zero", "0.5": "standard-limit-recalled-not-checked"},
      how:{ steps:["Multiplying top and bottom by √(x+4)+2 turns the numerator into (x+4)−4=<strong>x</strong>, which cancels the x underneath and clears the 0/0 completely.", "What is left is 1/(√(x+4)+2), a function with no trouble at 0 at all, so substituting gives 1/(2+2)=<strong>0.25</strong>."] } },
    { type:"mcq", q:"lim(x→3) of (x²−9)/(x−3)", options:["6","0","3","9"], correct:0,
      explanation:"The numerator is a difference of squares, (x+3)(x−3), so the awkward factor sits above and below and cancels for every x apart from 3. That leaves the straight line <strong>x+3</strong> with a single point lifted out of it, and the line is at <strong>6</strong> where x is 3.", skill:"limits-factoring", difficulty:1,
      hint:"Factor the numerator as a difference of squares before you try to substitute.", visual:"approaching-point",
      point:"The value a curve is missing is the value everything around it already agrees on.",
      viz:{ kind:"plot", f:x=>(x*x-9)/(x-3), xmin:-1, xmax:7, marks:[{ x:3, y:6, label:"6", open:true }] },
      why:{"0": "a-zero-in-the-fraction-makes-it-zero", "3": "limit-is-the-approach-point"},
      how:{ steps:["The top is a difference of squares, <strong>(x+3)(x−3)</strong>, so the awkward factor sits above and below.", "It cancels everywhere except at 3 itself, leaving the line x+3 with one point lifted out, and that line reads <strong>6</strong> at x=3."] } },
    { type:"mcq", q:"lim(x→0) (1−cos x)/x² =", options:["1/2","0","1","∞"], correct:0,
      explanation:"Near zero the cosine falls away from 1 like <strong>x²/2</strong> rather than like x, so 1−cos x is of the same order as the x² beneath it and the ratio settles instead of collapsing. Writing 1−cos x as 2sin²(x/2) makes that visible, since sin(x/2)/(x/2) tends to 1 and leaves 2·(1/4)=<strong>1/2</strong>.", skill:"standard-limits-cosine", difficulty:2,
      hint:"Try the half-angle identity 1−cos x=2sin²(x/2), or apply L'Hôpital's rule twice.", visual:"approaching-point",
      point:"The power in the denominator decides the answer, because it sets the rate against which the top has to be measured.",
      viz:{ kind:"plot", f:x=>(1-Math.cos(x))/(x*x), xmin:-4, xmax:4, ymin:-0.1, ymax:0.65, hlines:[0.5], marks:[{ x:0, y:0.5, label:"1/2", open:true }] },
      why:{"0": "a-zero-in-the-fraction-makes-it-zero", "1": "standard-limit-recalled-not-checked", "∞": "bottom-to-zero-means-it-blows-up"},
      how:{ steps:["Near zero the cosine falls away from 1 like <strong>x²/2</strong> rather than like x, so 1−cos x is of the same order as the x² beneath it and the ratio settles instead of collapsing.", "The half-angle rewrite makes that visible, and since sin(x/2)/(x/2) tends to 1 it leaves 2·(1/4)=<strong>1/2</strong>."], formula:"1 − cos x = 2 sin²(x/2)", caption:"The rewrite that turns this into the sine limit you already have." } },
    { type:"mcq", q:"lim(x→∞) of (4x²+3x)/(2x²−1)", options:["−2","2","4","∞"], correct:1,
      explanation:"Dividing every term by x² leaves (4+3/x)/(2−1/x²), in which 3/x and 1/x² both vanish as x grows. Only <strong>4/2</strong> is left standing, so the curve falls from 2.35 at x=5 towards <strong>2</strong> and stays above it, since the 3x on top outweighs the −1 below.", skill:"limits-infinity", difficulty:2,
      hint:"Divide numerator and denominator by the highest power of x, then let the small terms vanish.", visual:"approaching-point",
      point:"Matching degrees turn a limit at infinity into a comparison of leading coefficients rather than of whole expressions.",
      viz:{ kind:"plot", f:x=>(4*x*x+3*x)/(2*x*x-1), xmin:2, xmax:30, ymin:0, ymax:4, hlines:[2], marks:[{ x:5, y:2.3469387755102042, label:"2.35" }, { x:30, y:2.0511395219566424, label:"2.05" }] },
      why:{"4": "one-coefficient-instead-of-the-ratio", "∞": "x-grows-so-the-expression-grows"},
      how:{ steps:["Dividing every term by x² leaves <strong>(4+3/x)/(2−1/x²)</strong>, and both of the added pieces vanish as x grows.", "The curve falls from 2.35 at x=5 towards <strong>2</strong> and stays above it, since the 3x on top outweighs the −1 below."], formula:"4/2 = 2", caption:"What a matched pair of degrees always reduces to." } },
    { type:"mcq", q:"f(x) = (x²−4)/(x−2). Is f continuous at x=2?", options:["Yes","No: removable discontinuity","No: jump","No: infinite"], correct:1,
      explanation:"At x=2 the formula returns 0/0, so f(2) does not exist and f cannot be continuous there whatever else is true. Both one-sided limits still come to <strong>4</strong>, so the break is one absent point that defining f(2)=<strong>4</strong> would mend, which is what removable means and what a jump or an infinite blow-up would never allow.", skill:"limits-continuity", difficulty:2,
      hint:"Compare whether f(2) is even defined against what the limit actually approaches.", visual:"approaching-point",
      point:"A discontinuity is classified by what the limit does there, not by the bare fact that the function has no value.",
      viz:{ kind:"plot", f:x=>(x*x-4)/(x-2), xmin:-1, xmax:5, vlines:[2], marks:[{ x:2, y:4, label:"no value", open:true }] },
      why:{"Yes": "limit-is-the-value-at-the-point", "No: jump": "a-break-means-the-sides-disagree", "No: infinite": "bottom-to-zero-means-it-blows-up"},
      how:{ steps:["At x=2 the formula returns <strong>0/0</strong>, so f(2) does not exist and f cannot be continuous there whatever else is true.", "Both one-sided limits still come to <strong>4</strong>, so nothing is torn apart and nothing blows up.", "Defining f(2)=<strong>4</strong> would mend the one absent point, which is what removable means."] } },
    { type:"mcq", q:"For lim(x→a) f(x) to exist:", options:["f(a) must be defined","Both one-sided limits must exist and be equal","f must be continuous at a","The limit must equal f(a)"], correct:1,
      explanation:"Coming in from the left the values head for <strong>3</strong> while from the right they head for 0, and no single number can be what a function approaches from both sides at once. The limit therefore fails here even though f(1) is perfectly well defined, which shows a value at the point is neither needed nor enough; only the two one-sided limits existing and <strong>agreeing</strong> settles it.", skill:"limits-definition", difficulty:1,
      hint:"A limit is about the approach from both sides; it doesn't care what happens exactly at the point.", visual:"approaching-point",
      point:"A limit is a claim about two approaches agreeing, and nothing about the point itself belongs to that claim.",
      viz:{ kind:"plot", f:x=>(x<1?x+2:x-1), xmin:-2, xmax:4, vlines:[1], marks:[{ x:1, y:3, label:"3", open:true }, { x:1, y:0, label:"0", color:"sage" }] },
      why:{"f(a) must be defined": "limit-is-the-value-at-the-point", "f must be continuous at a": "a-break-means-the-sides-disagree", "The limit must equal f(a)": "limit-is-the-value-at-the-point"},
      how:{ steps:["Coming in from the left the values head for <strong>3</strong> while from the right they head for 0, and no single number can be both.", "The limit fails here even though f(1) is perfectly well defined, so a value at the point is neither needed nor enough.", "Only the two one-sided limits existing and <strong>agreeing</strong> settles it."] } },
    { type:"mcq", q:"lim(x→0) of (1−cos x)/x using L'Hôpital:", options:["0.5","1","0","undefined"], correct:2,
      explanation:"Substituting 0 gives 0/0, so the rule applies and the ratio may be replaced by <strong>sin(x)/1</strong>, which has no difficulty at 0. That returns <strong>0</strong>, and since 1−cos x thins out faster than x does, dividing by x alone leaves nothing behind.", skill:"limits-lhopital", difficulty:3,
      hint:"Confirm it's 0/0, then differentiate numerator and denominator separately before substituting.", visual:"approaching-point",
      point:"L'Hôpital swaps a ratio of two shrinking quantities for a ratio of the rates at which they shrink.",
      viz:{ kind:"plot", f:x=>(1-Math.cos(x))/x, xmin:-4, xmax:4, marks:[{ x:0, y:0, label:"0", open:true }] },
      why:{"1": "standard-limit-recalled-not-checked", "0.5": "standard-limit-recalled-not-checked", "undefined": "limit-is-the-value-at-the-point"},
      how:{ steps:["Substituting 0 gives <strong>0/0</strong>, so the rule applies and the ratio may be replaced by the two derivatives.", "Those give <strong>sin(x)/1</strong>, which has no difficulty at 0 at all.", "It returns <strong>0</strong>, and since 1−cos x thins out faster than x does, dividing by x alone leaves nothing behind."], note:{ label:"Check the form first", text:"The rule is only licensed once the substitution really has produced 0/0 or ∞/∞." } } },
  ],
  8: [
    { type:"mcq", q:"sin(30°) =", options:["0.866","0.707","1","0.5"], correct:3,
      explanation:"At 30° the radius has turned only a sixth of the way round, so the point it reaches sits low on the circle, at a height of <strong>0.5</strong>. That height is the short leg of the 30-60-90 triangle whose hypotenuse is the radius of length 1, and the short leg is always half the hypotenuse, which fixes the value at a half with no calculator involved. The 0.866 on offer is the horizontal reach at the same angle, not the height.", skill:"standard-angles", difficulty:1,
      hint:"Recall the 30-60-90 triangle ratios rather than reaching for a calculator.", visual:"unit-circle",
      point:"Sine is the height of the point on the unit circle, so a small angle gives a small number.",
      viz:{ kind:"unitcircle", angle:30 },
      why:{"1": "triangle-side-before-scaling", "0.866": "reads-the-other-coordinate", "0.707": "one-triangle-for-every-angle"},
      how:{ steps:["At 30° the radius has turned only a sixth of the way round, so its point reaches a height of <strong>0.5</strong>.", "That height is the short leg of a 30-60-90 triangle whose hypotenuse is the radius 1, and a short leg is always <strong>half the hypotenuse</strong>."], note:{ label:"The other coordinate", text:"0.866 is the horizontal reach at 30°, not the height." } } },
    { type:"mcq", q:"sin²(x)+cos²(x) =", options:["1","0","2"], correct:0,
      explanation:"Cosine and sine are defined as the two coordinates of a point on a circle of radius <strong>1</strong>, so that point obeys x²+y²=1 wherever it sits. At 120° those coordinates are −0.5 and 0.87, and squaring removes the sign, so 0.25+0.75 still comes to 1 and no choice of x can shift the total.", skill:"pythagorean-identity", difficulty:1,
      hint:"Think of a point on the unit circle: its coordinates are (cosθ, sinθ).", visual:"unit-circle",
      point:"The identity is Pythagoras written in trigonometric letters, so it cannot fail for any angle.",
      viz:{ kind:"unitcircle", angle:120 },
      why:{"0": "identity-not-a-constant", "2": "identity-not-a-constant"},
      how:{ formula:"x² + y² = 1", caption:"The circle of radius 1, whose two coordinates are exactly cos x and sin x.", note:{ label:"So the total cannot move", text:"At 120° the coordinates are −0.5 and 0.87, and squaring removes the sign, so 0.25+0.75 is still <strong>1</strong>." } } },
    { type:"mcq", q:"cos(60°) =", options:["0.5","0.866","1.732","0.707"], correct:0,
      explanation:"At 60° the radius is already steep, so its horizontal reach is short and its point sits at (0.5, 0.87). That reach of <strong>0.5</strong> is the same short leg that gives sin(30°) its value, because 30° and 60° are the two acute angles of one triangle and changing which one you measure from swaps opposite for adjacent.", skill:"standard-angles", difficulty:1,
      hint:"Use the same 30-60-90 triangle that gives sin(30°); cos(60°) shares that ratio.", visual:"unit-circle",
      point:"Cosine measures horizontal reach, so it shrinks as the angle climbs towards the top of the circle.",
      viz:{ kind:"unitcircle", angle:60 },
      why:{"0.866": "reads-the-other-coordinate", "1.732": "triangle-side-before-scaling", "0.707": "one-triangle-for-every-angle"},
      how:{ facts:[{ term:"cos(60°)", does:"Reads the reach", note:"adjacent over hypotenuse" }, { term:"sin(30°)", does:"Reads the height", note:"opposite over hypotenuse" }], steps:["Both live on one triangle, because 30° and 60° are its <strong>two acute angles</strong>, and measuring from the other one swaps opposite for adjacent.", "So the steep radius at 60° reaches only <strong>0.5</strong> across, putting its point at (0.5, 0.87)."] } },
    { type:"mcq", q:"tan(x) is defined as:", options:["sin(x)/cos(x)","cos(x)/sin(x)","1/sin(x)"], correct:0,
      explanation:"The radius drawn at 63.43° reaches <strong>0.45</strong> across while climbing 0.89, twice as far up as along, and tan is that climb divided by that reach. Because the reach is cos(x) and it sits underneath, the ratio grows without bound as the radius nears vertical and cos(x) falls to nothing, which is why tan(90°) does not exist.", skill:"tan-definition", difficulty:1,
      hint:"tan is built directly from sine and cosine: recall the ratio, not a separate formula.", visual:"unit-circle",
      point:"Tangent is a ratio of the other two, which is why it has no ceiling of 1 and breaks where cosine dies.",
      viz:{ kind:"unitcircle", angle:63.43 },
      why:{"cos(x)/sin(x)": "ratio-either-way-up"},
      how:{ steps:["The radius at 63.43° reaches <strong>0.45</strong> across while climbing 0.89, twice as far up as along.", "Tangent is that climb divided by that reach, which puts sin(x) on top and cos(x) <strong>underneath</strong>.", "As the radius nears vertical the reach falls to nothing, and a denominator of nothing is why <strong>tan(90°)</strong> does not exist."], formula:"tan(x) = sin(x) / cos(x)", caption:"The climb over the reach, at any angle." } },
    { type:"mcq", q:"sin(45°) =", options:["0.5","0.707107","1.414214","1"], correct:1,
      explanation:"At 45° the point sits at (0.71, 0.71), the two coordinates equal because the triangle underneath is isosceles. Both then have to satisfy 2·sin²(45°)=1 on the unit circle, so sin(45°)=1/√2=<strong>0.707107</strong>. The 1.414214 on offer is the hypotenuse of that triangle before it is scaled down, and no sine can exceed 1.", skill:"standard-angles", difficulty:1,
      hint:"Use the 45-45-90 triangle where both legs equal 1, then find the hypotenuse.", visual:"unit-circle",
      point:"A 45° angle splits the right angle evenly, so height and reach have to come out equal.",
      viz:{ kind:"unitcircle", angle:45 },
      why:{"1": "triangle-side-before-scaling", "0.5": "one-triangle-for-every-angle", "1.414214": "triangle-side-before-scaling"},
      how:{ steps:["Equal coordinates turn the identity into <strong>2·sin²(45°)=1</strong>, since both squares are the same.", "Halving and taking the root gives 1/√2=<strong>0.707107</strong>, the shared value at (0.71, 0.71).", "The 1.414214 on offer is that triangle's hypotenuse before it is scaled down, and no sine can exceed <strong>1</strong>."] } },
    { type:"mcq", q:"If sin(x)=0.6 and cos(x)=0.8, find sin(2x).", options:["0.48","0.28","0.96","0.24"], correct:2,
      explanation:"Expanding sin(x+x) with the addition rule gives sin(x)cos(x)+cos(x)sin(x), so sin(2x)=2sin(x)cos(x) and the two given coordinates are all the ingredients there are. Multiplying them, 2(0.6)(0.8)=<strong>0.96</strong>, which is the height of the doubled angle 73.74° on the circle, near the top because 2x has swung past 45°. Doubling 0.6 instead would give 1.2, a value no sine can reach.", skill:"double-angle", difficulty:2, championMove:"Spot that 0.6 and 0.8 are the legs of a scaled 3-4-5 right triangle (sin x=3/5, cos x=4/5), a pattern worth memorizing so you can compute 2·(3/5)·(4/5)=24/25=0.96 mentally instead of multiplying decimals.",
      hint:"Use the double-angle identity sin(2x)=2sin(x)cos(x) directly with the given values.", visual:"unit-circle",
      point:"Doubling an angle does not double its sine, because the sine of a sum mixes both coordinates.",
      viz:{ kind:"unitcircle", angle:73.74 },
      why:{"0.48": "double-angle-drops-the-two"},
      how:{ steps:["Expanding sin(x+x) with the addition rule gives sin(x)cos(x)+cos(x)sin(x), so sin(2x)=<strong>2sin(x)cos(x)</strong>.", "The two coordinates given are all the ingredients that needs, and 2(0.6)(0.8)=<strong>0.96</strong>.", "That is the height at the doubled angle <strong>73.74°</strong>, near the top because 2x has swung past 45°."], note:{ label:"The tempting shortcut", text:"Doubling 0.6 instead would give 1.2, a value no sine can reach." } } },
    { type:"mcq", q:"In a triangle, angle A=30°, angle B=45°, and the side a opposite A has length 10. Find the length of side b opposite B (to 2 decimal places).", options:["7.07","3.54","10","14.14"], correct:3,
      explanation:"Both a/sin(A) and b/sin(B) equal the diameter of the circle through all three vertices, so they equal each other and b=10·sin(45°)/sin(30°). Since sin(45°)=0.7071 stands above sin(30°)=0.5, that fraction exceeds 1 and b comes out at <strong>14.14</strong>, longer than the 10 lying opposite the smaller angle.", skill:"law-of-sines", difficulty:2,
      hint:"Set up a/sin(A) = b/sin(B) and solve for the unknown side.", visual:"triangle-construction",
      point:"In any triangle the bigger angle faces the longer side, and the sine rule is the exact version of that.",
      viz:{ kind:"triangle", a:10, b:14.1421, c:19.3185, labels:{ a:"a=10", b:"b=14.14", c:"c=19.32" } },
      why:{"7.07": "ratio-either-way-up"},
      how:{ formula:"a / sin(A) = b / sin(B)", caption:"Both ratios are the diameter of the circle through all three vertices.", steps:["Rearranged, that reads b=10·sin(45°)/sin(30°), and every quantity in it is given.", "Since sin(45°)=0.7071 stands above sin(30°)=0.5, the fraction exceeds 1 and b comes out at <strong>14.14</strong>."] } },
    { type:"mcq", q:"Simplify (1−cos(2x))/sin(2x):", options:["tan(x)","cot(x)","2tan(x)"], correct:0,
      explanation:"Writing cos(2x)=1−2sin²(x) turns the numerator into 2sin²(x), while sin(2x)=2sin(x)cos(x) gives the denominator the same factor of 2sin(x). Cancelling it wherever sin(x) is not zero leaves sin(x)/cos(x), which is <strong>tan(x)</strong>, and the original quotient plotted against tan(x) lies on top of it everywhere the expression is defined.", skill:"identity-simplification", difficulty:3,
      hint:"Rewrite both cos(2x) and sin(2x) using double-angle identities in terms of sin(x) and cos(x).", visual:"unit-circle",
      point:"A quotient of double angles usually collapses once both are rewritten in the single angle.",
      viz:{ kind:"plot", f:x=>(1-Math.cos(2*x))/Math.sin(2*x), g:x=>Math.tan(x), dashG:true, xmin:-1.2, xmax:1.2, ymin:-4, ymax:4, marks:[{ x:1, y:1.5574077246549023, label:"tan(1)" }] },
      why:{"cot(x)": "ratio-either-way-up", "2tan(x)": "double-angle-drops-the-two"},
      how:{ steps:["Writing cos(2x)=1−2sin²(x) turns the numerator into <strong>2sin²(x)</strong>.", "The denominator sin(2x)=2sin(x)cos(x) carries that very same factor of <strong>2sin(x)</strong>.", "Cancelling it leaves sin(x)/cos(x), which is <strong>tan(x)</strong>, and the plotted quotient lies on top of tan(x) everywhere."], note:{ label:"Where the cancelling is legal", text:"Only where sin(x) is not zero, which is exactly where the original quotient is defined." } } },
    { type:"mcq", q:"At θ=180°, cos(θ) = ?", options:["−1","0","1","−1/2"], correct:0,
      explanation:"Half a turn carries the radius to the far left of the circle, landing on the point (−1, 0). Cosine reads off the first coordinate, so cos(180°)=<strong>−1</strong> while sine reads the second and is 0, and that pair is what makes 180° the angle at which a direction reverses.", skill:"unit-circle", difficulty:1,
      hint:"Picture where 180° lands on the unit circle.", visual:"unit-circle",
      point:"Cosine is a coordinate, not a length, so it is free to be negative.",
      viz:{ kind:"unitcircle", angle:180 },
      why:{"0": "reads-the-other-coordinate", "1": "first-quadrant-is-the-whole-circle"},
      how:{ facts:[{ term:"Half a turn", does:"Lands at the far left", note:"the point (−1, 0)" }, { term:"cos(θ)", does:"Reads the first coordinate", note:"so it returns <strong>−1</strong>" }, { term:"sin(θ)", does:"Reads the second", note:"so it returns 0" }], note:{ label:"What that pair means", text:"(−1, 0) is the starting direction exactly reversed, which is what half a turn does." } } },
    { type:"mcq", q:"sin(30°) = ? (enter as decimal)", options:["0.5","0.867","1","0.3"], correct:0,
      explanation:"Folding an equilateral triangle down the middle leaves a right triangle whose shortest side is half the original side, and that half measured against the whole is precisely what sin(30°) reports. The ratio is therefore <strong>0.5</strong> with nothing lost to rounding, unlike 0.867, which is a truncated version of the cosine at the same angle.", skill:"special-angles", difficulty:1,
      hint:"Same standard angle as before: recall the 30-60-90 triangle ratio.", visual:"unit-circle",
      point:"Half the hypotenuse is a ratio, so this decimal is exact rather than rounded.",
      viz:{ kind:"unitcircle", angle:30 },
      why:{"1": "triangle-side-before-scaling", "0.867": "reads-the-other-coordinate"},
      how:{ steps:["Folding an equilateral triangle down the middle leaves a right triangle whose shortest side is <strong>half</strong> the original side.", "That half measured against the whole side is exactly what sin(30°) reports, so the value is <strong>0.5</strong> with nothing lost to rounding.", "The 0.867 on offer is a truncated cosine at the same angle, not a sine at all."] } },
    { type:"mcq", q:"sin²(θ)+cos²(θ) = ?", options:["1","0","sin(2θ)","2"], correct:0,
      explanation:"At 53.13° the coordinates are 0.6 and 0.8, and 0.36+0.64 comes to <strong>1</strong>. Any other angle slides the point along the same circle of radius 1, so the two squares trade size between them while their total stays pinned by the radius.", skill:"pythagorean-identity", difficulty:1,
      hint:"This identity holds for every angle; think about the unit circle definition.", visual:"unit-circle",
      point:"An identity that holds for every angle is a statement about the circle, not about the angle.",
      viz:{ kind:"unitcircle", angle:53.13 },
      why:{"0": "identity-not-a-constant", "2": "identity-not-a-constant", "sin(2θ)": "identity-not-a-constant"},
      how:{ facts:[{ term:"cos²θ", does:"Shrinks as θ climbs", note:"0.36 at 53.13°" }, { term:"sin²θ", does:"Grows by just as much", note:"0.64 at the same angle" }, { term:"The total", does:"Never moves", note:"0.36+0.64 comes to <strong>1</strong>, pinned by the radius", color:"sage" }] } },
    { type:"mcq", q:"Period of y=sin(3x): period = ?", options:["6.283","2.094","18.850","0.477"], correct:1,
      explanation:"A sine completes one cycle when its own input has travelled 2π, and here the input is 3x, so x need only travel a third as far. The period is therefore 2π/3=<strong>2.094</strong>, which the graph shows by fitting three whole waves into the span where the dashed sin(x) fits one.", skill:"trig-graphs", difficulty:2,
      hint:"The period formula is 2π divided by the coefficient of x inside the sine.", visual:"wavy-curve",
      point:"A coefficient inside the sine speeds the angle up, so the wave finishes sooner.",
      viz:{ kind:"plot", f:x=>Math.sin(3*x), g:x=>Math.sin(x), dashG:true, xmin:0, xmax:6.283185307179586, vlines:[2.0943951023931953], marks:[{ x:0, y:0, label:"0" }, { x:2.0943951023931953, y:0, label:"2.094" }] },
      why:{"6.283": "operations-split-over-sums", "0.477": "ratio-either-way-up"},
      how:{ steps:["A sine finishes one cycle when its own input has travelled <strong>2π</strong>, and the input here is 3x.", "So x itself need travel only a third as far, putting the period at <strong>2.094</strong> and fitting three whole waves where the dashed sin(x) fits one."], formula:"period = 2π / b", caption:"For y=sin(bx), whatever b happens to be." } },
    { type:"mcq", q:"sin(x)=√3/2 in [0,2π). How many solutions?", options:["2","1","4","Infinitely many"], correct:0,
      explanation:"Laying y=√3/2 across one full turn cuts the curve on the way up and again on the way down, since the wave climbs to 1 and falls back through the very same height. Those crossings sit at π/3 and at π−π/3=2π/3, giving <strong>2</strong> solutions, and no more, because the curve spends the rest of the interval below the axis.", skill:"trig-equations", difficulty:2,
      hint:"Sine is positive in two quadrants within one full revolution. Which ones?", visual:"unit-circle",
      point:"A horizontal line meets a full sine wave twice whenever its height sits strictly between 0 and 1.",
      viz:{ kind:"plot", f:x=>Math.sin(x), xmin:0, xmax:6.283185307179586, hlines:[0.8660254037844386], marks:[{ x:1.0471975511965976, y:0.8660254037844386, label:"π/3" }, { x:2.0943951023931953, y:0.8660254037844386, label:"2π/3" }] },
      why:{"1": "first-quadrant-is-the-whole-circle"},
      how:{ steps:["The wave climbs to 1 and falls back through the very same height, so the line <strong>√3/2</strong> is cut once going up and once coming down.", "Those crossings sit at π/3 and at π−π/3=2π/3, which makes <strong>2</strong> solutions."], note:{ label:"Why there are no more", text:"Through the rest of the interval the curve is below the axis, where a positive height cannot be matched." } } },
    { type:"mcq", q:"Law of Cosines: a²=b²+c²−2bc·cosA. When A=90°, this becomes:", options:["a²=b²+c²","a=b+c","a²=b²+c²+2bc","a²=b²−c²"], correct:0,
      explanation:"The term −2bc·cosA carries the entire dependence on the angle, and cos(90°)=<strong>0</strong> multiplies it away. What survives is a²=b²+c², which is why the 3-4-5 triangle drawn here satisfies 25=9+16: its largest angle is exactly the one at which the correction vanishes.", skill:"law-of-cosines", difficulty:2,
      hint:"Substitute A=90° into the law of cosines and see which term vanishes.", visual:"triangle-construction",
      point:"Pythagoras is not a separate theorem, it is the law of cosines with its correction switched off.",
      viz:{ kind:"triangle", a:5, b:3, c:4 },
      why:{"a=b+c": "operations-split-over-sums", "a²=b²+c²+2bc": "operations-split-over-sums"},
      how:{ steps:["The term −2bc·cosA carries the whole dependence on the angle, and cos(90°)=<strong>0</strong> multiplies it away.", "What survives is <strong>a²=b²+c²</strong>, which is why the 3-4-5 triangle satisfies 25=9+16."] } },
    { type:"mcq", q:"e^(iπ) + 1 = ?", options:["0","2","−2","i"], correct:0,
      explanation:"Euler's formula reads e^(iθ)=cosθ+i·sinθ, so the exponent iπ lands the result at the angle π on the unit circle, where the coordinates are −1 and 0. That point is the real number <strong>−1</strong>, and adding 1 to it leaves 0.", skill:"eulers-formula", difficulty:3,
      hint:"Apply Euler's formula e^(iθ)=cosθ+i·sinθ at θ=π.", visual:"complex-plane",
      point:"Raising e to an imaginary power rotates rather than grows, which is how the result turns negative.",
      viz:{ kind:"complexplane", points:[{ re:-1, im:0, label:"e^(iπ) = −1" }], showModulus:true },
      why:{"2": "first-quadrant-is-the-whole-circle"},
      how:{ formula:"e^(iθ) = cosθ + i·sinθ", caption:"Euler's formula, which reads an exponent as an angle.", steps:["At θ=π that angle lands on the far left of the unit circle, where the coordinates are <strong>−1</strong> and 0.", "With no imaginary part left, the point is the real number −1, and adding 1 leaves <strong>0</strong>."] } },
    { type:"mcq", q:"sin(2θ) = ?", options:["2sinθcosθ","sin²θ+cos²θ","2sinθ","sinθcosθ"], correct:0,
      explanation:"Setting A=B=θ in sin(A+B)=sinA·cosB+cosA·sinB produces two identical products, so sin(2θ)=<strong>2sinθcosθ</strong>. The graphs settle the rival answer: sin(2θ) peaks at θ=π/4, where sinθ has only reached 0.71, and it is back at zero by π/2, where 2sinθ would read 2.", skill:"double-angle-formulas", difficulty:2,
      hint:"Recall which double-angle identity applies to sine specifically.", visual:"unit-circle",
      point:"The 2 is a factor of the angle, not of the sine, and the identity is what translates between them.",
      viz:{ kind:"plot", f:x=>Math.sin(2*x), g:x=>Math.sin(x), dashG:true, xmin:0, xmax:6.283185307179586, marks:[{ x:0.7853981633974483, y:1, label:"1" }, { x:1.5707963267948966, y:0, label:"0" }] },
      why:{"sin²θ+cos²θ": "identity-not-a-constant", "2sinθ": "operations-split-over-sums", "sinθcosθ": "double-angle-drops-the-two"},
      how:{ steps:["Setting A=B=θ in sin(A+B)=sinA·cosB+cosA·sinB produces two identical products.", "Adding them gives sin(2θ)=<strong>2sinθcosθ</strong>.", "The graphs settle the rival: sin(2θ) peaks at θ=π/4 where sinθ has only reached <strong>0.71</strong>, and it is back at zero by π/2 where 2sinθ would read 2."] } },
  ],
  9: [
    { type:"mcq", q:"Distance between (0,0) and (3,4):", options:["25","7","5","1"], correct:2,
      explanation:"The two points differ by 3 across and 4 up, so the segment joining them is the hypotenuse of a right triangle with those legs. Squaring and adding gives 9+16=25, and the distance is the root of that, so it is <strong>5</strong>, the 3-4-5 triangle turning up because the legs made it, not by luck.", skill:"distance-formula", difficulty:1,
      hint:"Use the distance formula √((x₂−x₁)²+(y₂−y₁)²); notice the classic triangle it forms.", visual:"coordinate-plane",
      point:"A distance in the plane is Pythagoras wearing coordinates: the gaps across and up are the two legs.",
      viz:{ kind:"plot", f:x => (4 * x) / 3, xmin:-2, xmax:8, ymin:-2, ymax:6, vlines:[3], marks:[{ x:0, y:0, label:"(0,0)" }, { x:3, y:4, label:"(3,4)", color:"sand" }] },
      why:{"7": "distance-adds-the-legs", "25": "forgets-to-take-root"},
      how:{ steps:["The two points differ by 3 across and 4 up, so the segment joining them is the hypotenuse of a right triangle with those legs.", "Squaring and adding gives 9+16=<strong>25</strong>, and the distance is the root of that total.", "The root closes at <strong>5</strong>, the familiar 3-4-5 triangle."], note:{ label:"Where the 3-4-5 came from", text:"The legs made it, so it is a consequence of the coordinates rather than something lucky you spotted." } } },
    { type:"mcq", q:"Slope of the line through (1,2) and (3,6):", options:["2","4","0.5"], correct:0,
      explanation:"Moving from (1,2) to (3,6) the x advances by 2 while the y climbs by 4, and slope is defined as that climb divided by that run. The quotient is <strong>2</strong>, so the line gains two units of height for every single unit right, which is why the same value comes back from any other pair of its points.", skill:"slope-formula", difficulty:1,
      hint:"Slope is rise over run: (y₂−y₁)/(x₂−x₁).", visual:"coordinate-plane",
      point:"Slope is a rate, not a length: it records climb per unit travelled sideways, so it never depends on how far you go.",
      viz:{ kind:"plot", f:x => 2 * x, xmin:-5.1, xmax:9.1, ymin:-1, ymax:7, marks:[{ x:1, y:2, label:"(1,2)" }, { x:3, y:6, label:"(3,6)", color:"sand" }] },
      why:{"4": "slope-skips-the-division", "0.5": "slope-upside-down"},
      how:{ steps:["Moving from (1,2) to (3,6) the x advances by 2 while the y climbs by 4.", "Slope is that climb divided by that run, so it is <strong>2</strong>, two units of height for every single unit right.", "Any other pair of points on the line divides a proportionally larger rise by a proportionally larger run and returns the same 2."] } },
    { type:"mcq", q:"Midpoint of (2,4) and (6,8): x-coordinate", options:["8","2","6","4"], correct:3,
      explanation:"Halfway along the segment means halfway in each direction independently, so the x of the midpoint is the average of 2 and 6, which is <strong>4</strong>. The y's average to 6 by the same rule, and because neither average consults the other, the 4 was already settled before the 6 was worked out.", skill:"midpoint-formula", difficulty:1,
      hint:"Average the x-coordinates of the two endpoints.", visual:"coordinate-plane",
      point:"The two coordinates of a midpoint are averaged separately, so a question about x never needs the y at all.",
      viz:{ kind:"plot", f:x => x + 2, xmin:-4.9, xmax:12.9, ymin:-1, ymax:9, vlines:[4], marks:[{ x:2, y:4, label:"(2,4)" }, { x:4, y:6, label:"(4,6)", color:"sand" }, { x:6, y:8, label:"(6,8)" }] },
      why:{"2": "answer-is-already-on-the-page", "6": "answer-is-already-on-the-page", "8": "skips-the-halving"},
      how:{ facts:[{ term:"x: 2 and 6", does:"Meet at <strong>4</strong>", note:"the average of the two ends" }, { term:"y: 4 and 8", does:"Meet at 6", note:"the same rule, worked on its own" }] } },
    { type:"mcq", q:"Equation y=2x+3 has y-intercept:", options:["3","2","0"], correct:0,
      explanation:"The y-axis is the set of points whose x is zero, so the crossing is found by putting x=0 into y=2x+3, and that erases the 2x term completely. What is left is the constant <strong>3</strong>, so whenever a line already sits in the form y=mx+b the intercept can be read straight off with no rearranging.", skill:"line-equation", difficulty:1,
      hint:"In y=mx+b form, the y-intercept is just the constant term b.", visual:"coordinate-plane",
      point:"An intercept is a value of the function, not a feature of the picture: it is whatever the equation returns at x=0.",
      viz:{ kind:"plot", f:x => 2 * x + 3, xmin:-4, xmax:4, ymin:-5, ymax:11, hlines:[3], marks:[{ x:0, y:3, label:"(0,3)" }] },
      why:{"2": "coefficient-read-as-position"},
      how:{ steps:["The y-axis is where x is <strong>0</strong>, so the crossing is found by putting 0 into y=2x+3.", "That erases the 2x term and leaves the constant <strong>3</strong>, readable straight off whenever the line is already in y=mx+b form."] } },
    { type:"mcq", q:"A line passes through (2,5) with slope 3. What is its y-intercept?", options:["-1","1","11","-6"], correct:0,
      explanation:"Travelling from (2,5) back to the axis means going 2 units left, and a slope of 3 costs 3 units of height per unit left, so the line drops 6 over that stretch. Starting at 5 and losing 6 lands the crossing at <strong>−1</strong>, which is the constant that y=3x−1 shows once the point-slope form is tidied up.", skill:"point-slope-form", difficulty:1,
      hint:"Use point-slope form first, then rearrange into y=mx+b to read off b.", visual:"coordinate-plane",
      point:"One point and a slope pin a line down entirely, so the intercept is not extra information but something already decided.",
      viz:{ kind:"plot", f:x => 3 * x - 1, xmin:-3, xmax:5, ymin:-8, ymax:12, marks:[{ x:2, y:5, label:"(2,5)" }, { x:0, y:-1, label:"(0,−1)", color:"sand" }] },
      why:{"-6": "stops-before-last-step"},
      how:{ steps:["Reaching the axis from (2,5) means travelling <strong>2</strong> units left.", "A slope of 3 costs 3 units of height per unit travelled, so that stretch gives up <strong>6</strong>.", "Starting at 5 and losing 6 puts the crossing at <strong>−1</strong>."], formula:"y = 3x − 1", caption:"What point-slope form tidies into once b is known." } },
    { type:"mcq", q:"Which equation represents a circle with center (−1,2) and radius 5?", options:["(x+1)²+(y−2)²=25","(x−1)²+(y+2)²=25","(x+1)²+(y−2)²=5"], correct:0,
      explanation:"Every point of the circle is 5 away from (−1,2), and squaring the distance formula writes that as (x−(−1))²+(y−2)²=5². The double negative collapses into <strong>(x+1)²</strong>, and because the equation holds the squared distance fixed rather than the distance, the right-hand side is 25.", skill:"circle-equation", difficulty:2,
      hint:"Match the given center and radius into (x−h)²+(y−k)²=r², watching the sign flips.", visual:"coordinate-plane",
      point:"Standard form stores the centre as the thing you subtract, so a plus sign inside a bracket is announcing a negative coordinate.",
      viz:{ kind:"plot", f:x => 2 + Math.sqrt(25 - (x + 1) * (x + 1)), g:x => 2 - Math.sqrt(25 - (x + 1) * (x + 1)), xmin:-11.6, xmax:9.6, ymin:-4, ymax:8, hlines:[2], marks:[{ x:-1, y:2, label:"(−1,2)", color:"sand", open:true }, { x:4, y:2, label:"r=5" }] },
      why:{"(x−1)²+(y+2)²=25": "root-sign-from-bracket", "(x+1)²+(y−2)²=5": "right-side-is-the-radius"},
      how:{ steps:["Every point of the circle is 5 away from (−1,2), which the distance formula squares into (x−(−1))²+(y−2)²=5².", "The double negative collapses to <strong>(x+1)²</strong>, while the right-hand side holds the squared distance, so it reads <strong>25</strong>."], formula:"(x−h)² + (y−k)² = r²", caption:"Every circle in the plane fits this one shape." } },
    { type:"mcq", q:"Line A has slope 2/3. What slope must line B have to be perpendicular to line A?", options:["1.5","-1.5","-0.667","0.667"], correct:1,
      explanation:"A right angle between two lines forces m₁·m₂=−1, so B's slope is −1 divided by 2/3, and dividing by a fraction turns it upside down. That gives <strong>−1.5</strong>, where the flip supplies the 3/2 and the sign is what stops the product being +1 instead.", skill:"perpendicular-lines", difficulty:2, championMove:"To find a perpendicular slope instantly, flip the fraction upside down and switch its sign: no division required.",
      hint:"Perpendicular slopes are negative reciprocals of each other.", visual:"coordinate-plane",
      point:"Perpendicularity is an arithmetic condition before it is a picture: the two slopes have to multiply to −1.",
      viz:{ kind:"plot", f:x => (2 * x) / 3, g:x => -1.5 * x, dashG:true, xmin:-7.1, xmax:7.1, ymin:-4, ymax:4, marks:[{ x:3, y:2, label:"A: 2/3" }, { x:0, y:0, label:"90°", color:"sand" }] },
      why:{"1.5": "right-angle-ignores-the-minus"},
      how:{ steps:["Solving 2/3 times m = −1 for m means dividing −1 by 2/3.", "Dividing by a fraction turns it over, giving <strong>−1.5</strong>, where the flip supplies the 3/2 and the minus supplies the sign."], note:{ label:"Why 1.5 fails", text:"Flipping without the sign change makes the product +1, and +1 is not a right angle." } } },
    { type:"mcq", q:"Area of the triangle with vertices (1,2), (4,6), and (6,1):", options:["23","-11.5","11.5","5.75"], correct:2,
      explanation:"Substituting the vertices gives 1(6−1)+4(1−2)+6(2−6)=−23, and that minus sign says only that the three points were taken clockwise. The sum sizes the parallelogram spanned by two of the sides, so taking its magnitude and halving it gives <strong>11.5</strong>, the triangle being exactly half that parallelogram.", skill:"triangle-area-coordinates", difficulty:3,
      hint:"Apply the shoelace formula and don't forget to divide by 2 and take the absolute value.", visual:"coordinate-plane",
      point:"The shoelace sum measures a signed area, so a negative result records the direction the vertices were read, not a mistake.",
      viz:{ kind:"triangle", a:5.385164807134504, b:5.0990195135927845, c:5, labels:{ a:"√29", b:"√26", c:"5" } },
      why:{"23": "skips-the-halving"},
      how:{ steps:["Substituting the vertices gives 1(6−1)+4(1−2)+6(2−6), which totals <strong>−23</strong>.", "Its magnitude, 23, is the number that carries the area, so the minus is dropped rather than corrected.", "That 23 sizes the parallelogram spanned by two of the sides, and the triangle is half of it, so <strong>11.5</strong>."] } },
    { type:"mcq", q:"Distance from (0,0) to (5,12) =", options:["169","17","7","13"], correct:3,
      explanation:"The gaps are 5 across and 12 up, so the squared distance is 25+144=169. That total is a perfect square, so the root closes exactly instead of running on, and the distance is <strong>13</strong>, the 5-12-13 triple that appears whenever the legs take those sizes.", skill:"distance-formula", difficulty:1,
      hint:"Same distance formula as before: look for a Pythagorean triple.", visual:"coordinate-plane",
      point:"Recognising a Pythagorean triple converts a square root into a fact you already hold.",
      viz:{ kind:"plot", f:x => (12 * x) / 5, xmin:-2, xmax:8, ymin:-2, ymax:14, vlines:[5], marks:[{ x:0, y:0, label:"(0,0)" }, { x:5, y:12, label:"(5,12)", color:"sand" }] },
      why:{"17": "distance-adds-the-legs", "169": "forgets-to-take-root"},
      how:{ steps:["The gaps are 5 across and 12 up, so the squared distance is 25+144=<strong>169</strong>.", "169 is a perfect square, so the root closes exactly instead of running on, and the distance is <strong>13</strong>."], formula:"5² + 12² = 13²", caption:"The triple that turns up whenever the legs take those sizes." } },
    { type:"mcq", q:"Line through (2,1) and (4,7). Slope =", options:["3","2","1/3","6"], correct:0,
      explanation:"From (2,1) to (4,7) the run is 2 and the rise is 6, and slope is the rise divided by the run. That comes to <strong>3</strong>, so the line gains three units of height per unit right, and any other two of its points would divide a proportionally larger rise by a proportionally larger run to reach the same 3.", skill:"slope", difficulty:1,
      hint:"Compute rise over run between the two given points.", visual:"coordinate-plane",
      point:"Every pair of points on a line gives the same slope, so the pair you were handed is never a special one.",
      viz:{ kind:"plot", f:x => 3 * x - 5, xmin:-5.9, xmax:11.9, ymin:-2, ymax:8, marks:[{ x:2, y:1, label:"(2,1)" }, { x:4, y:7, label:"(4,7)", color:"sand" }] },
      why:{"6": "slope-skips-the-division", "1/3": "slope-upside-down"},
      how:{ formula:"m = (y₂ − y₁) / (x₂ − x₁)", caption:"Height gained per unit travelled right, for any two points of a line.", note:{ label:"Here", text:"The run is 2 and the rise is 6, so m=<strong>3</strong>. Any other two points of the line divide a larger rise by a proportionally larger run and reach the same 3." } } },
    { type:"mcq", q:"(x−3)²+(y+2)²=25. Centre and radius:", options:["(3,−2) r=5","(−3,2) r=5","(3,2) r=25","(3,−2) r=25"], correct:0,
      explanation:"Standard form subtracts the centre, so (y+2)² can only be y−(−2) squared, which puts the centre at <strong>(3,−2)</strong> with each coordinate opposite in sign to the one on display. The 25 occupies the r² place, so the radius is its square root, 5, and a circle of radius 25 would have needed 625 there.", skill:"circle-equation", difficulty:2,
      hint:"Watch the sign flip: (x−h)²+(y−k)²=r² means the center coordinates are opposite the signs shown.", visual:"coordinate-plane",
      point:"The number on the right of a circle equation is the radius squared, so it is never the radius itself.",
      viz:{ kind:"plot", f:x => -2 + Math.sqrt(25 - (x - 3) * (x - 3)), g:x => -2 - Math.sqrt(25 - (x - 3) * (x - 3)), xmin:-7.6, xmax:13.6, ymin:-8, ymax:4, hlines:[-2], marks:[{ x:3, y:-2, label:"(3,−2)", color:"sand", open:true }, { x:8, y:-2, label:"r=5" }] },
      why:{"(−3,2) r=5": "root-sign-from-bracket", "(3,2) r=25": "root-sign-from-bracket", "(3,−2) r=25": "right-side-is-the-radius"},
      how:{ facts:[{ term:"(x−3)²", does:"Reads off as 3", note:"a minus leaves the coordinate standing" }, { term:"(y+2)²", does:"Reads off as <strong>−2</strong>", note:"a plus can only be y minus a negative" }, { term:"25", does:"Sits in the r² place", note:"its root 5 is the radius, and a radius of 25 would have needed 625 there", color:"warm" }] } },
    { type:"mcq", q:"Parabola y=2(x−1)²+3. Vertex:", options:["(1,3)","(−1,3)","(1,−3)","(2,3)"], correct:0,
      explanation:"A square can never be negative, so 2(x−1)² adds nothing only when x−1 is zero, which fixes the turning point at x=1. At that x the expression collapses to the leftover constant, putting the vertex at <strong>(1,3)</strong>, and the 2 out in front changes only how steeply the arms leave it.", skill:"parabola-vertex-form", difficulty:2,
      hint:"In vertex form y=a(x−h)²+k, the vertex is read directly as (h,k).", visual:"parabola",
      point:"Vertex form is arranged so the squared bracket is the only part that can vary, and it is zero exactly at the turning point.",
      viz:{ kind:"plot", f:x => 2 * (x - 1) * (x - 1) + 3, xmin:-1, xmax:3, ymin:0, ymax:12, vlines:[1], marks:[{ x:1, y:3, label:"(1,3)" }] },
      why:{"(−1,3)": "root-sign-from-bracket", "(2,3)": "coefficient-read-as-position"},
      how:{ facts:[{ term:"(x−1)²", does:"Falls to zero at x=1", note:"and twice zero adds nothing" }, { term:"+3", does:"Is all that is left", note:"so the vertex sits at <strong>(1,3)</strong>" }, { term:"2 in front", does:"Steepens the arms", note:"it never moves the vertex", color:"warm" }] } },
    { type:"mcq", q:"v=(3,4), w=(−4,3). Dot product v·w =", options:["0","25","−7","7"], correct:0,
      explanation:"Pairing the components gives 3(−4) from the x's and 4(3) from the y's, two products of equal size and opposite sign, so they cancel to <strong>0</strong>. Swapping a vector's components and negating one of them always produces that cancellation, which is why w sits square across v rather than at some awkward angle.", skill:"dot-product", difficulty:2,
      hint:"Multiply corresponding components and add: v·w = v₁w₁+v₂w₂.", visual:"coordinate-plane",
      point:"A dot product of zero is not a calculation that failed, it is the algebraic signature of a right angle.",
      viz:{ kind:"plot", f:x => (4 * x) / 3, g:x => (-3 * x) / 4, dashG:true, xmin:-8.9, xmax:8.9, ymin:-5, ymax:5, marks:[{ x:3, y:4, label:"v(3,4)" }, { x:0, y:0, label:"90°", color:"sand" }] },
      why:{"25": "right-angle-ignores-the-minus"},
      how:{ steps:["Pairing the components gives 3(−4) from the x's and 4(3) from the y's, two products equal in size and opposite in sign.", "They cancel to <strong>0</strong>, the two halves of the sum destroying each other exactly."], note:{ label:"Why it had to cancel", text:"w is v with its components swapped and one of them negated, which always drives the pairing to zero." } } },
    { type:"mcq", q:"Which conic: x²/9 + y²/4 = 1", options:["Ellipse: different denominators","Circle: same denominators","Parabola: one variable","Hyperbola: subtraction"], correct:0, why:{"Circle: same denominators": "equal-denominators-read-as-circle"},
      explanation:"Setting y to zero leaves x²=9 and a reach of 3 sideways, while setting x to zero leaves y²=4 and a reach of only 2 upwards. Two different reaches cannot describe a circle, and a sum of two squares fixed at 1 with <strong>different denominators</strong> is what the word ellipse names.", skill:"conic-sections", difficulty:2,
      hint:"Compare the denominators under x² and y²: equal or different tells you the conic type.", visual:"coordinate-plane",
      point:"Each denominator is the square of how far the curve reaches along that axis, so unequal denominators mean unequal reaches.",
      viz:{ kind:"plot", f:x => 2 * Math.sqrt(1 - (x * x) / 9), g:x => -2 * Math.sqrt(1 - (x * x) / 9), xmin:-5.3, xmax:5.3, ymin:-3, ymax:3, marks:[{ x:3, y:0, label:"a=3" }, { x:0, y:2, label:"b=2", color:"sand" }] },
      how:{ facts:[{ term:"y = 0", does:"Leaves x²=9", note:"a reach of 3 sideways" }, { term:"x = 0", does:"Leaves y²=4", note:"a reach of only 2 upwards" }, { term:"3 against 2", does:"Rules the circle out", note:"a sum of squares fixed at 1 with <strong>different denominators</strong> is what ellipse names", color:"warm" }] } },
    { type:"mcq", q:"Point (3,4) rotated 90° anticlockwise: new x-coordinate =", options:["-4","4","-3","3"], correct:0,
      explanation:"Rotating anticlockwise carries an arm pointing 3 right and 4 up into one pointing 4 left and 3 up, which is the rule (x,y)→(−y,x) in words. The old y becomes the new x with its sign reversed, giving <strong>−4</strong>, while the distance from the origin stays 5 because turning cannot stretch anything.", skill:"rotations", difficulty:3,
      hint:"A 90° counterclockwise rotation sends (x,y) to (−y,x).", visual:"tracing-point",
      point:"A quarter turn swaps the roles of the two coordinates, and the sign change records which one crossed an axis on the way.",
      viz:{ kind:"plot", f:x => Math.sqrt(25 - x * x), g:x => -Math.sqrt(25 - x * x), xmin:-10.6, xmax:10.6, ymin:-6, ymax:6, marks:[{ x:3, y:4, label:"(3,4)" }, { x:-4, y:3, label:"(−4,3)", color:"sand" }] },
      why:{"3": "answer-is-already-on-the-page", "4": "right-angle-ignores-the-minus"},
      how:{ steps:["The arm pointing 3 right and 4 up swings round to one pointing 4 left and 3 up.", "The old y becomes the new x with its sign reversed, so the new x-coordinate is <strong>−4</strong>.", "The distance from the origin is still 5, because a turn cannot stretch anything."], formula:"(x, y) → (−y, x)", caption:"A quarter turn anticlockwise, for any point in the plane." } },
    { type:"mcq", q:"Midpoint of (−2,3) and (6,−1):", options:["(2,1)","(4,2)","(2,−1)","(4,1)"], correct:0,
      explanation:"Averaging the x's gives (−2+6)/2=2 and averaging the y's gives (3−1)/2=1, each pair settled without reference to the other. Both results sit between their own endpoints, so <strong>(2,1)</strong> is trapped inside the segment in each direction at once, which is the only place halfway can be.", skill:"midpoint-formula", difficulty:1,
      hint:"Average the x-coordinates and the y-coordinates separately.", visual:"coordinate-plane",
      point:"An average always falls between the two numbers that made it, which is why the midpoint lands on the segment rather than near it.",
      viz:{ kind:"plot", f:x => 2 - 0.5 * x, xmin:-5, xmax:9, ymin:-3, ymax:5, marks:[{ x:-2, y:3, label:"(−2,3)" }, { x:2, y:1, label:"(2,1)", color:"sand" }, { x:6, y:-1, label:"(6,−1)" }] },
      why:{"(4,2)": "skips-the-halving", "(2,−1)": "answer-is-already-on-the-page", "(4,1)": "skips-the-halving"},
      how:{ steps:["Averaging the x's gives (−2+6)/2=<strong>2</strong> and averaging the y's gives (3−1)/2=<strong>1</strong>.", "Each pair was settled with no reference to the other, so the midpoint is <strong>(2,1)</strong>."] } },
  ],
  10: [
    { type:"mcq", q:"log₂(8) =", options:["4","3","0.333","256"], correct:1,
      explanation:"Doubling upwards from 1 reaches 2, then 4, then <strong>8</strong> on the third multiplication, so three twos are used as factors. A log reports that count of factors rather than the size of the number, which is why the value is 3 and not 4, the count of numbers written down, nor 256, which is 2 raised to the 8 and answers the question the other way round.", skill:"log-evaluation", difficulty:1,
      hint:"Ask: 2 raised to what power gives 8?", visual:"log-curve",
      point:"A logarithm is an exponent asked for backwards: it is handed the result and returns the power.",
      viz:{ kind:"plot", f:x => Math.log2(x), xmin:0.15, xmax:10, vlines:[8], hlines:[3], marks:[{ x:1, y:0, label:"1 → 0", color:"sage" }, { x:8, y:3, label:"8 → 3" }] },
      why:{"4": "log-as-division", "256": "power-and-value-interchangeable", "0.333": "base-and-argument-swapped"},
      how:{ steps:["Doubling up from 1 reaches 2, then 4, then <strong>8</strong>, so three twos are used as factors.", "A log reports that count of factors and not the four numbers written down, which is why the height is <strong>3</strong>."], note:{ label:"Where 256 comes from", text:"256 is 2 raised to the 8, so it answers the question with the two numbers swapped." } } },
    { type:"mcq", q:"log(a)+log(b) =", options:["log(ab)","log(a+b)","log(a)·log(b)"], correct:0,
      explanation:"Multiplying a by b piles b's factors on top of a's, and since a log measures a number by the height its factors reach, the two heights stack instead of multiplying. Reading the curve confirms it: log(2) sits at 0.301, log(5) at 0.699, and together they make exactly <strong>1</strong>, which is log(10) and so log(2·5), whereas log(a+b) has no height on this picture to correspond to.", skill:"log-product-rule", difficulty:1, championMove:"Adding logarithms by hand means computing each one separately first. The shortcut: combine BEFORE computing. log(a)+log(b)=log(ab): turn two lookups into one, every time.",
      hint:"This is the product rule for logarithms: combine before you compute.", visual:"log-curve",
      point:"Logarithms convert multiplication into addition, and that conversion is the reason they were invented at all.",
      viz:{ kind:"plot", f:x => Math.log10(x), xmin:0.2, xmax:12, marks:[{ x:2, y:0.3010299956639812, label:"log 2" }, { x:5, y:0.6989700043360189, label:"log 5", color:"sage" }, { x:10, y:1, label:"log 10 = 1", color:"sand" }] },
      why:{"log(a+b)": "log-passes-the-operation-through", "log(a)·log(b)": "log-passes-the-operation-through"},
      how:{ steps:["Multiplying a by b piles b's factors on top of a's, and a log measures a number by the height its factors reach.", "The two heights therefore stack: log(2) at 0.301 and log(5) at 0.699 come to <strong>1</strong>, which is log(10) and so log(2·5).", "Nothing like it happens for log(a+b), which has no height on this picture to correspond to."], formula:"log(a) + log(b) = log(ab)", caption:"Two lookups collapse into one, in any base." } },
    { type:"mcq", q:"e^(ln 5) =", options:["148.413","1.609","5","1"], correct:2,
      explanation:"ln 5 is defined as the power e must be raised to in order to reach 5, so handing that power straight back to e returns the 5 it came from with no arithmetic in between. The two curves drawn here are one shape mirrored in the line y = x, and that mirroring is what makes the cancellation exact rather than approximate, leaving <strong>5</strong> rather than 148.413, which is what e⁵ would give.", skill:"log-exp-inverse", difficulty:1,
      hint:"ln and eˣ are inverse operations: they cancel each other directly.", visual:"log-curve",
      point:"Every exponential has a logarithm that reverses it, so a matched pair applied in turn leaves the number exactly as it was.",
      viz:{ kind:"plot", f:x => Math.exp(x), g:x => Math.log(x), dashG:true, xmin:0.06, xmax:6.2, ymin:-3.2, ymax:6.2, vlines:[1.6094379124341003], hlines:[5], marks:[{ x:1.6094379124341003, y:5, label:"(ln 5, 5)" }] },
      why:{"148.413": "power-and-value-interchangeable"},
      how:{ note:{ label:"Nothing was calculated", text:"ln 5 is defined as the power e must be raised to in order to reach 5, so handing that power back to e returns the <strong>5</strong> it came from. The two curves are one shape mirrored in y=x, and that mirroring is what makes the cancellation exact rather than close." } } },
    { type:"mcq", q:"log₁₀(100) =", options:["2","10","1"], correct:0,
      explanation:"100 is ten multiplied by itself once over, so exactly two tens are in play and the base ten log reports that count as <strong>2</strong>. The curve shows how far off the alternative is: a height of 10 would need a number carrying ten zeros, which is nowhere near the 100 marked here, and a height of 1 belongs to ten itself.", skill:"log-evaluation", difficulty:1,
      hint:"Ask: 10 raised to what power gives 100?", visual:"log-curve",
      point:"A base ten logarithm counts zeros, which is how it shrinks enormous numbers into small readable ones.",
      viz:{ kind:"plot", f:x => Math.log10(x), xmin:0.5, xmax:120, vlines:[100], hlines:[2], marks:[{ x:10, y:1, label:"10 → 1", color:"sage" }, { x:100, y:2, label:"100 → 2" }] },
      why:{"10": "log-as-division"},
      how:{ facts:[{ term:"100", does:"Two tens multiplied", note:"the base ten log reads <strong>2</strong>" }, { term:"10", does:"One ten only", note:"its height is 1" }, { term:"A height of 10", does:"Needs ten zeros", note:"nowhere near the 100 marked here", color:"warm" }] } },
    { type:"mcq", q:"log(a) − log(b) =", options:["log(a/b)","log(a)/log(b)","log(a−b)"], correct:0,
      explanation:"Dividing a by b strips out one whole copy of b's factors, and log(b) is precisely the height those factors contributed, so removing them subtracts that height. On the curve log(8) stands at 0.903 and log(2) at 0.301, leaving a gap of <strong>0.602</strong>, which is the height of 4 and therefore of 8/2, while log(8 − 2) would be the height of 6 and sits elsewhere.", skill:"log-quotient-rule", difficulty:1,
      hint:"This is the quotient rule: subtracting logs corresponds to dividing their arguments.", visual:"log-curve",
      point:"A difference of two logs is a gap in height, and a gap in height is a ratio back among the original numbers.",
      viz:{ kind:"plot", f:x => Math.log10(x), xmin:0.25, xmax:10, marks:[{ x:2, y:0.3010299956639812, label:"log 2", color:"sage" }, { x:4, y:0.6020599913279624, label:"log 4 = the gap", color:"sand" }, { x:8, y:0.9030899869919435, label:"log 8" }] },
      why:{"log(a)/log(b)": "quotient-of-logs-is-log-of-quotient", "log(a−b)": "log-passes-the-operation-through"},
      how:{ steps:["Dividing a by b strips out one whole copy of b's factors, and log(b) is exactly the height those factors contributed.", "Taking that height away leaves log(8) at 0.903 less log(2) at 0.301, a gap of <strong>0.602</strong>, which is the height of 4 and so of 8/2."], note:{ label:"Where log(a−b) would sit", text:"log(8 − 2) is the height of 6, somewhere else on the curve entirely." } } },
    { type:"mcq", q:"If log(x) = 2, what is log(x³)?", options:["5","8","0.667","6"], correct:3,
      explanation:"Writing x³ as x·x·x means three identical factors, and by the product rule each one contributes its own log(x), so three copies of <strong>2</strong> stack into a height of 6. Cubing therefore acts on the log as plain multiplication, which is what makes the graph of n·log(x) a straight line, and why x itself never needs to be found.", skill:"log-power-rule", difficulty:2, championMove:"Don't try to find x, cube it, and then take the log. That's three heavy steps and you don't even know x. The power rule skips straight to the answer: log(xⁿ)=n·log(x), so you just multiply the exponent into the log value you already have.",
      hint:"Use the power rule: log(xⁿ)=n·log(x).", visual:"log-curve",
      point:"The power rule is not a separate fact to memorise, it is the product rule applied to a factor repeated.",
      viz:{ kind:"plot", f:n => 2 * n, xmin:0, xmax:3.6, marks:[{ x:1, y:2, label:"log x = 2", color:"sage" }, { x:3, y:6, label:"log x³ = 6" }] },
      why:{"8": "log-passes-the-operation-through"},
      how:{ steps:["Writing x³ as x·x·x gives three identical factors, and the product rule hands each one its own log(x).", "Three copies of <strong>2</strong> stack into a height of 6, so cubing acts on the log as plain multiplication.", "That is what makes n·log(x) plot as a straight line, and why x itself never has to be found."], formula:"log(xⁿ) = n · log(x)", caption:"Reach for it whenever the exponent is known and x is not." } },
    { type:"mcq", q:"log₅(20) rewritten using the change-of-base formula (base 10) equals", options:["log(20)/log(5)","log(5)/log(20)","log(20) − log(5)"], correct:0,
      explanation:"log₅(20) asks for the power of 5 that reaches 20, and since base ten heights are base five heights scaled by a single constant, that constant cancels the moment one is divided by the other. The marked heights <strong>1.301</strong> and 0.699 divide to about 1.861, which is the answer, while subtracting them would give the height of 4 and settle a different question entirely.", skill:"log-change-of-base", difficulty:2,
      hint:"Change of base turns log_b(x) into a ratio of two same-base logs: log(x)/log(b).", visual:"log-curve",
      point:"Switching base stretches every logarithm by one fixed factor, so a ratio of two logs carries no memory of the base it was measured in.",
      viz:{ kind:"plot", f:x => Math.log10(x), xmin:0.4, xmax:24, marks:[{ x:5, y:0.6989700043360189, label:"log 5 ≈ 0.699", color:"sage" }, { x:20, y:1.3010299956639813, label:"log 20 ≈ 1.301" }] },
      why:{"log(5)/log(20)": "base-and-argument-swapped", "log(20) − log(5)": "quotient-of-logs-is-log-of-quotient"},
      how:{ steps:["Base ten heights are base five heights scaled by one fixed constant, and dividing one by the other cancels that constant.", "The marked heights <strong>1.301</strong> and 0.699 divide to about 1.861, the power of 5 that reaches 20.", "Subtracting them instead would give the height of 4 and settle a different question entirely."], formula:"log_b(x) = log(x) / log(b)", caption:"Any base b, worked out in the one base a calculator has." } },
    { type:"mcq", q:"Solve for x (round to two decimal places): 3^x = 50", options:["3.56","1.222","0.566","16.67"], correct:0,
      explanation:"The curve 3^x rises without ever turning, so it meets the level 50 exactly once and the equation has a single answer. Logging both sides turns 3^x into x·log(3), giving x = log(50)/log(3) ≈ <strong>3.56</strong>, which has to lie between 3 and 4 because 3³ is only 27 while 3⁴ already overshoots to 81.", skill:"log-solve-exponential", difficulty:3,
      hint:"Take the log of both sides so the exponent comes down via the power rule.", visual:"log-curve",
      point:"When the unknown sits up in the exponent, taking logs is what brings it back down to ordinary arithmetic.",
      viz:{ kind:"plot", f:x => Math.pow(3, x), xmin:0, xmax:4.5, ymin:0, ymax:60, hlines:[50], marks:[{ x:3.560876795007312, y:50, label:"x ≈ 3.56" }] },
      why:{"1.222": "quotient-of-logs-is-log-of-quotient", "16.67": "exponent-is-a-multiplier"},
      how:{ steps:["The curve 3^x rises without ever turning, so it meets the level 50 exactly once and the equation has a single answer.", "Logging both sides brings the exponent down to x·log(3), leaving x = log(50)/log(3) ≈ <strong>3.56</strong>."], note:{ label:"Sanity check", text:"3³ is only 27 while 3⁴ already overshoots to 81, so the answer has to sit between 3 and 4." } } },
    { type:"mcq", q:"log₂(64) = ?", options:["5","6","7","32"], correct:1, explanation:"Starting at 1 and doubling gives 2, 4, 8, 16, 32 and then 64, which is <strong>six</strong> doublings and therefore a log of 6. There is no room for the count to be anything else, since five doublings stop at 32 and seven carry past to 128, and 32 is a value of the input rather than a height.", skill:"log-basic-evaluation", difficulty:1,
      hint:"Count how many times you multiply 2 by itself to reach 64.", visual:"log-curve",
      point:"Every single step upwards on a base two log curve costs one whole doubling of the input, so height grows slowly while the number races away.",
      viz:{ kind:"plot", f:x => Math.log2(x), xmin:0.3, xmax:80, vlines:[64], hlines:[6], marks:[{ x:16, y:4, label:"16 → 4", color:"sage" }, { x:64, y:6, label:"64 → 6" }] },
      why:{"32": "log-as-division"},
      how:{ facts:[{ term:"5 doublings", does:"Stop at 32", note:"short of the target" }, { term:"6 doublings", does:"Land exactly on 64", note:"1, 2, 4, 8, 16, 32, 64, so the height is <strong>6</strong>", color:"sage" }, { term:"7 doublings", does:"Carry past to 128", note:"already too far" }], note:{ label:"Why 32 is offered", text:"32 is one of the numbers passed through on the way, an input rather than a height." } } },
    { type:"mcq", q:"log₃(27) + log₃(3) = ?", options:["4","3+1=4","log₃(81)=4","log₃(30)"], correct:2,
      explanation:"log₃(27) is 3 because 27 is three threes, and log₃(3) is 1, so the two heights stack to 4. The product rule says that stacked height belongs to 27×3, which is <strong>81</strong>, so the option naming log₃(81) describes the multiplication that actually took place rather than only reporting the total.", skill:"log-addition-rule", difficulty:2,
      hint:"Combine the two logs using the product rule before evaluating.", visual:"log-curve",
      point:"Adding two logs of one base is a multiplication happening one level below, among the numbers themselves.",
      viz:{ kind:"plot", f:x => Math.log(x) / Math.log(3), xmin:0.3, xmax:95, marks:[{ x:3, y:1, label:"log₃3 = 1", color:"sage" }, { x:27, y:3, label:"log₃27 = 3" }, { x:81, y:4, label:"log₃81 = 4", color:"sand" }] },
      why:{"log₃(30)": "log-passes-the-operation-through"},
      how:{ steps:["log₃(27) is 3 because 27 is three threes, and log₃(3) is 1, so the two heights stack to 4.", "The product rule says a stacked height belongs to a product, and 27 × 3 is <strong>81</strong>.", "So log₃(81) names the multiplication that actually took place, while a bare 4 only reports the total."] } },
    { type:"mcq", q:"Solve: eˣ = 20. Give x to 3 decimal places.", options:["1.301","7.358","2.996","20"], correct:2,
      explanation:"eˣ climbs steadily and crosses the level 20 at one place only, and naming that place is the whole job of ln, so x = ln(20) ≈ <strong>2.996</strong>. It falls just short of 3 because e³ is 20.09, a shade above the target, whereas 1.301 is the base ten log of 20 and measures the same number on a different scale.", skill:"natural-log-solving", difficulty:2,
      hint:"Take the natural log of both sides to isolate x.", visual:"log-curve",
      point:"The natural log reads off how long continuous growth has been running to arrive at a given size.",
      viz:{ kind:"plot", f:x => Math.exp(x), xmin:0, xmax:3.6, ymin:0, ymax:26, hlines:[20], marks:[{ x:2.995732273553991, y:20, label:"x ≈ 2.996" }] },
      why:{"20": "power-and-value-interchangeable", "7.358": "exponent-is-a-multiplier"},
      how:{ steps:["eˣ climbs steadily and crosses the level 20 at one place only, and naming that place is the whole job of <strong>ln</strong>.", "So x=ln(20)≈<strong>2.996</strong>, just short of 3 because e³ is 20.09, a shade above the target."], note:{ label:"The near miss", text:"1.301 is the base ten log of 20: the same number measured on a different scale." } } },
    { type:"mcq", q:"log₄(64) using change of base?", options:["3","4","ln(4)/ln(64)","2.5"], correct:0,
      explanation:"4 climbs to 16 and then to <strong>64</strong> in three multiplications, so the log is 3 and the curve passes through that height with nothing left over. Change of base agrees, since ln(64)/ln(4) is 3, and the reason the inverted ratio ln(4)/ln(64) is wrong is that it answers log₆₄(4) instead, which is one third.", skill:"log-change-of-base", difficulty:2,
      hint:"Change of base still works here, but see if you can spot the direct power of 4 first.", visual:"log-curve",
      point:"Change of base always works, but recognising the exact power first removes the arithmetic rather than performing it.",
      viz:{ kind:"plot", f:x => Math.log(x) / Math.log(4), xmin:0.3, xmax:80, marks:[{ x:4, y:1, label:"4 → 1", color:"sage" }, { x:16, y:2, label:"16 → 2", color:"sand" }, { x:64, y:3, label:"64 → 3" }] },
      why:{"ln(4)/ln(64)": "base-and-argument-swapped"},
      how:{ facts:[{ term:"Direct powers", does:"4, then 16, then 64", note:"three multiplications, so the log is <strong>3</strong> with nothing left over" }, { term:"Change of base", does:"Divides ln(64) by ln(4)", note:"the same 3, arrived at by arithmetic" }], note:{ label:"Why the flip fails", text:"ln(4)/ln(64) answers log₆₄(4) instead, which is one third." } } },
    { type:"mcq", q:"Richter 7 vs Richter 5: energy ratio?", options:["~1000×","100×","2×","10×"], correct:0, why:{"100×": "richter-is-linear", "2×": "richter-is-linear", "10×": "richter-is-linear"},
      explanation:"Each whole Richter point multiplies the energy released by about <strong>31.6</strong>, so a gap of two points multiplies twice over, and 31.6 × 31.6 is close to 1000. The 100× answer comes from treating each point as a plain factor of ten, which is true of the measured wave amplitude but not of the energy behind it, and the curve shows how steeply that compounding runs away.", skill:"log-scale-applications", difficulty:3,
      hint:"Each whole point on the Richter scale corresponds to a fixed power-of-ten jump in energy.", visual:"log-curve",
      point:"One point on a log scale is a fixed multiplier, so a difference that reads as small describes a change that is not.",
      viz:{ kind:"plot", f:m => Math.pow(10, 1.5 * (m - 5)), xmin:4, xmax:7.5, ymin:0, ymax:1200, hlines:[1000], marks:[{ x:5, y:1, label:"M5 → 1×", color:"sage" }, { x:7, y:1000, label:"M7 → 1000×" }] },
      how:{ steps:["Each whole Richter point multiplies the energy released by about <strong>31.6</strong>, not by a plain ten.", "A gap of two points applies that factor twice over, and 31.6 × 31.6 runs away to close to 1000."], note:{ label:"Where 100× comes from", text:"A factor of ten per point is true of the measured wave amplitude, not of the energy behind it." } } },
    { type:"mcq", q:"Population doubles every 5 years. After 15 years, multiplied by:", options:["6","4","16","8"], correct:3,
      explanation:"Fifteen years holds three five year periods, and each period multiplies the population instead of adding to it, so the factors compound as 2 × 2 × 2. That lands on <strong>8</strong>, whereas adding the three doublings would give 6 and doubling once more would give the 16 that only arrives at year 20.", skill:"exponential-growth", difficulty:2,
      hint:"Figure out how many doubling periods fit into the total time, then apply 2 raised to that count.", visual:"growth-curve",
      point:"Exponential growth is counted in whole periods rather than in years, so the answer depends on how many doublings the time contains.",
      viz:{ kind:"plot", f:t => Math.pow(2, t / 5), xmin:0, xmax:16, marks:[{ x:5, y:2, label:"5 yr → 2×", color:"sage" }, { x:10, y:4, label:"10 yr → 4×", color:"sand" }, { x:15, y:8, label:"15 yr → 8×" }] },
      why:{"6": "exponent-is-a-multiplier"},
      how:{ facts:[{ term:"15 ÷ 5", does:"Three doubling periods", note:"one factor of 2 each" }, { term:"2 × 2 × 2", does:"Compounds the three", note:"lands on <strong>8</strong>", color:"sage" }, { term:"2 + 2 + 2", does:"Adds them instead", note:"gives 6, which growth never does" }, { term:"2⁴", does:"Takes a fourth doubling", note:"16 only arrives at year 20" }] } },
  ],
  11: [
    { type:"mcq", q:"How many ways to arrange 4 distinct books on a shelf?", options:["24","12","16","10"], correct:0,
      explanation:"The first slot can take any of the <strong>4</strong> books, and whichever book goes there is gone from the pool, so the second slot has only 3 left and the third only 2. By the last slot one book remains and it multiplies nothing new in, which is why the running count stalls at 4×3×2×1 = <strong>24</strong>.", skill:"permutations", difficulty:1,
      hint:"Arranging distinct objects in order is a factorial. How many choices exist for each position?", visual:"grouping-dots",
      point:"Arranging distinct things means multiplying a shrinking set of choices, which is why the count is a factorial and not a power.",
      viz:{ kind:"sequence", terms:[4, 12, 24, 24], highlight:[3] },
      why:{"10": "adds-instead-of-multiplying", "12": "multiplying-stops-early", "16": "pool-never-shrinks"},
      how:{ steps:["The first slot can take any of the <strong>4</strong> books, and whichever one goes there is gone from the pool.", "The second slot is therefore down to 3 choices and the third to 2, each one narrower than the last.", "The last slot has one book left and multiplies nothing new in, so the count stalls at 4×3×2×1 = <strong>24</strong>."] } },
    { type:"mcq", q:"Number of ways to choose 2 items from 5 (order doesn't matter):", options:["10","20","5"], correct:0,
      explanation:"Picking an ordered pair out of five gives 5×4 = <strong>20</strong> ways, but the pair made of the first and second item turns up there twice, once as each ordering. Every unordered pair is therefore counted 2 times, so halving 20 leaves <strong>10</strong> genuinely different pairs.", skill:"combinations", difficulty:1,
      hint:"Order doesn't matter here, so this is a combination, not a permutation.", visual:"grouping-dots",
      point:"Dividing is not tidying up after the arithmetic, it is the correction for having counted every pair once in each order.",
      viz:{ kind:"dots", n:5, k:2, label:"choose 2 of 5" },
      why:{"20": "order-counted-when-none-was-asked"},
      how:{ steps:["Picking an ordered pair out of five gives 5×4 = <strong>20</strong> ways.", "The pair made of the first and second item turns up there twice, once as each ordering, and so does every other pair.", "Halving 20 therefore leaves <strong>10</strong> genuinely different pairs."] } },
    { type:"mcq", q:"5! (5 factorial) equals:", options:["60","120","25","20"], correct:1,
      explanation:"Four objects sit in <strong>24</strong> orders, and a fifth object can be dropped into any of the five gaps in each of those orders without disturbing them. Each old arrangement therefore becomes five new ones, so the total is 24×5 = <strong>120</strong>.", skill:"factorial", difficulty:1,
      hint:"Multiply 5 by every positive integer below it, down to 1.", visual:"grouping-dots",
      point:"Adding one more object does not add arrangements, it multiplies them, which is why factorials outrun the numbers they are built from.",
      viz:{ kind:"sequence", terms:[1, 2, 6, 24, 120], highlight:[4] },
      why:{"20": "multiplying-stops-early", "25": "pool-never-shrinks", "60": "multiplying-stops-early"},
      how:{ steps:["Four objects sit in <strong>24</strong> orders, and a fifth can be dropped into any of the five gaps in each of them.", "Every old arrangement therefore becomes five new ones, so the count is 24×5=<strong>120</strong>."] } },
    { type:"mcq", q:"C(n,r) counts:", options:["Combinations","Permutations","Probabilities"], correct:0,
      explanation:"C(n,r) starts from the ordered selections of r items out of n and divides by the number of ways those same r items can be rearranged among themselves. Those rearrangements are removed rather than counted, so what survives the division is the number of <strong>combinations</strong>, selections judged only by which items are in them.", skill:"combinations", difficulty:1,
      hint:"Think about whether the order of selection matters in this notation.", visual:"grouping-dots",
      point:"The division built into the notation is the whole difference between a combination and a permutation: it throws the orderings away.",
      viz:{ kind:"dots", n:7, k:3, label:"3 of 7, order ignored" },
      why:{"Permutations": "order-counted-when-none-was-asked"},
      how:{ facts:[{ term:"P(n,r)", does:"Keeps every ordering", note:"the same r items rearranged counts again" }, { term:"The division", does:"Throws those orderings out", note:"they are removed from the count, not tallied" }, { term:"C(n,r)", does:"Is what survives", note:"a <strong>combination</strong>, judged only by which items are in it", color:"sage" }] } },
    { type:"mcq", q:"In a race with 8 sprinters, medals for 1st, 2nd, and 3rd place are awarded. How many different ways can these 3 medals be awarded?", options:["56","512","336","6720"], correct:2,
      explanation:"Gold can go to any of the <strong>8</strong> sprinters, silver to any of the 7 still unmedalled and bronze to any of the remaining 6, giving 8×7×6 = <strong>336</strong>. The three medals are distinguishable, so the same three athletes swapping places is a different result, and none of the six orders of a given trio is divided away as C(8,3) would divide it.", skill:"permutations", difficulty:1,
      hint:"Order matters here since each medal is distinct: this calls for a permutation, not a combination.", visual:"grouping-dots",
      point:"When the slots being filled differ from one another, order is already inside the count and nothing needs dividing out.",
      viz:{ kind:"dots", n:8, k:3, label:"3 medals from 8, in order" },
      why:{"56": "combination-is-the-default", "512": "pool-never-shrinks"},
      how:{ steps:["Gold can go to any of the <strong>8</strong> sprinters, silver to any of the 7 still unmedalled and bronze to any of the remaining 6.", "The three medals are distinguishable, so the same three athletes swapping places is a different podium.", "That leaves 8×7×6 = <strong>336</strong>, with none of the six orders of a given trio divided away as C(8,3) would divide it."] } },
    { type:"mcq", q:"How many distinct arrangements are there of the letters in the word BANANA?", options:["720","120","360","60"], correct:3,
      explanation:"If the six letters were all different there would be <strong>720</strong> orders, but the three A's can be swapped among themselves in 6 ways and the two N's in 2 ways, and none of those swaps changes how the word reads. Every genuinely distinct arrangement is therefore sitting in that 720 a total of 6×2 = 12 times, which leaves 720/12 = <strong>60</strong>.", skill:"arrangements-with-repetition", difficulty:2,
      hint:"Start with 6! for all letters distinct, then divide out the repeated-letter overcounting.", visual:"grouping-dots",
      point:"Repeated letters cannot be told apart, so a count that treated them as different has to be divided by the swaps that change nothing.",
      viz:{ kind:"sequence", terms:[720, 120, 60], highlight:[2] },
      why:{"120": "overcount-needs-no-correction", "360": "overcount-needs-no-correction", "720": "overcount-needs-no-correction"},
      how:{ steps:["Six letters all different would give <strong>720</strong> orders.", "The three A's can be swapped among themselves in 6 ways and the two N's in 2, and none of those swaps changes how the word reads.", "Every genuinely distinct arrangement therefore sits inside that 720 a full 6×2 = 12 times, which leaves <strong>60</strong>."], formula:"720 / (6 × 2) = 60", caption:"What is left once the swaps that change nothing are divided out." } },
    { type:"mcq", q:"In the binomial expansion of (x+y)⁵, what is the coefficient of the x³y² term?", options:["10","20","15"], correct:0,
      explanation:"Multiplying out (x+y)⁵ means taking either x or y from each of the five brackets, so an x³y² term appears exactly when <strong>2</strong> of those brackets give a y and the other three give an x. Counting the ways to pick which two brackets those are is C(5,2) = <strong>10</strong>, and that is the same 10 that sits third along row 5 of Pascal's triangle.", skill:"binomial-theorem", difficulty:2,
      hint:"The coefficient of xⁿ⁻ᵏyᵏ in (x+y)ⁿ is C(n,k).", visual:"grouping-dots",
      point:"A binomial coefficient is a count of choices rather than a table to memorise: it asks how many brackets handed over a y.",
      viz:{ kind:"sequence", terms:[1, 5, 10, 10, 5, 1], highlight:[2] },
      why:{"20": "order-counted-when-none-was-asked"},
      how:{ steps:["Multiplying out (x+y)⁵ means taking either x or y from each of the five brackets.", "An x³y² term appears exactly when <strong>2</strong> of those brackets give a y and the other three give an x.", "Counting which two brackets those are is C(5,2) = <strong>10</strong>."], note:{ label:"Where the triangle fits", text:"That same <strong>10</strong> is the entry sitting third along row 5 of Pascal's triangle." } } },
    { type:"mcq", q:"A committee of 4 people is chosen from 6 men and 5 women. How many different committees are possible if the committee must include at least 2 women?", options:["215","150","315","65"], correct:0,
      explanation:"At least two women is satisfied by three different shapes of committee, and a committee has exactly one shape, so the cases cannot double count each other. Two women with two men gives C(5,2)·C(6,2) = <strong>150</strong>, three women with one man gives 10×6 = 60 and four women gives 5, so the three disjoint counts add to <strong>215</strong>.", skill:"combinatorics-with-constraints", difficulty:3, championMove:"Instead of summing three separate cases, use the complement: total committees C(11,4)=330, minus the 'too few women' cases (0 women: C(6,4)=15; 1 woman: C(5,1)·C(6,3)=100). That gives 330−115=215 in two subtractions instead of three additions, faster whenever the excluded cases are fewer than the included ones.",
      hint:"Split into cases by exactly how many women are chosen, or use the complement of 'too few women'.", visual:"grouping-dots",
      point:"At least is an instruction to break the count into cases that cannot overlap, or to count everything and subtract the failures.",
      viz:{ kind:"dots", n:11, chosen:[0, 1, 2, 3, 4], label:"5 women, 6 men, pick 4" },
      why:{"65": "edge-case-not-counted", "150": "at-least-means-exactly"},
      how:{ facts:[{ term:"2 women", does:"Pair with 2 men", note:"C(5,2)·C(6,2) = <strong>150</strong>" }, { term:"3 women", does:"Pair with 1 man", note:"10×6 = 60" }, { term:"4 women", does:"Need no men", note:"C(5,4) = 5" }], formula:"150 + 60 + 5 = 215", caption:"The three shapes a committee can have, each counted once." } },
    // Added so a short bank stops recycling itself.
    { type:"mcq", q:"A café offers 3 breads, 4 fillings and 2 sauces. Taking one of each, how many different sandwiches are possible?", options:["24", "9", "12", "14"], correct:0, point:"Choices made at separate stages multiply, because every option at one stage carries the whole set of options at the next along with it.", explanation:"Each of the <strong>3</strong> breads can be finished in 4 ways by the filling, so after two stages there are already 12 part built sandwiches and no two of them are the same. The sauce then doubles every one of those 12, since picking a sauce takes nothing away from what came before, which lands the count at 3×4×2 = <strong>24</strong>.", hint:"Ask what the count is after the bread alone, then what each of those becomes once a filling is added.", skill:"permutations", difficulty:1, visual:"grouping-dots", viz:{ kind:"sequence", terms:[3, 12, 24], highlight:[2] },
      why:{"9": "adds-instead-of-multiplying", "12": "multiplying-stops-early", "14": "adds-instead-of-multiplying"},
      how:{ steps:["Each of the <strong>3</strong> breads can be finished in 4 ways by the filling, which makes 12 part built sandwiches and no two of them alike.", "The sauce then doubles every one of those 12, since picking a sauce takes nothing away from what came before, landing at 3×4×2 = <strong>24</strong>."] } },
    { type:"mcq", q:"A 4-digit PIN may use any digit from 0 to 9 and digits are allowed to repeat. How many PINs are possible?", options:["10,000", "5,040", "210", "40"], correct:0, point:"Whether a choice can be made again is settled before any formula is picked, because it decides whether the pool shrinks between stages.", explanation:"Nothing is used up here, so the second digit still faces all <strong>10</strong> digits rather than the 9 that a no-repeats rule would leave behind. Four independent choices from a pool that never shrinks multiply to 10⁴ = <strong>10,000</strong>, comfortably above the 5,040 that banning repeats would have given.", hint:"Decide what the pool looks like when you reach the second digit, given that the first digit is still in it.", skill:"arrangements-with-repetition", difficulty:1, visual:"grouping-dots", viz:{ kind:"sequence", terms:[10, 100, 1000, 10000], highlight:[3] },
      why:{"40": "adds-instead-of-multiplying", "210": "combination-is-the-default"},
      how:{ facts:[{ term:"Repeats allowed", does:"Pool stays at 10", note:"the second digit still faces all <strong>10</strong> digits" }, { term:"Repeats banned", does:"Pool shrinks each time", note:"10×9×8×7 = <strong>5,040</strong>", color:"warm" }], formula:"10⁴ = 10,000", caption:"Four independent choices from a pool that never shrinks." } },
    { type:"mcq", q:"In a class, 18 pupils play football, 15 play basketball and 7 play both. How many play at least one of the two sports?", options:["26", "33", "19", "40"], correct:0, point:"A plain sum of two overlapping groups is always too big by exactly the overlap, never by twice it and never by nothing at all.", explanation:"The <strong>7</strong> who play both sit inside the 18 and inside the 15, so the sum of 33 has counted each of them twice while counting everybody else once. Only one of those two copies is surplus, so a single subtraction repairs the whole count and leaves 33 − 7 = <strong>26</strong>.", hint:"Work out how many times a pupil who plays both has been counted in the plain sum of 18 and 15.", skill:"combinatorics-with-constraints", difficulty:1, visual:"grouping-dots", viz:{ kind:"sequence", terms:[18, 33, 26], highlight:[2] },
      why:{"19": "at-least-means-exactly", "33": "overcount-needs-no-correction"},
      how:{ steps:["The <strong>7</strong> who play both sit inside the 18 and inside the 15, so the plain sum of 33 counts each of them twice while counting everybody else once.", "Subtracting those 7 once removes the surplus copy and leaves 33 − 7 = <strong>26</strong>."] } },
    { type:"mcq", q:"A pizza has 6 optional toppings, each either on or off. How many different pizzas can be ordered, counting the plain one with no toppings?", options:["64", "63", "720", "36"], correct:0, point:"Anything settled one yes or no at a time doubles with every fresh decision, and that doubling is the whole of 2ⁿ.", explanation:"Each topping is decided by a single in or out answer that leaves the other five untouched, so putting one more topping on the menu doubles the pizzas already possible instead of adding to them. Six doublings starting from the single plain pizza give 2⁶ = <strong>64</strong>, and the plain pizza is one of those 64 because refusing all six is as valid a set of answers as any other.", hint:"Count the pizzas when there is one topping on the menu, then say what a second topping does to that count.", skill:"combinations", difficulty:2, visual:"grouping-dots", viz:{ kind:"sequence", terms:[1, 2, 4, 8, 16, 32, 64], highlight:[6] },
      why:{"63": "edge-case-not-counted", "720": "order-counted-when-none-was-asked"},
      how:{ steps:["Each topping is decided by a single in or out answer that leaves the other five untouched, so a new topping doubles the menu rather than adding to it.", "Six doublings starting from the single plain pizza give 2⁶ = <strong>64</strong>."], note:{ label:"The plain one counts", text:"Refusing all six toppings is as valid a set of answers as any other, so the plain pizza is one of the <strong>64</strong>." } } },
    { type:"mcq", q:"How many different groups of 10 can be chosen from 12 people?", options:["66", "132", "220"], correct:0, point:"Choosing who is in and choosing who is left out are the same act, so C(n,k) and C(n,n−k) cannot possibly differ.", explanation:"Naming the ten who are in also names the <strong>2</strong> who are out, and no group can be described one way without being described the other, so the two counts are the same count. The easier side is the pair left out, and the 12×11 ordered pairs each turn up twice there, which halves to <strong>66</strong>.", hint:"A group of ten is fixed the moment the leftovers are named. How many leftovers are there?", skill:"combinations", difficulty:2, visual:"grouping-dots", viz:{ kind:"dots", n:12, k:10, label:"10 in, 2 left out" },
      why:{"132": "order-counted-when-none-was-asked"},
      how:{ steps:["Naming the ten who are in also names the <strong>2</strong> who are out, so the two counts are one count described twice.", "The pair left out is the easier side: 12×11 ordered pairs, each appearing twice, halves to <strong>66</strong>."] } },
    { type:"mcq", q:"Seven identical sweets are shared among 3 children, and a child may receive none. In how many ways can this be done?", options:["36", "21", "15", "2187"], correct:0, point:"Identical items are never chosen, only divided, so what actually gets counted is where the dividers go and not which items moved.", explanation:"Two dividers are enough to cut a row of sweets into three shares, so every possible sharing is a row of <strong>9</strong> symbols made of seven sweets and two dividers. Settling which 2 of those 9 positions hold a divider settles the whole share out, giving C(9,2) = <strong>36</strong>, and two dividers sitting side by side is simply what a child receiving none looks like.", hint:"Lay the sweets out in a row and ask how many dividers three shares need, then count the symbols in that row.", skill:"combinations", difficulty:3, visual:"grouping-dots", viz:{ kind:"dots", n:9, chosen:[2, 5], label:"9 places, 2 are dividers" },
      why:{"15": "edge-case-not-counted", "2187": "overcount-needs-no-correction"},
      how:{ steps:["Two dividers are enough to cut a row of sweets into three shares.", "Every possible sharing is therefore a row of <strong>9</strong> symbols made of seven sweets and two dividers.", "Settling which 2 of those 9 positions hold a divider settles the whole share out, giving C(9,2) = <strong>36</strong>."], note:{ label:"A child with nothing", text:"Two dividers sitting side by side is simply what a share of none looks like." } } },
    { type:"mcq", q:"In the expansion of (2x+3)⁴, what is the coefficient of x²?", options:["216", "54", "24", "6"], correct:0, why:{"54": "binomial-forgets-the-coefficients", "24": "binomial-forgets-the-coefficients", "6": "binomial-forgets-the-coefficients"}, point:"A binomial coefficient counts the brackets and nothing else, so whatever sits inside them has to be raised to its power separately.", explanation:"An x² term arises when 2 of the four brackets hand over their 2x and the other two hand over their 3, and there are C(4,2) = <strong>6</strong> ways to choose which brackets do which. Every one of those 6 choices multiplies out to the same (2x)²·3² = 36x², so the six copies add to a coefficient of <strong>216</strong>.", hint:"Choose which brackets supply the x first, then look at what one such choice actually multiplies out to.", skill:"binomial-theorem", difficulty:3, visual:"grouping-dots", viz:{ kind:"sequence", terms:[1, 4, 6, 4, 1], highlight:[2] },
      how:{ steps:["An x² term arises when 2 of the four brackets hand over their 2x and the other two hand over their 3.", "There are C(4,2) = <strong>6</strong> ways to choose which brackets do which.", "Every one of those 6 choices multiplies out to the same (2x)²·3² = 36x², so the six copies add to <strong>216</strong>."] } },
    { type:"mcq", q:"Four of 9 athletes are picked for a relay and then given running order 1 to 4, which can be done in 3024 ways. How many different sets of four athletes are there, order ignored?", options:["126", "756", "504", "12096"], correct:0, why:{"756": "divides-by-the-wrong-orderings", "504": "divides-by-the-wrong-orderings", "12096": "ordered-count-is-the-set-count"}, point:"A permutation count is a combination count with the orderings still in it, so stripping the order back out is a division and not a subtraction.", explanation:"One fixed set of four athletes can be put into running order in <strong>24</strong> ways, and all 24 of those orders are lying inside the 3024 as separate results. Every set is therefore represented 24 times over, so the number of genuinely different sets is 3024/24 = <strong>126</strong>.", hint:"Take one fixed set of four athletes and count how many of the 3024 outcomes use exactly those four.", skill:"permutations", difficulty:3, visual:"grouping-dots", viz:{ kind:"dots", n:9, k:4, label:"4 of 9, 24 orders each" },
      how:{ steps:["One fixed set of four athletes can be put into running order in <strong>24</strong> ways.", "All 24 of those orders are lying inside the 3024 as separate results, so every set is represented 24 times over.", "The number of genuinely different sets is therefore 3024/24 = <strong>126</strong>."] } },
  ],
  12: [
    { type:"mcq", q:"Probability of rolling a 4 on a fair six-sided die:", options:["0.333333","0.166667","0.2","0.5"], correct:1,
      explanation:"A fair die gives its six faces equal weight, so certainty splits into six identical shares and exactly one of those shares is the face marked 4. That share is <strong>1/6</strong>, about 0.1667, and the tempting 0.2 would need the die to have only five faces to land on.", skill:"basic-probability", difficulty:1,
      hint:"Count favorable outcomes over total equally likely outcomes on a die.", visual:"number-wheel",
      point:"When every outcome is equally likely, probability stops being a calculation and becomes a count of how many of them are the one you want.",
      viz:{ kind:"dots", n:6, chosen:[3], label:"one face in six is a 4" },
      why:{"0.2": "denominator-need-not-be-the-whole", "0.5": "outcomes-equally-likely-by-default"},
      how:{ steps:["A fair die gives its six faces equal weight, so certainty splits into <strong>six</strong> identical shares.", "Exactly one of those shares is the face marked 4, which is <strong>1/6</strong>, about 0.1667."], note:{ label:"The tempting 0.2", text:"0.2 is one share in five, so it would need the die to have lost a face." } } },
    { type:"mcq", q:"Two fair coin flips, P(both heads):", options:["0.25","0.5","0.75"], correct:0,
      explanation:"The first flip cuts the possibilities down to those beginning with heads, and the second flip, carrying no memory of the first, cuts them in half again. Two halvings leave <strong>one of the four</strong> equally likely pairs, so HH is worth 0.25 and not the 0.5 that a single flip would pay.", skill:"independent-events", difficulty:2,
      hint:"Independent events multiply: P(A and B)=P(A)·P(B).", visual:"spinner",
      point:"Independent events multiply because the second event keeps its full chance whatever the first one did.",
      viz:{ kind:"dots", n:4, chosen:[0], label:"HH is 1 of 4 equal pairs" },
      why:{"0.5": "extra-flips-leave-the-chance-alone", "0.75": "complement-swapped-for-the-event"},
      how:{ steps:["The first flip keeps only the pairs that begin with heads, which is half of them.", "The second flip carries no memory of the first and halves that half again, leaving <strong>one of the four</strong> equally likely pairs, so HH is worth 0.25."], note:{ label:"Why 0.5 is too generous", text:"Half is what a <strong>single</strong> flip pays, and asking for two heads charges for the second flip as well." } } },
    { type:"mcq", q:"A bag has 3 red and 2 blue balls. P(red):", options:["0.4","0.333","0.6","1.5"], correct:2,
      explanation:"Three red and two blue make <strong>5 balls</strong> altogether, each equally likely to be drawn, so red holds three of those five equal shares and P(red) is 0.6. The 1.5 on offer divides by the blues instead of by the bag, which is why it climbs above 1, somewhere no probability can reach.", skill:"basic-probability", difficulty:1,
      hint:"Divide the number of red balls by the total number of balls.", visual:"spinner",
      point:"The denominator is always the whole sample space, so a colour is measured against every ball in the bag and never against the other colour.",
      viz:{ kind:"probability", outcomes:[{ label:"Red", p:0.6 }, { label:"Blue", p:0.4 }] },
      why:{"1.5": "denominator-need-not-be-the-whole"},
      how:{ facts:[{ term:"the whole bag", does:"Holds 5 equal chances", note:"three red and two blue, each as likely as any other" }, { term:"red", does:"Takes 3 of those 5", note:"P(red) = <strong>0.6</strong>" }, { term:"3 against 2", does:"Divides by the blues", note:"1.5, above 1 and out of reach for any probability", color:"warm" }] } },
    { type:"mcq", q:"If P(A)=0.3 and A,B are mutually exclusive with P(B)=0.4, then P(A or B):", options:["0.7","0.12","1"], correct:0,
      explanation:"Mutually exclusive means A and B share no outcome at all, so the sector belonging to A never touches the sector belonging to B and the general rule P(A or B) = P(A) + P(B) − P(A and B) loses its final term. With nothing double counted the two sectors simply stack to <strong>0.7</strong>, and the 0.3 left over is the chance that neither happens.", skill:"mutually-exclusive", difficulty:2,
      hint:"Mutually exclusive events let you simply add their probabilities.", visual:"spinner",
      point:"Adding probabilities is only safe when the events cannot both happen, because any overlap would otherwise be counted twice.",
      viz:{ kind:"probability", outcomes:[{ label:"A", p:0.3 }, { label:"B", p:0.4 }, { label:"Neither", p:0.3 }] },
      why:{"0.12": "and-confused-with-or"},
      how:{ steps:["A and B share no outcome at all, so the sector belonging to A never touches the sector belonging to B.", "With nothing double counted the two sectors simply stack to <strong>0.7</strong>, and the 0.3 left over is the chance that neither happens."], formula:"P(A or B) = P(A) + P(B) − P(A and B)", caption:"The rule for any two events at all; exclusivity is the case where its last term is zero." } },
    { type:"mcq", q:"A fair six-sided die is rolled. P(not rolling a 6):", options:["0.166667","0.667","1","0.833333"], correct:3,
      explanation:"No roll can be both a 6 and not a 6, and no roll can be neither, so the two events partition all six faces and their probabilities are forced to total 1. Rolling a 6 takes 1/6 of that total, which leaves <strong>5/6</strong>, about 0.8333, the same figure you reach by counting the five faces directly.", skill:"complementary-probability", difficulty:1,
      hint:"Use the complement rule: P(not A) = 1 − P(A).", visual:"number-wheel",
      point:"An event and its complement divide certainty between them, so each one is worth exactly what the other leaves behind.",
      viz:{ kind:"probability", outcomes:[{ label:"Not a 6", p:0.8333333333333334 }, { label:"Rolls a 6", p:0.16666666666666666 }] },
      why:{"0.166667": "complement-swapped-for-the-event"},
      how:{ facts:[{ term:"1 − 1/6", does:"Takes what the 6 leaves", note:"<strong>5/6</strong>, about 0.8333" }, { term:"the other 5 faces", does:"Counted one by one", note:"the same 5/6, reached without subtracting", color:"sage" }], note:{ label:"Why the two total 1", text:"No roll is both a 6 and not a 6, and none is neither, so between them they cover all <strong>six</strong> faces." } } },
    { type:"mcq", q:"A bag has 4 red and 6 blue balls. Two balls are drawn without replacement. P(both red):", options:["0.16","0.133333","0.24"], correct:1,
      explanation:"The first draw finds 4 red among 10 and is worth 0.4, and taking that red ball away leaves 3 red among 9, so the second draw is worth <strong>3/9</strong> instead of another 0.4. Multiplying along that one path gives 0.1333, while the 0.16 on offer is what you would get by dropping the first ball back in.", skill:"sampling-without-replacement", difficulty:2,
      hint:"Remember the second draw's probability changes because one ball is already gone.", visual:"spinner",
      point:"Removing a ball changes the bag, so the second probability has to be read off what is actually left rather than repeated from the first.",
      viz:{ kind:"dots", n:10, chosen:[0, 1, 2, 3], label:"4 red of 10 in the bag" },
      why:{"0.16": "condition-does-not-change-the-whole"},
      how:{ steps:["The first draw finds 4 red among 10 and is worth <strong>0.4</strong>.", "That ball does not go back, so the second draw meets 3 red among 9 and is worth <strong>3/9</strong>.", "Multiplying along that one path gives <strong>0.1333</strong>."], note:{ label:"What 0.16 assumes", text:"Squaring 0.4 answers the same question with the first ball <strong>dropped back in</strong>." } } },
    { type:"mcq", q:"In a class, 60% of students play sports, and 40% of students both play sports and are on the honor roll. P(honor roll | plays sports):", options:["0.666667","1.5","0.24","0.4"], correct:0,
      explanation:"Asking about the honour roll given sport discards every student who does not play, so the whole class stops being the reference and the <strong>60% who play</strong> becomes the new whole. The 40% who do both already sit inside that 60%, which makes the answer 0.4/0.6 = 0.6667, whereas the 0.24 on offer multiplies where the definition divides.", skill:"conditional-probability", difficulty:2,
      hint:"Conditional probability divides P(A and B) by P(B), not the other way around.", visual:"spinner",
      point:"Conditioning shrinks the world down to the given event, so the fraction is measured against that event alone and no longer against everybody.",
      viz:{ kind:"probability", outcomes:[{ label:"Both", p:0.4 }, { label:"Sport only", p:0.2 }, { label:"No sport", p:0.4 }] },
      why:{"1.5": "denominator-need-not-be-the-whole", "0.4": "condition-does-not-change-the-whole"},
      how:{ steps:["Asking about the honour roll given sport discards every student who does not play, so the <strong>60%</strong> who do becomes the new whole.", "The 40% who do both already sit inside that 60%, which puts the answer at 0.4/0.6 = <strong>0.6667</strong>.", "Multiplying the two instead gives the 0.24 on offer, where the definition divides."], formula:"P(A | B) = P(A and B) / P(B)", caption:"The given event becomes the denominator, whatever A and B stand for." } },
    { type:"mcq", q:"A fair coin is flipped 3 times. P(at least one heads):", options:["0.875","0.5","0.125"], correct:0,
      explanation:"Adding the chances of exactly one, exactly two and exactly three heads means three separate counts, whereas the opposite of at least one head is the lone outcome TTT. Three independent tails come to 0.5³ = <strong>0.125</strong>, so the remaining seven of the eight equally likely triples are worth 1 − 0.125 = 0.875.", skill:"complement-rule", difficulty:3, championMove:"For 'at least one' problems, always compute 1 − P(none) instead of summing multiple cases: it turns a multi-case count into a single subtraction.",
      hint:"It's often easier to find 1 minus the probability of the opposite outcome.", visual:"spinner",
      point:"An 'at least one' question is usually its opposite wearing a disguise, because 'none' is a single case while 'at least one' is many.",
      viz:{ kind:"dots", n:8, chosen:[0, 1, 2, 3, 4, 5, 6], label:"7 of 8 triples have a head" },
      why:{"0.5": "extra-flips-leave-the-chance-alone", "0.125": "complement-swapped-for-the-event"},
      how:{ facts:[{ term:"at least one head", does:"Spreads over seven cases", note:"exactly one, exactly two and exactly three, each counted apart" }, { term:"no head at all", does:"Is the lone outcome TTT", note:"three independent tails, so 0.5³ = <strong>0.125</strong>", color:"sage" }], note:{ label:"The move that finishes it", text:"Certainty minus that single case leaves the other seven of the eight triples, worth <strong>0.875</strong>." } } },
    // Added so a short bank stops recycling itself.
    { type:"mcq", q:"A fair coin is flipped and a fair six-sided die is rolled. How many outcomes does the sample space contain?", options:["12", "8", "6", "36"], correct:0, point:"A sample space built from two experiments multiplies, because every outcome of the first still leaves every outcome of the second free.", explanation:"The coin settling on heads rules nothing out for the die, so heads brings six pairings with it and tails brings six more, giving <strong>12</strong> outcomes altogether. Adding 2 and 6 would treat the coin and the die as alternatives, as though only one of them happened.", hint:"Ask how many die results sit underneath each single coin result.", skill:"basic-probability", difficulty:1, visual:"number-wheel", viz:{ kind:"dots", n:12, chosen:[0, 1, 2, 3, 4, 5], label:"6 pairings under heads, 6 under tails" },
      why:{"6": "counts-the-result-not-the-ways", "8": "and-confused-with-or"},
      how:{ steps:["The coin settling on heads rules nothing out for the die, so heads brings six pairings with it and tails brings six more.", "That is <strong>12</strong> outcomes in the sample space, which is 2 × 6 and not 2 + 6."], note:{ label:"What adding would mean", text:"8 is the count you would want if only <strong>one</strong> of the two experiments happened." } } },
    { type:"mcq", q:"A fair six-sided die is rolled. The expected value of the number showing:", options:["3.5", "3", "6", "0.166667"], correct:0, point:"An expected value is the balance point of a distribution, so it need not be a result the experiment can ever produce.", explanation:"Every face carries the same weight of 1/6, so the expectation collapses to the plain average of 1 through 6 and comes to <strong>3.5</strong>. No die has a face marked 3.5, and that is not a fault in the answer, because the expected value describes where a long run of rolls settles rather than any single roll.", hint:"Weight each face by its probability and add, instead of looking for a middle face.", skill:"basic-probability", difficulty:1, visual:"number-wheel", viz:{ kind:"sequence", terms:[1, 2, 3, 4, 5, 6], highlight:[2, 3] },
      why:{"3": "average-describes-a-single-trial"},
      how:{ steps:["Every face carries the same weight of <strong>1/6</strong>, so the expectation collapses to the plain average of 1 through 6.", "That average is <strong>3.5</strong>, and no weighting is left to apply."], note:{ label:"No face reads 3.5", text:"That is not a fault in the answer. An expected value describes where a long run settles, never a single roll." } } },
    { type:"mcq", q:"A fair coin has landed heads five times in a row. The probability that the next flip is heads:", options:["0.5", "Less than 0.5, because tails is overdue", "More than 0.5, because heads is clearly favoured", "0.015625"], correct:0, point:"A fair coin has no memory, so a long run changes what has happened without changing what is about to happen.", explanation:"Nothing about the coin was altered by the five flips, so the sixth meets the same two equally likely faces the first one did and is worth <strong>0.5</strong>. The run was indeed unlikely before any flipping began, but it has already happened, and an outcome in the past cannot redistribute the chances of one still to come.", hint:"Ask what the sixth flip could possibly know about the first five.", skill:"independent-events", difficulty:1, visual:"spinner", viz:{ kind:"probability", outcomes:[{ label:"Heads", p:0.5 }, { label:"Tails", p:0.5 }] },
      why:{"Less than 0.5, because tails is overdue": "average-describes-a-single-trial", "More than 0.5, because heads is clearly favoured": "average-describes-a-single-trial", "0.015625": "average-describes-a-single-trial"},
      how:{ facts:[{ term:"before any flip", does:"Five heads looked unlikely", note:"that chance was spent the moment the flips happened" }, { term:"before the sixth", does:"Nothing has been altered", note:"the same two equally likely faces, so <strong>0.5</strong>", color:"sage" }] } },
    { type:"mcq", q:"In a group, P(owns a dog)=0.5, P(owns a cat)=0.4 and P(owns both)=0.2. P(owns a dog or a cat):", options:["0.7", "0.9", "0.5", "0.2"], correct:0, point:"Adding two probabilities counts their shared outcomes twice, so whatever the events have in common must come back out exactly once.", explanation:"The 0.2 who own both sit inside the 0.5 and inside the 0.4 as well, so adding those two figures credits that group twice over and the overlap has to be removed once. What remains is 0.5 + 0.4 − 0.2 = <strong>0.7</strong>, the same total you reach by stacking the 0.3 dog only, the 0.2 cat only and the 0.2 with both.", hint:"Work out how many of the dog owners have already been counted among the cat owners.", skill:"mutually-exclusive", difficulty:2, visual:"spinner", viz:{ kind:"probability", outcomes:[{ label:"Dog only", p:0.3 }, { label:"Both", p:0.2 }, { label:"Cat only", p:0.2 }, { label:"Neither", p:0.3 }] },
      why:{"0.2": "and-confused-with-or"},
      how:{ facts:[{ term:"dog only", does:"Covers 0.3 of them", note:"0.5 once the shared 0.2 is taken out" }, { term:"cat only", does:"Covers 0.2 of them", note:"0.4 once the same 0.2 is taken out" }, { term:"both", does:"Gets counted twice over", note:"the 0.5 and the 0.4 each already contain it", color:"warm" }], note:{ label:"Putting the overlap back once", text:"0.5 + 0.4 − 0.2 = <strong>0.7</strong>, which is what the three blocks stack to." } } },
    { type:"mcq", q:"Two fair six-sided dice are rolled and the two numbers are added. P(the total is 7):", options:["0.166667", "0.090909", "0.083333", "0.027778"], correct:0, point:"Totals are not equally likely even when the dice are, because each total is reached by a different number of ordered outcomes.", explanation:"The equally likely outcomes are the 36 ordered pairs rather than the eleven possible totals, and <strong>six</strong> of those pairs add to 7, since each of the three combinations 1 with 6, 2 with 5 and 3 with 4 can fall in either order. Six of 36 is 1/6, whereas sharing certainty equally among the totals 2 to 12 would give the 1/11 on offer.", hint:"List the pairs that reach 7 and count each order as its own outcome.", skill:"basic-probability", difficulty:2, visual:"number-wheel", viz:{ kind:"probability", outcomes:[{ label:"2", p:0.027777777777777776 }, { label:"3", p:0.05555555555555555 }, { label:"4", p:0.08333333333333333 }, { label:"5", p:0.1111111111111111 }, { label:"6", p:0.1388888888888889 }, { label:"7", p:0.16666666666666666 }, { label:"8", p:0.1388888888888889 }, { label:"9", p:0.1111111111111111 }, { label:"10", p:0.08333333333333333 }, { label:"11", p:0.05555555555555555 }, { label:"12", p:0.027777777777777776 }] },
      why:{"0.090909": "outcomes-equally-likely-by-default", "0.083333": "counts-the-result-not-the-ways", "0.027778": "counts-the-result-not-the-ways"},
      how:{ steps:["What is equally likely here is the <strong>36</strong> ordered pairs, not the eleven totals they produce.", "The combinations 1 with 6, 2 with 5 and 3 with 4 each fall in either order, which is <strong>six</strong> pairs adding to 7.", "Six of 36 is 1/6, while sharing certainty evenly among the totals 2 to 12 is what gives the 1/11 on offer."] } },
    { type:"mcq", q:"Heights are normally distributed with mean 170 cm and standard deviation 8 cm. Roughly what proportion of heights lie between 162 cm and 178 cm?", options:["about 68%", "about 95%", "about 34%", "about 50%"], correct:0, why:{"about 95%": "one-sigma-read-as-two", "about 34%": "one-sigma-read-as-two"}, point:"A standard deviation is a unit of distance along the curve, so a range only means anything once it is measured in sigmas rather than centimetres.", explanation:"162 and 178 sit exactly 8 cm either side of the mean, which is <strong>one standard deviation</strong> in each direction, so the band asked about is the central sigma interval that a normal curve fills with roughly 68% of its area. The 95% on offer belongs to two standard deviations, which for these heights would be the far wider 154 cm to 186 cm.", hint:"Convert each endpoint into a number of standard deviations from the mean before reaching for any figure.", skill:"basic-probability", difficulty:2, visual:"spinner", viz:{ kind:"plot", f:x => Math.exp(-((x - 170) * (x - 170)) / 128) / (8 * Math.sqrt(2 * Math.PI)), xmin:146, xmax:194, area:{ from:162, to:178 }, vlines:[162, 178], marks:[{ x:170, y:0.049868, label:"mean 170" }] },
      how:{ facts:[{ term:"170 ± 8", does:"Reaches one sigma out", note:"162 cm to 178 cm, exactly the band asked about" }, { term:"one sigma either side", does:"Fills the central band", note:"roughly <strong>68%</strong> of any normal curve", color:"sage" }, { term:"two sigma either side", does:"Fills a far wider band", note:"about 95%, which here is 154 cm to 186 cm" }] } },
    { type:"mcq", q:"A fair coin is flipped 5 times. P(exactly 3 heads):", options:["0.3125", "0.03125", "0.6", "0.5"], correct:0, point:"Counting an outcome means counting every arrangement of it, because the order the successes arrive in gives a different sequence but the same result.", explanation:"All 32 sequences of five flips are equally likely, and <strong>10</strong> of them carry exactly three heads, because the three heads may occupy any three of the five positions. That fixes the answer at 10/32 = 0.3125, whereas 0.03125 is what one named sequence such as HHHTT is worth on its own and quietly discards the other nine.", hint:"Count the ways three heads can be placed among five positions before you multiply anything.", skill:"independent-events", difficulty:3, visual:"spinner", viz:{ kind:"probability", outcomes:[{ label:"0 heads", p:0.03125 }, { label:"1", p:0.15625 }, { label:"2", p:0.3125 }, { label:"3", p:0.3125 }, { label:"4", p:0.15625 }, { label:"5", p:0.03125 }] },
      why:{"0.03125": "counts-the-result-not-the-ways", "0.6": "average-describes-a-single-trial", "0.5": "extra-flips-leave-the-chance-alone"},
      how:{ steps:["All <strong>32</strong> sequences of five flips are equally likely, so the work is counting the ones showing three heads.", "The heads may occupy any three of the five positions, which is <strong>10</strong> sequences, and 10/32 = 0.3125."], note:{ label:"What 0.03125 counts", text:"That is one named sequence such as HHHTT on its own, quietly dropping the other <strong>nine</strong>." } } },
    { type:"mcq", q:"A disease affects 1 person in 100. A test detects 90% of those who have it and wrongly flags 10% of those who do not. Someone tests positive. P(they have the disease):", options:["about 8%", "about 90%", "about 50%", "about 1%"], correct:0, point:"A test's accuracy is not the chance its result is right, because how rare the condition is decides how many of the positives were never ill at all.", explanation:"Out of 1000 people about 10 have the disease and 9 of those are caught, but the 990 healthy ones generate <strong>99</strong> false positives between them, since a tenth of a large group outweighs nine tenths of a tiny one. Everyone holding a positive result therefore belongs to a pool of 108, of whom only 9 are ill, which is about 8%.", hint:"Imagine a thousand people and count both kinds of positive result separately.", skill:"conditional-probability", difficulty:3, visual:"spinner", viz:{ kind:"probability", outcomes:[{ label:"Ill, tests positive", p:0.009 }, { label:"Healthy, tests positive", p:0.099 }, { label:"Tests negative", p:0.892 }] },
      why:{"about 90%": "denominator-need-not-be-the-whole", "about 50%": "outcomes-equally-likely-by-default", "about 1%": "condition-does-not-change-the-whole"},
      how:{ facts:[{ term:"10 ill of 1000", does:"Give 9 true positives", note:"nine tenths of a tiny group" }, { term:"the other 990", does:"Give false positives", note:"<strong>99</strong> of them, a tenth of a large group", color:"warm" }], note:{ label:"Reading the positive pile", text:"All 108 positives sit together and only 9 of them are ill, which is about <strong>8%</strong>." } } },
  ],
  13: [
    { type:"mcq", q:"|3+4i| (modulus) equals:", options:["25","5","7","1"], correct:1,
      explanation:"The real part 3 runs across and the imaginary part 4 runs up, at right angles to it, so the arrow reaching 3+4i is the hypotenuse of a right triangle with those two legs. Pythagoras then fixes its length at √(9+16)=<strong>5</strong>, and no shorter path from the origin to that point exists. The modulus therefore lands between the two parts rather than at their sum of 7.", skill:"modulus", difficulty:1,
      hint:"The modulus of a+bi comes from the Pythagorean theorem: √(a²+b²).", visual:"complex-plane",
      point:"A modulus is a distance from the origin, never one of the two parts, which is why it is never simply the larger of them.",
      viz:{ kind:"complexplane", showModulus:true, points:[{ re:3, im:0, label:"3" }, { re:0, im:4, label:"4i" }, { re:3, im:4, label:"|3+4i|=5" }] },
      why:{"7": "parts-add-into-one-number", "25": "forgets-to-take-root"},
      how:{ steps:["The real part 3 runs across and the imaginary part 4 runs up at right angles to it, so the arrow reaching 3+4i is the hypotenuse of a right triangle.", "Pythagoras fixes its length at √(9+16)=<strong>5</strong>, and no shorter path from the origin to that point exists.", "The modulus therefore lands between the two parts rather than at their sum of <strong>7</strong>."], formula:"|a+bi| = √(a² + b²)", caption:"The distance from the origin to any point on the plane." } },
    { type:"mcq", q:"i² equals:", options:["−1","1","i"], correct:0,
      explanation:"The number 1 sits one unit along the real axis and multiplying by i rotates any point a quarter turn anticlockwise, which carries it to i. A second turn from i swings the point from straight up to straight left, and the number sitting there is <strong>−1</strong>. The defining identity is a fact about geometry as much as about algebra, and it is what makes the imaginary axis worth having.", skill:"imaginary-unit", difficulty:1,
      hint:"Recall the defining property of the imaginary unit.", visual:"complex-plane",
      point:"Multiplying by i is a quarter turn of the plane, so doing it twice can only land on the negative reals.",
      viz:{ kind:"complexplane", showModulus:false, points:[{ re:1, im:0, label:"1" }, { re:0, im:1, label:"i" }, { re:-1, im:0, label:"i²=−1" }] },
      why:{"1": "i-squared-is-positive", "i": "i-squared-stays-imaginary"},
      how:{ steps:["Multiplying by i turns any point a quarter turn anticlockwise, so 1 on the real axis is carried to <strong>i</strong>.", "A second turn swings it from straight up to straight left, where the number sitting there is <strong>−1</strong>."] } },
    { type:"mcq", q:"Real part of (2+3i)+(1−i):", options:["2","5","3","1"], correct:2,
      explanation:"An imaginary term cannot be absorbed into a plain number, so 2 and 1 gather on the real axis while 3i and −i gather on the imaginary one. That produces <strong>3+2i</strong>, and the −i has moved the point downwards without touching its real coordinate. On the plane the sum is the tip of the first arrow shifted 1 across and 1 down by the second.", skill:"complex-arithmetic", difficulty:1,
      hint:"Add the real parts and imaginary parts separately; don't mix them.", visual:"complex-plane",
      point:"Addition keeps the two axes independent, so a real part can only ever be fed by real parts.",
      viz:{ kind:"complexplane", showModulus:true, points:[{ re:2, im:3, label:"2+3i" }, { re:1, im:-1, label:"1−i" }, { re:3, im:2, label:"3+2i" }] },
      why:{"5": "parts-add-into-one-number"},
      how:{ facts:[{ term:"Real parts", does:"Gather alone", note:"2 and 1 make <strong>3</strong>" }, { term:"Imaginary parts", does:"Gather alone", note:"3i and −i make 2i" }, { term:"Neither reaches the other", does:"So the sum is 3+2i", note:"the −i moved the point down without touching its real coordinate", color:"sage" }] } },
    { type:"mcq", q:"The conjugate of 3−2i is:", options:["3+2i","−3−2i","−3+2i"], correct:0,
      explanation:"Reflecting a point across the real axis leaves its horizontal coordinate untouched and reverses its vertical one, so 3 stays where it is and −2 becomes +2, giving <strong>3+2i</strong>. Flipping the real part as well would send the point across the imaginary axis instead, to a different number altogether. Only the mirror version multiplies back to something real, since (3−2i)(3+2i)=9+4=13.", skill:"conjugate", difficulty:1,
      hint:"The conjugate only flips the sign of the imaginary part.", visual:"complex-plane",
      point:"A conjugate is a mirror image in the real axis, which is why the real part is the one thing it cannot move.",
      viz:{ kind:"complexplane", showModulus:true, points:[{ re:3, im:-2, label:"3−2i" }, { re:3, im:2, label:"3+2i" }] },
      why:{"−3−2i": "sign-does-not-move-the-point", "−3+2i": "sign-does-not-move-the-point"},
      how:{ facts:[{ term:"Real part 3", does:"Never moves", note:"the mirror runs along the real axis itself" }, { term:"Imaginary part −2", does:"Reverses to +2", note:"which lands the conjugate at <strong>3+2i</strong>" }, { term:"Both flipped", does:"Crosses the other axis", note:"a different number altogether", color:"warm" }], formula:"(a+bi)(a−bi) = a² + b²", caption:"Why only the mirror version multiplies back to a real, here 9+4=13." } },
    { type:"mcq", q:"Imaginary part of (2+3i)(1−i):", options:["5","-5","-2","1"], correct:3,
      explanation:"Expanding gives 2−2i+3i−3i², and the final term is the one that changes character, since i²=−1 turns −3i² into a real +3. The real side therefore collects 2+3=5 while the two middle terms collapse to −2i+3i=<strong>i</strong>. The imaginary part is the coefficient sitting on that i, so it is 1, and the 5 on offer is the real part wearing the wrong label.", skill:"complex-multiplication", difficulty:1,
      hint:"Expand with FOIL and remember i²=−1 converts that term into a real number.", visual:"complex-plane",
      point:"In a product the two parts refuse to stay separate, because an imaginary times an imaginary comes back as a real.",
      viz:{ kind:"complexplane", showModulus:true, points:[{ re:2, im:3, label:"2+3i" }, { re:1, im:-1, label:"1−i" }, { re:5, im:1, label:"5+i" }] },
      why:{"5": "part-labels-interchangeable", "-2": "i-squared-stays-imaginary"},
      how:{ steps:["Expanding gives 2−2i+3i−3i², and the last term is the one that changes character, since i²=−1 turns −3i² into a real <strong>+3</strong>.", "The real side therefore collects 2+3=5, while the two middle terms collapse to −2i+3i=<strong>i</strong>.", "The imaginary part is the coefficient sitting on that i, so it is <strong>1</strong>."], note:{ label:"Where the 5 belongs", text:"It is the real part wearing the wrong label." } } },
    { type:"mcq", q:"Simplify (4+7i)/(2+i):", options:["3+2i","3−2i","2+3i"], correct:0,
      explanation:"Multiplying above and below by 2−i changes nothing about the value, yet it turns the denominator into (2+i)(2−i)=4+1=<strong>5</strong>, a plain real number that can be divided by termwise. The numerator becomes (4+7i)(2−i)=15+10i, so each part is halved by five to give 3+2i. The moduli confirm it, because √65 divided by √5 is √13, which is exactly the modulus of 3+2i.", skill:"complex-division", difficulty:2,
      hint:"Multiply top and bottom by the conjugate of the denominator to make it real.", visual:"complex-plane",
      point:"The conjugate is what makes division possible, because it is the one multiplier that empties the denominator of its imaginary part.",
      viz:{ kind:"complexplane", showModulus:true, points:[{ re:4, im:7, label:"4+7i" }, { re:2, im:1, label:"2+i" }, { re:3, im:2, label:"3+2i" }] },
      why:{"3−2i": "sign-does-not-move-the-point", "2+3i": "part-labels-interchangeable"},
      how:{ steps:["Multiplying above and below by 2−i changes nothing about the value, yet it turns the denominator into (2+i)(2−i)=4+1=<strong>5</strong>, a plain real number.", "The numerator becomes (4+7i)(2−i)=<strong>15+10i</strong>, and dividing each part by that five gives 3+2i."], note:{ label:"A check that skips the arithmetic", text:"√65 divided by √5 is √13, which is exactly the modulus of <strong>3+2i</strong>." } } },
    { type:"mcq", q:"i¹⁰⁰ equals:", options:["1","−1","i"], correct:0,
      explanation:"Every multiplication by i is a quarter turn, so four of them come back to where they started and i⁴=1. Since 100 is <strong>4·25</strong> with nothing left over, a hundred quarter turns are twenty five complete revolutions and the point never leaves the number 1. An exponent of 101 would sit one quarter turn further round, at i, which is why the remainder alone decides the answer.", skill:"powers-of-i", difficulty:2, championMove:"Skip building out the whole cycle: just compute n mod 4. A remainder of 0 means the exponent is a multiple of 4, so the power collapses straight to i⁴=1 with no further work.",
      hint:"Powers of i cycle every 4: find the remainder of the exponent divided by 4.", visual:"complex-plane",
      point:"Powers of i run round a cycle of four, so only the remainder of the exponent carries any information, never its size.",
      viz:{ kind:"complexplane", showModulus:false, points:[{ re:0, im:1, label:"i¹" }, { re:-1, im:0, label:"i²" }, { re:0, im:-1, label:"i³" }, { re:1, im:0, label:"i⁴=i¹⁰⁰" }] },
      why:{"i": "i-squared-stays-imaginary"},
      how:{ facts:[{ term:"i¹", does:"Turns a quarter", note:"landing at i" }, { term:"i²", does:"Turns a half", note:"landing at −1" }, { term:"i⁴", does:"Closes the circle", note:"back at <strong>1</strong>, where the cycle restarts" }], steps:["Since 100 is <strong>4·25</strong> with nothing left over, a hundred quarter turns are twenty five complete revolutions.", "The point never leaves 1, while an exponent of 101 would stop a quarter turn round from there, at <strong>i</strong>."] } },
    { type:"mcq", q:"One root of x²+2x+5=0 is:", options:["−1+2i","1+2i","−2+i"], correct:0,
      explanation:"The discriminant 4−20=<strong>−16</strong> is negative, so its square root is 4i rather than a real number and the formula returns (−2±4i)/2. Halving both parts puts the roots at −1±2i, one of them two units above the real axis and the other the same distance below. Real coefficients force that mirror symmetry, so −1+2i could never have turned up on its own.", skill:"quadratic-complex-roots", difficulty:3,
      hint:"Apply the quadratic formula: a negative discriminant means the roots are complex conjugates.", visual:"complex-plane",
      point:"A negative discriminant is not a dead end, it is the two roots leaving the real line together as a conjugate pair.",
      viz:{ kind:"complexplane", showModulus:true, points:[{ re:-1, im:2, label:"−1+2i" }, { re:-1, im:-2, label:"−1−2i" }] },
      why:{"1+2i": "sign-does-not-move-the-point", "−2+i": "part-labels-interchangeable"},
      how:{ steps:["The discriminant 4−20=<strong>−16</strong> is negative, so its square root is 4i rather than a real number.", "The formula then returns (−2±4i)/2, and halving both parts puts the roots at <strong>−1±2i</strong>.", "Real coefficients force that mirror symmetry, so one root sits <strong>two units</strong> above the real axis and the other the same distance below."] } },
    // Added so a short bank stops recycling itself.
    { type:"mcq", q:"Multiplying 3+i by i gives:", options:["−1+3i", "3i", "1+3i", "−1−3i"], correct:0, point:"Multiplying by i is a quarter turn about the origin, so the two parts swap roles and exactly one of them changes sign.", explanation:"Distributing the i gives 3i+i², and that second term stops being imaginary because i² is <strong>−1</strong>, which lands the product at −1+3i. The point has moved from 3 across and 1 up to 1 left and 3 up, the same distance √10 from the origin as before, since a turn cannot stretch anything. That alone rules out the bare 3i, which sits only 3 from the origin.", hint:"Distribute the i across both terms, then ask what the i times i term has become.", skill:"complex-multiplication", difficulty:1, visual:"complex-plane", viz:{ kind:"complexplane", showModulus:true, points:[{ re:3, im:1, label:"3+i" }, { re:-1, im:3, label:"i(3+i)=−1+3i" }] },
      why:{"3i": "i-squared-is-nothing", "1+3i": "i-squared-is-positive", "−1−3i": "sign-does-not-move-the-point"},
      how:{ facts:[{ term:"i·3", does:"Lifts 3 to 3i", note:"the real part is carried onto the imaginary axis" }, { term:"i·i", does:"Collapses to <strong>−1</strong>", note:"the imaginary part drops onto the real axis, sign reversed" }, { term:"Together", does:"Land at −1+3i", note:"3 across and 1 up becomes 1 left and 3 up" }], note:{ label:"What a turn cannot do", text:"The product is still √10 from the origin, so the bare 3i, sitting only <strong>3</strong> away, cannot be it." } } },
    { type:"mcq", q:"(5−2i)(5+2i) equals:", options:["29", "21", "25", "25+4i"], correct:0, point:"A number times its own conjugate always comes back real, and the real number it comes back as is the square of the modulus.", explanation:"The cross terms are +10i and −10i, which cancel precisely because the two factors differ only in that sign, leaving 25−4i². Since i² is −1 the last term arrives as <strong>+4</strong> rather than −4, so the product is 29, which is exactly |5−2i|²=25+4. Nothing is left on the imaginary axis for a 25+4i to describe, and reading i² as +1 is what turns the answer into 21.", hint:"Expand it as a difference of two squares, then ask what the squared i does to the sign of the second one.", skill:"conjugate", difficulty:1, visual:"complex-plane", viz:{ kind:"complexplane", showModulus:true, points:[{ re:5, im:-2, label:"5−2i" }, { re:5, im:2, label:"5+2i" }] },
      why:{"21": "i-squared-is-positive", "25": "i-squared-is-nothing", "25+4i": "i-squared-stays-imaginary"},
      how:{ steps:["The cross terms are +10i and −10i, which cancel precisely because the two factors differ only in that sign, leaving <strong>25−4i²</strong>.", "Since i² is −1 the last term arrives as <strong>+4</strong> rather than −4, so the product is 29, exactly |5−2i|²=25+4.", "Nothing is left on the imaginary axis for a 25+4i to describe, and reading i² as <strong>+1</strong> is what turns the answer into 21."] } },
    { type:"mcq", q:"The orbit of z ↦ z²+1 started at z=0 runs 0, 1, 2, 5, 26. This means:", options:["c=1 is outside the Mandelbrot set, since the orbit escapes to infinity", "c=1 is inside the Mandelbrot set, since every term is a whole number", "c=1 is on the boundary, since the orbit settles into a repeating cycle"], correct:0, why:{"c=1 is inside the Mandelbrot set, since every term is a whole number": "bounded-orbit-means-whole-numbers"}, point:"Membership of the set is decided by where an orbit ends up after forever, not by how tidy its first few terms happen to look.", explanation:"Each term is the square of the one before with 1 added, so once a term passes 2 the squaring outruns the addition and the gaps can only widen. From 5 the orbit jumps to <strong>26</strong> and then to 677, growth that no later term can undo, so it leaves every bounded region around the origin. The set holds only those c whose orbits stay near the origin forever, which is why whole numbers and a repeat that never comes are both beside the point.", hint:"Compare each term with the one before it and ask whether the gaps are closing or opening.", skill:"complex-arithmetic", difficulty:1, visual:"complex-plane", viz:{ kind:"sequence", terms:[0, 1, 2, 5, 26], highlight:[4] },
      how:{ steps:["Each term is the square of the one before with 1 added, so once a term passes <strong>2</strong> the squaring outruns the addition and the gaps can only widen.", "From 5 the orbit jumps to <strong>26</strong> and then to 677, growth that no later term can undo.", "It therefore leaves every bounded region around the origin, and the set holds only orbits that stay near it <strong>forever</strong>."], note:{ label:"Two things that decide nothing", text:"That the terms are whole numbers, and that a repeat never comes, are facts about the list rather than about where it goes." } } },
    { type:"mcq", q:"The distance between the points 7+2i and 2−10i on the complex plane is:", options:["13", "17", "√145", "12"], correct:0, point:"The gap between two points is the modulus of their difference, so a subtraction has to happen before any square root is taken.", explanation:"Subtracting gives (7−2)+(2−(−10))i = <strong>5+12i</strong>, the arrow running from one point to the other rather than either point on its own. Its length is √(25+144)=13, and the 5 and the 12 are only the horizontal and vertical halves of that journey, so neither measures it alone. Adding the two numbers instead produces 9−8i, a point with no bearing on how far apart they are.", hint:"Find the complex number that joins one point to the other before you measure anything.", skill:"modulus", difficulty:2, visual:"complex-plane", viz:{ kind:"complexplane", showModulus:true, points:[{ re:7, im:2, label:"7+2i" }, { re:2, im:-10, label:"2−10i" }, { re:5, im:12, label:"difference 5+12i" }] },
      why:{"17": "parts-add-into-one-number"},
      how:{ steps:["Subtracting gives (7−2)+(2−(−10))i=<strong>5+12i</strong>, the arrow running from one point to the other rather than either point on its own.", "Its length is √(25+144)=<strong>13</strong>, and the 5 and the 12 are only the horizontal and vertical halves of that journey.", "Adding the two numbers instead produces <strong>9−8i</strong>, a point with no bearing on how far apart they are."], formula:"|z₁ − z₂|", caption:"The gap between any two points, once the subtraction has been done." } },
    { type:"mcq", q:"The argument of −1+i, measured anticlockwise from the positive real axis, is:", options:["135°", "45°", "−45°", "225°"], correct:0, point:"An argument is only settled once the quadrant is known, because an inverse tangent cannot tell −1+i apart from 1−i.", explanation:"The point lies one unit left and one unit up, so it is in the second quadrant and its angle has to fall between 90° and 180°. Its two legs are equal, which opens 45° from the negative real axis, and measuring from the positive one instead leaves <strong>135°</strong>. Handing 1 over −1 to an inverse tangent returns −45°, the argument of 1−i, the point diagonally opposite this one.", hint:"Sketch the point and decide which quadrant it is in before you reach for an inverse tangent.", skill:"modulus", difficulty:2, visual:"complex-plane", viz:{ kind:"complexplane", showModulus:true, points:[{ re:1, im:0, label:"1" }, { re:-1, im:1, label:"−1+i at 135°" }] },
      why:{"45°": "sign-does-not-move-the-point", "−45°": "sign-does-not-move-the-point", "225°": "sign-does-not-move-the-point"},
      how:{ steps:["The point lies one unit left and one unit up, so it sits in the <strong>second quadrant</strong> and its angle falls between 90° and 180°.", "Its two legs are equal, which opens <strong>45°</strong> from the negative real axis.", "Measuring from the positive real axis instead leaves <strong>135°</strong>.", "An inverse tangent fed 1 over −1 returns <strong>−45°</strong>, which is where 1−i lives, the point diagonally opposite this one."] } },
    { type:"mcq", q:"z has modulus 2 and argument 50°, w has modulus 3 and argument 70°. Their product zw has:", options:["modulus 6 and argument 120°", "modulus 5 and argument 120°", "modulus 6 and argument 3500°", "modulus 6 and argument 20°"], correct:0, point:"A complex number acts on the plane as a stretch and a turn at once, which is why lengths multiply while angles merely add.", explanation:"Multiplying by w scales every length by <strong>3</strong> and rotates everything by 70°, so applying it to z carries the length 2 out to 6 and the angle 50° round to 120°. Those are two separate actions and neither borrows from the other, so there is no step at which the lengths are added or the angles multiplied. Subtracting 50° from 70° describes dividing by z instead, where the turn runs the other way.", hint:"Read w as an instruction rather than a number: what does it do to a length, and what does it do to an angle?", skill:"complex-multiplication", difficulty:2, visual:"complex-plane", viz:{ kind:"complexplane", showModulus:true, points:[{ re:1.286, im:1.532, label:"z" }, { re:1.026, im:2.819, label:"w" }, { re:-3, im:5.196, label:"zw" }] },
      why:{"modulus 5 and argument 120°": "lengths-follow-angles"},
      how:{ facts:[{ term:"Moduli 2 and 3", does:"Multiply to 6", note:"the length 2 is stretched out to <strong>6</strong>" }, { term:"Arguments 50° and 70°", does:"Add to 120°", note:"the angle 50° is turned round to 120°" }, { term:"The two actions", does:"Never borrow from each other", note:"lengths are not added and angles are not multiplied", color:"sage" }], note:{ label:"What subtraction would mean", text:"Taking 50° from 70° describes dividing by z instead, where the turn runs the other way." } } },
    { type:"mcq", q:"(1+i)⁸ equals:", options:["16", "1", "16i", "256"], correct:0, point:"A power turns and stretches at the same time, so arriving back on the real axis is not the same as arriving back where you started.", explanation:"Written in polar form 1+i is a length of √2 at 45°, so the eighth power has length (√2)⁸=<strong>16</strong> at 8×45°=360°. The full turn is what puts the answer back on the positive real axis and makes it a plain real number, but the eight stretches have carried it out to 16 rather than home to 1. Using 2 as the length instead of √2 is what inflates the answer to 256.", hint:"Convert to a length and an angle first, then ask what eight repetitions do to each of them separately.", skill:"complex-multiplication", difficulty:3, visual:"complex-plane", viz:{ kind:"sequence", terms:[1.414, 2, 2.828, 4, 5.657, 8, 11.314, 16], highlight:[7] },
      why:{"1": "lengths-follow-angles", "256": "forgets-to-take-root", "16i": "i-squared-stays-imaginary"},
      how:{ steps:["In polar form 1+i is a length of √2 at <strong>45°</strong>.", "The eighth power therefore has length (√2)⁸=<strong>16</strong> at 8×45°=360°.", "That full turn puts the answer back on the positive real axis, while the eight stretches have carried it out to 16 rather than home to 1.", "Using 2 as the length instead of √2 is what inflates the answer to <strong>256</strong>."], formula:"(r∠θ)ⁿ = rⁿ ∠ nθ", caption:"A power in polar form, with the length and the angle handled apart." } },
    { type:"mcq", q:"How many solutions does z⁴=16 have in ℂ, and where do they sit?", options:["Four, evenly spaced on the circle of radius 2", "Two, at 2 and −2", "Four, evenly spaced on the unit circle", "One, at 2"], correct:0, point:"An equation of degree n has exactly n solutions in the complex numbers, and for zⁿ=k they form an evenly spaced ring rather than a list.", explanation:"Raising to the fourth power quadruples an argument, so the four angles 0°, 90°, 180° and 270° all land on the same place while staying different numbers themselves. The modulus has to satisfy r⁴=16, which fixes <strong>r=2</strong> and not the 1 that the roots of unity would have given, putting the solutions at 2, 2i, −2 and −2i. Searching only the real line turns up 2 and −2, which is half of what the degree promises.", hint:"Settle the modulus from r⁴=16 first, then count the angles that quadruple to a whole number of turns.", skill:"quadratic-complex-roots", difficulty:3, visual:"complex-plane", viz:{ kind:"complexplane", showModulus:true, points:[{ re:2, im:0, label:"2" }, { re:0, im:2, label:"2i" }, { re:-2, im:0, label:"−2" }, { re:0, im:-2, label:"−2i" }] },
      why:{"Four, evenly spaced on the unit circle": "lengths-follow-angles", "One, at 2": "square-root-only-positive"},
      how:{ facts:[{ term:"Degree 4", does:"Promises four solutions", note:"one for each quarter turn of the argument" }, { term:"r⁴ = 16", does:"Fixes <strong>r=2</strong>", note:"not the 1 that the roots of unity would have given" }], steps:["Quadrupling an argument sends 0°, 90°, 180° and 270° all to the same place while they stay four different numbers.", "The solutions therefore sit at <strong>2, 2i, −2 and −2i</strong>, while searching the real line alone turns up only 2 and −2."] } },
  ],
  14: [
    { type:"mcq", q:"Sum of interior angles of a triangle (degrees):", options:["360°","180°","90°"], correct:1,
      explanation:"Slide a copy of each corner of the drawn 50°, 60° and 70° triangle so the three sit side by side on one edge and they close into a straight line, which is <strong>180°</strong> with nothing left over. Pulling any vertex about opens one angle by exactly what it closes in the others, so the total cannot drift, and 360° would need a shape with a fourth corner.", skill:"triangle-angles", difficulty:1, hint:"Recall the classic theorem for a triangle's angle sum; it isn't the same as a quadrilateral's.", visual:"triangle-construction",
      point:"Three corners of a triangle always hold exactly a half turn between them, however the triangle is stretched.",
      viz:{ kind:"triangle", a:6.128355544951824, b:6.928203230275509, c:7.5175409662872665, labels:{ a:"", b:"", c:"50° + 60° + 70° = 180°" } },
      why:{"360°": "angle-sum-is-a-number-to-recall", "90°": "angle-sum-is-a-number-to-recall"},
      how:{ steps:["Slide a copy of each corner of the drawn 50°, 60° and 70° triangle so the three sit side by side on one edge.", "They close into a straight line with nothing left over, which is <strong>180°</strong> exactly.", "Pull any vertex about and one angle opens by exactly what the other two close, so the total cannot drift."], note:{ label:"Why 360° is out", text:"A total of 360° would need a shape with a fourth corner." } } },
    { type:"mcq", q:"In a right triangle, the Pythagorean theorem states:", options:["a²+b²=c²","a+b=c","a²−b²=c²"], correct:0,
      explanation:"The legs of the drawn triangle are 3 and 4, so the squares standing on them hold 9 and 16, and <strong>9 + 16 = 25</strong> is exactly the square on the hypotenuse of 5. Adding the lengths themselves would give 7, longer than the hypotenuse the drawing actually has, so the relation can only hold one level up, between the squares.", skill:"pythagorean-theorem", difficulty:1, hint:"Think about how the two legs and the hypotenuse relate through their squares.", visual:"triangle-construction",
      point:"Pythagoras is a statement about areas rather than lengths, which is why the squares are there and a plain sum is not.",
      viz:{ kind:"triangle", a:5, b:3, c:4, labels:{ a:"c = 5", b:"a = 3", c:"b = 4" } },
      why:{"a+b=c": "sides-add-like-lengths"},
      how:{ facts:[{ term:"Legs 3 and 4", does:"Carry squares 9 and 16", note:"and <strong>9 + 16 = 25</strong>" }, { term:"Hypotenuse 5", does:"Carries the square 25", note:"exactly what the two legs hold between them" }, { term:"3 + 4", does:"Only reaches 7", note:"longer than the hypotenuse the drawing actually has", color:"warm" }] } },
    { type:"mcq", q:"A right triangle has legs 6 and 8. Hypotenuse:", options:["14","10","100","48"], correct:1,
      explanation:"Squaring the legs of this triangle gives 36 and 64, and their sum <strong>100</strong> is the square of the hypotenuse, so the hypotenuse is √100 and comes out at 10. The tempting 14 is 6 + 8, the journey along both legs rather than the shortcut the drawing takes across them.", skill:"pythagorean-theorem", difficulty:2, hint:"Apply the Pythagorean theorem; don't just add the two legs together.", visual:"triangle-construction",
      point:"The hypotenuse is always shorter than the two legs added, because it is the squares that do the adding, not the sides.",
      viz:{ kind:"triangle", a:10, b:6, c:8, labels:{ a:"c = 10", b:"6", c:"8" } },
      why:{"14": "sides-add-like-lengths", "100": "forgets-to-take-root"},
      how:{ steps:["Squaring the legs of this triangle gives 36 and 64, and their sum is <strong>100</strong>.", "That 100 is the square standing on the hypotenuse, so the side itself is √100 and measures <strong>10</strong>, not the 14 you get by walking 6 then 8."], formula:"c = √(a² + b²)", caption:"Two legs in, the side across from the right angle out." } },
    { type:"mcq", q:"Sum of interior angles of a quadrilateral:", options:["360°","180°","270°"], correct:0,
      explanation:"The diagonal drawn across the quadrilateral splits it into two triangles and shares out every original corner between them, so the four angles of the shape are precisely the six angles of those triangles. Two triangles carry <strong>180° each</strong>, which leaves 360° for the quadrilateral no matter how the outline is bent.", skill:"polygon-angles", difficulty:1, hint:"Try splitting the quadrilateral into two triangles with one diagonal.", visual:"triangle-construction",
      point:"A polygon's angle sum is only triangles counted, so one diagonal buys the whole result without a new theorem.",
      viz:{ kind:"parametric", x:function anonymous(t
) {
const pts=[[0,0],[5,0.4],[6,3],[1.2,3.4],[0,0],[6,3]];const i=Math.max(0,Math.min(pts.length-2,Math.floor(t)));return pts[i][0]+(t-i)*(pts[i+1][0]-pts[i][0])
}, y:function anonymous(t
) {
const pts=[[0,0],[5,0.4],[6,3],[1.2,3.4],[0,0],[6,3]];const i=Math.max(0,Math.min(pts.length-2,Math.floor(t)));return pts[i][1]+(t-i)*(pts[i+1][1]-pts[i][1])
}, tmin:0, tmax:5 },
      why:{"180°": "angle-sum-is-a-number-to-recall", "270°": "angle-sum-is-a-number-to-recall"},
      how:{ steps:["The diagonal drawn across the quadrilateral splits it into two triangles and shares out every original corner between them.", "The four angles of the shape are therefore exactly the six angles of those two triangles.", "Each triangle carries 180°, so the quadrilateral comes to <strong>360°</strong> however its outline is bent."] } },
    { type:"mcq", q:"A triangle has a base of 12 cm and a height of 5 cm (height measured perpendicular to that base). Its area, in cm², is:", options:["60","17","30"], correct:2,
      explanation:"This triangle stands on a base of <strong>12</strong> with a perpendicular height of 5, so it fills exactly half of the 12 by 5 rectangle that encloses it, and that rectangle holds 60 cm². Half of 60 is 30 cm², and sliding the apex sideways at that same height would change neither the base nor the height, so the area would not move either.", skill:"triangle-area", difficulty:1, hint:"Remember a triangle's area needs a factor of one-half; don't skip it.", visual:"triangle-construction",
      point:"The half in the triangle area rule is a rectangle being shared, not a correction factor to be remembered.",
      viz:{ kind:"triangle", a:9.433981132056603, b:6.4031242374328485, c:12, labels:{ a:"", b:"", c:"base 12 · height 5" } },
      why:{"17": "adds-where-it-should-multiply", "60": "area-formula-constant-is-decoration"},
      how:{ steps:["This triangle stands on a base of <strong>12</strong> with a perpendicular height of 5, so the rectangle enclosing it holds 60 cm².", "The triangle fills exactly half of that rectangle, which puts it at <strong>30</strong> cm²."], note:{ label:"Notice what does not matter", text:"Sliding the apex sideways at that same height changes neither the base nor the height, so the area does not move either." } } },
    { type:"mcq", q:"Triangle ABC is similar to triangle DEF, with DEF larger than ABC by a scale factor of 3. If side AB = 5, then the corresponding side DE equals:", options:["8","45","15"], correct:2,
      explanation:"Similarity pins all three angles and leaves one ratio free, so DE stands to AB in the same ratio as every other matching pair of sides in the two drawn triangles. That ratio is <strong>3</strong>, which turns AB = 5 into DE = 3 × 5 = 15, whereas adding 3 would have altered the shape instead of only its size.", skill:"similar-triangles", difficulty:2, hint:"Similar triangles scale sides linearly: multiply by the scale factor, don't add it.", visual:"triangle-construction",
      point:"A scale factor multiplies every length it touches, so a similar figure is the same shape read at a different size.",
      viz:{ kind:"parametric", x:function anonymous(t
) {
const pts=[[0,0],[5,0],[1.6,3],[0,0],[15,0],[4.8,9],[0,0]];const i=Math.max(0,Math.min(pts.length-2,Math.floor(t)));return pts[i][0]+(t-i)*(pts[i+1][0]-pts[i][0])
}, y:function anonymous(t
) {
const pts=[[0,0],[5,0],[1.6,3],[0,0],[15,0],[4.8,9],[0,0]];const i=Math.max(0,Math.min(pts.length-2,Math.floor(t)));return pts[i][1]+(t-i)*(pts[i+1][1]-pts[i][1])
}, tmin:0, tmax:6, marks:[{ t:1, label:"AB = 5" }, { t:4, label:"DE = 15" }] },
      why:{"8": "adds-where-it-should-multiply"},
      how:{ facts:[{ term:"The three angles", does:"Are all pinned", note:"similarity leaves only one ratio free" }, { term:"Every matching pair", does:"Shares that one ratio", note:"so DE = 3 × 5 = <strong>15</strong>" }, { term:"Adding 3 instead", does:"Would alter the shape", note:"rather than only its size", color:"warm" }] } },
    { type:"mcq", q:"A circle has radius 5. Which expression gives its exact area?", options:["25π","10π","5π"], correct:0,
      explanation:"The circle drawn here reaches 5 along every axis, and A = πr² turns that radius into π × 25, so the exact area is <strong>25π</strong> and no decimal is needed to say it. The rival 10π is 2πr, the distance once round the rim, which grows only in step with r and so cannot measure what the rim encloses.", skill:"circle-area", difficulty:2, hint:"Recall the area formula for a circle in terms of its radius, not its circumference.", visual:"triangle-construction",
      point:"Area is two lengths multiplied, so it answers to the square of the radius while the circumference answers to the radius itself.",
      viz:{ kind:"plot", f:(x) => Math.sqrt(25 - x * x), g:(x) => -Math.sqrt(25 - x * x), xmin:-10, xmax:10, ymin:-5.643564356435643, ymax:5.643564356435643, marks:[{ x:5, y:0, label:"r = 5" }, { x:0, y:5, label:"5", color:"sand" }] },
      why:{"10π": "area-grows-in-step-with-length", "5π": "area-grows-in-step-with-length"},
      how:{ steps:["The circle drawn here reaches 5 along every axis, and A = πr² turns that radius into π × 25.", "The exact area is therefore <strong>25π</strong>, and no decimal is needed to say it."], note:{ label:"What 10π measures", text:"10π is 2πr, the distance once round the rim, which grows only in step with r and so cannot measure what the rim encloses." } } },
    { type:"mcq", q:"An inscribed angle in a circle intercepts an arc measuring 80°. The measure of the inscribed angle, in degrees, is:", options:["80°","160°","20°","40°"], correct:3,
      explanation:"The arc swept out here is <strong>80°</strong>, and that is what a vertex at the centre would measure, since a central angle and its arc are the same number. A vertex sitting on the circle instead sees that arc from twice as far round and opens only half as wide, so it measures 40°, and sliding it along the remaining arc changes neither the arc nor the answer.", skill:"inscribed-angle-theorem", difficulty:3, championMove:"No need to hunt for the central angle or draw auxiliary radii: the Inscribed Angle Theorem lets you jump straight from arc measure to inscribed angle by simply halving it.", hint:"The inscribed angle relates to the arc by one specific operation. Which one?", visual:"triangle-construction",
      point:"An inscribed angle is half its arc wherever its vertex sits on the circle, which is what makes the theorem worth carrying.",
      viz:{ kind:"unitcircle", angle:80, showSin:false, showCos:false },
      why:{"80°": "centre-and-rim-see-the-same-angle", "160°": "inscribed-angle-doubles-the-central"},
      how:{ facts:[{ term:"The arc", does:"Measures <strong>80°</strong> across", note:"a central angle and its arc are the same number" }, { term:"A vertex on the rim", does:"Sees the same arc", note:"from twice as far round, so it opens half as wide, at <strong>40°</strong>" }], note:{ label:"Notice what you did not need", text:"Sliding the vertex along the remaining arc changes neither the arc nor the answer." } } },
    { type:"mcq", q:"A right triangle has legs 5 and 12. What is the hypotenuse?", options:["17","169","7","13"], correct:3,
      explanation:"The legs contribute 25 and 144, and their sum <strong>169</strong> is a perfect square, so the hypotenuse of the drawn triangle is exactly 13 and nothing has to be rounded. The 169 offered as an answer is that sum with the square root never taken, an area quoted where a length was wanted.", skill:"pythagorean-theorem", difficulty:1, hint:"Square each leg, add them, then take the square root.", visual:"triangle-construction",
      point:"Recognising a Pythagorean triple saves you the square root, but the square root is still what is happening underneath.",
      viz:{ kind:"triangle", a:13, b:5, c:12 },
      why:{"17": "sides-add-like-lengths", "169": "forgets-to-take-root"},
      how:{ facts:[{ term:"25 + 144", does:"Comes to <strong>169</strong>", note:"the square standing on the hypotenuse" }, { term:"√169", does:"Comes out exactly", note:"the hypotenuse is <strong>13</strong> with nothing to round" }, { term:"169 as an answer", does:"Is an area, not a length", note:"the square root was never taken", color:"warm" }] } },
    { type:"mcq", q:"Two angles of a triangle are 40° and 75°. What is the third?", options:["140","105","65"], correct:2,
      explanation:"The three corners have to fill <strong>180°</strong> between them, and 40 and 75 already account for 115 of it, so only 65° is left for the corner the drawing does not name. The 105 on offer subtracts 75 alone and quietly forgets that a second angle was given.", skill:"triangle-angle-sum", difficulty:1, hint:"All three angles sum to 180°: subtract both given angles from that.", visual:"triangle-construction",
      point:"Two angles of a triangle already fix the third, which is why nobody ever measures all three.",
      viz:{ kind:"triangle", a:6.4278760968653925, b:9.659258262890683, c:9.063077870366499, labels:{ a:"", b:"", c:"40° + 75° + ? = 180°" } },
      why:{"105": "any-two-angles-make-a-straight-line", "140": "any-two-angles-make-a-straight-line"},
      how:{ steps:["The three corners have to fill <strong>180°</strong> between them, and no triangle is exempt.", "40 and 75 already account for 115, so the unnamed corner is left with <strong>65°</strong>."], note:{ label:"Where 105 comes from", text:"Subtracting 75 alone and forgetting the second angle that was given." } } },
    { type:"mcq", q:"A central angle is 100°. What is the inscribed angle subtending the same arc?", options:["100°","200°","50°"], correct:2,
      explanation:"The angle drawn at the centre is <strong>100°</strong>, which measures the arc beneath it directly, and an inscribed angle standing on that same arc opens half as wide, so it reads 50°. Doubling instead would demand 200°, wider than a straight line, which no angle inside a circle can be.", skill:"inscribed-angle-theorem", difficulty:2, hint:"An inscribed angle is always half the central angle subtending the same arc.", visual:"triangle-construction",
      point:"The centre sees an arc at twice the angle any point on the rim sees it, so the two readings are never equal.",
      viz:{ kind:"unitcircle", angle:100, showSin:false, showCos:false },
      why:{"100°": "centre-and-rim-see-the-same-angle", "200°": "inscribed-angle-doubles-the-central"},
      how:{ steps:["An angle at the centre measures its arc directly, so the arc underneath is <strong>100°</strong>.", "An inscribed angle standing on that same arc opens half as wide, reading <strong>50°</strong>."], note:{ label:"Why 200 is impossible", text:"It is wider than a straight line, and no angle inside a circle can be." } } },
    { type:"mcq", q:"Two similar triangles have side ratio 4:1. What is their area ratio?", options:["4","8","16"], correct:2,
      explanation:"Cutting the larger triangle with lines parallel to its sides fills it with <strong>16</strong> copies of the smaller one, four along each edge and four rows deep. That is 4² rather than 4 because the base and the height each grew by the factor of 4, and the area is the two of them multiplied together.", skill:"similar-triangles-area-ratio", difficulty:2, hint:"Area scales with the square of the similarity ratio, not the ratio itself.", visual:"triangle-construction",
      point:"Scaling stretches a shape in two directions at once, so lengths grow by k while areas grow by k².",
      viz:{ kind:"parametric", x:function anonymous(t
) {
const pts=[[0,0],[4,0],[1.2,2.6],[0,0],[1,0],[0.3,0.65],[3.3,0.65],[3,0],[2,0],[0.6,1.3],[2.6,1.3],[2,0],[3,0],[0.8999999999999999,1.9500000000000002],[1.9000000000000004,1.9500000000000002],[1,0]];const i=Math.max(0,Math.min(pts.length-2,Math.floor(t)));return pts[i][0]+(t-i)*(pts[i+1][0]-pts[i][0])
}, y:function anonymous(t
) {
const pts=[[0,0],[4,0],[1.2,2.6],[0,0],[1,0],[0.3,0.65],[3.3,0.65],[3,0],[2,0],[0.6,1.3],[2.6,1.3],[2,0],[3,0],[0.8999999999999999,1.9500000000000002],[1.9000000000000004,1.9500000000000002],[1,0]];const i=Math.max(0,Math.min(pts.length-2,Math.floor(t)));return pts[i][1]+(t-i)*(pts[i+1][1]-pts[i][1])
}, tmin:0, tmax:15 },
      why:{"4": "area-grows-in-step-with-length"},
      how:{ steps:["Cutting the larger triangle with lines parallel to its sides fills it with <strong>16</strong> copies of the smaller one, four along each edge and four rows deep.", "That is 4² rather than 4 because the base and the height each grew by the factor of <strong>4</strong>, and the area is the two of them multiplied."] } },
    { type:"mcq", q:"A triangle has base 10 and height 6. What is its area?", options:["60","16","30"], correct:2,
      explanation:"Half of base times height reads ½ × 10 × 6 here, so the drawn triangle covers <strong>30</strong> square units. Dropping the half returns 60, which is the rectangle standing round the triangle rather than the triangle filling half of it.", skill:"triangle-area", difficulty:1, hint:"Area of a triangle is half the base times the height.", visual:"triangle-construction",
      point:"Base and height have to be perpendicular to one another, and once they are, any such pair gives the same area.",
      viz:{ kind:"triangle", a:6.708203932499369, b:9.219544457292887, c:10, labels:{ a:"", b:"", c:"base 10 · height 6" } },
      why:{"16": "adds-where-it-should-multiply", "60": "area-formula-constant-is-decoration"},
      how:{ formula:"A = ½ · base · height", caption:"The triangle as half of the rectangle that stands around it.", note:{ label:"Here", text:"½ × 10 × 6 covers <strong>30</strong> square units. Dropping the half returns 60, which is the rectangle and not the triangle inside it." } } },
    { type:"mcq", q:"A circle has radius 5. What is its area (nearest integer)?", options:["31","25","79"], correct:2,
      explanation:"The curve A = πr² climbs steeply, and at r = 5 it stands at <strong>78.54</strong>, which rounds to 79. The 25 on offer is r² with π quietly dropped, and 31 is 2πr, the length of the rim rather than the area inside it.", skill:"circle-area", difficulty:2, hint:"Area is π times the radius squared; that's different from the circumference formula.", visual:"triangle-construction",
      point:"π sits a little over 3, so a circle's area lands a little over three times the square of its radius.",
      viz:{ kind:"plot", f:(r) => Math.PI * r * r, xmin:0, xmax:7, vlines:[5], marks:[{ x:5, y:78.53981633974483, label:"≈ 79" }] },
      why:{"25": "area-formula-constant-is-decoration", "31": "area-grows-in-step-with-length"},
      how:{ facts:[{ term:"A = πr²", does:"Climbs steeply with r", note:"at r = 5 it stands at <strong>78.54</strong>, which rounds to 79", color:"sage" }, { term:"25", does:"Drops π altogether", note:"that is r² left on its own" }, { term:"31", does:"Measures the rim", note:"2πr is a length, not the area inside it" }] } },
    { type:"mcq", q:"Two lines cross. One angle is 42°. What is the vertical angle?", options:["138°","48°","42°"], correct:2,
      explanation:"The 42° angle and the angle beside it together fill a straight line, so that neighbour measures 138°, and the angle opposite the original fills a straight line with that same neighbour. It is therefore <strong>42°</strong> once more, which is why the crossing drawn here shows two equal pairs, and the 138 on offer is the neighbour rather than the opposite.", skill:"vertical-angles", difficulty:1, hint:"Vertical angles formed by two crossing lines are always equal to each other.", visual:"triangle-construction",
      point:"Vertical angles match because each shares a straight line with the same neighbour, not because the crossing looks symmetric.",
      viz:{ kind:"parametric", x:function anonymous(t
) {
const pts=[[-0.9389797489044508,0.16556746407071432],[0,0],[0.848048096156426,0.5299192642332049],[0,0],[0.9389797489044508,-0.16556746407071435],[0,0],[-0.8480480961564261,-0.5299192642332048]];const i=Math.max(0,Math.min(pts.length-2,Math.floor(t)));return pts[i][0]+(t-i)*(pts[i+1][0]-pts[i][0])
}, y:function anonymous(t
) {
const pts=[[-0.9389797489044508,0.16556746407071432],[0,0],[0.848048096156426,0.5299192642332049],[0,0],[0.9389797489044508,-0.16556746407071435],[0,0],[-0.8480480961564261,-0.5299192642332048]];const i=Math.max(0,Math.min(pts.length-2,Math.floor(t)));return pts[i][1]+(t-i)*(pts[i+1][1]-pts[i][1])
}, tmin:0, tmax:6, marks:[{ t:1, label:"42°" }] },
      why:{"138°": "any-two-angles-make-a-straight-line"},
      how:{ steps:["The 42° angle and the one beside it together fill a straight line, so that neighbour measures <strong>138°</strong>.", "The angle opposite the original fills a straight line with that same neighbour, so it is <strong>42°</strong> once more.", "The crossing drawn here therefore shows two equal pairs, and the 138 on offer is the neighbour rather than the opposite."] } },
    { type:"mcq", q:"A right triangle has hypotenuse 17 and one leg 8. What is the other leg?", options:["9","225","15"], correct:2,
      explanation:"The square on the hypotenuse holds 289 and the known leg accounts for 64 of it, so the remaining leg squared is the difference <strong>225</strong>. Its square root is 15, and adding rather than subtracting would have handed back a leg longer than the hypotenuse it stands under, which the drawing shows is impossible.", skill:"pythagorean-theorem", difficulty:2, hint:"Rearrange the Pythagorean theorem: subtract the squares, then take the square root.", visual:"triangle-construction",
      point:"Pythagoras runs backwards as readily as forwards: a missing leg is a subtraction under the same square root.",
      viz:{ kind:"triangle", a:17, b:8, c:15, labels:{ a:"hyp 17", b:"leg 8", c:"15" } },
      why:{"9": "sides-add-like-lengths", "225": "forgets-to-take-root"},
      how:{ steps:["The square on the hypotenuse holds 289 and the known leg accounts for 64 of it, so the remaining leg squared is the difference <strong>225</strong>.", "Its square root is <strong>15</strong>, and that is the leg the drawing leaves unmeasured."], note:{ label:"Why it has to be a subtraction", text:"Adding would have handed back a leg longer than the hypotenuse it stands under, which the drawing shows is impossible." } } },
  ],
  15: [
    { type:"mcq", q:"Is 17 prime?", options:["Yes","No","Only if even"], correct:0,
      explanation:"If 17 had a divisor it would come as one member of a pair multiplying to 17, and the smaller member of any such pair cannot exceed <strong>√17 ≈ 4.12</strong>. That leaves only 2, 3 and 4 worth testing, and none of them divides 17 evenly, so no such pair exists and nothing sits between 1 and 17.", skill:"primality", difficulty:1, hint:"Check whether any number up to its square root divides it evenly.", visual:"number-wheel",
      point:"A divisor bigger than the square root always has a partner smaller than it, so the search can stop at the square root.",
      viz:{ kind:"numberline", xmin:0, xmax:18, points:[{ x:2, label:"2" }, { x:3, label:"3" }, { x:4, label:"4" }, { x:17, label:"17" }], intervals:[{ from:2, to:4.123105625617661 }] },
      why:{"Only if even": "one-test-fits-every-divisor"},
      how:{ steps:["A divisor of 17 never comes alone, and the smaller member of its pair cannot exceed <strong>√17 ≈ 4.12</strong>.", "That leaves only 2, 3 and 4 worth testing, and <strong>none of them divides 17</strong>, so no pair exists and nothing sits between 1 and 17."] } },
    { type:"mcq", q:"GCD of 12 and 18:", options:["36","2","6"], correct:2,
      explanation:"Taking 12 away from 18 leaves <strong>6</strong>, and anything dividing both 12 and 18 has to divide that leftover as well. Since 6 divides 12 exactly twice, 6 is a common divisor, and nothing larger can be one, because a larger common divisor would still have to fit into a leftover of only 6.", skill:"gcd", difficulty:1, hint:"List the factors of each number and find the largest one they share.", visual:"number-wheel",
      point:"A common divisor has to survive subtraction, so whatever is left when the smaller number is taken from the larger still carries it.",
      viz:{ kind:"dots", n:18, chosen:[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], label:"18 = 12 + 6" },
      why:{"2": "stops-at-a-common-divisor", "36": "gcd-and-lcm-swapped"},
      how:{ steps:["Taking 12 away from 18 leaves <strong>6</strong>, and anything dividing both numbers has to divide that leftover as well.", "Six divides 12 exactly twice, so it is a common divisor, and nothing larger could fit inside a leftover of only <strong>6</strong>."], note:{ label:"Where 36 comes from", text:"36 is the first number both 12 and 18 divide into, which is the LCM, not the largest number dividing both." } } },
    { type:"mcq", q:"LCM of 4 and 6:", options:["2","24","12"], correct:2,
      explanation:"The multiples of 4 land on 4, 8, 12 while the multiples of 6 land on 6, 12, so the earliest number both lists reach is <strong>12</strong>. Every later shared value is then a multiple of that first one, which is why the next meeting is 24 and not 18 or 20.", skill:"lcm", difficulty:1, hint:"Find the smallest number that appears in both multiplication tables.", visual:"number-wheel",
      point:"Two multiplication tables meet on a schedule of their own, and the first meeting fixes the spacing of every later one.",
      viz:{ kind:"numberline", xmin:0, xmax:26, points:[{ x:4, open:true }, { x:6, open:true }, { x:8, open:true }, { x:12, label:"12" }, { x:16, open:true }, { x:18, open:true }, { x:20, open:true }, { x:24, label:"24" }] },
      why:{"2": "gcd-and-lcm-swapped", "24": "whole-numbers-not-primes"},
      how:{ facts:[{ term:"Multiples of 4", does:"Step by four", note:"4, 8, 12" }, { term:"Multiples of 6", does:"Step by six", note:"6, 12" }, { term:"12", does:"Sits on both lists", note:"the earliest number the two lists share", color:"sage" }], note:{ label:"Why the next meeting is 24", text:"Every later shared value is a multiple of the first one, so 18 and 20 are stepped straight over and <strong>24</strong> comes next." } } },
    { type:"mcq", q:"15 mod 4 equals:", options:["3","0","4"], correct:0, why:{"4": "mod-returns-the-divisor"},
      explanation:"The largest multiple of 4 that does not overshoot 15 is <strong>12</strong>, and the gap from there up to 15 measures 3. Were that gap as wide as 4, then 16 would have been the multiple to stop at instead, so 3 is what is left over.", skill:"modular-arithmetic", difficulty:1, hint:"Divide 15 by 4 and look at what's left over.", visual:"number-wheel",
      point:"A remainder is the distance past the last multiple you cleared, which is exactly why it can never reach the divisor itself.",
      viz:{ kind:"numberline", xmin:0, xmax:16, points:[{ x:4, open:true }, { x:8, open:true }, { x:12, label:"12" }, { x:15, label:"15" }], intervals:[{ from:12, to:15 }] },
      how:{ steps:["The largest multiple of 4 that does not overshoot 15 is <strong>12</strong>.", "The gap from there up to 15 is <strong>3</strong>, and a gap as wide as 4 would have meant stopping at 16 instead."] } },
    { type:"mcq", q:"Is 342 divisible by 3?", options:["Yes","No","Only by 9"], correct:0, why:{"Only by 9": "digit-sum-rule-read-backwards"},
      explanation:"Reading 342 as 3×100 + 4×10 + 2, and noting that 100 and 10 are each one more than a multiple of 3, the remainder of 342 is forced to match the remainder of <strong>3 + 4 + 2 = 9</strong>. Nine is a multiple of 3, so 342 lands on the grid of multiples rather than between two of them, at 3×114.", skill:"divisibility-rules", difficulty:1, hint:"Add up the digits and check whether that sum is divisible by 3.", visual:"number-wheel",
      point:"Ten leaves a remainder of 1 when divided by 3, so each digit contributes only its own value and the digit sum settles the whole number.",
      viz:{ kind:"numberline", xmin:334, xmax:350, points:[{ x:336, open:true }, { x:339, open:true }, { x:342, label:"342" }, { x:345, open:true }, { x:348, open:true }] },
      how:{ steps:["Stripping whole multiples of 3 out of the 300 and the 40 leaves <strong>3 + 4 + 2 = 9</strong> behind as the entire remainder.", "Nine is a multiple of 3, so 342 lands on the grid of multiples rather than between two of them, at <strong>3 × 114</strong>."], note:{ label:"Why not only by 9", text:"That digit sum of 9 passes the test for 9 too, and 342 really is <strong>9 × 38</strong>, but clearing 9 never cancels clearing 3." } } },
    { type:"mcq", q:"What is the prime factorization of 60?", options:["2² × 3 × 5","2 × 3² × 5","2 × 3 × 5²"], correct:0, why:{"2 × 3² × 5": "prime-exponents-guessed", "2 × 3 × 5²": "prime-exponents-guessed"},
      explanation:"Removing 2 twice drops 60 to 30 and then to <strong>15</strong>, which is odd, so no third 2 can come out and the count of 2s is settled at two. Dividing 15 by 3 leaves 5, which is prime and ends the chain at 1, so the exponent belongs on the 2 and the 3 and 5 appear once each.", skill:"prime-factorization", difficulty:2, hint:"Repeatedly divide by the smallest prime that still works, and track each factor.", visual:"number-wheel",
      point:"Dividing out the smallest prime that still fits cannot skip a factor, because anything smaller would already have been taken.",
      viz:{ kind:"sequence", terms:[60, 30, 15, 5, 1], highlight:[4] },
      how:{ steps:["Two 2s come out of 60 in turn, dropping it to 30 and then to <strong>15</strong>.", "Fifteen is odd, so no third 2 can follow and the count of 2s is settled at <strong>two</strong>.", "Dividing 15 by 3 leaves the prime <strong>5</strong>, which ends the chain, so the 3 and the 5 each appear once."] } },
    { type:"mcq", q:"GCD of 84 and 126 using the Euclidean algorithm:", options:["84","21","42"], correct:2,
      explanation:"Dividing 126 by 84 leaves a remainder of <strong>42</strong>, so the pair (126, 84) can be replaced by (84, 42) without any common divisor being gained or lost. Dividing 84 by 42 leaves nothing at all, which ends the chain, and the last remainder before that zero is therefore the largest number dividing both.", skill:"gcd", difficulty:2, championMove:"Skip listing every factor of 126 and 84. Just take remainders: GCD(126,84)→GCD(84,42)→GCD(42,0)=42. This lands on the answer in two quick steps no matter how large the numbers are.", hint:"Keep dividing and taking remainders until you hit a remainder of zero.", visual:"number-wheel",
      point:"Swapping a pair for the smaller number and the remainder leaves every common divisor untouched, so the shrinking pair still holds the answer.",
      viz:{ kind:"sequence", terms:[126, 84, 42, 0], highlight:[2] },
      why:{"21": "stops-at-a-common-divisor", "84": "whole-numbers-not-primes"},
      how:{ steps:["Dividing 126 by 84 leaves a remainder of <strong>42</strong>, so the work moves on to the pair (84, 42).", "Dividing 84 by 42 leaves <strong>nothing at all</strong>, which ends the chain, and the last remainder before that zero is the answer."], note:{ label:"Where 84 comes from", text:"84 goes into 126 once with 42 to spare, so it fails to divide 126 at all and cannot be a common divisor." } } },
    { type:"mcq", q:"7³ mod 5 equals:", options:["3","2","1"], correct:0,
      explanation:"Seeing that 7 and 2 leave the same remainder on division by 5 makes every power of 7 match the same power of 2, so 7³ behaves exactly like <strong>2³ = 8</strong>. Eight leaves 3 on division by 5, and the long way round agrees, since 343 is 68 fives with 3 to spare.", skill:"modular-arithmetic", difficulty:3, hint:"Reduce the base mod 5 first, then work with that smaller number.", visual:"number-wheel",
      point:"Reducing before multiplying is safe because a remainder already carries everything about a number that arithmetic mod 5 can see.",
      viz:{ kind:"sequence", terms:[2, 4, 3, 1], highlight:[2] },
      why:{"1": "powers-come-back-to-one", "2": "everything-reduces-by-the-modulus"},
      how:{ steps:["Seven and 2 leave the same remainder on division by 5, so every power of 7 matches the same power of <strong>2</strong>.", "That turns the question into <strong>2³ = 8</strong>, and 8 leaves 3.", "The long way round agrees, since 343 is <strong>68 fives with 3 to spare</strong>."] } },
    // Added so a short bank stops recycling itself.
    { type:"mcq", q:"Is 2222 divisible by 4?", options:["Yes, because 2222 is even", "Yes, because 2 + 2 + 2 + 2 = 8 is a multiple of 4", "No, it leaves a remainder of 2"], correct:2, point:"A test for 4 is allowed to look only at the last two digits, because every whole hundred is already a whole number of fours.", explanation:"Since 100 divides exactly by 4, the 2200 buried inside 2222 adds nothing to the remainder and only <strong>22</strong> is left to judge. Twenty two sits two above 20, the nearest multiple of 4 beneath it, so 2222 lands two past 2220 instead of on it.", hint:"Work out what a whole hundred does to a division by 4, then cut the number down to what is left.", skill:"divisibility-rules", difficulty:1, visual:"number-wheel", viz:{ kind:"numberline", xmin:2214, xmax:2230, points:[{ x:2216, open:true }, { x:2220, open:true }, { x:2222, label:"2222" }, { x:2224, open:true }, { x:2228, open:true }] },
      why:{"Yes, because 2222 is even": "one-test-fits-every-divisor", "Yes, because 2 + 2 + 2 + 2 = 8 is a multiple of 4": "one-test-fits-every-divisor"},
      how:{ facts:[{ term:"Even", does:"Rules out odd only", note:"every multiple of 4 is even, but not the reverse" }, { term:"Digit sum 8", does:"Tests 3 and 9", note:"a digit sum says nothing about 4" }, { term:"Last two digits", does:"Settle it", note:"the 2200 above them is already 550 fours", color:"sage" }], steps:["Only <strong>22</strong> is left to judge, and the nearest multiple of 4 beneath it is 20.", "Twenty two sits two above that, so 2222 lands two past <strong>2220</strong> instead of on it."] } },
    { type:"mcq", q:"Is 1 a prime number?", options:["Yes, it is divisible only by 1 and itself", "Only under some conventions", "No, it has only one divisor"], correct:2, point:"Prime means exactly two divisors, so it is the count that decides, not the fact that nothing awkward divides in.", explanation:"One has a single divisor, itself, which leaves it a divisor short of what a prime needs. Letting it in would also cost the uniqueness of prime factorisation, since <strong>12 = 2² × 3</strong> could then be padded with any number of 1s and read back as a different factorisation each time.", hint:"Count the divisors of 1, then compare that count with the one the definition of a prime demands.", skill:"primality", difficulty:1, visual:"number-wheel", viz:{ kind:"sequence", terms:[1, 2, 2, 3, 2, 4], highlight:[0] },
      why:{"Yes, it is divisible only by 1 and itself": "prime-is-a-search-that-comes-up-empty"},
      how:{ facts:[{ term:"1", does:"Has one divisor", note:"itself, and nothing else", color:"warm" }, { term:"2", does:"Has exactly two", note:"1 and 2, which is what prime asks for" }, { term:"4", does:"Has three", note:"1, 2 and 4, so it is composite" }], note:{ label:"What letting it in would cost", text:"<strong>12 = 2² × 3</strong> could then be padded with any number of 1s and read back differently each time, so factorisation would stop being unique." } } },
    { type:"mcq", q:"Which of 8, 9 and 10 is coprime to 15?", options:["9", "8", "10"], correct:1, point:"Coprime is a claim about shared primes, so a number passes only by missing every prime the other one is built from.", explanation:"Fifteen is built from <strong>3 and 5</strong>, so any candidate carrying either of those shares a factor and fails. Nine carries the 3 and ten carries the 5, while eight is nothing but 2s, which leaves it with no prime in common and a gcd of 1.", hint:"Break 15 into its primes first, then test each candidate against every one of them rather than against 15 as a whole.", skill:"gcd", difficulty:1, visual:"number-wheel", viz:{ kind:"dots", n:15, chosen:[2, 4, 5, 8, 9, 11, 14], label:"filled = shares a factor with 15" },
      why:{"9": "whole-numbers-not-primes", "10": "whole-numbers-not-primes"},
      how:{ facts:[{ term:"15 = 3 × 5", does:"Sets the primes to miss", note:"carry either one and you share a factor" }, { term:"9 = 3²", does:"Carries the 3", note:"gcd 3, so not coprime" }, { term:"10 = 2 × 5", does:"Carries the 5", note:"gcd 5, so not coprime" }, { term:"8 = 2³", does:"Carries neither", note:"gcd <strong>1</strong>, which is what coprime means", color:"sage" }] } },
    { type:"mcq", q:"Is 8217 divisible by 11?", options:["No, because 8 + 2 + 1 + 7 = 18 is not a multiple of 11", "Yes, it is 11 × 747", "No, because neither 82 nor 17 is a multiple of 11"], correct:1, point:"A plain digit sum works for 3 and 9 only because 10 leaves 1 there, and 11 needs a different test because 10 leaves −1 instead.", explanation:"Each power of 10 swings between 1 and −1 on division by 11, so the remainder of 8217 is forced to match <strong>7 − 1 + 2 − 8 = 0</strong>, counted from the units digit upwards. Zero is itself a multiple of 11, so 8217 sits on the grid of multiples rather than between two of them, at 11 × 747.", hint:"Work out what 10 leaves on division by 11, and let that answer decide the sign each digit carries.", skill:"divisibility-rules", difficulty:2, visual:"number-wheel", viz:{ kind:"sequence", terms:[7, 6, 8, 0], highlight:[3] },
      why:{"No, because 8 + 2 + 1 + 7 = 18 is not a multiple of 11": "one-test-fits-every-divisor", "No, because neither 82 nor 17 is a multiple of 11": "one-test-fits-every-divisor"},
      how:{ steps:["On division by 11 the place values run <strong>1, −1, 1, −1</strong> from the units upwards, so the digits alternate in sign.", "That gives <strong>7 − 1 + 2 − 8 = 0</strong>, and zero is itself a multiple of 11, so 8217 sits at 11 × 747."], note:{ label:"The two near misses", text:"The plain sum <strong>8 + 2 + 1 + 7</strong> is the test for 3 and 9, and chopping 8217 into 82 and 17 tests nothing at all." } } },
    { type:"mcq", q:"Sieving the numbers up to 100, the last prime whose multiples still need crossing out is:", options:["97", "7", "11", "50"], correct:1, point:"Every composite hides a prime factor no larger than the square root of it, so the sieve runs out of useful work long before it runs out of numbers.", explanation:"A composite below 100 splits into two factors whose smaller member cannot exceed <strong>√100 = 10</strong>, so each one is already struck out by some prime of 10 or less. The primes at or below 10 stop at 7, and by the time 11 comes round its smallest uncrossed multiple is 121, which is past the end of the table.", hint:"Ask how small the smaller of the two factors of a composite below 100 is forced to be.", skill:"primality", difficulty:2, visual:"number-wheel", viz:{ kind:"sequence", terms:[2, 3, 5, 7, 11], highlight:[3] },
      why:{"50": "prime-is-a-search-that-comes-up-empty", "97": "prime-is-a-search-that-comes-up-empty"},
      how:{ steps:["A composite below 100 splits into two factors whose smaller member cannot exceed <strong>√100 = 10</strong>.", "The primes at or below 10 stop at <strong>7</strong>, so every composite in the table is already struck out by then.", "By the time 11 comes round its smallest uncrossed multiple is <strong>121</strong>, which is past the end of the table."] } },
    { type:"mcq", q:"How many divisors does 72 have?", options:["6", "5", "36", "12"], correct:3, why:{"6": "divisor-count-counts-primes", "5": "divisor-count-counts-primes"}, point:"A divisor is a choice of exponent for each prime, and zero counts as one of the choices, which is where the extra one in each bracket comes from.", explanation:"Writing 72 as <strong>2³ × 3²</strong> turns every divisor into a pick of nought to three twos alongside nought to two threes, so one prime offers four options and the other offers three. Those choices are independent, so the counts multiply to 12, and listing the divisors from 1 up to 72 produces exactly twelve numbers.", hint:"Put 72 into prime form, then count the options open to each exponent, the zero one included.", skill:"prime-factorization", difficulty:2, visual:"number-wheel", viz:{ kind:"dots", n:12, k:12, label:"τ(72) = 4 × 3 = 12" },
      how:{ steps:["Writing 72 as <strong>2³ × 3²</strong> turns every divisor into a pick of how many 2s and how many 3s to take.", "The 2 offers nought up to three, which is <strong>four</strong> choices, while the 3 offers nought up to two, which is three.", "Those picks are independent, so they multiply to <strong>12</strong>, and listing the divisors from 1 to 72 gives exactly twelve."], formula:"(3 + 1)(2 + 1) = 12", caption:"The divisor count, read straight off the exponents." } },
    { type:"mcq", q:"3¹⁰⁰ mod 7 equals:", options:["4", "2", "1", "0"], correct:0, point:"Fermat hands you the length of the cycle, so an enormous exponent matters only through its remainder on division by that length.", explanation:"Seven is prime and does not divide 3, so 3⁶ comes back to 1 and the powers repeat with period six from there. Since 100 is <strong>16 sixes with 4 to spare</strong>, 3¹⁰⁰ lands exactly where 3⁴ lands, and 81 leaves 4 on division by 7.", hint:"Find the exponent at which the powers of 3 first return to 1 mod 7, then divide 100 by that number rather than by 7.", skill:"modular-arithmetic", difficulty:3, visual:"number-wheel", viz:{ kind:"sequence", terms:[3, 2, 6, 4, 5, 1, 3, 2, 6, 4], highlight:[3, 9] },
      why:{"1": "powers-come-back-to-one", "2": "everything-reduces-by-the-modulus"},
      how:{ steps:["Seven is prime and does not divide 3, so 3⁶ comes back to <strong>1</strong> and the powers repeat with period six.", "One hundred is <strong>16 sixes with 4 to spare</strong>, so 3¹⁰⁰ lands exactly where 3⁴ lands.", "And 3⁴ is 81, which leaves <strong>4</strong> on division by 7."], formula:"aᵖ⁻¹ ≡ 1 (mod p)", caption:"Fermat's little theorem, for any prime p that does not divide a." } },
    { type:"mcq", q:"The smallest positive value of 15x + 6y, for integers x and y, is:", options:["1", "6", "3", "90"], correct:2, point:"The values ax + by can reach are exactly the multiples of gcd(a, b), so the gcd sets both the floor and the spacing of everything reachable.", explanation:"Three divides 15 and 6, so it divides every combination of them, and nothing between 1 and 3 can ever be hit. Bézout then supplies the pair that reaches the floor, since <strong>15 − 12 = 3</strong> comes from x = 1 with y = −2, which makes 3 attainable and therefore the smallest.", hint:"Find what divides both 15 and 6, then ask what that forces about every combination built from them.", skill:"gcd", difficulty:3, visual:"number-wheel", viz:{ kind:"numberline", xmin:0, xmax:31, points:[{ x:3, label:"3" }, { x:6, open:true }, { x:9, open:true }, { x:12, open:true }, { x:15, open:true }, { x:18, open:true }, { x:21, open:true }, { x:24, open:true }, { x:27, open:true }, { x:30, open:true }] },
      why:{"1": "stops-at-a-common-divisor", "90": "whole-numbers-not-primes"},
      how:{ steps:["Three divides 15 and 6 alike, so every value of 15x + 6y is a multiple of <strong>3</strong>.", "That rules out 1 and 2 outright, leaving 3 as the lowest the expression could possibly reach.", "Taking x = 1 with y = −2 gives <strong>15 − 12 = 3</strong>, so the floor is genuinely attained."] } },
  ],
  16: [
    { type:"mcq", q:"Simple interest on $1000 at 5% for 2 years:", options:["50","102.50","100"], correct:2,
      explanation:"The 5% is applied to the original $1,000 every year and never to the interest already sitting in the account, so each year adds the same <strong>$50</strong>. Two such years therefore add to $100, and the total climbs as a straight line rather than a curve, which is why the compound figure of $102.50 sits $2.50 above it.", skill:"simple-interest", difficulty:1, hint:"Simple interest is just principal times rate times time: no compounding involved.", visual:"growth-curve",
      point:"Simple interest never looks at the balance, only at the principal, so every year adds exactly the same amount.",
      viz:{ kind:"plot", f:(t) => 1000 * 0.05 * t, xmin:0, xmax:2, marks:[{ x:1, y:50, label:"50" }, { x:2, y:100, label:"100", color:"sage" }], vlines:[2] },
      why:{"50": "rate-applied-once", "102.50": "schedule-does-not-matter"},
      how:{ steps:["The 5% is charged on the original $1,000 every year and never on the interest already sitting there, so each year adds the same <strong>$50</strong>.", "Two such years come to <strong>$100</strong>, and the balance climbs as a straight line rather than a curve."], note:{ label:"Where 102.50 comes from", text:"Compounding would let the first year's $50 earn its own 5%, which lifts the two year total by a further <strong>$2.50</strong>." } } },
    { type:"mcq", q:"Compound interest grows:", options:["Faster than simple interest over time","Slower than simple interest","Identically to simple interest"], correct:0,
      explanation:"Simple interest returns the rate on the principal alone, so its balance rises by a fixed step every year and stays straight. Compound interest returns the rate on whatever is in the account, so each year's gain is larger than the one before and the two paths separate ever faster, reaching <strong>$3,386</strong> against $2,250 after twenty five years at 5%.", skill:"compound-vs-simple", difficulty:1, hint:"Compare how each type treats interest that was already earned.", visual:"growth-curve",
      point:"Compound interest pays interest on interest, and that feedback is what bends a straight line into a curve.",
      viz:{ kind:"plot", f:(t) => 1000 * Math.pow(1.05, t), g:(t) => 1000 + 50 * t, dashG:true, xmin:0, xmax:25, marks:[{ x:0, y:1000, label:"1000" }, { x:25, y:3386.35, label:"3386" }] },
      why:{"Identically to simple interest": "rate-times-term"},
      how:{ facts:[{ term:"Simple", does:"Pays on the principal", note:"a fixed step every year, so the balance stays straight" }, { term:"Compound", does:"Pays on the balance", note:"each year's gain is larger than the one before", color:"sage" }], note:{ label:"The size of the gap", text:"Twenty five years at 5% turns $1,000 into <strong>$3,386</strong> compounded, against $2,250 simple, and the two paths separate ever faster." } } },
    { type:"mcq", q:"$500 invested at 10% compounded annually, value after 1 year:", options:["50","605","550"], correct:2,
      explanation:"A single year at 10% multiplies the balance by <strong>1.10</strong>, so $500 becomes $550 and nothing further has had time to compound. The figure 605 is where two years would land, and 50 is the interest on its own rather than the value the question asks for.", skill:"compound-interest", difficulty:2, hint:"Multiply the principal by (1 + rate) for one compounding period.", visual:"growth-curve",
      point:"One compounding period is one multiplication by (1 + r), not an addition of the rate onto the principal.",
      viz:{ kind:"plot", f:(t) => 500 * Math.pow(1.1, t), xmin:0, xmax:5, marks:[{ x:0, y:500, label:"500" }, { x:1, y:550, label:"550", color:"sage" }], vlines:[1] },
      why:{"50": "stops-before-last-step", "605": "money-earns-from-arrival"},
      how:{ steps:["One year at 10% multiplies the balance by <strong>1.10</strong>, and nothing further has had time to compound.", "So $500 becomes <strong>$550</strong>."], note:{ label:"The two near misses", text:"605 is where a second year would land, and 50 is the interest on its own rather than the value asked for." } } },
    { type:"mcq", q:"Present value calculations are used to:", options:["Find today's worth of future money","Find future spending","Calculate taxes"], correct:0,
      explanation:"Any sum held today can be invested and will grow, so a future sum has to be shrunk by that same growth factor before the two can be compared honestly. Dividing by (1+r)ⁿ does exactly that shrinking, which is why $1,000 due in ten years at 5% is worth only <strong>$613.91</strong> right now, and why the number falls the further out the payment sits.", skill:"present-value", difficulty:1, hint:"Think about converting a value from a future point in time back to today.", visual:"growth-curve",
      point:"Money carries a date, so a dollar promised in ten years is not the same object as a dollar in hand.",
      viz:{ kind:"plot", f:(t) => 1000 * Math.pow(1.05, -t), xmin:0, xmax:10, marks:[{ x:0, y:1000, label:"1000 today" }, { x:10, y:613.9133, label:"613.91", color:"sage" }] },
      why:{"Find future spending": "factor-direction-does-not-matter"},
      how:{ formula:"PV = FV / (1 + r)ⁿ", caption:"What a future payment is worth today, once the growth it missed is taken back out.", note:{ label:"Why it shrinks", text:"Any sum held today could have been invested, so $1,000 due in ten years at 5% is worth <strong>$613.91</strong> now, and less the further out it sits." } } },
    { type:"mcq", q:"Using the Rule of 72, approximately how many years will it take an investment to double in value at an 8% annual interest rate?", options:["12","8","9"], correct:2, why:{"8": "rule-of-72-multiplies"},
      explanation:"Doubling asks when the growth factor 1.08ⁿ first reaches 2, and logarithms answer that with ln2/ln1.08 ≈ 9.01 years. Dividing 72 by the rate reproduces that to within a few days, so <strong>9 years</strong> is right, while 8 and 12 are the doubling times of rates that are not 8%.", skill:"rule-of-72", difficulty:1, championMove:"Skip the logarithms entirely: divide 72 by the interest rate. It's a mental-math shortcut accurate to within a few weeks for rates roughly between 6% and 10%.", hint:"Divide 72 by the interest rate percentage for a quick doubling-time estimate.", visual:"growth-curve",
      point:"Doubling time depends on the rate alone and never on how much money was put in to begin with.",
      viz:{ kind:"plot", f:(t) => Math.pow(1.08, t), xmin:0, xmax:15, hlines:[2], marks:[{ x:0, y:1, label:"×1" }, { x:9.01, y:2, label:"9 yrs", color:"sage" }] },
      how:{ steps:["Doubling asks when the growth factor 1.08ⁿ first reaches 2, which logarithms settle at ln2/ln1.08 ≈ <strong>9.01</strong> years.", "Dividing 72 by the rate reproduces that to within a few days, so <strong>9 years</strong> stands, while 8 and 12 belong to rates that are not 8%."], formula:"n ≈ 72 / r", caption:"Doubling time read off the rate alone, close enough to use in your head." } },
    { type:"mcq", q:"$1000 invested at 10% compounded annually, value after 3 years:", options:["1300","1330","1331"], correct:2,
      explanation:"The first year adds $100, but the second year's 10% is taken on $1,100 and so adds $110, and the third is taken on $1,210 and adds $121. Those rising increments come to $331 rather than the flat $300 that simple interest would hand over, which puts the balance at <strong>$1,331</strong>.", skill:"compound-interest", difficulty:2, hint:"Compound each year's running total by 10%, three times in a row.", visual:"growth-curve",
      point:"Each year's interest is charged on the previous year's total, so the increments themselves grow.",
      viz:{ kind:"plot", f:(t) => 1000 * Math.pow(1.1, t), g:(t) => 1000 + 100 * t, dashG:true, xmin:0, xmax:3, marks:[{ x:0, y:1000, label:"1000" }, { x:3, y:1331, label:"1331", color:"sage" }] },
      why:{"1300": "rate-times-term"},
      how:{ steps:["The first year adds $100, but the second year's 10% is taken on $1,100 and so hands over <strong>$110</strong>.", "The third is taken on $1,210 and hands over <strong>$121</strong>.", "Those rising amounts come to $331 rather than the flat $300 simple interest would pay, which puts the balance at <strong>$1,331</strong>."] } },
    { type:"mcq", q:"You want to have $1000 in 2 years. If you can earn 5% annual interest compounded annually, how much should you invest today (to the nearest cent)?", options:["900.00","952.38","907.03"], correct:2,
      explanation:"Two years at 5% multiply any deposit by 1.05² = 1.1025, so hitting $1,000 means starting from 1000 divided by that factor, which is <strong>$907.03</strong>. The tempting 952.38 divides by 1.05 once only and so buys a single year of growth where the question asks for two.", skill:"present-value", difficulty:2, hint:"Divide by (1+rate) raised to the number of years; discounting is compounding in reverse.", visual:"growth-curve",
      point:"Discounting is compounding read backwards, so the factor that grows money forwards is the one that shrinks it back.",
      viz:{ kind:"plot", f:(t) => 1000 * Math.pow(1.05, t - 2), xmin:0, xmax:2, hlines:[1000], marks:[{ x:0, y:907.03, label:"907.03" }, { x:2, y:1000, label:"1000", color:"sage" }] },
      why:{"900.00": "returns-subtract", "952.38": "rate-applied-once"},
      how:{ steps:["Two years at 5% multiply any deposit by 1.05² = <strong>1.1025</strong>.", "Reaching $1,000 therefore means starting from 1000 divided by that factor, which is <strong>$907.03</strong>.", "The tempting 952.38 divides by 1.05 once only, buying <strong>one year</strong> of growth where the question asks for two."] } },
    { type:"mcq", q:"You deposit $200 at the end of each year into an account earning 5% annual interest, compounded annually. What is the account's value right after the third deposit (to the nearest cent)?", options:["600.00","661.50","630.50"], correct:2,
      explanation:"The first $200 has two further years to compound and reaches $220.50, the second has one and reaches $210, and the third arrives at the very moment of valuation so it earns nothing at all. Adding those gives <strong>$630.50</strong>, and the $30.50 above the $600 paid in is precisely the interest the earlier deposits had time to earn.", skill:"annuity-future-value", difficulty:3, hint:"Each deposit compounds for a different number of years: the most recent one earns none yet.", visual:"growth-curve",
      point:"In an annuity each payment has a different amount of time left to work, so equal deposits are never worth equal amounts.",
      viz:{ kind:"sequence", terms:[200, 410, 630.5], highlight:[2] },
      why:{"661.50": "money-earns-from-arrival"},
      how:{ facts:[{ term:"First $200", does:"Compounds for two years", note:"it arrives at valuation worth $220.50" }, { term:"Second $200", does:"Compounds for one", note:"it arrives worth $210" }, { term:"Third $200", does:"Earns nothing at all", note:"it lands on the very day the account is valued", color:"warm" }], note:{ label:"Where the extra comes from", text:"The three together make <strong>$630.50</strong>, and the $30.50 above the $600 paid in is exactly what the earlier deposits had time to earn." } } },
    // Added so a short bank stops recycling itself.
    { type:"mcq", q:"At the same quoted yearly rate, money compounded more and more often within the year:", options:["Climbs towards a ceiling of P·e^r and no further", "Grows without limit as the compounding gets faster", "Ends at exactly P·(1+r), since the quoted rate is what is paid"], correct:0, point:"Compounding faster buys less and less each time, because the limit of (1 + r/n)ⁿ is e^r and not infinity.", explanation:"Each extra compounding period pays interest on interest that has been sitting there for a shorter time, so the gain from cutting the year again shrinks every time it is done. At 12% the yearly factor 1.12 rises to <strong>1.1268</strong> when compounded monthly and then stops just short of e^0.12 = 1.1275 however finely the year is sliced, which is why continuous compounding is a ceiling rather than an escape.", hint:"Ask what happens to (1 + r/n)ⁿ as n is pushed upwards, not what happens to the rate.", skill:"compound-interest", difficulty:1, visual:"growth-curve", viz:{ kind:"plot", f:(n) => 1000 * Math.pow(1 + 0.12 / n, n), xmin:1, xmax:52, ymin:1115, ymax:1132, hlines:[1127.4969], marks:[{ x:1, y:1120, label:"yearly" }, { x:12, y:1126.83, label:"monthly", color:"sage" }] },
      why:{"Ends at exactly P·(1+r), since the quoted rate is what is paid": "schedule-does-not-matter"},
      how:{ steps:["Each extra compounding period pays interest on interest that has sat there for a shorter time, so every further cut of the year buys less than the last.", "At 12% the yearly factor 1.12 rises to <strong>1.1268</strong> monthly, then stops just short of e^0.12 = 1.1275 however finely the year is sliced."], formula:"(1 + r/n)ⁿ → e^r", caption:"What the yearly growth factor approaches as the slices get finer." } },
    { type:"mcq", q:"€5,000 is invested at 6% a year compounded continuously. Its value after 10 years, to the nearest euro:", options:["€8,000", "€8,954", "€9,111"], correct:2, point:"Continuous compounding swaps the power (1+r)ᵗ for e^(rt), and every model that prices a bond or an option is written in that form.", explanation:"Ten years at 6% with no pause between periods multiplies the deposit by e^0.6 = 1.8221, so €5,000 becomes <strong>€9,111</strong>. Compounding only once a year leaves each year's interest idle until the next payment date and lands at €8,954, while reading the 6% as simple interest never lets the interest earn anything and stops at €8,000.", hint:"The exponent is the rate multiplied by the time, and the base is e.", skill:"compound-interest", difficulty:2, visual:"growth-curve", viz:{ kind:"plot", f:(t) => 5000 * Math.exp(0.06 * t), g:(t) => 5000 * Math.pow(1.06, t), dashG:true, xmin:0, xmax:10, marks:[{ x:0, y:5000, label:"5000" }, { x:10, y:9110.59, label:"9111", color:"sage" }] },
      why:{"€8,000": "rate-times-term", "€8,954": "schedule-does-not-matter"},
      how:{ facts:[{ term:"Continuous", does:"Multiplies by e^0.6", note:"a factor of 1.8221, giving <strong>€9,111</strong>", color:"sage" }, { term:"Yearly", does:"Pauses between payments", note:"each year's interest sits idle until the next date, landing at €8,954" }, { term:"Simple", does:"Never reinvests anything", note:"the interest itself earns nothing and it stops at €8,000" }] } },
    { type:"mcq", q:"A €200,000 mortgage at 6% a year, charged monthly, has a payment of €1,199.10. How much of the very first payment comes off the debt?", options:["€199.10", "€1,000.00", "€1,199.10"], correct:0, point:"A mortgage payment is one amount doing two jobs, and in the early years nearly all of it is rent on money still owed.", explanation:"The month's interest is charged on the whole outstanding €200,000 at 6%/12, which takes <strong>€1,000</strong> of the payment before a cent of the debt is touched, leaving €199.10 to shrink the balance. Since the balance has barely moved, next month's interest is almost as large again, and that is why an overpayment made early is worth far more than the same sum paid late.", hint:"Work out one month's interest on the outstanding balance first, and see what is left of the payment.", skill:"simple-interest", difficulty:2, visual:"growth-curve", viz:{ kind:"probability", outcomes:[{ label:"Interest €1,000", p:0.834 }, { label:"Principal €199", p:0.166 }] },
      why:{"€1,000.00": "stops-before-last-step"},
      how:{ steps:["The month's interest is charged on the whole outstanding €200,000 at 6%/12, which takes <strong>€1,000</strong> before a cent of the debt is touched.", "That leaves <strong>€199.10</strong> to shrink the balance, so next month's interest falls on very nearly the same sum again."], note:{ label:"Why early money counts", text:"A sum paid in now cancels the interest it would have carried for every remaining month, which is why an overpayment early is worth far more than the same one late." } } },
    { type:"mcq", q:"A fund gains 50% in one year and loses 50% in the next. After the two years the money is:", options:["Worth 25% less than at the start", "Exactly back where it started", "Worth 50% less than at the start"], correct:0, point:"Returns multiply rather than add, so a gain and a loss of the same size never cancel out.", explanation:"The good year multiplies by 1.5 and the bad year by 0.5, and 1.5 × 0.5 = <strong>0.75</strong>, so €100 becomes €150 and then €75. Averaging the two percentages to zero would be right only if both were taken on the original stake, whereas the 50% loss is taken on the enlarged €150, and that gap is why a volatile fund trails its own average return.", hint:"Follow €100 through the two years one multiplication at a time.", skill:"compound-vs-simple", difficulty:3, visual:"growth-curve", viz:{ kind:"sequence", terms:[100, 150, 75], highlight:[2] },
      why:{"Exactly back where it started": "returns-subtract"},
      how:{ steps:["The good year multiplies by 1.5 and the bad year by 0.5, and 1.5 × 0.5 = <strong>0.75</strong>.", "So €100 climbs to €150 and then falls back to <strong>€75</strong>.", "Averaging the two percentages to zero would price both on the original stake, whereas the 50% loss is taken on the enlarged €150."], note:{ label:"Why this shows up in real funds", text:"That gap is exactly why a volatile fund trails its own average return." } } },
    { type:"mcq", q:"Your savings earn 6% a year while prices rise 4% a year. Your purchasing power therefore grows by:", options:["−1.89%", "1.92%", "2.00%"], correct:1, point:"A real return is a ratio between two growth factors, never a difference between two rates.", explanation:"The money multiplies by 1.06 while the price tag multiplies by 1.04, so what the money can actually buy multiplies by 1.06/1.04 = <strong>1.0192</strong>. Subtracting the rates gives 2% because it forgets that the 4% rise also applies to the interest and not only to the principal, and dividing the other way round measures the shopping basket against the savings rather than the savings against the basket.", hint:"Divide the growth factor of the money by the growth factor of the prices.", skill:"present-value", difficulty:3, visual:"growth-curve", viz:{ kind:"plot", f:(t) => 1000 * Math.pow(1.06 / 1.04, t), g:(t) => 1000 * Math.pow(1.06, t), dashG:true, xmin:0, xmax:10, marks:[{ x:0, y:1000, label:"1000" }, { x:10, y:1209.83, label:"1210 real", color:"sage" }] },
      why:{"−1.89%": "factor-direction-does-not-matter", "2.00%": "returns-subtract"},
      how:{ facts:[{ term:"1.06 / 1.04", does:"Compares the two factors", note:"purchasing power multiplies by <strong>1.0192</strong>, a gain of 1.92%", color:"sage" }, { term:"6% − 4%", does:"Subtracts the rates", note:"2% forgets that the price rise falls on the interest too" }, { term:"1.04 / 1.06", does:"Turns the ratio over", note:"−1.89% measures the shopping basket against the savings" }] } },
    { type:"mcq", q:"€10,000 left for 30 years at 7% a year becomes €76,123. A 2% annual fee cuts the growth to 5%. What share of the final pot does that fee take?", options:["2%", "43%", "60%"], correct:1, point:"A fee is charged on the balance every year, so it compounds exactly as the returns do and its true cost grows with the term.", explanation:"Growth at 5% for 30 years reaches €43,219 where 7% reaches €76,123, so the fee has quietly removed <strong>€32,904</strong>, which is 43% of the pot that would otherwise have existed. The 2% headline is a single year's charge and 60% is that charge added up thirty times, and neither counts the return the money taken in year one would itself have earned over the remaining twenty nine.", hint:"Compare the two final balances rather than the two rates.", skill:"compound-interest", difficulty:2, visual:"growth-curve", viz:{ kind:"plot", f:(t) => 10000 * Math.pow(1.07, t), g:(t) => 10000 * Math.pow(1.05, t), dashG:true, xmin:0, xmax:30, marks:[{ x:0, y:10000, label:"10,000" }, { x:30, y:76122.55, label:"76,123", color:"sage" }] },
      why:{"2%": "rate-applied-once", "60%": "rate-times-term"},
      how:{ steps:["Growth at 5% for 30 years reaches €43,219 where 7% reaches €76,123, so the fee has quietly removed <strong>€32,904</strong>.", "That is <strong>43%</strong> of the pot which would otherwise have existed, taken by a charge whose headline number is 2%."], note:{ label:"Why 60% is wrong as well", text:"Adding the yearly charge up thirty times ignores the return that the money taken in year one would itself have earned over the remaining twenty nine." } } },
    { type:"mcq", q:"In a scheme where every member must recruit six new members, how many people does the twelfth round of recruiting need?", options:["72", "46,656", "2,176,782,336"], correct:2, point:"Anything that multiplies by a fixed factor each round outruns any supply of people within about a dozen steps.", explanation:"Each round multiplies the intake by six instead of adding six to it, so the twelfth round calls for 6¹² = <strong>2,176,782,336</strong> recruits, a quarter of everybody alive. Multiplying 6 by 12 gives 72 and describes a scheme that grows by six people a round, while 46,656 is only the sixth round, still small enough for the arithmetic to look survivable.", hint:"Ask whether each round adds six people or multiplies the previous round by six.", skill:"compound-vs-simple", difficulty:1, visual:"growth-curve", viz:{ kind:"plot", f:(n) => Math.pow(6, n), xmin:1, xmax:12, marks:[{ x:6, y:46656, label:"round 6" }, { x:12, y:2176782336, label:"round 12", color:"sage" }] },
      why:{"72": "rate-times-term"},
      how:{ facts:[{ term:"6¹²", does:"Multiplies twelve times", note:"<strong>2,176,782,336</strong> recruits, a quarter of everybody alive", color:"sage" }, { term:"6 × 12", does:"Adds six a round", note:"72 describes a scheme that never multiplies at all" }, { term:"6⁶", does:"Stops halfway", note:"46,656 is only the sixth round, still small enough to look survivable" }] } },
    { type:"mcq", q:"Two shares each swing 20% a year and move independently of each other. A portfolio holding half of each swings:", options:["10%", "14.1%", "20%"], correct:1, why:{"20%": "risk-adds-like-money", "10%": "risk-adds-like-money"}, point:"Risks combine through their variances and not through their volatilities, which is why splitting a stake lowers the swing without lowering the expected return.", explanation:"Half in each gives a variance of 0.5² × 20² twice over, which is 200, and the volatility is the square root of that, <strong>14.1%</strong>. Quoting 20% for the pair assumes the two always move together, and halving to 10% assumes they always cancel, which would need a correlation of exactly −1 rather than the 0 the question gives.", hint:"Combine the two as variances, and take the square root only at the very end.", skill:"portfolio-risk", difficulty:3, visual:"growth-curve", viz:{ kind:"plot", f:(rho) => Math.sqrt(200 + 200 * rho), xmin:-1, xmax:1, marks:[{ x:0, y:14.14, label:"14.1% at ρ=0", color:"sage" }, { x:1, y:20, label:"20% at ρ=1" }] },
      how:{ steps:["Half in each contributes 0.5² × 20² to the variance, and because the two move independently the halves simply add to <strong>200</strong>.", "Volatility is the square root of variance, so the pair swings by √200 = <strong>14.1%</strong>."], note:{ label:"What the other two assume", text:"Quoting 20% has the shares always moving together, and 10% has them always cancelling, which needs a correlation of exactly <strong>−1</strong> rather than the 0 given." } } },
  ],
  17: [
    { type:"mcq", q:"For x=t, y=t², find y when x=3:", options:["3","6","9"], correct:2,
      explanation:"x=t makes the parameter and the horizontal coordinate the same number, so asking for x=3 is asking for <strong>t=3</strong>, and y=t² hands back 9 with no elimination needed. That is also why the pair traces y=x² exactly: each t places a point at height t² above the position t.", skill:"parametric-substitution", difficulty:1, hint:"Find t from x=t first, then substitute that t into the equation for y.", visual:"tracing-point",
      point:"When x is the parameter itself, a parametric pair is the ordinary graph wearing different clothes.",
      viz:{ kind:"parametric", x:t => t, y:t => t * t, tmin:-3.4, tmax:3.4, marks:[{ t:3, label:"(3, 9)" }, { t:0, label:"t=0" }] },
      why:{"3": "stops-before-last-step"},
      how:{ steps:["x=t makes the parameter and the horizontal coordinate the same number, so asking for x=3 is asking for <strong>t=3</strong>.", "y=t² hands that straight back as <strong>9</strong>, with no elimination needed anywhere.", "Every t behaves the same way, placing a point at height t² above the position t, which is why the pair traces y=x² exactly."] } },
    { type:"mcq", q:"Parametric equations x=cos(t), y=sin(t) trace:", options:["A circle","A line","A parabola"], correct:0, why:{"A line": "parametric-reads-as-a-graph", "A parabola": "parametric-reads-as-a-graph"},
      explanation:"Squaring and adding gives x²+y²=cos²t+sin²t, which the Pythagorean identity fixes at <strong>1</strong> for every t. A distance from the origin that never changes is the definition of a circle, so t does nothing but carry the point round at radius 1.", skill:"circle-parametrization", difficulty:2, hint:"Check what x²+y² equals for these equations. Is it constant?", visual:"unit-circle",
      point:"A curve is identified by the relation its coordinates obey, not by the shapes of x(t) and y(t) taken separately.",
      viz:{ kind:"parametric", x:t => Math.cos(t), y:t => Math.sin(t), tmin:0, tmax:6.283185307179586, marks:[{ t:0, label:"t=0" }, { t:1.5707963267948966, label:"t=π/2" }] },
      how:{ steps:["Squaring and adding gives x²+y²=cos²t+sin²t, which the Pythagorean identity fixes at <strong>1</strong> for every t.", "A distance from the origin that never changes is the definition of a circle, so t does nothing but carry the point round at <strong>radius 1</strong>."], formula:"x² + y² = 1", caption:"The one relation left standing once t is gone, and the whole identification of the curve." } },
    { type:"mcq", q:"For x=2t, y=t+1, find y when x=6:", options:["7","3","4"], correct:2,
      explanation:"x=6 forces 2t=6, so <strong>t=3</strong>, and that is the only parameter value putting the point at x=6. Feeding it into y=t+1 gives 4, whereas answering 7 would mean reading y off the value of x rather than off the value of t.", skill:"parametric-substitution", difficulty:2, hint:"Solve x=2t for t first, then plug that t into the equation for y.", visual:"tracing-point",
      point:"The parameter is the go-between: you reach y only through the t that x pins down.",
      viz:{ kind:"parametric", x:t => 2 * t, y:t => t + 1, tmin:-1, tmax:5, marks:[{ t:3, label:"(6, 4)" }, { t:0, label:"t=0" }] },
      why:{"3": "stops-before-last-step", "7": "x-and-t-interchangeable"},
      how:{ steps:["x=6 forces 2t=6, so <strong>t=3</strong>, and that is the only parameter value putting the point there.", "Feeding that t into y=t+1 gives <strong>4</strong>, the height belonging to the moment x reached 6."], note:{ label:"Where 7 comes from", text:"7 is x+1, read off the horizontal coordinate instead of off the t that x had to pin down first." } } },
    { type:"mcq", q:"Eliminating the parameter means:", options:["Finding the Cartesian (x,y) equation","Setting t=0","Finding the derivative"], correct:0, why:{"Setting t=0": "eliminating-is-substituting-zero"},
      explanation:"Both equations depend on t, so solving one of them for t and substituting into the other leaves a single relation between x and y alone, the <strong>Cartesian</strong> form. The points stay exactly where they were, which is why setting t=0 or differentiating would be answering some other question instead.", skill:"eliminating-parameter", difficulty:1, hint:"Think about combining the two equations to remove t entirely.", visual:"tracing-point",
      point:"Eliminating the parameter does not change the curve, it changes what you are allowed to ask about it.",
      viz:{ kind:"parametric", x:t => 2 * t, y:t => t * t, tmin:-2.2, tmax:2.2, marks:[{ t:0, label:"t=0" }, { t:1, label:"t=1" }, { t:2, label:"t=2" }] },
      how:{ facts:[{ term:"Solve then substitute", does:"Removes t entirely", note:"leaving one relation between x and y, the <strong>Cartesian</strong> form", color:"sage" }, { term:"Set t=0", does:"Keeps one point", note:"and throws the rest of the curve away" }, { term:"Differentiate", does:"Measures a slope", note:"which needs the curve to be there already" }] } },
    { type:"mcq", q:"Parametric equations x=5cos(t), y=3sin(t) trace:", options:["An ellipse","A circle","A parabola"], correct:0,
      explanation:"Dividing before squaring gives (x/5)²+(y/3)²=cos²t+sin²t=1, so every point satisfies x²/25+y²/9=1. The denominators <strong>25 and 9</strong> differ, so a horizontal reach of 5 and a vertical reach of 3 cannot agree, and no single radius describes the curve.", skill:"ellipse-parametrization", difficulty:1, hint:"Check the coefficients in front of cos(t) and sin(t). Are they equal?", visual:"tracing-point",
      point:"Equal coefficients on cos and sin give a circle, and unequal ones stretch it into an ellipse.",
      viz:{ kind:"parametric", x:t => 5 * Math.cos(t), y:t => 3 * Math.sin(t), tmin:0, tmax:6.283185307179586, marks:[{ t:0, label:"(5, 0)" }, { t:1.5707963267948966, label:"(0, 3)" }] },
      why:{"A circle": "trig-pair-is-always-unit"},
      how:{ steps:["Dividing before squaring gives (x/5)²+(y/3)²=cos²t+sin²t, which the identity pins at <strong>1</strong>.", "The denominators <strong>25 and 9</strong> differ, so a horizontal reach of 5 and a vertical reach of 3 cannot agree and no single radius fits."], note:{ label:"Why not a circle", text:"cos and sin are unit-sized only while nothing multiplies them, and here the 5 and the 3 rescale each axis by a different amount." } } },
    { type:"mcq", q:"Eliminate the parameter for x=t+1, y=t²−1 to find the Cartesian equation:", options:["y = x² − 2x","y = x² + 2x","y = (x+1)² − 1"], correct:0,
      explanation:"x=t+1 inverts to t=x−1, and substituting into y=t²−1 gives (x−1)²−1, which expands to <strong>y=x²−2x</strong>. The +1 has slid the parabola one unit right, so the vertex sits at (1,−1) and the curve meets the axis at 0 and 2 instead of touching it once at the origin.", skill:"eliminating-parameter", difficulty:2, hint:"Solve the x-equation for t, then substitute that expression into the y-equation.", visual:"tracing-point",
      point:"A shift applied to the parameter inside x comes back as a shift of the whole curve once t is gone.",
      viz:{ kind:"parametric", x:t => t + 1, y:t => t * t - 1, tmin:-2, tmax:3.4, marks:[{ t:0, label:"(1, −1)" }, { t:1, label:"(2, 0)" }, { t:-1, label:"(0, 0)" }] },
      why:{"y = x² + 2x": "x-and-t-interchangeable", "y = (x+1)² − 1": "x-and-t-interchangeable"},
      how:{ steps:["x=t+1 inverts to <strong>t=x−1</strong>, which is the expression the y equation is waiting for.", "Substituting leaves y=(x−1)²−1, and expanding lands it at <strong>y=x²−2x</strong>.", "The +1 slid the parabola one unit right, so the vertex sits at <strong>(1,−1)</strong> and the curve crosses the axis at 0 and 2 rather than touching it at the origin."] } },
    { type:"mcq", q:"A ball's position during flight is given by x=10t, y=20t−5t² (t in seconds, x and y in meters). Find the height y when x=20:", options:["60","30","20"], correct:2,
      explanation:"x=10t is linear, so x=20 fixes <strong>t=2</strong> seconds with no ambiguity. Height then follows from 20(2)−5(2²)=40−20, which is 20 metres, and t=2 is also the vertex of that quadratic in t, so the ball is at the top of its arc at the same moment.", skill:"projectile-motion-parametric", difficulty:2, hint:"Find t from x=10t first, then substitute into y=20t−5t²; watch every sign.", visual:"tracing-point",
      point:"With constant horizontal speed the ground distance measures the clock, so reading x is reading t.",
      viz:{ kind:"parametric", x:t => 10 * t, y:t => 20 * t - 5 * t * t, tmin:0, tmax:4, marks:[{ t:2, label:"(20, 20)" }, { t:4, label:"lands" }] },
      why:{"60": "minus-sign-is-decoration"},
      how:{ steps:["x=10t is linear, so x=20 fixes <strong>t=2</strong> seconds with no ambiguity.", "Height then follows from 20(2)−5(2²)=40−20, which is <strong>20</strong> metres."], note:{ label:"What that moment also is", text:"t=2 is the vertex of 20t−5t², so the ball is at the top of its arc at exactly the same instant." } } },
    { type:"mcq", q:"For x=t², y=t³, find dy/dx when t=2:", options:["12","1/3","3"], correct:2,
      explanation:"dx/dt=2t and dy/dt=3t² measure how fast each coordinate moves, and their ratio 3t²/2t simplifies to <strong>3t/2</strong> wherever t is not 0. At t=2 that gives 3, while 12 is dy/dt alone, a rate against time rather than against x.", skill:"parametric-derivative", difficulty:3, championMove:"Never bother eliminating the parameter to get y as an explicit function of x first. Just differentiate x and y separately with respect to t and divide: dy/dx = (dy/dt)/(dx/dt).", hint:"dy/dx for a parametric curve is (dy/dt) divided by (dx/dt), not dy/dt alone.", visual:"tracing-point",
      point:"A parametric slope is a ratio of two rates, so the parameter largely cancels out of the answer even though both parts depend on it.",
      viz:{ kind:"parametric", x:t => t * t, y:t => t * t * t, tmin:-2.3, tmax:2.3, marks:[{ t:2, label:"t=2" }] },
      why:{"12": "x-and-t-interchangeable", "1/3": "slope-ratio-inverted"},
      how:{ steps:["dx/dt=2t and dy/dt=3t² measure how fast each coordinate moves, and their ratio 3t²/2t simplifies to <strong>3t/2</strong> away from t=0.", "At t=2 that hands back <strong>3</strong>, while 12 is dy/dt alone, a rate against time rather than against x."], formula:"dy/dx = (dy/dt) / (dx/dt)", caption:"The slope against x, available without ever eliminating t." } },
    { type:"mcq", q:"x=cos(t), y=sin(t). At t=π, what is x?", options:["1","0","−1"], correct:2,
      explanation:"At t=π the angle has turned through half a revolution, so x=cos(π)=<strong>−1</strong> while y=sin(π)=0. That puts the point at the far left of the unit circle, directly opposite the place t=0 started it.", skill:"parametric-basics", difficulty:1, hint:"Recall the value of cosine at π radians (180°) on the unit circle.", visual:"unit-circle",
      point:"Reading a parametric point is reading two ordinary function values at the same instant.",
      viz:{ kind:"parametric", x:t => Math.cos(t), y:t => Math.sin(t), tmin:0, tmax:6.283185307179586, marks:[{ t:3.141592653589793, label:"t=π" }, { t:0, label:"t=0" }] },
      why:{"0": "reads-the-other-coordinate", "1": "minus-sign-is-decoration"},
      how:{ steps:["t is the angle turned, and π is <strong>half a revolution</strong> from the start at (1,0).", "Half a turn lands at the far left of the circle, so x=cos(π)=<strong>−1</strong> while y=sin(π)=0."] } },
    { type:"mcq", q:"x=2cos(t), y=2sin(t). What is x²+y²?", options:["1","2","4"], correct:2,
      explanation:"x²+y²=4cos²t+4sin²t factors to 4(cos²t+sin²t), and the identity collapses the bracket to 1, leaving <strong>4</strong> for every t. The 2 is the size of the circle and the 4 is its equation, so the two are answers to different questions.", skill:"elimination", difficulty:1, hint:"Factor the constant 2 out of x and y, square it, and use cos²t+sin²t=1.", visual:"tracing-point",
      point:"A constant in front of cos and sin scales the radius, and x²+y² returns that radius squared.",
      viz:{ kind:"parametric", x:t => 2 * Math.cos(t), y:t => 2 * Math.sin(t), tmin:0, tmax:6.283185307179586, marks:[{ t:0, label:"(2, 0)" }, { t:1.5707963267948966, label:"(0, 2)" }] },
      why:{"1": "trig-pair-is-always-unit"},
      how:{ steps:["x²+y² is 4cos²t+4sin²t, which factors to 4(cos²t+sin²t).", "The identity collapses that bracket to 1, leaving <strong>4</strong> whatever t happens to be."], facts:[{ term:"The 2", does:"Sets the size", note:"the distance from the origin out to every point" }, { term:"The 4", does:"Answers this question", note:"a squared length, which is not a length" }] } },
    { type:"mcq", q:"x=t², y=t³. What is dy/dx at t=1?", options:["3","0.67","1.5"], correct:2,
      explanation:"dy/dt=3t² divided by dx/dt=2t leaves 3t/2, so t=1 gives <strong>1.5</strong>. Quoting 3 would be quoting dy/dt at t=1 and forgetting that x is moving at a rate of 2 at the same time.", skill:"slope", difficulty:2, hint:"Compute dy/dt and dx/dt separately, then divide dy/dt by dx/dt.", visual:"tracing-point",
      point:"One slope formula serves every t, so the particular instant is only the arithmetic at the end.",
      viz:{ kind:"parametric", x:t => t * t, y:t => t * t * t, tmin:-1.8, tmax:1.8, marks:[{ t:1, label:"t=1" }] },
      why:{"3": "x-and-t-interchangeable", "0.67": "slope-ratio-inverted"},
      how:{ steps:["dy/dt=3t² divided by dx/dt=2t leaves <strong>3t/2</strong> once the shared t cancels.", "At t=1 that is <strong>1.5</strong>, whereas 3 is dy/dt on its own, with x's rate of 2 left out."] } },
    { type:"mcq", q:"x=3cos(t), y=3sin(t). What is the speed (magnitude of velocity)?", options:["9","6","3"], correct:2,
      explanation:"dx/dt=−3sin t and dy/dt=3cos t, so the squares sum to 9sin²t+9cos²t=<strong>9</strong>, the same at every t. Its square root is 3, which says the point goes round at an unchanging rate, and 9 is the answer only if the root is left undone.", skill:"speed", difficulty:2, hint:"Speed is √((dx/dt)²+(dy/dt)²); don't forget the square root at the end.", visual:"tracing-point",
      point:"Speed is the length of the velocity vector, so the two components combine under a square root rather than by adding.",
      viz:{ kind:"parametric", x:t => 3 * Math.cos(t), y:t => 3 * Math.sin(t), tmin:0, tmax:6.283185307179586, marks:[{ t:0, label:"t=0" }, { t:2.0943951023931953, label:"t=2π/3" }, { t:4.1887902047863905, label:"t=4π/3" }] },
      why:{"9": "forgets-to-take-root"},
      how:{ steps:["dx/dt=−3sin t and dy/dt=3cos t, so the two squares sum to <strong>9</strong>, the same at every t.", "Its root is <strong>3</strong>, an unchanging rate round the circle, and 9 is the answer only if the root is left undone."], formula:"speed = √((dx/dt)² + (dy/dt)²)", caption:"The size of the velocity, for any parametric motion at all." } },
    { type:"mcq", q:"Cycloid: x=R(t−sint), y=R(1−cost). At t=2π, what is x/R?", options:["3.14","0","6.28"], correct:2,
      explanation:"Substituting t=2π gives x=R(2π−sin2π), and sin2π is 0, so x=<strong>2πR</strong> and x/R is 6.28. The 3.14 on offer belongs to t=π, where the arch peaks halfway through the turn, not to where it comes back down.", skill:"cycloid", difficulty:3, hint:"Substitute t=2π into x=R(t−sin t) and divide by R; note sin(2π)=0.", visual:"tracing-point",
      point:"One full turn of the rolling circle carries the marked point forward by exactly one circumference.",
      viz:{ kind:"parametric", x:t => t - Math.sin(t), y:t => 1 - Math.cos(t), tmin:0, tmax:12.566370614359172, marks:[{ t:3.141592653589793, label:"t=π" }, { t:6.283185307179586, label:"x/R=2π" }] },
      why:{"0": "reads-the-other-coordinate"},
      how:{ steps:["Substituting t=2π gives x=R(2π−sin 2π), and sin 2π is <strong>0</strong>, so that term contributes nothing.", "What remains is x=2πR, so x/R is <strong>6.28</strong>."], note:{ label:"Where 3.14 belongs", text:"That is t=π, the peak of the arch halfway through the turn, not the place where it has come back down." } } },
    { type:"mcq", q:"Which curve cannot be written as y=f(x)?", options:["x=cos(t), y=sin(t) (a circle)","x=t, y=t²","x=t, y=3t+1","x=t, y=1/t"], correct:0, why:{"x=t, y=t²": "vertical-line-test-read-as-shape", "x=t, y=1/t": "vertical-line-test-read-as-shape"},
      explanation:"On the circle t=π/2 and t=3π/2 both give x=<strong>0</strong> while y is 1 and then −1, so one x carries two heights and the vertical line test fails. The other three all set x=t, which makes x climb steadily and leaves every x with exactly one y.", skill:"vertical-line-test", difficulty:2, hint:"Apply the vertical line test to each option.", visual:"tracing-point",
      point:"A parametrisation is free to return to an x value it has already used, and a function of x is not.",
      viz:{ kind:"parametric", x:t => Math.cos(t), y:t => Math.sin(t), tmin:0, tmax:6.283185307179586, marks:[{ t:1.5707963267948966, label:"(0, 1)" }, { t:4.71238898038469, label:"(0, −1)" }] },
      how:{ facts:[{ term:"x=cos t", does:"Returns to x=0", note:"at t=π/2 and again at t=3π/2, carrying y=1 and then <strong>−1</strong>", color:"warm" }, { term:"x=t", does:"Climbs steadily", note:"so a vertical line meets those three curves exactly once" }] } },
    { type:"mcq", q:"Convert polar r=5 to parametric. What is x at t=0?", options:["0","1","5"], correct:2,
      explanation:"A constant r=5 becomes x=5cos t and y=5sin t, so t=0 puts the point on the positive x axis at x=<strong>5</strong>. The radius survives whole at that angle because cos(0)=1, and the 0 on offer is the value of y there rather than of x.", skill:"polar", difficulty:1, hint:"x in polar-to-parametric form is r times cos(t); evaluate cos(0) first.", visual:"tracing-point",
      point:"Polar to parametric is naming the angle t and letting r decide how far out the point sits.",
      viz:{ kind:"parametric", x:t => 5 * Math.cos(t), y:t => 5 * Math.sin(t), tmin:0, tmax:6.283185307179586, marks:[{ t:0, label:"(5, 0)" }] },
      why:{"0": "reads-the-other-coordinate", "1": "trig-pair-is-always-unit"},
      how:{ steps:["A constant r=5 becomes x=5cos t and y=5sin t, with the angle left to do all the moving.", "At t=0 the cosine is 1, so the radius survives whole and x=<strong>5</strong>."], note:{ label:"Where 0 comes from", text:"0 is y at that angle, not x: the point sits out on the positive x axis, not on the y axis." } } },
    { type:"mcq", q:"x=t−sin(t), y=1−cos(t) at t=π. What is y?", options:["0","1","2"], correct:2,
      explanation:"cos(π)=−1, so y=1−(−1)=<strong>2</strong>, which is twice the radius of the rolling circle. That is the top of the arch, exactly where a point on the rim has to be after half a turn.", skill:"arc-point", difficulty:2, hint:"Evaluate cos(π) first, remembering it's negative, then subtract from 1.", visual:"tracing-point",
      point:"The height of a cycloid is fixed by the rolling circle's diameter and is reached when the parameter is halfway round.",
      viz:{ kind:"parametric", x:t => t - Math.sin(t), y:t => 1 - Math.cos(t), tmin:0, tmax:6.283185307179586, marks:[{ t:3.141592653589793, label:"y=2" }] },
      why:{"0": "minus-sign-is-decoration"},
      how:{ steps:["The height is carried entirely by 1−cos(t), and cos(π)=<strong>−1</strong>.", "So y=1−(−1)=<strong>2</strong>, twice the radius of the rolling circle and the top of the arch."] } },
  ],
  18: [
    { type:"mcq", q:"Distance from origin to point (1,2,2) in 3D:", options:["2.24","9","3"], correct:2,
      explanation:"Across the floor the point sits 1 one way and 2 the other, which is <strong>√5</strong> from the origin by Pythagoras in that flat plane, and the remaining 2 rises straight up at a right angle to that flat step. Because those two legs meet squarely, Pythagoras applies a second time and gives √(5+4), so the distance closes at exactly <strong>3</strong>.", skill:"3d-distance", difficulty:1, hint:"Extend the 2D distance formula to 3D by adding a z² term under the square root.", visual:"cube3d",
      point:"A third dimension does not need a new formula, only one more square underneath the same root.",
      viz:{ kind:"triangle", a:2, b:3, c:2.23606797749979, labels:{ a:"2 (z)", b:"dist 3", c:"√5 (xy)" } },
      why:{"9": "forgets-to-take-root", "2.24": "third-coordinate-does-not-count"},
      how:{ steps:["Across the floor the point sits 1 one way and 2 the other, which Pythagoras closes at <strong>√5</strong>.", "The remaining 2 rises straight up at a right angle to that flat step, so the two legs meet squarely.", "Pythagoras applies a second time to √(5+4), and the distance closes at exactly <strong>3</strong>."] } },
    { type:"mcq", q:"A plane in 3D space is typically defined by:", options:["A point and a normal vector","Two points","A single vector"], correct:0,
      explanation:"A point on its own says where the plane passes but leaves it free to swivel about that point, so the tilted alternative drawn here is still allowed. Naming a <strong>normal vector</strong> forbids every tilt except the one lying at right angles to it, and with the swivelling gone exactly one plane survives. Two points would only pin down a line, and a whole family of planes still turns around a line.", skill:"plane-definition", difficulty:1, hint:"Think about what minimum information pins down a flat surface's orientation and location.", visual:"cube3d",
      point:"A normal vector settles a plane's tilt in one stroke, which is why a plane costs one point and one direction rather than a crowd of points.",
      viz:{ kind:"plot", f:x=>0, g:x=>0.5*(x-1), dashG:true, xmin:-3, xmax:5, ymin:-2.2, ymax:2.2, vlines:[1], marks:[{ x:1, y:0, label:"point" }] },
      why:{"Two points": "plane-is-fixed-by-its-points"},
      how:{ facts:[{ term:"a point alone", does:"Leaves it free to swivel", note:"the tilted alternative drawn here is still allowed" }, { term:"two points", does:"Pin down only a line", note:"a whole family of planes still turns about that line" }, { term:"point and normal", does:"Forbids every tilt but one", note:"only the plane square to that <strong>normal vector</strong> survives", color:"sage" }] } },
    { type:"mcq", q:"Midpoint of (0,0,0) and (4,6,8): z-coordinate", options:["8","3","4"], correct:2, why:{"8": "midpoint-keeps-the-endpoint", "3": "reads-the-wrong-axis"},
      explanation:"Halfway along a segment in space means halfway in every direction at once, so the z of the midpoint can depend on the two z values and on nothing else. Averaging <strong>0 and 8</strong> lands it at 4, which is why the 4 and the 6 sitting in the other slots never enter this piece of arithmetic at all.", skill:"3d-midpoint", difficulty:1, hint:"Average just the z-coordinates of the two endpoints.", visual:"cube3d",
      point:"Coordinates never mix when a midpoint is taken, so each axis can be settled on its own.",
      viz:{ kind:"numberline", xmin:-1, xmax:9, points:[{ x:0, label:"z=0" }, { x:4, label:"4" }, { x:8, label:"z=8" }], intervals:[{ from:0, to:8 }] },
      how:{ steps:["Halfway along a segment means halfway in every direction at once, so the z of the midpoint depends on the two <strong>z values</strong> and on nothing else.", "Averaging 0 and 8 lands it at <strong>4</strong>."], note:{ label:"Why 4 and 6 never appear", text:"They belong to the other two slots, which run their own averages in parallel." } } },
    { type:"mcq", q:"The cross product of two vectors produces:", options:["A vector perpendicular to both","A scalar","Their sum"], correct:0,
      explanation:"A dot product collapses two vectors into a single number, so it can report how aligned they are but has no way to point anywhere. A cross product instead returns a <strong>vector</strong>, and the only direction that treats both inputs even-handedly is the one square to the plane they span, which is why it comes out perpendicular to each of them and out of the page here.", skill:"cross-product", difficulty:2, hint:"Compare this to the dot product's result. Is it a number or a direction?", visual:"cube3d",
      point:"Two products share a name and nothing else: one hands back a number, the other hands back a direction.",
      viz:{ kind:"plot", f:x=>0.8*x, g:x=>-0.8*x, xmin:-3, xmax:3, ymin:-3, ymax:3, marks:[{ x:0, y:0, label:"u×v out of page" }] },
      why:{"A scalar": "all-vector-products-are-one-move", "Their sum": "all-vector-products-are-one-move"},
      how:{ facts:[{ term:"dot product", does:"Collapses to one number", note:"it can report how aligned they are but cannot point anywhere" }, { term:"cross product", does:"Hands back a <strong>vector</strong>", note:"the only even-handed direction is square to both, out of the page here", color:"sage" }] } },
    { type:"mcq", q:"Magnitude of vector v=(3,4,12):", options:["5","169","13"], correct:2,
      explanation:"The 3 and the 4 both lie flat and merge into a single shadow of length <strong>5</strong>, and the 12 climbs at a right angle to that shadow rather than alongside it. Squaring the two perpendicular legs gives 25+144=169, so the arrow's length is <strong>13</strong>, and the 169 on offer is that total left unrooted.", skill:"vector-magnitude", difficulty:1, hint:"Square each component, add them, then take the square root.", visual:"cube3d",
      point:"Length in space is Pythagoras used twice, once across the floor and once up the wall above it.",
      viz:{ kind:"triangle", a:12, b:13, c:5, labels:{ a:"12 (z)", b:"13 = |v|", c:"5 (xy)" } },
      why:{"5": "third-coordinate-does-not-count", "169": "forgets-to-take-root"},
      how:{ steps:["The 3 and the 4 both lie flat and merge into a single shadow of length <strong>5</strong>.", "The 12 climbs at a right angle to that shadow rather than alongside it, so 25+144=169 and the arrow measures <strong>13</strong>."], note:{ label:"Where 169 stops short", text:"That is the total before the root is taken, a squared length rather than a length." } } },
    { type:"mcq", q:"Dot product of u=(1,2,3) and v=(4,−5,6):", options:["32","11","12"], correct:2,
      explanation:"Matching components pair off into 4, then −10 because of the <strong>−5</strong>, then 18, and those three are simply added rather than combined in any cleverer way. The negative middle term pulls the running total down to −6 before the last product lifts it again, which is why it settles at <strong>12</strong> and not at the 32 that ignoring the sign would give.", skill:"dot-product", difficulty:2, hint:"Multiply matching components together, then add the three products; watch the signs.", visual:"cube3d",
      point:"A dot product is a signed running total, so one negative term can drag the answer well below the largest product inside it.",
      viz:{ kind:"sequence", terms:[4, -6, 12], highlight:[2] },
      why:{"11": "all-vector-products-are-one-move", "32": "minus-is-just-punctuation"},
      how:{ steps:["Matching components pair off into 4, then −10 because of the <strong>−5</strong>, then 18, and those three are simply added.", "The negative middle term drags the running total down to −6 before the last product lifts it to <strong>12</strong>, not the 32 that ignoring the sign gives."] } },
    { type:"mcq", q:"Are vectors u=(2,−1,3) and v=(1,5,1) perpendicular?", options:["Yes","No","Only if scaled"], correct:0,
      explanation:"The matching components multiply to 2, −5 and 3, and those cancel exactly, leaving a dot product of <strong>0</strong>. A zero total means neither direction contributes anything along the other, so the angle between them can only be <strong>90°</strong>, and the triangle built from u, v and u−v obeys Pythagoras for that same reason.", skill:"dot-product", difficulty:2, hint:"Perpendicular vectors always have a dot product equal to zero.", visual:"cube3d",
      point:"Perpendicularity in 3D is something you test rather than see, and the test is one number arriving at zero.",
      viz:{ kind:"triangle", a:5.196152422706632, b:6.4031242374328485, c:3.7416573867739413, labels:{ a:"|v|=√27", b:"|u−v|=√41", c:"|u|=√14" } },
      why:{"No": "minus-is-just-punctuation"},
      how:{ steps:["The matching components multiply to 2, −5 and 3, and those cancel exactly, leaving a dot product of <strong>0</strong>.", "A zero total means neither direction contributes anything along the other, so the angle can only be <strong>90°</strong>.", "The triangle built from u, v and u−v obeys Pythagoras for that same reason."] } },
    { type:"mcq", q:"For u=(1,0,2) and v=(3,1,0), the x-component of u×v is:", options:["2","1","−2"], correct:2,
      explanation:"The x slot is <strong>u₂v₃ − u₃v₂</strong>, which reads only the y and z entries, so the leading 1 and 3 sit this calculation out entirely. Those entries give (0)(0) − (2)(1), and it is the subtraction that makes the result <strong>−2</strong> rather than the 2 that comes out when the two vectors are taken the other way round.", skill:"cross-product", difficulty:3, hint:"The x-component of a cross product is u₂v₃ minus u₃v₂; mind the order and the sign.", visual:"cube3d",
      point:"Each component of a cross product is built from the other two axes and never from its own.",
      viz:{ kind:"complexplane", showModulus:true, points:[{ re:0, im:2, label:"u(y,z)=(0,2)" }, { re:1, im:0, label:"v(y,z)=(1,0)" }] },
      why:{"1": "third-coordinate-does-not-count", "2": "minus-is-just-punctuation"},
      how:{ formula:"(u×v)ₓ = u₂v₃ − u₃v₂", caption:"The x slot of any cross product, whichever two vectors are handed to it.", steps:["Only the y and z entries are read, so the leading 1 and 3 sit this calculation out entirely.", "Those entries give (0)(0) − (2)(1), and it is the subtraction that makes the result <strong>−2</strong> rather than the 2 the reversed order returns."] } },
    // Added so a short bank stops recycling itself.
    { type:"mcq", q:"Angle between u=(1,1,0) and v=(0,1,1):", options:["60°", "45°", "30°"], correct:0, point:"A cosine needs both lengths underneath it, because a dot product swells when either vector is merely made longer.", explanation:"Matching components pair off into 0, 1 and 0, so the numerator is <strong>1</strong>, and each arrow has length √2, which puts √2·√2 = 2 underneath. Cosine one half leaves only <strong>60°</strong>, and the triangle built from u, v and u−v agrees, since all three of its sides come out at √2 and an equilateral triangle has no other angle to offer.", hint:"Divide the dot product by the product of the two lengths, not by either length on its own.", skill:"dot-product", difficulty:2, visual:"cube3d", viz:{ kind:"triangle", a:1.4142135623730951, b:1.4142135623730951, c:1.4142135623730951, labels:{ a:"|u−v|=√2", b:"|v|=√2", c:"|u|=√2" } },
      why:{"45°": "dot-product-is-already-the-answer"},
      how:{ steps:["Matching components pair off into 0, 1 and 0, so the numerator is <strong>1</strong>.", "Each arrow has length √2, which puts √2·√2 = 2 underneath, and cosine one half leaves only <strong>60°</strong>.", "The triangle on u, v and u−v agrees, since all three sides come out at √2 and an equilateral triangle offers no other angle."] } },
    { type:"mcq", q:"Length of the shadow u=(5,2,4) casts along v=(0,3,4):", options:["4.4", "22", "0.88"], correct:0, point:"A dot product is one length times another, so a shadow appears only once one of those lengths has been divided back out.", explanation:"Pairing the components gives 0+6+16, so u·v is <strong>22</strong>, and the length of v is already baked into that figure. Dividing by |v|, which is <strong>5</strong>, takes exactly that factor out again and leaves 4.4 as a true length measured along v, while dividing by 25 would remove one length too many and hand back a scale factor with no units of length at all.", hint:"Work out u·v first, then ask which of the two lengths is still hiding inside it.", skill:"dot-product", difficulty:3, visual:"cube3d", viz:{ kind:"triangle", a:5.0635955604688645, b:6.708203932499369, c:4.4, labels:{ a:"the part left over", b:"|u|=√45", c:"shadow 4.4" } },
      why:{"22": "dot-product-is-already-the-answer"},
      how:{ steps:["Pairing the components gives 0+6+16, so u·v is <strong>22</strong>, with the length of v already baked into that figure.", "Dividing by |v|, which is <strong>5</strong>, takes exactly that factor out again and leaves 4.4 as a true length measured along v."], note:{ label:"Why 25 is too much", text:"Dividing by 25 removes one length too many and hands back a scale factor with no units of length at all." } } },
    { type:"mcq", q:"A ray from (2,1,6) with direction (1,−1,−2) meets the floor z=0 when t is:", options:["3", "6", "−3"], correct:0, point:"A floor cares about one row only, so an intersection in space collapses into a single equation in a single unknown.", explanation:"Height along the ray reads 6−2t, because only the z entry of the direction alters the height and it gives away <strong>2</strong> of it per step of t. Setting that height to zero leaves t=<strong>3</strong>, after which the x and y rows merely report where the ray landed rather than helping to find it.", hint:"Write the z-coordinate alone as a function of t and ask when it reaches zero.", skill:"plane-definition", difficulty:1, visual:"cube3d", viz:{ kind:"plot", f:x => 6 - 2 * x, xmin:0, xmax:5, marks:[{ x:0, y:6, label:"start z=6" }, { x:3, y:0, label:"t=3" }] },
      why:{"6": "root-is-the-constant"},
      how:{ steps:["Only the z entry of the direction alters the height, and it gives away <strong>2</strong> of it per step of t, so the height reads 6−2t.", "Setting that to zero leaves t=<strong>3</strong>."], note:{ label:"What x and y are for", text:"They report where the ray landed, after t is known, and never help to find it." } } },
    { type:"mcq", q:"The normal vector of the plane 2x−3y+6z=12 is:", options:["(2,−3,6)", "(6,−4,2)", "(2,3,6)"], correct:0, point:"A plane equation wears its normal on its face: the coefficients fix the tilt and the constant only slides the plane along that direction.", explanation:"The coefficients <strong>2, −3 and 6</strong> are what the equation dots against a position, so two points of the plane differ by something that dots to zero with them, which is what being normal means. The 12 shifts the plane away from the origin without turning it, so it can never enter the direction, and the intercepts <strong>6, −4 and 2</strong> in the picture say where the plane cuts the axes rather than which way it faces.", hint:"Read the equation as n·(x,y,z)=d and ask which part of it is n.", skill:"plane-definition", difficulty:1, visual:"cube3d", viz:{ kind:"plot", f:x => 2 - x / 3, g:x => 3 * x, dashG:true, xmin:-1, xmax:8, ymin:-1, ymax:5, marks:[{ x:6, y:0, label:"cuts x at 6" }, { x:0, y:2, label:"cuts z at 2" }] },
      why:{"(6,−4,2)": "plane-is-fixed-by-its-points", "(2,3,6)": "minus-is-just-punctuation"},
      how:{ facts:[{ term:"2, −3 and 6", does:"Fix the tilt", note:"two points of the plane differ by something that dots to <strong>zero</strong> with them", color:"sage" }, { term:"the 12", does:"Only slides the plane", note:"it moves the plane off the origin without turning it, so it never enters the direction" }, { term:"6, −4 and 2", does:"Mark the axis cuts", note:"the intercepts in the picture say where the plane sits, not which way it faces" }] } },
    { type:"mcq", q:"Distance from (3,3,3) to the plane x+2y+2z=6:", options:["3", "9", "1"], correct:0, point:"The top of the distance formula is counted in units of the normal, so its length has to be divided out before the answer means anything in space.", explanation:"Substituting the point gives 3+6+6−6, so the plane's expression reads <strong>9</strong> there instead of 0, and that reading grows with the size of the normal as much as with the gap itself. The normal (1,2,2) is <strong>3</strong> long, so those 9 units of expression are worth 9/3 of real space and the distance settles at 3, which is why leaving the 9 alone overstates it threefold.", hint:"Substitute the point into the left side minus the right side, then ask what is still left to divide by.", skill:"3d-distance", difficulty:3, visual:"cube3d", viz:{ kind:"plot", f:x => 9 + 3 * x, xmin:-5, xmax:2, marks:[{ x:0, y:9, label:"9 at the point" }, { x:-3, y:0, label:"plane, 3 away" }] },
      why:{"9": "dot-product-is-already-the-answer"},
      how:{ steps:["Substituting the point gives 3+6+6−6, so the plane's expression reads <strong>9</strong> there instead of 0.", "That reading grows with the size of the normal as much as with the gap itself, and the normal (1,2,2) is <strong>3</strong> long.", "Those 9 units of expression are therefore worth 9/3 of real space, so leaving the 9 alone overstates the distance threefold."] } },
    { type:"mcq", q:"Area of the parallelogram spanned by u=(5,0,0) and v=(4,0,3):", options:["15", "25", "20"], correct:0, point:"Area comes from the part of one vector that refuses to lie along the other, so it always falls short of the product of the lengths.", explanation:"Taking u as a base of length <strong>5</strong>, only the height of v above that base builds any area, and v rises <strong>3</strong> while its other 4 runs along the base contributing nothing. The cross product (0,−15,0) records that base times that height, so its length 15 is the area, and the 25 from multiplying the two lengths would be right only if v stood square to u.", hint:"Split v into the part running along u and the part standing above it, then think about base times height.", skill:"cross-product", difficulty:2, visual:"cube3d", viz:{ kind:"complexplane", showModulus:true, points:[{ re:5, im:0, label:"u (x,z)" }, { re:4, im:3, label:"v (x,z)" }] },
      why:{"20": "all-vector-products-are-one-move", "25": "cross-product-ignores-the-angle"},
      how:{ facts:[{ term:"u as base", does:"Gives a length of 5", note:"the area is measured against it" }, { term:"v's 3 upward", does:"Supplies the height", note:"5 times 3 is the area <strong>15</strong>, the length of u×v=(0,−15,0)", color:"sage" }, { term:"v's 4 along u", does:"Builds nothing", note:"it runs with the base rather than away from it" }], note:{ label:"Where 25 comes from", text:"Multiplying the two lengths would be right only if v stood square to u." } } },
    { type:"mcq", q:"For u=(2,−4,6) and v=(1,−2,3), the cross product u×v is:", options:["The zero vector", "A vector of length 28", "A vector equal to 2v"], correct:0, point:"A cross product vanishing is information rather than a failed sum: it is the one signal that two directions have collapsed onto a single line.", explanation:"Every entry of u is twice the matching entry of v, so the two arrows lie along <strong>one line</strong> and enclose no parallelogram whatsoever. An area of nothing leaves the <strong>zero vector</strong> as the only possible answer, and the 28 on offer is |u||v|, the length the product would have reached had the two stood at right angles instead.", hint:"Compare the two vectors entry by entry before reaching for the formula.", skill:"cross-product", difficulty:2, visual:"cube3d", viz:{ kind:"plot", f:x => -2 * x, xmin:-1, xmax:3, marks:[{ x:1, y:-2, label:"v (x,y)" }, { x:2, y:-4, label:"u (x,y)" }] },
      why:{"A vector of length 28": "cross-product-ignores-the-angle", "A vector equal to 2v": "cross-product-ignores-the-angle"},
      how:{ steps:["Every entry of u is twice the matching entry of v, so the two arrows lie along <strong>one line</strong>.", "They enclose no parallelogram whatsoever, and an area of nothing leaves the <strong>zero vector</strong> as the only possible answer."], note:{ label:"Where 28 comes from", text:"That is |u||v|, the length the product would have reached had the two stood at right angles instead." } } },
    { type:"mcq", q:"The unit vector in the direction of (2,3,6) is:", options:["(2/7, 3/7, 6/7)", "(2/11, 3/11, 6/11)", "(1/2, 1/3, 1/6)"], correct:0, point:"Normalising keeps a direction and throws the size away, so the only honest divisor is the length the three components jointly produce.", explanation:"The components square to 4, 9 and 36, which add to 49 and make the length exactly <strong>7</strong>. Dividing each component by that 7 shrinks the arrow to length <strong>1</strong> without disturbing the ratios between them, whereas dividing by the plain sum 11 shortens it by a factor that has nothing to do with Pythagoras and leaves it off unit length.", hint:"Find the length first, then ask what single number every component has to be divided by.", skill:"vector-magnitude", difficulty:1, visual:"cube3d", viz:{ kind:"numberline", xmin:0, xmax:8, points:[{ x:7, label:"|u|=7" }, { x:1, label:"after ÷7" }], intervals:[{ from:0, to:1 }] },
      why:{"(2/11, 3/11, 6/11)": "length-is-the-parts-added-up", "(1/2, 1/3, 1/6)": "length-is-the-parts-added-up"},
      how:{ steps:["The components square to 4, 9 and 36, which add to 49 and make the length exactly <strong>7</strong>.", "Dividing each component by that 7 shrinks the arrow to length <strong>1</strong> without disturbing the ratios between them."], note:{ label:"Why the plain sum fails", text:"Dividing by 11 shortens it by a factor that has nothing to do with Pythagoras and leaves it off unit length." } } },
  ],
  19: [
    { type:"mcq", q:"A proof by contradiction works by:", options:["Assuming the opposite and finding a contradiction","Listing examples","Drawing a diagram"], correct:0,
      explanation:"You suppose the statement is false and then carry that supposition forward as an ordinary fact, so every consequence drawn from it is fair game. Because the chain ends in <strong>something impossible</strong>, a number that is both odd and even, the only thing left that can be wrong is the supposition itself. The original statement is therefore true, and no example of it was ever examined.", skill:"proof-by-contradiction", difficulty:1, viz:{ kind:"contradiction", assume:"assume the opposite of what you want", left:"R", right:"not R", note:"the assumption is what has to give" }, hint:"Think about what happens when you assume the statement is false and push it to an extreme.", visual:"proof-chain",
      point:"Contradiction turns a claim you cannot reach directly into an assumption you can attack.",
      why:{"Listing examples": "examples-count-as-proof"},
      how:{ steps:["You suppose the statement is <strong>false</strong> and carry that supposition forward as an ordinary fact, so every consequence drawn from it is fair game.", "The chain ends in <strong>something impossible</strong>, a number that is both odd and even, so the only thing left that can be wrong is the supposition itself."], note:{ label:"Notice what you never did", text:"The original statement comes out true without a single example of it ever being examined." } } },
    { type:"mcq", q:"Proof by induction requires showing:", options:["Base case and inductive step","Only the base case","A counterexample"], correct:0,
      explanation:"The base case pins the statement to one rung that can be checked outright, and on its own it proves nothing above that rung. The <strong>inductive step</strong> supplies the machine that carries truth from n to n+1, so the base case can propagate along the whole ladder. Lose either piece and the argument has no place to start or no way to advance.", skill:"proof-by-induction", difficulty:1, viz:{ kind:"dominoes", n:6, note:"tip the first, and make each one tip the next" }, hint:"Recall the two-part structure: prove one case, then show it carries to the next.", visual:"proof-chain",
      point:"Induction buys infinitely many cases with exactly two pieces of work.",
      why:{"Only the base case": "base-case-is-enough"},
      how:{ facts:[{ term:"Base case", does:"Pins one rung", note:"it can be checked outright, and on its own it proves nothing above that rung" }, { term:"Inductive step", does:"Carries truth upward", note:"it takes the claim from n to <strong>n+1</strong>, so the base case propagates along the whole ladder" }, { term:"Either one missing", does:"Sinks the argument", note:"no place to start, or no way to advance", color:"warm" }] } },
    { type:"mcq", q:"A counterexample is used to:", options:["Disprove a universal statement","Prove a statement true","Define a term"], correct:0,
      explanation:"A statement that begins 'for every x' is a promise about an infinite family, so confirming it at x = 0, 1 and 2 leaves that promise untested almost everywhere. One case that fails breaks the promise outright, which is why <strong>x = 0.5</strong> on its own sinks the claim that x² is never smaller than x. Nothing further is owed, because a single exception cannot sit alongside the word every.", skill:"counterexample", difficulty:1, hint:"Think about what a single failing case does to a claim that says 'always'.", visual:"proof-chain",
      point:"A universal claim is only ever as strong as its weakest single case.",
      viz:{ kind:"plot", f:x => x * x, g:x => x, dashG:true, xmin:-0.2, xmax:1.8, marks:[{ x:0.5, y:0.25, label:"0.5² = 0.25" }, { x:1, y:1, label:"1", color:"sage" }] },
      why:{"Prove a statement true": "examples-count-as-proof"},
      how:{ steps:["A claim that opens with for every x is a promise about an infinite family, so checking 0, 1 and 2 leaves it untested almost everywhere.", "One case that fails breaks the promise outright: <strong>x=0.5</strong> alone sinks the claim that x² is never smaller than x."], note:{ label:"Why nothing further is owed", text:"A single exception cannot sit alongside the word every." } } },
    { type:"mcq", q:"'If P then Q' is logically equivalent to:", options:["If not Q then not P","If Q then P","If not P then not Q"], correct:0,
      explanation:"'If P then Q' forbids exactly one combination, P true with Q false, and leaves every other case alone. <strong>'If not Q then not P'</strong> forbids that same single combination and no other, so the two can never disagree about anything. Being interchangeable, a proof of one is a proof of the other, which is what makes the swap worth having when P is awkward to argue from.", skill:"contrapositive", difficulty:2, viz:{ kind:"implication", p:"P", q:"Q", note:"outside Q is outside P, same picture" }, hint:"Swap and negate both parts of the conditional. What do you get?", visual:"proof-chain",
      point:"The contrapositive is the same statement read from the far end.",
      why:{"If Q then P": "converse-comes-free", "If not P then not Q": "negation-leaves-the-shape-alone"},
      how:{ facts:[{ term:"If P then Q", does:"Forbids one case", note:"P true with Q false, and it leaves every other case alone" }, { term:"If not Q then not P", does:"Forbids the same case", note:"<strong>that one combination</strong> and no other, so the two can never disagree about anything" }], formula:"P ⟹ Q  ≡  ¬Q ⟹ ¬P", caption:"A proof of either one is a proof of both, which is what makes the swap worth taking when P is awkward to argue from." } },
    { type:"mcq", q:"For the statement 'If it is raining, the ground is wet,' rain is a ______ condition for the ground being wet.", options:["Sufficient","Necessary","Neither"], correct:0,
      explanation:"Rain guarantees wet ground, so knowing that it rained settles the matter with nothing further to check, and that guarantee is what <strong>sufficient</strong> names. Ground can be wet for other reasons though, a sprinkler or a burst pipe, so wet ground does not hand the rain back. Necessary would require that the ground can only be wet when it rains, and that is plainly false.", skill:"necessary-sufficient", difficulty:1, viz:{ kind:"implication", p:"raining", q:"ground wet", dot:"gap", note:"the dot: wet ground, no rain" }, hint:"Ask: does rain guarantee wet ground, or does wet ground guarantee rain?", visual:"proof-chain",
      point:"Sufficient runs one way only, and the other direction has to be earned separately.",
      why:{"Necessary": "converse-comes-free"},
      how:{ facts:[{ term:"Rain", does:"Guarantees wet ground", note:"nothing further needs checking, and that guarantee is what <strong>sufficient</strong> names" }, { term:"Wet ground", does:"Hands nothing back", note:"a sprinkler or a burst pipe wets it just as well" }, { term:"Necessary", does:"Asks for the reverse", note:"the ground could only ever be wet when it rains, which is plainly false", color:"warm" }] } },
    { type:"mcq", q:"A direct proof of 'If n is even, then n² is even' proceeds by:", options:["Writing n=2k and showing n²=2(2k²), which is even","Assuming n² is odd and deriving a contradiction","Checking a few even values of n"], correct:0,
      explanation:"Even means n = 2k for some integer k, and that one substitution carries the entire argument, since n² = 4k² = <strong>2(2k²)</strong> puts the factor of 2 on display. Because 2k² is itself an integer, n² meets the definition of even for every even n at once rather than for the ones you tried. Assuming the opposite would be contradiction and testing values would be sampling, and neither is needed when the algebra has already closed.", skill:"direct-proof", difficulty:2, viz:{ kind:"sequence", terms:[4, 16, 36, 64, 100], highlight:[0,1,2,3,4] }, hint:"Write n as 2k and substitute it directly into n²: no contradiction needed.", visual:"proof-chain",
      point:"A direct proof arrives by algebra, so there is nothing left to verify once it lands.",
      why:{"Checking a few even values of n": "examples-count-as-proof"},
      how:{ steps:["Even means n = <strong>2k</strong> for some integer k, and that single substitution carries the entire argument.", "Squaring gives 4k², which is <strong>2(2k²)</strong> with the factor of 2 on display.", "Assuming the opposite would be contradiction and checking a few values would be sampling, and the question asked for neither."], formula:"n = 2k  ⟹  n² = 2(2k²)", caption:"Even in, even out, and since 2k² is an integer it settles every even n at once." } },
    { type:"mcq", q:"The converse of 'If P then Q' is:", options:["If Q then P","If not Q then not P","If not P then not Q"], correct:0,
      explanation:"The converse exchanges hypothesis and conclusion to give 'If Q then P', which asks for something the original never promised. 'If x = 2 then x² = 4' is true, and yet the reversed reading collapses at <strong>x = −2</strong>, where x² = 4 arrives without x = 2. The contrapositive survives the same test only because it keeps the direction of the implication intact, and the converse does not.", skill:"converse", difficulty:2, hint:"The converse swaps the hypothesis and the conclusion; nothing else changes.", visual:"proof-chain",
      point:"Turning a conditional round is not a logical move, it is a fresh claim that has to stand on its own.",
      viz:{ kind:"plot", f:x => x * x, xmin:-3.2, xmax:3.2, hlines:[4], marks:[{ x:2, y:4, label:"x = 2" }, { x:-2, y:4, label:"x = −2", color:"sage" }] },
      why:{"If not P then not Q": "negation-leaves-the-shape-alone"},
      how:{ steps:["The converse exchanges hypothesis and conclusion to give 'If Q then P', which asks for something the original never promised.", "'If x = 2 then x² = 4' is true, and yet the reversed reading collapses at <strong>x = −2</strong>, where x² = 4 arrives without x = 2."], note:{ label:"Why the contrapositive is different", text:"It survives that same test because it keeps the direction of the implication intact, and the converse does not." } } },
    { type:"mcq", q:"'If it rains, the game is cancelled. The game was cancelled. Therefore it rained.' This argument commits the fallacy of:", options:["Affirming the consequent","Denying the antecedent","No fallacy: it's valid"], correct:0,
      explanation:"The rule forbids rain with the game played, and says nothing whatever about a cancellation that came from somewhere else. A flooded pitch or an absent referee cancels the game just as effectively, so <strong>the cancellation</strong> is evidence consistent with several hypotheses and decisive for none. Running the implication forwards from its hypothesis is modus ponens and is valid, while reading it backwards from its conclusion is affirming the consequent.", skill:"logical-fallacies", difficulty:3, viz:{ kind:"implication", p:"rains", q:"cancelled", dot:"gap", note:"cancelled, and it never rained" }, championMove:"Whenever an argument seems to reason backward from a conditional's conclusion to its hypothesis, check whether it's really just affirming the consequent, a trap even careful thinkers fall into.", hint:"Ask whether the conclusion could also have several other causes besides the one stated.", visual:"proof-chain",
      point:"An effect with several possible causes cannot point back to any one of them.",
      why:{"No fallacy: it's valid": "converse-comes-free"},
      how:{ steps:["The rule forbids rain with the game played, and says nothing whatever about a cancellation that came from somewhere else.", "A flooded pitch or an absent referee cancels the game just as effectively, so <strong>the cancellation</strong> tells you a rule was satisfied, not which hypothesis satisfied it.", "Running the implication forwards from its hypothesis is modus ponens and valid, while reading it backwards from its conclusion is affirming the consequent."] } },
    // Added so a short bank stops recycling itself.
    { type:"mcq", q:"The negation of 'every prime number is odd' is:", options:["Some prime number is not odd", "Every prime number is even", "No prime number is odd", "Every number that is not prime is odd"], correct:0, point:"Negating a claim about all of something leaves a claim about one of them, and producing that one is the whole of the work.", explanation:"'Every prime is odd' promises that there is no exception, so the only thing capable of breaking it is an exception, which is why the negation sign crosses the quantifier and leaves 'some prime is not odd'. That is a far cheaper claim to establish than the original was to defend, and <strong>2</strong> establishes it single handed. Keeping the word every and negating only the predicate asks for all primes to be even, which is much more than the original claim ever risked.", hint:"Ask what the smallest possible piece of evidence would be that makes the original promise impossible to keep.", skill:"counterexample", difficulty:1, visual:"proof-chain", viz:{ kind:"numberline", xmin:0, xmax:14, points:[{ x:2, label:"2 is even" }, { x:3 }, { x:5 }, { x:7 }, { x:11 }, { x:13 }] },
      why:{"Every prime number is even": "negation-leaves-the-shape-alone", "No prime number is odd": "negation-leaves-the-shape-alone"},
      how:{ steps:["'Every prime is odd' promises that there is no exception, so the only thing capable of breaking it is an exception.", "The negation sign crosses the quantifier and leaves 'some prime is not odd', a far cheaper claim, and <strong>2</strong> establishes it single handed.", "Keeping the word every and negating only the predicate instead asks for all primes to be even, far more than the original ever risked."] } },
    { type:"mcq", q:"A proof about every integer n is to be run by cases. Which split cannot carry it?", options:["n positive and n negative", "n even and n odd", "n a multiple of 3 and n not a multiple of 3"], correct:0, why:{"n even and n odd": "cases-need-not-cover-everything", "n a multiple of 3 and n not a multiple of 3": "cases-need-not-cover-everything"}, point:"A case split only carries a proof once every object has somewhere to land, so the value that lands nowhere is the one to hunt for.", explanation:"Every integer is either even or odd, and every integer either is or is not a multiple of 3, so neither of those splits leaves anything standing outside it. The sign split loses <strong>0</strong>, which is neither positive nor negative, so the finished proof would have said nothing whatever about that one integer. A branch that is never reached is a hole, and the claim simply remains open for whatever fell through it.", hint:"Take each split in turn and try to route every integer down one of its branches; one integer will refuse.", skill:"direct-proof", difficulty:2, visual:"proof-chain", viz:{ kind:"numberline", xmin:-5, xmax:5, intervals:[{ from:-5, to:0 }, { from:0, to:5 }], points:[{ x:0, open:true, label:"0" }] },
      how:{ facts:[{ term:"even / odd", does:"Covers every integer", note:"nothing at all is left standing outside it" }, { term:"multiple of 3, or not", does:"Covers every integer", note:"the second branch is whatever the first one misses" }, { term:"positive / negative", does:"Loses <strong>0</strong>", note:"which is neither, so the finished proof would have said nothing about that one integer", color:"warm" }], note:{ label:"What a missed branch costs", text:"A branch that is never reached is a hole, and the claim simply remains open for whatever fell through it." } } },
    { type:"mcq", q:"Proving √2 irrational, you set √2 = a/b in lowest terms and reach a² = 2b². The contradiction arrives when:", options:["a and b are both shown to be even, so a/b was never in lowest terms", "the algebra shows √2 is rational, which contradicts the statement being proved", "a = 1 and b = 1 fails to satisfy a² = 2b², so no integers can"], correct:0, point:"A contradiction proof closes against something you yourself insisted on at the outset, never against the statement you set out to prove.", explanation:"a² = 2b² makes a² even and therefore a even, so a = 2k gives 4k² = 2b² and then b² = 2k², which drags <strong>b</strong> into being even as well. Two even numbers still share a factor of 2, and the words 'in lowest terms' had already ruled that out before any algebra began, so the assumption has broken against its own setup. Colliding instead with the statement being proved would be circular, and one failed pair of values would be sampling rather than proof.", hint:"Go back to the words attached to a/b before the first line of algebra, and ask what the parity of a and b does to them.", skill:"proof-by-contradiction", difficulty:3, viz:{ kind:"contradiction", assume:"√2 = a/b, in lowest terms", left:"a is even", right:"b is even", note:"lowest terms said they could not both be" }, visual:"proof-chain",
      why:{"the algebra shows √2 is rational, which contradicts the statement being proved": "assumes-what-it-proves", "a = 1 and b = 1 fails to satisfy a² = 2b², so no integers can": "examples-count-as-proof"},
      how:{ steps:["a² = 2b² makes a² even and therefore a even, so writing a = 2k gives 4k² = 2b² and then b² = 2k².", "That drags <strong>b</strong> into being even as well, and two even numbers still share a factor of 2.", "The words 'in lowest terms' had ruled that out before any algebra began, so the assumption has broken against its own setup."], note:{ label:"Why the other two close nothing", text:"Colliding with the statement being proved would be circular, and one failed pair of values would be sampling rather than proof." } } },
    { type:"mcq", q:"Gödel builds a sentence G which says 'G cannot be proved in this system'. If the system did prove G, it would follow that:", options:["The system has proved something false, so it is inconsistent", "The system is complete, which is exactly what Gödel ruled out", "G is neither true nor false, so truth depends on the system"], correct:0, point:"Incompleteness is a shortfall in the reach of proof, not a fault in arithmetic, and the two failures carry separate names for good reason.", explanation:"A proof of G makes G provable, which is precisely what G denies, so the system has produced a proof of something <strong>false</strong> and is inconsistent by definition. A system granted as consistent therefore cannot prove G, which leaves G true and permanently out of reach, and that gap is incompleteness rather than error. Truth never wavers anywhere in the argument; the thing that turns out to be smaller than expected is provability.", hint:"Take the sentence at its word: read what G asserts, then ask what a proof of G would make true about it.", skill:"proof-by-contradiction", difficulty:3, visual:"proof-chain",
      why:{"G is neither true nor false, so truth depends on the system": "unproved-means-undecided"},
      how:{ steps:["A proof of G would make G provable, which is precisely what G denies.", "The system has then produced a proof of something <strong>false</strong>, and that is inconsistency by definition.", "A system granted as consistent therefore cannot prove G, which leaves G true and permanently out of reach.", "Truth never wavers anywhere in the argument; the thing that turns out smaller than expected is provability."] } },
    { type:"mcq", q:"To prove 'n is even if and only if n² is even', it is enough to:", options:["Prove 'n even ⟹ n² even' and 'n² even ⟹ n even' separately", "Prove 'n even ⟹ n² even', since the other direction follows from it", "Check that n = 4 and n² = 16 are both even"], correct:0, point:"An if and only if is two claims sharing one sentence, and each has to be earned on its own.", explanation:"An implication never carries its converse along with it, as 'n is a multiple of 4 ⟹ n is even' shows by failing backwards at <strong>6</strong>. Proving the forward half of a biconditional therefore leaves the backward half exactly as unproved as it was before, so a second argument is owed. A matching pair of values settles neither half, since both are claims about every n rather than about one.", hint:"Write the sentence out as two ordinary conditionals and ask what proving one of them has done to the other.", skill:"converse", difficulty:1, viz:{ kind:"implication", p:"n even", q:"n² even", iff:true, note:"iff means the two regions coincide" }, visual:"proof-chain",
      why:{"Prove 'n even ⟹ n² even', since the other direction follows from it": "converse-comes-free", "Check that n = 4 and n² = 16 are both even": "examples-count-as-proof"},
      how:{ steps:["An implication never carries its converse along with it, as n is a multiple of 4 ⟹ n is even shows by failing backwards at <strong>6</strong>.", "Proving the forward half of a biconditional therefore leaves the backward half exactly as unproved as before, so a <strong>second argument</strong> is owed."], note:{ label:"Why a matching pair settles nothing", text:"n=4 and n²=16 are one case each, and both halves are claims about every n." } } },
    { type:"mcq", q:"You want to prove 'if n² is odd then n is odd'. Proving which statement instead would settle it?", options:["If n is even then n² is even", "If n is odd then n² is odd", "If n² is even then n is even"], correct:0, point:"Trading a statement for its contrapositive costs nothing, and it is worth doing whenever the negated hypothesis is the half you can actually write down.", explanation:"The contrapositive negates both halves and reverses them, turning 'n² odd ⟹ n odd' into 'n even ⟹ n² even', and the two versions stand or fall together. The traded version opens with <strong>n = 2k</strong>, which can be squared on the spot, while the original opens with an odd square and offers nothing to substitute. Reversing without negating gives the converse and negating without reversing gives the inverse, and each of those is a fresh claim that would have to be proved in its own right.", hint:"Negate 'n is odd' and 'n² is odd' first, then decide which of the two negations should be the hypothesis.", skill:"contrapositive", difficulty:2, viz:{ kind:"implication", p:"n even", q:"n² even", note:"prove this and the odd version follows" }, visual:"proof-chain",
      why:{"If n is odd then n² is odd": "converse-comes-free", "If n² is even then n is even": "negation-leaves-the-shape-alone"},
      how:{ facts:[{ term:"Negate and reverse", does:"Gives the contrapositive", note:"'n even ⟹ n² even', which stands or falls with the original" }, { term:"Reverse only", does:"Gives the converse", note:"a fresh claim, owed a proof of its own" }, { term:"Negate only", does:"Gives the inverse", note:"also fresh, and also unproved", color:"warm" }], steps:["The traded version opens with <strong>n = 2k</strong>, which can be squared on the spot.", "The original opens with an odd square instead, and an odd square offers nothing to substitute."] } },
    { type:"mcq", q:"n² + n + 41 is prime for every n from 0 to 39. What does that establish about 'n² + n + 41 is prime for all n ≥ 0'?", options:["Nothing about the untested n, and the claim is in fact false at n = 40", "The claim is proved, since forty consecutive successes leave no room for doubt", "The claim is proved up to 39, and beyond that it is undecidable", "The claim holds for all n, since a base case plus a clear pattern is an induction"], correct:0, point:"A run of confirmations is evidence about the cases that were tried and about nothing else, however long the run.", explanation:"One step past where the checking stopped, 40² + 40 + 41 comes to <strong>1681</strong>, which is 41 × 41 and not prime, so the claim collapses immediately outside the tested range. The forty successes never had any power to prevent that, because a universal claim is only tested where it is evaluated and every untested case still carries the full risk. A genuine inductive step would have had to force primality at n + 1 from primality at n, and no such argument was ever made.", hint:"Carry the expression one value past the last one that was checked, then factor the number you get.", skill:"counterexample", difficulty:3, viz:{ kind:"sequence", terms:[41, 43, 47, 53, 61, 1681], highlight:[5] }, visual:"proof-chain",
      why:{"The claim is proved, since forty consecutive successes leave no room for doubt": "examples-count-as-proof", "The claim is proved up to 39, and beyond that it is undecidable": "unproved-means-undecided", "The claim holds for all n, since a base case plus a clear pattern is an induction": "base-case-is-enough"},
      how:{ steps:["One value past where the checking stopped, 40² + 40 + 41 comes to <strong>1681</strong>, which is 41 × 41 and not prime.", "The forty successes never had any power to prevent that, because a universal claim is tested only where it is evaluated and every untested case still carries the full risk."], note:{ label:"Why this is not an induction", text:"A genuine inductive step forces primality at n + 1 from primality at n, and no such argument was ever made." } } },
    { type:"mcq", q:"Proving 1 + 2 + ... + n = n(n+1)/2 by induction, the k+1 step replaces the first k terms by k(k+1)/2. That replacement is allowed because:", options:["The inductive hypothesis grants the formula for that one value k", "The formula has already been proved for every n, which is what is being used", "The base case n = 1 has been checked, and that licenses the substitution"], correct:0, point:"The hypothesis is spent at exactly one point in an induction, and a step that never spends it is not an inductive step at all.", explanation:"The hypothesis is assumed for a single <strong>k</strong> and for no other value, so the substitution borrows a fact that has been granted rather than one that has been proved. What the step then derives is the implication from k to k + 1, and deriving that implication is the opposite of assuming the result, which is why nothing here is circular. The base case anchors the chain at n = 1 and has no part in licensing the substitution.", hint:"Ask which of the two parts of an induction proof hands you a fact about k, and how many values of k it hands you it for.", skill:"proof-by-induction", difficulty:2, visual:"proof-chain", viz:{ kind:"sequence", terms:[1, 3, 6, 10, 15], highlight:[4] },
      why:{"The formula has already been proved for every n, which is what is being used": "assumes-what-it-proves", "The base case n = 1 has been checked, and that licenses the substitution": "base-case-is-enough"},
      how:{ facts:[{ term:"Inductive hypothesis", does:"Grants it at one k", note:"a single <strong>k</strong> and no other value, which is all the substitution needs" }, { term:"Base case n = 1", does:"Anchors the chain", note:"it licenses nothing whatever about k" }, { term:"The formula for all n", does:"Is not yet on offer", note:"helping yourself to it would be assuming the result", color:"warm" }], note:{ label:"Why nothing here is circular", text:"What the step derives is the implication from k to k + 1, and deriving that implication is the opposite of assuming the result." } } },
  ],
  20: [
    { type:"mcq", q:"Olympiad classic: find x if x+1/x=3, x²+1/x²=?", options:["9","5","7"], correct:2, why:{"9": "square-of-a-sum-forgets-the-cross-term"},
      explanation:"Squaring x+1/x=3 produces x²+2+1/x², because the cross term 2·x·(1/x) collapses to the constant <strong>2</strong> no matter what x is. That constant is the only thing between 9 and the quantity being asked for, so x²+1/x² is 9−2=<strong>7</strong>, and the two irrational values of x that solve the equation never need to be found at all.", skill:"algebraic-manipulation", difficulty:3, hint:"Square the equation x+1/x=3 and remember the cross term equals 2.", visual:"trophy-grid",
      point:"Squaring a sum you already know is usually cheaper than finding the numbers it came from.",
      viz:{ kind:"plot", f:x => x + 1 / x, g:x => x * x + 1 / (x * x), dashG:true, xmin:0.15, xmax:4, ymin:0, ymax:10, hlines:[3, 7], marks:[{ x:0.3819660112501051, y:3, label:"0.38" }, { x:2.618033988749895, y:3, label:"2.62" }] },
      how:{ steps:["Squaring x+1/x=3 gives x²+2+1/x², because the cross term 2·x·(1/x) collapses to a plain <strong>2</strong> whatever x is.", "That 2 is the only thing standing between 9 and the quantity asked for, so x²+1/x²=9−2=<strong>7</strong>, with the two irrational values of x never found."], formula:"(x + 1/x)² = x² + 2 + 1/x²", caption:"The identity that turns a sum you already know into the sum of squares you want." } },
    { type:"mcq", q:"The Pigeonhole Principle states:", options:["If n+1 items go into n boxes, one box has 2+","Every box has exactly one item","Boxes must be equal"], correct:0,
      explanation:"Give each of n boxes at most one item and you have accounted for n items at the very most, so item number <strong>n+1</strong> has no untouched box left to enter. Some box therefore ends up holding two or more, which is why even the fairest spread of five items across four boxes still leaves one box <strong>doubled up</strong>.", skill:"pigeonhole-principle", difficulty:2, championMove:"No formula, no algebra: just counting boxes versus items. This single idea, used right, can prove things that look impossible to prove any other way. It's one of the most disproportionately powerful tools in all of mathematics relative to how simple it sounds.", hint:"Think about what must happen if there are more items than containers.", visual:"trophy-grid",
      point:"Pigeonhole never tells you which box is crowded, only that a crowded box has to exist.",
      viz:{ kind:"sequence", terms:[1, 1, 1, 2], highlight:[3] },
      why:{"Every box has exactly one item": "pigeonhole-is-about-even-spread", "Boxes must be equal": "the-tool-needs-special-numbers"},
      how:{ steps:["Give each of n boxes at most one item and you have accounted for <strong>n</strong> items at the very most.", "Item number <strong>n+1</strong> then has no untouched box left to enter, so some box holds two or more."], note:{ label:"Even at its fairest", text:"Five items spread as evenly as possible across four boxes still leave one box doubled up." } } },
    { type:"mcq", q:"Sum 1+2+3+...+10:", options:["45","65","55"], correct:2, why:{"45": "gauss-sum-off-by-a-pair", "65": "gauss-sum-off-by-a-pair"},
      explanation:"First with last gives 1+10=<strong>11</strong>, and each step inward holds that total, because one number climbs by exactly what the other drops. Ten terms make five such pairs, so the sum is 5×11=<strong>55</strong>, which is what n(n+1)/2 with n=10 is counting.", skill:"gauss-sum", difficulty:1, championMove:"The slow way: add ten numbers one by one. The Gauss move, age 9: pair the first and last (1+10=11), second and second-to-last (2+9=11). Every pair sums to 11, and there are 5 pairs. 5×11=55, in seconds, for any size.", hint:"Use Gauss's pairing trick, or the formula n(n+1)/2 with n=10.", visual:"trophy-grid",
      point:"Pairing from both ends turns a long addition into a single multiplication.",
      viz:{ kind:"sequence", terms:[1, 2, 3, 4, 5, 6, 7, 8, 9, 10], highlight:[0, 9] },
      how:{ steps:["Pairing the first with the last gives 1+10=<strong>11</strong>, and each step inward keeps that total, since one number climbs by exactly what the other drops.", "Ten terms make five such pairs, so the whole addition is 5×11=<strong>55</strong>."], formula:"n(n+1) / 2", caption:"The same total for a run of any length, here with n=10." } },
    { type:"mcq", q:"AM-GM inequality compares:", options:["Arithmetic and geometric means","Two random numbers","Primes only"], correct:0,
      explanation:"The arithmetic mean adds then divides, so 1 and 9 average to <strong>5</strong>, while the geometric mean multiplies then takes the root, giving √(1×9)=<strong>3</strong>. The geometric mean falls short whenever the two numbers differ, and the two means coincide only when the numbers are equal, which is exactly the relationship the inequality records.", skill:"am-gm-inequality", difficulty:2, hint:"Think about the two most common types of averages for a set of numbers.", visual:"trophy-grid",
      point:"The two means answer different questions, and the gap between them measures how unequal the numbers are.",
      viz:{ kind:"numberline", xmin:0, xmax:10, points:[{ x:1, label:"a=1" }, { x:3, label:"GM=3" }, { x:5, label:"AM=5" }, { x:9, label:"b=9" }], intervals:[{ from:3, to:5 }] },
      why:{"Primes only": "the-tool-needs-special-numbers"},
      how:{ facts:[{ term:"Arithmetic mean", does:"Adds then halves", note:"1 and 9 give <strong>5</strong>" }, { term:"Geometric mean", does:"Multiplies then roots", note:"√(1×9) is only <strong>3</strong>" }, { term:"a = b", does:"Closes the gap", note:"the two means meet, and nowhere else", color:"sage" }], note:{ label:"Which way the gap runs", text:"The geometric mean trails the arithmetic one for every unequal pair, never the other way about." } } },
    { type:"mcq", q:"A standard 8×8 chessboard has two opposite corner squares removed (both are the same color). Can the remaining 62 squares be tiled exactly by 31 dominoes (each covering 2 adjacent squares)?", options:["No: impossible","Yes, easily","Only if the removed squares are adjacent"], correct:0,
      explanation:"Opposite corners of a chessboard always share a colour, so cutting both leaves <strong>30</strong> squares of that colour against 32 of the other. A domino covers one square of each colour wherever it is laid, so 31 of them demand 31 of each, and a board that cannot supply 31 of the scarcer colour cannot be tiled by <strong>any</strong> arrangement whatsoever.", skill:"invariant-argument", difficulty:2, hint:"Try coloring the board like a checkerboard and count how many of each color remain.", visual:"trophy-grid",
      point:"A count that no legal move can change settles a tiling question far more firmly than any number of failed attempts.",
      viz:{ kind:"sequence", terms:[30, 32], highlight:[0] },
      why:{"Yes, easily": "possible-looking-means-possible", "Only if the removed squares are adjacent": "left-free-means-undetermined"},
      how:{ steps:["Opposite corners of a chessboard always share a colour, so cutting both leaves <strong>30</strong> squares of that colour against 32 of the other.", "A domino covers one square of each colour wherever it is laid, so 31 of them demand <strong>31 of each</strong>.", "A board that cannot supply 31 of the scarcer colour is beyond <strong>any</strong> arrangement, not merely beyond the ones already tried."] } },
    { type:"mcq", q:"The extremal principle in olympiad problem-solving means:", options:["Looking at the maximum or minimum element in a configuration and deriving what its extremity forces to be true","Trying every possible case exhaustively","Using calculus to find a maximum"], correct:0,
      explanation:"A typical element can usually be nudged either way and so constrains nothing, whereas the largest has nothing above it and the smallest nothing below. Reasoning from the extreme one, here the <strong>14</strong> that nothing in the set exceeds, means any claim that something bigger exists collapses on the spot, and that collapse is what a smallest counterexample argument is built from.", skill:"extremal-principle", difficulty:2, hint:"Think about picking the biggest or smallest object in a finite set and see what that forces.", visual:"trophy-grid",
      point:"The most extreme object in a finite set is the one with the fewest places left to hide.",
      viz:{ kind:"sequence", terms:[3, 8, 2, 14, 6, 9, 5], highlight:[3] },
      why:{"Trying every possible case exhaustively": "examples-count-as-proof"},
      how:{ facts:[{ term:"A typical element", does:"Can be nudged either way", note:"so it pins nothing down", color:"warm" }, { term:"The largest", does:"Has nothing above it", note:"here the <strong>14</strong> that nothing in the set exceeds" }, { term:"The smallest", does:"Has nothing below it", note:"the floor any counterexample would sit on" }], note:{ label:"Why this bites", text:"A claim that something bigger exists collapses on the spot, and that collapse is what a smallest counterexample argument runs on." } } },
    { type:"mcq", q:"What is the last digit (units digit) of 7²⁰²³?", options:["1","9","3"], correct:2, why:{"1": "units-digit-cycle-misread", "9": "units-digit-cycle-misread"},
      explanation:"The last digit of a product depends on the last digits alone, so multiplying by 7 repeatedly can only cycle, and it does so as 7, 9, 3, 1 with period <strong>4</strong>. Since 2023=4×505+3, the exponent lands three steps into a fresh turn of that cycle, which fixes the units digit at <strong>3</strong> while leaving the number itself entirely uncomputed.", skill:"units-digit-cycles", difficulty:3, championMove:"Never try to compute 7²⁰²³ directly: track only the last digit through its short repeating cycle (7,9,3,1) and reduce the exponent mod the cycle length. This turns an impossible computation into simple mod-4 arithmetic.", hint:"Find the repeating cycle of last digits of powers of 7, then reduce the exponent mod 4.", visual:"trophy-grid",
      point:"Last digits run in a short loop, so a colossal exponent only matters modulo the length of that loop.",
      viz:{ kind:"sequence", terms:[7, 9, 3, 1, 7, 9, 3, 1], highlight:[2, 6] },
      how:{ steps:["The last digit of a product depends on the last digits alone, so multiplying by 7 over and over can only run in a loop.", "That loop is 7, 9, 3, 1, closing after every <strong>4</strong> powers.", "2023 = 4×505+3 lands three steps into a fresh turn, which fixes the units digit at <strong>3</strong> with the number itself left uncomputed."] } },
    { type:"mcq", q:"For positive reals a,b with a+b=10, the maximum possible value of a·b is:", options:["50","0","25"], correct:2,
      explanation:"Replacing b by 10−a turns the product into a(10−a), a downward parabola whose zeros sit at 0 and 10, so its high point is halfway between them at a=<strong>5</strong>. Equal parts then give ab=<strong>25</strong>, and AM-GM reaches the same place without the graph, since equality there holds only when a=b.", skill:"am-gm-inequality", difficulty:3, championMove:"No calculus needed. AM-GM directly gives the max (or min) of a product given a fixed sum, or vice versa: equality always occurs when all terms are equal, so here a=b=5 forces the maximum instantly.", hint:"By AM-GM, the product is maximized when the two numbers are equal: try a=b.", visual:"trophy-grid",
      point:"With the sum pinned down, a product peaks exactly where the parts stop differing.",
      viz:{ kind:"plot", f:x => x * (10 - x), xmin:0, xmax:10, hlines:[25], marks:[{ x:5, y:25, label:"a=b=5, ab=25" }] },
      why:{"0": "equality-case-is-an-accident", "50": "equality-case-is-an-accident"},
      how:{ steps:["Replacing b by 10−a turns the product into a(10−a), a downward parabola whose zeros sit at 0 and 10.", "Its peak is halfway between them at a=<strong>5</strong>, which makes the two parts equal and the product <strong>25</strong>."], note:{ label:"The same answer without the graph", text:"AM-GM bounds a product by its fixed sum, and its equality case is exactly a=b, which lands on 5 and 5 as well." } } },
    // Added so a short bank stops recycling itself.
    { type:"mcq", q:"A quadrilateral has all four of its vertices on one circle, and one of its angles measures 70°. The angle opposite it must be:", options:["110°", "70°", "20°", "Whatever the other two angles leave over"], correct:0, point:"An angle pinned by an arc cannot feel any reshaping of the rest of the figure.", explanation:"Each of two opposite angles is half the arc facing it, and between them those two arcs sweep out the whole circle, so the pair has to come to half of <strong>360°</strong>. That leaves the partner of 70° at <strong>110°</strong>, and flexing the quadrilateral slides the vertices around without touching the arcs, so the number has nowhere to drift to.", hint:"Ask which arc each of the two opposite corners is looking at, and what those two arcs come to between them.", skill:"inscribed-angle-theorem", difficulty:1, visual:"trophy-grid", viz:{ kind:"numberline", xmin:0, xmax:180, points:[{ x:70, label:"70°" }, { x:180, label:"180° together" }], intervals:[{ from:0, to:70 }, { from:70, to:180 }] },
      why:{"Whatever the other two angles leave over": "left-free-means-undetermined"},
      how:{ steps:["Each of the two opposite angles is half the arc facing it, and between them those two arcs sweep out the whole circle.", "The pair therefore comes to half of <strong>360°</strong>, which leaves the partner of 70° at <strong>110°</strong>."], note:{ label:"Why it cannot drift", text:"Flexing the quadrilateral slides the vertices round the circle without touching either arc." } } },
    { type:"mcq", q:"A triangle is drawn inside a circle with one of its sides lying along a diameter. The angle at the third vertex is:", options:["90°, wherever that vertex sits on the circle", "60°, since the triangle is forced to be equilateral", "Settled only once the other two sides are known"], correct:0, point:"Most named theorems are a general one pushed to an extreme case, so the general statement buys the named ones free.", explanation:"An inscribed angle is half the arc it faces, and a diameter leaves an arc of exactly <strong>180°</strong> underneath it. Half of that is <strong>90°</strong>, and sliding the third vertex round the circle changes both other sides while leaving that arc alone, which is why the right angle turns up in every such triangle rather than in a lucky one.", hint:"A diameter cuts the circle into two equal arcs, so ask what the inscribed angle theorem hands you when the arc below is a half circle.", skill:"inscribed-angle-theorem", difficulty:1, visual:"trophy-grid", viz:{ kind:"triangle", a:3, b:4, c:5 },
      why:{"Settled only once the other two sides are known": "left-free-means-undetermined"},
      how:{ steps:["An inscribed angle is half the arc it faces, and a diameter leaves an arc of exactly <strong>180°</strong> underneath it.", "Half of that is <strong>90°</strong>, whatever else the triangle does."], note:{ label:"Why it is every such triangle", text:"Sliding the third vertex round the circle changes both other sides and leaves that arc alone." } } },
    { type:"mcq", q:"Does x²+y²=2023 have a solution in integers?", options:["No, because a sum of two squares is never 3 more than a multiple of 4", "Yes, and 2023 being odd forces one square odd and the other even", "Yes, but only with one of x and y equal to 0", "Nothing can be said until every pair below 45 has been tried"], correct:0, point:"Working modulo a small number turns infinitely many integers into a handful of cases, and a residue nobody can reach closes the question for good.", explanation:"An even number squares to a multiple of 4 and an odd one to a multiple of 4 plus one, so every square is <strong>0 or 1</strong> mod 4 and two of them together reach only 0, 1 or 2. Since 2023 leaves <strong>3</strong>, no pair of integers can land on it, and the pairs never have to be searched at all.", hint:"Reduce both sides modulo 4 and write down the short list of remainders a square is allowed to leave.", skill:"modular-arithmetic", difficulty:3, visual:"trophy-grid", championMove:"When an equation in integers looks unsolvable, do not hunt for solutions: pick a small modulus and check whether the two sides can even agree there. Mod 4 is the first thing to try whenever squares are involved, because squares only ever leave 0 or 1.", viz:{ kind:"sequence", terms:[0, 1, 0, 1, 0, 1, 0, 1] },
      why:{"Yes, and 2023 being odd forces one square odd and the other even": "possible-looking-means-possible", "Yes, but only with one of x and y equal to 0": "possible-looking-means-possible", "Nothing can be said until every pair below 45 has been tried": "examples-count-as-proof"},
      how:{ facts:[{ term:"x even", does:"Squares to a multiple of 4", note:"the remainder is 0" }, { term:"x odd", does:"Squares to one more", note:"the remainder is 1" }, { term:"x² + y²", does:"Adds two of those", note:"so it reaches only 0, 1 or <strong>2</strong>", color:"sage" }], steps:["2023 leaves <strong>3</strong> on division by 4, a remainder the left side can never occupy.", "No pair of integers can land on it, and no pair ever has to be searched."] } },
    { type:"mcq", q:"Euclid's argument that the primes never run out works by:", options:["assuming a complete finite list of primes, multiplying it out and adding 1, then finding a prime factor the list missed", "showing that the product of all primes up to p, plus 1, is itself always another prime", "producing a formula that generates the next prime from the one before it"], correct:0, point:"A proof that something never runs out only has to break every finite list, never to build the infinite thing itself.", explanation:"Each prime on the supposed list divides the product, so it leaves remainder <strong>1</strong> in the product plus one and cannot divide that. Whatever prime does divide it is therefore off the list, which breaks the list rather than the primes, and the new number need not be prime for the argument to bite, as <strong>30031</strong> being 59×509 shows.", hint:"Ask what remainder each prime on the list leaves when it is divided into the product plus one.", skill:"proof-by-contradiction", difficulty:2, viz:{ kind:"contradiction", assume:"p₁ … pₙ are ALL the primes", left:"N+1 has a prime factor", right:"it is on no list", note:"the list was supposed to be all of them" }, visual:"trophy-grid",
      why:{"producing a formula that generates the next prime from the one before it": "examples-count-as-proof"},
      how:{ steps:["Every prime on the supposed list divides the product, so it leaves remainder <strong>1</strong> in the product plus one and cannot divide that.", "Whatever prime does divide it is off the list, so what breaks is the <strong>list</strong> and not the primes."], note:{ label:"The step people add by mistake", text:"The new number need not itself be prime, as <strong>30031</strong> being 59×509 shows." } } },
    { type:"mcq", q:"The numbers 1 to 10 are written on a board. A move rubs out two of them and writes their positive difference in their place. After nine moves a single number is left, and it:", options:["is odd, whichever moves were chosen", "is 0, since the ten numbers can be paired off to cancel", "is even, because a difference of two numbers is smaller than both", "depends entirely on the order the moves were made in"], correct:0, point:"A quantity that every legal move leaves untouched settles the ending before a single move is chosen.", explanation:"Swapping a and b for their difference drops the board's total by twice the smaller of them, an even amount, so whether that total is odd or even survives every move. The board opens on 1+2+...+10=<strong>55</strong>, which is odd, so the last number standing is odd too and <strong>0</strong> is permanently out of reach, however long anyone shuffles the moves.", hint:"Make one move on paper and work out what it did to the sum of everything on the board, then ask what about that sum refused to move.", skill:"invariant-argument", difficulty:3, visual:"trophy-grid", championMove:"When a puzzle gives you free choice of moves and asks whether a target is reachable, stop playing and look for the quantity your moves cannot change. Parity is the cheapest one to test, and it decides more of these problems than every clever sequence put together.", viz:{ kind:"sequence", terms:[55, 53, 51, 47, 43, 37, 31, 23, 15, 5], highlight:[9] },
      why:{"is 0, since the ten numbers can be paired off to cancel": "possible-looking-means-possible", "depends entirely on the order the moves were made in": "left-free-means-undetermined"},
      how:{ steps:["Replacing a and b by their difference drops the board's total by twice the smaller of them, which is an <strong>even</strong> amount.", "Whether that total is odd or even therefore survives every move anyone makes.", "The board opens on 1+2+...+10=<strong>55</strong>, which is odd, so the last number standing is odd and <strong>0</strong> is out of reach for good."] } },
    { type:"mcq", q:"Among any six people, three are always either mutual friends or mutual strangers. Which step gets that proof started?", options:["Fix one person: of the other five, at least three share the same relation to them", "Show that every person has at least three friends among the other five", "Note that six people make fifteen pairs, an odd count, so one relation is in the majority", "Work through all 32768 ways of labelling those fifteen pairs"], correct:0, point:"Fixing one object first is what turns a claim about everybody into a count small enough to force.", explanation:"One person holds <strong>five</strong> relations to be shared between two labels, so one label takes at least three of them, and that is the whole pigeonhole step. Among those three, any pair sharing that label closes a triangle with the fixed person, and if no pair does then the three are tied to each other the other way, so a <strong>uniform triangle</strong> appears on either branch.", hint:"Stop trying to control all six at once, fix one person and sort the other five by how they relate to that one.", skill:"pigeonhole-principle", difficulty:3, visual:"trophy-grid", viz:{ kind:"dots", n:6, chosen:[0], label:"fix one of six" },
      why:{"Show that every person has at least three friends among the other five": "pigeonhole-is-about-even-spread", "Work through all 32768 ways of labelling those fifteen pairs": "examples-count-as-proof"},
      how:{ steps:["One person holds <strong>five</strong> relations to be shared between two labels, so one label takes at least three of them.", "Among those three, any pair carrying that same label closes a <strong>triangle</strong> with the fixed person.", "If no pair does, the three are tied to one another the other way instead, so a uniform triangle turns up on either branch."] } },
    { type:"mcq", q:"For all real a, b, c the quantity a²+b²+c² is at least ab+bc+ca. What forces this?", options:["Doubling both sides turns the gap into (a−b)²+(b−c)²+(c−a)², which no real numbers can make negative", "It holds only for positive a, b, c, where AM-GM applies to each product", "It holds only when a, b, and c are all different from one another", "Nothing forces it, though every triple anybody tries happens to obey it"], correct:0, point:"An inequality is proved by rewriting its gap as something that cannot be negative, not by testing numbers until confidence sets in.", explanation:"Twice the gap is a²−2ab+b² plus the two matching pieces in b, c and c, a, so it is <strong>(a−b)²+(b−c)²+(c−a)²</strong> exactly. A square is never negative, so the gap never is either, and it reaches <strong>0</strong> only when all three differences vanish, which is why equality means a, b and c are equal rather than positive or distinct.", hint:"Multiply both sides by 2 and move everything to one side, then look at what the six terms group into.", skill:"algebraic-manipulation", difficulty:2, visual:"trophy-grid", viz:{ kind:"plot", f:x=>x*x-2*x+1, xmin:-1, xmax:3, marks:[{ x:1, y:0, label:"a=b=c" }] },
      why:{"It holds only for positive a, b, c, where AM-GM applies to each product": "the-tool-needs-special-numbers", "It holds only when a, b, and c are all different from one another": "equality-case-is-an-accident", "Nothing forces it, though every triple anybody tries happens to obey it": "examples-count-as-proof"},
      how:{ steps:["Doubling the gap turns it into a²−2ab+b² plus the matching pieces in b, c and in c, a.", "Each of those three is a square, and a square is never <strong>negative</strong>, so the gap cannot be either."], formula:"2(a²+b²+c² − ab − bc − ca) = (a−b)² + (b−c)² + (c−a)²", caption:"The rewriting that settles the inequality for every real triple at once.", note:{ label:"What equality means", text:"The gap reaches <strong>0</strong> only when all three differences vanish, so a, b and c are equal, not merely positive or distinct." } } },
    { type:"mcq", q:"A bag holds 10 red, 10 blue and 10 green counters, drawn one at a time in the dark. How many draws guarantee four counters of one colour?", options:["10", "4", "12", "13"], correct:0, point:"Certainty is decided by the unluckiest run the rules still allow, never by what is likely to happen.", explanation:"The longest run that dodges the target carries three of each colour, which is <strong>9</strong> counters, and nothing in the bag prevents it. Draw number <strong>10</strong> has only three colours available and each already stands at three, so it has to lift one of them to four, while any smaller number leaves that dodging run intact.", hint:"Ask how many counters you could be holding while still having no colour four times over.", skill:"pigeonhole-principle", difficulty:2, visual:"trophy-grid", championMove:"Read the word guarantee as a demand for the worst case. Build the unluckiest run the rules permit, count it, add one, and the answer falls out with no probability anywhere in the working.", viz:{ kind:"sequence", terms:[3, 3, 4], highlight:[2] },
      why:{"12": "pigeonhole-is-about-even-spread", "13": "pigeonhole-is-about-even-spread"},
      how:{ steps:["The longest run that dodges the target carries three of each colour, which is <strong>9</strong> counters, and nothing in the bag prevents it.", "Draw number <strong>10</strong> has only three colours to choose from, and each of them already stands at three.", "It therefore has to lift one of them to <strong>four</strong>, while any smaller number of draws leaves the dodging run intact."] } },
  ],
}

// Cross-Training builds a shuffled question pool spanning ANY set of
// modules (one chapter, a whole discipline, several disciplines at once).
// Each question is tagged with the module it came from (`mod`) so that,
// once the session ends, XP and the module's own completion figure are
// credited back to the exact chapter each question belongs to: a mixed
// session still updates per-chapter progress correctly, it just updates
// several chapters instead of one. Exported so Home.jsx can build a pool
// without knowing how PRACTICE_QUESTIONS is shaped.
//
// skillChapters.js maps every skill tag above to the chapter it is asked
// in, and the skills page groups its figure by that map. The map is
// derived from PRACTICE_QUESTIONS, so it can only fall out of date when a
// question is added here and the map is not regenerated. The check below
// prints that in dev instead of quietly producing a skill with no chapter.
if (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.DEV) {
  const orphans = []
  for (const k of Object.keys(PRACTICE_QUESTIONS)) {
    for (const q of PRACTICE_QUESTIONS[k]) {
      if (q.skill && SKILL_CHAPTER[q.skill] === undefined && !orphans.includes(q.skill)) {
        orphans.push(q.skill)
      }
    }
  }
  if (orphans.length) {
    console.warn("[skillChapters] skill tags with no chapter, regenerate the map:", orphans)
  }
}

// ── A session assembled from the belief model ────────────────────────────────
// `getQuestionsForModules` builds a session out of chapters. This builds
// one out of sentences: given the beliefs that are due, in order, it
// returns the questions that actually put those traps on the table,
// hardest first within each belief so that getting past one means
// something.
//
// Two questions per belief at most, so a six-question run covers three
// separate ideas rather than hammering one. When the beliefs do not fill
// the run, the rest comes from the ordinary weakness-biased pool, because
// a session that stops at four questions feels broken even when it is
// finished.
export function getCaseQuestions(beliefIds = [], { n = 6, skills = [] } = {}) {
  const picked = []
  const seen = new Set()
  for (const id of beliefIds) {
    if (picked.length >= n) break
    // The two hardest UNSEEN, not the two hardest and then a filter.
    // Beliefs come due in same-skill pairs, and those pairs are offered by
    // the same two questions, so taking the top two and discarding the
    // duplicates leaves the second belief of every pair with nothing and
    // pads the run instead.
    const trap = getTrapQuestions(id).filter(q => !seen.has(q.q)).slice(0, 2)
    for (const q of trap) {
      if (picked.length >= n) break
      seen.add(q.q)
      picked.push(q)
    }
  }
  // After the beliefs, the skills that have gone quiet. A rating that has
  // drifted down from its own best is not the same complaint as a rating
  // that was always low, and it is the one a reader can do something about
  // in six questions.
  if (picked.length < n && skills.length) {
    const rusty = []
    for (const k of Object.keys(PRACTICE_QUESTIONS)) {
      for (const q of PRACTICE_QUESTIONS[k]) {
        if (!q.skill || !skills.includes(q.skill)) continue
        if (seen.has(q.q)) continue
        rusty.push({ ...q, mod: Number(k) })
      }
    }
    rusty.sort((a, b) => skills.indexOf(a.skill) - skills.indexOf(b.skill))
    // And then through the adaptive picker, like the generic branch below.
    // Without it two runs in a row serve the same padding in the same
    // order, which is the one thing the question-memory work is there to
    // stop.
    try { rusty.splice(0, rusty.length, ...pickAdaptivePool(rusty, rusty.length)) } catch (e) { /* keep the plain order */ }
    for (const q of rusty) {
      if (picked.length >= n) break
      if (seen.has(q.q)) continue
      seen.add(q.q)
      picked.push(q)
    }
  }
  if (picked.length < n) {
    const all = []
    for (const k of Object.keys(PRACTICE_QUESTIONS)) {
      for (const q of PRACTICE_QUESTIONS[k]) if (!seen.has(q.q)) all.push({ ...q, mod: Number(k) })
    }
    let filler = all
    try { filler = pickAdaptivePool(all, all.length) } catch (e) { filler = all }
    for (const q of filler) {
      if (picked.length >= n) break
      if (seen.has(q.q)) continue
      seen.add(q.q)
      picked.push(q)
    }
  }
  // Shuffled, so the belief questions are not all at the front and the run
  // does not read as a list of problems followed by padding.
  for (let i = picked.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[picked[i], picked[j]] = [picked[j], picked[i]]
  }
  return picked
}

// ── The drill that asks a learner to read a mistake ──────────────────────────
// Every other item in this project asks the learner to produce an answer.
// This one hands them somebody else's wrong answer and asks which belief
// produced it, which is a different act: the wrong idea has to be held at
// arm's length and named, rather than avoided.
//
// It costs no new content. The bank already maps 620 wrong options to the
// named beliefs behind them; this reads that map and turns one row of it
// into a question. The decoys are drawn from the same skill first and the
// same chapter second, so the choice is between beliefs that could
// plausibly have produced the same wrong answer rather than between one
// plausible sentence and two absurd ones.
//
// `prefer` is the set of beliefs the learner currently holds. Rows for
// those beliefs win the draw, because seeing your own mistake named and
// made by somebody else is the cheapest way to start seeing it from
// outside.
export function getDiagnosisItem({ prefer = [], exclude = [] } = {}) {
  const rows = []
  for (const n of Object.keys(PRACTICE_QUESTIONS)) {
    for (const q of PRACTICE_QUESTIONS[n]) {
      if (!q.why) continue
      for (const opt of Object.keys(q.why)) {
        const id = q.why[opt]
        if (!MISCONCEPTIONS[id]) continue
        if (exclude.includes(`${q.q}::${opt}`)) continue
        rows.push({ q, mod: Number(n), wrong: opt, id })
      }
    }
  }
  if (!rows.length) return null
  const wanted = prefer.length ? rows.filter(r => prefer.includes(r.id)) : []
  const pool = wanted.length ? wanted : rows
  const row = pool[Math.floor(Math.random() * pool.length)]

  const mine = MISCONCEPTIONS[row.id]
  const others = Object.keys(MISCONCEPTIONS).filter(k => k !== row.id)
  const sameSkill = others.filter(k => MISCONCEPTIONS[k].skill === mine.skill)
  const sameChapter = others.filter(k =>
    MISCONCEPTIONS[k].fix && mine.fix && MISCONCEPTIONS[k].fix.mod === mine.fix.mod)
  // Two things would make this answerable without reading anything. Decoys
  // taken in catalogue order mean the same belief always arrives with the
  // same two companions; and decoys never drawn from the reader's own open
  // list, while the answer always is, let anybody who has read the belief
  // map pick the sentence they recognise as theirs and score full marks.
  // So the ladder is shuffled and the held beliefs are offered as decoys
  // too.
  const shuffle = arr => {
    const a = [...arr]
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  const heldDecoys = shuffle(others.filter(k => prefer.includes(k)))
  const ladder = [...shuffle(sameSkill), ...heldDecoys, ...shuffle(sameChapter), ...shuffle(others)]
  const decoys = []
  for (const k of ladder) {
    if (decoys.length >= 2) break
    if (decoys.includes(k)) continue
    decoys.push(k)
  }
  const choices = [row.id, ...decoys]
  // The answer must not always sit in the same slot.
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[choices[i], choices[j]] = [choices[j], choices[i]]
  }
  return {
    key: `${row.q.q}::${row.wrong}`,
    question: row.q.q,
    mod: row.mod,
    wrong: row.wrong,
    correctAnswer: row.q.options[row.q.correct],
    id: row.id,
    choices,
    // The question's own figure travelled no further than this function, so
    // the drill was asking the reader to judge an answer to a question it was
    // showing them half of. Every other place in the app that puts a question
    // on screen draws its picture; this one could not, because the picture was
    // not in what it was handed.
    visual: row.q.visual || null,
    viz: row.q.viz || null,
    skill: row.q.skill || null,
  }
}

// ── The questions that can settle an argument ────────────────────────────────
// Every wrong option in this bank is mapped to a named belief through
// `why`. That map is read forwards at grading time: this option was
// picked, so this belief is held. This reads it backwards. Given a belief,
// it returns which questions in the entire project put that exact trap on
// the table.
//
// `trapOptions` is a list, because dozens of questions offer the same
// belief through two or three different options and keeping only the first
// makes a learner who picked one of the others look like they missed for
// some unrelated reason. `exclude` exists because the head of this list is
// usually the question that just caught them: handing that back as the
// settling question lets somebody close a belief from ten seconds of
// memory, which is the one thing the dispute is written not to allow.
export function getTrapQuestions(misId, { exclude = [] } = {}) {
  if (!misId) return []
  const skip = new Set(exclude.filter(Boolean))
  const out = []
  for (const n of Object.keys(PRACTICE_QUESTIONS)) {
    for (const q of PRACTICE_QUESTIONS[n]) {
      if (!q.why) continue
      const traps = Object.keys(q.why).filter(opt => q.why[opt] === misId)
      if (!traps.length) continue
      if (skip.has(q.q)) continue
      out.push({ ...q, mod: Number(n), trapOptions: traps, trapOption: traps[0] })
    }
  }
  // Hardest first, and among equals the one offering the most traps, since a
  // question that can catch several beliefs at once is the sterner test.
  out.sort((a, b) =>
    (b.difficulty || 1) - (a.difficulty || 1) ||
    Object.keys(b.why).length - Object.keys(a.why).length)
  return out
}

export function getQuestionsForModules(moduleNumbers) {
  const pool = []
  for (const n of moduleNumbers) {
    for (const q of (PRACTICE_QUESTIONS[n] || [])) pool.push({ ...q, mod: n })
  }
  // Weakness-biased selection instead of a pure shuffle, on the same
  // grounds as getDefaultQuestions below: a Cross-Training session should
  // still lean toward whatever the student is weakest at, across every
  // chapter it spans. It keeps the SAME total count a plain shuffle
  // returns (pool.length in, pool.length out), and Home.jsx only checks
  // the returned array's length before starting a session, so this can
  // never make that check see fewer questions. The result is deliberately
  // NOT difficulty-sorted: PracticeSession picks live, question by
  // question, based on how the session is actually going. Falls back to a
  // plain shuffle if the adaptive engine throws, so Cross-Training can
  // never fail to start.
  try {
    return pickAdaptivePool(pool, pool.length)
  } catch (e) {
    console.warn("Adaptive pool selection failed, using plain shuffle:", e)
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]]
    }
    return pool
  }
}

// Default questions for modules without specific ones
function getDefaultQuestions(n) {
  const pool = PRACTICE_QUESTIONS[n] || [
    { type:"mcq", q:`This is a practice question for chapter ${n}.`,
      options:["Option A","Option B","Option C"], correct:0,
      explanation:"Practice questions for this chapter are being added." },
  ]
  // Weakness-biased pool, NOT pre-sorted easy to hard. A fixed ramp would
  // decide difficulty once, before the session even starts.
  // PracticeSession picks live, question by question, moving difficulty up
  // on a correct streak and back down on a miss (see pickAdaptivePool in
  // useSkillRating.js). Falls back to the original order if the adaptive
  // engine throws, so a module can never fail to open because of it.
  try {
    return pickAdaptivePool(pool, pool.length)
  } catch (e) {
    console.warn("Adaptive question selection failed, using default order:", e)
    return pool
  }
}

const MODULE_NAMES = {
  1:"Quadratic Equations",2:"Quadratic Inequalities",3:"Systems of Equations",
  4:"Polynomials",5:"Function Analysis",6:"Sequences",7:"Limits",8:"Trigonometry",
  9:"Analytic Geometry 2D",10:"Logarithms & Exp",11:"Combinatorics",12:"Probability",
  13:"Complex Numbers",14:"Euclidean Geometry",15:"Number Theory",16:"Financial Math",
  17:"Parametric Equations",18:"Analytic Geometry 3D",19:"Mathematical Proofs",
  20:"Olympic Mathematics",21:"Derivatives",22:"Integrals",
}


// ── ChapterLoading ───────────────────────────────────────────────────────────
// What fills the gap while a chapter chunk arrives. The three dots are the
// mark's own geometry (KausMark.jsx) and they warm up in the mark's own
// order: the premise first, the two consequences after it. A fixed
// min-height keeps the page from jumping when the real slide lands on top
// of it.
function ChapterLoading({ darkMode }) {
  const ink2 = darkMode ? "#a8a29a" : "#4a4540"
  const warm = darkMode ? "#d4703a" : "#c8602a"
  const DOTS = [[13, 4.6], [4.6, 18.4], [21.4, 18.4]]
  return (
    <div role="status" aria-live="polite"
         style={{ minHeight:"58vh", display:"flex", flexDirection:"column",
                  alignItems:"center", justifyContent:"center", gap:"1.2rem" }}>
      <style>{`@keyframes kausDot { 0%,72%,100% { opacity:0.22 } 34% { opacity:1 } }
        @media (prefers-reduced-motion: reduce) {
          .kausDot { animation: none !important; opacity: 0.6 !important }
        }`}</style>
      <svg viewBox="0 0 26 23" width="58" height="51" aria-hidden="true">
        {DOTS.map(([cx, cy], i) => (
          <circle key={i} cx={cx} cy={cy} r={3.5} fill={warm} className="kausDot"
                  style={{ animation:`kausDot 1.3s ease-in-out ${i * 0.17}s infinite` }} />
        ))}
      </svg>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.76rem", color:ink2,
                    letterSpacing:"0.1em", textTransform:"uppercase", opacity:0.8 }}>
        opening the chapter
      </div>
    </div>
  )
}

// `openAt` is how the misconceptions page acts rather than only reports: it
// opens this chapter in Learn at the exact slide that takes a belief apart,
// skipping both the Learn/Practice intro and the resume prompt, because a
// reader arriving that way was sent rather than asked to choose.
export default function Module({ n, darkMode, setDarkMode, goHome, openAt = null }) {
  const stats = getModuleStats(n)
  const hasSeenIntro = !!stats.introSeen
  // `mode` never starts at "intro": a chapter puts one screen in front of
  // its content, not two asking the same question. The generic prompt
  // ("Choose where to start") carried no chapter, no subject, nothing that
  // could only be said about the thing just clicked, while the chapter's
  // own opening screen carries its equation, its applications and the strip
  // that knows who is arriving. IntroScreen and `hasSeenIntro` below are
  // left in place but are no longer reached.
  const [mode, setMode] = useState(openAt != null ? "learn" : "learn")
  const [practiceCompletedOnce, setPracticeCompletedOnce] = useState(!!stats.practiceTotalQ)
  const [forceRetry, setForceRetry] = useState(false)
  // The resume prompt stays undecided until a choice is made, then stays
  // decided for the rest of this visit, so switching between the Learn and
  // Practice tabs does not re-prompt every time.
  const savedPosition = useMemo(() => getLearnPosition(n), [n])
  const [resumeDecision, setResumeDecision] = useState(openAt != null ? "sent" : null)

  const ink  = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"
  const warm = darkMode ? "#d4703a" : "#c8602a"
  const sage = darkMode ? "#4a8070" : "#2d5a4e"
  const card = darkMode ? "#1a1714" : "#ffffff"

  useEffect(() => {
    markModuleVisited(n)
  }, [n])

  function leaveIntro(nextMode) {
    markIntroSeen(n)
    setMode(nextMode)
  }

  const ModuleComponent = MODULE_MAP[n]
  // Memoized so the adaptive (weakness-biased) ordering is computed once
  // per module visit, not re-shuffled on every re-render.
  const questions = useMemo(() => getDefaultQuestions(n), [n])
  const bestPct = stats.practiceTotalQ
    ? Math.round((stats.practiceScore / stats.practiceTotalQ) * 100)
    : null

  function handlePracticeDone() {
    setPracticeCompletedOnce(true)
    setMode("learn")
  }

  // The column is 900, not the 720 that suits a slide of mostly text. A
  // practice question is a diagram, a question and three option tiles, and
  // at 720 on a 1366 screen the whole surface is a narrow strip with three
  // hundred pixels of empty cream either side.
  return (
    <div style={{ maxWidth: 900, margin: "0 auto", padding: "1.5rem 1.2rem 4rem" }}>

      {/* Top bar */}
      {/* Both halves of this row wrap, and the title is allowed to break.
          As a rigid flex with no wrapping, on a 390px phone the chapter
          title pushes the Learn/Practice pills 53px past the right edge of
          the viewport and the whole page scrolls sideways, in every
          chapter. */}
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center",
                    marginBottom:"1.5rem", flexWrap:"wrap", gap:"0.7rem" }}>
        <div style={{ display:"flex", alignItems:"center", gap:"1rem", flexWrap:"wrap",
                      minWidth:0, flex:"1 1 auto" }}>
          {/* Named rather than a bare "Back": a second, different back
              button lives inside the module's own slide navigation just
              below this bar, and the two read as identical. This one exits
              the chapter entirely, back to the chapter grid, so it says so;
              the in-slide one only steps back one slide and is labelled
              "Previous". The tinted sage pill keeps it visually distinct
              from that warm-toned one: same pill language, different
              accent, matching each button's job. */}
          <BackPill onClick={goHome} hue={warm} dark={darkMode} style={{ minHeight:44 }}>
            Chapters
          </BackPill>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.65rem", fontWeight:700, color:ink,
                        lineHeight:1.15, minWidth:0, overflowWrap:"break-word" }}>
            {MODULE_NAMES[n] || `Chapter ${n}`}
          </div>
        </div>
        {mode !== "intro" && (
          <div style={{ display:"flex", gap:"0.5rem", alignItems:"center" }}>
            {["learn","practice"].map(m => (
              <button key={m} onClick={() => setMode(m)}
                style={{
                  background: mode===m ? warm : "none",
                  border: `1px solid ${mode===m ? warm : bdr}`,
                  borderRadius:6, padding:"0.35rem 0.9rem",
                  color: mode===m ? "#fff" : ink2,
                  fontSize:"0.78rem", fontFamily:"'DM Mono',monospace",
                  letterSpacing:"0.1em", textTransform:"uppercase",
                  transition:"all 0.15s", cursor:"pointer",
                  display:"flex", alignItems:"center", gap:"0.4rem",
                }}>
                {m === "learn" ? "📖 Learn" : "✏️ Practice"}
                {m === "practice" && practiceCompletedOnce && (
                  <span style={{ fontSize:"0.7rem" }}>✓</span>
                )}
              </button>
            ))}
            {/* No dark-mode toggle: the app stays in its light theme inside
                chapters. The `darkMode`/`setDarkMode` plumbing is left
                untouched everywhere else, and is harmless because nothing
                here calls setDarkMode(true), so every `darkMode ? X : Y`
                conditional across the 22 module files can stay as it
                is. */}
          </div>
        )}
      </div>

      <div style={{ height:1, background:`linear-gradient(90deg, transparent, ${bdr}, transparent)`, marginBottom:"1.5rem" }}/>

      <AnimatePresence mode="wait">
        <motion.div key={mode}
          initial={{ opacity:0, y:12 }} animate={{ opacity:1, y:0 }}
          exit={{ opacity:0 }} transition={{ duration:0.2 }}>

          {mode === "intro" ? (
            <IntroScreen
              darkMode={darkMode}
              moduleName={MODULE_NAMES[n] || `Chapter ${n}`}
              onStartLearn={() => leaveIntro("learn")}
              onStartPractice={() => leaveIntro("practice")}
            />
          ) : mode === "practice" ? (
            practiceCompletedOnce && !forceRetry ? (
              <PracticeAlreadyDone
                darkMode={darkMode}
                pct={bestPct}
                attempts={stats.practiceAttempts || 1}
                onRetry={() => setForceRetry(true)}
                onBackToLearn={() => setMode("learn")}
              />
            ) : (
              <PracticeSession
                questions={questions}
                moduleN={n}
                dark={darkMode}
                onDone={() => { setForceRetry(false); handlePracticeDone() }}
              />
            )
          ) : ModuleComponent ? (
            savedPosition && resumeDecision === null ? (
              <ResumePrompt
                darkMode={darkMode}
                moduleName={MODULE_NAMES[n] || `Chapter ${n}`}
                slide={savedPosition.slide}
                total={savedPosition.total}
                onResume={() => setResumeDecision("resume")}
                onRestart={() => setResumeDecision("restart")}
              />
            ) : (
              <Suspense fallback={<ChapterLoading darkMode={darkMode} />}>
              <ModuleComponent mode="learn" darkMode={darkMode}
                sent={openAt != null}
                startSlide={openAt != null ? openAt : (resumeDecision === "resume" ? savedPosition.slide : 0)}
                onSlideChange={(idx, total) => { if (openAt == null) saveLearnPosition(n, idx, total) }}
                onComplete={() => { markLearnCompleted(n) }}
                onGoToPractice={() => setMode("practice")} />
              </Suspense>
            )
          ) : (
            <ComingSoon n={n} darkMode={darkMode} />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

// ── Intro screen, explains Learn vs Practice ─────────────────────────
function IntroScreen({ darkMode, moduleName, onStartLearn, onStartPractice }) {
  const ink  = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"
  const warm = darkMode ? "#d4703a" : "#c8602a"
  const sage = darkMode ? "#4a8070" : "#2d5a4e"
  const card = darkMode ? "#1a1714" : "#ffffff"

  return (
    <div style={{ maxWidth:680, margin:"2rem auto", textAlign:"center" }}>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.7rem", color:warm,
                    letterSpacing:"0.16em", textTransform:"uppercase", marginBottom:"0.8rem" }}>
        New chapter
      </div>
      <h1 style={{ fontFamily:"'Fraunces',serif", fontSize:"2.2rem", fontWeight:400,
                   color:ink, marginBottom:"0.8rem" }}>
        {moduleName}
      </h1>
      <p style={{ fontSize:"1rem", color:ink2, lineHeight:1.7, marginBottom:"2.2rem",
                  maxWidth:500, marginLeft:"auto", marginRight:"auto" }}>
        Choose where to start. Most people start with Learn, but if you already
        know this topic, jump straight into Practice.
      </p>

      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:"1.2rem" }}>
        <motion.button
          whileHover={{ y:-3, boxShadow:darkMode?"0 10px 32px rgba(0,0,0,0.5)":"0 10px 32px rgba(0,0,0,0.1)" }}
          whileTap={{ scale:0.98 }}
          onClick={onStartLearn}
          style={{ background:card, border:`1px solid ${bdr}`, borderTop:`4px solid ${warm}`,
                   borderRadius:14, padding:"1.8rem 1.5rem", textAlign:"left",
                   cursor:"pointer", fontFamily:"inherit" }}>
          <div style={{ fontSize:"1.9rem", marginBottom:"0.6rem" }}>📖</div>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.36rem", color:ink, marginBottom:"0.6rem" }}>
            Learn
          </div>
          <div style={{ fontSize:"0.96rem", color:ink2, lineHeight:1.7, marginBottom:"1.2rem" }}>
            The drill. Step-by-step explanations, worked examples, and quick checks
            along the way. This is where intuition gets built: slowly, deliberately.
          </div>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.68rem", color:warm,
                        letterSpacing:"0.08em", textTransform:"uppercase", fontWeight:700 }}>
            Start Learning →
          </div>
        </motion.button>

        <motion.button
          whileHover={{ y:-3, boxShadow:darkMode?"0 10px 32px rgba(0,0,0,0.5)":"0 10px 32px rgba(0,0,0,0.1)" }}
          whileTap={{ scale:0.98 }}
          onClick={onStartPractice}
          style={{ background:card, border:`1px solid ${bdr}`, borderTop:`4px solid ${sage}`,
                   borderRadius:14, padding:"1.8rem 1.5rem", textAlign:"left",
                   cursor:"pointer", fontFamily:"inherit" }}>
          <div style={{ fontSize:"1.9rem", marginBottom:"0.6rem" }}>✏️</div>
          <div style={{ fontFamily:"'Fraunces',serif", fontSize:"1.36rem", color:ink, marginBottom:"0.6rem" }}>
            Practice
          </div>
          <div style={{ fontSize:"0.96rem", color:ink2, lineHeight:1.7, marginBottom:"1.2rem" }}>
            The match. No hints, no theory recap: just problems, one at a time,
            with lives on the line. This is where you find out what actually stuck.
          </div>
          <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.68rem", color:sage,
                        letterSpacing:"0.08em", textTransform:"uppercase", fontWeight:700 }}>
            Start Practice →
          </div>
        </motion.button>
      </div>
    </div>
  )
}

// ── Shown instead of re-running Practice once it's already been completed ──
function PracticeAlreadyDone({ darkMode, pct, attempts, onRetry, onBackToLearn }) {
  const ink  = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"
  const warm = darkMode ? "#d4703a" : "#c8602a"
  const sage = darkMode ? "#4a8070" : "#2d5a4e"
  const card = darkMode ? "#1a1714" : "#ffffff"

  return (
    <div style={{ maxWidth:480, margin:"3rem auto", textAlign:"center" }}>
      <div style={{ fontSize:"2.4rem", marginBottom:"1rem" }}>✓</div>
      <h2 style={{ fontFamily:"'Fraunces',serif", fontSize:"1.5rem", fontWeight:400,
                   color:ink, marginBottom:"0.6rem" }}>
        Practice already completed
      </h2>
      <p style={{ fontSize:"0.9rem", color:ink2, lineHeight:1.7, marginBottom:"1.6rem" }}>
        Your best score on this chapter is <strong style={{ color:sage }}>{pct}%</strong>,
        across {attempts} {attempts===1?"attempt":"attempts"}. You don't need to repeat
        a chapter you've already cleared, but you're welcome to if you want to push
        for a better score.
      </p>
      <div style={{ display:"flex", gap:"0.8rem", justifyContent:"center" }}>
        <button onClick={onBackToLearn}
          style={{ background:"none", border:`1px solid ${bdr}`, borderRadius:10,
                   padding:"0.75rem 1.6rem", color:ink2, fontSize:"0.9rem",
                   fontFamily:"'DM Mono',monospace", cursor:"pointer" }}>
          ← Back to Learn
        </button>
        <button onClick={onRetry}
          style={{ background:warm, border:"none", borderRadius:10,
                   padding:"0.75rem 1.6rem", color:"#fff", fontSize:"0.9rem",
                   fontWeight:700, cursor:"pointer" }}>
          Retry anyway
        </button>
      </div>
    </div>
  )
}

// ── Shown when re-entering Learn after leaving mid-chapter ──
function ResumePrompt({ darkMode, moduleName, slide, total, onResume, onRestart }) {
  const ink  = darkMode ? "#e8e0d4" : "#1a1814"
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"
  const warm = darkMode ? "#d4703a" : "#c8602a"
  const card = darkMode ? "#1a1714" : "#ffffff"

  return (
    <div style={{ maxWidth:480, margin:"3rem auto", textAlign:"center" }}>
      <div style={{ fontSize:"2.4rem", marginBottom:"1rem" }}>📍</div>
      <h2 style={{ fontFamily:"'Fraunces',serif", fontSize:"1.5rem", fontWeight:400,
                   color:ink, marginBottom:"0.6rem" }}>
        Welcome back
      </h2>
      <p style={{ fontSize:"0.9rem", color:ink2, lineHeight:1.7, marginBottom:"1.6rem" }}>
        You left <strong style={{ color:warm }}>{moduleName}</strong> partway through
        {total ? <> (slide <strong style={{ color:ink }}>{slide + 1}</strong> of{" "}
        <strong style={{ color:ink }}>{total}</strong>)</> : null}.
        Want to pick up where you left off?
      </p>
      <div style={{ display:"flex", gap:"0.8rem", justifyContent:"center" }}>
        <button onClick={onRestart}
          style={{ background:"none", border:`1px solid ${bdr}`, borderRadius:10,
                   padding:"0.75rem 1.6rem", color:ink2, fontSize:"0.9rem",
                   fontFamily:"'DM Mono',monospace", cursor:"pointer" }}>
          Start over
        </button>
        <button onClick={onResume}
          style={{ background:warm, border:"none", borderRadius:10,
                   padding:"0.75rem 1.6rem", color:"#fff", fontSize:"0.9rem",
                   fontWeight:700, cursor:"pointer" }}>
          Resume →
        </button>
      </div>
    </div>
  )
}

function ComingSoon({ n, darkMode }) {
  const ink2 = darkMode ? "#9e9080" : "#4a4540"
  const bdr  = darkMode ? "#2a2620" : "#ddd5c8"
  const sand = darkMode ? "#b89848" : "#a8893e"
  return (
    <div style={{ border:`1px solid ${bdr}`, borderLeft:`3px solid ${sand}`,
                  borderRadius:"0 10px 10px 0", padding:"1.5rem 2rem" }}>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:"0.56rem",
                    letterSpacing:"0.16em", textTransform:"uppercase",
                    color:sand, marginBottom:"0.5rem" }}>
        Chapter {String(n).padStart(2,"0")}
      </div>
      <div style={{ fontSize:"0.9rem", color:ink2 }}>
        Coming soon.
      </div>
    </div>
  )
}
