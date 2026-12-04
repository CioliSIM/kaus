// ── Beliefs taken apart in chapter 4, in Italian ─────────────────────────
// Keyed by the same ids as beliefs/b4.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "degree-from-any-number": {
    you: "Il grado è uno dei numeri scritti nel polinomio, quindi 3x⁴ − 2x² + x − 7 si può leggere come grado 7.",
    but: "In 3x⁴ − 2x² + x − 7 un solo numero è un esponente di x, ed è il 4. Raccogli il termine più alto e ogni altro coefficiente finisce diviso per una potenza di x che cresce, quindi lontano dall'origine il polinomio si comporta come 3x⁴ e nient'altro: la potenza più alta è il grado, ed è lei a decidere la forma ed entrambi gli estremi.",
    what: "la slide sul comportamento agli estremi, dove la potenza più alta viene raccolta e ogni altro termine diventa irrilevante",
    world: "Con ingressi grandi il termine più alto è l'unico che resta in piedi e tutto il resto è decorazione. È per questo che un algoritmo cubico perde contro uno quadratico a ogni dimensione di input che incontrerai mai.",
  },
  "divides-term-by-term": {
    you: "Dividere un polinomio per (x − 1) si fa un termine alla volta, come dividere una somma per 3.",
    but: "Rimoltiplicare un quoziente per (x − 1) mescola ogni termine con quello sotto, quindi la divisione che lo disfa non si può spezzare: ogni sottrazione cambia quello che il passo dopo deve ancora dividere. È per questo che x³ − 1 diviso x − 1 fa x² + x + 1, il cui termine centrale non è pagato da nessun singolo termine di x³ − 1.",
    what: "la slide sul teorema del resto, dove si scrive p(x) = (x − a)·Q(x) + R e il quoziente deve moltiplicare l'intera parentesi",
    world: "Anche la divisione lunga tra numeri normali ha i riporti per lo stesso motivo, e nessun foglio di calcolo può farla colonna per colonna.",
  },
  "substitutes-without-the-signs": {
    you: "Una volta messo un numero al posto di x i termini si sommano, perché i segni meno appartengono al modo in cui era scritto il polinomio.",
    but: "Un segno meno è una sottrazione e sopravvive intatto alla sostituzione, ed è questo che permette ai termini di cancellarsi. In x = 1 i quattro termini di x³ + 2x² − x − 2 valgono 1, 2, −1 e −2 e fanno zero. Sommali come se ogni segno fosse un più e la risposta è 6, che appartiene a un altro polinomio.",
    what: "la slide sul teorema del resto, dove il numero passa per p(x) termine per termine e ogni segno viaggia con il suo termine",
    world: "Perdilo e un test sulle radici dice niente in un numero che è una radice, quindi la ricerca dell'unico valore che funziona non ne trova nessuno.",
  },
  "rational-root-lists-swapped": {
    you: "Il numeratore di una candidata viene dal coefficiente direttivo e il denominatore dal termine noto.",
    but: "È il contrario, e il motivo sta in che cosa deve dividere ciascuno. Una radice p/q soddisfa l'equazione solo quando p divide il termine noto e q divide il coefficiente direttivo, quindi 2x³−x²+3x−6 mette ±1,2,3,6 sopra e ±1,2 sotto. Scambia le liste e 3 sembra impossibile quando è una delle candidate più forti che ci siano.",
    what: "la slide sulle radici razionali, dove le candidate si costruiscono come divisori del termine noto su divisori del coefficiente direttivo",
    world: "Il numeratore deve dividere il termine noto e il denominatore il coefficiente direttivo, per via di dove ciascuno deve tornare. Scambiali e provi ogni candidata tranne quella che ti stava aspettando.",
  },
  "rational-root-must-be-whole": {
    you: "Una candidata radice razionale deve essere un numero intero.",
    but: "Il teorema dice razionale, e il denominatore viene dal coefficiente direttivo. Con un 2 davanti, 3/2 è una candidata legittima esattamente quanto 3, ed è tutto il motivo per cui il coefficiente direttivo compare nell'enunciato.",
    what: "la slide sulle radici razionali, dove il denominatore di una candidata viene dal coefficiente direttivo e una candidata non deve per forza essere intera",
    world: "Il teorema dice razionale, e con un 2 davanti al termine direttivo una radice di tre mezzi è legittima quanto un 3. Pretendi numeri interi e una scomposizione che c'era da sempre viene dichiarata impossibile.",
  },
  "cancelled-factor-is-the-asymptote": {
    you: "Il fattore che si cancella è quello interessante, quindi è lì che sta l'asintoto.",
    but: "Cancellare è proprio ciò che toglie l'esplosione. In (x+3)/((x−3)(x+3)) il fattore di x=−3 sparisce da entrambe le parti e lascia un solo punto mancante con accanto il valore finito −1/6. Quello che resta sotto, x−3, è quello che non ha niente con cui cancellarsi, ed è quindi l'asintoto.",
    what: "la slide sulle funzioni razionali, dove un fattore che si cancella lascia un buco e solo quello che resta sotto diventa un muro",
    world: "Cancellare è proprio ciò che toglie l'esplosione, e quello che resta è un buco, non un muro. Un programma di grafici che lo chiama asintoto disegna una linea verticale nel vuoto.",
  },
  "every-zero-of-the-bottom-is-an-asymptote": {
    you: "Ogni valore che annulla il denominatore è un asintoto verticale.",
    but: "Solo quelli che il numeratore non cancella. In (x+3)/(x²−9) il denominatore si scompone in (x−3)(x+3) e la parentesi con +3 si cancella, quindi in x=−3 il grafico ha un buco invece di un muro. Un denominatore nullo dice che lì c'è qualcosa che non va; non dice che cosa.",
    what: "la slide sulle funzioni razionali, dove un fattore che si cancella lascia un buco e solo quello che resta sotto diventa un muro",
    world: "Qui si separa un valore a cui un sistema non sopravvive da uno che semplicemente non gli si può comunicare, e un sistema di controllo tratta queste due cose in modo completamente diverso. Solo gli zeri che il numeratore non cancella sono muri.",
  },
  "cube-factorisation-signs-swapped": {
    you: "x³ − 1 si scompone in (x − 1)(x² − x + 1).",
    but: "Rimoltiplica e i termini centrali si rifiutano di cancellarsi: quel prodotto è x³ − 2x² + 2x − 1. È x² + x + 1 a collassare, perché ogni termine viene cancellato dal suo vicino dopo lo spostamento. I segni dentro il fattore di secondo grado vanno al contrario del segno nella parentesi, ed è per questo che x³ + 1 prende x² − x + 1.",
    what: "la slide sul teorema del resto, dove si scrive p(x) = (x − a)·Q(x) + R e il quoziente deve moltiplicare l'intera parentesi",
    world: "Rimoltiplica le parentesi e un segno scambiato si vede subito: x³ − 8 diventa qualcosa che non è x³ − 8. Lascialo e un risolutore restituisce le intersezioni di una curva che nessuno ha scritto, con ogni passo successivo corretto.",
  },
  "degrees-multiply": {
    you: "Moltiplicando i polinomi si moltiplicano i loro gradi.",
    but: "Il termine più alto di un prodotto è il prodotto dei termini più alti, x³ · x⁵ = x⁸, e quando le potenze si moltiplicano gli esponenti si sommano. I gradi si sommano in un prodotto e si moltiplicano solo quando un polinomio viene elevato a potenza, ed è così che (x³)⁵ arriva al grado 15.",
    what: "la slide sul comportamento agli estremi, dove la potenza più alta viene raccolta e ogni altro termine diventa irrilevante",
    world: "Due cubiche danno una curva di sesto grado, non di nono, e sbagliarlo fa sbagliare il costo di ogni moltiplicazione di polinomi che pianifichi.",
  },
  "multiplicity-ignored-at-the-crossing": {
    you: "Una radice è una radice. La curva lì incontra l'asse, e quante volte è scritta la parentesi non cambia niente di quello che fa.",
    but: "Conta la parentesi. Vicino a x = −1 il resto di (x + 1)³(x − 2) sta vicino a −3 e quasi non si muove, quindi lì la forma è (x + 1)³ da sola. Una potenza dispari cambia segno quando la sua parentesi passa per lo zero, quindi la curva attraversa, e attraversa piatta, perché un numero piccolo al cubo è molto più piccolo. Una potenza pari non cambia mai segno, quindi tocca e torna indietro. L'esponente è tutta la differenza tra questi due disegni.",
    what: "la slide in cui una curva passa dritta per la sua radice e un'altra tocca e torna indietro, la prima contata una volta e la seconda due",
    world: "Attraversare l'asse e toccarlo tornando indietro sono la differenza tra un saldo che va in negativo e uno che arriva solo a zero, e l'esponente sulla parentesi è l'unica cosa sulla pagina che li distingue.",
  },
  "corner-sign-chosen-for-convenience": {
    you: "Il segno nell'angolo della regola di Ruffini è quello che tiene positivi i conti.",
    but: "Lì non si sceglie niente per comodità. Ruffini è il teorema del resto con la contabilità scritta, quindi l'angolo contiene la x che si dà in pasto, e la x che vale la pena dare è quella che annulla il divisore: x − 2 = 0 dà 2. Dividere per (x + 5) mette −5 nell'angolo, un negativo, perché è lì che x + 5 vale zero.",
    what: "la slide sul teorema del resto, dove il numero dato in pasto è quello che annulla il divisore e l'ultimo numero dell'ultima riga è f di quel numero",
    world: "Una pagina di divisioni con Ruffini sembra ugualmente in ordine qualunque segno sia finito nell'angolo: ogni colonna torna, e le radici che riporta appartengono al polinomio di qualcun altro.",
  },
  "corner-number-copied-from-the-divisor": {
    you: "Il numero nell'angolo è il termine noto del divisore, copiato così com'è scritto.",
    but: "Copialo così com'è e (x − 2) ci metterebbe −2, che non è quello che fa il metodo. L'angolo contiene la RADICE del divisore, la x che lo annulla, quindi x − 2 dà 2 e x + 5 dà −5. È anche il motivo per cui l'ultimo numero dell'ultima riga è f(angolo): Ruffini e una sola sostituzione sono lo stesso gesto scritto in due modi.",
    what: "la slide sul teorema del resto, dove il numero dato in pasto è quello che annulla il divisore e l'ultimo numero dell'ultima riga è f di quel numero",
    world: "È il modo più economico che esista per calcolare un polinomio, ed è quello che fa il chip della tua calcolatrice. Dagli il numero così com'è scritto invece della radice e risponde a una domanda che nessuno ha fatto, molto in fretta.",
  },
  "every-divisor-is-a-factor": {
    you: "Se f(x) viene diviso per (x − 3) allora 3 è una sua radice, quindi f(3) è 0.",
    but: "Questo è il caso in cui non avanza niente, e qui avanza 7. Il teorema del resto dice che f(3) È il resto, qualunque esso sia: f(x) = (x − 3)·Q(x) + 7, e mettere 3 cancella il primo termine e lascia in piedi il 7. Un divisore si guadagna il nome di fattore solo quando il resto viene zero.",
    what: "la slide sul teorema del resto, dove si scrive p(x) = (x − a)·Q(x) + R e sostituire a lascia dietro R",
    world: "Un codice di controllo, un anno bisestile e una confezione da dodici dipendono tutti da quello che avanza, non dal fatto che la divisione venga esatta. Supporre che il resto sia zero è supporre proprio la cosa che ti hanno chiesto di trovare.",
  },
  "vieta-product-keeps-the-constant-sign": {
    you: "Il prodotto delle radici è il termine noto, letto così com'è.",
    but: "Sviluppa (x − p)(x − q)(x − r) e al posto del termine noto c'è −pqr, perché ogni parentesi ha contribuito con un meno. Quindi per x³ − 4x² + x + 6 il prodotto è −6, e le radici lo confermano: si scompone in (x + 1)(x − 2)(x − 3), e (−1)(2)(3) fa davvero −6. Un grado pari è il caso in cui i meno si cancellano e il termine noto si legge direttamente.",
    what: "il campo di prova di Viète, dove si guardano i coefficienti assemblarsi a partire dalle radici invece di enunciarli",
    world: "Leggi il prodotto delle radici con il segno sbagliato e un modello dice che una temperatura, una carica o un saldo si stabilizza a +6 quando si stabilizza a −6. In ognuno di questi casi il segno è tutto il contenuto della risposta.",
  },
  "no-rational-root-means-no-root": {
    you: "Il teorema delle radici razionali elenca le radici possibili, quindi se nessuna funziona l'equazione non ne ha.",
    but: "Elenca ogni numero RAZIONALE che potrebbe essere una radice, ed esaurire la lista esclude solo quelli. Non dice niente sugli irrazionali, e x³ + 2x − 5 ne ha uno: f(1) = −2 mentre f(2) = 7, quindi la curva attraversa l'asse tra i due. La radice è 1,3283…, e nessuna frazione ci cade sopra, 4/3 compreso per quanto sembri vicino.",
    what: "la slide sulle radici razionali, dove la lista viene costruita e poi provata, e si dice di che cosa è una lista",
    world: "La maggior parte dei numeri che rispondono a domande reali è irrazionale, la diagonale di un quadrato compresa. Concludi nessuna radice razionale, quindi nessuna radice, e hai dichiarato irraggiungibile quella diagonale.",
  },
  "remainder-may-match-the-divisor": {
    you: "Un resto è quello che avanza, quindi può avere lo stesso grado del divisore.",
    but: "Qualunque cosa di grado 2 o più contiene ancora abbastanza da dividere per un divisore di grado 2, quindi la divisione non è finita. Il resto deve avere grado MINORE del divisore, il che qui lo lascia al massimo lineare: ax + b, o un numero da solo. È la stessa regola per cui nell'aritmetica normale il resto deve essere più piccolo del divisore.",
    what: "la slide sul teorema del resto, dove si scrive p(x) = (x − a)·Q(x) + R e ciò che avanza non ha più dove andare",
    world: "Il resto alla cassa segue la stessa regola: quello che restituisci deve essere più piccolo della moneta per cui stavi dividendo. Violala e la cassa tiene ancora soldi che appartengono alla risposta.",
  },
  "the-input-read-back-as-the-output": {
    you: "f(3) è una domanda sul 3, quindi è 3 quello che esce.",
    but: "Il 3 è quello che entra, e la divisione ha già detto che cosa esce. f(x) = (x − 3)·Q(x) + 7, quindi mettere 3 annulla la parentesi e lascia in piedi il resto: f(3) = 7. Il numero dato in pasto e il valore restituito sono due lavori diversi, e solo uno dei due è la risposta.",
    what: "la slide sul teorema del resto, dove si scrive p(x) = (x − a)·Q(x) + R e sostituire a lascia dietro R",
    world: "Dai un numero a un modello di costi e quello che torna è il costo, non il numero. Rileggere l'ingresso come uscita è il modo in cui un foglio di calcolo finisce per stampare le sue ipotesi come risultati.",
  },
  "answer-is-already-on-the-page": {
    you: "La risposta a una domanda sulle coordinate è uno dei numeri già stampati nella domanda.",
    but: "Queste formule creano numeri nuovi. A metà tra 2 e 6 c'è 4, che nessuno dei due estremi offriva, e un quarto di giro manda (3,4) in (−4,3), dove la vecchia x è sparita del tutto. Un numero copiato dalla domanda è l'unica cosa che il ragionamento non può produrre.",
    what: "le barre di p(a), dove ogni valore che provi alza una barra della sua altezza e nessuno è un numero copiato dalla domanda",
    world: "Un punto medio è un posto che nessuna misura ha mai visitato, e nella ricerca di qualcosa perso tra due avvistamenti è il primo posto in cui si guarda.",
  },
  "a-zero-in-the-fraction-makes-it-zero": {
    you: "Uno zero che compare da qualche parte nella frazione trascina tutto a zero.",
    but: "Zero sopra e zero sotto tirano in direzioni opposte, e nessuno dei due vince solo perché c'è. x/x resta 1 fino in fondo, x²/x scende a 0 e x/x² scappa via, quindi a decidere la risposta è quale dei due si annulla più in fretta.",
    what: "le tre frazioni il cui numeratore vale zero anch'esso in 2, dove solo quella che ha il fattore due volte sotto ha ancora un muro",
    world: "Zero diviso zero è l'unica forma dell'aritmetica che può venire qualunque cosa, ed è proprio per questo che è utile. Ogni derivata mai calcolata è uno zero su zero che si è rivelato avere una risposta.",
  },
}
