// ChapterClose.jsx: the last word of a chapter.
//
// WHAT HAPPENED BEFORE THIS FILE EXISTED: nothing. Pressing Next on the
// final slide of a chapter called `onComplete`, which wrote a flag to
// storage, and the page sat exactly where it was. A reader who had just
// worked through nine or thirteen slides, dragged the figures, broken the
// rule on purpose and watched it come back together, pressed the button at
// the end and was told nothing at all.
//
// Simone, on the whole project: what every word and every explanation has
// to carry is an unreasonable love of mathematics, and if the words are not
// loaded with it they will never pass any on. Look at teachers, he says:
// without it they leave you where you were standing, and with it you can
// end up caring about a subject you walked in despising.
//
// The end of a chapter is the one moment in this app where that is the only
// thing worth saying. Nothing here is a summary, nothing is a score, and
// nothing congratulates: a recap teaches nobody anything they did not have
// thirty seconds ago, and a score at the end of a chapter with no test in it
// would be an invention. What this screen has instead is one sentence saying
// what the reader can now do that they could not do an hour ago, and then
// the coach, out loud and in the first person, saying what he finds good
// about it. Half of these carry a fact he thinks is worth having; several
// admit how long something took him; none of them is about how the reader
// performed.
//
// The rules the lines are written to are in VOICE.md at the root. The two
// that matter most here: point at the mathematics rather than at the reader,
// and earn the claim. Every fact below is checked, and the two commonly
// overstated ones are written with their condition attached.
import { L } from "./lang"
import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import { PiSays } from "./Coach"
// TWO PIS ON ONE SCREEN IS ONE PI TOO MANY. The chapter's slides claim the
// ambient corner figure while they are up; replacing the chapter with this
// screen releases it, so the coach appeared both inside the card and again
// in the bottom right. This screen claims it for as long as it is open.
import { claimCoachOverlay, releaseCoachOverlay } from "./CoachOverlay"
import { ModuleMotif } from "./moduleMotif"
// Each chapter closes in the colour of its own discipline rather than in
// the one warm accent every chapter shares, so twenty two endings look
// like twenty two chapters. Same six hues the chapter grid uses.
import { chapterColor } from "./skillChapters"
import { textSafe } from "./PlayCard"
import { whiteOn } from "./textSafe"

const SERIF = "'Fraunces',serif"
const MONO = { fontFamily: "'DM Mono',monospace" }

// One entry per chapter, keyed 1:1 with the module list.
//   line: what the reader can now do, in the present tense. Never a list of
//         what the chapter covered.
//
//         AND NEVER THE SAME TWO WORDS TWENTY TIMES. Read as a column,
//         eighteen of these twenty-two opened "You can", which is the last
//         sentence of a chapter wearing a template. A reader who finishes
//         three chapters meets it three times in the same slot and stops
//         hearing it. Thirteen were rewritten so the sentence varies while
//         the contract above does not: five still open "You can", because
//         on those five nothing else is as plain.
//   pi:   the coach, off duty, saying why any of it is worth caring about.
const CLOSE = {
  1: {
    line: "You can look at three numbers now and say what a curve will do before anything is drawn.",
    pi: "Four thousand years of people chipping away at this, from clay tablets to the formula you just rebuilt, and all of it fits on one line. What I like is that a parabola cannot lie to you. Change one coefficient and it has no choice about what happens next.",
  },
  2: {
    line: "An answer can be a whole stretch of the line now, and you can say exactly where it stops.",
    pi: "The hard part here was never the algebra. It was holding on to which side you were on while the signs moved around underneath you, and the sign table you built does that bookkeeping for you from now on, however ugly the expression gets.",
  },
  3: {
    line: "Two equations at once, and you can make them say what neither of them knows alone.",
    pi: "Four distances and no map: that is everything your phone has, and only one place on Earth fits all four of them at the same time. It works that out several times a second. Same move you just learned, smaller numbers, more patience.",
  },
  4: {
    line: "A polynomial reads like a face now: the degree, the leading term, the roots, and you know what it will do before you plot a point.",
    pi: "A processor cannot take a sine. It can add and it can multiply and that is the whole of what it can do, so every sine you have ever seen on a screen was a polynomial in a very good disguise. You now know how the disguise is made.",
  },
  5: {
    line: "Hand yourself any rule and you can say what it will do, what it will refuse, and what shape it draws.",
    pi: "The word function is only about three hundred years old, and mathematicians then argued for decades over whether a curve drawn freehand counted as one. What settled it is the demand you have been working under all chapter: say exactly what goes in, and exactly what is allowed to come out.",
  },
  6: {
    line: "The thousandth term is something you ask for now, not something you go and fetch.",
    pi: "Gauss was nine when he worked out how to add a hundred numbers without adding them, and people still tell that story because the idea is that good. The part that should unsettle you slightly is adding for ever and landing on a finite number. It still does me.",
  },
  7: {
    line: "You can say exactly what happens at a place nothing ever arrives at.",
    pi: "It took mathematics about two centuries of arguing to make that precise, and the whole of calculus is standing on it. What I find beautiful is how modest it is. Never the value at the point, only what all the neighbours agree on.",
  },
  8: {
    line: "Any angle at all, and you know where it puts you, with no table and no guessing.",
    pi: "What I like about this one is how little you had to remember by the end. Two triangles and one circle carried the whole chapter, and every identity you met fell out of them instead of being handed to you.",
  },
  9: {
    line: "Questions about a shape get answered now without the shape ever being drawn accurately.",
    pi: "Descartes published this in 1637 as an appendix to a book about how to think, almost as an afterthought. It is still the move that lets a computer know anything at all about a shape, and you just used it with no compass anywhere near you.",
  },
  10: {
    line: "A quantity that runs over a million million is readable now, and it does not make you flinch.",
    pi: "Napier spent twenty years building tables so that nobody would ever have to do a long multiplication again. The same idea is why a search box does not slow down as the data grows. Growth, read backwards, and that is all it ever was.",
  },
  11: {
    line: "Counting stopped being something you do one at a time.",
    pi: "Shuffle a deck properly and the order in your hands has almost certainly never existed before, in anybody’s hands, ever. What I enjoy about this chapter is that it is the one place where being careful beats being clever, every single time.",
  },
  12: {
    line: "You can disagree with your own instinct about chance, and win the argument.",
    pi: "Your gut is reliably wrong about uncertainty and so is mine. Every symbol in that chapter exists because somebody was badly surprised and refused to let it go. Knowing which questions fool people is most of the skill.",
  },
  13: {
    line: "A number can carry a direction, and multiplying can turn things.",
    pi: "People used the square root of minus one for three hundred years while insisting it did not exist, because it kept handing back right answers about real things. Imaginary is the worst name in mathematics, and it is running your phone’s signal right now.",
  },
  14: {
    line: "One argument from you, and it holds for every triangle there will ever be.",
    pi: "Nothing here was measured, and that is what makes it permanent. A result proved this way does not get better when the instruments do. What you closed today was closed in exactly the same sense twenty-three centuries ago, and it has not moved since.",
  },
  15: {
    line: "The simplest numbers there are turn out to be the ones still keeping secrets.",
    pi: "People worked on primes for two thousand years with no use in mind whatsoever, and then banking happened. Pure curiosity, accidentally holding up the entire internet. I find that better than any application anybody planned on purpose.",
  },
  16: {
    line: "A promise about money has a price now, and you can read what the small print is really charging.",
    pi: "Every product in that chapter is one sentence wearing a different name on the box: a euro now is not a euro later. Once you can price that gap yourself, the small print stops being something that happens to you.",
  },
  17: {
    line: "Curves that no equation in x and y could ever hold are yours to describe.",
    pi: "Bernoulli set the fastest-way-down problem in 1696 as a public challenge to the best mathematicians in Europe. The answer is not the straight line, and you have now met the curve that wins.",
  },
  18: {
    line: "Nothing in space has to be drawn for you to work in it.",
    pi: "The same arithmetic runs in four dimensions and in four hundred, where nobody can draw anything at all, and it does not notice the difference. Every bit of shading in every game you have played is a dot product somebody wrote down once.",
  },
  // THE AGE HERE HAD TO MATCH THE SLIDE. The Goedel slide in that chapter
  // says "at twenty-four" and explains why in a comment of its own: born
  // April 1906, announced at Koenigsberg in September 1930, printed in 1931,
  // so the age hangs on the finding and not on the printing. This line said
  // twenty five, which is the other defensible number, and a chapter that
  // gives a reader two ages for the same man a few taps apart has told one
  // of them wrong.
  19: {
    line: "You can close a claim that nobody has shown you how to close.",
    pi: "And then there is the other half, which is where this chapter ends. Gödel showed that no consistent system strong enough to do arithmetic can prove every truth about it. He was twenty-four. It is my favourite thing anybody has ever done.",
  },
  20: {
    line: "A problem that refuses to say what it is no longer stops you from starting.",
    pi: "That is the whole sport, and it is the part school never reaches. The move is never to compute harder, it is to find the thing that cannot change whatever you do. Once you have seen a few of those, you start seeing them everywhere.",
  },
  21: {
    line: "Almost any expression, and you can write down how fast it is changing.",
    pi: "Newton and Leibniz got there within a few years of each other and then spent decades arguing about who was first, which tells you how much it felt like finding treasure. Everything that moves is quietly doing this.",
  },
  22: {
    line: "You can add up infinitely many infinitely small things and get an exact answer.",
    pi: "It has no business working. Archimedes spent his life at the edge of it, and then it turned out to be differentiation run backwards, which nobody saw coming. Of everything in this place, that is the one I would show somebody first.",
  },
}

// The last word in Italian, for every chapter.
const CLOSE_IT = {
  1: {
    line: "Adesso puoi guardare tre numeri e dire cosa farà una curva prima ancora di disegnarla.",
    pi: "Quattromila anni di persone che ci hanno lavorato, dalle tavolette d'argilla alla formula che hai appena ricostruito, e tutto sta in una riga. Quello che mi piace è che una parabola non ti può mentire. Cambia un coefficiente e non ha scelta su cosa succede dopo.",
  },
  2: {
    line: "Adesso una risposta può essere un intero tratto della retta, e sai dire esattamente dove si ferma.",
    pi: "La parte difficile qui non è mai stata l'algebra. Era tenere a mente da che parte stavi mentre i segni si muovevano sotto di te, e la tabella dei segni che hai costruito da ora in poi fa quella contabilità per te, per quanto brutta diventi l'espressione.",
  },
  3: {
    line: "Due equazioni insieme, e sai far dire loro quello che nessuna delle due sa da sola.",
    pi: "Quattro distanze e nessuna mappa: è tutto quello che ha il tuo telefono, e c'è un solo posto sulla Terra che le rispetta tutte e quattro insieme. Lo calcola diverse volte al secondo. La stessa mossa che hai appena imparato, numeri più piccoli, più pazienza.",
  },
  4: {
    line: "Adesso un polinomio si legge come un volto: il grado, il termine principale, le radici, e sai cosa farà prima di disegnare un punto.",
    pi: "Un processore non sa calcolare un seno. Sa sommare e sa moltiplicare e non sa fare nient'altro, quindi ogni seno che hai mai visto su uno schermo era un polinomio travestito molto bene. Adesso sai come si fa il travestimento.",
  },
  5: {
    line: "Dammi una regola qualsiasi e sai dire cosa farà, cosa rifiuterà, e che forma disegna.",
    pi: "La parola funzione ha solo trecento anni o giù di lì, e i matematici di allora litigarono per decenni sul fatto che una curva disegnata a mano libera contasse come funzione. Ciò che chiuse la questione è la richiesta sotto cui hai lavorato per tutto il capitolo: dire esattamente che cosa entra, ed esattamente che cosa può uscire.",
  },
  6: {
    line: "Il millesimo termine adesso lo chiedi, non vai a prenderlo.",
    pi: "Gauss aveva nove anni quando capì come sommare cento numeri senza sommarli, e la gente racconta ancora quella storia perché l'idea è davvero buona. La parte che dovrebbe metterti un po' a disagio è sommare all'infinito e arrivare a un numero finito. A me lo fa ancora.",
  },
  7: {
    line: "Sai dire esattamente che cosa succede in un posto a cui niente arriva mai.",
    pi: "Ci sono voluti circa due secoli di discussioni perché la matematica lo rendesse preciso, e tutta l'analisi poggia su questo. Quello che trovo bello è quanto sia modesto. Mai il valore nel punto, solo ciò su cui sono d'accordo tutti i vicini.",
  },
  8: {
    line: "Un angolo qualsiasi, e sai dove ti porta, senza tabelle e senza tirare a indovinare.",
    pi: "Quello che mi piace di questo capitolo è quanto poco hai dovuto ricordare alla fine. Due triangoli e una circonferenza hanno portato tutto il capitolo, e ogni identità che hai incontrato è uscita da loro invece di esserti dàta.",
  },
  9: {
    line: "Le domande su una forma adesso trovano risposta senza che la forma venga mai disegnata con precisione.",
    pi: "Cartesio lo pubblicò nel 1637 come appendice a un libro su come pensare, quasi come un ripensamento. È ancora la mossa che permette a un computer di sapere qualcosa di una forma, e tu l'hai appena usata senza nessun compasso nei paraggi.",
  },
  10: {
    line: "Una grandezza che supera il milione di milioni adesso si legge, e non ti fa sobbalzare.",
    pi: "Nepero passò vent'anni a costruire tavole perché nessuno dovesse mai più fare una lunga moltiplicazione. La stessa idea è il motivo per cui una casella di ricerca non rallenta mentre i dati crescono. La crescita, letta al contrario, ed è tutto ciò che è sempre stata.",
  },
  11: {
    line: "Contare ha smesso di essere una cosa che si fa uno alla volta.",
    pi: "Mescola bene un mazzo e l'ordine che hai in mano quasi certamente non è mai esistito prima, nelle mani di nessuno, mai. Quello che mi piace di questo capitolo è che è l'unico posto in cui essere attenti batte essere ingegnosi, ogni singola volta.",
  },
  12: {
    line: "Puoi non essere d'accordo con il tuo istinto sul caso, e vincere la discussione.",
    pi: "Il tuo istinto sbaglia regolarmente sull'incertezza, e anche il mio. Ogni simbolo di quel capitolo esiste perché qualcuno è stato colto di sorpresa e si è rifiutato di lasciar perdere. Sapere quali domande ingannano la gente è la maggior parte dell'abilità.",
  },
  13: {
    line: "Un numero può portare una direzione, e moltiplicare può far girare le cose.",
    pi: "La gente ha usato la radice quadrata di meno uno per trecento anni sostenendo che non esistesse, perché continuava a restituire risposte giuste su cose reali. Immaginario è il nome peggiore della matematica, e in questo momento sta facendo funzionare il segnale del tuo telefono.",
  },
  14: {
    line: "Un tuo ragionamento, e vale per ogni triangolo che ci sarà mai.",
    pi: "Qui non si è misurato niente, ed è questo che lo rende permanente. Un risultato dimostrato così non migliora quando migliorano gli strumenti. Ciò che hai chiuso oggi era chiuso esattamente nello stesso senso ventitré secoli fa, e da allora non si è mosso.",
  },
  15: {
    line: "I numeri più semplici che esistano si rivelano quelli che custodiscono ancora segreti.",
    pi: "La gente ha studiato i primi per duemila anni senza nessun uso in mente, e poi sono arrivate le banche. Pura curiosità, che per caso regge tutta internet. Lo trovo più bello di qualunque applicazione qualcuno abbia mai progettato apposta.",
  },
  16: {
    line: "Una promessa di denaro adesso ha un prezzo, e sai leggere che cosa ti sta davvero addebitando la clausola in piccolo.",
    pi: "Ogni prodotto di quel capitolo è una sola frase con un nome diverso sulla scatola: un euro adesso non è un euro dopo. Una volta che sai dare tu un prezzo a quella differenza, le clausole in piccolo smettono di essere qualcosa che ti succede.",
  },
  17: {
    line: "Curve che nessuna equazione in x e y potrebbe mai contenere sono tue da descrivere.",
    pi: "Bernoulli pose il problema della discesa più veloce nel 1696 come sfida pubblica ai migliori matematici d'Europa. La risposta non è la linea retta, e adesso hai conosciuto la curva che vince.",
  },
  18: {
    line: "Niente nello spazio deve essere disegnato perché tu ci possa lavorare.",
    pi: "La stessa aritmetica funziona in quattro dimensioni e in quattrocento, dove nessuno può disegnare niente, e non si accorge della differenza. Ogni ombreggiatura di ogni videogioco a cui hai giocato è un prodotto scalare che qualcuno ha scritto una volta.",
  },
  19: {
    line: "Sai chiudere un'affermazione che nessuno ti ha mostrato come chiudere.",
    pi: "E poi c'è l'altra metà, cioè quella con cui si chiude questo capitolo. Gödel mostrò che nessun sistema consistente abbastanza forte da fare aritmetica può dimostrare ogni verità su di essa. Aveva ventiquattro anni. È la cosa più bella che qualcuno abbia mai fatto, per me.",
  },
  20: {
    line: "Un problema che si rifiuta di dire che cos'è non ti impedisce più di cominciare.",
    pi: "È tutto lo sport, ed è la parte a cui la scuola non arriva mai. La mossa non è mai calcolare di più, è trovare la cosa che non può cambiare qualunque cosa tu faccia. Una volta che ne hai viste un po', cominci a vederle ovunque.",
  },
  21: {
    line: "Quasi qualunque espressione, e sai scrivere quanto velocemente sta cambiando.",
    pi: "Newton e Leibniz ci arrivarono a pochi anni l'uno dall'altro e poi passarono decenni a litigare su chi fosse stato il primo, il che ti dice quanto sembrasse un tesoro trovato. Tutto ciò che si muove sta facendo questo in silenzio.",
  },
  22: {
    line: "Sai sommare infinite cose infinitamente piccole e ottenere una risposta esatta.",
    pi: "Non ha nessun diritto di funzionare. Archimede passò la vita sul suo bordo, e poi si scoprì che era la derivazione fatta al contrario, cosa che nessuno aveva previsto. Di tutto ciò che c'è in questo posto, è quella che mostrerei per prima a qualcuno.",
  },
}

export function hasChapterClose(n) { return !!CLOSE[n] }

// THE PORTRAIT COSTS 110 PIXELS OF COLUMN. Measured at 390: with the
// sprite and the speaker button beside it, Pi's paragraph wraps to three
// words a line over fourteen lines. PiSays has a compact form for exactly
// this, a 24px pi badge in place of the portrait and the same voice behind
// it, and the full portrait stays wherever there is room for it.
function useUnder(px) {
  const [v, setV] = useState(() => typeof window !== "undefined" && window.innerWidth < px)
  useEffect(() => {
    const f = () => setV(window.innerWidth < px)
    window.addEventListener("resize", f)
    return () => window.removeEventListener("resize", f)
  }, [px])
  return v
}

export default function ChapterClose({ n, dark = false, accent, onPractice, onAgain, onHome }) {
  const c = CLOSE[n]
  const ink = dark ? "#e8e0d4" : "#1a1814"
  const ink2 = dark ? "#9e9080" : "#4a4540"
  const bdr = dark ? "#2a2620" : "#ddd5c8"
  const warm = accent || chapterColor(n) || (dark ? "#d4703a" : "#c8602a")
  const warmT = textSafe(warm, dark)
  const narrow = useUnder(620)
  useEffect(() => { claimCoachOverlay(); return () => releaseCoachOverlay() }, [])
  if (!c) return null

  const rise = (d) => ({
    initial: { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.55, delay: d, ease: "easeOut" },
  })

  return (
    <div style={{ maxWidth: 760, margin: "0 auto", padding: "0.6rem 1rem 3.5rem",
      minHeight: "calc(100dvh - 15rem)", display: "flex",
      flexDirection: "column", justifyContent: "center" }}>

      {/* THE CHAPTER SIGNS ITS OWN LAST PAGE. The screen was a heading, a
          box and three buttons on bare paper, which is the shape of a
          dialog rather than of an ending. The chapter's own line drawing,
          the one from its card and its opening page, is the one mark that
          could only belong to this chapter, and it is drawn here once, in
          the accent, large and quiet. It arrives first and it is the only
          thing on the screen that is not type. */}
      <motion.div {...rise(0)} aria-hidden="true"
        style={{ position: "relative", width: "100%", maxWidth: narrow ? 230 : 300,
          height: narrow ? 70 : 92, marginBottom: narrow ? "1rem" : "1.4rem",
          alignSelf: "flex-start" }}>
        <ModuleMotif n={n} tint={warmT} fade={dark ? 0.42 : 0.34} />
      </motion.div>

      <motion.div {...rise(0.06)} style={{ display: "flex", alignItems: "center",
        gap: "0.75rem", marginBottom: "0.85rem" }}>
        <span aria-hidden="true" style={{ width: 26, height: 3, borderRadius: 2,
          background: warmT, flexShrink: 0 }} />
        <span style={{ ...MONO, fontSize: "max(12.4px, 0.86rem)", fontWeight: 800,
          letterSpacing: "0.17em", textTransform: "uppercase", color: warmT }}>
          {L("The last word", "L'ultima parola")}
        </span>
      </motion.div>

      {/* WHAT YOU CAN DO NOW, NOT WHAT WAS COVERED. A contents list at the
          end of a chapter is the chapter apologising for itself. */}
      <motion.h2 {...rise(0.12)} style={{ fontFamily: SERIF,
        fontSize: "clamp(1.95rem,6.4vw,2.85rem)",
        fontWeight: 700, color: ink, lineHeight: 1.1, letterSpacing: "-0.026em",
        margin: "0 0 1.9rem", textWrap: "balance" }}>
        {L(c.line, CLOSE_IT[n]?.line)}
      </motion.h2>

      {/* The coach says the second part out loud, in his own voice, because
          a sentence about why something is worth caring about, read in
          silence, is a sentence about something else.

          IT IS A QUOTE, NOT A PANEL. A bordered box under a headline reads
          as a second, lesser announcement. This is the house's pull-quote
          shape instead, used on the opening and inside the chapters: a
          thick rule in the accent down the left, a wash that fades out to
          the right, and no outline anywhere. */}
      <motion.div {...rise(0.2)} style={{ display: "flex",
        borderRadius: "0 18px 18px 0", overflow: "hidden",
        marginBottom: "2.1rem" }}>
        <span aria-hidden="true" style={{ width: 4, flexShrink: 0,
          background: warmT }} />
        <div style={{ flex: 1, minWidth: 0, padding: "1.35rem 1.5rem 1.45rem",
          background: dark
            ? `linear-gradient(100deg, ${warm}1c, ${warm}00 78%)`
            : `linear-gradient(100deg, ${warm}14, ${warm}00 78%)` }}>
          <PiSays dark={dark} size={54} mark={narrow} markCol={warmT}
            mood="celebrate" id={`close-${n}`} text={L(c.pi, CLOSE_IT[n]?.pi)}>
            <span style={{ display: "block", fontFamily: SERIF,
              fontSize: "clamp(1.16rem,4vw,1.38rem)", fontWeight: 600,
              color: ink, lineHeight: 1.52, letterSpacing: "-0.012em" }}>
              {L(c.pi, CLOSE_IT[n]?.pi)}
            </span>
          </PiSays>
        </div>
      </motion.div>

      <motion.div {...rise(0.28)} style={{ display: "flex", gap: "0.7rem",
        flexWrap: "wrap", alignItems: "center" }}>
        <button type="button" onClick={onPractice}
          style={{ cursor: "pointer", border: "none", borderRadius: 999,
            background: whiteOn(warm, 5.6), color: "#fffdf8",
            padding: "0.9rem 1.6rem", minHeight: 54,
            fontFamily: SERIF, fontSize: "1.16rem", fontWeight: 700,
            letterSpacing: "-0.012em",
            boxShadow: dark ? "none" : `0 6px 18px ${warm}33`,
            transition: "transform 0.16s ease, box-shadow 0.16s ease" }}
          onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-2px)" }}
          onMouseLeave={e => { e.currentTarget.style.transform = "none" }}>
          {L("Take it to the questions", "Portala alle domande")} &rarr;
        </button>
        <button type="button" onClick={onAgain}
          style={{ cursor: "pointer", background: "none",
            border: `2px solid ${bdr}`, borderRadius: 999,
            padding: "0.85rem 1.3rem", minHeight: 54, color: ink,
            fontFamily: SERIF, fontSize: "1.08rem", fontWeight: 700,
            transition: "border-color 0.18s ease" }}
          onMouseEnter={e => { e.currentTarget.style.borderColor = warmT }}
          onMouseLeave={e => { e.currentTarget.style.borderColor = bdr }}>
          {L("Back through the chapter", "Ripercorri il capitolo")}
        </button>
        {onHome && (
          <button type="button" onClick={onHome}
            style={{ cursor: "pointer", background: "none", border: "none",
              padding: "0.5rem 0.4rem", minHeight: 44, ...MONO,
              fontSize: "0.9rem", fontWeight: 800, color: ink2,
              letterSpacing: "0.04em", marginLeft: "0.2rem" }}>
            {L("All chapters", "Tutti i capitoli")}
          </button>
        )}
      </motion.div>
    </div>
  )
}
