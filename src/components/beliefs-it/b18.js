// ── Beliefs taken apart in chapter 18, in Italian ────────────────────────
// Keyed by the same ids as beliefs/b18.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "minus-is-just-punctuation": {
    you: "Un segno meno davanti a una componente è punteggiatura, e il numero sotto è ciò che entra nel calcolo.",
    but: "Nello spazio il meno è la direzione stessa: (2,−3,6) pende nel verso opposto a (2,3,6). Toglilo dentro un prodotto scalare e un totale zero, che è l'aspetto di un angolo retto, diventa un totale di dieci, che non gli somiglia per niente.",
    what: "la slide della lampada, dove il segno di un prodotto scalare è tutta la differenza tra una faccia illuminata e una buia",
    world: "Toglilo dentro un prodotto scalare e due superfici rivolte in direzioni opposte vengono dichiarate rivolte nella stessa.",
  },
  "dot-product-is-already-the-answer": {
    you: "Un prodotto scalare è la grandezza finita, quindi le lunghezze sotto sono un ritocco e non parte della risposta.",
    but: "Allunga una delle due frecce e il prodotto scalare cresce mentre l'angolo tra loro e la distanza dal piano restano esattamente dov'erano, quindi da solo non può riportare né l'uno né l'altra. Dividere per le lunghezze è ciò che toglie di nuovo quelle grandezze.",
    what: "la slide della distanza punto piano, dove il numeratore grezzo sale e sale mentre la distanza vera si rifiuta di muoversi",
    world: "È per questo che un calcolo di illuminazione normalizza i suoi vettori prima di fidarsi del risultato.",
  },
  "third-coordinate-does-not-count": {
    you: "La terza coordinata è un'etichetta attaccata a un punto invece che un'altra direzione di cui tenere conto.",
    but: "z sta ad angolo retto rispetto a entrambe le altre, quindi non si ripiega mai su di loro e non si annulla mai in silenzio. Lasciala fuori e la risposta descrive l'ombra che la freccia proietta sul pavimento invece che la freccia stessa.",
    what: "la slide della distanza, dove muovere una coordinata muove solo il suo cateto e cambia comunque d",
    world: "Lasciala fuori e una rotta di volo si calcola come se gli aerei non potessero salire.",
  },
  "plane-is-fixed-by-its-points": {
    you: "Un piano è fissato dai punti per cui passa, e verso dove è rivolto non è una cosa a parte da dichiarare.",
    but: "Due punti fissano solo una retta, e un'intera famiglia di piani ruota ancora attorno a quella retta. L'inclinazione deve arrivare come vettore normale, ed è per questo che i coefficienti di 2x−3y+6z=12 sono la direzione mentre le intercette sono solo tre dei punti che capita di contenere.",
    what: "la stanza dei piani, dove un piano è tutto ciò che è perpendicolare a una freccia e la costante si limita a farlo scorrere",
    world: "L'inclinazione deve arrivare a parte, ed è per questo che a un topografo servono tre punti e non due per definire una superficie.",
  },
  "all-vector-products-are-one-move": {
    you: "Scalare, vettoriale e somma sono tre nomi per mettere insieme due vettori, quindi uno qualsiasi risponde quando bisogna combinare due vettori.",
    but: "Non sono nemmeno d'accordo su che cosa restituiscono. Un prodotto scalare è un numero che dice quanto i due sono d'accordo, un prodotto vettoriale è una freccia perpendicolare a entrambi la cui lunghezza è un'area, e una somma sono i due cammini fatti uno dopo l'altro. Sulla stessa coppia danno tre risposte diverse.",
    what: "le tre operazioni messe affiancate: un cammino, un numero e una nuova freccia perpendicolare",
    world: "Una restituisce un solo numero, una una freccia ad angolo retto rispetto a entrambi, una uno spostamento. Non sono nemmeno d'accordo su che cosa restituiscono, e sceglierne una per abitudine è il modo in cui un calcolo del momento di una forza restituisce uno scalare.",
  },
  "cross-product-ignores-the-angle": {
    you: "Il parallelogramma generato da due vettori ha area una lunghezza per l'altra, qualunque sia l'angolo tra loro.",
    but: "Solo la parte della seconda freccia che si allontana dalla prima costruisce area, quindi il prodotto delle lunghezze è il massimo che potrebbe mai raggiungere e lo raggiunge solo ad angolo retto. Avvicina le due e l'area si svuota fino a niente mentre entrambe le lunghezze restano esattamente com'erano.",
    what: "il cursore dell'angolo, dove il parallelogramma ombreggiato è massimo ad angolo retto e sparisce nel momento in cui i due si allineano",
    world: "Due frecce che puntano nella stessa direzione non generano niente, e una cerniera spinta lungo il suo asse non gira.",
  },
  "reads-the-wrong-axis": {
    you: "Le coordinate di un punto nello spazio sono intercambiabili, quindi quella che calcolo per prima risponde alla domanda.",
    but: "Ogni posto fa la sua aritmetica e riferisce sulla sua direzione. La media di 0 e 8 dà la z del punto medio, che è 4, mentre la media di 0 e 6 dà 3: un fatto vero su y e nessuna risposta su z. Fare bene l'aritmetica nella colonna sbagliata è sempre la colonna sbagliata.",
    what: "la slide della distanza, dove muovere una coordinata muove solo il suo cateto e cambia comunque d",
    world: "Leggi quella sbagliata e una conversione di coordinate mette il foro sulla faccia sbagliata del pezzo.",
  },
  "midpoint-keeps-the-endpoint": {
    you: "Il punto medio di un segmento porta la coordinata dell'estremo lontano, o tutta la sua lunghezza.",
    but: "Ogni coordinata del punto medio è la media delle due, quindi la z tra 0 e 8 è 4. Rispondere 8 restituisce l'estremo da cui sei partito, e un punto medio uguale a un estremo vorrebbe dire che il segmento non ha lunghezza.",
    what: "la slide della distanza, dove muovere una coordinata muove solo il suo cateto e cambia comunque d",
    world: "Rispondi con un estremo e hai restituito un numero che ti era già stato dato, che è l'indizio che non si è calcolato niente.",
  },
  "a-direction-fixes-a-plane": {
    you: "Un vettore normale dice verso dove è rivolto un piano, ed è tutto ciò che un piano è.",
    but: "La normale fissa l'inclinazione e lascia libera la posizione: x + 2y + 2z = 6 e x + 2y + 2z = 12 hanno la stessa normale e sono due piani paralleli diversi. Un punto è ciò che lo fissa, e la costante a destra dice dove quel punto lo colloca.",
    what: "la stanza dei piani, dove un piano è tutto ciò che è perpendicolare a una freccia e la costante si limita a farlo scorrere",
    world: "La costante è ciò che dice quale dei due, e quella è tutta la distanza dal pavimento al soffitto.",
  },
  "perpendicularity-depends-on-length": {
    you: "Due vettori sono perpendicolari solo una volta scalati alla grandezza giusta.",
    but: "Scalare moltiplica il prodotto scalare per il fattore, il che non può spostare né il suo segno né il suo zero: su u = (2, −1, 3) e v = (1, 5, 1) fa 2 − 5 + 3 = 0, e raddoppiare u dà di nuovo 0. Un angolo retto è una proprietà delle sole direzioni, ed è per questo che un prodotto scalare zero lo decide per quanto lunghe siano le frecce.",
    what: "la slide della lampada, dove il segno di un prodotto scalare è tutta la differenza tra una faccia illuminata e una buia",
    world: "Perpendicolare è un fatto delle sole direzioni, ed è per questo che sopravvive a qualunque cambio di unità.",
  },
  "angle-divided-by-one-length": {
    you: "Dividere il prodotto scalare per una delle due lunghezze dà il coseno.",
    but: "Vanno tolte entrambe le lunghezze, perché il prodotto scalare cresce quando una delle due frecce viene semplicemente allungata mentre l'angolo non cambia. Per u=(1,1,0) e v=(0,1,1) il prodotto scalare è 1 e il prodotto delle lunghezze è 2, quindi il coseno è un mezzo e l'angolo è 60°. Dividere una volta per √2 lascia 45°, l'angolo di un'altra coppia.",
    what: "la slide della lampada, dove il prodotto scalare si divide per una lunghezza per diventare una distanza lungo l'altra",
    world: "Una divisione sola lascia un numero che dipende ancora da quanto grande hai disegnato la figura.",
  },
  "projection-divided-by-the-wrong-length": {
    you: "L'ombra si ottiene dividendo il prodotto scalare per la lunghezza che si ha sotto mano.",
    but: "L'ombra si misura lungo v, quindi è u·v diviso la lunghezza di v: 22/5 = 4,4. Dividere per 25, la lunghezza al quadrato, dà 0,88, un numero in unità di niente. Una verifica lo tiene sotto controllo: una proiezione non può mai superare la lunghezza di u, e la eguaglia solo quando i due si allineano.",
    what: "la slide della lampada, dove il prodotto scalare si divide per una lunghezza per diventare una distanza lungo l'altra",
    world: "Ogni superficie ombreggiata in un videogioco, e ogni domanda del tipo quanta di questa forza agisce lungo quella direzione, è questa sola divisione. Sbaglia la lunghezza e ti viene data la freccia invece della quantità, in unità di niente.",
  },
  "plane-constant-left-out": {
    you: "Il numero del piano a destra dice dove sta, quindi la distanza viene dal solo primo membro.",
    but: "La distanza misura di quanto il punto manca l'equazione stessa del piano, quindi la costante va sottratta: |3 + 6 + 6 − 6| = 9, diviso la lunghezza della normale 3, dà 3. Lasciare dentro il 6 dà 15/3 = 5, che metterebbe a una certa distanza dal piano un punto che ci sta sopra.",
    what: "la slide della distanza punto piano, dove il numeratore grezzo sale e sale mentre la distanza vera si rifiuta di muoversi",
    world: "Salta la sottrazione e ogni punto dello spazio viene dichiarato alla stessa distanza da ogni piano parallelo, perché la costante è l'unica cosa che ne distingue due.",
  },
}
