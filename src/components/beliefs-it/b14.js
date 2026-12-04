// ── Beliefs taken apart in chapter 14, in Italian ────────────────────────
// Keyed by the same ids as beliefs/b14.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "lengths-subtracted-instead-of-squares": {
    you: "Il cateto mancante è l'ipotenusa meno il cateto che hai.",
    but: "Pitagora vale per i quadrati e per nient'altro. 17−8 = 9 sembra una sottrazione fatta bene, ma 9²+8² fa 145 mentre 17² fa 289, quindi quel triangolo non si chiude. Sottrarre i quadrati dà 289−64 = 225, e il cateto è la sua radice, 15.",
    what: "la dimostrazione con i quattro triangoli, dove il quadrato sull'ipotenusa si riempie di nuovo con i quadrati sui due cateti",
    world: "Sembra aritmetica fatta bene, e il traverso diagonale che tagli a quella lunghezza non arriverà all'angolo.",
  },
  "sides-add-like-lengths": {
    you: "I due cateti di un triangolo rettangolo sommano all'ipotenusa, quindi cateti di 6 e 8 danno 14.",
    but: "Non si sommano le lunghezze, si sommano i quadrati costruiti su di esse. Camminare lungo entrambi i cateti fa davvero 14, e l'ipotenusa è la scorciatoia attraverso, ed è per questo che esce sempre più corta dei due cateti insieme.",
    what: "la dimostrazione con i quattro triangoli, dove il quadrato sull'ipotenusa si riempie di nuovo con i quadrati sui due cateti",
    world: "L'ipotenusa è la scorciatoia, e la differenza tra le due è esattamente il motivo per cui conviene un sentiero in diagonale attraverso un quadrato.",
  },
  "area-grows-in-step-with-length": {
    you: "L'area va di pari passo con la lunghezza, quindi moltiplicare ogni lato per 4 moltiplica l'area per 4.",
    but: "Un'area è due lunghezze moltiplicate, quindi l'allungamento si applica due volte e l'area sale di 4 × 4. È la stessa differenza che separa il bordo di un cerchio, che cresce come r, dalla regione interna, che cresce come r².",
    what: "il pannello della similitudine, dove il fattore dei lati e quello delle aree sono stampati affiancati mentre trascini la scala",
    world: "Una pizza di diametro doppio è quattro volte la pizza, e raddoppiare la larghezza di una fotografia quadruplica l'inchiostro.",
  },
  "area-formula-constant-is-decoration": {
    you: "Il numero davanti a una formula dell'area è decorazione: base per altezza è il triangolo, e r² è il cerchio.",
    but: "Ognuna di quelle costanti ha un ruolo preciso. Il mezzo è il secondo triangolo che servirebbe per completare il rettangolo, e π è quanti quadrati di lato r copre davvero un cerchio, cioè poco più di tre.",
    what: "la slide delle aree, dove il triangolo è appoggiato al parallelogramma di cui è la metà e il cerchio è tagliato in spicchi",
    world: "Il π è quanto un cerchio contiene in più del quadrato sul suo raggio. Toglilo, o togli il mezzo, e tutto ciò che ordini è sbagliato di un fattore fisso.",
  },
  "adds-where-it-should-multiply": {
    you: "Due numeri dati da una domanda di geometria si mettono insieme sommandoli.",
    but: "Sommare ti tiene sulla retta da cui sei partito, mentre moltiplicare è ciò che costruisce la regione o l'ingrandimento. Una base di 10 e un'altezza di 6 fanno 60 unità quadrate di rettangolo e non 16 di qualcosa, e un fattore di scala 3 sommato invece che moltiplicato deformerebbe la figura oltre a ridimensionarla.",
    what: "la slide delle aree, dove la base e l'altezza costruiscono un rettangolo che il triangolo poi dimezza",
    world: "Uno dei due compra il battiscopa e l'altro la moquette, e lo stesso errore recinta un campo quando voleva seminarlo.",
  },
  "angle-sum-is-a-number-to-recall": {
    you: "Gli angoli di una figura sommano a un numero che ho imparato, e quel numero non ha niente a che fare con quanti vertici ha la figura.",
    but: "Il totale è costruito dai vertici: una diagonale divide un quadrilatero in due triangoli e ripartisce tra loro ogni vertice, quindi porta il doppio dei 180° di un triangolo. Conta i triangoli in cui si divide una figura e il totale è deciso.",
    what: "la slide del triangolo, dove due angoli ti danno il terzo perché i tre fanno 180°, e la riga sotto che divide qualunque poligono in n − 2 triangoli",
    world: "Vedilo una volta e non dovrai più ricordare il numero per nessun poligono.",
  },
  "a-crossing-makes-four-equal-angles": {
    you: "Due rette che si incrociano sembrano uguali girate in qualunque modo, quindi tutti e quattro gli angoli all'incrocio devono avere la stessa ampiezza.",
    but: "È vero per un solo incrocio, quello a squadra, e lì è vero per caso. Ciò che un incrocio garantisce davvero è che ogni angolo forma un angolo piatto con i due che ha accanto, il che obbliga gli angoli opposti a coincidere e quelli vicini a sommare a 180. Quattro angoli uguali richiederebbero che ogni coppia di vicini sommi a 180 pur essendo uguali, e solo 90 e 90 lo fanno.",
    what: "l'incrocio dove si trascina un angolo e si guardano gli altri tre: due lo seguono, due vanno nell'altro verso",
    world: "Un topografo misura un angolo a un incrocio e conosce gli altri tre, e funziona perché la garanzia è un angolo piatto e non un angolo retto.",
  },
  "any-two-angles-make-a-straight-line": {
    you: "Dato un angolo in una figura, l'angolo richiesto è quello che resta di 180°.",
    but: "180° appartiene a un angolo piatto, e ai tre angoli di un triangolo presi insieme, non a due angoli qualsiasi che capitano nello stesso disegno. Due angoli riempiono 180° solo quando stanno davvero affiancati sulla stessa retta.",
    what: "la slide dell'incrocio, dove il vicino completa l'angolo piatto e l'angolo opposto coincide",
    world: "Presumi il contrario e una capriata del tetto viene tagliata all'angolo sbagliato.",
  },
  "centre-and-rim-see-the-same-angle": {
    you: "Dove sta il vertice non fa differenza: un arco di 80° si vede di 80° dal centro e dal bordo allo stesso modo.",
    but: "Un vertice sul bordo sta più lontano dall'arco di quanto stia il centro, quindi i suoi due raggi si aprono di meno e ne prendono esattamente la metà. Quel fattore due è la differenza tra i due punti di vista, non un abbellimento della formula.",
    what: "la slide del cerchio, dove l'angolo in P si misura dal disegno in tempo reale mentre P si trascina lungo il bordo",
    world: "Una macchina fotografica ovunque sulla circonferenza inquadra gli stessi due pali allo stesso modo, ed è così che si ritrova un punto di vista perduto.",
  },
  "inscribed-angle-doubles-the-central": {
    you: "Un angolo alla circonferenza è il doppio dell'arco su cui insiste.",
    but: "Ne è la metà. Un arco di 100° si vede dal bordo come 50°, ed è l'angolo al CENTRO che coincide esattamente con l'arco. La verifica più veloce è la semicirconferenza: un arco di 180° dà un angolo retto sul bordo, e raddoppiare richiederebbe invece 360°.",
    what: "la slide del cerchio, il cui rapporto resta 2 con il centro sopra per quanto lontano si sposti P",
    world: "Il centro sta più vicino all'arco, quindi ha l'angolo più grande. Raddoppia invece di dimezzare e la risposta può superare un giro completo, che è l'aritmetica che ti dice che il disegno era sbagliato.",
  },
  "hypotenuse-is-the-difference": {
    you: "L'ipotenusa colma la distanza tra i cateti, quindi si ottiene togliendo un quadrato dall'altro.",
    but: "L'ipotenusa è il lato più lungo, e una differenza esce più corta di entrambi: cateti 5 e 12 darebbero 7. a² + b² = c² somma, quindi 25 + 144 = 169 e c = 13, più lungo di ciascun cateto e più corto della loro somma. La sottrazione è la versione riordinata, per quando c è noto e un cateto no.",
    what: "la dimostrazione con i quattro triangoli, dove il quadrato sull'ipotenusa si riempie di nuovo con i quadrati sui due cateti",
    world: "Qualunque risposta più piccola di un cateto era impossibile prima ancora di controllarla.",
  },
  "length-takes-the-area-factor": {
    you: "Un fattore di scala 3 ingrandisce un lato di 3², perché è quello che fa la scala a una figura.",
    but: "Il fattore si applica una volta a qualunque cosa a una dimensione, quindi AB = 5 diventa DE = 15. È l'area che prende il quadrato, 9 volte qui, perché entrambe le direzioni in cui si misura sono cresciute. 45 descriverebbe una figura nove volte più larga, tre volte più di quanto dava la domanda.",
    what: "il pannello della similitudine, dove il fattore dei lati e quello delle aree sono stampati affiancati mentre trascini la scala",
    world: "Un modellino in scala un decimo richiede un centesimo della vernice e un millesimo del materiale.",
  },
  "squaring-read-as-doubling": {
    you: "L'area cresce di un passo più veloce della lunghezza, quindi un rapporto tra i lati di 4 raddoppia in un rapporto tra le aree di 8.",
    but: "L'area è lunghezza in due direzioni insieme, quindi il rapporto è 4 × 4 = 16 e non 4 × 2. Il disegno lo decide: un triangolo quattro volte più grande si piastrella con sedici copie dell'originale. Il volume prende il cubo per lo stesso ragionamento e arriva a 64.",
    what: "il pannello della similitudine, dove il fattore dei lati e quello delle aree sono stampati affiancati mentre trascini la scala",
    world: "Moquette, vernice, stoffa e piastrelle si vendono tutte a superficie, quindi una stanza quattro volte più lunga su ogni lato richiede sedici volte il materiale. Preventivala a quattro e il lavoro si ferma a metà.",
  },
  "left-free-means-undetermined": {
    you: "Una grandezza che il problema lascia libera di muoversi è libera di uscire diversa.",
    but: "Non specificato non vuol dire non determinato. Il terzo punto si può mettere ovunque sulla circonferenza e l'angolo alla circonferenza non si sposta mai, perché l'arco su cui insiste era fissato prima di scegliere il punto. L'ultimo numero sulla lavagna è dispari comunque vadano le mosse, perché la parità del totale era fissata allo stesso modo.",
    what: "la circonferenza dove P si fa camminare lungo l'arco e l'angolo su cui insiste si rifiuta di muoversi",
    world: "Non specificato non vuol dire non determinato. Un punto libero di scorrere ovunque su una circonferenza, e un angolo che si rifiuta di cambiare mentre scorre, è il tipo di fatto che fa crollare un intero problema in una riga.",
  },
}
