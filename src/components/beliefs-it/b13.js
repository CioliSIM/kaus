// ── Beliefs taken apart in chapter 13, in Italian ────────────────────────
// Keyed by the same ids as beliefs/b13.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "i-squared-is-positive": {
    you: "i² fa +1, perché elevare al quadrato un numero non può mai lasciarlo negativo.",
    but: "i esiste proprio per il motivo opposto: è il numero costruito per avere quadrato −1, e niente sulla retta reale sa fare quel lavoro. Leggi i² come +1 e i è solo ±1 travestito, il secondo asse non si apre mai, e (5−2i)(5+2i) dà 21 invece di 29.",
    what: "l'unica riga che definisce i, dove i² è −1 per dichiarazione e ogni altra potenza si ricava da quello e da nient'altro",
    world: "Rifiutalo e metà dell'ingegneria elettrica non ha più una lingua in cui essere scritta.",
  },
  "i-squared-stays-imaginary": {
    you: "Una i non se ne va mai: moltiplicare i per se stesso, quante volte si voglia, lascia sempre una i nella risposta.",
    but: "Elevare i al quadrato è l'unica mossa che esce dall'asse immaginario, perché i² è il semplice numero reale −1. È quel passaggio che permette ai due assi di mescolarsi, ed è per questo che i¹⁰⁰ è 1 e un numero per il suo coniugato esce senza nessuna parte immaginaria.",
    what: "le quattro potenze di i, dove moltiplicare per i ancora e ancora torna al punto di partenza dopo quattro passi",
    world: "È con quel passaggio che una corrente alternata, che non fa altro che girare in tondo, porta vero calore in un termosifone.",
  },
  "i-squared-is-nothing": {
    you: "Il termine i² non è né una cosa né l'altra, quindi si può lasciare fuori dallo sviluppo.",
    but: "i² ha un valore, e il valore è −1, quindi quel termine è l'unico punto in cui un prodotto guadagna un numero reale che all'inizio non aveva. Toglilo da (5−2i)(5+2i) e 29 scende a 25, perdendo proprio la parte che rendeva utile moltiplicare per il coniugato.",
    what: "il prodotto ricavato a mano, dove distribuire trasforma i² in −1 e il −1 è ciò che porta un termine dalla parte immaginaria a quella reale",
    world: "Toglilo e un calcolo di impedenza perde del tutto la resistenza, lasciando un circuito che non può dissipare niente.",
  },
  "adds-the-points-instead-of-subtracting": {
    you: "Per misurare la distanza tra due punti, combinali e prendi il modulo.",
    but: "Sommare 7+2i e 2−10i dà 9−8i, un terzo punto da qualche altra parte del piano, e la sua lunghezza √145 misura quanto quel punto è lontano dall'origine. La freccia tra i due punti è la loro differenza, 5+12i, e la sua lunghezza è 13.",
    what: "il campo di prova a due binari, dove a e b sono comandi separati e la distanza r si ricostruisce da entrambi insieme",
    world: "Una distanza è una sottrazione, sul piano complesso esattamente come su una mappa.",
  },
  "parts-add-into-one-number": {
    you: "La i è solo un'etichetta, quindi il 3 e il 4 in 3+4i sono due numeri normali che fanno 7.",
    but: "Corrono ad angolo retto, quindi non si mettono mai in fila uno dopo l'altro. Orizzontale e verticale si combinano solo lungo la diagonale, ed è per questo che la lunghezza di 3+4i è √(9+16)=5, e una somma tiene le sue due parti su assi separati invece di metterle insieme.",
    what: "il campo di prova a due binari, dove a e b sono comandi separati e la distanza r si ricostruisce da entrambi insieme",
    world: "È lo stesso motivo per cui tre isolati a est e quattro a nord ti lasciano a cinque isolati da casa e non a sette.",
  },
  "sign-does-not-move-the-point": {
    you: "Un meno davanti a una parte è contabilità, quindi cambiarne uno non sposta davvero il numero.",
    but: "Ogni segno dice da quale parte dell'origine sta quella coordinata, quindi cambiarne uno porta il punto in un altro quadrante con un argomento diverso. È per questo che −1+i ha argomento 135° mentre 1−i ha −45°, e che lo specchio richiesto da un coniugato può spostare l'altezza e nient'altro.",
    what: "i comandi a e b sul piano, dove muovere uno dei due porta il punto in tutt'altro posto",
    world: "In un segnale quello è uno sfasamento, e uno sfasamento si sente.",
  },
  "part-labels-interchangeable": {
    you: "Quale dei due numeri sia la parte reale e quale quella immaginaria è una questione di ordine, non di significato.",
    but: "La i è un'etichetta che dice che il suo numero si misura in verticale, quindi 3+2i e 2+3i sono punti diversi e solo uno dei due risponde. Scambiare le etichette sposta il numero, e la parte immaginaria di 5+i è l'1 che porta la i, mai il 5.",
    what: "la riga che dice che a è quanto si va in orizzontale e b quanto si va in su, con la i come etichetta della quantità verticale",
    world: "Due numeri con le parti scambiate sono due punti diversi, riflessi l'uno nell'altro, e solo uno dei due risponde alla domanda.",
  },
  "lengths-follow-angles": {
    you: "Qualunque cosa una moltiplicazione faccia all'angolo, la fa anche alla lunghezza.",
    but: "Sono due azioni separate che succedono nello stesso istante: le lunghezze si moltiplicano mentre gli angoli si sommano. Gli angoli sono periodici e le lunghezze no, quindi (1+i)⁸ torna nella direzione da cui era partito e arriva comunque a 16 invece che a 1.",
    what: "il campo di prova da trascinare, dove allungare un vettore senza ruotarlo e ruotarlo senza allungarlo mostra che i due effetti non si mescolano mai",
    world: "Quella separazione è tutto il motivo per cui una sola moltiplicazione complessa può descrivere una cosa che gira e cresce insieme, cioè ogni oscillazione della fisica.",
  },
  "conjugate-negates-the-wrong-part": {
    you: "Il compagno di 2+i si trova cambiando il segno che gli sta davanti.",
    but: "Un coniugato riflette rispetto all'asse reale, quindi gira solo la parte immaginaria: 2+i fa coppia con 2−i. Cambiare segno alla parte reale sposta il punto a sinistra invece che in basso, e −2+i non è un riflesso di 2+i rispetto a nessun asse del piano.",
    what: "la scheda sul compagno che annulla il tuo angolo, dove il gemello è lo stesso punto riflesso sotto l'asse reale e (a+bi)(a−bi) esce reale",
    world: "È la mossa che toglie la parte complessa da un denominatore, e funziona solo perché il riflesso è esattamente quello.",
  },
  "conjugate-flips-both-signs": {
    you: "Il compagno di 2+i è −2−i, perché un coniugato cambia il segno.",
    but: "Cambia solo la parte immaginaria. Coefficienti reali vogliono dire che il polinomio non sa distinguere i da −i, quindi scambiarli deve lasciarlo invariato, e quello scambio tocca la i e nient'altro: 2+i fa coppia con 2−i.",
    what: "la scheda sul compagno che annulla il tuo angolo, dove cambiare il segno di b è tutta la mossa e i termini con i si annullano a vicenda",
    world: "Un polinomio a coefficienti reali non sa distinguere i da −i, quindi le sue radici complesse arrivano sempre in coppie speculari. Tutte, sempre, ed è per questo che un filtro reale non ha mai un solo polo complesso.",
  },
  "bounded-orbit-means-whole-numbers": {
    you: "Un'orbita fatta di numeri interi è un'orbita ordinata, quindi il punto è dentro l'insieme.",
    but: "Dentro vuol dire che l'orbita resta limitata per sempre, e 0, 1, 2, 5, 26 sta già raddoppiando e poi elevando al quadrato verso l'esterno. I numeri interi sono una coincidenza di c=1, non la prova di niente: il test è se i termini restano fermi, e questi se ne stanno andando.",
    what: "la slide di Mandelbrot, dove un'orbita si fa avanzare a mano e la si guarda stabilizzarsi o scappare",
    world: "L'insieme di Mandelbrot si disegna facendo quel test qualche milione di volte, e l'ordine non è mai il test.",
  },
  "parts-subtract-into-one-number": {
    you: "La i è solo un'etichetta, quindi il 3 e il 4 in 3+4i sono due numeri normali la cui differenza è la grandezza.",
    but: "Le due parti corrono lungo assi perpendicolari, quindi la grandezza è l'ipotenusa che formano: √(9+16)=5. Sottrarre dà 1, il che lascerebbe 3+4i appena più grande di 1, e renderebbe 5+5i uguale a zero. Un modulo è una distanza dall'origine, e le distanze vengono da Pitagora.",
    what: "il campo di prova a due binari, dove a e b sono comandi separati e la distanza r si ricostruisce da entrambi insieme",
    world: "Sottrarre dà un numero più piccolo di entrambe le parti, cosa che nessuna distanza è mai stata.",
  },
  "escape-read-as-a-cycle": {
    you: "Un'orbita i cui numeri continuano a cambiare sta girando in un ciclo, perché è quello che fanno le orbite.",
    but: "0, 1, 2, 5, 26 non sta cambiando, sta crescendo, e il termine successivo è 677. Un ciclo torna a un valore già visitato; un'orbita che eleva al quadrato ciò che ha appena raddoppiato se n'è andata per sempre. Limitata o no è l'unica domanda che fa l'insieme di Mandelbrot, e questa non è limitata.",
    what: "la slide di Mandelbrot, dove un'orbita si fa avanzare a mano e la si guarda stabilizzarsi o scappare",
    world: "Una fuga non torna mai. Distinguere le due cose, punto per punto, è ciò che produce l'immagine più famosa della matematica.",
  },
  "arguments-combined-the-wrong-way": {
    you: "Moltiplicare moltiplica tutto ciò che si vede, quindi gli argomenti si moltiplicano con la stessa facilità con cui si sommano.",
    but: "La moltiplicazione moltiplica le lunghezze e somma le rotazioni: 2 × 3 = 6 per il modulo, 50° + 70° = 120° per l'argomento. Moltiplicare gli angoli dà 3500°, quasi dieci giri da due angoli piccoli, e sottrarli dà 20°, che è invece ciò che fa la divisione.",
    what: "il campo di prova da trascinare, dove allungare un vettore senza ruotarlo e ruotarlo senza allungarlo mostra che i due effetti non si mescolano mai",
    world: "Moltiplica invece le rotazioni e 50 gradi seguiti da 70 arrivano a 3500, quasi dieci giri completi lontano dalla risposta.",
  },
  "real-roots-are-all-the-roots": {
    you: "z⁴ = 16 ha due soluzioni, 2 e −2, perché sono i numeri che funzionano.",
    but: "In ℂ un'equazione di quarto grado ha quattro radici, e le altre due sono 2i e −2i, che arrivano anch'esse a 16 dopo quattro potenze. Tutte e quattro stanno sulla circonferenza di raggio 2 a un quarto di giro l'una dall'altra, perché quattro moltiplicazioni del modulo devono dare 16 e quattro quarti di giro devono chiudere il cerchio. Due è la risposta alla stessa domanda fatta in ℝ.",
    what: "la caccia alle radici dell'unità, dove esattamente n risposte si trovano riportando zⁿ su 1 invece di risolvere",
    world: "Le due radici fuori dalla retta reale non sono contabilità. Sono le frequenze a cui il sistema risuonerà, e l'ingegnere che le lascia fuori lo scopre più tardi, di solito rumorosamente.",
  },
  "conjugate-aimed-at-the-top": {
    you: "Moltiplicare per il coniugato serve a togliere la i dal numeratore della frazione.",
    but: "Il numeratore tiene la sua i e di solito ne guadagna altra: (3 + i)(1 + 2i) fa 1 + 7i. È il DENOMINATORE il bersaglio del coniugato. (1 − 2i)(1 + 2i) = 1 + 4 = 5, un semplice numero reale, e dividere per un numero reale vuol dire solo dividere ogni parte. Finché questo non succede sotto c'è una i e l'espressione non è affatto nella forma a + bi.",
    what: "la scheda sul compagno che annulla il tuo angolo, dove (a+bi)(a−bi) esce reale",
    world: "Ricavare una corrente da una tensione è questa divisione, ogni volta, in ogni circuito a corrente alternata. Punta il coniugato sul numeratore e il denominatore ha ancora una i, quindi non c'è nessuna ampiezza e nessuna fase da leggere.",
  },
  "conjugate-singled-out-by-keeping-the-value": {
    you: "Il coniugato è l'unico moltiplicatore che lascia invariato il valore della frazione, ed è per questo che si usa lui.",
    but: "Moltiplicare sopra e sotto per qualunque numero diverso da zero lascia invariato il valore, quindi non può essere questo a distinguere il coniugato. Ciò che lo distingue è dove arriva: (1 − 2i)(1 + 2i) = 5, quindi il denominatore esce reale e finalmente si leggono le due parti. È lo stesso trucco della razionalizzazione di un radicale, e funziona per lo stesso motivo.",
    what: "la scheda sul compagno che annulla il tuo angolo, dove (a+bi)(a−bi) esce reale",
    world: "Ricorda il motivo sbagliato e prendi il moltiplicatore sbagliato, e la frazione resta illeggibile. I coefficienti di un filtro digitale escono da divisioni come questa, e non servono a niente finché il denominatore non è un semplice numero.",
  },
  "pairing-read-as-a-convention": {
    you: "Le radici complesse arrivano in coppie perché la formula risolutiva si scrive con un ±, quindi l'accoppiamento è una convenzione.",
    but: "È obbligato, e il ragionamento non nomina mai la formula risolutiva. Prendi il coniugato di entrambi i membri di f(z) = 0: il coniugio lascia in pace ogni coefficiente reale e trasforma ogni zⁿ nel suo coniugato, quindi ne esce f(z̄) = 0, che dice che anche z̄ è una radice. Il ragionamento cade nel momento in cui un coefficiente non è reale, ed è esattamente lì che l'accoppiamento smette di valere.",
    what: "la slide del teorema fondamentale, dove si guarda il coniugio di un'intera equazione lasciarla invariata",
    world: "Un circuito reale non può portare una radice complessa da sola, ed è per questo che l'accoppiamento non è notazione: un progettista che lo tratta come una convenzione disegna un filtro che non si può costruire con componenti reali.",
  },
  "units-digit-cycle-misread": {
    you: "L'ultima cifra di una grande potenza è quella che suggerisce l'ultima cifra dell'esponente.",
    but: "Le potenze di 7 hanno il ciclo 7, 9, 3, 1 e poi ricominciano, quindi conta l'esponente modulo 4. 2023 lascia 3, che cade sul terzo del ciclo, 3. Leggere l'ultima cifra dell'esponente risponde a un'altra domanda.",
    what: "le quattro potenze di i, dove i²⁷ si ricava dividendo 27 per 4 e leggendo il resto",
    world: "È la dimostrazione più economica di tutta l'idea: una domanda enorme a cui risponde un resto piccolissimo.",
  },
  "reads-the-other-coordinate": {
    you: "Un punto è dato da due numeri e uno qualsiasi va bene, quindi quello che ho sotto mano è la risposta.",
    but: "I due hanno significati diversi, uno in orizzontale e uno in verticale, e coincidono solo dove il punto sta esattamente sulla diagonale. Ovunque altrove l'altro numero è un fatto vero su un'altra domanda: a 30° l'altezza è 0,5 e la portata 0,866, e consegnare la portata risponde su tutt'altro angolo.",
    what: "il piano dove a è quanto si va in orizzontale e b quanto si va in su, ciascuno con il suo nome e nessuno al posto dell'altro",
    world: "Scambiali e un percorso tracciato finisce in mare, ed è esattamente così che succedono gli errori di latitudine e longitudine.",
  },
}
