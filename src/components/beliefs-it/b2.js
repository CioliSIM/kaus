// ── Beliefs taken apart in chapter 2, in Italian ─────────────────────────
// Keyed by the same ids as beliefs/b2.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "inside-vs-outside": {
    you: "La soluzione di una disequazione di secondo grado è il tratto tra le radici.",
    but: "Tra o fuori si decide prima di guardare: confronta il segno di a con il lato dello zero indicato dal simbolo. Se sono d'accordo, la risposta sono i due bracci esterni; se no, è l'avvallamento tra di essi.",
    what: "la slide in cui le stesse parentesi con un meno in più scambiano ogni regione",
    world: "Sicuro tra queste due velocità e pericoloso fuori da queste due velocità sono istruzioni diverse per un pilota. Niente nell'aritmetica ti dirà quale delle due intendevi. Si decide prima di cominciare.",
  },
  "forgets-the-other-arm": {
    you: "La risposta è un solo tratto della retta.",
    but: "Fuori dalle radici sono due pezzi, non uno, uniti da ‘oppure’. Togliere il braccio sinistro lascia una risposta vera ma non completa.",
    what: "il costruttore di intervalli, dove una risposta in due pezzi va montata a mano",
    world: "Una fascia di tolleranza si sbaglia da entrambe le parti, troppo piccolo e troppo grande. Tieni un braccio solo e metà dei pezzi difettosi passa il controllo con il tuo certificato allegato.",
  },
  "and-instead-of-or": {
    you: "Due condizioni nella stessa risposta si uniscono con ‘e’.",
    but: "‘e’ comprende solo ciò che soddisfa entrambe, quindi x < −2 e x > 3 non comprende nessun numero. Due pezzi separati hanno bisogno di ‘oppure’: un numero va bene se sta in uno dei due.",
    what: "il campo di prova E / OPPURE, dove uno dei due lascia passare ogni numero",
    world: "Sotto i 18 anni oppure sopra i 65 è un gruppo di persone. Sotto i 18 e sopra i 65 non è nessuno, e la ricerca torna vuota mentre tu vai a cercare un problema nel database.",
  },
  "confuses-smallest-largest": {
    you: "Qualunque estremo risponde a una domanda sul valore estremo di un insieme di soluzioni.",
    but: "L'insieme va da un estremo all'altro, quindi il più piccolo e il più grande sono le sue due estremità. Quale ti viene chiesto decide quale estremità leggere.",
    what: "il costruttore di intervalli, dove ogni estremo si decide separatamente",
    world: "Un insieme di soluzioni ha due estremi e la domanda ne vuole sempre uno, la prima data in cui funziona o l'ultima. Leggi l'altro estremo e hai risposto a qualcosa che nessuno aveva chiesto.",
  },
  "strict-inequality-keeps-its-endpoint": {
    you: "Una radice fa parte della soluzione sia con > sia con ≥, perché è lì che l'espressione gira.",
    but: "In una radice l'espressione vale esattamente 0, e > chiede più di 0. La radice segna il bordo della regione invece di starci dentro, quindi un segno stretto la lascia fuori e solo ≥ la fa rientrare. Su −x²+x+6>0 questa sola distinzione è tutta la differenza tra 3 e 2.",
    what: "il costruttore di intervalli, dove ogni estremo si decide separatamente",
    world: "Un ponte omologato per meno di 40 tonnellate non è omologato per 40. Stretto e non stretto sono la differenza tra un limite che puoi raggiungere e uno che non puoi, e ogni norma di sicurezza è scritta su questo.",
  },
  "confuses-x-with-y": {
    you: "Perché l'espressione sia positiva, x deve essere positiva.",
    but: "x è l'ingresso, l'espressione è l'uscita, e sono libere di non essere d'accordo. x² + 4 è positiva in x = −100 con la stessa tranquillità che in x = 100.",
    what: "i tre tratti chiamati uno alla volta, dove la risposta è il lato in cui sta la curva e x è solo il punto in cui ti trovi",
    world: "Ingresso e uscita sono liberi di non essere d'accordo, ed è proprio per questo che una funzione è interessante. Una quantità perfettamente positiva può farti perdere soldi su ogni pezzo.",
  },
  "square-plus-positive-can-be-negative": {
    you: "x² + 1 < 0 ha soluzioni da qualche parte.",
    but: "Un quadrato non sta mai sotto zero, quindi x² + 1 non sta mai sotto uno. Chiedergli di essere negativo è chiedere un numero che non esiste, e ‘nessuna soluzione’ è una risposta vera.",
    what: "il caso Δ < 0, dove la curva non raggiunge mai l'asse",
    world: "Nessuna soluzione è un risultato, non un fallimento. A un algoritmo di ottimizzazione a cui si chiede di portare una somma di quadrati sotto zero è stata chiesta una cosa impossibile, e la cosa giusta è dirlo e fermarsi.",
  },
  "minimum-counts-as-below": {
    you: "Dove l'espressione è al minimo, la disequazione stretta è soddisfatta.",
    but: "Il più piccolo non è la stessa cosa di abbastanza piccolo. In x = 0 il valore di x² + 4 è 4, che è il suo minimo ed è ancora lontanissimo dall'essere negativo.",
    what: "la lettura del vertice, dove il punto più basso è stampato accanto all'obiettivo",
    world: "Un componente alla sua temperatura migliore può essere comunque oltre il limite, e un progetto approvato sul caso migliore fallisce in tutti gli altri.",
  },
  "boundary-instead-of-interval": {
    you: "Risolvere la condizione dà la risposta.",
    but: "Porre Δ = 0 trova il confine, il momento in cui il comportamento cambia. La domanda chiedeva dove il comportamento vale, cioè l'intervallo che quel confine delimita, non il confine stesso.",
    what: "i tre casi di Δ, dove Δ = 0 è l'unico momento in cui il tratto centrale si chiude in un punto e i casi ai due lati sono regioni intere",
    world: "È la differenza tra sapere che il ghiaccio fonde a zero e sapere quali temperature tengono al sicuro il tuo congelatore. Uno è un numero solo, l'altro è l'intervallo in cui vivi davvero.",
  },
  "square-read-as-linear": {
    you: "(x − 3)² ≤ 0 dice la stessa cosa di x − 3 ≤ 0.",
    but: "Il quadrato butta via il segno, quindi una parentesi negativa non rende negativo il quadrato. Un quadrato può solo arrivare a zero, mai andare sotto, quindi ≤ 0 lascia in piedi esattamente un punto.",
    what: "il caso della radice doppia, dove l'insieme delle soluzioni è un punto solo",
    world: "Il quadrato butta via il segno, ed è proprio per questo che il metodo dei minimi quadrati tratta un errore di −3 e uno di +3 come lo stesso sbaglio. La parentesi e il suo quadrato non sono lo stesso oggetto.",
  },
  "nonneg-confused-with-nonpos": {
    you: "Un quadrato non è mai negativo, quindi ‘quadrato ≤ 0’ è soddisfatta ovunque.",
    but: "Mai negativo vuol dire sempre uguale o sopra zero, quindi ‘uguale o sotto zero’ si può soddisfare solo dove le due cose si incontrano: nella radice, e da nessun'altra parte.",
    what: "il caso della radice doppia",
    world: "Una tolleranza scritta così permette esattamente un valore, e quasi mai è quello che l'autore intendeva.",
  },
  "length-from-one-endpoint": {
    you: "La lunghezza di un intervallo è il numero al suo estremo lontano.",
    but: "La lunghezza è una differenza, quindi è l'estremo lontano meno quello vicino. Da −1 a 3 fa 3 − (−1) = 4, e sono i due segni meno il motivo per cui non fa 2.",
    what: "la retta dei numeri, dove un intervallo si misura invece di leggerlo",
    world: "La lunghezza è una differenza, ed è per questo che un viaggio da −1 a 3 copre 4. Misura solo dall'estremo lontano e una linea del tempo dal 15 a.C. al 15 d.C. risulta lunga quindici anni.",
  },
  "one-exception-empties-the-set": {
    you: "x² > 0 non vale in x = 0, quindi non ha soluzioni.",
    but: "Un numero che non la soddisfa toglie un numero. Ogni altro numero reale al quadrato dà qualcosa di positivo, quindi la soluzione è tutta la retta con un solo buco. Non avere soluzioni richiede che la disuguaglianza sia falsa ovunque, che è quello che fa x² + 1 < 0 e che x² > 0 non fa mai.",
    what: "il caso Δ < 0, dove la curva non raggiunge mai l'asse",
    world: "Una regola che vale ovunque tranne in un solo punto è il modo in cui funziona un pendolo, in cui funziona una lente, e in cui è scritta quasi ogni legge fisica.",
  },
}
