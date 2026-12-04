// ── Chapter 11, the practice questions in Italian ───────────────────────
// Line for line with pool/ch11.js. See pool-it/ch1.js for how this file is
// read: the English stays the identity, `k` is checked, and a question that
// falls out of step simply stays English.
export const IT = [
  { k: "How many ways to arrange 4 distinct book",
    q: "In quanti modi si possono disporre 4 libri diversi su uno scaffale?",
    hint: "Disporre oggetti distinti in ordine è un fattoriale. Quante scelte ci sono per ogni posizione?",
    explanation: "Il primo posto può prendere uno qualsiasi dei <strong>4</strong> libri, e il libro che ci va sparisce dalla scelta, quindi al secondo posto ne restano solo 3 e al terzo solo 2. All'ultimo posto resta un libro e non moltiplica niente di nuovo, ed è per questo che il conto si ferma a 4×3×2×1 = <strong>24</strong>.",
    point: "Disporre cose distinte vuol dire moltiplicare un insieme di scelte che si restringe, ed è per questo che il conto è un fattoriale e non una potenza.",
    championMove: "<strong>Conta le scelte a ogni passo e moltiplica</strong>: 4 × 3 × 2 × 1 per quattro libri distinti. Il fattoriale è la risposta, non il metodo, e il metodo continua a funzionare quando i passi hanno grandezze diverse.",
    how: { steps: ["Il primo posto può prendere uno qualsiasi dei <strong>4</strong> libri, e quello che ci va sparisce dalla scelta.", "Il secondo posto scende quindi a 3 scelte e il terzo a 2, ciascuno più stretto del precedente.", "All'ultimo posto resta un libro e non moltiplica niente di nuovo, quindi il conto si ferma a 4×3×2×1 = <strong>24</strong>."] } },

  { k: "Number of ways to choose 2 items from 5 ",
    q: "Numero di modi per scegliere 2 oggetti su 5 (l'ordine non conta):",
    hint: "Conta prima le scelte ordinate, 5 per il primo oggetto e 4 per il secondo. Poi chiediti quante volte ogni coppia compare in quel conteggio.",
    explanation: "Scegliere una coppia ordinata tra cinque dà 5×4 = <strong>20</strong> modi, ma la coppia formata dal primo e dal secondo oggetto lì compare due volte, una per ciascun ordine. Ogni coppia non ordinata viene quindi contata 2 volte, e dimezzando 20 restano <strong>10</strong> coppie davvero diverse.",
    point: "Dividere non è una sistemata dopo i conti, è la correzione per aver contato ogni coppia una volta per ciascun ordine.",
    championMove: "<strong>Chiediti se l'ordine conta prima di scrivere qualsiasi cosa</strong>: conta per un podio, una password o una scaletta, e non conta per una commissione, una mano di carte o un insieme di condimenti. Quella sola domanda sceglie tra disposizioni e combinazioni.",
    how: { steps: ["Scegliere una coppia ordinata tra cinque dà 5×4 = <strong>20</strong> modi.", "La coppia formata dal primo e dal secondo oggetto lì compare due volte, una per ciascun ordine, e così ogni altra coppia.", "Dimezzando 20 restano quindi <strong>10</strong> coppie davvero diverse."] } },

  { k: "5! (5 factorial) equals:",
    q: "5! (5 fattoriale) è uguale a:",
    hint: "Cinque posti, e ognuno che riempi toglie una scelta. Moltiplica quello che resta a ogni passo.",
    explanation: "Quattro oggetti stanno in <strong>24</strong> ordini, e un quinto oggetto si può infilare in uno qualsiasi dei cinque spazi di ciascuno di quegli ordini senza disturbarli. Ogni vecchia disposizione diventa quindi cinque nuove, quindi il totale è 24×5 = <strong>120</strong>.",
    point: "Aggiungere un oggetto non aggiunge disposizioni, le moltiplica, ed è per questo che i fattoriali superano i numeri da cui sono costruiti.",
    championMove: "<strong>Sappi a memoria i primi fattoriali</strong>: 5! = 120, 6! = 720, 7! = 5040. Crescono più in fretta di qualunque altra cosa nel capitolo, ed è per questo che una risposta nelle centinaia di migliaia di solito vuol dire che si è contato l'ordine quando non si doveva.",
    how: { steps: ["Quattro oggetti stanno in <strong>24</strong> ordini, e un quinto si può infilare in uno qualsiasi dei cinque spazi di ciascuno.", "Ogni vecchia disposizione diventa quindi cinque nuove, quindi il conto è 24×5=<strong>120</strong>."] } },

  { k: "Three of the eight runners will be picke",
    q: "Tre degli otto corridori saranno scelti per la staffetta, e chi corre quale frazione si decide dopo. Quanti terzetti sono possibili?",
    hint: "Leggi la frase per capire se l'ordine fa parte di ciò che si sceglie.",
    explanation: "La frase decide l'ordine <strong>dopo</strong>, quindi un terzetto è lo stesso terzetto in qualunque modo lo si scriva: è C(8,3) = <strong>56</strong>. Contare anche le frazioni dà P(8,3) = 336, che è sei volte troppo, perché ogni terzetto si può ordinare in 3! = 6 modi. La terza risposta non è proprio un conteggio, è una probabilità, e qui niente chiedeva quanto fosse probabile qualcosa.",
    point: "La divisione dentro la notazione è tutta la differenza tra una combinazione e una disposizione: butta via gli ordinamenti.",
    championMove: "<strong>C(n,r) = P(n,r)/r!, quindi una combinazione è una disposizione con gli ordinamenti divisi via</strong>. Scriverla così rende anche ovvio C(n,r) = C(n,n−r), che dimezza i conti su qualunque scelta grande.",
    how: { steps: ["L'ordine si decide dopo, quindi ciò che si sceglie è un <strong>insieme</strong> di tre.", "C(8,3) = (8 × 7 × 6) / 3! = 336 / 6 = <strong>56</strong>.", "P(8,3) = 336 risponde a un'altra domanda: quali tre, e in che ordine."] } },

  { k: "In a race with 8 sprinters, medals for 1",
    q: "In una gara con 8 velocisti si assegnano medaglie per il 1°, il 2° e il 3° posto. In quanti modi diversi si possono assegnare queste 3 medaglie?",
    hint: "Qui l'ordine conta perché ogni medaglia è diversa: serve una disposizione, non una combinazione.",
    explanation: "L'oro può andare a uno qualsiasi degli <strong>8</strong> velocisti, l'argento a uno qualsiasi dei 7 ancora senza medaglia e il bronzo a uno qualsiasi dei 6 rimasti, il che dà 8×7×6 = <strong>336</strong>. Le tre medaglie si distinguono, quindi gli stessi tre atleti che si scambiano di posto sono un risultato diverso, e nessuno dei sei ordini di un dato terzetto viene diviso via come farebbe C(8,3).",
    point: "Quando i posti da riempire sono diversi tra loro, l'ordine è già dentro il conteggio e non c'è niente da dividere.",
    championMove: "Una sola domanda decide tutto: l'ordine delle cose scelte conta? <strong>Se sì, moltiplica la scelta che si restringe: 8·7·6. Se no, dividi quel numero per 3!.</strong> Disposizione e combinazione sono lo stesso conteggio con una divisione in mezzo.",
    how: { steps: ["L'oro può andare a uno qualsiasi degli <strong>8</strong> velocisti, l'argento a uno qualsiasi dei 7 ancora senza medaglia e il bronzo a uno qualsiasi dei 6 rimasti.", "Le tre medaglie si distinguono, quindi gli stessi tre atleti che si scambiano di posto sono un podio diverso.", "Resta 8×7×6 = <strong>336</strong>, senza dividere via nessuno dei sei ordini di un dato terzetto come farebbe C(8,3)."] } },

  { k: "How many distinct arrangements are there",
    q: "Quanti anagrammi distinti ha la parola BANANA?",
    hint: "Parti da 6! come se tutte le lettere fossero diverse, poi dividi via il conteggio in eccesso delle lettere ripetute.",
    explanation: "Se le sei lettere fossero tutte diverse ci sarebbero <strong>720</strong> ordini, ma le tre A si possono scambiare tra loro in 6 modi e le due N in 2 modi, e nessuno di quegli scambi cambia come si legge la parola. Ogni disposizione davvero distinta sta quindi in quel 720 in tutto 6×2 = 12 volte, il che lascia 720/12 = <strong>60</strong>.",
    point: "Le lettere ripetute non si distinguono, quindi un conteggio che le ha trattate come diverse va diviso per gli scambi che non cambiano niente.",
    championMove: "Le ripetizioni si tolgono dividendo, mai sottraendo. <strong>n! diviso il fattoriale di ogni numero di ripetizioni</strong>, quindi BANANA fa 6!/(3!·2!) = 60, un fattoriale per le tre A e uno per le due N.",
    how: { steps: ["Sei lettere tutte diverse darebbero <strong>720</strong> ordini.", "Le tre A si possono scambiare tra loro in 6 modi e le due N in 2, e nessuno di quegli scambi cambia come si legge la parola.", "Ogni disposizione davvero distinta sta quindi dentro quel 720 ben 6×2 = 12 volte, il che lascia <strong>60</strong>."],
           caption: "Ciò che resta una volta divisi via gli scambi che non cambiano niente." } },

  { k: "In the binomial expansion of (x+y)⁵, wha",
    q: "Nello sviluppo binomiale di (x+y)⁵, qual è il coefficiente del termine x³y²?",
    hint: "Il coefficiente di xⁿ⁻ᵏyᵏ in (x+y)ⁿ è C(n,k).",
    explanation: "Sviluppare (x+y)⁵ vuol dire prendere x o y da ciascuna delle cinque parentesi, quindi un termine x³y² compare esattamente quando <strong>2</strong> di quelle parentesi danno una y e le altre tre danno una x. Contare i modi di scegliere quali due parentesi siano è C(5,2) = <strong>10</strong>, che è lo stesso 10 che sta al terzo posto della riga 5 del triangolo di Tartaglia.",
    point: "Un coefficiente binomiale è un conteggio di scelte e non una tabella da memorizzare: chiede quante parentesi hanno dato una y.",
    championMove: "I coefficienti sono un triangolo, non una formula da far girare. <strong>Ogni riga del triangolo di Tartaglia contiene i coefficienti di (x+y)ⁿ</strong>, costruita sommando i due numeri sopra, quindi la riga 5 è 1, 5, 10, 10, 5, 1 e il termine x³y² è il 10.",
    how: { steps: ["Sviluppare (x+y)⁵ vuol dire prendere x o y da ciascuna delle cinque parentesi.", "Un termine x³y² compare esattamente quando <strong>2</strong> di quelle parentesi danno una y e le altre tre danno una x.", "Contare quali due parentesi siano è C(5,2) = <strong>10</strong>."],
           note: { label: "Dove sta nel triangolo", text: "Quello stesso <strong>10</strong> è il numero al terzo posto della riga 5 del triangolo di Tartaglia." } } },

  { k: "A committee of 4 people is chosen from 6",
    q: "Si sceglie una commissione di 4 persone tra 6 uomini e 5 donne. Quante commissioni diverse sono possibili se la commissione deve includere almeno 2 donne?",
    hint: "Dividi in casi secondo quante donne esattamente vengono scelte, oppure usa il complementare di ‘troppo poche donne’.",
    explanation: "Almeno due donne si ottiene con tre forme diverse di commissione, e una commissione ha esattamente una forma, quindi i casi non possono contarsi due volte a vicenda. Due donne con due uomini dà C(5,2)·C(6,2) = <strong>150</strong>, tre donne con un uomo dà 10×6 = 60 e quattro donne dà 5, quindi i tre conteggi disgiunti sommano a <strong>215</strong>.",
    point: "Almeno è un'istruzione a spezzare il conteggio in casi che non si sovrappongono, o a contare tutto e sottrarre i fallimenti.",
    championMove: "Invece di sommare tre casi, conta tutto e togli i fallimenti. <strong>C(11,4) = 330 in tutto, meno 15 senza donne e 100 con una</strong>, il che dà 215. Il conteggio per complementare vince ogni volta che i casi esclusi sono meno di quelli inclusi.",
    how: { facts: [{ read: "con 2 uomini, C(5,2)·C(6,2) = <strong>150</strong>." }, { read: "con 1 uomo, 10×6 = 60." }, { read: "senza nessun uomo, C(5,4) = 5." }],
           caption: "Le tre forme che può avere una commissione, ciascuna contata una volta." } },

  { k: "A café offers 3 breads, 4 fillings and 2",
    q: "Un bar offre 3 tipi di pane, 4 farciture e 2 salse. Prendendone uno di ciascuno, quanti panini diversi sono possibili?",
    hint: "Chiediti quanti sono dopo il solo pane, poi che cosa diventa ciascuno quando si aggiunge una farcitura.",
    explanation: "Ciascuno dei <strong>3</strong> pani si può completare in 4 modi con la farcitura, quindi dopo due passi ci sono già 12 panini a metà e non ce ne sono due uguali. La salsa poi raddoppia ciascuno di quei 12, perché scegliere una salsa non toglie niente a ciò che è venuto prima, il che porta il conto a 3×4×2 = <strong>24</strong>.",
    point: "Le scelte fatte in passi separati si moltiplicano, perché ogni opzione di un passo si porta dietro tutto l'insieme delle opzioni del passo successivo.",
    championMove: "<strong>Passi separati si moltiplicano, alternative si sommano</strong>. Uno di ciascuno vuol dire 3 × 4 × 2; un solo elemento dai tre menu sarebbe 3 + 4 + 2, e notare quale parola ha usato la domanda decide tutto.",
    how: { steps: ["Ciascuno dei <strong>3</strong> pani si può completare in 4 modi con la farcitura, il che fa 12 panini a metà e nessuno uguale all'altro.", "La salsa poi raddoppia ciascuno di quei 12, perché scegliere una salsa non toglie niente a ciò che è venuto prima, e si arriva a 3×4×2 = <strong>24</strong>."] } },

  { k: "A 4-digit PIN may use any digit from 0 t",
    q: "Un PIN di 4 cifre può usare qualunque cifra da 0 a 9 e le cifre possono ripetersi. Quanti PIN sono possibili?",
    hint: "Decidi com'è la scelta quando arrivi alla seconda cifra, dato che la prima è ancora disponibile.",
    explanation: "Qui non si consuma niente, quindi la seconda cifra ha ancora davanti tutte le <strong>10</strong> cifre e non le 9 che lascerebbe una regola senza ripetizioni. Quattro scelte indipendenti da un insieme che non si restringe mai si moltiplicano in 10⁴ = <strong>10.000</strong>, ben sopra i 5.040 che darebbe vietare le ripetizioni.",
    point: "Se una scelta si possa rifare si decide prima di scegliere qualunque formula, perché decide se l'insieme si restringe tra un passo e l'altro.",
    championMove: "<strong>Ripetizioni ammesse dà nᵏ, ripetizioni vietate dà il prodotto che si restringe n(n−1)(n−2)…</strong>. La domanda dice sempre quale, e quella riga vale la pena trovarla prima di qualsiasi conto.",
    how: { facts: [{ term: "Ripetizioni ammesse", read: "tengono la scelta a 10, quindi la seconda cifra ha ancora davanti tutte le <strong>10</strong> cifre." }, { term: "Ripetizioni vietate", read: "restringono la scelta ogni volta, 10×9×8×7 = <strong>5.040</strong>." }],
           caption: "Quattro scelte indipendenti da un insieme che non si restringe mai." } },

  { k: "In a class, 18 pupils play football, 15 ",
    q: "In una classe 18 alunni giocano a calcio, 15 a pallacanestro e 7 a entrambi. Quanti praticano almeno uno dei due sport?",
    hint: "Calcola quante volte un alunno che gioca a entrambi è stato contato nella semplice somma di 18 e 15.",
    explanation: "I <strong>7</strong> che giocano a entrambi stanno dentro il 18 e dentro il 15, quindi la somma 33 ha contato ciascuno di loro due volte mentre contava tutti gli altri una volta. Solo una delle due copie è in più, quindi una sola sottrazione ripara tutto il conteggio e lascia 33 − 7 = <strong>26</strong>.",
    point: "Una semplice somma di due gruppi che si sovrappongono è sempre troppo grande esattamente della sovrapposizione, mai del doppio e mai di niente.",
    championMove: "I gruppi che si sovrappongono vengono sempre contati troppo esattamente della sovrapposizione. <strong>|A ∪ B| = |A| + |B| − |A ∩ B|</strong>, quindi 18 + 15 − 7 = 26. Per tre gruppi, sottrai le tre coppie e poi riaggiungi la sovrapposizione tripla.",
    how: { steps: ["I <strong>7</strong> che giocano a entrambi stanno dentro il 18 e dentro il 15, quindi la semplice somma 33 conta ciascuno di loro due volte mentre conta tutti gli altri una volta.", "Sottrarre quei 7 una volta toglie la copia in più e lascia 33 − 7 = <strong>26</strong>."] } },

  { k: "A pizza has 6 optional toppings, each ei",
    q: "Una pizza ha 6 condimenti facoltativi, ciascuno messo o non messo. Quante pizze diverse si possono ordinare, contando quella semplice senza condimenti?",
    hint: "Conta le pizze quando nel menu c'è un solo condimento, poi di' che cosa fa a quel conteggio un secondo condimento.",
    explanation: "Ogni condimento si decide con un solo sì o no che lascia stare gli altri cinque, quindi aggiungere un condimento al menu raddoppia le pizze già possibili invece di aggiungerne. Sei raddoppi a partire dall'unica pizza semplice danno 2⁶ = <strong>64</strong>, e la pizza semplice è una di quelle 64 perché rifiutarli tutti e sei è un insieme di risposte valido come qualunque altro.",
    point: "Tutto ciò che si decide un sì o un no alla volta raddoppia a ogni nuova decisione, e quel raddoppio è tutto 2ⁿ.",
    championMove: "Ogni sì o no indipendente raddoppia il conteggio. <strong>n decisioni separate di tipo acceso o spento danno 2ⁿ</strong>, ed è per questo che un insieme di 6 elementi ha 64 sottoinsiemi, e perché almeno uno di loro dà 2ⁿ − 1.",
    how: { steps: ["Ogni condimento si decide con un solo sì o no che lascia stare gli altri cinque, quindi un nuovo condimento raddoppia il menu invece di aggiungervi.", "Sei raddoppi a partire dall'unica pizza semplice danno 2⁶ = <strong>64</strong>."],
           note: { label: "Anche quella semplice conta", text: "Rifiutare tutti e sei i condimenti è un insieme di risposte valido come qualunque altro, quindi la pizza semplice è una delle <strong>64</strong>." } } },
  { k: "How many different groups of 10 can be c",
    q: "Quanti gruppi diversi di 10 si possono scegliere tra 12 persone?",
    hint: "Un gruppo di dieci è fissato nel momento in cui si nominano gli esclusi. Quanti sono gli esclusi?",
    explanation: "Nominare i dieci che entrano nomina anche i <strong>2</strong> che restano fuori, e nessun gruppo si può descrivere in un modo senza descriverlo nell'altro, quindi i due conteggi sono lo stesso conteggio. Il lato più facile è la coppia lasciata fuori, e le 12×11 coppie ordinate compaiono lì ciascuna due volte, il che si dimezza in <strong>66</strong>.",
    point: "Scegliere chi entra e scegliere chi resta fuori sono lo stesso gesto, quindi C(n,k) e C(n,n−k) non possono essere diversi.",
    championMove: "<strong>Non calcolare mai il lato grande: C(n,k) = C(n,n−k)</strong>, quindi guarda k e n−k e lavora con il più piccolo. C(50,48) sono due moltiplicazioni una volta letto come C(50,2).",
    how: { steps: ["Nominare i dieci che entrano nomina anche i <strong>2</strong> che restano fuori, quindi i due conteggi sono un conteggio descritto due volte.", "La coppia lasciata fuori è il lato più facile: 12×11 coppie ordinate, ciascuna presente due volte, si dimezza in <strong>66</strong>."] } },

  { k: "Seven identical sweets are shared among ",
    q: "Sette caramelle identiche si dividono tra 3 bambini, e un bambino può non riceverne nessuna. In quanti modi si può fare?",
    hint: "Metti le caramelle in fila e chiediti di quanti separatori hanno bisogno tre parti, poi conta i simboli in quella fila.",
    explanation: "Bastano due separatori per tagliare una fila di caramelle in tre parti, quindi ogni divisione possibile è una fila di <strong>9</strong> simboli fatta di sette caramelle e due separatori. Decidere quali 2 di quelle 9 posizioni contengono un separatore decide tutta la divisione, il che dà C(9,2) = <strong>36</strong>, e due separatori uno accanto all'altro sono come appare un bambino che non riceve niente.",
    point: "Gli oggetti identici non si scelgono mai, si dividono soltanto, quindi ciò che si conta davvero è la posizione dei separatori e non quali oggetti si sono spostati.",
    championMove: "Oggetti identici in scatole distinte è una domanda sui separatori. <strong>C(n + k − 1, k − 1)</strong>, con n oggetti e k scatole, quindi 7 caramelle tra 3 bambini fa C(9,2) = 36. Stai disponendo 7 stelline e 2 barre in fila.",
    how: { steps: ["Bastano due separatori per tagliare una fila di caramelle in tre parti.", "Ogni divisione possibile è quindi una fila di <strong>9</strong> simboli fatta di sette caramelle e due separatori.", "Decidere quali 2 di quelle 9 posizioni contengono un separatore decide tutta la divisione, il che dà C(9,2) = <strong>36</strong>."],
           note: { label: "Un bambino senza niente", text: "Due separatori uno accanto all'altro sono come appare una parte da zero." } } },

  { k: "In the expansion of (2x+3)⁴, what is the",
    q: "Nello sviluppo di (2x+3)⁴, qual è il coefficiente di x²?",
    hint: "Scegli prima quali parentesi danno la x, poi guarda a che cosa si moltiplica davvero una di quelle scelte.",
    explanation: "Un termine in x² nasce quando 2 delle quattro parentesi danno il loro 2x e le altre due danno il loro 3, e ci sono C(4,2) = <strong>6</strong> modi di scegliere quali parentesi fanno cosa. Ciascuna di quelle 6 scelte si moltiplica nello stesso (2x)²·3² = 36x², quindi le sei copie sommano a un coefficiente di <strong>216</strong>.",
    point: "Un coefficiente binomiale conta le parentesi e nient'altro, quindi ciò che sta dentro va elevato alla sua potenza a parte.",
    championMove: "<strong>Scrivi il termine per intero prima di toccare qualsiasi conto</strong>: C(n,k)·(primo)^(n−k)·(secondo)^k, poi calcola i tre fattori e moltiplica. Un termine scritto per intero non può perdere di nascosto il suo 2².",
    how: { steps: ["Un termine in x² nasce quando 2 delle quattro parentesi danno il loro 2x e le altre due danno il loro 3.", "Ci sono C(4,2) = <strong>6</strong> modi di scegliere quali parentesi fanno cosa.", "Ciascuna di quelle 6 scelte si moltiplica nello stesso (2x)²·3² = 36x², quindi le sei copie sommano a <strong>216</strong>."] } },

  { k: "Four of 9 athletes are picked for a rela",
    q: "Quattro atleti su 9 vengono scelti per una staffetta e poi messi in ordine di corsa da 1 a 4, cosa che si può fare in 3024 modi. Quanti diversi gruppi di quattro atleti ci sono, ignorando l'ordine?",
    hint: "Prendi un gruppo fisso di quattro atleti e conta quanti dei 3024 risultati usano esattamente quei quattro.",
    explanation: "Un gruppo fisso di quattro atleti si può mettere in ordine di corsa in <strong>24</strong> modi, e tutti e 24 quegli ordini stanno dentro il 3024 come risultati separati. Ogni gruppo è quindi rappresentato 24 volte, quindi il numero di gruppi davvero diversi è 3024/24 = <strong>126</strong>.",
    point: "Un conteggio di disposizioni è un conteggio di combinazioni con ancora dentro gli ordinamenti, quindi togliere di nuovo l'ordine è una divisione e non una sottrazione.",
    championMove: "<strong>Dividi un conteggio ordinato per k! per ottenere quello non ordinato</strong>: 3024/24 = 126. Il rapporto funziona in entrambi i versi, quindi una combinazione per k! restituisce il conteggio delle disposizioni.",
    how: { steps: ["Un gruppo fisso di quattro atleti si può mettere in ordine di corsa in <strong>24</strong> modi.", "Tutti e 24 quegli ordini stanno dentro il 3024 come risultati separati, quindi ogni gruppo è rappresentato 24 volte.", "Il numero di gruppi davvero diversi è quindi 3024/24 = <strong>126</strong>."] } },

  { k: "0! equals:",
    q: "0! è uguale a:",
    options: ["1", "0", "Non ha un valore"],
    hint: "Chiediti in quanti modi si può mettere in ordine un insieme vuoto, poi controllalo con n! = n·(n−1)!.",
    explanation: "C'è esattamente <strong>un</strong> modo di disporre il niente: non fare niente, e hai finito. La definizione è anche imposta dallo schema n! = n·(n−1)!, che in n = 1 dice 1 = 1·0!, quindi 0! deve essere 1 perché la regola sopravviva al fondo. E C(n,n) conta l'unico modo di prendere tutto, cioè n!/(n!·0!), una formula che dà 1 solo se lo dà 0!.",
    point: "0! = 1 non è un caso speciale aggiunto a forza, è ciò che richiedono al loro estremo inferiore sia lo schema ricorsivo sia la formula delle combinazioni.",
    championMove: "<strong>Prova una definizione al suo estremo contro la regola a cui deve obbedire.</strong> Qualunque altro valore rompe C(n,0), rompe il primo termine del teorema binomiale e rompe l'1 iniziale di eˣ, che è molta matematica da perdere per una convenzione.",
    how: { facts: [{ read: "in n = 1 dà 1 = 1 × 0!, quindi 0! = <strong>1</strong>." }, { read: "è un modo di prendere tutto, e la formula dà 5!/(5!·0!)." }],
           steps: ["Una disposizione vuota è comunque una disposizione, e ce n'è una.", "Ogni formula costruita sui fattoriali ha bisogno di questo valore per continuare a funzionare ai suoi estremi."] } },

  { k: "Ten people meet and everyone shakes hand",
    q: "Dieci persone si incontrano e ognuno stringe la mano a tutti gli altri esattamente una volta. Quante strette di mano?",
    hint: "Conta prima dal punto di vista di ciascuno, poi chiediti quante volte è stata contata ogni stretta di mano.",
    explanation: "Ognuno stringe nove mani, il che suggerisce 10 × 9 = 90, ma così ogni stretta di mano viene contata <strong>due volte</strong>, una da ciascun lato. Dimezzando si ottiene 45. Detto nell'altro modo, una stretta di mano è una scelta di due persone su dieci senza ordine al suo interno, cioè C(10,2) = 45.",
    point: "Contare una coppia da entrambi i capi la conta due volte, quindi un conteggio non ordinato è uno ordinato diviso per gli ordinamenti al suo interno.",
    championMove: "<strong>Conta nel modo ordinato, che è facile, poi dividi via il conteggio in eccesso.</strong> Le coppie si contano due volte, i terzetti sei volte, e in generale k! volte, che è esattamente il k! sotto la formula delle combinazioni.",
    how: { facts: [{ read: "conta una coppia ordinata: chi ha offerto e chi ha accettato." }, { read: "perché una stretta di mano è lo stesso evento da entrambi i lati." }],
           steps: ["90 ÷ 2 = <strong>45</strong>.", "C(10,2) = 10!/(2!·8!) = 45, che è la stessa aritmetica con addosso una formula."] } },

  { k: "Six people sit round a circular table, a",
    q: "Sei persone siedono attorno a un tavolo rotondo, e conta solo chi sta accanto a chi. Quante disposizioni?",
    hint: "Conta le disposizioni in fila, poi chiediti quante di loro sono lo stesso tavolo girato.",
    explanation: "In fila ci sarebbero 6! = 720 ordini. Attorno a un tavolo, spostare tutti di un posto a sinistra non cambia i vicini di nessuno, quindi ogni disposizione è stata contata <strong>sei</strong> volte, una per ogni rotazione. 720 ÷ 6 = 120, che è come fissare il posto di una persona e disporre le altre cinque: 5! = 120.",
    point: "Quando una simmetria lascia invariata una disposizione, il conteggio diretto è troppo grande esattamente del numero di simmetrie, quindi dividere è la riparazione.",
    championMove: "<strong>Fissa una cosa e conta il resto.</strong> Fissare il posto di una sola persona toglie le rotazioni senza nessuna divisione, e lo stesso trucco gestisce collane, girotondi e qualunque cosa senza un punto di partenza segnato.",
    how: { steps: ["In fila: 6! = <strong>720</strong>.", "Sei rotazioni danno lo stesso tavolo, quindi dividi per 6: <strong>120</strong>.", "Fissare una persona e disporre le altre cinque dà direttamente 5! = 120."] } },

  { k: "The coefficients in the expansion of (x+",
    q: "I coefficienti dello sviluppo di (x+y)ⁿ sommano a:",
    hint: "Scegli un valore per x e y che faccia sparire ogni potenza.",
    explanation: "Metti x = 1 e y = 1 in entrambi i membri. Il primo diventa (1 + 1)ⁿ = <strong>2ⁿ</strong>, e il secondo diventa la somma dei coefficienti, perché ogni potenza di 1 vale 1. Quindi ogni riga del triangolo di Tartaglia è il doppio di quella sopra, che è anche ciò che fa la costruzione del triangolo: ogni numero si usa due volte nella riga sotto.",
    point: "Sostituire un numero comodo in un'identità trasforma un'affermazione sui coefficienti in aritmetica normale, ed è così che si dimostra la maggior parte delle somme binomiali.",
    championMove: "<strong>Metti 1 e 1 per sommare la riga, e 1 e −1 per alternarla.</strong> Il secondo dà zero per ogni n sopra 0, il che dimostra che in ogni riga i termini di posto pari e dispari si bilanciano esattamente.",
    how: { facts: [{ term: "riga 4", read: "è 1, 4, 6, 4, 1, che somma a <strong>16</strong>." }, { read: "fa 16." }],
           steps: ["Porre x = y = 1 rende ogni termine uguale al suo coefficiente.", "Quindi la somma della riga è (1 + 1)ⁿ = <strong>2ⁿ</strong>."] } },

  { k: "How many distinct arrangements of the le",
    q: "Quanti anagrammi distinti ha la parola MISSISSIPPI?",
    hint: "Conta come se ogni lettera fosse diversa, poi dividi una volta per ogni lettera che si ripete.",
    explanation: "Undici lettere danno 11! = 39.916.800 disposizioni se fossero tutte diverse. Non lo sono: ci sono quattro I, quattro S e due P, e scambiare lettere identiche non cambia niente di visibile. Quindi il conteggio è troppo grande di 4!·4!·2! = 1152, e dividendo si ottiene <strong>34.650</strong>. Correggere solo una delle tre ripetizioni lascia le altre due a contare ancora in eccesso.",
    point: "Gli oggetti identici rendono un conteggio troppo grande del numero di modi in cui si potrebbero permutare tra loro, e ogni gruppo ripetuto ha bisogno della sua divisione.",
    championMove: "<strong>n! diviso il prodotto dei fattoriali delle ripetizioni, e controlla ogni lettera.</strong> Dimenticarne un gruppo è l'errore solito, quindi vale la pena scrivere il conteggio, M1 I4 S4 P2, prima di dividere qualsiasi cosa.",
    how: { facts: [{ read: "danno 11! = 39.916.800 se fossero tutte distinte." }, { read: "quindi dividi per 4!·4!·2! = <strong>1152</strong>." }],
           steps: ["39.916.800 ÷ 1152 = <strong>34.650</strong>.", "Dividere solo per 4! lascia 1.663.200, che conta ancora le altre ripetizioni."] } },

  { k: "Five coins are tossed. How many outcomes",
    q: "Si lanciano cinque monete. Quanti risultati hanno almeno una testa?",
    hint: "Conta ciò che non vuoi. È un risultato solo.",
    explanation: "In tutto ci sono 2⁵ = 32 risultati. Quelli senza nessuna testa sono esattamente <strong>uno</strong>, tutte croci, quindi tutto il resto ha almeno una testa: 32 − 1 = 31. Contare direttamente i casi voluti vorrebbe dire sommare cinque conteggi separati per esattamente una testa, esattamente due, e così via, che arriva allo stesso 31 per la strada lunga.",
    point: "Almeno uno è il complementare di nessuno, e nessuno è di solito un caso solo, quindi la sottrazione è quasi sempre più corta della somma.",
    championMove: "<strong>Ogni volta che una domanda dice almeno, conta il contrario.</strong> Almeno uno è tutto meno nessuno, almeno due è tutto meno nessuno meno esattamente uno, e il contrario è quasi sempre il mucchio più piccolo.",
    how: { facts: [{ read: "sono 32 risultati in tutto." }, { read: "è CCCCC, un solo risultato." }],
           steps: ["32 − 1 = <strong>31</strong>.", "La somma diretta 5 + 10 + 10 + 5 + 1 è lo stesso 31, contato un caso alla volta."] } },

  { k: "A city grid is 3 blocks east by 3 blocks",
    q: "Una griglia di strade è di 3 isolati verso est per 3 isolati verso nord. Quanti percorsi più brevi ci sono da un angolo a quello opposto?",
    hint: "Scrivi un percorso come una stringa di E e di N e chiediti che cosa rende diversi due percorsi.",
    explanation: "Un percorso più breve è fatto di sei mosse: tre verso est e tre verso nord, in un certo ordine. Il percorso è deciso interamente da <strong>quali tre</strong> delle sei mosse sono quelle verso est, quindi il conteggio è C(6,3) = 20. Il 720 è 6!, che tratta le tre mosse verso est come distinguibili tra loro, e non lo sono.",
    point: "Un percorso su una griglia è una scelta di quali passi vanno in quale direzione, il che trasforma una domanda di geometria in una di conteggio senza più geometria dentro.",
    championMove: "<strong>Trasforma un percorso in una parola, poi conta le parole.</strong> Qualunque percorso più breve su una griglia m per n è C(m+n, m), e la stessa mossa conta sequenze di monete, stringhe di parentesi e qualunque cosa costruita con una scorta fissa di due simboli.",
    how: { facts: [{ term: "ogni percorso", read: "è di sei mosse: EEENNN in un certo ordine." }, { read: "= 6!/(3!·3!) = <strong>20</strong>." }],
           steps: ["Scegliere le posizioni delle E fissa completamente il percorso.", "Quindi ci sono 20 percorsi più brevi, e quelli più lunghi non vengono proprio contati."] } },

  { k: "Five people stand in a row, and two part",
    q: "Cinque persone stanno in fila, e due di loro insistono per stare vicine. Quante disposizioni?",
    hint: "Incolla le due insieme in un solo oggetto, conta le disposizioni, poi scollale.",
    explanation: "Lega insieme la coppia che insiste e trattala come un solo elemento. Restano <strong>quattro</strong> elementi da disporre, cioè 4! = 24, e dentro il loro blocco le due possono stare in entrambi gli ordini, il che raddoppia a 48. Senza la condizione ci sarebbero 120 disposizioni, quindi la restrizione ne ha tolte un po' più della metà.",
    point: "Una condizione del tipo devono stare insieme si gestisce trattando il gruppo come un solo elemento e poi disponendo al suo interno, il che trasforma una restrizione in due conteggi normali.",
    championMove: "<strong>Incolla per insieme, e sottrai per separati.</strong> Il numero di disposizioni con i due separati è il totale meno il conteggio incollato, che è quasi sempre più facile che disporre direttamente la separazione.",
    how: { steps: ["Quattro elementi da disporre: <strong>4! = 24</strong>.", "La coppia si scambia dentro il blocco: <strong>× 2 = 48</strong>.", "Separati invece: 120 − 48 = 72."] } },
]

// The words inside the pictures that are not in a list of marks (a note
// under a figure, the two regions of an implication, a side label), added
// by the English text and merged into each question's marks.
const MORE_MARKS = {
  "Number of ways to choose 2 items from 5 ": {
    "choose 2 of 5": "scegline 2 su 5"
  },
  "In a race with 8 sprinters, medals for 1": {
    "3 medals from 8, in order": "3 medaglie su 8, in ordine"
  },
  "A committee of 4 people is chosen from 6": {
    "5 women, 6 men, pick 4": "5 donne, 6 uomini, scegline 4"
  },
  "How many different groups of 10 can be c": {
    "10 in, 2 left out": "10 dentro, 2 fuori"
  },
  "Seven identical sweets are shared among ": {
    "9 places, 2 are dividers": "9 posti, 2 sono separatori"
  },
  "Four of 9 athletes are picked for a rela": {
    "4 of 9, 24 orders each": "4 su 9, 24 ordini ciascuno"
  },
  "Ten people meet and everyone shakes hand": {
    "two of ten, order ignored": "due su dieci, ordine ignorato"
  },
  "Six people sit round a circular table, a": {
    "fix one seat, arrange five": "fissa un posto, disponi gli altri cinque"
  },
  "A city grid is 3 blocks east by 3 blocks": {
    "three of six moves go east": "tre mosse su sei vanno a est"
  },
  "Five people stand in a row, and two part": {
    "the pair, tied together": "la coppia, legata insieme"
  }
}
for (const e of IT) if (MORE_MARKS[e.k]) e.marks = { ...(e.marks || {}), ...MORE_MARKS[e.k] }
