// chapterOut.jsx: where each chapter's one idea turns up outside the chapter.
//
// WHAT WAS HERE BEFORE, AND WHY IT WAS NOT ENOUGH.
//
// Nineteen of the twenty-two chapters opened with the same block: four
// small cards, each an emoji over two or three words. "Architecture."
// "Signal processing." "Fibonacci in nature." "Market behaviour near
// extremes." Seventy-six of them in all, and two of the words appeared
// twice because a label that short cannot help repeating.
//
// A row of nouns is a contents page for the world. It names places the
// subject is said to be useful and tells you nothing about any of them,
// so a reader skims it, learns that mathematics is used in engineering,
// and arrives at the chapter exactly as interested as before. Simone, who
// built the coach for this reason and not another:
//
//   "voglio che i concetti matematici insegnati qui siano interessantissimi
//    nell'approccio, nel vedere e approcciarsi con la matematica non come
//    tabelle, numeri o formule, ma come concetti divertenti, visibili in
//    tutto il mondo, con miliardi di possibili applicazioni della loro
//    essenza e che ti stimolino solo ad impararne di piu."
//
// So the labels are gone and what replaces them is built to do three
// things, in this order:
//
//   1. NAME THE ESSENCE. `frame` says what the chapter's single idea
//      actually is, in one sentence, with no symbol in it. Not what the
//      chapter covers: what the idea DOES.
//
//   2. SHOW IT ALIVE, THREE TIMES. Each item is one thing a reader can
//      picture, and the sentence says where the idea is hiding inside it.
//      Three, not four: a reader reads three and skims five, and the
//      third one is where the surprise goes.
//
//   3. LEAVE A DOOR OPEN. Every item is chosen so that knowing it raises
//      a question it does not answer. A dish is that shape and no other:
//      why. A hanging chain is NOT a parabola but a bridge cable is: why.
//      That gap is the only thing on this screen that can make somebody
//      want the chapter.
//
// One file for all twenty-two, for the same reason ChapterLanding is one
// file: this is a thing nobody wants to improve twenty-two times.
//
// NOTHING HERE IS DECORATION. Every claim below is one I can defend, and
// the two that are commonly overstated are written with their condition
// attached: a thrown ball is exactly a parabola only with the air left
// out, and a hanging chain is a catenary and becomes a parabola only once
// a deck is hung evenly along it. A chapter that opens by overclaiming
// has taught the reader something false before it has taught them
// anything true.
import { motion } from "framer-motion"
import { textSafe } from "./PlayCard"

const SERIF = "'Fraunces',serif"

export const OUT = {
  1: {
    pick: 1,
    lure: "the arc of anything thrown",
    frame: "Two completely different things in nature draw the same curve, and neither one knows about the other.",
    items: [
      { icon: "🏀", what: "The arc of anything thrown",
        says: "Gravity pulls down at a steady rate while the ball keeps drifting sideways. Take the air away and the arc is not nearly a parabola. It is one, exactly." },
      { icon: "📡", what: "Why a dish is not a bowl",
        says: "Point a bowl at the sky and the signal scatters. Only one curve gathers everything arriving straight on into a single point, and that is why the receiver sits exactly where it sits." },
      { icon: "🌉", what: "The cable that is not one",
        says: "A chain hanging on its own is not a parabola, whatever it looks like. Hang a road evenly from it and it becomes one, because the shape is decided by what is pulling, not by the rope." },
    ],
  },
  2: {
    pick: 0,
    lure: "every speed limit ever set",
    frame: "An equation finds the one moment things balance. Almost nothing you ever decide is about that moment.",
    items: [
      { icon: "🚦", what: "A speed limit is an inequality",
        says: "Nobody can tell you the exact speed at which a bend stops being safe. What you are given is every speed below it, which is a stretch of the line and not a point on it." },
      { icon: "🛗", what: "The plate inside every lift",
        says: "Eight persons, 630 kg. Nobody loaded that lift with exactly 630 and watched it hold. They found the weight at which it would fail, stepped well back from it, and printed the near end of a stretch." },
      { icon: "🏭", what: "Where the profit is positive",
        says: "Solve the equation and you get the two days you break even, which nobody asked for. The inequality hands you every day in between, which is the business." },
    ],
  },
  3: {
    pick: 0,
    lure: "four satellites, one position",
    frame: "One condition leaves you room to move. Pile up a few more and the room can close to a single point.",
    items: [
      { icon: "🛰️", what: "Four satellites, one position",
        says: "Your phone has no idea where it is. It knows how far it is from four satellites, and only one point on Earth is all four of those distances at once. It solves that several times a second." },
      { icon: "💊", what: "How much of each",
        says: "Two bottles at different strengths, one concentration you need and one volume you need. Two demands, two unknowns, and exactly one mixture that satisfies both. Nobody has to guess." },
      { icon: "🎮", what: "What stops you walking through a wall",
        says: "A game has to decide, before it draws the next frame, whether the path you just took crosses the wall you are leaning on. A path and a wall are two conditions, and the crossing is the pair that satisfies both." },
    ],
  },
  4: {
    pick: 0,
    lure: "the curve a designer drags",
    frame: "Add and multiply, nothing else allowed, and you can still forge almost any smooth curve closely enough to fool anyone.",
    items: [
      { icon: "🧮", what: "What a calculator really does",
        says: "A processor cannot take a sine. It can add and it can multiply, and that is all. The sine on your screen is a polynomial pretending, to more decimal places than the screen can show." },
      { icon: "🎢", what: "The curve a designer drags",
        says: "Fonts, car bodies and animation paths are short polynomial pieces joined so the joins cannot be seen. When a designer drags a handle, a coefficient is what moves." },
      { icon: "🌊", what: "One root and the rest fall out",
        says: "Guess one root and the whole polynomial comes apart in your hands, leaving a smaller one behind. Almost no other equation lets you cash in a single answer for an easier question." },
    ],
  },
  5: {
    pick: 0,
    lure: "the rule a circle cannot keep",
    frame: "One input, one answer, no exceptions. Take that rule completely seriously and most of what we call a law turns out to obey it.",
    items: [
      { icon: "🌡️", what: "A day has one temperature at a time",
        says: "At any instant the day has exactly one temperature. That is the whole reason the day has a record at all, and the reason you can ask when it peaked without listing every moment." },
      { icon: "📱", what: "The button that has to mean one thing",
        says: "Press the same button twice and get two different screens and you call it a bug, not a feature. Software took the rule straight from mathematics, because nobody can reason about code that answers differently on a Tuesday." },
      { icon: "🚫", what: "What happens when it fails",
        says: "A circle breaks the rule: stand at one horizontal position and there are two heights above you. That failure is not a technicality. It is why circles need a different kind of description entirely." },
    ],
  },
  6: {
    pick: 0,
    lure: "why a shell spirals",
    frame: "A rule fed its own last answer, over and over. The surprise waiting here is how often forever still lands on a finite number.",
    items: [
      { icon: "🐚", what: "Why a shell spirals",
        says: "Each chamber of the shell is grown onto the one before it, same shape, slightly bigger. That is a spiral already, before anybody draws one." },
      { icon: "💰", what: "What interest actually is",
        says: "This year’s balance is last year’s balance times a number. Nothing else ever happens, and everything that surprises people about money is in that one line." },
      { icon: "🎧", what: "Why an echo fades the way it does",
        says: "Each bounce hands back a fixed fraction of the sound that hit the wall, and the next bounce takes its fraction of that. Thousands of echoes arrive, they never quite stop, and the whole tail still adds up to something finite." },
    ],
  },
  7: {
    pick: 0,
    lure: "the number on the speedometer",
    frame: "What is happening right now, at an instant that has no room in it for anything to happen.",
    items: [
      { icon: "🚗", what: "The number on the speedometer",
        says: "Speed is distance over time, and at a single instant both of those are zero. The needle is not reading a ratio. It is reading what the ratio heads towards as the two shrink together." },
      { icon: "🧊", what: "When ice becomes water",
        says: "Ask for the exact instant the ice becomes water and the question comes apart in your hands. What survives is what the temperature approaches from each side, and whether those two agree." },
      { icon: "🔬", what: "Density at a point",
        says: "Density at a point is two things vanishing at once, and so are pressure and charge. None of them would exist at all if the question had to be answered the obvious way." },
    ],
  },
  8: {
    pick: 0,
    lure: "every wave you have ever seen",
    frame: "One point going round one circle. Everything that repeats, anywhere, is that point seen from the side.",
    items: [
      { icon: "🌊", what: "Every wave you have ever seen",
        says: "Shine a light on the circling point from the side and its shadow traces a wave on the wall. Sound is that shadow. So is light, and so is the current in your plug sockets." },
      { icon: "🎵", what: "Why a chord sounds like one thing",
        says: "Any repeating sound at all can be built by adding circles of different sizes turning at different speeds, and your ear takes them apart again without being asked." },
      { icon: "📐", what: "Measuring what you cannot walk",
        says: "A surveyor cannot walk across a gorge, so he measures two angles on his own side and lets the triangle do the rest. Ships and phones have been doing the same thing ever since." },
    ],
  },
  9: {
    pick: 2,
    lure: "why a screen can draw at all",
    frame: "Pin numbers to a flat page and every shape on it turns into a sentence you can calculate with.",
    items: [
      { icon: "🎯", what: "A circle in three numbers",
        says: "Two numbers for the centre and one for the radius, and those three hold every point on the circle. Is this inside stops being something you look at and becomes one subtraction." },
      { icon: "🖥️", what: "Why a screen can draw at all",
        says: "There is no shape anywhere inside a computer. There are coordinates and equations, and the picture is what happens when they are worked out fast enough to fool an eye." },
      { icon: "🛰️", what: "Orbits come in four kinds",
        says: "Slice a cone and out come four curves. Everything falling freely around something else traces one of them, and which one it traces tells you whether it is ever coming back." },
    ],
  },
  10: {
    pick: 0,
    lure: "why loudness is in decibels",
    frame: "A logarithm asks one question and refuses to ask any other: how many times was it multiplied?",
    items: [
      { icon: "🌍", what: "Why a 7 is not a little worse than a 6",
        says: "A 7 is not a little worse than a 6. Each step up the Richter scale is ten times the ground movement, because shaking does not add up, it multiplies, and one digit is hiding all of it." },
      { icon: "🔊", what: "Why volume is measured in decibels",
        says: "Your ear answers to ratios, not to differences. The quietest sound you can hear and the loudest you can stand are a million million apart, which is not a dial anybody could print." },
      { icon: "💾", what: "Why a search bar never slows down",
        says: "Halve the list, halve what is left, and a million entries are down to one in about twenty steps. Twenty is the logarithm, and it is why the search box does not slow down as the data grows." },
    ],
  },
  11: {
    pick: 0,
    lure: "the order you just shuffled",
    frame: "Counting things nobody could ever write out, and knowing the answer is exact.",
    items: [
      { icon: "🎴", what: "The order you just made",
        says: "Shuffle a deck properly and the order in your hands has almost certainly never existed before, anywhere. There are more orders of fifty-two cards than there are atoms making up the Earth." },
      { icon: "🔐", what: "Why length beats cleverness",
        says: "Add one character to a password and you do not add to the possibilities, you multiply them. That is the whole argument, and it is why a long dull password beats a short ingenious one." },
      { icon: "🍽️", what: "The seating plan that counts itself twice",
        says: "Ten guests round a table look like three and a half million seating plans. Turn the whole table one place along and nobody has a new neighbour, so most of that number is the same dinner counted again. Spotting what you have counted twice is most of the subject." },
    ],
  },
  12: {
    pick: 0,
    lure: "what a 70 per cent chance means",
    frame: "The arithmetic here is gentle and the instincts are dreadful, which is why this chapter is built to catch you out.",
    items: [
      { icon: "🏥", what: "A test that is 99 per cent accurate",
        says: "A test is 99 per cent accurate and comes back positive. If the disease is rare you are probably fine, and doctors get this wrong under exam conditions. The correction is one line." },
      { icon: "🌦️", what: "What a 70 per cent chance of rain means",
        says: "A 70 per cent chance of rain is not a claim about tomorrow. Tomorrow will rain or it will not. It is a claim about the forecaster, and it can only be checked across hundreds of tomorrows." },
      { icon: "🎰", what: "Why the house needs no luck",
        says: "Every spin of the wheel is very nearly fair, and the house never needs a single lucky night. The edge is tiny, it is the same every time, and the long run does all the work." },
    ],
  },
  13: {
    pick: 1,
    lure: "what is in your phone right now",
    frame: "Invent a number that squares to minus one, and multiplying by it turns the whole plane a quarter turn.",
    items: [
      { icon: "📡", what: "What is in your phone right now",
        says: "A radio signal has a size and a phase, which together are nothing more than a point on a plane. Treating that pair as a single number is what makes modern communication arithmetic possible." },
      { icon: "🌀", what: "The picture that never repeats",
        says: "The Mandelbrot set is one line of complex arithmetic run over and over. Zoom into its edge for the rest of your life and new structure keeps arriving, all of it out of that one line." },
      { icon: "⚡", what: "Why engineers draw circles",
        says: "An alternating current is a rotation seen edge on. Write it as a complex number and the calculus of a circuit collapses into ordinary algebra, which is why engineers took the trick and never gave it back." },
    ],
  },
  14: {
    pick: 2,
    lure: "the oldest textbook still in use",
    frame: "Five assumptions written down around 300 BC, and every other true thing about shapes has to be earned from them.",
    items: [
      { icon: "🏛️", what: "The oldest textbook still in use",
        says: "Euclid was taught almost unchanged for two thousand years, and not because the facts are useful. It is the oldest surviving demonstration that a fact can be built rather than collected." },
      { icon: "🗺️", what: "Measuring what nobody can reach",
        // "came within a few per cent" is the figure everybody repeats and it
        // cannot be earned: it depends on which stade Eratosthenes was using,
        // and the readings run from about one per cent to about fifteen. The
        // method is the part that is certain, so that is what the card claims.
        says: "Eratosthenes worked out the size of the Earth from two shadows and a ratio, and his method was sound enough that the answer is still quoted, more than two thousand years before anybody left the ground." },
      { icon: "🌐", what: "What happens if you drop one",
        says: "Drop the fifth assumption and the geometry that comes out is not broken. It is the one the universe actually runs on, and general relativity is written in it." },
    ],
  },
  15: {
    pick: 0,
    lure: "what actually keeps a secret",
    frame: "Whole numbers and nothing else. The simplest objects in mathematics are the ones still holding its hardest unanswered questions.",
    items: [
      { icon: "🔐", what: "A door that opens one way",
        says: "Two large primes multiply together in an instant. Taking the product apart again would outlast the universe, and that gap, nothing cleverer than that, is what keeps your messages yours." },
      { icon: "💳", what: "The digit that catches typos",
        says: "The last digit of your card number is calculated from the others. Mistype one and the arithmetic stops agreeing with itself, which is why a wrong number is usually caught before it goes anywhere." },
      { icon: "🌀", what: "Why sunflowers count in Fibonacci",
        says: "Seeds pack tightest when the angle between them is the hardest number in the world to approximate by a fraction. That number is the golden ratio, and that is why the spirals come out in Fibonacci." },
    ],
  },
  16: {
    pick: 0,
    lure: "why a mortgage costs more than it says",
    frame: "The same money is worth different things at different moments, and all of finance is that one sentence taken seriously.",
    items: [
      { icon: "🏠", what: "Why a mortgage costs more than it says",
        says: "The rate is quoted for a year and the interest is charged every month, so what you actually pay sits above the number on the poster. It is calculable to the penny, and almost nobody does it." },
      { icon: "🏦", what: "The number nobody quotes",
        says: "A pound in ten years is not a pound. Bringing it back to today is how every pension, insurance premium and investment is really decided, and it is the one calculation never in the advert." },
      { icon: "💳", what: "Why the early payments barely dent it",
        says: "Each payment covers the interest on what is still owed before it touches the balance. At the start the balance is at its biggest, which is why the first years move it so little." },
    ],
  },
  17: {
    pick: 1,
    lure: "how animation is really made",
    frame: "Stop drawing where the point has been and start saying where it is at each moment. Curves no rule could hold become easy.",
    items: [
      { icon: "🎢", what: "The track and the ride",
        says: "A rollercoaster loops back over itself, so no rule from horizontal position to height can describe it. Where the car is at each second can, and that is the entire difference." },
      { icon: "🚀", what: "Why a trajectory carries a clock",
        says: "Two shells can trace exactly the same arc through the air and arrive at different times. The arc is one curve, the motion is two, and only this way of writing it knows the difference." },
      { icon: "🎨", what: "How animation is actually made",
        says: "An animator fixes where something is at a few key moments and the computer fills in the rest. Because the path carries its own clock, the whole thing can be retimed later without redrawing a frame." },
    ],
  },
  18: {
    pick: 0,
    lure: "what a shadow throws away",
    frame: "Three numbers pin anything in a room. Give those triples an arithmetic of their own and space stops needing a picture.",
    items: [
      { icon: "🎮", what: "Why a game knows what you can see",
        says: "Every frame has to decide which surfaces are facing you. One multiplication of two arrows answers it, and the answer is worked out millions of times a second while you notice nothing." },
      { icon: "🔦", what: "What a shadow throws away",
        says: "A shadow is the object with one of its three numbers deleted, which is why a cup and a cone can cast exactly the same one. Getting that number back is the whole problem a camera, an X-ray and a radar each solve in its own way." },
      { icon: "🖨️", what: "What a printer is handed",
        says: "A model ready to print is a list of points and the triangles joining them. There is nothing else in the file, and everything the printer does is arithmetic on that list." },
    ],
  },
  19: {
    pick: 0,
    lure: "software that is proved, not tested",
    frame: "Every other subject gathers evidence. This is the only place where something can be settled permanently by argument alone.",
    items: [
      { icon: "💻", what: "Software that is proved, not tested",
        says: "Testing can show that a bug exists and never that none remains. Flight control code is proved for exactly the reason a bridge is calculated instead of simply being driven over and hoped for." },
      { icon: "🔐", what: "Why a cipher is trusted at all",
        says: "A cipher is not trusted because nobody has broken it yet. It is trusted because breaking it has been proved as hard as a problem nobody can do, which is a completely different kind of claim." },
      { icon: "🧩", what: "One counterexample ends it",
        says: "Euler made a conjecture in 1769 and it stood for nearly two hundred years, until a computer found the one number that killed it. Any conjecture is one counterexample from the bin." },
    ],
  },
  20: {
    pick: 1,
    // READ COLD ON THE MAP, "the move that cannot help" was the one lure of
    // the twenty-two that named an abstraction rather than a thing in the
    // world, and it reads as advice about a bad move, which is the opposite
    // of what this chapter is about: a quantity no legal move can change, so
    // a finish with a different value can never be reached. Loyd's sliding
    // tiles are the chapter's own opening fact and its door already tells
    // them, so the hook names that instead. The item below keeps its title:
    // inside the card, with its own sentence under it, it reads correctly.
    lure: "the prize nobody could claim",
    frame: "Problems with no method attached, chosen so that the way in has to be invented on the spot.",
    items: [
      { icon: "🏆", what: "What a competition really measures",
        says: "Four and a half hours for three problems. That is not a test of speed or recall, it is a measurement of how long somebody can stay in front of a thing that is not giving way." },
      { icon: "♟️", what: "The move that cannot help",
        says: "Many puzzles fall to one observation: find a quantity that every legal move leaves alone. If the finish has a different value, no sequence of moves can ever reach it, and you are done without trying any." },
      { icon: "🌍", what: "The same paper everywhere",
        says: "More than a hundred countries sit the same six problems over two days. Nothing beyond school mathematics is needed for any of them, and almost nobody in the world solves all six." },
    ],
  },
  21: {
    pick: 2,
    lure: "finding the best of anything",
    frame: "How fast something is changing at one instant, which is a question an instant has no room to answer. Newton answered it anyway.",
    items: [
      { icon: "🚗", what: "Speed, and average speed",
        says: "An average needs two moments to exist. A speedometer claims one. Making that claim mean something took two centuries, and nearly all of physics is written in what came out." },
      { icon: "🦠", what: "Why something spreads or dies out",
        says: "An epidemic is decided by a rate and not by a number. Whether new cases are rising or falling is the entire question, and that is a derivative being read off a curve." },
      { icon: "📈", what: "Finding the best of anything",
        says: "The top of a hill is the one place where the slope is zero. Every maximum profit, minimum cost and strongest shape anybody has ever designed comes from taking that seriously." },
    ],
  },
  22: {
    pick: 0,
    lure: "the dose your body actually took",
    frame: "A rate that will not sit still, and a total you still need. Adding up infinitely many infinitely small pieces sounds like nonsense, and nothing in applied mathematics is used more.",
    items: [
      { icon: "🚗", what: "What your phone does on a drive",
        says: "Your phone never measures distance. It measures speed many times a second and adds, which is exactly what an integral is before anybody writes a symbol for it." },
      { icon: "💊", what: "The dose your body actually took",
        says: "Concentration rises and falls for hours after a tablet. What matters is the area under that curve, and that single number is part of deciding whether a drug is safe to give." },
      { icon: "🌊", what: "How much water came through",
        says: "A river’s flow changes all day and never settles. The day’s volume is that whole wobble added up, which is why a dam is run with calculus and not with one reading at noon." },
    ],
  },
}

// THIS FILE IS NOT DEAD, AND IT LOOKS IT. ChapterHook below is rendered by
// nobody since the hook was taken off the chapter opening, so a scan for
// unused COMPONENTS calls the file unused and a scan for unused FILES does
// not, which is exactly the shape of mistake that deletes something that is
// still load-bearing. What is still used is the DATA: SkillsMap imports OUT
// and prints each chapter's `lure` on its tile, which is the one line on
// that page giving a reader a reason to press a chapter. Deleting this file
// takes that line off all twenty-two tiles.
//
// ── The one thing that comes out of it ──────────────────────────────
//
// WHAT THIS REPLACES, AND WHY.
//
// All three items used to be printed on the chapter's opening page, under
// the Learn and Practice doors, with a drawn motif above them and a second
// Start the chapter button at the foot. Measured at 390 on chapter one that
// block was about a thousand pixels, nearly half the opening page, and it
// came AFTER the two doors: a reader who had already been shown the way in
// was asked to read three more paragraphs standing past it. Simone:
// "hai messo tutta questa roba sotto la intro del chapter, che poi e
// inutile e brutta... trova una mini cosa che e la piu importante di questa
// e mixala con la intro sopra a learn e practice."
//
// He is right, and the fault was placement rather than writing. A hook has
// to arrive BEFORE the doors, because its whole job is to make somebody
// want to open one, and one of these lands where three are skimmed. So each
// chapter names its strongest item in `pick` and that one is set directly
// under the chapter's own sentence, as part of the intro rather than as a
// block of its own. The other two stay in the file: they are the reason the
// chosen one is the chosen one, and one of them may well be better on a
// second reading.
//
// Chosen by one test, the same for all twenty-two: which of the three can
// be understood in a breath and still leaves a question it does not answer.
// A dish is that shape and no other: why. A processor cannot take a sine:
// then what is on the screen. Your phone has no idea where it is: then how.
export function ChapterHook({ n, dark, pal, accent, style }) {
  const data = OUT[n]
  const item = data && data.items[data.pick ?? 0]
  if (!item) return null
  const acc = accent || (dark ? "#d4703a" : "#c8602a")
  const accT = textSafe(acc, dark)
  const ink2 = pal?.ink2 || (dark ? "#9e9080" : "#4a4540")
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.3 }}
      style={{ marginTop: "1.25rem", maxWidth: "35rem",
        display: "flex", gap: "0.85rem", alignItems: "flex-start", ...style }}>
      {/* A RULE, NOT A CARD. The chapter's sentence above this one sits on
          bare paper, and a bordered panel under it would read as a second
          section beginning rather than as the same voice carrying on. One
          coloured rail is enough to say these two belong together and that
          the second is the chapter's own evidence for the first. */}
      <span aria-hidden="true" style={{ flexShrink: 0, width: 3, alignSelf: "stretch",
        borderRadius: 999, background: `linear-gradient(180deg, ${acc}, ${acc}3a)` }}/>
      <div style={{ minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.55rem",
          marginBottom: "0.3rem", minWidth: 0 }}>
          <span aria-hidden="true" style={{ fontSize: "1.18rem", lineHeight: 1,
            flexShrink: 0 }}>{item.icon}</span>
          <span style={{ fontFamily: SERIF, fontSize: "clamp(1.1rem, 3.2vw, 1.18rem)",
            fontWeight: 700, color: accT, lineHeight: 1.25, letterSpacing: "-0.012em",
            minWidth: 0, overflowWrap: "anywhere" }}>
            {item.what}
          </span>
        </div>
        <div style={{ fontSize: "1.1rem", color: ink2, lineHeight: 1.62,
          overflowWrap: "anywhere" }}>
          {item.says}
        </div>
      </div>
    </motion.div>
  )
}
