import { motion } from "framer-motion"
import { chapterColor } from "./skillChapters"
import { textSafe } from "./PlayCard"

// ── A moment, before you move on ───────────────────────────────────
//
// Why this file exists.
//
// The lessons explain well. They were measured for it: active verbs, the
// reader addressed directly, the world reached for. What they almost never
// do is stop working for a second and simply admire the thing that was just
// built. A chapter can be entirely correct, entirely clear, and still read
// like a very good manual, because every sentence in it is busy.
//
// So this is the one block on a slide with no job. It does not explain,
// summarise, check or instruct. It points at what has just happened and
// says why it is worth caring about: who spent their life on it, how long
// the world waited for it, what it quietly does now. Two per chapter, both
// placed at a slide where the chapter's own big idea has just landed, so
// the admiration has something to admire.
//
// It is deliberately a shared component with its text in one table rather
// than prose dropped into twenty two module files. One voice, one shape,
// one place to read the whole set end to end and hear whether it rings.
//
// Rules it keeps, which are the rules in VOICE.md: point at the
// mathematics and never at the reader's performance; earn every claim, so
// every history or figure below is checked; and no volume. The passion is
// in what gets noticed, not in how loudly it is said.

const ASIDES = {
  1: {
    2: "Worth pausing on. You have just read the number of solutions of an equation off the height of a curve. Nobody could do that before Descartes, and now your eye does it in a second.",
    7: "This is the part that is hard to get over. One square completed once, in letters instead of numbers, and every quadratic that will ever be written is already solved. Four thousand years of separate cases collapse into one line.",
  },
  2: {
  },
  3: {
    2: "There is something quietly ruthless about this move. You do not solve for anything. You destroy one unknown, and what is left is a smaller problem than the one you were handed. Do it again and it is gone.",
    4: "Strip the x and the y away and nothing is lost, because the numbers remember where they were standing. That one observation is why a computer can solve a system in ten thousand unknowns without ever knowing what a single one of them means.",
  },
  4: {
    // THE ONE THAT USED TO SIT ON SLIDE 1 IS GONE. It said that the
    // biggest term decides what happens far out in both directions, which
    // is not an aside about that slide, it IS that slide, restated under a
    // heading that promises something worth stopping for. Simone: "non ha
    // senso mettere una scritta solo una domanda, che poi sta scritta e
    // pure inutile". An aside that repeats the lesson is the one kind this
    // file was written to avoid.
    4: "Vieta’s formulas are a small scandal. The roots are the thing you were trying to find, and their sum and their product were sitting in the coefficients the whole time, in plain sight, before you did any work at all.",
    // The second one for this chapter, which had only one. It passes the
    // test the deleted slide-1 aside failed: it does not restate the slide,
    // it says what the slide's shape is worth outside mathematics.
    8: "A processor can add and it can multiply, and that is the entire instruction set this shape needs. It is why a machine reaches for a polynomial and never for anything else: a sine, a logarithm, an exponential all arrive on your screen as a handful of multiplications and additions, built out of the family on this page.",
  },
  5: {
    // Slide 3 had one here, telling the reader to notice that they were
    // reading a rule off a picture. Simone: "e inutile." It admires the
    // reader rather than the slide, and it says nothing the reader has not
    // just done with their own eyes.
    // And slide 6 had one about asymptotes, on a slide that has no asymptote
    // on it: its subject is a hole at x = 3 and two readings closing in on
    // it. An aside that admires a different idea than the one on the screen
    // is the kind this file exists to avoid.
    //
    // THE CHAPTER WAS THEN THE ONLY ONE WITH NONE AT ALL. These two were
    // written against both of those rulings: neither admires the reader,
    // neither restates its slide, and each points at something outside the
    // screen that the slide has just earned the right to say.
    1: "A function meant a formula for most of the time anybody has used the word: something you could write with the symbols of algebra, or it did not count. Dirichlet, working on Fourier series, proposed that none of that matters. Each x is sent to exactly one y, by whatever means, and that single demand is the whole of it.",
    4: "Half the symbols in mathematics are here because somebody asked this question. A square root is the question asked of squaring, a logarithm the question asked of a power, an arcsine the question asked of a wave. None of them is a new idea: each is one machine turned round, and each exists only where exactly one x was waiting behind every y.",
  },
  6: {
    4: "Stay with how strange this is. You add for ever and you stop somewhere. Not roughly somewhere, exactly somewhere, and you can name it. Zeno built a paradox out of this and the answer arrived two thousand years late.",
    5: "This is one of the best things in mathematics. Measure a function at a single point, nothing else, only how it sits and how it bends and how that bending bends, and you can rebuild the whole of it from there. Everything it does anywhere was already written at one point.",
  },
  7: {
    1: "Zeno was not being silly. He had found a real hole in the idea of motion, and nobody could fill it for twenty-three centuries. Twenty-three centuries, for an argument about a man walking to a wall.",
    8: "Read that line again when you have the energy for it. For every margin, a distance. It is the sentence that made calculus honest: two hundred years of brilliant results, every one of them correct, none of them properly justified, and then this.",
  },
  8: {
    1: "The triangle was the wrong picture all along. Put the angle on a circle instead and the ratios stop needing a triangle at all, which is how they keep working past ninety degrees, past three sixty, for ever.",
    7: "A series written for ordinary numbers was handed an imaginary one and did not complain. That is how e to the iθ was found, and how the circle and the exponential turned out to be one object seen from two sides.",
  },
  9: {
    1: "Stop and notice what has happened here. A line, a thing with no numbers in it at all, is now an equation you can solve. Geometry and algebra had been separate subjects for two thousand years, and this is the hinge where they joined.",
    6: "One multiplication, one addition, and out comes an angle. The formula never looks at the picture and does not know what perpendicular means, and it has never once been wrong about it.",
  },
  10: {
    2: "Three lines, and multiplication became addition. Twenty years of one man’s life went into the tables that cashed that trade in, and for three centuries every ship that crossed an ocean was steered with them.",
    7: "A logarithm is what you reach for when a number is too big to look at. Earthquakes, sound, acidity, the brightness of stars: every time the range beat the page, somebody took the log and the whole scale fitted on it.",
  },
  11: {
    1: "Independent choices multiply. That is one sentence, it is the whole engine, and almost nobody is ever told it plainly: the counting that looks hard is this fact asked about something awkward.",
    9: "Pascal’s triangle and the expansion of a bracket have no business being the same object, and they are. Count the paths down the triangle and you have counted the ways of choosing, which is why those coefficients were combinations all along.",
  },
  12: {
    4: "Bayes is the mathematics of changing your mind, written down. It takes what you believed, takes what you have just seen, and hands back what you are now entitled to believe. Very little else in mathematics comes this close to a rule for living.",
    7: "Nobody ordered this. Add up enough small independent things, whatever they happen to be, heights or errors or dice, and the same curve appears every time. It does not care where it came from, and that is the strangest fact in the chapter.",
  },
  13: {
    2: "This is where the mystery drains out of it. i was not invented to be awkward. i is a quarter turn, and once multiplication is rotation, nothing in this chapter is strange any more.",
    8: "Here is the return on admitting one impossible number. Every polynomial, of every degree, with any coefficients at all, factors completely. The real numbers could never promise that. One addition, and the gaps close for ever.",
  },
  14: {
    1: "You have just built a proof with your hands. The pieces fit or they do not, and no amount of authority changes that. It is the entire claim of this subject, and it is why these results have needed no revision in twenty-three centuries.",
    6: "Watch what is not happening here. Nobody is measuring anything. The formula is not a summary of careful experiments, it is a consequence, and it was true before anybody drew the picture.",
  },
  15: {
    // THIS ONE USED TO BE ABOUT PRIMES, on a slide about remainders, and it
    // ended on a claim about the chapter. An aside that admires the slide
    // before it is an aside a reader meets thinking "why is this here".
    1: "Nobody found the divisibility tests. They fell out. Ask what ten is worth on a clock of size m and the test writes itself, which is why a rule you were handed at eight turns out to be a theorem you can derive in a minute.",
    4: "There is a real pleasure in this one. You never list the divisors. You count the choices, and the answer falls out of the exponents, because factoring once makes the structure of the number simply visible.",
  },
  16: {
    3: "Luca Pacioli wrote this rule down in 1494, two centuries before anybody had calculus to justify it with. A shortcut that crude has no right to be that close, and five hundred years later nobody has needed a better one in their head.",
    6: "This is the one that costs people money. Up forty-nine per cent and then down twenty-nine is not break even, the arithmetic says so plainly, and the feeling says otherwise. The arithmetic is right.",
  },
  17: {
    1: "Adding a letter made the problem easier, which almost never happens. A curve that no equation in x and y could hold becomes two simple ones, because you stopped asking where the point is and started asking when it is there.",
    4: "Every one of these came from somebody asking a physical question and getting a curve back. The cycloid caused so many arguments it was nicknamed the Helen of geometers, and it is nothing but a point on a rolling wheel.",
  },
  18: {
    3: "Two lists of numbers, multiplied and added, and out comes the angle between two directions in space. No picture was consulted. This is the arithmetic running behind every lit surface you have ever seen on a screen.",
    4: "This is the one operation that knows which way is up, and the only one with no room to exist in two dimensions. The sign it carries is why screws, magnetism and torque all turn the same way by convention, and why swapping the two inputs turns the answer round.",
  },
  19: {
    4: "Proof by contradiction is the boldest move in the subject. You assume the thing you mean to deny, you follow it honestly, and you let it destroy itself. Euclid showed the primes never run out this way, in about four lines.",
    7: "This is where the subject turned round and looked at itself. Gödel showed that any consistent system strong enough to do arithmetic must leave some truths unproved. Not unproved so far. Unprovable, and he proved it.",
  },
  20: {
    1: "Sorting that problem took no arithmetic at all. The nouns did it: powers of two, a 7, the word multiple. A claim tells you which country it is from before it tells you anything about how hard it will be, and reading it that way is free.",
    6: "Worth sitting with. The answer is known to lie inside a narrow range and nobody has closed the gap, after decades of trying. A question a child can understand, and the best minds alive cannot finish it.",
  },
  21: {
    1: "You have just made a new function out of an old one by reading its steepness. For two thousand years nobody could say what speed meant at a single instant, and this picture is the answer to that.",
    3: "Every maximum and minimum in the world sits where the slope is zero, and that is a shockingly cheap thing to go looking for. The best shape, the cheapest route, the strongest beam: all of them are one derivative set to nothing.",
  },
  22: {
    1: "Letting an area come out negative sounds like a mistake, and it is the thing that makes the integral useful. Below the axis counts against, and suddenly one formula handles displacement, net profit and charge with no cases at all.",
    2: "This is the theorem the whole of calculus points at. Areas and slopes were two unrelated problems, studied apart for centuries, and they are each other backwards. Nobody saw it coming, and it still looks like luck.",
  },
}

export function hasAside(n, i) {
  return Boolean(ASIDES[n]?.[i])
}

// `n` is the chapter number, `i` the slide index, both of which every module
// already has in scope at the point where it renders a slide. Renders
// nothing at all where there is no aside for that pair, which is most
// slides on purpose: twice a chapter is a moment, every slide is wallpaper.
// THE BLOCK IS OFF. Simone, 2026-11-18, on two of these in the Inequalities
// chapter: "e orrenda, voglio che tu tolga tutte quelle simili". The ruling
// is about the FORM, a bordered interruption that stops the chapter to
// admire itself, and he asked for the content worth keeping to come back
// inside the slide, written as part of the argument rather than as a plaque
// beside it.
//
// So the table below stays exactly where it is, and nothing renders. Each
// entry is moved into its own chapter's prose as that chapter is revised,
// and deleted from here when it lands. What is left in this table is the
// backlog, not a feature: when it is empty, this file goes.
//
// The two Simone named are already gone from it: both reread their own
// slide, which is the one kind this file was written to avoid in the first
// place.
const SHOW_ASIDES = false

export default function SlideAside({ n, i, dark = false, accent }) {
  const text = SHOW_ASIDES ? ASIDES[n]?.[i] : null
  if (!text) return null
  const warm = accent || chapterColor(n) || (dark ? "#d4703a" : "#c8602a")
  const warmT = textSafe(warm, dark)
  const ink = dark ? "#e8e0d4" : "#1a1814"
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.25 }}
      style={{
        marginTop: "2rem",
        paddingTop: "1.3rem",
        borderTop: `1px solid ${warm}24`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: "0.6rem" }}>
        <span style={{ width: 26, height: 3, borderRadius: 2, background: warm, flexShrink: 0 }} />
        <span style={{
          // 0.69rem measures 11.04px, and this project's own floor for an
          // eyebrow is 12.4. Measured on 177 slides, this one line is the
          // smallest type in the entire application and it appears on about
          // a third of the slides, which makes it the most-repeated piece of
          // text nobody can read. 0.78rem is what every other eyebrow in the
          // app is set at.
          fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.78rem)",
          letterSpacing: "0.1em", textTransform: "uppercase",
          fontWeight: 600, color: warmT,
        }}>
          a moment, before you move on
        </span>
      </div>
      <p style={{
        margin: 0, color: ink,
        fontSize: "clamp(0.97rem, 2.5vw, 1.04rem)",
        lineHeight: 1.7, letterSpacing: "-0.004em",
        maxWidth: "62ch",
      }}>
        {text}
      </p>
    </motion.div>
  )
}
