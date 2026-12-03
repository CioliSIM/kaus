// ── Beliefs taken apart in chapter 20, in Italian ────────────────────────
// Keyed by the same ids as beliefs/b20.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "possible-looking-means-possible": {
    you: "Se niente di ciò che provo lo esclude, una qualche disposizione deve esistere.",
    but: "Non trovare l'ostacolo e non esserci nessun ostacolo sono cose diverse. Una tessera del domino copre una casella per colore ovunque cada, quindi il conteggio dei colori esclude ogni disposizione insieme, prima ancora di provarne una.",
    what: "il gioco del quindici di Loyd, dove un intero paese era sicuro che esistesse una soluzione e un solo conteggio di parità mostrò che non poteva esserci",
    world: "Un ragionamento sui colori esclude ogni disposizione insieme, ed è così che si dimostra che una copertura è impossibile invece di cercarla per sempre.",
  },
  "pigeonhole-is-about-even-spread": {
    you: "Gli oggetti messi nelle scatole si distribuiscono in modo uniforme, quindi il principio riguarda il fatto che ogni scatola abbia la sua parte.",
    but: "Il principio esiste proprio perché non si distribuiscono in modo uniforme. Più oggetti che scatole costringono qualche scatola a contenerne due o più, ed è tutto: la serie da contare è quella che tiene ogni scatola appena sotto, non quella che le riempie tutte.",
    what: "i cinque punti lasciati cadere in un quadrato, dove un quarto è costretto a prenderne due per quanto uniformemente siano distribuiti",
    world: "Più oggetti che scatole costringono qualche scatola a contenerne due, ed è per questo che due persone qualsiasi in una città hanno lo stesso numero di capelli e una tabella hash deve gestire le collisioni.",
  },
  "equality-case-is-an-accident": {
    you: "Valori uguali sono un caso tra tanti, senza niente di speciale.",
    but: "Valori uguali sono dove un limite si raggiunge davvero. Una somma fissata a 10 dà il suo prodotto più grande con 5 e 5 e da nessun'altra parte, e a²+b²+c² scende fino ad ab+bc+ca solo quando tutti e tre coincidono, ed è per questo che porre uguali tutte le variabili è la prima cosa da provare.",
    what: "la barra divisa, dove il prodotto è massimo al taglio a metà e tocca il coperchio dorato una sola volta",
    world: "Valori uguali sono dove un limite si raggiunge davvero, ed è per questo che un ottimo è quasi sempre una simmetria. Una somma fissa dà il prodotto più grande nel punto medio, e una bolla di sapone trova la sua forma per lo stesso motivo.",
  },
  "the-tool-needs-special-numbers": {
    you: "Un principio così potente deve avere condizioni su che cosa si può applicare: primi, numeri positivi, scatole della stessa grandezza.",
    but: "La portata è proprio il punto di questi strumenti. Il principio dei cassetti non chiede niente alle scatole se non che siano meno degli oggetti, e a²+b²+c² ≥ ab+bc+ca è costruita da una somma di quadrati, quindi nessuna terna reale le sfugge, negative comprese.",
    what: "il pannello AM-GM, dove l'enunciato è scritto con l'unica condizione che porta davvero",
    world: "Il principio dei cassetti non chiede niente alle scatole se non che siano meno degli oggetti, e un enunciato che presuppone quasi niente si applica quasi ovunque.",
  },
  "square-of-a-sum-forgets-the-cross-term": {
    you: "Elevare al quadrato x + 1/x dà x² + 1/x², quindi la risposta è semplicemente 3² = 9.",
    but: "(x + 1/x)² è x² + 2·x·(1/x) + 1/x², e quel termine centrale è esattamente 2. Quindi 9 è due di troppo: x² + 1/x² = 9 − 2 = 7, e il termine misto è tutto il trucco su cui è costruito il problema.",
    what: "il pannello dove il quadrato di x + 1/x è sviluppato e il termine centrale è scritto da solo",
    world: "Il termine centrale è dove si nasconde l'informazione. È lo stesso errore che fa venire sbagliata una varianza, perché una varianza è costruita tutta da una somma al quadrato.",
  },
  "am-gm-compares-the-numbers-themselves": {
    you: "AM-GM è un'affermazione su due numeri, quindi li confronta tra loro.",
    but: "Confronta due medie degli stessi numeri: la media aritmetica (a + b)/2 non è mai sotto la media geometrica √(ab). Per 2 e 8 fa 5 contro 4. L'uguaglianza vale solo quando a = b, ed è ciò che rende la disuguaglianza uno strumento per dimostrare che la divisione equilibrata è l'ottimo.",
    what: "la barra divisa, dove il prodotto è massimo al taglio a metà e tocca il coperchio dorato una sola volta",
    world: "Quella sola disuguaglianza è il motivo per cui un rendimento costante batte uno volatile con esattamente la stessa media.",
  },
  "extremal-means-calculus": {
    you: "Trovare un massimo è ciò a cui serve l'analisi, quindi il principio estremale è analisi.",
    but: "Non c'è niente da derivare: gli oggetti sono finiti, un insieme di punti o una configurazione di numeri. La mossa è prendere il più grande o il più piccolo che esiste e chiedersi che cosa impone la sua estremità, come in ‘il segmento più corto non può essere attraversato da uno più corto’. Le derivate richiedono una variabile continua, e questi ragionamenti di solito non ne hanno.",
    what: "la mappa dei quattro pilastri, dove ogni strumento si nomina dal tipo di problema che apre invece che da una formula",
    world: "Prendi il più grande e mostri che non si può battere, che è lo stesso ragionamento che usa uno scheduler per dimostrare che non esiste un ordine migliore.",
  },
  "opposite-angles-assumed-equal": {
    you: "Gli angoli opposti di un quadrilatero sono uguali, quindi quello di fronte a 70° è 70°.",
    but: "Angoli opposti uguali appartengono a un parallelogramma. Con tutti e quattro i vertici su una circonferenza gli angoli opposti sommano a 180°, quindi il compagno di 70° è 110°. Il motivo è il teorema dell'angolo alla circonferenza: i due angoli insistono sui due archi che formano tutta la circonferenza, e metà di 360° è 180°.",
    what: "la circonferenza dove P si lascia cadere ancora e ancora e l'angolo si rifiuta di muoversi",
    world: "Metti tutti e quattro i vertici su una circonferenza e gli angoli opposti sommano invece a 180, ed è ciò che permette a un topografo di sapere che un quarto punto sta sulla stessa circonferenza.",
  },
  "angles-complete-a-right-angle": {
    you: "L'angolo richiesto è quello che resta di 90°.",
    but: "In un quadrilatero inscritto niente somma a 90°. Gli angoli opposti fanno 180°, quindi 70° lascia 110°, mentre 20° sarebbe il compagno di 70° dentro un triangolo rettangolo. Scegliere da quale totale sottrarre è tutto il passo, e lo decide la figura e non l'abitudine.",
    what: "la circonferenza dove P si lascia cadere ancora e ancora e l'angolo si rifiuta di muoversi",
    world: "Prendere il totale familiare più vicino è il modo in cui un metodo giusto arriva a un numero preso in prestito da un altro teorema.",
  },
  "symmetry-assumed-to-be-regularity": {
    you: "Un triangolo disegnato ordinatamente dentro una circonferenza deve essere quello regolare.",
    but: "Un triangolo su un diametro ha un angolo retto nel terzo vertice ovunque stia quel vertice, e quasi nessuna di quelle posizioni dà lati uguali. Sopravvivere a tutta la famiglia è ciò che rende la conclusione utile: 60° richiederebbe un triangolo equilatero, e un triangolo equilatero non ha nessun lato che passi per il centro.",
    what: "la circonferenza dove P si lascia cadere ancora e ancora e l'angolo si rifiuta di muoversi",
    world: "Ordinato e speciale sono proprietà diverse, e presumere che l'una dia l'altra dimostra un'affermazione generale per un solo disegno.",
  },
  "euclid-number-assumed-prime": {
    you: "Il prodotto dei primi fino a p, più 1, è sempre un altro primo.",
    but: "Deve solo avere un fattore primo che la lista ha mancato, ed è tutto ciò che serve al ragionamento. 2 × 3 × 5 × 7 × 11 × 13 + 1 = 30.031 = 59 × 509, e nessuno dei due fattori è in quella lista. L'affermazione più forte è falsa, ed Euclide non l'ha mai fatta.",
    what: "l'assaggio di teoria dei numeri, dove il ragionamento di Euclide si applica a una lista finita e il fattore mancante è l'assurdo",
    world: "La dimostrazione che i primi sono infiniti funziona senza mai produrre un solo primo, ed è questo che la rende bella.",
  },
  "size-mistaken-for-the-invariant": {
    you: "Ciò che una mossa fa alla grandezza dei numeri decide ciò che fa alla loro parità.",
    but: "Sostituire a e b con |a − b| cambia il loro totale di 2·min(a,b), una quantità pari, quindi la parità della somma non si muove mai. I numeri da 1 a 10 fanno 55, che è dispari, quindi qualunque siano state le mosse l'ultimo numero rimasto è dispari. Le grandezze si riducono fino in fondo e non dicono niente su quale numero sopravvive.",
    what: "il gioco del quindici di Loyd, dove un intero paese era sicuro che esistesse una soluzione e un solo conteggio di parità mostrò che non poteva esserci",
    world: "Un invariante è una quantità che sopravvive a ogni mossa, e trovarne uno è il modo in cui si dimostra che un rompicapo non ha nessuna soluzione.",
  },
  "counting-the-whole-instead-of-one-vertex": {
    you: "Una maggioranza su tutta la figura fa lo stesso lavoro dei cassetti su un solo vertice.",
    but: "Quindici coppie si dividono al massimo 8 e 7, e questo non dà tre di loro che si incontrano sulle stesse due persone. Fissare una persona e guardare i suoi cinque lati impone tre dello stesso tipo, e quei tre vertici sono ciò che serve al resto del ragionamento. Il principio va applicato dove la conclusione vuole un vertice in comune.",
    what: "i cinque punti lasciati cadere in un quadrato, dove un quarto è costretto a prenderne due per quanto uniformemente siano distribuiti",
    world: "Una maggioranza su tutta la figura non dimostra niente su un singolo vertice. Fissa una persona e guarda solo le sue connessioni, ed è così che si dimostra davvero la festa dei sei.",
  },
  "cross-term-counted-twice": {
    you: "Elevare al quadrato x + 1/x lascia i due quadrati più un termine misto, e il termine misto è 4.",
    but: "(x + 1/x)² è x² + 2·x·(1/x) + 1/x², e x·(1/x) è esattamente 1, quindi il termine centrale è 2 e non 4. Da 9 togli 2, e resta 7.",
    what: "il pannello dove un quadrato è sviluppato con il termine centrale scritto da solo",
    world: "Il termine centrale è il doppio del prodotto, e quando i due fattori sono reciproci quel prodotto è 1. Contarlo due volte è l'equivalente aritmetico di pagare una bolletta due volte senza accorgersene.",
  },
}
