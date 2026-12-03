import { useState, useRef, useEffect } from "react"
import { motion, AnimatePresence } from "framer-motion"
import Coach, { PiSays, SpeakThis } from "./Coach"
import { saveProfile } from "./useProgress"
import { CHAPTERS, CAT_COLOR, CHAPTER_SIZE } from "./skillChapters"
import { textSafe } from "./PlayCard"
import Glyph from "./glyphs"

// The recommendation engine and its tables live in recommend.js: Home needs
// the function and not this screen. Re-exported so an existing import of
// `getRecommendation` from here still resolves.
import { getRecommendation, getSeason } from "./recommend"
import { glide } from "./pageTop"
import { L, chName, catName } from "./lang"
export { getRecommendation }

const SERIF = "'Fraunces',serif"
const MONO  = "'DM Mono',monospace"

const P = (dark) => ({
  ink:  dark ? "#e8e0d4" : "#1a1814",
  ink2: dark ? "#9e9080" : "#4a4540",
  bg:   dark ? "#0f0e0c" : "#f9f6f0",
  bg2:  dark ? "#181510" : "#f2ede4",
  bdr:  dark ? "#2a2620" : "#ddd5c8",
  card: dark ? "#1a1714" : "#ffffff",
  warm: dark ? "#d4703a" : "#c8602a",
  sage: dark ? "#4a8070" : "#2d5a4e",
  sand: dark ? "#b89848" : "#a8893e",
})

// ── THE LADDER ──────────────────────────────────────────────────────────────
// "What is your current level in mathematics?" with four labelled buckets was
// the single most replaceable thing on this screen. It asks the reader to
// describe themselves, which is the shape every language app uses, and
// self-description is the least reliable instrument there is: the confident
// over-place themselves and the anxious under-place themselves, and both
// answers arrive looking identical.
//
// A coach never asks. They watch you play once. So: six lines of real
// mathematics in ascending order, and one instruction, point at the first one
// you could not do today. It is a single tap, it is about the mathematics
// rather than about the person, and it resolves four bands out of six rungs
// instead of asking somebody to pick their own band.
//
// Each rung carries the discipline it belongs to, in that discipline's colour,
// and the instruction is a whole phrase rather than a verb on its own:
// "differentiate / x . sin x" read as two fragments stacked and Simone could
// not tell what was being asked of him.
//
// `how` is what the reader gets back the moment they say they could not do
// one. It is three lines at most, it ends on the idea rather than on the
// answer, and it exists because the alternative is telling somebody they
// cannot do a thing and then moving on, which is the exact behaviour this
// project is an argument against.
//
// The mapping leans low. Three rungs lead to the foundations spine and two to
// each band above, because the cost of the two errors is not symmetric: a
// reader placed one level too low meets a chapter they find easy and skips
// it, and a reader placed one level too high spends a week quietly lost and
// concludes, again, that the subject is not for them.
// ── THE LADDER ──────────────────────────────────────────────────────────────
// SIX RUNGS, AND IT WAS NINE. Simone, looking at the first question on his
// phone: nine are too many, bring it down. He is right twice over. A reader
// is being asked ONE thing, where it stops being easy, and nine rows is a
// page to read before a single tap; and the nine were not nine answers
// either, they were nine techniques mapping onto five levels, so three of
// them changed nothing at all about what the season comes out as. What is
// left is one rung per level, each the most recognisable question at its
// height: a linear equation, a factorisation, the three values everybody is
// made to memorise, a logarithm, a derivative, and a proof.
// Gone, and why: "40% of 85", which placed the same as the linear equation;
// the limit, which placed with the derivative and is the same chapter; and
// the integral, because a reader who cannot integrate by parts and can
// differentiate a product stops at the derivative anyway.
// THE WORDS OF THE THREE QUESTIONS, IN THE READER'S LANGUAGE.
// Rebuilt at the top of every render of Onboarding (see buildTexts below),
// so pressing the language switch redraws the questions in Italian without
// any of the components underneath having to know there are two languages.
// The long notes that explained each of these choices (why six rungs and not
// nine, why disciplines and not weaknesses, why four reasons in four
// colours, what the reader who clears the ladder gets) are in this file's
// history from before the Italian; the Italian follows the same decisions.
let LADDER, RUNG_SAY, FIELDS, FIELD_SAY, GOALS, GOAL_SAY, TOP, GOAL_CLAUSE, QUESTIONS
// index = the first rung the reader could NOT do. "all" = they cleared it.
const RUNG_LEVEL = ["arithmetic", "algebra", "algebra", "precalculus",
                    "calculus", "calculus"]

function buildTexts() {
LADDER = [
  { ask: L("solve for x", "risolvi in x"), expr: "3x − 7 = 11", cat: "Algebra", name: L("the linear equation", "l'equazione lineare"),
    steps: [{ do: L("Add 7 to both sides", "Aggiungi 7 a entrambi i lati"), get: "3x = 18" },
            { do: L("Divide both sides by 3", "Dividi entrambi i lati per 3"), get: "x = 6" }],
    idea: L("An equation is a balance. Anything you do to one side you do to the other, and that single rule is the whole of it.",
            "Un'equazione è una bilancia. Quello che fai a un lato lo fai anche all'altro, e quella regola è tutto.") },

  { ask: L("factorise", "scomponi"), expr: "x² − 5x + 6", cat: "Algebra", name: L("the factorisation", "la scomposizione"),
    steps: [{ do: L("Find two numbers that multiply to 6 and add to −5", "Trova due numeri che moltiplicati danno 6 e sommati danno −5"), get: L("−2 and −3", "−2 e −3") },
            { do: L("Put them into the brackets", "Mettili nelle parentesi"), get: "(x − 2)(x − 3)" }],
    idea: L("Factoring is the expression read backwards. You are asking what was multiplied out in order to produce it.",
            "Scomporre è leggere l'espressione al contrario. Ti chiedi cosa è stato moltiplicato per ottenerla.") },

  { ask: L("give all three values", "dai tutti e tre i valori"), expr: "sin 30°,  cos 60°,  tan 45°", cat: "Geometry",
    name: L("the three trigonometric values", "i tre valori trigonometrici"),
    steps: [{ do: L("Cut an equilateral triangle in half: the short side is half the long one",
                    "Taglia a metà un triangolo equilatero: il lato corto è metà di quello lungo"),
              get: "sin 30° = ½,   cos 60° = ½" },
            { do: L("In a right triangle with two equal sides, opposite equals adjacent",
                    "In un triangolo rettangolo con due lati uguali, l'opposto è uguale all'adiacente"),
              get: "tan 45° = 1" }],
    idea: L("The first two match because 30° and 60° are the two acute angles of one triangle, read from either end of it.",
            "I primi due coincidono perché 30° e 60° sono i due angoli acuti dello stesso triangolo, letti dai due estremi.") },

  { ask: L("solve for x", "risolvi in x"), expr: "log₂ x + log₂(x − 2) = 3", cat: "Analysis",
    name: L("the logarithm equation", "l'equazione logaritmica"),
    steps: [{ do: L("A sum of logs is the log of the product", "Una somma di logaritmi è il logaritmo del prodotto"), get: "log₂(x(x − 2)) = 3" },
            { do: L("Undo the logarithm", "Togli il logaritmo"), get: "x(x − 2) = 8" },
            { do: L("Solve, and keep only the root a logarithm accepts", "Risolvi, e tieni solo la radice che il logaritmo accetta"), get: "x = 4" }],
    idea: L("The quadratic also offers x = −2, and a logarithm has nothing to say about a negative number, so that root is not a solution of this.",
            "L'equazione di secondo grado dà anche x = −2, ma il logaritmo di un numero negativo non esiste, quindi quella radice qui non è una soluzione.") },

  { ask: L("find the derivative of", "trova la derivata di"), expr: "x · sin x", cat: "Analysis", name: L("the derivative", "la derivata"),
    steps: [{ do: L("Differentiate the first, keep the second", "Deriva il primo, tieni il secondo"), get: "1 · sin x" },
            { do: L("Keep the first, differentiate the second", "Tieni il primo, deriva il secondo"), get: "x · cos x" },
            { do: L("Add the two", "Somma i due"), get: "sin x + x cos x" }],
    idea: L("Two things are changing at once, so the answer has to be two terms. The product rule is that sentence written in symbols.",
            "Cambiano due cose insieme, quindi la risposta deve avere due termini. La regola del prodotto è questa frase scritta in simboli.") },

  { ask: L("prove it, for every whole n", "dimostralo, per ogni intero n"), expr: L("n³ − n is a multiple of 6", "n³ − n è multiplo di 6"),
    cat: "Foundations", name: L("the proof", "la dimostrazione"),
    steps: [{ do: L("Factor it", "Scomponilo"), get: "n(n − 1)(n + 1)" },
            { do: L("Those are three consecutive whole numbers, so one of them is a multiple of 3",
                    "Sono tre interi consecutivi, quindi uno di loro è multiplo di 3"),
              get: L("the product carries a 3", "il prodotto contiene un 3"), word: true },
            { do: L("At least one of any two consecutive numbers is even", "Di due numeri consecutivi almeno uno è pari"),
              get: L("it carries a 2 as well, so it carries 6", "contiene anche un 2, quindi contiene 6"), word: true }],
    idea: L("No case checking and no induction. The factorisation does all of the work, which is what a good proof usually looks like.",
            "Niente casi da controllare e niente induzione. Fa tutto la scomposizione, ed è così che di solito appare una bella dimostrazione.") },
]

RUNG_SAY = {
  arithmetic: L("Good, and I mean that. Everything above the line you pointed at is now something you get to build, instead of something you were supposed to have absorbed.",
                "Bene, e lo dico sul serio. Tutto quello che sta sopra la riga che hai indicato adesso è qualcosa che costruisci, invece di qualcosa che avresti dovuto assorbire."),
  algebra:    L("So the algebra is yours and the ground under calculus is not there yet. That is a short climb. Almost everybody who says they are bad at mathematics is standing within a step of where you are.",
                "Quindi l'algebra è tua e il terreno sotto l'analisi non c'è ancora. È una salita breve. Quasi tutti quelli che dicono di essere negati per la matematica sono a un passo da dove sei tu."),
  precalculus:L("You are one chapter from calculus. What is missing is not ability, it is two ideas nobody slowed down for.",
                "Sei a un capitolo dall'analisi. Non ti manca la capacità, ti mancano due idee su cui nessuno si è fermato."),
  calculus:   L("Then the machinery is yours. What is left is the part that is actually hard, which happens to be the part that is actually worth doing.",
                "Allora gli strumenti sono tuoi. Resta la parte davvero difficile, che è anche la parte che vale davvero la pena fare."),
  proof:      L("That is the most interesting place on this ladder to stop. You can run every piece of machinery on it, and you have never been asked to argue. That is the half of the subject school leaves out, and it is the half this project is mostly about.",
                "È il punto più interessante della scala in cui fermarsi. Sai usare ogni strumento, e nessuno ti ha mai chiesto di argomentare. È la metà della materia che la scuola lascia fuori, ed è quella di cui parla soprattutto questo progetto."),
  all:        L("Then technique is not what you need from me. You get problems you cannot do yet instead, which is a different job and a better one.",
                "Allora la tecnica non è quello che ti serve da me. Ti do problemi che non sai ancora fare, che è un lavoro diverso e migliore."),
}

FIELDS = [
  { id: "algebra", cat: "Algebra", name: L("Algebra", "Algebra"), icon: "⚡",
    line: L("Equations, polynomials, the complex plane. Where a symbol starts doing the work for you.",
            "Equazioni, polinomi, il piano complesso. Dove un simbolo inizia a lavorare per te.") },
  { id: "analysis", cat: "Analysis", name: L("Analysis", "Analisi"), icon: "📈",
    line: L("Functions, limits, derivatives, integrals. The mathematics of anything that changes.",
            "Funzioni, limiti, derivate, integrali. La matematica di tutto ciò che cambia.") },
  { id: "geometry", cat: "Geometry", name: L("Geometry", "Geometria"), icon: "📏",
    line: L("Triangles, circles, waves, space. The half of it you can see.",
            "Triangoli, cerchi, onde, spazio. La metà che si vede.") },
  { id: "discrete", cat: "Discrete", name: L("Counting and chance", "Contare e probabilità"), icon: "🎲",
    line: L("Arrangements, probability, primes. Small whole things that behave far stranger than they look.",
            "Disposizioni, probabilità, numeri primi. Piccoli numeri interi che si comportano in modo molto più strano di quanto sembri.") },
  { id: "applied", cat: "Applied", name: L("Mathematics with money in it", "La matematica dei soldi"), icon: "💵",
    line: L("Interest, growth, present value. The arithmetic every contract is written in.",
            "Interessi, crescita, valore attuale. L'aritmetica in cui è scritto ogni contratto.") },
  { id: "foundations", cat: "Foundations", name: L("Proof and olympiad", "Dimostrazioni e olimpiadi"), icon: "🏆",
    line: L("Induction, contradiction, invariants. Where you stop computing and start arguing.",
            "Induzione, assurdo, invarianti. Dove smetti di calcolare e inizi ad argomentare.") },
]

FIELD_SAY = {
  algebra:     L("Then algebra goes first, and we do it as the subject it is rather than as the warm up for something else.",
                 "Allora si parte dall'algebra, e la facciamo come la materia che è, non come il riscaldamento per qualcos'altro."),
  analysis:    L("Then analysis goes first. You are going to meet the derivative as one idea, with every rule falling out of it.",
                 "Allora si parte dall'analisi. Incontrerai la derivata come un'idea sola, e ogni regola ne verrà fuori da sé."),
  geometry:    L("Then geometry goes first. Seeing the picture is a skill and not a gift, and it is the one that carries furthest into everything else.",
                 "Allora si parte dalla geometria. Vedere la figura è un'abilità, non un dono, ed è quella che ti porti più lontano in tutto il resto."),
  discrete:    L("Then counting and chance go first. Fair warning: this is where your intuition is wrong most often, and finding that out is the enjoyable part.",
                 "Allora si parte da conteggi e probabilità. Ti avverto: è qui che l'intuito sbaglia più spesso, e scoprirlo è la parte divertente."),
  applied:     L("Then we start where the mathematics has consequences. Everything in here is something somebody can get wrong at your expense.",
                 "Allora partiamo da dove la matematica ha conseguenze. Qui dentro tutto è qualcosa che qualcuno può sbagliare a tue spese."),
  foundations: L("Then proof goes first. That is the line where computing stops being arithmetic and starts being mathematics.",
                 "Allora si parte dalle dimostrazioni. È il confine dove calcolare smette di essere aritmetica e diventa matematica."),
}

GOALS = [
  { id: "understand", icon: "🔍", hue: "#23716b", em: L("strict order", "ordine rigoroso"),
    label: L("I want to be able to derive it, not remember it", "Voglio saperlo ricavare, non ricordarlo"),
    does: L("strict order, nothing before the thing it stands on", "ordine rigoroso, niente prima di ciò su cui si regge") },
  { id: "exam", icon: "📅", hue: "#9a3f68", em: L("breadth first", "prima l'ampiezza"),
    label: L("Something is coming and I have to be ready for it", "Sta arrivando qualcosa e devo essere pronto"),
    does: L("breadth first, one of every area before a second of anything", "prima l'ampiezza, uno per ogni area prima di un secondo di qualsiasi cosa") },
  { id: "olympiad", icon: "⚔️", hue: "#b4442c", em: L("competitions", "le gare"),
    label: L("I want to sit in front of a problem I cannot do, and win", "Voglio trovarmi davanti a un problema che non so fare, e vincere"),
    does: L("the standard run, then the chapters competitions are made of", "il percorso classico, poi i capitoli di cui sono fatte le gare") },
  { id: "curious", icon: "🧭", hue: "#4a4f9e", em: L("least like school", "meno scolastici"),
    label: L("Nothing is coming. I want to see what is in here", "Non sta arrivando niente. Voglio vedere cosa c'è qui dentro"),
    does: L("we open on the chapters that look least like school", "si parte dai capitoli meno scolastici") },
]

GOAL_SAY = {
  understand: L("Then we go in order and we do not skip a single derivation. You will end up able to rebuild every formula you meet, which is the only version of knowing one.",
                "Allora andiamo in ordine e non saltiamo nemmeno un passaggio. Alla fine saprai ricostruire ogni formula che incontri, che è l'unico modo di conoscerne una."),
  exam:       L("Then we cover ground, and I will be honest with you about the areas you would rather walk past.",
                "Allora copriamo terreno, e sarò sincero con te sulle parti che preferiresti saltare."),
  olympiad:   L("Then expect to be stuck, often. Being stuck is the sport, and I am not going to rescue you early.",
                "Allora aspettati di bloccarti, spesso. Bloccarsi è lo sport, e non verrò a salvarti in anticipo."),
  curious:    L("Good. Of the four reasons people give me, that is the only one that never runs out.",
                "Bene. Delle quattro ragioni che mi danno, è l'unica che non si esaurisce mai."),
}

TOP = {
  cat: "Foundations",
  ask: L("then here is the one I would have asked next", "allora ecco quella che ti avrei chiesto dopo"),
  expr: L("among any six people, three all know each other, or three are all strangers",
          "fra sei persone qualsiasi, tre si conoscono tutte fra loro, oppure tre sono tutte sconosciute fra loro"),
  nudge: L("Pick one of the six. Of the other five, at least three are all known to that person, or all unknown to them. Keep going from there.",
           "Prendine una delle sei. Delle altre cinque, almeno tre la conoscono tutte, oppure nessuna delle tre la conosce. Continua da lì."),
  home: L("That is the pigeonhole principle doing more work than it looks capable of, and it is waiting for you in Olympiad Mathematics.",
          "È il principio dei cassetti che fa più lavoro di quanto sembri capace, e ti aspetta in Matematica olimpica."),
}

GOAL_CLAUSE = {
  understand: L("you would rather derive it than remember it", "preferisci ricavarla che ricordarla"),
  exam:       L("something is coming that you have to be ready for", "sta arrivando qualcosa per cui devi essere pronto"),
  olympiad:   L("you want to beat problems you cannot beat yet", "vuoi battere problemi che ancora non sai battere"),
  curious:    L("you are simply here to look", "sei qui semplicemente per guardare"),
}

QUESTIONS = [
  { kicker: L("Where it stops", "Dove si ferma"),
    title: L("Where does it stop being easy?", "Dove smette di essere facile?"),
    sub: L("Easiest first. Tap the first one you could not do today.", "Dalla più facile. Tocca la prima che oggi non sapresti fare."),
    pi: L("Do not be generous with yourself here. If I place you too high you will spend a week quietly lost, and that would be my fault rather than yours.",
          "Non essere generoso con te stesso qui. Se ti metto troppo in alto passerai una settimana perso in silenzio, e sarebbe colpa mia, non tua.") },
  { kicker: L("What you want", "Cosa vuoi"),
    title: L("What do you most want to get properly good at?", "In cosa vuoi diventare bravo davvero?"),
    sub: L("Not where you are weakest. Where you want to end up.", "Non dove sei più debole. Dove vuoi arrivare."),
    pi: L("You are allowed to choose something you can already do. Wanting to go back and own it properly is a better reason than not knowing it.",
          "Puoi scegliere anche qualcosa che sai già fare. Volerci tornare per farlo tuo davvero è una ragione migliore del non saperlo.") },
  { kicker: L("What for", "Per cosa"),
    title: L("And what are you training for?", "E per cosa ti stai allenando?"),
    sub: L("Same chapters either way. What changes is the road through them.", "I capitoli sono gli stessi. Cambia la strada per attraversarli."),
    pi: L("There is no ambitious answer here and no modest one. There is only the true one, and it is the only one I can plan around.",
          "Qui non c'è una risposta ambiziosa né una modesta. C'è solo quella vera, ed è l'unica su cui posso costruire un piano.") },
]
}
buildTexts()

export default function Onboarding({ dark, onDone, pending, onSkip }) {
  buildTexts()
  const pal = P(dark)
  const warmT = textSafe(pal.warm, dark)
  const sageT = textSafe(pal.sage, dark)
  const sandT = textSafe(pal.sand, dark)
  const T = { pal, dark, warmT, sageT, sandT }

  // ── THE HELLO IS GONE, BECAUSE IT IS NOW THE SECOND TIME ─────────────
  // It made sense while these questions STOOD in front of a chapter: the
  // reader had not asked for them and Pi owed them an explanation and a way
  // out. Since the gate was removed they arrive here by pressing a card on
  // the home page that says Three questions and has an Answer them button on
  // it, so a screen of 87 words explaining that there are three questions is
  // a tax on somebody who has already agreed. Simone: "rendiamole migliori
  // sia esteticamente che in pratica, piu veloci e divertenti."
  // The way out has not gone anywhere, it moved onto the questions
  // themselves, which is where somebody actually changes their mind.
  const [open, setOpen] = useState(true)
  const [step, setStep] = useState(0)       // 0,1,2 = the three, 3 = the season
  // One press, one step. The ref is set synchronously so a second press
  // cannot slip in before React has rendered the step the first one asked
  // for; the effect releases it once that step is on screen.
  const moving = useRef(false)
  useEffect(() => { moving.current = false }, [step])
  const [rung, setRung] = useState(null)    // index, or "all"
  const [field, setField] = useState(null)
  const [goal, setGoal] = useState(null)
  const [hover, setHover] = useState(null)
  // Set the moment an answer lands, cleared by "Go on". While it is set the
  // options are gone and Pi has the screen to himself.
  const [react, setReact] = useState(null)

  const topRef = useRef(null)

  // Every beat starts at its own top. The reaction panel and the question
  // that follows it are different heights, and without this the reader lands
  // halfway down the next question having never seen its heading.
  useEffect(() => {
    if (!open) return
    const el = topRef.current
    if (!el) return
    const t = setTimeout(() => {
      try { el.scrollIntoView({ behavior: glide(), block: "start" }) } catch {}
    }, 70)
    return () => clearTimeout(t)
  }, [step, react, open])

  const level = rung === "all" ? "calculus"
              : typeof rung === "number" ? RUNG_LEVEL[rung] : null
  const profile = { level, goal, weak: field, rung: rung === "all" ? "all" : rung }
  const season = step === 3 && level && field && goal ? getSeason(profile) : null

  function answer(kind, v) {
    if (kind === 0) {
      setRung(v)
      setReact({ mood: "thinking",
                 says: v === "all" ? RUNG_SAY.all
                     : v === LADDER.length - 1 ? RUNG_SAY.proof
                     : RUNG_SAY[RUNG_LEVEL[v]],
                 rung: v === "all" ? null : v,
                 top: v === "all" })
    } else if (kind === 1) {
      setField(v); setReact({ says: FIELD_SAY[v], mood: "exploring" })
    } else {
      setGoal(v); setReact({ says: GOAL_SAY[v], mood: "challenge" })
    }
  }
  // THE LAST STEP IS 3 AND THE CLAMP SAYS SO. A step counter that is only
  // ever incremented goes past its last screen if the button is pressed
  // twice before the first press has rendered, and every `step === n`
  // branch below then renders nothing: a blank page with no way back.
  // Measured elsewhere in this app at an ordinary double tap, so it is not
  // theoretical. Math.min costs nothing and makes the overshoot impossible.
  function go() {
    if (moving.current) return
    moving.current = true
    setReact(null)
    setStep(s => Math.min(3, s + 1))
  }
  // There WAS an undo on the reaction screen, "that was a mis-tap, let me
  // pick again". It went: a reader who has just been handed a worked
  // solution and a paragraph from their coach does not want a line of
  // admin under it, and the rungs are seventy pixels tall, so the mis-tap
  // it protected against is rare. The season carries one door back to the
  // start, which is the right place for it: by then the reader can see
  // what their answers produced and has a reason to want a different one.
  function finish(n) { saveProfile(profile); onDone(profile, n || null) }

  // ── the coach, introducing himself ────────────────────────────────────────
  // THERE WAS A WHOLE OPENING HERE AND IT WAS THE HOME PAGE AGAIN.
  // A Kaus lockup, an eyebrow, "Every mathematician is an athlete" at thirty
  // eight pixels, and the sport paragraph. All of that already exists one
  // screen earlier, so the reader met it twice in forty seconds.
  //
  // What replaced it was worse in a different way: the same words set as a
  // headline in serif at twenty four pixels, which announces itself as a
  // title and then turns out to be somebody talking. Simone: "e orrendo,
  // presentata come titolo ma in realta dovrebbe essere un messaggio di pi."
  // It is one coach panel now, the same panel every other line of his uses,
  // and the self-introduction is gone because the reader has just pressed a
  // button with his name on it.
  if (!open) {
    const pendingName = (pending && CHAPTERS[pending] && CHAPTERS[pending].name) || null
    const hello = "Nobody learns a sport by being told the rules. You get put on the " +
      "pitch, you lose a few, and somebody stands at the side watching what you " +
      "actually do. That part is my job, so I would rather not guess about you."
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
        style={{ maxWidth: 680, margin: "0 auto", padding: "3.2rem 1.5rem 4rem" }}>
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.08 }}>
          <PiPanel T={T} mood="idle" text={hello} size={78} label="Pi, your coach" big />

          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            style={{ margin: "2rem 0 0", fontFamily: SERIF, fontWeight: 400,
                     fontSize: "clamp(1.35rem,4.8vw,1.72rem)", color: pal.ink,
                     lineHeight: 1.4, letterSpacing: "-0.02em", textWrap: "balance" }}>
            Three questions, and not one of them is a test. They decide{" "}
            <span style={{ color: warmT, fontStyle: "italic" }}>where&nbsp;you&nbsp;start</span>,{" "}
            <span style={{ color: sageT, fontStyle: "italic" }}>what&nbsp;you&nbsp;dig&nbsp;into</span>, and{" "}
            <span style={{ color: sandT, fontStyle: "italic" }}>what&nbsp;you&nbsp;are&nbsp;heading&nbsp;for</span>.
          </motion.p>

          <div style={{ marginTop: "2.2rem" }}>
            <Btn T={T} tone="warm" onClick={() => setOpen(true)}>Go ahead, ask</Btn>
          </div>

          {/* THE DOOR PI WAS STANDING IN FRONT OF.
              This screen is what a first time visitor got when they pressed
              a chapter, and it had exactly one control on it. No skip, no
              back, no way to the chapter they had just reached for: three
              questions or nothing. Measured in a browser, a reader who
              arrived here was stuck unless they knew to press the browser's
              own back button.

              Two things on this site promise otherwise in so many words.
              The line over the chapter grid says "open the one that makes
              you curious", and Pi's own card on the home page says that
              picking one at random works and plenty of people do it. A
              reader who takes either at face value is stopped by the coach
              who said it.

              So he holds the door himself, and names the chapter they
              pressed, because that is the thing they actually asked for.
              Walking past is remembered through dismissOnboardingPrompt,
              the same counter the home page invite already uses, so the
              questions come back in a fortnight and twice is the end of it.
              The offer never disappears either: "Build my season" is on the
              home page for as long as it has not been answered. */}
          {/* (The "or go straight to the chapters" door that stood here is
              gone with the one under the questions: see the note there.) */}
        </motion.div>
      </motion.div>
    )
  }

  const q = QUESTIONS[Math.min(step, 2)]

  return (
    <div className="onb-wrap" style={{ maxWidth: 720, margin: "0 auto" }}>
      {/* The hover tags are a pointer affordance and a phone has no pointer.
          Below 620px they competed with the expression for the same line and
          wrapped it, for the sake of a label no touch user can trigger. The
          painted rail and the tint carry it there. */}
      {/* ── THE SAME SCREEN, ON A PHONE ─────────────────────────────────
          Measured at 390: the first question stood 1413px tall, and 560 of
          those were preamble. A reader who is being asked to pick the first
          rung they cannot climb has to be able to SEE the rungs, and they
          began two thirds of a screen down, with the ninth of them four
          screens below that.
          Nothing is cut. The rungs keep both their lines, Pi keeps every
          word, the question keeps its title and its instruction. What goes
          is air: the chapter-style kicker above the title, which repeats the
          title in smaller letters; a centimetre of rule under the progress
          bar; and the padding inside each rung, which was built for a
          pointer that could hover. The classes exist because a media query
          cannot be written inline, and the inline values they replace had to
          be removed: an inline style wins against a stylesheet every time. */}
      <style>{`
        .onb-state { display: none }
        @media (min-width: 620px) { .onb-state { display: flex } }
        .onb-wrap { padding: 2.2rem 1.5rem 4.5rem }
        .onb-prog { margin-bottom: 2.4rem }
        .onb-head { margin-bottom: 0 }
        .onb-kicker { display: flex }
        .onb-goals { display: grid; grid-template-columns: 1fr 1fr; gap: 0.9rem }
        .onb-rung { min-height: 86px }
        .onb-rung-body { padding: 1rem 0 }
        .onb-ask { margin-bottom: 0.42rem }
        .onb-pi-text { line-height: 1.7 }
        .onb-pi-label { margin-bottom: 0.5rem }
        @media (max-width: 700px) {
          .onb-wrap { padding: 1.3rem 1rem 3rem }
          .onb-prog { margin-bottom: 1.2rem }
          .onb-head { margin-bottom: 0 }
          .onb-goals { grid-template-columns: 1fr; gap: 0.75rem }
          .onb-head-pi { padding: 0.85rem 0.9rem 0.95rem !important }
          .onb-rung { min-height: 64px }
          .onb-rung-body { padding: 0.5rem 0 }
          .onb-ask { margin-bottom: 0.25rem }
          .onb-pi-text { line-height: 1.52 }
          .onb-pi-label { margin-bottom: 0.3rem }
          .onb-go { margin-top: 1.5rem }
          /* !important because Btn sets its own width inline, and an inline
             style beats a stylesheet. The desktop keeps the button the size
             of its words, which is right in a 720px column and wrong in a
             358px one where it is the only thing on the screen. */
          .onb-go > button { width: 100% !important; justify-content: center !important }
        }
      `}</style>

      <div ref={topRef} style={{ scrollMarginTop: "1rem" }} />

      {/* THE ANSWERED QUESTIONS NO LONGER STACK UP THE PAGE.
          Each one used to collapse into a two line summary that stayed on
          screen, so by the third question the reader was looking at a column
          of their own old answers in six point type with the live question
          somewhere below it. Simone: "e brutto dal punto di vista
          organizzativo, tienitelo per te." It is kept, it is just not shown. */}
      <Progress step={step} T={T} />

      <AnimatePresence mode="wait">

        {react && (
          <Reaction key={`r${step}`} T={T} react={react} step={step} onGo={go} />
        )}

        {!react && step === 0 && (
          <motion.div key="ladder" {...slide}>
            <Head q={{ ...q, mood: "thinking" }} i={0} T={T} />
            <Ladder T={T} hover={hover} setHover={setHover} onPick={v => answer(0, v)} />
          </motion.div>
        )}

        {!react && step === 1 && (
          <motion.div key="field" {...slide}>
            <Head q={{ ...q, mood: "exploring" }} i={1} T={T} />
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem",
                          marginTop: "1.7rem" }}>
              {FIELDS.map((f, i) => (
                <Choice key={f.id} i={i} T={T}
                  col={textSafe(CAT_COLOR[f.cat] || pal.warm, dark)}
                  glyph={f.id} onClick={() => answer(1, f.id)}
                  label={f.name} note={f.line} />
              ))}
            </div>
          </motion.div>
        )}

        {!react && step === 2 && (
          <motion.div key="goal" {...slide}>
            <Head q={{ ...q, mood: "challenge" }} i={2} T={T} />
            <div className="onb-goals" style={{ marginTop: "1.7rem" }}>
              {/* See GOALS for why there are four colours here now. */}
              {GOALS.map((g, i) => (
                <GoalCard key={g.id} i={i} T={T} g={g}
                  onClick={() => answer(2, g.id)} />
              ))}
            </div>
          </motion.div>
        )}

        {!react && step === 3 && season && (
          <Season key="season" season={season} T={T} pending={pending} onStart={finish}
            rung={rung} field={field} goal={goal} onRedo={() => { setStep(0); setHover(null) }} />
        )}
      </AnimatePresence>

      {/* NO WAY PAST THE QUESTIONS. There was a "Not now, show me the
          chapters" under every question. Simone: I do not want it, do not
          let the reader do it, it takes a minute. The three questions are
          what every suggestion afterwards is built on, so they are asked
          whole. */}
    </div>
  )
}

const slide = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
  transition: { duration: 0.25 },
}

// ── the one button in the project ───────────────────────────────────────────
// Every button on this screen was its own hand-rolled object with its own
// padding, radius, weight and arrow, and Simone said so: "di tutti i tasti
// qui, non me ne piace uno". One component, three tones, one shape. The
// arrow lives in its own span so it can move on hover without dragging the
// label with it, which is the whole of what makes a button feel pressable.
function Btn({ T, tone = "warm", onClick, children, wide }) {
  const { pal, warmT, sageT } = T
  const [on, setOn] = useState(false)
  const solid = tone !== "quiet"
  const base = tone === "sage" ? sageT : tone === "warm" ? warmT : pal.ink2
  const raw  = tone === "sage" ? pal.sage : pal.warm
  return (
    <motion.button whileTap={{ scale: 0.975 }}
      onMouseEnter={() => setOn(true)} onMouseLeave={() => setOn(false)}
      onFocus={() => setOn(true)} onBlur={() => setOn(false)}
      onClick={onClick}
      style={{ display: "inline-flex", alignItems: "center", gap: "0.6rem",
               justifyContent: wide ? "center" : "flex-start",
               background: solid ? base : "transparent",
               color: solid ? "#fff" : pal.ink2,
               borderStyle: "solid", borderWidth: solid ? 0 : 1.5,
               borderColor: solid ? "transparent" : pal.bdr,
               // Side padding comes down for a wide button: in a two-up row
               // on a desktop, "Start with Euclidean Geometry" broke onto two
               // lines inside 1.85rem of padding it did not need.
               borderRadius: 15, padding: wide ? "1rem 1.1rem" : "1rem 1.85rem",
               fontFamily: SERIF, fontWeight: 700,
               fontSize: "clamp(1.02rem,3.4vw,1.1rem)", cursor: "pointer",
               minHeight: 56, width: wide ? "100%" : "auto",
               letterSpacing: "-0.01em", lineHeight: 1.3, textAlign: "center",
               boxShadow: solid ? (on ? `0 10px 28px ${raw}55` : `0 6px 18px ${raw}38`)
                                : "none",
               transform: on ? "translateY(-2px)" : "translateY(0)",
               transition: "box-shadow 0.18s, transform 0.18s, background 0.18s" }}>
      <span>{children}</span>
      <span aria-hidden="true"
            style={{ display: "inline-block", transform: on ? "translateX(3px)" : "none",
                     transition: "transform 0.18s" }}>
        &rarr;
      </span>
    </motion.button>
  )
}

// ── a line from the coach ───────────────────────────────────────────────────
// Simone liked the avatar-and-rule shape and asked for one thing on top of
// it: "un piccolo sfondo sfumato del colore dei messaggi di pi". So every
// line he says, anywhere on this screen, is the same object: a warm wash
// fading out to the right, a rule down the left edge, his name above it, and
// him beside it. He speaks all of them out loud.
// ── PI, BESIDE A QUESTION RATHER THAN ON TOP OF IT ──────────────────────
// Simone, on the three questions: "non mi piace come appare, tutto
// disorganizzato nella pagina con un messaggio gigante del coach, e fatto
// tutto male". He is right, and the diagnosis is exact. What stood between
// the question and the answers was PiPanel at size 54: a portrait, a
// bordered panel with its own gradient and a 3px warm bar, and inside it a
// thirty-word sentence set in a column 268px wide, which on a phone is five
// lines. Three things were competing to be read first, and the one the
// reader came for, the question, was losing.
//
// What Pi says there is worth keeping, every word of it: do not be generous
// with yourself, you may pick something you can already do, there is no
// ambitious answer here. It is an aside, so it is set as one. A small
// portrait, his name, and the sentence underneath at the full width of the
// column, which turns five lines into two. No panel, no gradient, no bar:
// a rule above it, the way a footnote is marked, and the quieter ink.
// He still says it out loud, from the same element, with the same gate.
// A PHONE HAS NO ROOM FOR HIM TO STAND BESIDE WHAT HE SAYS.
// Measured on the reaction after the ladder at 390: the figure at 70px takes
// 79 pixels of the left edge, the sheet beside it gets 279, and his longest
// line, the one about never having been asked to argue, came out as nine
// lines of about 24 characters. Simone: non mi piace come e presentato cosi
// del coach. The companion inside a chapter met this exact problem and
// answered it by putting him INSIDE the sheet, small, on the row that already
// says who is talking, with the sentence taking the whole width. Same answer
// here. Above 560px he stands beside it as before, where there is room.
function usePhonePanel() {
  const [narrow, setNarrow] = useState(() => {
    try { return window.matchMedia("(max-width: 560px)").matches } catch { return false }
  })
  useEffect(() => {
    let mq
    try { mq = window.matchMedia("(max-width: 560px)") } catch { return }
    const f = e => setNarrow(e.matches)
    setNarrow(mq.matches)
    try { mq.addEventListener("change", f) } catch { mq.addListener(f) }
    return () => { try { mq.removeEventListener("change", f) } catch { mq.removeListener(f) } }
  }, [])
  return narrow
}

// ── PI, AS A VOICE AND NOT AS A BOX ─────────────────────────────────────────
// Every line Pi says on these screens was a white rectangle with sentences in
// it: a figure on the left, a rule, and body type. Simone: make them bigger
// and present them better, still neutral and elegant, but as it is it looks
// like somebody took a white box and wrote words in it, it is too
// elementary. So he speaks now the way a person in a drawing speaks: his
// figure on a small stage of its own, and the line in a bubble that points
// at him, set in the serif at a size that is read rather than skimmed, on a
// wash of the colour of whatever he is talking about, with a quiet opening
// quotation mark behind it. The speaker sits at the end of the sentence,
// where a reader who wants it again looks.
const PI_LINE = (pal) => ({ fontFamily: SERIF, fontSize: "clamp(1.14rem,3.8vw,1.28rem)",
  fontWeight: 400, lineHeight: 1.52, color: pal.ink, letterSpacing: "-0.005em" })

function PiNote({ T, hue, mood, figure, label = "Pi", children }) {
  const { pal, dark } = T
  const narrow = usePhonePanel()
  const tint = `linear-gradient(135deg, ${hue}17 0%, ${hue}07 55%, ${hue}00 100%), ${pal.card}`
  const fig = figure || <Coach mood={mood} size={narrow ? 17 : 40} showBubble={false}
                               autoSpeak={false} dark={dark} />
  const quote = (
    <span aria-hidden="true"
          style={{ position: "absolute", right: narrow ? 12 : 18, top: narrow ? 2 : 0,
                   fontFamily: SERIF, fontSize: narrow ? "3.4rem" : "4.4rem", lineHeight: 1,
                   color: hue, opacity: 0.16, pointerEvents: "none" }}>{"\u201c"}</span>
  )
  const name = (
    <div className="onb-pi-label"
         style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.8rem)", letterSpacing: "0.17em",
                  textTransform: "uppercase", color: hue, fontWeight: 800 }}>
      {label}
    </div>
  )
  // ON A PHONE THE BUBBLE TAKES THE WIDTH. Beside a figure on a stage of
  // its own, at 320 the line had 150 pixels to run in and Pi's twenty-five
  // words stood nine lines tall. On a phone he sits on the bubble's top
  // row beside his name, small, and the line gets the full measure.
  if (narrow) {
    return (
      <div style={{ position: "relative", background: tint, border: `1px solid ${hue}36`,
                    borderRadius: 18, padding: "0.75rem 0.95rem 0.9rem",
                    boxShadow: `0 8px 22px ${hue}12` }}>
        {quote}
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.35rem" }}>
          <span aria-hidden="true"
                style={{ width: 36, height: 42, borderRadius: 11, flexShrink: 0, display: "grid",
                         placeItems: "end center", paddingBottom: 2, boxSizing: "border-box",
                         background: `radial-gradient(circle at 50% 30%, ${hue}2b, ${hue}0d 72%)`,
                         border: `1px solid ${hue}38` }}>
            {fig}
          </span>
          {name}
        </div>
        <div style={{ position: "relative" }}>{children}</div>
      </div>
    )
  }
  return (
    <div style={{ display: "flex", gap: "1rem", alignItems: "flex-start" }}>
      <span aria-hidden="true"
            style={{ flexShrink: 0, width: 64, height: 74,
                     borderRadius: 18, display: "grid", placeItems: "end center",
                     paddingBottom: 4, boxSizing: "border-box",
                     background: `radial-gradient(circle at 50% 30%, ${hue}2b, ${hue}0d 72%)`,
                     border: `1.5px solid ${hue}38`, boxShadow: `0 6px 16px ${hue}1c` }}>
        {fig}
      </span>
      <div style={{ position: "relative", flex: 1, minWidth: 0, marginTop: 6,
                    background: tint, border: `1px solid ${hue}36`,
                    borderRadius: "6px 20px 20px 20px",
                    padding: "1.05rem 1.3rem 1.15rem",
                    boxShadow: `0 8px 22px ${hue}12` }}>
        {/* the tail, pointing at him */}
        <span aria-hidden="true"
              style={{ position: "absolute", left: -7, top: 16, width: 12, height: 12,
                       background: `linear-gradient(${hue}17, ${hue}17), ${pal.card}`,
                       borderLeft: `1px solid ${hue}36`, borderBottom: `1px solid ${hue}36`,
                       transform: "rotate(45deg)" }}/>
        {quote}
        {name}
        <div style={{ position: "relative" }}>{children}</div>
      </div>
    </div>
  )
}

function PiPanel({ T, mood, text, say, size = 54, label = "Pi", big, wait, children }) {
  const { pal, warmT, dark } = T
  const narrow = usePhonePanel()
  if (!text && !children) return null
  // SPEAKING AND BEING ON SCREEN ARE NOT THE SAME GATE, AND USING ONE FOR
  // BOTH PUT PI A SENTENCE BEHIND HIMSELF. Every panel in the question flow
  // speaks at once and takes priority; the one at the foot of the season,
  // which can sit unseen for a while, still waits (`wait`).
  const figure = (
    <Coach mood={mood} size={narrow ? 17 : 40} showBubble={false} message={text} say={say || null}
           autoSpeak speakOnVisible={!!wait} dark={dark} />
  )
  return (
    <PiNote T={T} hue={warmT} figure={figure} label={label}>
      {text && (
        <p className="onb-pi-text"
           style={{ margin: 0, ...PI_LINE(pal),
                    fontSize: big ? "clamp(1.2rem,4vw,1.38rem)" : PI_LINE(pal).fontSize }}>
          {text}
          {/* AND A WAY TO HEAR IT AGAIN, the control every slide carries. */}
          <span style={{ display: "inline-flex", verticalAlign: "-0.25em", marginLeft: "0.55rem" }}>
            <SpeakThis text={say || text} mood={mood} dark={dark} col={warmT} size={17}/>
          </span>
        </p>
      )}
      {children}
    </PiNote>
  )
}

// ── how far in ──────────────────────────────────────────────────────────────
function Progress({ step, T }) {
  const { pal, warmT, sageT } = T
  return (
    <div className="onb-prog" style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
      {[0, 1, 2].map(i => (
        <div key={i} style={{ height: 4, flex: 1, borderRadius: 3,
          background: i < step ? sageT : i === step ? warmT : pal.bdr,
          opacity: i > step ? 0.5 : 1, transition: "background 0.3s" }} />
      ))}
      <span style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.86rem)", color: pal.ink2,
                     marginLeft: "0.4rem", letterSpacing: "0.06em", whiteSpace: "nowrap" }}>
        {/* HOW LONG IT TAKES IS NOT MINE TO PROMISE. The first step used to
            read "3 taps · under a minute", and the card on the home page said
            the same thing. Simone, on both: I do not like it specifying the
            time. He is right that it is the wrong kind of claim for this
            place. Reading a worked solution properly takes as long as it
            takes, and a stopwatch at the top of the screen turns three
            questions about the reader into a task to get through. The bars
            say how many there are, which is the part that is true. */}
        {`${Math.min(step + 1, 3)} / 3`}
      </span>
    </div>
  )
}

// ── a question, as one object on the screen ─────────────────────────────────
// IT WAS FOUR FRAGMENTS FLOATING ON PAPER. Measured on the first question at
// 390: a hairline progress bar, a serif title, a grey instruction, a hairline
// rule, a 22px figure with a label beside it, and a grey paragraph, and then
// the ladder. Six objects, none of them framed, nothing carrying any colour,
// and Simone on all three of these screens: esteticamente fa schifo, the
// coach's line is tiny and ugly and I do not know why you put it like that.
//
// One card instead. The question lives in a tinted band at the top of it, the
// coach speaks underneath that band behind a hairline, and the options are
// the second object on the screen rather than the seventh. The figure is
// small and sits ON the row that says who is talking, which is what the
// companion inside a chapter does on a phone, and the line he says gets the
// full width at reading size in full ink. A coach whose words are set in grey
// at thirteen pixels is furniture.
// EACH QUESTION IN ITS OWN COLOUR, AND THE NUMBER IS AN OBJECT.
// The kicker was "03 ── WHAT FOR" in small ochre capitals, on a phone it
// was hidden altogether, and the three questions were the same sand-tinted
// card. Simone: make these titles bigger, coloured, beautiful, important,
// though not much bigger. The number is a filled badge now, the kicker is
// set in the serif in the question's own colour, the band behind the
// question is washed in that colour, and the title gained a step of weight
// rather than a lot of size. Warm, sage, sand: the three colours the
// progress bar and the claim on the front page are already drawn in.
const Q_HUE = ["warmT", "sageT", "sandT"]
function Head({ q, i, T }) {
  const { pal, dark } = T
  const hue = T[Q_HUE[i]] || T.warmT
  return (
    <div className="onb-head"
         style={{ borderRadius: 22, overflow: "hidden", background: pal.card,
                  borderStyle: "solid", borderWidth: 1.5, borderColor: `${hue}3d`,
                  boxShadow: `0 14px 36px ${hue}17` }}>
      <div style={{ position: "relative", padding: "1.2rem 1.3rem 1.25rem",
                    background: `linear-gradient(135deg, ${hue}24 0%, ${hue}0e 55%, ${hue}03 100%)` }}>
        <div className="onb-kicker" style={{ alignItems: "center", gap: "0.65rem",
                      marginBottom: "0.85rem" }}>
          <span aria-hidden="true"
                style={{ width: "2.15rem", height: "2.15rem", borderRadius: 11, flexShrink: 0,
                         display: "grid", placeItems: "center",
                         background: `linear-gradient(145deg, ${hue}, ${hue}d0)`,
                         boxShadow: `0 4px 12px ${hue}45`,
                         fontFamily: MONO, fontSize: "0.92rem", fontWeight: 800,
                         color: "#fffdf8", letterSpacing: "0.02em" }}>
            {String(i + 1).padStart(2, "0")}
          </span>
          <span style={{ fontFamily: SERIF, fontStyle: "italic",
                         fontSize: "clamp(1.12rem,3.8vw,1.24rem)", fontWeight: 600,
                         color: hue, letterSpacing: "-0.01em" }}>
            {q.kicker}
          </span>
        </div>
        <h2 style={{ fontFamily: SERIF, fontSize: "clamp(1.8rem,6vw,2.4rem)",
                     fontWeight: 500, color: pal.ink, lineHeight: 1.14,
                     letterSpacing: "-0.03em", margin: "0 0 0.6rem",
                     textWrap: "balance" }}>
          {q.title}
        </h2>
        <p style={{ fontSize: "clamp(1.02rem,3.4vw,1.12rem)", color: pal.ink2,
                    lineHeight: 1.6, margin: 0, maxWidth: "34rem" }}>
          {q.sub}
        </p>
      </div>

      {/* The same voice treatment a chapter gives him: his name small above,
          the sentence at reading size under it, and a rule between him and
          what he is talking about. `say` is spoken, `pi` is shown; the two
          differ by the question itself, which he reads out first. */}
      <div className="onb-head-pi" style={{ padding: "1.05rem 1.3rem 1.25rem",
                    borderTopStyle: "solid", borderTopWidth: 1,
                    borderTopColor: `${hue}2e` }}>
        {/* PiSays, not a hand-built row: it is this project's standard for a
            line Pi says out loud, and it brings the two things this screen
            was missing. The speaker beside his name, so a reader who heard
            nothing can ask for the line again instead of concluding the
            voice does not work, which is exactly what happened; and `then`,
            which speaks the question and the note as two sentences so each
            keeps its own recording. */}
        <PiNote T={T} hue={hue} mood={q.mood || "thinking"}>
          <PiSays text={q.title} then={q.pi} mood={q.mood || "thinking"}
                  dark={dark} mark glyph={false} markCol={hue}>
            <span className="onb-pi-text" style={PI_LINE(pal)}>{q.pi}</span>
          </PiSays>
        </PiNote>
      </div>
    </div>
  )
}

// ── the ladder ──────────────────────────────────────────────────────────────
function Ladder({ T, hover, setHover, onPick }) {
  const { pal, dark, warmT, sageT } = T
  return (
    <div role="radiogroup" aria-label="Where does it stop being easy"
         style={{ borderStyle: "solid", borderWidth: 1.5, borderColor: pal.bdr,
                  borderRadius: 20, overflow: "hidden", background: pal.card,
                  marginTop: "1.7rem" }}>
      {LADDER.map((r, i) => {
        const cleared = hover != null && hover !== "all" && i < hover
        const stopper = hover === i
        const allIn   = hover === "all"
        const done    = cleared || allIn
        const last    = i === LADDER.length - 1
        const cat     = textSafe(CAT_COLOR[r.cat] || pal.warm, dark)
        // The rail above a node is climbed when the node itself is climbed or
        // is the one being pointed at; the rail below it only when the climb
        // carried on past it. That is what makes the line stop at the finger.
        const railUp   = done || stopper ? sageT : pal.bdr
        const railDown = done ? sageT : pal.bdr
        return (
          <button key={i} role="radio" aria-checked={false}
            onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)}
            onPointerDown={() => setHover(i)}
            onMouseLeave={() => setHover(h => (h === i ? null : h))}
            onClick={() => onPick(i)}
            className="onb-rung"
            style={{ display: "flex", alignItems: "stretch", gap: "1rem",
                     width: "100%", textAlign: "left", cursor: "pointer",
                     borderStyle: "solid",
                     borderRightWidth: 0, borderBottomWidth: 0, borderLeftWidth: 0,
                     borderTopWidth: i ? 1 : 0, borderTopColor: pal.bdr,
                     padding: "0 1.2rem 0 1rem",
                     background: stopper ? `${pal.warm}16`
                               : done ? `${pal.sage}0d` : "transparent",
                     transition: "background 0.14s" }}>

            {/* THE RAIL. A list of boxes is a list; a line with nodes on
                it is a climb, and the screen is asking the reader how far up
                one they are. The two segments are flex children so the rail
                joins cleanly however many lines an expression wraps to. */}
            <span aria-hidden="true"
              style={{ width: "1.8rem", flexShrink: 0, display: "flex",
                       flexDirection: "column", alignItems: "center" }}>
              <span style={{ flex: 1, width: 2, background: i ? railUp : "transparent",
                             transition: "background 0.14s" }} />
              <span style={{ width: 28, height: 28, borderRadius: "50%",
                             display: "flex", alignItems: "center",
                             justifyContent: "center", flexShrink: 0,
                             fontFamily: MONO, fontSize: "max(12.4px, 0.86rem)", fontWeight: 600,
                             borderStyle: "solid", borderWidth: 1.5,
                             borderColor: stopper ? warmT : done ? sageT : pal.bdr,
                             background: stopper ? warmT : done ? sageT : pal.card,
                             color: stopper || done ? "#fff" : pal.ink2,
                             transition: "background 0.14s, border-color 0.14s" }}>
                {i + 1}
              </span>
              <span style={{ flex: 1, width: 2,
                             background: last ? (allIn ? sageT : pal.bdr) : railDown,
                             transition: "background 0.14s" }} />
            </span>

            <span className="onb-rung-body"
                  style={{ flex: 1, minWidth: 0, alignSelf: "center" }}>
              {/* THE INSTRUCTION WAS NINE PIXELS OF GREY AND NOBODY READ IT.
                  It is the half of the rung that says what is being asked, so
                  it now carries the discipline's colour at a size that can be
                  read across a room, and the mathematics sits under it. */}
              <span className="onb-ask"
                    style={{ display: "block", fontFamily: MONO,
                             fontSize: "max(12.4px, 0.8rem)", letterSpacing: "0.1em",
                             textTransform: "uppercase", fontWeight: 600,
                             color: stopper ? warmT : cat }}>
                {r.ask}
              </span>
              <span style={{ display: "block", fontFamily: MONO,
                             fontSize: "clamp(1.12rem,4vw,1.38rem)",
                             color: stopper ? warmT : pal.ink, lineHeight: 1.4 }}>
                {r.expr}
              </span>
            </span>

            <span className="onb-state" aria-hidden="true"
                  style={{ flexShrink: 0, alignSelf: "center", textAlign: "right",
                           flexDirection: "column",
                           alignItems: "flex-end", gap: "0.4rem" }}>
              <span
                style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.82rem)", letterSpacing: "0.12em",
                         textTransform: "uppercase", fontWeight: 600, color: cat,
                         background: `${cat}18`, borderRadius: 999,
                         padding: "0.26rem 0.62rem", whiteSpace: "nowrap" }}>
                {catName(r.cat)}
              </span>
              <span aria-hidden="true"
                style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.82rem)", letterSpacing: "0.12em",
                         textTransform: "uppercase", fontWeight: 600,
                         color: stopper ? warmT : sageT,
                         opacity: stopper || done ? 1 : 0,
                         transition: "opacity 0.14s", whiteSpace: "nowrap" }}>
                {stopper ? "stops here" : "can do"}
              </span>
            </span>
          </button>
        )
      })}

      {/* The top of the ladder, on the same rail as the rungs so it reads as
          one more step rather than as a footnote under them. */}
      <button role="radio" aria-checked={false}
        onMouseEnter={() => setHover("all")} onFocus={() => setHover("all")}
        onPointerDown={() => setHover("all")}
        onMouseLeave={() => setHover(h => (h === "all" ? null : h))}
        onClick={() => onPick("all")}
        style={{ display: "flex", alignItems: "center", gap: "1rem",
                 width: "100%", textAlign: "left", cursor: "pointer",
                 borderStyle: "solid",
                 borderRightWidth: 0, borderBottomWidth: 0, borderLeftWidth: 0,
                 borderTopWidth: 1.5, borderTopColor: pal.bdr,
                 background: hover === "all" ? `${pal.sage}18` : pal.bg2,
                 padding: "1.15rem 1.2rem 1.15rem 1rem", minHeight: 68,
                 transition: "background 0.14s" }}>
        <span aria-hidden="true"
          style={{ width: "1.8rem", flexShrink: 0, display: "flex",
                   flexDirection: "column", alignItems: "center",
                   alignSelf: "stretch" }}>
          <span style={{ flex: 1, width: 2,
                         background: hover === "all" ? sageT : pal.bdr,
                         transition: "background 0.14s" }} />
          <span style={{ width: 28, height: 28, borderRadius: "50%", flexShrink: 0,
                         display: "flex", alignItems: "center",
                         justifyContent: "center",
                         borderStyle: "solid", borderWidth: 1.5,
                         borderColor: hover === "all" ? sageT : pal.bdr,
                         background: hover === "all" ? sageT : pal.card,
                         color: hover === "all" ? "#fff" : pal.ink2,
                         fontSize: "max(12.4px, 0.82rem)", lineHeight: 1,
                         transition: "background 0.14s, border-color 0.14s" }}>
            &#10003;
          </span>
          <span style={{ flex: 1 }} />
        </span>
        <span style={{ fontFamily: SERIF, fontSize: "1.16rem", fontWeight: 600,
                       color: hover === "all" ? sageT : pal.ink }}>
          {L("I could do all six", "Le saprei fare tutte e sei")}
        </span>
      </button>
    </div>
  )
}

// ── one option ──────────────────────────────────────────────────────────────
// THE MARK IS FILLED, LIKE EVERY OTHER DISCIPLINE MARK IN THE PROJECT.
// Simone, on these six: graficamente fa schifo, non mi piace affatto. What
// was on the screen was a column of almost-white cards whose only colour was
// a rail down the left edge and a drawing sitting in a wash at eight per
// cent, which at a glance is a grey square. The catalogue on the home page
// has solved this already: the disc is FILLED with the discipline's colour
// and the mark is drawn in the paper, which is why those six headers read
// from across the room. The same treatment here, plus the one thing a row
// that opens something should always have: an arrow saying so.
function Choice({ i, T, col, label, note, onClick, icon, glyph, mono }) {
  const { pal, dark } = T
  const [on, setOn] = useState(false)
  return (
    <motion.button
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.05 }}
      whileTap={{ scale: 0.985 }}
      onMouseEnter={() => setOn(true)} onMouseLeave={() => setOn(false)}
      onFocus={() => setOn(true)} onBlur={() => setOn(false)}
      onClick={onClick}
      style={{ background: on ? `${col}14` : pal.card,
               borderStyle: "solid",
               borderTopWidth: 1.5, borderRightWidth: 1.5, borderBottomWidth: 1.5,
               borderTopColor: on ? col : `${col}3d`,
               borderRightColor: on ? col : `${col}3d`,
               borderBottomColor: on ? col : `${col}3d`,
               borderLeftWidth: 4, borderLeftColor: col,
               borderRadius: 16, padding: "1.05rem 1.1rem 1.05rem 1.15rem",
               textAlign: "left", cursor: "pointer", minHeight: 76, width: "100%",
               display: "flex", alignItems: "center", gap: "0.95rem",
               boxShadow: on ? `0 8px 22px ${col}24` : `0 4px 14px ${pal.ink}0a`,
               transform: on ? "translateX(4px)" : "none",
               transition: "background 0.15s, border-color 0.15s, transform 0.15s, box-shadow 0.15s" }}>
      {(glyph || icon) && (
        <span aria-hidden="true"
              style={{ fontSize: "1.4rem", flexShrink: 0, width: "2.9rem", height: "2.9rem",
                       borderRadius: 14, background: col,
                       boxShadow: `0 3px 10px ${col}45`,
                       display: "grid", placeItems: "center" }}>
          {glyph ? <Glyph id={glyph} col="#fffdf8" size={26} /> : icon}
        </span>
      )}
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontFamily: SERIF,
                       fontSize: "clamp(1.14rem,3.9vw,1.28rem)", fontWeight: 600,
                       color: pal.ink, lineHeight: 1.3, marginBottom: "0.3rem",
                       letterSpacing: "-0.015em" }}>
          {label}
        </span>
        {/* THE MECHANISM IS NOT A HEADLINE. On the third question all four
            of these notes are two or three lines long and all four were set
            in the accent colour, so the screen came out as four orange
            paragraphs under four orange discs. The arrow keeps the colour,
            which is what ties the note to the card; the words it introduces
            are a note, so they are set like one. */}
        <span style={{ display: "block",
                       fontFamily: mono ? MONO : "inherit",
                       fontSize: mono ? "max(12.4px, 0.8rem)" : "0.98rem",
                       letterSpacing: mono ? "0.03em" : "0",
                       color: pal.ink2, lineHeight: 1.52 }}>
          {mono ? <><span style={{ color: col, fontWeight: 700 }}>&rarr;</span> {note}</> : note}
        </span>
      </span>
      {/* It is a door. Nothing on these cards said so, and the one on the
          ladder before it did not need to because a rung is a rung. */}
      <span aria-hidden="true"
            style={{ flexShrink: 0, fontFamily: MONO, fontSize: "1.1rem", fontWeight: 700,
                     color: col, opacity: on ? 1 : 0.55,
                     transform: on ? "translateX(2px)" : "none",
                     transition: "opacity 0.15s, transform 0.15s" }}>
        &rarr;
      </span>
    </motion.button>
  )
}

// ── one reason, as a card of its own ────────────────────────────────────────
// A card per reason in that reason's colour: a cap along the top, the mark
// filled with the hue, a wash of it behind the words, and the consequence
// in the note set in the hue so the eye lands on what the choice DOES. Two
// columns on a wide screen, where four long cards in a stack read as a
// form; one on a phone.
function GoalCard({ i, T, g, onClick }) {
  const { pal, dark } = T
  const col = textSafe(g.hue, dark)
  const [on, setOn] = useState(false)
  const at = g.em ? g.does.indexOf(g.em) : -1
  const note = at < 0 ? g.does : (
    <>
      {g.does.slice(0, at)}
      <strong style={{ color: col, fontWeight: 700 }}>{g.em}</strong>
      {g.does.slice(at + g.em.length)}
    </>
  )
  return (
    <motion.button type="button"
      initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.05 + i * 0.06 }}
      whileTap={{ scale: 0.985 }}
      onMouseEnter={() => setOn(true)} onMouseLeave={() => setOn(false)}
      onFocus={() => setOn(true)} onBlur={() => setOn(false)}
      onClick={onClick}
      className="onb-goal"
      style={{ position: "relative", overflow: "hidden", width: "100%", textAlign: "left",
               cursor: "pointer", borderRadius: 18, minHeight: 92,
               background: `linear-gradient(150deg, ${col}${on ? "24" : "14"} 0%, ${col}08 45%, ${pal.card} 85%)`,
               border: `1.5px solid ${on ? col : col + "47"}`,
               padding: "1.25rem 1.15rem 1.1rem",
               display: "flex", alignItems: "flex-start", gap: "0.95rem",
               boxShadow: on ? `0 14px 30px ${col}2e` : `0 5px 16px ${col}14`,
               transform: on ? "translateY(-2px)" : "none",
               transition: "background 0.18s, border-color 0.18s, transform 0.18s, box-shadow 0.18s" }}>
      <span aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, top: 0, height: 4,
             background: `linear-gradient(90deg, ${col}, ${col}99)` }}/>
      <span aria-hidden="true"
            style={{ flexShrink: 0, width: "3rem", height: "3rem", borderRadius: 15,
                     background: `linear-gradient(145deg, ${col}, ${col}d9)`,
                     boxShadow: `0 4px 12px ${col}4d`,
                     display: "grid", placeItems: "center" }}>
        <Glyph id={g.id} col="#fffdf8" size={27} />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontFamily: SERIF,
                       fontSize: "clamp(1.16rem,3.9vw,1.3rem)", fontWeight: 600,
                       color: pal.ink, lineHeight: 1.28, marginBottom: "0.45rem",
                       letterSpacing: "-0.015em" }}>
          {g.label}
        </span>
        <span style={{ display: "flex", gap: "0.45rem", fontSize: "1rem",
                       color: pal.ink2, lineHeight: 1.5 }}>
          <span aria-hidden="true" style={{ color: col, fontWeight: 800 }}>&rarr;</span>
          <span>{note}</span>
        </span>
      </span>
    </motion.button>
  )
}

// ── what Pi makes of the answer ─────────────────────────────────────────────
// A paragraph floating beside a figure with a button under it, and nothing
// around any of it. Simone: "questo messaggio del coach presentato cosi e
// orrendo." It is the standard coach panel now, and when the reader named a
// rung it is followed by the thing the old screen was missing entirely: the
// line they said they could not do, worked. Telling somebody they cannot do
// something and then moving on is the behaviour this whole project argues
// against, and it was happening on our own screen.
function Reaction({ T, react, step, onGo }) {
  const { pal, dark } = T
  // The question vanishes and a different thing takes its place, which a
  // screen reader has no way of noticing on its own.
  const r = react.rung != null ? LADDER[react.rung]
          : react.top ? TOP : null

  // ── A SENTENCE DOES NOT NEED A SCREEN AND A PRESS ─────────────────────
  // After the ladder this panel carries a worked solution of the very line
  // the reader pointed at, which is worth stopping for and is the best
  // thing in the whole flow. After the other two it carries one sentence of
  // Pi's and a button, which is a screen and a tap spent on four seconds of
  // reading. So when there is no card, the line is shown, read, and the
  // flow moves on by itself. Pressing still moves it on at once, and
  // nothing is removed: the words are the same words.
  useEffect(() => {
    if (r) return
    const words = String(react.says || "").trim().split(/\s+/).length
    const ms = Math.min(7000, Math.max(2600, words * 260))
    const t = setTimeout(() => { try { onGo() } catch {} }, ms)
    return () => clearTimeout(t)
  }, [r, react, onGo])
  const cat = r ? textSafe(CAT_COLOR[r.cat] || pal.warm, dark) : null
  return (
    <motion.div {...slide} role="status" aria-live="polite">
      <PiPanel T={T} mood={react.mood} text={react.says} size={70} big />

      {r && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
          style={{ marginTop: "1.7rem", borderRadius: 20, background: pal.card,
                   borderStyle: "solid", borderWidth: 1.5, borderColor: `${cat}3d`,
                   overflow: "hidden",
                   boxShadow: `0 10px 30px ${pal.ink}0a` }}>

          {/* THE FACE OF THE CARD. The question, set the way the ladder set
              it, so the reader recognises the thing they just pointed at
              rather than reading it again from scratch. */}
          <div style={{ padding: "1.25rem 1.45rem 1.35rem",
                        background: `linear-gradient(135deg, ${cat}1f 0%, ${cat}0d 55%, ${cat}05 100%)`,
                        borderBottomStyle: "solid", borderBottomWidth: 1,
                        borderBottomColor: `${cat}2e` }}>
            {/* THE MARK, FILLED, AS THE THING THE EYE LANDS ON. The card
                opened with two lines of small brown capitals and a pale
                outlined pill, which is three labels and no object. Simone:
                esteticamente questa cosa e bruttissima, tutta bianca, non mi
                ricade l'attenzione su nulla. The discipline's own drawn mark
                on its own colour is what the catalogue and the six choices
                two taps ago both use, so the reader already knows what a
                filled disc in that hue means. */}
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem",
                          marginBottom: "0.85rem" }}>
              <span aria-hidden="true"
                    style={{ width: "2.6rem", height: "2.6rem", borderRadius: 13, flexShrink: 0,
                             background: cat, display: "grid", placeItems: "center",
                             boxShadow: `0 3px 10px ${cat}45` }}>
                <Glyph id={String(r.cat).toLowerCase()} col="#fffdf8" size={24} />
              </span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontFamily: MONO, fontSize: "max(12.4px, 0.84rem)",
                               // 0.1em, not 0.16: at 320 "THE ONE YOU POINTED
                               // AT" left "AT" alone on a second line.
                               letterSpacing: "0.1em", textTransform: "uppercase",
                               fontWeight: 600, color: cat, lineHeight: 1.3 }}>
                  {react.top ? L("Nothing on that ladder stopped you", "Niente su quella scala ti ha fermato") : L("The one you pointed at", "Quella che hai indicato")}
                </span>
                <span style={{ display: "block", fontFamily: MONO, fontSize: "max(12.4px, 0.8rem)",
                               letterSpacing: "0.12em", textTransform: "uppercase",
                               fontWeight: 600, color: pal.ink2, marginTop: "0.15rem" }}>
                  {catName(r.cat)}
                </span>
              </span>
            </div>
            <div style={{ fontFamily: MONO, fontSize: "0.9rem", letterSpacing: "0.1em",
                          textTransform: "uppercase", fontWeight: 600, color: cat,
                          marginBottom: "0.45rem" }}>
              {r.ask}
            </div>
            <div style={{ fontFamily: MONO, fontSize: "clamp(1.18rem,4.2vw,1.5rem)",
                          color: pal.ink, lineHeight: 1.4 }}>
              {r.expr}
            </div>
          </div>

          {react.top ? (
            <div style={{ padding: "1.35rem 1.45rem 1.5rem" }}>
              <div style={{ borderRadius: 14, padding: "0.85rem 1rem 0.9rem",
                            marginBottom: "1rem",
                            background: `${cat}0f`,
                            borderStyle: "solid", borderWidth: 1, borderColor: `${cat}2e`,
                            borderLeftWidth: 3, borderLeftColor: cat }}>
                <Lbl col={cat}>{L("One nudge, and no more than one", "Un indizio, e non più di uno")}</Lbl>
                <p style={{ margin: 0, fontSize: "1.08rem", color: pal.ink,
                            lineHeight: 1.65 }}>
                  {r.nudge}
                </p>
              </div>
              <p style={{ margin: 0, fontSize: "1.04rem", color: pal.ink2,
                          lineHeight: 1.7 }}>
                {r.home}
              </p>
            </div>
          ) : (
            <div style={{ padding: "1.35rem 1.45rem 1.5rem" }}>
              {/* THE WORKING IS A CLIMB, ON THE SAME RAIL AS THE LADDER.
                  It was one paragraph of prose with the answer in a box under
                  it: correct, and flat. A derivation is a sequence of moves,
                  each one leaving something behind, and the screen already
                  has a way of drawing a sequence that the reader met two
                  taps ago. Each step says what you do on the left of the
                  rail and what you are left with underneath it, and the last
                  node is filled because that one is the arrival. */}
              <Lbl col={cat}>{L("How it goes", "Come si fa")}</Lbl>
              <div style={{ marginBottom: "1.5rem" }}>
                {r.steps.map((st, i) => {
                  const last = i === r.steps.length - 1
                  return (
                    <div key={i} style={{ display: "flex", alignItems: "stretch",
                                          gap: "0.95rem" }}>
                      <span aria-hidden="true"
                        style={{ width: "1.6rem", flexShrink: 0, display: "flex",
                                 flexDirection: "column", alignItems: "center" }}>
                        <span style={{ flex: "0 0 0.35rem", width: 2,
                                       background: i ? `${cat}59` : "transparent" }} />
                        <span style={{ width: 24, height: 24, borderRadius: "50%",
                                       flexShrink: 0, display: "flex",
                                       alignItems: "center", justifyContent: "center",
                                       fontFamily: MONO, fontSize: "max(12.4px, 0.82rem)", fontWeight: 600,
                                       borderStyle: "solid", borderWidth: 1.5,
                                       borderColor: cat,
                                       background: last ? cat : `${cat}16`,
                                       color: last ? "#fff" : cat }}>
                          {i + 1}
                        </span>
                        <span style={{ flex: 1, width: 2,
                                       background: last ? "transparent" : `${cat}59` }} />
                      </span>
                      <span style={{ flex: 1, minWidth: 0,
                                     padding: last ? "0.1rem 0 0" : "0.1rem 0 1.05rem" }}>
                        <span style={{ display: "block", fontSize: "1.04rem",
                                       color: pal.ink, lineHeight: 1.6,
                                       marginBottom: "0.4rem" }}>
                          {st.do}
                        </span>
                        <span style={{ display: "inline-block",
                                       fontFamily: st.word ? SERIF : MONO,
                                       fontStyle: st.word ? "italic" : "normal",
                                       fontWeight: st.word ? 500 : 400,
                                       fontSize: last ? "clamp(1.1rem,3.9vw,1.3rem)"
                                                      : "clamp(0.98rem,3.4vw,1.1rem)",
                                       color: pal.ink, lineHeight: 1.45,
                                       // THE MATHEMATICS WEARS THE COLOUR.
                                       // Every step but the last put what you
                                       // are left with in a grey box, so the
                                       // one part of this card that is
                                       // actually mathematics was the one
                                       // part with no colour in it at all.
                                       background: last ? `${cat}1f` : `${cat}0f`,
                                       borderStyle: "solid",
                                       borderWidth: last ? 1.5 : 1,
                                       borderColor: last ? `${cat}5c` : `${cat}30`,
                                       borderRadius: 11,
                                       padding: last ? "0.6rem 0.95rem" : "0.4rem 0.72rem" }}>
                          {st.get}
                        </span>
                      </span>
                    </div>
                  )
                })}
              </div>

              {/* AND THE REASON IS THE POINT OF THE WHOLE CARD, so it is
                  not a grey paragraph under a label. It is the one thing
                  here a reader could not have got from the answer, and this
                  project's own voice for a line somebody should act on is a
                  tinted block with a rail down its left edge. Full ink, at
                  reading size. */}
              <div style={{ borderRadius: 14, padding: "0.85rem 1rem 0.9rem",
                            background: `${cat}0f`,
                            borderStyle: "solid", borderWidth: 1, borderColor: `${cat}2e`,
                            borderLeftWidth: 3, borderLeftColor: cat }}>
                <Lbl col={cat}>{L("Why it is that", "Perché è così")}</Lbl>
                <p style={{ margin: 0, fontSize: "1.06rem", color: pal.ink,
                            lineHeight: 1.65 }}>
                  {r.idea}
                </p>
              </div>
            </div>
          )}
        </motion.div>
      )}

      {/* FULL WIDTH ON A PHONE, because of what is around it. Measured at
          390 after answering the second question: Pi's reply, this button at
          110px wide, and then five hundred pixels of empty paper under it.
          A small control alone on an almost empty screen reads as something
          unfinished; the width makes it the obvious thing to press, and it
          is the only thing on the screen to press. */}
      <div className="onb-go" style={{ marginTop: "2rem" }}>
        <Btn T={T} tone="warm" onClick={onGo}>
          {step === 2 ? L("Show me the season", "Mostrami la stagione") : L("Go on", "Avanti")}
        </Btn>
      </div>
    </motion.div>
  )
}

function Lbl({ col, children }) {
  return (
    <div style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.82rem)", letterSpacing: "0.16em",
                  textTransform: "uppercase", fontWeight: 600, color: col,
                  marginBottom: "0.45rem" }}>
      {children}
    </div>
  )
}

// Where the reader stopped, with the Italian article it needs after "fermato".
const IT_AT = ["all'equazione lineare", "alla scomposizione", "ai tre valori trigonometrici",
               "all'equazione logaritmica", "alla derivata", "alla dimostrazione"]

// ── the season ──────────────────────────────────────────────────────────────
function Season({ season, T, pending, onStart, rung, field, goal, onRedo }) {
  const { pal, warmT, sageT, sandT } = T
  const { opening, build, match, first, order, weakLine } = season
  const matchMeta = CHAPTERS[match] || { name: "", short: "", cat: "Foundations", icon: "" }
  const firstMeta = CHAPTERS[first] || { name: "", short: "", cat: "Algebra", icon: "" }
  const pendingMeta = pending && pending !== first ? CHAPTERS[pending] : null

  const skills = season.modules.reduce((t, n) => t + (CHAPTER_SIZE[n] || 0), 0)
  const fields = new Set(season.modules.map(n => (CHAPTERS[n] || {}).cat).filter(Boolean)).size
  const stats = [
    { k: L("chapters", "capitoli"), n: season.modules.length, col: sageT, raw: pal.sage },
    { k: L("skills to earn", "abilità da conquistare"), n: skills, col: sandT, raw: pal.sand },
    { k: L("of the six disciplines", "delle sei discipline"), n: fields, col: warmT, raw: pal.warm },
  ]

  // WHERE THE OPENING CAME FROM, SAID OUT LOUD.
  // The ladder decides the first three chapters and the season never
  // mentioned it, so the one question that took the most thought was the
  // one with no visible consequence anywhere in the result.
  const fromLadder = rung === "all"
    ? L("Nothing on the ladder stopped you, so the opening starts at the deep end.",
        "Niente sulla scala ti ha fermato, quindi l'apertura parte dal fondo.")
    : typeof rung === "number"
      ? L(`You stopped at ${(LADDER[rung] || {}).name || "the line you pointed at"}, and that is what sets the opening.`,
          `Ti sei fermato ${IT_AT[rung] || "alla riga che hai indicato"}, ed è questo che decide l'apertura.`)
      : null
  const fieldName = (FIELDS.find(f => f.id === field) || {}).name
  const back = [
    rung === "all" ? L("nothing on that ladder stopped you", "niente su quella scala ti ha fermato")
                   : L(`you stopped at ${(LADDER[rung] || {}).name || "the line you pointed at"}`,
                       `ti sei fermato ${IT_AT[rung] || "alla riga che hai indicato"}`),
    fieldName ? L(`you want ${fieldName.toLowerCase()}`, `hai scelto ${fieldName.toLowerCase()}`) : null,
    GOAL_CLAUSE[goal] || null,
  ].filter(Boolean)
  const CLOSING_SAID = L("That is your season. Nothing in it is locked, and I am in every chapter of it with you.",
                         "Questa è la tua stagione. Niente è bloccato, e io sono con te in ogni capitolo.")
  const closing = back.length === 3
    ? L(`So: ${back[0]}, ${back[1]}, and ${back[2]}. This is what those three add up to. Nothing in it is locked, and I am in every chapter of it with you.`,
        `Quindi: ${back[0]}, ${back[1]}, e ${back[2]}. Ecco cosa danno queste tre cose insieme. Niente è bloccato, e io sono con te in ogni capitolo.`)
    : L("Nothing in here is locked and nothing is a wall. This is the road I would take, and I am in every chapter of it with you.",
        "Qui dentro niente è bloccato e niente è un muro. Questa è la strada che prenderei io, e sono con te in ogni capitolo.")

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}>
      <div style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.88rem)", letterSpacing: "0.22em",
                    textTransform: "uppercase", color: sandT, fontWeight: 600,
                    marginBottom: "0.9rem" }}>
        {L("Your season", "La tua stagione")}
      </div>
      <h2 style={{ fontFamily: SERIF, fontSize: "clamp(1.95rem,6.6vw,2.6rem)",
                   fontWeight: 400, color: pal.ink, lineHeight: 1.14,
                   letterSpacing: "-0.03em", margin: "0 0 0.85rem", textWrap: "balance" }}>
        {L(<>{season.modules.length === 8 ? "Eight" : season.modules.length} chapters, and{" "}
          <span style={{ color: warmT, fontStyle: "italic", whiteSpace: "nowrap" }}>{matchMeta.name}</span>{" "}
          at the end of them.</>,
          <>{season.modules.length === 8 ? "Otto" : season.modules.length} capitoli, e alla fine{" "}
          <span style={{ color: warmT, fontStyle: "italic" }}>{chName(matchMeta, match)}</span>.</>)}
      </h2>
      {/* TWO PARAGRAPHS, NOT ONE. This is the payoff of the three taps and
          it was arriving as a single eight-line block on a phone, which is
          the shape a reader skips. The break falls where the subject
          changes: what the answers decided, and then what they did not. */}
      <p style={{ fontSize: "clamp(1.06rem,3.5vw,1.16rem)", color: pal.ink2,
                  lineHeight: 1.7, margin: "0 0 0.85rem", maxWidth: "38rem" }}>
        {fromLadder ? `${fromLadder} ` : ""}{order}
      </p>
      <p style={{ fontSize: "clamp(1.06rem,3.5vw,1.16rem)", color: pal.ink2,
                  lineHeight: 1.7, margin: "0 0 1.5rem", maxWidth: "38rem" }}>
        {L(<>{weakLine ? `And ${weakLine}. ` : ""}The other fourteen stay open the whole
        time; this is the order I would take them in, not a gate.</>,
          <>{weakLine ? `E ${weakLine}. ` : ""}Gli altri quattordici restano aperti tutto il
        tempo: questo è l'ordine in cui li prenderei io, non un cancello.</>)}
      </p>

      {/* THREE FACTS, COUNTED RATHER THAN CLAIMED.
          A plan that says only "eight chapters" is a number the reader cannot
          weigh. How many skills it actually contains and how much of the
          catalogue it crosses are both known exactly, so they are printed:
          a season you can size is a season you can decide about. */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.55rem",
                    marginBottom: "2.2rem" }}>
        {stats.map(st => (
          <span key={st.k}
            style={{ display: "inline-flex", alignItems: "baseline", gap: "0.42rem",
                     fontFamily: MONO, fontSize: "max(12.4px, 0.86rem)", letterSpacing: "0.1em",
                     textTransform: "uppercase", fontWeight: 600,
                     color: st.col, background: `${st.raw}14`,
                     borderStyle: "solid", borderWidth: 1, borderColor: `${st.raw}33`,
                     borderRadius: 999, padding: "0.5rem 0.9rem" }}>
            <b style={{ fontSize: "0.92rem", fontWeight: 700 }}>{st.n}</b>
            {st.k}
          </span>
        ))}
      </div>

      <Block label={L("The opening", "L'apertura")} note={L("three that start where you stopped", "tre che partono da dove ti sei fermato")}
             col={sageT} T={T} ns={opening} start={0} />
      <Block label={L("The build", "La costruzione")} note={L("four that stand on the opening", "quattro che poggiano sull'apertura")}
             col={sandT} T={T} ns={build} start={opening.length} />
      <Block label={L("The match", "La partita")} note={L("what the other seven are for", "lo scopo degli altri sette")}
             col={warmT} T={T} ns={[match]} start={opening.length + build.length} big />

      {/* A PLAN WITH NO END CONDITION IS A LIST WITH A FULL STOP.
          The season said where to start and what order to go in and never
          said how anybody would know they had arrived, which is the one
          thing that turns eight chapters into a season. */}
      <p style={{ margin: "-1.1rem 0 2.1rem", paddingLeft: "0.1rem",
                  fontSize: "1.04rem", color: pal.ink2, lineHeight: 1.7,
                  maxWidth: "36rem" }}>
        {L(<>The season is over the day you can open{" "}
        <b style={{ color: warmT, fontWeight: 700 }}>{matchMeta.name}</b>{" "}
        and not be out of your depth.</>,
          <>La stagione finisce il giorno in cui apri{" "}
        <b style={{ color: warmT, fontWeight: 700 }}>{chName(matchMeta, match)}</b>{" "}
        e non ti senti fuori dalla tua portata.</>)}
      </p>

      {/* The one thing that is reachable tonight. A season with no first move
          is a wish, and the gap between a plan and a first session is where
          almost every plan dies. */}
      <div style={{ borderStyle: "solid",
                    borderTopWidth: 1.5, borderRightWidth: 1.5, borderBottomWidth: 1.5,
                    borderTopColor: pal.bdr, borderRightColor: pal.bdr,
                    borderBottomColor: pal.bdr,
                    borderLeftWidth: 5, borderLeftColor: warmT,
                    borderRadius: 18,
                    background: `linear-gradient(100deg, ${pal.warm}18 0%, ${pal.warm}08 60%, ${pal.warm}00 100%)`,
                    padding: "1.3rem 1.45rem", margin: "0.6rem 0 2rem" }}>
        <div style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.86rem)", letterSpacing: "0.2em",
                      textTransform: "uppercase", color: warmT, fontWeight: 600,
                      marginBottom: "0.6rem" }}>
          {L("Tonight", "Stasera")}
        </div>
        <p style={{ margin: 0, fontFamily: SERIF, fontWeight: 400,
                    fontSize: "clamp(1.18rem,4vw,1.4rem)", color: pal.ink,
                    lineHeight: 1.45, letterSpacing: "-0.015em" }}>
          {L(<>Open <b style={{ fontWeight: 700 }}>{firstMeta.name}</b> and reach the end
          of it. One sitting, and the first target is done.</>,
             <>Apri <b style={{ fontWeight: 700 }}>{chName(firstMeta, first)}</b> e arriva fino
          in fondo. Una sessione, e il primo obiettivo è fatto.</>)}
        </p>
      </div>

      {/* SAID, NOT ONLY SHOWN. The line on screen is built from the
          reader's three answers, so there is no recording of it and it was
          the one silent line of the whole flow, holding the voice for six
          seconds into the training ground behind it. What he SAYS is the
          part of it that is the same for everybody, which is recorded. */}
      <PiPanel T={T} mood="challenge" size={62} wait text={closing}
        say={back.length === 3 ? CLOSING_SAID : null} />

      {/* ONE DOOR, AND IT LEADS HOME. There were two, "Start with X" and
          "Take me to the chapters", and both dropped a reader who had been
          on the site for two minutes into the middle of the training. Simone:
          after the introduction, send them to the home page first, so they
          can read, and from there one button takes them to the chapters. */}
      <div style={{ marginTop: "2.2rem", display: "grid" }}>
        <Btn T={T} tone="warm" wide onClick={() => onStart(null)}>
          {L("Go to the home page", "Vai alla home")}
        </Btn>
        <p style={{ margin: "0.8rem 0 0", textAlign: "center", color: pal.ink2,
                    fontSize: "1rem", lineHeight: 1.55 }}>
          {L(<>Your season is waiting there, and one button opens{" "}
          <b style={{ color: pal.ink, fontWeight: 700 }}>{firstMeta.name}</b>.</>,
             <>La tua stagione ti aspetta lì, e un pulsante apre{" "}
          <b style={{ color: pal.ink, fontWeight: 700 }}>{chName(firstMeta, first)}</b>.</>)}
        </p>
      </div>
      <div style={{ marginTop: "1.2rem", display: "flex", justifyContent: "center",
                    gap: "1.4rem", flexWrap: "wrap" }}>
        <button onClick={onRedo}
          style={{ background: "none", border: "none", color: pal.ink2,
                   fontSize: "0.98rem", cursor: "pointer", textDecoration: "underline",
                   textUnderlineOffset: "3px", fontFamily: "inherit",
                   minHeight: 46, padding: "0.5rem 0.6rem" }}>
          {L("Change an answer", "Cambia una risposta")}
        </button>
      </div>
      {pendingMeta && (
        <div style={{ marginTop: "0.2rem", textAlign: "center" }}>
          <button onClick={() => onStart(pending)}
            style={{ background: "none", border: "none", color: pal.ink2,
                     fontSize: "0.98rem", cursor: "pointer", textDecoration: "underline",
                     textUnderlineOffset: "3px", fontFamily: "inherit",
                     minHeight: 46, padding: "0.5rem 0.6rem" }}>
            {L(<>Or open {pendingMeta.name}, the one you pressed</>, <>Oppure apri {chName(pendingMeta, pending)}, quello che avevi scelto</>)}
          </button>
        </div>
      )}
    </motion.div>
  )
}

function Block({ label, note, col, T, ns, big, start = 0 }) {
  const { pal, dark } = T
  return (
    <div style={{ marginBottom: big ? "2.1rem" : "1.8rem" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.7rem",
                    marginBottom: "0.85rem", flexWrap: "wrap" }}>
        <span style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.88rem)", letterSpacing: "0.17em",
                       textTransform: "uppercase", color: col, fontWeight: 600 }}>
          {label}
        </span>
        <span aria-hidden="true"
              style={{ height: 2, width: "1.5rem", background: col, opacity: 0.6,
                       borderRadius: 2 }} />
        <span style={{ fontSize: "0.98rem", color: pal.ink2 }}>{note}</span>
      </div>

      {/* One column, not a grid. Two columns put chapter three under chapter
          one and left a hole beside it, and more than that: a plan read left
          to right and then wrapped does not say in which order the chapters
          come, which is the only thing a plan is for. */}
      <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
        {ns.map((n, i) => {
          const m = CHAPTERS[n]
          if (!m) return null
          const c = textSafe(CAT_COLOR[m.cat] || "#8b5e3c", dark)
          return (
            <motion.div key={n}
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.06 * i }}
              style={{ display: "flex", alignItems: "center", gap: "1rem",
                       background: big
                         ? `linear-gradient(100deg, ${pal.warm}1c 0%, ${pal.warm}0a 65%, ${pal.warm}00 100%)`
                         : pal.card,
                       borderStyle: "solid",
                       borderTopWidth: 1, borderRightWidth: 1, borderBottomWidth: 1,
                       borderTopColor: pal.bdr, borderRightColor: pal.bdr,
                       borderBottomColor: pal.bdr,
                       borderLeftWidth: 5, borderLeftColor: c,
                       borderRadius: 15, padding: big ? "1.4rem 1.35rem" : "1rem 1.1rem" }}>

              {/* The position in the season, not the chapter number. Those are
                  two different numbers and the card carries both: this one
                  says when, the mono line underneath says which.
                  Outlined rather than filled: a filled node puts white on
                  sand and white on warm at ten pixels, which measures 2.6:1
                  and 3.9:1, and a number nobody can read is not a number. */}
              <span aria-hidden="true"
                style={{ width: big ? 42 : 32, height: big ? 42 : 32, borderRadius: "50%",
                         flexShrink: 0, display: "flex", alignItems: "center",
                         justifyContent: "center", color: col,
                         borderStyle: "solid", borderWidth: 1.5, borderColor: col,
                         background: `${col}16`, fontWeight: 600,
                         fontFamily: MONO, fontSize: big ? "1rem" : "0.88rem" }}>
                {big ? "⚑" : start + i + 1}
              </span>

              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: "block", fontFamily: SERIF,
                               fontSize: big ? "clamp(1.4rem,4.6vw,1.62rem)" : "1.16rem",
                               fontWeight: 600, color: pal.ink, lineHeight: 1.28,
                               letterSpacing: "-0.015em" }}>
                  {chName(m, n)}
                </span>
                <span style={{ display: "block", fontFamily: MONO, fontSize: "max(12.4px, 0.82rem)",
                               letterSpacing: "0.13em", textTransform: "uppercase",
                               fontWeight: 600, color: c, marginTop: "0.3rem" }}>
                  {String(n).padStart(2, "0")} &middot; {catName(m.cat)}
                </span>
              </span>

              <span aria-hidden="true"
                    style={{ fontSize: big ? "2rem" : "1.35rem", flexShrink: 0 }}>
                {m.icon}
              </span>
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}
