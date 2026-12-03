// ── Beliefs taken apart in chapter 1, in Italian ─────────────────────────
// Keyed by the same ids as beliefs/b1.js. `you` is the belief in the
// reader's own words, `but` is what is wrong with it, `what` names the place
// in the chapter that takes it apart, and `world` is the line from
// beliefWorld.js about what it costs outside the classroom. The ids, the
// skills and the slide numbers stay in the English files.
export const BELIEFS_IT = {
  "disc-never-negative": {
    you: "Un discriminante non può venire negativo, quindi prendo il segno che lo rende positivo.",
    but: "b² − 4ac è una sottrazione come tutte le altre, e 4ac può essere il più grande dei due. Il risultato negativo non è un errore da correggere, è il caso senza radici reali.",
    what: "la slide sul discriminante, dove Δ decide quante volte la curva incontra l'asse",
    world: "Stai mirando con una palla oltre un muro e cerchi dove i due si incontrano. Un discriminante negativo è la risposta: lo supera. Forza il segno e ottieni due punti d'impatto su un muro che niente ha mai toccato.",
  },
  "disc-forgets-4ac": {
    you: "Il discriminante è b², e il resto della formula è decorazione.",
    but: "b² da solo non dice niente: decide la sfida tra b² e 4ac, e lasciare fuori 4ac butta via gli altri due coefficienti. In x² + 2x + 5 il 4 perde contro il 20, quindi Δ vale −16 e la curva non raggiunge mai l'asse.",
    what: "la striscia di Δ che si ricalcola mentre trascini la curva",
    world: "È così che un videogioco decide se un proiettile ha colpito una sfera. Tieni solo b² e ogni colpo risulta a segno, compresi quelli passati accanto al bersaglio e finiti fuori dalla mappa.",
  },
  "root-is-the-constant": {
    you: "Il numero che sta da solo nell'equazione è la radice.",
    but: "In x² − 9 = 0 il 9 è quanto deve arrivare a valere x², non quanto deve valere x. x è il numero che al quadrato dà 9.",
    what: "leggere le radici a occhio, dove una radice si trova invece di leggerla",
    world: "Nove metri quadrati di pavimento, e le pareti sono di tre metri, non di nove. Il falegname che ordina in base al 9 se ne accorge quando alla porta arriva il triplo del battiscopa.",
  },
  "factor-signs-equal-root-signs": {
    you: "Se le radici sono 2 e 3, i fattori sono (x + 2)(x + 3).",
    but: "Un fattore si annulla NELLA sua radice, quindi la radice deve cancellare il numero che c'è dentro: x = 2 richiede (x − 2). Il segno si inverte entrando.",
    what: "la scomposizione a occhio, dove la parentesi si costruisce dalla radice",
    world: "Costruisci le parentesi dai segni che vedi e la curva che hai scritto passa per lo zero nel punto speculare a quello vero. Il mese in cui vai in pari finisce dalla parte sbagliata dell'anno.",
  },
  "factor-ignores-sum": {
    you: "Qualunque coppia che moltiplicata dà il termine noto lo scompone.",
    but: "Le condizioni sono due, non una: la coppia deve dare il termine noto come prodotto E il coefficiente di x come somma. Scegli una coppia guardando solo il prodotto e il termine in x esce sbagliato.",
    what: "la scomposizione a occhio, dove le due condizioni si controllano insieme",
    world: "Due condizioni, non una, è ciò che fa della scomposizione una ricerca e non una consultazione. Controlla solo il prodotto e il termine in x esce sbagliato mentre tutto sulla pagina sembra ancora in ordine.",
  },
  "vieta-sum-sign": {
    you: "La somma delle radici è b.",
    but: "È −b/a. Il meno non è decorazione: x² − 8x + 7 ha radici che sommano a +8, e leggere b direttamente dà la risposta al contrario ogni volta che b è negativo.",
    what: "le formule di Viète, disegnate sulla curva invece che enunciate",
    world: "Gli ingegneri leggono la somma delle radici direttamente dai coefficienti per vedere quanto in fretta si assesta un circuito. Togli il meno e il circuito che avevi promesso si sarebbe spento piano è quello che oscilla.",
  },
  "vieta-swaps-sum-and-product": {
    you: "Somma e prodotto si leggono dallo stesso coefficiente.",
    but: "b porta la somma e c porta il prodotto, quindi non si possono leggere dallo stesso punto. Per x² − 5x + 6 le radici 2 e 3 sommano a 5 e moltiplicate danno 6, e la curva mostra i due compiti separati: b la fa scorrere di lato, c la solleva.",
    what: "le formule di Viète, con le due letture una accanto all'altra",
    world: "Quei due coefficienti sono ciò che ti permette di controllare una risposta senza risolvere niente, ed è l'unico controllo gratuito del capitolo. Leggili dallo stesso punto e il controllo approva una risposta sbagliata.",
  },
  "vieta-forgets-leading-coeff": {
    you: "Il prodotto delle radici è c.",
    but: "È c/a. Quando a non è 1 tutta l'equazione è stata moltiplicata per un fattore, e le radici sono state cambiate insieme a lei.",
    what: "le formule di Viète con un coefficiente direttore diverso da 1",
    world: "Passa un modello dai metri ai centimetri e nel mondo non è cambiato niente, ma ogni radice sì. Il coefficiente direttore è il posto in cui quel cambio viene tenuto.",
  },
  "always-two-crossings": {
    you: "Una parabola incontra l'asse x due volte.",
    but: "Due volte, una, o mai, e Δ dice quale prima ancora di disegnare. x² − 4x + 4 è un quadrato perfetto: tocca e torna indietro.",
    what: "la slide sul discriminante, con i tre casi visti uno alla volta",
    world: "Un solo punto di contatto è la palla che sfiora il ferro, il tasso che arriva appena a zero, l'istante del contatto esatto. Pretendi due attraversamenti e hai cancellato proprio il caso che agli ingegneri interessa di più.",
  },
  "root-sign-from-bracket": {
    you: "(x − 2)² vale zero in x = −2.",
    but: "La parentesi è zero quando è zero ciò che contiene, e x − 2 si annulla in x = +2. Il segno che vedi è quello del numero sottratto, non quello della radice.",
    what: "la scomposizione a occhio, dove ogni parentesi si svuota nella sua radice",
    world: "Una parentesi al quadrato è il modo in cui un modello dice distanza da qui, e qui è il numero sottratto. Leggi il segno dalla pagina e ogni distanza che misuri parte dal punto di riferimento sbagliato.",
  },
  "complete-square-forgets-constant": {
    you: "Completare il quadrato è (b/2)², e quella è la risposta.",
    but: "(b/2)² è ciò che aggiungi per formare il quadrato. Va tolto subito dopo, e il termine noto che c'era già nell'equazione viene con lui: è quel conto che finisce a destra dell'uguale.",
    what: "completare il quadrato come un'area, con la tessera aggiunta in vista",
    world: "È così che si trova la versione più economica di qualcosa. Salta il rimettere a posto e sai esattamente dove sta il minimo senza avere idea di quanto costi, che è la metà che nessuno ti aveva chiesto.",
  },
  "complete-square-uses-b-not-half": {
    you: "Il numero dentro la parentesi è b.",
    but: "È b/2. Sviluppare (x − k)² dà −2kx, quindi il coefficiente centrale arriva raddoppiato: per tornare indietro lo dimezzi.",
    what: "completare il quadrato, con lo sviluppo fatto al contrario",
    world: "Sviluppare una parentesi al quadrato raddoppia il termine centrale in uscita, quindi tornando dentro lo dimezzi. Sbaglia questo e una lente molata sulla tua curva mette a fuoco da qualche parte dietro il sensore.",
  },
  "square-root-only-positive": {
    you: "Se k² = 36 allora k = 6.",
    but: "Il quadrato distrugge il segno, quindi tornando indietro vanno ripristinati entrambi: k = ±6. Sia +6 sia −6 danno un quadrato perfetto qui, e perderne uno vuol dire perdere metà della risposta.",
    what: "completare il quadrato, nella riga in cui (x+3)² = 4 diventa x + 3 = ±2",
    world: "Una specifica che limita l'errore al quadrato a 36 permette che il pezzo sia sei sotto o sei sopra, ed è proprio per questo che è scritta come un quadrato. Tieni solo il più e metà degli scarti esce dalla fabbrica con la tua firma.",
  },
  "forgets-to-take-root": {
    you: "Se k² = 36 allora k = 36.",
    but: "L'equazione parla di k², non di k. Finché il quadrato non è annullato la risposta è ancora un passo più in là.",
    what: "completare il quadrato, dove l'ultima mossa è annullare il quadrato invece di leggerlo",
    world: "Un'area di 36 metri quadrati è un quadrato di sei metri di lato. Trattarla come 36 metri è la differenza tra una stanza e una strada, e l'aritmetica non ti fermerà.",
  },
  "difference-used-unsquared": {
    you: "La distanza tra le radici entra così com'è in (r₁−r₂)² = (r₁+r₂)² − 4k.",
    but: "A sinistra c'è la distanza al quadrato, quindi una distanza di 3 entra come 9 e non come 3. Con 9 = 49 − 4k il termine noto è 10, e le radici 5 e 2 lo confermano; mettendo 3 si ottiene invece 11,5, le cui radici non distano affatto 3.",
    what: "il problema svolto con Viète, riletto contro quello che era stato chiesto",
    world: "Ogni misura di dispersione in statistica è costruita su differenze al quadrato, dalla deviazione standard all'errore che un algoritmo di regressione cerca di eliminare. Metti la distanza senza quadrato e la tua dispersione è la radice quadrata della verità.",
  },
  "stops-before-last-step": {
    you: "Una volta risolta l'equazione per la cosa che stavo calcolando, ho finito.",
    but: "La domanda chiedeva k, e 4k = 40 è una frase su 4k. L'ultima divisione non è una formalità, è la risposta.",
    what: "il problema svolto con Viète, riletto contro quello che era stato chiesto",
    world: "Nessuno ti paga per 4k. È così che una pagina di lavoro perfettamente corretto arriva comunque come risposta sbagliata, ed è per questo che è così difficile accorgersene rileggendo.",
  },
  "answers-the-other-quantity": {
    you: "Una volta trovata l'incognita che ho impostato, il problema è risolto.",
    but: "La lettera l'hai scelta tu; la quantità l'ha scelta la domanda. Se n è il minore dei due interi e la domanda chiede il maggiore, c'è ancora un passo dopo la fine dell'algebra.",
    what: "la fluidità strutturale, dove la lettera e la richiesta sono volutamente diverse",
    world: "La lettera l'hai scelta tu. La quantità l'ha scelta la domanda, e non sono mai state la stessa cosa. È il modo più comune in cui un'algebra impeccabile prende zero, in un compito e in una relazione.",
  },
  "ignores-linear-term": {
    you: "Un'equazione di secondo grado è simmetrica rispetto allo zero.",
    but: "È simmetrica rispetto al suo vertice, e il termine di primo grado è ciò che sposta il vertice via dallo zero. Togli il −6x e hai risposto su un'altra curva.",
    what: "completare il quadrato, che è la mossa che trova il centro",
    world: "Supponi che non ci sia e hai risposto, con cura e correttamente, a una domanda su una curva che nessuno ha disegnato.",
  },
  "vertex-drops-the-minus": {
    you: "Il punto di svolta sta in b/2a, quindi leggo il suo segno direttamente da b.",
    but: "È −b/2a. Il meno non è decorazione: è ciò che manda il vertice a sinistra quando b cresce, e la frazione nuda lo manda dall'altra parte. Con una a negativa, toglierlo ribalta la risposta due volte e ti porta in un punto che non è mai stato sulla curva.",
    what: "completare il quadrato, che è la mossa che trova il centro",
    world: "Il vertice è dove un proiettile è più in alto e dove un costo è più basso. Perdi il meno ed entrambi questi momenti finiscono dalla parte sbagliata della partenza.",
  },
  "4ac-sign-ignored": {
    you: "b² − 4ac dice di sottrarre, quindi sottraggo 4ac qualunque segno abbia c.",
    but: "Quando c è negativo, 4ac è già negativo, e sottrarre un negativo vuol dire sommare. In x²−4x−1 fa 16−(−4)=20, non 12, quindi le radici escono più lontane, non più vicine. Un c negativo allarga sempre gli attraversamenti di una parabola, non li stringe mai.",
    what: "completare il quadrato, con lo sviluppo fatto al contrario",
    world: "In un modello che cerca quando un saldo passa per lo zero, allarga proprio la finestra che stavi cercando di fissare.",
  },
  "forgets-to-divide-by-2a": {
    you: "Una volta calcolata la radice quadrata, la risposta è −b ± √Δ.",
    but: "Tutto −b ± √Δ sta sopra 2a, e saltare la divisione raddoppia entrambe le radici insieme. Te ne accorgi senza rifare niente: le due risposte devono avere come MEDIA il vertice in −b/2a, e 4 ± √20 ha media 4 mentre il vertice di x²−4x−1 sta in 2.",
    what: "completare il quadrato, con lo sviluppo fatto al contrario",
    world: "C'è un controllo gratuito che lo scopre ogni volta: le due radici devono stare ai due lati del vertice, e le tue non ci stanno.",
  },
  "optimum-is-not-the-square": {
    you: "Il rettangolo più grande che si può costruire con un perimetro fisso è un rettangolo qualsiasi, non il quadrato.",
    but: "Fissato il perimetro, l'area è a sua volta una parabola rivolta verso il basso nella lunghezza del lato, con il massimo proprio dove i due lati si eguagliano. Ogni passo lontano dal quadrato accorcia un lato più in fretta di quanto allunghi l'altro, quindi costa area in entrambe le direzioni.",
    what: "la fluidità strutturale, dove la lettera e la richiesta sono volutamente diverse",
    world: "Fissa la recinzione e il quadrato è il campo con più erba dentro. Lo stesso ragionamento spiega perché una bolla di sapone è una sfera. La natura trova l'ottimo che qualcuno ci creda o no.",
  },
  "perimeter-read-as-one-pair": {
    you: "Un perimetro di 20 permette lati di 10 e 10.",
    but: "Venti sono tutti e quattro i lati, e 10 per 10 ne richiederebbe quaranta. Metà del perimetro è quello che si dividono un lato lungo e uno corto, quindi qui si dividono 10 e il meglio che può fare il quadrato è 5 per 5.",
    what: "la fluidità strutturale, dove la lettera e la richiesta sono volutamente diverse",
    world: "Leggilo come una coppia e ordini il doppio della recinzione e sbagli comunque il campo.",
  },
  "divides-by-x-and-loses-a-root": {
    you: "3x² = 12x si divide per x e dà 3x = 12, quindi la risposta è x = 4.",
    but: "Dividere per x presuppone che x non sia zero, e zero è una delle risposte. Tieni tutto da una parte, 3x² − 12x = 0, scomponi in 3x(x − 4) = 0, e i due modi in cui un prodotto arriva a zero ti danno entrambe le radici. Un'equazione di secondo grado che esce con una sola radice è un segnale che una è stata divisa via.",
    what: "la scomposizione a occhio, dove la parentesi si costruisce dalla radice",
    world: "Dividere per x presuppone di nascosto che x non sia zero, e lo zero di solito è proprio la risposta che contava: l'istante del lancio, il prezzo a cui non si vende niente. Scomponi invece e non si butta via niente.",
  },
  "minus-sign-is-decoration": {
    you: "Il segno meno è una decorazione sul numero e non parte del suo valore, quindi se la grandezza è giusta la risposta è giusta.",
    but: "Il segno dice da che parte dello zero sta un valore. Togliendolo esce comunque un numero, ed è proprio per questo che sembra innocuo, ma quel numero appartiene a un altro problema: il punto finisce dall'altra parte della svolta, o la quantità torna come il suo riflesso.",
    what: "l'avvertenza sui segni sotto la formula, dove a=1, b=−1 e c=−6 si leggono direttamente da x²−x−6 e i segni meno appartengono ai coefficienti",
    world: "In una velocità è la differenza tra arrivare e andarsene.",
  },
  "larger-root-by-digits": {
    you: "−3 è maggiore di 2, perché 3 è maggiore di 2.",
    but: "Sulla retta dei numeri ogni negativo sta a sinistra di ogni positivo, quindi −3 è il minore dei due e 2 il maggiore. La cifra è la grandezza, il segno è il lato, e solo il lato decide quale è maggiore.",
    what: "le due radici trascinate lungo l'asse, dove quella più a sinistra è la minore per quanto grandi siano le sue cifre",
    world: "Uno scoperto di −3 è peggio di un saldo di 2, e una temperatura di −3 è più fredda. La cifra ti dice la grandezza, il segno ti dice la direzione, e solo la coppia indica una posizione.",
  },
  "ignores-sign-of-a": {
    you: "Che il coefficiente direttore sia positivo o negativo non cambia la forma della risposta.",
    but: "La decide. Cambia il segno di a e tutto il disegno si capovolge: quello che saliva ora scende, un minimo diventa un massimo, e ogni regione sulla retta si scambia con lui.",
    what: "la barra di a, dove girarla capovolge tutta la curva e nessuna delle altre due può rimetterla a posto",
    world: "Cambia segno al coefficiente direttore e ogni regione sulla retta si ribalta con lui. Stessi due punti di pareggio, e hai disegnato la curva delle perdite invece di quella dei guadagni.",
  },
  "delta-condition-reversed": {
    you: "Perché un'espressione resti sempre positiva, il discriminante deve essere positivo.",
    but: "Un discriminante positivo vuol dire che attraversa, e qualcosa che attraversa è negativo da una parte. Non toccare mai l'asse è Δ < 0, ed è quello che chiede ‘sempre positiva’.",
    what: "il cursore che solleva la curva dall'asse, dove gli attraversamenti spariscono esattamente quando Δ scende sotto zero",
    world: "Un sistema di controllo è stabile esattamente quando vale questa condizione. Leggila al contrario e hai certificato proprio il progetto che oscilla, con l'aritmetica d'accordo fino in fondo.",
  },
  "delta-zero-vs-negative": {
    you: "Δ < 0 e Δ = 0 descrivono lo stesso disegno.",
    but: "Δ = 0 tocca l'asse in un punto, quindi l'espressione lì arriva a zero. Δ < 0 non ci arriva mai. Uno perde un solo valore, l'altro nessuno.",
    what: "le tre curve contate a occhio, dove una tocca l'asse in un solo punto e un'altra non lo raggiunge mai",
    world: "Quel singolo punto di contatto non è una curiosità. È lo smorzamento critico, il modo più rapido in cui qualcosa risponde senza oltrepassare il segno, e gli ingegneri lo cercano apposta.",
  },
  "picks-the-other-unknown": {
    you: "Una volta risolto il sistema, il primo numero che esce è la risposta.",
    but: "Un sistema ti consegna entrambe le incognite e la domanda ne chiedeva una sola. Qui x esce come i biglietti ridotti e la domanda voleva gli adulti, quindi risolvere perfettamente e rispondere con la lettera sbagliata sembra esattamente un errore di conto.",
    what: "il problema finale, dove una frase consegna una somma e un prodotto e i due lati escono 5 e 8, quindi quale dei due era richiesto va ancora letto",
    world: "È così che una soluzione completa e corretta mette comunque un numero sbagliato nel riassunto.",
  },
  "splits-the-total-evenly": {
    you: "Se 120 biglietti hanno incassato 810, la divisione è circa metà e metà.",
    but: "Sui 120 biglietti del teatro, metà e metà incassa 780, trenta meno degli 810 richiesti. Il numero di biglietti più cari lo fissa il denaro e non il conteggio: tutti i 120 a prezzo ridotto fanno 600, ogni biglietto cambiato in uno intero aggiunge esattamente tre, e i 210 che mancano ne comprano 70.",
    what: "il problema finale, dove la somma e il prodotto fissano due numeri diversi e una divisione a metà non soddisfa nessuno dei due",
    world: "È il denaro a fissare la proporzione, e supporre le metà dà una ripartizione che sembra plausibile ed è sbagliata.",
  },
  "operations-split-over-sums": {
    you: "Quello che si fa a un intero si può fare ai suoi pezzi, quindi a² = b² + c² dà a = b + c, e sin(3x) è tre volte sin(x).",
    but: "Il quadrato e il seno piegano entrambi quello che ci entra, quindi i pezzi non escono intatti. Con b = 3 e c = 4 il lato a vale 5 e non 7. Il 3 dentro il seno accelera l'angolo, facendo stare tre onde dove prima ce n'era una, invece di rendere un'onda tre volte più alta.",
    what: "la scheda del quadrato perfetto, dove (x+5)² esce come x²+10x+25 e il termine centrale è esattamente ciò che spezzarlo avrebbe buttato via",
    world: "È l'ipotesi più costosa di tutta la matematica, ed è il motivo per cui 3 e 4 danno un lato di 5 e non di 7.",
  },
}
