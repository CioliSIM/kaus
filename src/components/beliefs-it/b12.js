// ── Beliefs taken apart in chapter 12, in Italian ────────────────────────
// Keyed by the same ids as beliefs/b12.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "outcomes-equally-likely-by-default": {
    you: "Qualunque siano i risultati che una domanda nomina, si dividono la probabilità in parti uguali.",
    but: "Le parti uguali si guadagnano, non si presuppongono: valgono solo quando ogni risultato è costruito dallo stesso numero di casi ugualmente probabili. Un totale di 7 con due dadi è costruito da sei coppie ordinate e un totale di 2 da una sola, quindi gli undici totali non sono affatto uguali.",
    what: "la scheda dello spazio campionario, dove Ω si scrive per intero prima di qualunque frazione, perché un Ω sbagliato rende sbagliato ogni numero successivo",
    world: "Un totale di 7 con due dadi è sei volte più probabile di un totale di 2, e sulla pagina sembrano innocenti uguali.",
  },
  "denominator-need-not-be-the-whole": {
    you: "Il fondo della frazione è qualunque cosa contro cui si misurano i risultati che voglio.",
    but: "Una probabilità è una parte di tutto ciò che potrebbe succedere, quindi sotto ci deve stare il tutto e sopra qualcosa che ci sta dentro. Metti tre rosse contro due blu e ottieni una quota, 1,5, già oltre l'1 che nessuna probabilità può raggiungere. Conta 9 casi individuati contro i 10 malati e hai risposto sui malati, non sulle persone con un risultato positivo.",
    what: "P(A) = |A|/|Ω| letto direttamente dallo spazio campionario, accanto alla scheda che fissa 0 e 1 come muri invalicabili",
    world: "Sbagliala e puoi riportare una probabilità sopra 1, che è l'aritmetica che si rifiuta di mentire per te.",
  },
  "complement-swapped-for-the-event": {
    you: "Un evento e il suo contrario sono due facce dello stesso conteggio, quindi quello più facile da calcolare dà la risposta.",
    but: "Sono legati, non uguali: tra loro si dividono tutta la certezza, e uno prende ciò che l'altro lascia. Contare il lato facile è la metà del lavoro, e la sottrazione da 1 ne è la fine, quindi dare come risultato il lato facile risponde all'altra domanda.",
    what: "la scheda del complementare, dove P(Aᶜ) si calcola prima apposta e poi si toglie da 1",
    world: "Contare il lato facile è il trucco classico, e dimenticare di toglierlo da uno è il modo classico in cui il trucco fallisce.",
  },
  "and-confused-with-or": {
    you: "‘Tutti e due’ e ‘uno dei due’ individuano gli stessi casi, quindi la stessa aritmetica risponde a entrambe le domande.",
    but: "‘O’ si soddisfa anche con uno solo, quindi è probabile almeno quanto ciascuno dei pezzi; ‘e’ li vuole entrambi insieme, quindi è probabile al massimo quanto il più piccolo. Sommare è per le alternative, moltiplicare è per una coppia che deve succedere insieme, e scambiarli risponde alla domanda che non è stata fatta.",
    what: "le schede dell'unione e dell'intersezione tenute affiancate, ciascuna con la riga che dice a che cosa serve",
    world: "E li vuole entrambi insieme, quindi è sempre al massimo altrettanto probabile. Qualunque risposta fuori da quei due limiti è sbagliata prima di controllarla.",
  },
  "condition-does-not-change-the-whole": {
    you: "Sapere che qualcosa è già successo non cambia ciò rispetto a cui si misura la frazione.",
    but: "Ciò che sai cancella risultati da Ω. La pallina rossa è nella tua mano e non nel sacchetto, e gli studenti che non fanno sport sono usciti dalla domanda, quindi nove palline diventano il tutto e il 60 che fa sport diventa il tutto. Il numero si sposta perché si è spostato il denominatore, ed è tutto ciò che è il condizionamento.",
    what: "la stessa scatola disegnata due volte, con la pallina rimessa dentro e senza, che finisce sul condizionamento come un Ω più piccolo",
    world: "La pallina rossa è nella tua mano e non più nel sacchetto, ed è per questo che la seconda estrazione è una domanda diversa dalla prima.",
  },
  "extra-flips-leave-the-chance-alone": {
    you: "Per quante volte si lanci la moneta, una domanda sulla testa dà sempre uno su due.",
    but: "Ogni lancio in più raddoppia la lista delle sequenze ugualmente probabili, quindi tre lanci ne hanno otto e cinque ne hanno trentadue. Metà è ciò che vale un solo lancio, e ogni domanda più lunga si risolve contando dentro quella lista più lunga.",
    what: "la sequenza che batti tu stesso, dove cinque prove si dispongono come l'intera serie di sequenze ugualmente probabili prima di contare qualunque cosa",
    world: "È per questo che una serie di cinque teste sorprende e una di due no.",
  },
  "counts-the-result-not-the-ways": {
    you: "Un risultato vale un esito solo, in qualunque modo diverso possa essere arrivato.",
    but: "Tre teste possono cadere in dieci ordini diversi e un totale di 7 arriva come sei coppie ordinate, e ciascuno di questi è un membro a sé della lista ugualmente probabile. Fonderli in un solo risultato conta un esito grosso come se fosse sottile, ed è esattamente ciò che il conteggio delle disposizioni esiste per impedire.",
    what: "il contatore delle disposizioni, dove C(5,3) = 10 ordini si elencano uno alla volta prima di moltiplicare qualunque cosa",
    world: "Conta il risultato una volta sola e hai appiattito il centro di una curva a campana in una retta.",
  },
  "average-describes-a-single-trial": {
    you: "Ciò che succede in media è ciò che succede ogni volta.",
    but: "Una media appartiene all'intero mucchio di risultati e a nessun singolo membro. Niente dentro la moneta ha registrato gli ultimi cinque lanci. Il 3,5 di un dado è il punto in cui si equilibra una lunga serie di lanci, non qualcosa che un lancio possa mai mostrare. E tre teste su cinque è un risultato tra molti, non una probabilità di tre quinti.",
    what: "la simulazione che si assesta vicino al 51,8%, seguita dalla domanda su che cosa dice quella cifra stabile del prossimo lancio",
    world: "Questa è tutta la fallacia del giocatore, e un tavolo della roulette mostra gli ultimi dodici numeri perché la gente non riesce a crederci.",
  },
  "one-side-counted-for-both": {
    you: "Il 34 per cento è ciò che copre una deviazione standard.",
    but: "Il 34 per cento è solo un lato della media. La fascia da 162 a 178 arriva a un sigma in entrambe le direzioni, quindi le due metà si sommano e la fascia centrale contiene circa il 68 per cento. Leggere una metà per l'intera fascia dimezza ogni risposta di questa forma.",
    what: "la slide della curva normale, dove la fascia è ombreggiata una deviazione per parte della media, così entrambe le metà si vedono insieme",
    world: "Il trentaquattro per cento è solo un lato della media, e una fascia che si estende in entrambi i versi somma due metà. È per questo che il numero citato per una deviazione standard è 68 e non 34.",
  },
  "one-sigma-read-as-two": {
    you: "68, 95 e 99,7 sono le tre cifre delle fasce, e quale vada con quante deviazioni è un dettaglio.",
    but: "È tutta la domanda. Una deviazione per parte della media è circa il 68 per cento, due circa il 95 e tre circa il 99,7, quindi una fascia va misurata in deviazioni prima di arrivare a qualunque cifra. Da 162 a 178 con media 170 e sigma 8 è una deviazione e 68; da 36 a 84 con media 60 e sigma 12 sono due, e 95.",
    what: "la slide della curva normale, dove 68, 95 e 99,7 si leggono su una sola campana a tre larghezze",
    world: "Una deviazione standard è circa il 68 per cento, due circa il 95. Quei due numeri decidono se una tolleranza di produzione lascia passare un pezzo su tre o uno su venti.",
  },
  "or-means-certain": {
    you: "A o B comprende tutto ciò che può succedere, quindi la sua probabilità è 1.",
    but: "Copre i risultati in A o in B e nient'altro. Con P(A) = 0,3, P(B) = 0,4 e nessuna sovrapposizione è lo 0,7 dello spazio campionario, e resta 0,3 per tutto ciò che nessuno dei due nomina. La risposta è 1 solo quando i due esauriscono Ω tra loro, e l'aritmetica lo dice da sola.",
    what: "la scheda dello spazio campionario, dove Ω si scrive per intero prima di qualunque frazione, perché un Ω sbagliato rende sbagliato ogni numero successivo",
    world: "O copre i risultati nell'uno o nell'altro e nient'altro, quindi può stare ben lontano dalla certezza. Due probabilità che non si sovrappongono si sommano e basta, e sommare non deve per forza arrivare a uno.",
  },
  "complement-read-as-certain": {
    you: "Escludere un risultato lascia tutto il resto, quindi non fare 6 è certo.",
    but: "Il 6 è ancora una delle sei facce ed esce ancora una volta su sei. Non un 6 sono le altre cinque facce, 5/6 o circa 0,833, alto senza essere certo. Una probabilità di 1 richiede un evento che nessun lancio può mancare.",
    what: "la scheda dello spazio campionario, dove ogni risultato si dispone prima di scrivere qualunque frazione",
    world: "Escludere un risultato lascia il resto, non tutto. Non fare sei sono cinque facce su sei: probabile, non certo, e quella distinzione è tutta la gestione del rischio.",
  },
  "only-the-count-shrinks": {
    you: "Togliere una pallina riduce quante rosse restano, ma il sacchetto ne contiene ancora dieci.",
    but: "La pallina esce dal sacchetto, quindi scendono entrambi i numeri: 4/10 e poi 3/9, che dà 0,1333. Tenere il denominatore a dieci dà 0,12, la risposta a un'estrazione in cui la stessa pallina è contata come uscita e ancora dentro. Il fondo della frazione è ciò che ti resta davvero da cui scegliere.",
    what: "la stessa scatola disegnata due volte, con la pallina rimessa dentro e senza, che finisce sul condizionamento come un Ω più piccolo",
    world: "Tenere fisso il denominatore è estrarre con reinserimento, che è un altro esperimento che risponde a un'altra domanda.",
  },
  "conditional-multiplies-instead-of-dividing": {
    you: "Sapere la condizione vuol dire moltiplicare tra loro le due percentuali.",
    but: "Condizionare restringe lo spazio campionario al 60% che fa sport e chiede quale frazione di loro è nell'albo d'onore: 0,4/0,6 = 0,667. Moltiplicare dà 0,24, meno dello 0,4 che soddisfa già entrambe le cose, e nessuna frazione di un sottoinsieme può essere così.",
    what: "la stessa scatola disegnata due volte, con la pallina rimessa dentro e senza, che finisce sul condizionamento come un Ω più piccolo",
    world: "È il passo che permette a un test di essere accurato al 99 per cento e di sbagliare su di te la maggior parte delle volte.",
  },
  "expectation-must-be-a-face": {
    you: "Un valore atteso deve essere uno dei risultati, perché sono gli unici numeri che il dado può mostrare.",
    but: "È la media a lungo termine, e una media non deve per forza essere un valore che la cosa può assumere: le sei facce hanno media 3,5, che nessun lancio restituisce mai. È proprio questo che lo rende utile, perché è la cifra attorno a cui si raccolgono cento lanci e non una previsione del prossimo.",
    what: "la slide del valore atteso, dove si fa la media di una lunga serie di partite e la media cade tra i risultati",
    world: "Nessuna famiglia ha mai avuto 2,4 figli, e i posti scolastici che un paese costruisce si calcolano proprio da quel tipo di media.",
  },
  "band-confused-with-half-the-curve": {
    you: "Metà delle altezze sta sopra la media e metà sotto, quindi una fascia attorno alla media ne contiene il 50%.",
    but: "Metà è ciò che ottieni tagliando alla media e tenendo un lato. Una fascia di una deviazione standard per parte, qui da 162 cm a 178 cm, contiene circa il 68%, perché la curva è più alta al centro e la maggior parte della sua area sta vicino. Due deviazioni prendono circa il 95%, e le tre cifre 68, 95 e 99,7 sono quelle da portarsi dietro.",
    what: "la slide della curva normale, dove la fascia μ ± 1σ è ombreggiata e se ne legge la quota di area",
    world: "Una fascia attorno alla media è tutta un'altra domanda, e la risposta è quella che si estende in entrambe le direzioni.",
  },
  "conditional-swap-blamed-on-accuracy": {
    you: "Quelle due frasi direbbero la stessa cosa se solo la misura fosse affidabile, quindi ciò che le separa è l'accuratezza.",
    but: "L'accuratezza non c'entra. P(tosse | influenza) si misura rispetto alle persone con l'influenza e P(influenza | tosse) rispetto alle persone con la tosse, e d'inverno il secondo gruppo può essere cinquanta volte il primo. Dati perfetti lascerebbero i due numeri altrettanto lontani, perché sono frazioni di interi diversi.",
    what: "la stessa scatola disegnata due volte, con la pallina rimessa dentro e senza, che finisce sul condizionamento come un Ω più piccolo",
    world: "Questa è la fallacia del procuratore, e ha mandato persone in prigione: la probabilità della prova se l'imputato è innocente non è la probabilità dell'innocenza data la prova, e un laboratorio migliore non colma la distanza.",
  },
  "exclusive-and-independent-unrelated": {
    you: "Incompatibili e indipendenti riguardano cose diverse, quindi sapere una delle due non dice niente dell'altra.",
    but: "Quando entrambi gli eventi hanno una probabilità reale sono opposti. L'indipendenza richiede P(A e B) = P(A)·P(B); incompatibili vuol dire P(A e B) = 0 mentre quel lato destro è il prodotto di due numeri diversi da zero, quindi l'equazione non può valere. A parole: sapere che è successo A ti dice che B sicuramente non è successo, che è il massimo della dipendenza.",
    what: "le schede dell'unione e dell'intersezione tenute affiancate, ciascuna con la riga che dice a che cosa serve",
    world: "Un modello di rischio che chiama incompatibili due guasti e poi ne moltiplica le probabilità ha messo un numero positivo su qualcosa che ha appena detto che non può succedere. Le valutazioni di sicurezza vengono approvate su numeri così.",
  },
}
