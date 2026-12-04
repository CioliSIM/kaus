// ── Beliefs taken apart in chapter 8, in Italian ─────────────────────────
// Keyed by the same ids as beliefs/b8.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "triangle-side-before-scaling": {
    you: "Il valore di sin o cos è un lato del triangolo notevole: 1, √2 o √3.",
    but: "Quei lati appartengono a un triangolo la cui ipotenusa è 2 o √2, e il rapporto è il lato misurato rispetto a quell'ipotenusa. Dividere per lei è ciò che porta il punto su una circonferenza di raggio 1, ed è il motivo per cui nessun seno o coseno sale mai sopra 1.",
    what: "i due triangoli, ciascuno diviso per la propria ipotenusa prima di leggere qualsiasi valore",
    world: "Salta la divisione e ogni distanza che ricavi da un angolo è sbagliata di un fattore due.",
  },
  "one-triangle-for-every-angle": {
    you: "Gli angoli notevoli hanno un unico insieme di valori, quindi qualunque numero della tabella va bene per qualunque di loro.",
    but: "Li forniscono due triangoli diversi. Metà di un equilatero dà 0,5 e 0,866 a 30° e 60°, mentre un quadrato tagliato da un angolo all'altro dà 0,707 a 45°, e da quale triangolo viene l'angolo decide quale numero riceve.",
    what: "i due triangoli da cui si ricostruisce tutta la tabella, un angolo alla volta",
    world: "Sono quei due il motivo per cui 30, 45 e 60 gradi compaiono in ogni tetto e in ogni testa di bullone mai fatti.",
  },
  "double-angle-identity-swapped": {
    you: "C'è una sola formula di duplicazione, quindi va bene quella che viene in mente.",
    but: "sin 2x = 2 sin x cos x e cos 2x = cos²x − sin²x sono formule diverse con risposte diverse. Con sin x = 0,6 e cos x = 0,8 la prima dà 0,96 e la seconda 0,28, e solo la domanda decide quale serve.",
    what: "il pannello delle duplicazioni, dove sin(2θ) si costruisce ponendo A = B nella formula di addizione",
    world: "Confondile e un mixer di segnali produce un tono che nessuno ha chiesto.",
  },
  "double-angle-drops-the-two": {
    you: "Il 2 in sin(2θ) = 2sinθcosθ è contabilità, quindi si può togliere o portarsi dietro come fa comodo.",
    but: "C'è perché la formula di addizione restituisce lo stesso prodotto due volte, sinθcosθ + cosθsinθ. Perderlo dimezza la risposta e tenerne uno in più la raddoppia, quindi 2(0,6)(0,8) fa 0,96 e non 0,48.",
    what: "il pannello delle duplicazioni, dove sin(2θ) si costruisce ponendo A = B nella formula di addizione",
    world: "Perdilo e l'ampiezza viene dimezzata, che in una catena audio sono sei decibel di suono che dovrebbero esserci e non ci sono.",
  },
  "double-angle-parts-added": {
    you: "Il seno di un angolo doppio è costruito con entrambe le coordinate, e costruire un numero con due vuol dire sommarli.",
    but: "La formula di addizione restituisce sinθcosθ + cosθsinθ, e ciascuno di quei due termini è un PRODOTTO: le coordinate si moltiplicano, e si sommano solo le due copie di quel prodotto. Con 0,6 e 0,8 fa 2(0,6)(0,8) = 0,96, mentre 0,6 + 0,8 fa 1,4, un numero che a nessun seno è mai permesso raggiungere.",
    what: "il pannello delle duplicazioni, dove sin(2θ) si costruisce ponendo A = B nella formula di addizione",
    world: "Nessun seno esce mai dal tratto tra −1 e 1, quindi 1,4 non è un quasi-errore, è un numero che nessuna onda può raggiungere. Dallo a un oscillatore come ampiezza e hai chiesto qualcosa che non esiste.",
  },
  "identity-always-lands-on-one": {
    you: "L'identità pitagorica è quella che fa 1, quindi anche ogni sua versione fa 1.",
    but: "L'1 appartiene a sin²θ + cos²θ e a nient'altro, perché solo quei due sono le coordinate di un punto su una circonferenza di raggio 1. Dividere quell'equazione per cos²θ divide anche l'1, e 1/cos²θ è sec²θ, quindi l'identità riordinata arriva a sec²θ, che si muove quando θ si muove.",
    what: "il pannello pitagorico, dove l'identità si legge direttamente da x² + y² = 1",
    world: "Porta l'1 nella versione riordinata e una quantità che dovrebbe muoversi con l'angolo viene fuori congelata. Sulla pendenza di un tetto o sull'allineamento di una parabola satellitare è l'errore che nessuno coglie, perché una costante sembra stabilità.",
  },
  "identity-not-a-constant": {
    you: "sin²θ + cos²θ è un'espressione come le altre, quindi il suo valore si muove quando θ si muove.",
    but: "Quei due numeri sono le coordinate di un punto su una circonferenza di raggio 1, quindi elevarli al quadrato e sommarli è l'equazione della circonferenza stessa, x² + y² = 1. Quando uno cresce l'altro cala esattamente della stessa quantità, e il totale non lascia mai 1.",
    what: "il pannello pitagorico, dove l'identità si legge direttamente da x² + y² = 1",
    world: "È l'unica cosa della trigonometria che non si muove mai, e ogni altra identità si appoggia su di lei.",
  },
  "first-quadrant-is-the-whole-circle": {
    you: "Il primo quarto della circonferenza decide ogni valore, e il resto del giro si limita a ripeterlo.",
    but: "Il punto non si ripete, continua a girare. A sinistra del centro il numero orizzontale diventa negativo, quindi cos(180°) è −1 e non 1, e un'altezza come √3/2 si incontra due volte in un giro, una volta in salita a destra e una in discesa a sinistra.",
    what: "il metodo grandezza poi segno, dove l'angolo di riferimento fissa quanto si gira e il segno del valore fissa in quale metà della circonferenza",
    world: "Un controllore di motore convinto del contrario fa ruotare l'albero in un verso solo.",
  },
  "ratio-either-way-up": {
    you: "Quale quantità va sopra in un rapporto è questione di gusti, quindi tan è cos su sin tanto quanto sin su cos.",
    but: "Capovolgere una frazione inverte ciò che misura. sin/cos scappa senza limiti dove cos si annulla, mentre cos/sin cala a niente nello stesso posto. A 60° le due letture sono √3 e un terzo di √3, una sopra 1 e una sotto. Lo stesso capovolgimento nel teorema dei seni dà al lato di fronte all'angolo più grande la lunghezza più corta.",
    what: "il pannello delle identità, dove dividere sin²θ + cos²θ = 1 per cos²θ mette sin su cos e lo chiama tan",
    world: "Una pendenza e un'inclinazione sono gli stessi due numeri capovolti, e muratori e matematici discutono da secoli su quale sia quale.",
  },
  "reciprocal-names-mixed-up": {
    you: "I nomi trigonometrici in più sono intercambiabili, quindi 1/sin può fare le veci di tan.",
    but: "Ogni nome è un rapporto preciso: tan è sin/cos, e 1/sin è la cosecante. Si separano subito, perché a 30° tan fa 0,577 mentre 1/sin fa 2. L'abbinamento da tenere è che la secante va con cos e la cosecante con sin, il contrario di come suonano i nomi, ed è per questo che 1 + tan² è sec² e mai cosec².",
    what: "il pannello delle identità, dove ogni rapporto si costruisce dalle due coordinate invece di ricordarlo dal nome",
    world: "Le tavole di navigazione e gli strumenti di rilievo sono etichettati con quello esatto, perché un nome preso in prestito è una rotta sbagliata.",
  },
  "period-multiplies-where-it-should-divide": {
    you: "Il numero dentro sin(3x) moltiplica il periodo.",
    but: "Triplicare x fa finire l'onda tre volte prima, quindi il periodo è 2π/3, circa 2,094. Moltiplicare dà 18,85, un'onda nove volte più lenta di quella che doveva essere, il contrario di ciò che fa un numero più grande dentro. Il disegno lo decide: più oscillazioni per schermo vuol dire un periodo più corto.",
    what: "il costruttore di onde, dove il numero davanti al seno fissa l'altezza e quello dentro fissa il ritmo",
    world: "È per questo che una nota un'ottava sopra ha metà della lunghezza d'onda e non il doppio.",
  },
  "every-quadrant-gives-a-solution": {
    you: "Un angolo di riferimento dà una soluzione per quadrante, quindi un giro completo ne contiene quattro.",
    but: "Un valore si raggiunge solo dove il segno coincide. sin x = √3/2 è positivo, e il seno è positivo solo nella metà alta della circonferenza, quindi si incontra due volte, a 60° e a 120°. I due quadranti in basso restituiscono invece −√3/2, e contarli risponde a sin x = ±√3/2.",
    what: "il metodo grandezza poi segno, dove l'angolo di riferimento fissa quanto si gira e il segno del valore fissa in quale metà della circonferenza",
    world: "Contane quattro dove ce ne sono due e un risolutore restituisce angoli che il meccanismo non può raggiungere.",
  },
  "periodic-means-every-solution-counts": {
    you: "Il seno si ripete per sempre, quindi una domanda sulle sue soluzioni ne ha infinite.",
    but: "La ripetizione è reale e la finestra è ciò a cui serve la domanda. Su tutta la retta le soluzioni sono davvero infinite, distanti 2π l'una dall'altra, ma [0, 2π) contiene esattamente un giro e quindi esattamente due di loro. Ogni soluzione successiva è una di quelle due più un multiplo di 2π, ed è così che la lista infinita si scrive a partire da quella finita.",
    what: "il metodo grandezza poi segno, dove si percorre un giro completo una volta e si contano le soluzioni al suo interno",
    world: "Una tavola delle maree è una risposta finita a una domanda che si ripete all'infinito, e la finestra è il giorno che ti interessa.",
  },
  "vanishing-term-leaves-its-size": {
    you: "Quando cos A sparisce, il −2bc a cui era attaccato sopravvive.",
    but: "cos(90°) vale 0 e moltiplica via tutto il −2bc, senza lasciare niente. a²=b²+c²+2bc tiene il termine a piena grandezza con il segno girato, che è il teorema del coseno ad A=180°, un triangolo schiacciato in una linea retta.",
    what: "la slide sul teorema del coseno, dove si guarda il termine di correzione ridursi a niente mentre l'angolo si apre fino a 90°",
    world: "In un angolo retto il coseno è zero e si porta via tutta la correzione, ed è così che il teorema del coseno torna a essere Pitagora. Tieni il termine a piena grandezza e hai risposto su un altro triangolo.",
  },
  "vanishing-term-leaves-its-sign": {
    you: "Quando un termine sparisce da una formula, il segno meno davanti resta.",
    but: "Un segno appartiene al termine a cui è attaccato, quindi un termine che diventa zero se lo porta via. Ad A = 90° tutto −2bc·cos A vale zero e resta a² = b² + c², il caso pitagorico che il teorema del coseno contiene. Tenere il meno dà a² = b² − c², che il triangolo 3-4-5 smentisce subito.",
    what: "la slide sul teorema del coseno, dove si guarda il termine di correzione ridursi a niente mentre l'angolo si apre fino a 90°",
    world: "In un angolo retto la correzione se ne va del tutto, segno compreso, ed è così che il teorema del coseno torna a essere Pitagora. Tieni un meno di troppo e la diagonale che tagli per un angolo retto viene corta.",
  },
  "three-numbers-settle-a-triangle": {
    you: "Tre numeri su un triangolo lo determinano, quindi una descrizione che ne porta tre indica un triangolo e il lavoro è andarlo a trovare.",
    but: "Non quando l'angolo non è quello tra i due lati. sin B = 10·sin30°/7 vale circa 0,714, e due angoli sotto 180° hanno quel seno: circa 45,6° e il suo supplementare, circa 134,4°. Entrambi lasciano spazio ai 30°, quindi sono entrambi triangoli veri. Due lati e un angolo non compreso non fissano un triangolo, ed è per questo che un teorema dei seni che restituisce un solo angolo ha perso il suo compagno senza dirlo.",
    what: "la slide sui due teoremi, dove quello dei seni ragiona per coppie opposte e il supplementare va provato prima di scrivere una risposta",
    world: "È il caso ambiguo ed è reale: un segnale radar, una linea di vista, un rilievo da due stazioni possono lasciare in piedi due triangoli, e niente nei conti sceglie tra loro. Riportane uno e hai tirato una moneta.",
  },
  "sine-rule-is-the-default": {
    you: "Il teorema dei seni è il più semplice dei due, quindi è quello da prendere, e il teorema del coseno è il ripiego quando fallisce.",
    but: "Nessuno dei due è quello di default: ciascuno è costruito per una disposizione. Il teorema dei seni abbina un lato all'angolo OPPOSTO, quindi non può partire senza una coppia così, e due lati con l'angolo tra loro non gliene danno nessuna. a² = b² + c² − 2bc·cos A prende proprio quella disposizione e restituisce il terzo lato in una mossa. Dove sta l'angolo noto sceglie il teorema, prima di qualsiasi conto.",
    what: "la slide sui due teoremi, dove quello dei seni si legge a coppie opposte e quello del coseno attorno a un angolo",
    world: "Due muri e l'angolo che formano sono la cosa più comune che qualcuno sappia davvero di una forma, e il teorema che li gestisce è quello che la maggior parte della gente prende per secondo.",
  },
  "both-rules-want-an-opposite-pair": {
    you: "Entrambi i teoremi sui triangoli hanno bisogno di un lato con il suo angolo opposto, quindi ogni volta che se ne applica uno si applica anche l'altro.",
    but: "Solo il teorema dei seni ragiona per coppie opposte, che è ciò che dice a/sin A = b/sin B. Il teorema del coseno ragiona invece attorno a un angolo: a² = b² + c² − 2bc·cos A vuole i due lati che formano l'angolo e il lato di fronte, e nessuna coppia opposta vi compare. Due lati e l'angolo tra loro sono proprio la disposizione da cui il teorema dei seni non può partire.",
    what: "la slide sui due teoremi, dove quello dei seni si legge a coppie opposte e quello del coseno attorno a un angolo",
    world: "Percorri l'angolo di un campo con un metro a nastro e torni con due lati e l'angolo tra loro. Vai a cercare la coppia opposta che non c'è e concluderai che il campo non si può misurare.",
  },
}
