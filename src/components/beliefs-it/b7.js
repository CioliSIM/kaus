// ── Beliefs taken apart in chapter 7, in Italian ─────────────────────────
// Keyed by the same ids as beliefs/b7.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "limit-is-the-value-at-the-point": {
    you: "Il limite in a è quanto vale la funzione in a, quindi se lì non c'è niente anche il limite è non definito.",
    but: "Il limite legge i vicini di a e non ha il permesso di leggere a stesso. (x²−4)/(x−2) non ha nessun valore in 2 e va comunque verso 4 da entrambi i lati, ed è per questo che un punto mancante al limite non costa niente.",
    what: "le tre immagini della continuità, dove lo stesso limite sopravvive a f(2) che prima manca e poi è sbagliata",
    world: "Quel divieto è l'unico motivo per cui un tachimetro può mostrarti una velocità in un istante, quando in un solo istante niente si è mosso.",
  },
  "limit-is-the-approach-point": {
    you: "Il limite è il numero verso cui va x, dato che è il numero che la domanda ti mette davanti.",
    but: "x → 2 dice dove ti trovi, non che cosa stai leggendo. La risposta è l'altezza verso cui va la curva, e le due possono essere diverse: con x vicino a 2 il valore di (x²−4)/(x−2) è vicino a 4.",
    what: "le due letture della distanza, |x−2| sull'ingresso e |f(x)−4| sull'uscita, che si riducono fianco a fianco",
    world: "Dove ti trovi e che cosa stai leggendo sono due numeri diversi. Confonderli è rispondere a una domanda sulla temperatura con l'ora, con gentilezza e precisione.",
  },
  "a-break-means-the-sides-disagree": {
    you: "Dove la regola cambia o il grafico si interrompe, i due lati devono andare in posti diversi, quindi non c'è niente a cui avvicinarsi.",
    but: "Un'interruzione dice solo che il punto stesso manca o è fuori posto. Entrambi i lati possono comunque puntare allo stesso numero: x+1 e 3−x sono formule diverse e arrivano entrambe a 2 quando x arriva a 1.",
    what: "i limiti da un lato nella giuntura, dove si guardano due formule diverse incontrarsi in un unico valore comune",
    world: "Entrambi i lati possono comunque andare verso lo stesso numero, ed è la differenza tra un buco che puoi riempire e un salto che non puoi.",
  },
  "two-limits-need-not-agree": {
    you: "Un limite esiste appena la funzione ha un posto dove andare da ciascun lato.",
    but: "Due destinazioni non sono un limite, sono un salto. A sinistra di 1 i valori vanno verso 3 e a destra verso 0, ed entrambi esistono, eppure non ci si avvicina a nessun numero singolo. Esistere è metà della condizione e coincidere è l'altra metà.",
    what: "i limiti da un lato nella giuntura, dove i due arrivi si confrontano invece di trovarli e basta",
    world: "Due destinazioni non sono un limite, sono un salto, e un salto è fisicamente reale: la pressione attraverso un'onda d'urto, il prezzo nell'istante in cui apre un mercato.",
  },
  "x-grows-so-the-expression-grows": {
    you: "Quando x scappa all'infinito tutto ciò che è costruito con x scappa con lei, quindi il limite è infinito.",
    but: "x sta sopra e sotto, e la crescita da una parte si spende per compensare la crescita dall'altra. (2x+1)/(x+3) sale verso 2 quando x cresce e non lo raggiunge mai, perché le due metà crescono allo stesso ritmo.",
    what: "i limiti all'infinito, dove la crescita sopra si misura contro la crescita sotto invece di dare per scontato che vinca",
    world: "La crescita sopra si spende per compensare la crescita sotto, quindi un rapporto può salire per sempre senza mai superare 2. È così che una popolazione si stabilizza su una capacità massima invece di esplodere.",
  },
  "one-coefficient-instead-of-the-ratio": {
    you: "All'infinito la risposta è il coefficiente direttivo che hai davanti, quindi leggilo.",
    but: "Sopravvive solo il rapporto tra i due coefficienti direttivi, e solo quando i gradi coincidono. In (2x+1)/(x+3) contano sia il 2 sopra sia l'1 sotto, e in 1/x i gradi non coincidono proprio, quindi nessun coefficiente da solo è la risposta.",
    what: "i limiti all'infinito, dove si confrontano prima i gradi e i coefficienti contano solo quando i gradi sono pari",
    world: "Quel singolo numero è il valore su cui si assesta un sistema dopo che tutto ciò che è transitorio si è spento, che di solito è l'unica cosa che interessava a qualcuno.",
  },
  "no-limit-in-a-factor-kills-the-limit": {
    you: "Se un fattore non ha limite, non può averne uno neanche il prodotto.",
    but: "Un fattore senza limite può comunque essere limitato, e limitato è tutto ciò che serve. sin(1/x) non si stabilizza mai ma non esce mai da [−1, 1], quindi x²·sin(1/x) è intrappolato tra −x² e x² ed entrambi si chiudono su 0. Rifiutarsi di stabilizzarsi non è la stessa cosa che essere grandi.",
    what: "l'esempio svolto con de l'Hôpital, che porta (1−cos x)/x a 0 e non all'1/2 ricordato",
    world: "Un involucro che si restringe zittisce un segnale che oscilla ancora esattamente veloce come sempre.",
  },
  "standard-limit-recalled-not-checked": {
    you: "I limiti 0/0 da sapere hanno risposte fisse, quindi la mossa è ricordare quello che sembra più vicino.",
    but: "Ogni risultato notevole è legato alla sua forma esatta: sin x/x fa 1, (1−cos x)/x² fa 1/2 e (1−cos x)/x fa 0. Cambia quello che sta sotto e cambia con lui la gara tra numeratore e denominatore, quindi il numero ricordato appartiene a un'altra domanda.",
    what: "l'esempio svolto con de l'Hôpital, che porta (1−cos x)/x a 0 e non all'1/2 ricordato",
    world: "L'approssimazione per angoli piccoli dietro ogni calcolo di ottica è uno di questi, ed è vera solo all'ordine giusto.",
  },
  "bottom-to-zero-means-it-blows-up": {
    you: "Un denominatore che va a zero basta da solo: la frazione scappa all'infinito.",
    but: "Scappa solo se il numeratore non si annulla insieme a lui. In (1−cos x)/x² il numeratore si assottiglia allo stesso ritmo x², quindi i due rimpicciolimenti si compensano e il valore si stabilizza su 1/2 invece di scappare.",
    what: "la slide sullo 0/0, dove si guardano numeratore e denominatore crollare a zero nello stesso momento",
    world: "Quando entrambi si assottigliano allo stesso ritmo il rapporto si stabilizza, e quell'equilibrio è ciò che è davvero ogni tasso di variazione in fisica.",
  },
  "continuity-is-about-being-defined": {
    you: "Una funzione è continua in un punto purché lì abbia un valore.",
    but: "Avere un valore è una delle tre cose che servono, e quella che fa il lavoro è che il limite coincida con lui. Un salto ha un valore perfettamente valido da entrambi i lati ed è comunque rotto, perché l'avvicinamento e l'arrivo non sono d'accordo.",
    what: "le tre immagini della continuità, dove lo stesso limite sopravvive a f(2) che prima manca e poi è sbagliata",
    world: "Un sensore che salta tra due letture ha un valore in ogni istante ed è comunque inutilizzabile, perché ciò che lo rende utilizzabile è che i due lati siano d'accordo.",
  },
  "one-sided-limit-takes-the-other-side": {
    you: "Un limite in 3 è lo stesso da entrambi i lati, quindi il piccolo più sopra il 3 si può ignorare.",
    but: "Il più dice che x scende a 3 dall'alto, dove x − 3 è un piccolo numero positivo e 1/(x − 3) è enorme e positivo. Dal basso lo stesso denominatore è piccolo e negativo, e il valore va a −∞. Le due risposte differiscono per un segno perché il segno di x − 3 è l'unica cosa cambiata.",
    what: "i limiti da un lato nella giuntura, dove si guardano due formule diverse incontrarsi in un unico valore comune",
    world: "Un prezzo raggiunto da un mercato in salita e lo stesso prezzo raggiunto da uno in discesa non sono lo stesso evento, e solo l'avvicinamento dice quale.",
  },
  "constant-read-as-the-value": {
    you: "Quando una regola va calcolata, la costante scritta dentro è il valore, perché è la parte senza x da calcolare.",
    but: "Ogni termine fa la sua parte. Il pezzo 3 − x in x = 1 vale 2, e leggere il 3 risponde invece a che cosa fa quella regola in x = 0. In questa giuntura entrambi i pezzi fanno 2, ed è proprio per questo che il limite esiste, e il 3 non appartiene a nessuno dei due lati.",
    what: "i limiti da un lato nella giuntura, dove entrambe le formule si calcolano nel valore comune invece di leggerle",
    world: "Ogni termine fa la sua parte, anche quelli che sembrano non c'entrare niente. Leggi la costante e hai risposto a che cosa fa la regola in zero, che era un'altra domanda.",
  },
  "substitutes-into-one-term": {
    you: "Quando la frazione non accetta il numero, lo metto nella parte che funziona ancora e leggo quella.",
    but: "In x = 1 il numeratore è 1³ − 1, che fa 0 e non 1: il −1 ne fa parte. Numeratore e denominatore arrivano entrambi a zero, ed è il segno che hanno in comune il fattore (x − 1). Semplificalo e resta x² + x + 1, che lì vale 3.",
    what: "la slide sullo 0/0, dove un fattore comune è ciò che la forma nasconde",
    world: "Sostituisci nella metà che funziona ancora e una risposta perfettamente reale viene riportata come assurda. È così che un limite che esiste finisce scritto come non definito.",
  },
  "fast-wobble-means-unbounded": {
    you: "Qualcosa che oscilla sempre più in fretta mentre si avvicina a un punto deve scappare all'infinito.",
    but: "Un seno resta tra −1 e 1 per quanto in fretta oscilli, quindi x²·sin(1/x) è intrappolato tra −x² e x², ed entrambi vanno a 0. Quanto in fretta oscilla non è quanto diventa grande.",
    what: "il confronto, dove un solo fattore limitato è tutta la gabbia",
    world: "Quanto in fretta qualcosa vibra e quanta strada fa sono indipendenti. Un diapason suona 440 volte al secondo e si muove quasi niente, e il seno resta tra −1 e 1 per quanto frenetico sembri.",
  },
  "lhopital-works-on-any-fraction": {
    you: "De l'Hôpital è la strada rapida per un limite di una frazione, quindi derivare numeratore e denominatore è sempre permesso.",
    but: "È un teorema con una condizione davanti: la frazione deve prima ridursi a 0/0 o ∞/∞. In x = 0 la frazione (x + 1)/(x + 2) si sostituisce direttamente in 1/2 senza niente in mezzo. Deriva comunque sopra e sotto e ottieni 1/1 = 1, che qui non è il limite di niente. È la forma indeterminata a dare il permesso, quindi sostituire prima non è una formalità, è il controllo.",
    what: "la slide su de l'Hôpital, la cui scheda nomina l'unico momento in cui si ricorre alla regola: la sostituzione che restituisce 0/0 o ∞/∞ senza scomposizioni o coniugati disponibili",
    world: "Deriva numeratore e denominatore di una frazione che non è mai stata indeterminata ed esce una risposta, sbagliata, con ogni riga che sembra corretta e niente a valle che lo segnali.",
  },
  "continuity-demands-smoothness": {
    you: "Una funzione continua deve anche essere liscia, quindi uno spigolo rompe la continuità.",
    but: "Essere liscia è una richiesta separata e più forte. |x| è continua ovunque e ha uno spigolo in 0: la puoi disegnare senza staccare la penna, che è tutto ciò che chiede la continuità. Uno spigolo ti costa la derivabilità, non la continuità. Le tre condizioni sono davvero tutto: f(a) esiste, il limite esiste, e sono lo stesso numero.",
    what: "le tre immagini della continuità, dove lo stesso limite sopravvive a f(2) che prima manca e poi è sbagliata",
    world: "Una palla che rimbalza, un segnale raddrizzato e uno scaglione fiscale hanno tutti degli spigoli e nessuno è rotto. Escludi uno spigolo come rottura e hai escluso la maggior parte delle funzioni di cui è fatto davvero il mondo.",
  },
}
