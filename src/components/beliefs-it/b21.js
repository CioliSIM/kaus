// ── Beliefs taken apart in chapter 21, in Italian ────────────────────────
// Keyed by the same ids as beliefs/b21.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "derivative-is-the-same-function": {
    you: "Derivare restituisce la stessa curva, quindi la derivata in un punto è solo quanto vale lì la funzione.",
    but: "f′ è un'altra funzione, e la sua altezza in ogni x è quanto ripidamente sta salendo f lì. x² − 4x vale −3 in x = 3 mentre la sua pendenza è 2, e il seno diventa coseno invece di restare seno.",
    what: "la slide della regola della potenza, dove tre letture di pendenza si prendono a mano da f e f′ si disegna solo dopo, passando per quelle",
    world: "Posizione e velocità sono due letture separate, ed è per questo che un'auto ha sia un contachilometri sia un tachimetro.",
  },
  "exponent-does-one-job": {
    you: "Derivare xⁿ è una mossa sola, quindi l'esponente o scende davanti o cala di uno, non entrambe le cose.",
    but: "Succedono entrambe, e nessuna è facoltativa. L'n davanti conta quante copie di x disturba una piccola spinta, e il calo di sopra è la copia che quella spinta consuma, quindi una risposta a cui manca una delle due metà è la derivata di un'altra curva.",
    what: "la slide della regola della potenza, dove la stessa regola si trascina per n da 1 a 5 e ogni risposta fatta a metà viene nominata",
    world: "Perdi una delle due metà della mossa e la velocità che riporti è sbagliata di un fattore che cresce con la potenza, quindi più grande è ciò che stai modellando, più sei lontano.",
  },
  "chain-rule-inner-at-speed-one": {
    you: "La derivata di una parentesi è la derivata dell'esterno, e ciò che sta dentro viene dietro intatto.",
    but: "Una composizione porta due velocità e si moltiplicano, come ingranaggi in serie. Lascia fuori quella interna e hai dichiarato in silenzio che l'interno si muove a velocità uno, o su x² + y² = 50 che y non si muove con x, e nessuna delle due cose è vera.",
    what: "la scheda dei due ingranaggi, dove la velocità esterna e quella interna si moltiplicano e l'ingranaggio dimenticato viene nominato",
    world: "È una conversione di unità che dimentica la conversione: la risposta sembra ragionevole ed è sbagliata di quanto stava facendo l'interno.",
  },
  "product-rule-single-term": {
    you: "La derivata di un prodotto è un termine solo, perché in realtà cambia una cosa alla volta.",
    but: "Entrambi i fattori si muovono insieme e ogni movimento va contato da solo, quindi la risposta è una somma. Ogni termine che la regola produce ha esattamente un fattore derivato e l'altro lasciato esattamente com'era, che è una forma che puoi controllare prima di controllare qualunque aritmetica.",
    what: "la scheda della regola del prodotto, dove ogni parte fa il suo turno a derivare mentre l'altra resta ferma",
    world: "Il ricavo è prezzo per quantità, e quando cambiano entrambi ti servono entrambi i termini per sapere in che verso sta andando davvero il ricavo.",
  },
  "ignores-the-free-side": {
    you: "Duecento metri di recinzione chiudono lo stesso campo che ci sia o no un fiume lungo un lato.",
    but: "Il fiume paga per un lato, quindi la recinzione deve coprirne solo tre, e questo cambia quale forma la spende meglio. Con quattro lati la risposta è un quadrato; con tre è largo il doppio della profondità, e l'area che ottiene è doppia.",
    what: "la slide dell'ottimizzazione, dove f′ = 0 trova i sospetti e f″ decide quale di loro è il massimo",
    world: "Ogni vera ottimizzazione ha un vincolo così, e il vincolo è di solito dove sta la risposta interessante.",
  },
  "optimum-is-always-a-square": {
    you: "Qualunque sia l'impostazione, la massima area per una data lunghezza di recinzione è un quadrato.",
    but: "Il quadrato vince solo quando tutti e quattro i lati costano lo stesso. Cambia ciò che si spende e il vincitore cambia con lui: un lato libero lo rende un rettangolo 2:1, e una diagonale fissa lo rende ancora un'altra cosa. La forma è una risposta, non una regola.",
    what: "il metodo dell'ottimizzazione, il cui primo passo è scrivere ciò che vuoi come una funzione di una sola variabile, ed è lì che una forma smette di essere un'ipotesi",
    world: "Una scatoletta di fagioli non ha la forma che usa meno metallo, perché coperchio e fondo costano più del lato curvo, e la risposta si sposta con il prezzo.",
  },
  "quotient-differentiated-top-and-bottom": {
    you: "Un quoziente si deriva derivando il numeratore e il denominatore.",
    but: "Quella è la mossa di de l'Hôpital ed è autorizzata solo da una forma 0/0 o ∞/∞. Qui x/(x+1) in 1 vale 1/2, un numero perfettamente normale, quindi la regola del quoziente è l'unica strada e restituisce 1/(x+1)². Leggere 1/1 = 1 risponde a un limite che nessuno ha mai chiesto.",
    what: "la scheda di de l'Hôpital, dove numeratore e denominatore si derivano separatamente e la regola del quoziente non entra mai",
    world: "Derivare separatamente sopra e sotto è un'altra regola con una licenza attaccata, e la licenza è uno zero su zero. Usata dove non si applica restituisce un numero che sembra perfettamente ragionevole.",
  },
  "lhopital-differentiates-the-quotient": {
    you: "De l'Hôpital vuol dire derivare tutta la frazione e poi prendere il limite.",
    but: "Sostituisce il numeratore con la derivata del numeratore e il denominatore con la derivata del denominatore, separatamente. Derivare invece il quoziente porta dentro la regola del quoziente e risponde a tutt'altra domanda, di solito una senza più nessuno 0/0 da sistemare.",
    what: "la scheda di de l'Hôpital, dove numeratore e denominatore si derivano separatamente e la regola del quoziente non entra mai",
    world: "Derivare tutta la frazione è un lavoro più faticoso che risponde a un'altra domanda.",
  },
  "linear-term-dropped": {
    you: "Il termine al quadrato è quello che conta, quindi un termine con una semplice x si può lasciare fuori dal calcolo.",
    but: "Ogni termine contribuisce con la sua pendenza, e uno lineare contribuisce con una costante: x² − 4x si deriva in 2x − 4, che in x = 3 vale 2 e non 6. Toglierlo sposta anche il minimo di 3x² − 12x + 1 da x = 2 a x = 0, e la curva gira chiaramente altrove.",
    what: "la slide della regola della potenza, dove tre letture di pendenza si prendono a mano da f e f′ si disegna solo dopo, passando per quelle",
    world: "Toglilo e un modello di un costo che scende lo dichiara piatto, e la decisione che segue è quella sbagliata.",
  },
  "second-derivative-read-as-direction": {
    you: "Una derivata seconda positiva dice che la curva sale.",
    but: "f″ riferisce su f′, non su f. Su 1/x tra 0,4 e 3 le pendenze salgono da −6,25 verso zero e non ci arrivano mai, quindi la curva scende per tutto il tragitto piegandosi verso l'alto. Scendere ed essere concava verso l'alto stanno insieme senza nessuna contraddizione, perché i due segni rispondono a domande diverse.",
    what: "la slide dell'ottimizzazione, dove f′ = 0 trova i sospetti e f″ decide quale di loro è il massimo",
    world: "Un'auto che frena forte sta rallentando e va comunque avanti, e quei due fatti vivono in derivate diverse. Leggi la seconda come direzione e riporti un'auto che si è fermata.",
  },
  "second-derivative-sign-read-backwards": {
    you: "f″ > 0 vuol dire che la curva si piega verso il basso.",
    but: "f″ è la velocità di cambiamento della pendenza, quindi positiva vuol dire che la pendenza sta crescendo e la curva gira verso l'alto, come una coppa che trattiene l'acqua. x² ha f″ = 2 ovunque e si apre verso l'alto. Il segno è anche ciò che distingue un minimo da un massimo, quindi leggerlo al contrario trasforma ciascuno nell'altro.",
    what: "la slide dell'ottimizzazione, dove f′ = 0 trova i sospetti e f″ decide quale di loro è il massimo",
    world: "Leggi il segno al contrario e la parabola che costruisci disperde il segnale invece di raccoglierlo nel fuoco.",
  },
  "inner-function-differentiated-in-place": {
    you: "Il fattore in più della regola della catena va dentro la parentesi.",
    but: "Moltiplica da fuori: sin(x³) si deriva in cos(x³) · 3x², con la parentesi lasciata com'è. cos(3x) è la derivata di sin(3x)/3, un'altra funzione, e non supera la verifica più facile che ci sia, perché la vera derivata in x = 0 è 0 mentre cos(0) è 1.",
    what: "la scheda dei due ingranaggi, dove la velocità esterna e quella interna si moltiplicano e l'ingranaggio dimenticato viene nominato",
    world: "Su una dose che decade o un segnale che oscilla, la risposta allora non è solo sbagliata di un fattore, ha la forma sbagliata: la curva giusta per una funzione che nessuno ha chiesto.",
  },
}
