// ── Beliefs taken apart in chapter 17, in Italian ────────────────────────
// Keyed by the same ids as beliefs/b17.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "x-and-t-interchangeable": {
    you: "x e t sono due nomi per lo stesso numero, quindi il valore di x entra direttamente ovunque compaia t.",
    but: "x = 2t dice che x è il doppio di t, non che è t, e x = t + 1 dice che t è uno meno di x invece che uno più. Il parametro va ricavato prima dall'equazione di x, perché ogni passo successivo riguarda la t che x fissa e non x stessa.",
    what: "lo schema dove t entra come terza variabile che guida x e y e non risponde a nessuna delle due",
    world: "Il parametro va ricavato prima di poterlo usare, perché i due sono legati e non uguali. In un'animazione è l'orologio e x è il punto in cui si trova la cosa, e confonderli vuol dire confondere il tempo con il posto.",
  },
  "trig-pair-is-always-unit": {
    you: "cos e sin disegnano sempre la circonferenza unitaria, quindi un numero che li moltiplica non cambia niente.",
    but: "Il moltiplicatore è la portata: 5cos(t) arriva fino a 5 mentre 3sin(t) arriva solo a 3, quindi l'identità torna come (x/5)² + (y/3)² = 1 invece che x² + y² = 1. L'identità riguarda cos e sin stessi, e qualunque cosa stia davanti a loro va portata attraverso.",
    what: "l'eliminazione fatta su x = 2cos(t), y = 2sin(t), dove il 2 sopravvive e arriva al quadrato come 4",
    world: "Il moltiplicatore è la portata, quindi due moltiplicatori diversi disegnano un'ellisse e non una circonferenza. È la differenza tra una ruota e una camma, e una camma è ciò che apre le valvole in un motore.",
  },
  "slope-ratio-inverted": {
    you: "dy/dx per una curva parametrica è dx/dt diviso dy/dt.",
    but: "La pendenza è salita su avanzamento, quindi la salita deve stare sopra: dy/dt su dx/dt. Al contrario risponde a quanto si muove x per unità di y, che è il reciproco della pendenza e coincide con essa solo dove entrambi valgono 1.",
    what: "la ricavazione con il tic che si semplifica, dove salita su avanzamento mette dy/dt sopra dx/dt e il tic comune si divide via",
    world: "Al contrario ti dice quanto sei andato in orizzontale per unità in su, che su un tratto quasi piano è un numero enorme dove ne serviva uno minuscolo.",
  },
  "parametric-reads-as-a-graph": {
    you: "x=cos(t), y=sin(t) è un grafico, quindi disegna un'onda come fanno cos e sin.",
    but: "Un'onda è ciò che ottieni disegnando l'uno o l'altro contro t. Qui t non è proprio un asse: guida entrambe le coordinate insieme, e un punto il cui x² + y² resta a 1 per ogni t non ha altro posto dove andare che in giro su una circonferenza.",
    what: "lo schema dove t entra come terza variabile che guida x e y e non risponde a nessuna delle due",
    world: "Qui il parametro non è proprio un asse. Guida entrambe le coordinate insieme e un punto si muove, ed è così che si scrive davvero ogni animazione, ogni orbita e ogni percorso di un robot.",
  },
  "eliminating-is-substituting-zero": {
    you: "Eliminare il parametro vuol dire porre t uguale a zero e guardare che cosa resta.",
    but: "Porre t=0 dà un punto della curva, non la curva. Eliminare vuol dire trovare la relazione tra x e y che vale per ogni t insieme, ed è per questo che la mossa solita è un'identità come cos²+sin²=1 invece di un numero.",
    what: "l'eliminazione fatta su x = 2cos(t), y = 2sin(t), dove il 2 sopravvive e arriva al quadrato come 4",
    world: "È il binario invece della corsa lungo di esso, ed è per questo che un crash test chiede il percorso dell'auto e non dov'era a quattro secondi.",
  },
  "vertical-line-test-read-as-shape": {
    you: "Una curva non è una funzione quando è curva, o quando ha un'interruzione.",
    but: "Il test è se una x può portare due valori di y. x=t, y=1/t ha un'interruzione e lo supera; una circonferenza è liscia ovunque e non lo supera, perché quasi ogni retta verticale la incontra due volte. La forma non c'entra niente.",
    what: "lo schema dove t entra come terza variabile che guida x e y e non risponde a nessuna delle due",
    world: "Il test è se un ingresso può portare due uscite, e la regolarità non c'entra niente. Una circonferenza è liscia ovunque e non lo supera, ed è proprio per questo che le circonferenze hanno bisogno di parametri.",
  },
  "eliminating-confused-with-differentiating": {
    you: "Eliminare il parametro è ciò che fai per derivare una curva parametrica.",
    but: "L'eliminazione toglie t e lascia un'equazione in x e y, la forma cartesiana della stessa curva: x = t, y = t² diventa y = x². Derivare è un'operazione diversa, e per una curva parametrica si fa senza eliminare niente, come dy/dt su dx/dt.",
    what: "l'eliminazione fatta su x = 2cos(t), y = 2sin(t), dove il 2 sopravvive e arriva al quadrato come 4",
    world: "Derivare chiede quanto velocemente si muove il punto lungo di essa. Le montagne russe hanno un solo binario e molte corse possibili, e quelle sono le due domande.",
  },
  "landmark-wave-value-guessed": {
    you: "A un angolo notevole l'onda è a 0 o a 1, quindi sin(2π) è 1 e cos(π) è 0.",
    but: "Un giro completo riporta il punto dove era partito, (1, 0), quindi sin(2π) = 0 e cos(2π) = 1. Mezzo giro arriva in (−1, 0), quindi cos(π) = −1. Le due coordinate del punto sulla circonferenza sono i due valori, ed è per questo che leggerli dal disegno batte ricordarli.",
    what: "la slide della cicloide, dove l'angolo stesso della circonferenza che rotola guida entrambe le coordinate e si guarda un giro completo chiudersi",
    world: "Controllarlo sulla circonferenza richiede due secondi e non sbaglia mai, ed è per questo che vale la pena portarsi la circonferenza in testa.",
  },
}
