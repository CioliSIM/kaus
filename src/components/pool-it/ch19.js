// ── Chapter 19, the practice questions in Italian ───────────────────────
// Line for line with pool/ch19.js. See pool-it/ch1.js for how this file is
// read: the English stays the identity, `k` is checked, and a question that
// falls out of step simply stays English.
export const IT = [
  { k: "You want to prove that √2 is irrational.",
    q: "Vuoi dimostrare che √2 è irrazionale. Quale riga d'apertura comincia una dimostrazione per assurdo?",
    options: ["Supponiamo che √2 si possa scrivere come frazione ridotta ai minimi termini.", "√2 è 1,41421356…, e le cifre non si ripetono mai per quanto si è controllato.", "Supponiamo che √2 non si possa scrivere come frazione."],
    hint: "Chiediti quale apertura ti lascia in mano un oggetto con cui puoi davvero fare aritmetica.",
    explanation: "Solo la prima riga ti consegna <strong>qualcosa con cui lavorare</strong>. È falsa se l'affermazione è vera, ed è proprio questo il punto: te la porti avanti come un fatto qualsiasi finché non si scontra con qualcosa di impossibile. La terza riga presuppone proprio ciò che ti è stato chiesto di stabilire, quindi ogni passo dopo poggia sulla conclusione. Il decimale è il più allettante e il meno utile, perché conferma l'affermazione in pochi posti su una fila che non ha fine.",
    point: "L'assurdo trasforma un'affermazione che non puoi raggiungere direttamente in un'ipotesi che puoi attaccare.",
    championMove: "<strong>Usa l'assurdo quando l'affermazione dice che qualcosa non può esistere o non si può scrivere</strong>, perché la negazione ti consegna allora un oggetto con cui lavorare. Un'affermazione che qualcosa esiste di solito si costruisce meglio direttamente.",
    how: { steps: ["Supponiamo √2 = a/b con la frazione già <strong>ridotta ai minimi termini</strong>. Da qui quella supposizione è un fatto qualsiasi che puoi usare.", "Tutto ciò che segue è lecito, e la catena finisce con a e b <strong>entrambi pari</strong>, cosa che i minimi termini vietano.", "L'unica cosa che resta da poter essere sbagliata è la supposizione, quindi nessuna frazione funziona, ed è ciò che vuol dire irrazionale."],
           note: { label: "Nota che cosa non hai mai fatto", text: "Non si è mai provata nessuna frazione. Il ragionamento le esclude tutte insieme, ed è per questo che uno sviluppo decimale non avrebbe mai potuto fare questo lavoro." } } },

  { k: "Proof by induction requires showing:",
    q: "Una dimostrazione per induzione richiede di mostrare:",
    options: ["Il caso base e il passo induttivo", "Solo il caso base", "Solo il passo induttivo, che poi porta avanti tutto"],
    hint: "L'induzione è due frasi: un caso regge, e ogni caso passa il testimone al successivo.",
    explanation: "Il caso base fissa l'affermazione su un gradino che si può verificare direttamente, e da solo non dimostra niente sopra quel gradino. Il <strong>passo induttivo</strong> fornisce il meccanismo che porta la verità da n a n+1, così il caso base può propagarsi lungo tutta la scala. Togli uno dei due pezzi e il ragionamento non ha un posto da cui partire o un modo per avanzare.",
    point: "L'induzione compra infiniti casi con esattamente due pezzi di lavoro.",
    championMove: "<strong>Scrivi il passo prima del caso base</strong>, perché il passo è dove sta il lavoro e ti dice quale primo valore ti serve davvero. Un'induzione che non usa mai l'ipotesi dentro il passo non è stata fatta.",
    how: { facts: [{ term: "Caso base", read: "fissa un gradino, verificabile direttamente, e da solo non dimostra niente sopra quel gradino." }, { term: "Passo induttivo", read: "porta la verità in su da n a <strong>n+1</strong>, così il caso base si propaga lungo tutta la scala." }, { term: "Se ne manca uno", read: "il ragionamento affonda, senza un posto da cui partire o un modo per avanzare." }] } },

  { k: "Claim: x² is never smaller than x. One l",
    q: "Affermazione: x² non è mai più piccolo di x. Una riga basta a deciderla. Quale?",
    options: ["x = 0,5 dà 0,25, che è più piccolo.", "x = 2, x = 3 e x = 10 danno tutti qualcosa di più grande.", "Niente la decide in un senso o nell'altro finché qualcuno non la dimostra."],
    hint: "Prova un numero tra 0 e 1 prima di provarne uno grande.",
    explanation: "L'affermazione si apre con una parola a cui non può sopravvivere: <strong>mai</strong>. Elevare al quadrato rende un numero più grande solo una volta superato 1, e tra 0 e 1 fa il contrario, quindi <strong>0,5 al quadrato fa 0,25</strong> e l'affermazione è finita lì. Tre numeri che la rispettano non dimostrano niente, perché la promessa era su tutti. E un'affermazione che nessuno ha dimostrato non è per questo indecisa: questa è decisa, contro.",
    point: "Un'affermazione universale è forte solo quanto il suo singolo caso più debole.",
    championMove: "<strong>Un controesempio decide un'affermazione universale per sempre, e nessun numero di esempi ne dimostra mai una</strong>. Prova prima valori piccoli, strani e di confine, perché è lì che le affermazioni universali si rompono.",
    how: { steps: ["Un'affermazione che si apre con mai è una promessa su ogni numero, quindi tre che la rispettano la lasciano non verificata quasi ovunque.", "Elevare al quadrato ingrandisce un numero solo una volta superato 1. Sotto 1 lo rimpicciolisce.", "<strong>0,5² = 0,25</strong>, e un solo fallimento basta."],
           note: { label: "Perché non serve altro", text: "Un'unica eccezione non può convivere con la parola mai." } } },

  { k: "‘If P then Q’ is logically equivalent to",
    q: "‘Se P allora Q’ è logicamente equivalente a:",
    options: ["Se non Q allora non P", "Se Q allora P", "Se non P allora non Q"],
    hint: "Scambia e nega entrambe le parti del condizionale. Che cosa ottieni?",
    explanation: "‘Se P allora Q’ vieta esattamente una combinazione, P vero con Q falso, e lascia in pace ogni altro caso. <strong>‘Se non Q allora non P’</strong> vieta quella stessa unica combinazione e nessun'altra, quindi le due non possono mai essere in disaccordo su niente. Essendo intercambiabili, una dimostrazione dell'una è una dimostrazione dell'altra, ed è ciò che rende utile lo scambio quando partire da P è scomodo.",
    point: "La contronominale è la stessa affermazione letta dall'altro capo.",
    championMove: "Da un condizionale escono quattro affermazioni, e si accoppiano. <strong>Un condizionale e la sua contronominale sono sempre d'accordo; l'inversa e la contraria sono sempre d'accordo tra loro, e nessuna delle due segue dall'originale.</strong> Sapere in quale coppia sei è la maggior parte del lavoro.",
    how: { facts: [{ read: "vieta un caso, P vero con Q falso, e lascia in pace ogni altro caso." }, { term: "Se non Q allora non P", read: "vieta <strong>quella stessa combinazione</strong> e nessun'altra, quindi le due non possono mai essere in disaccordo su niente." }],
           caption: "Una dimostrazione dell'una è una dimostrazione di entrambe, ed è ciò che rende utile lo scambio quando partire da P è scomodo." } },

  { k: "For the statement ‘If it is raining, the",
    q: "Nell'affermazione ‘Se piove, il terreno è bagnato’, la pioggia è una condizione ______ perché il terreno sia bagnato.",
    options: ["Sufficiente", "Necessaria", "Né l'una né l'altra"],
    hint: "Chiediti: la pioggia garantisce il terreno bagnato, o il terreno bagnato garantisce la pioggia?",
    explanation: "La pioggia garantisce il terreno bagnato, quindi sapere che ha piovuto decide la questione senza nient'altro da controllare, e quella garanzia è ciò che <strong>sufficiente</strong> nomina. Il terreno però può essere bagnato per altri motivi, un irrigatore o un tubo rotto, quindi il terreno bagnato non restituisce la pioggia. Necessaria richiederebbe che il terreno possa essere bagnato solo quando piove, ed è chiaramente falso.",
    point: "Sufficiente va in un solo verso, e l'altro verso va guadagnato a parte.",
    championMove: "Le due parole vanno in versi opposti. <strong>P sufficiente per Q vuol dire P ⟹ Q. P necessaria per Q vuol dire Q ⟹ P.</strong> In italiano, se segna il verso sufficiente e solo se segna quello necessario.",
    how: { facts: [{ term: "La pioggia", read: "garantisce il terreno bagnato senza nient'altro da controllare, e quella garanzia è ciò che <strong>sufficiente</strong> nomina." }, { term: "Il terreno bagnato", read: "non restituisce niente, perché un irrigatore o un tubo rotto lo bagnano altrettanto bene." }, { term: "Necessaria", read: "chiede il contrario, che il terreno possa essere bagnato solo quando piove, il che è chiaramente falso." }] } },

  { k: "A direct proof of ‘If n is even, then n²",
    q: "Una dimostrazione diretta di ‘Se n è pari, allora n² è pari’ procede:",
    options: ["Scrivendo n=2k e mostrando che n²=2(2k²), che è pari", "Supponendo n² dispari e arrivando a un assurdo", "Controllando qualche valore pari di n"],
    hint: "Scrivi n come 2k e sostituiscilo direttamente in n²: non serve nessun assurdo.",
    explanation: "Pari vuol dire n = 2k per qualche intero k, e quella sola sostituzione porta tutto il ragionamento, perché n² = 4k² = <strong>2(2k²)</strong> mette in vista il fattore 2. Poiché 2k² è a sua volta un intero, n² soddisfa la definizione di pari per ogni n pari insieme e non solo per quelli che hai provato. Supporre il contrario sarebbe l'assurdo e provare valori sarebbe campionare, e nessuno dei due serve quando l'algebra si è già chiusa.",
    point: "Una dimostrazione diretta arriva per algebra, quindi non resta niente da verificare una volta arrivata.",
    championMove: "<strong>Scrivi l'ipotesi come algebra e lascia che spinga</strong>: pari vuol dire n = 2k, dispari vuol dire n = 2k+1, divisibile per 3 vuol dire n = 3k. La maggior parte delle dimostrazioni dirette è quella sostituzione seguita dal raccogliere ciò che serve alla conclusione.",
    how: { steps: ["Pari vuol dire n = <strong>2k</strong> per qualche intero k, e quella sola sostituzione porta tutto il ragionamento.", "Elevando al quadrato si ottiene 4k², cioè <strong>2(2k²)</strong> con il fattore 2 in vista.", "Supporre il contrario sarebbe l'assurdo e controllare qualche valore sarebbe campionare, e la domanda non chiedeva nessuno dei due."],
           caption: "Pari in ingresso, pari in uscita, e poiché 2k² è un intero decide ogni n pari insieme." } },

  { k: "The converse of ‘If P then Q’ is:",
    q: "L'inversa di ‘Se P allora Q’ è:",
    options: ["Se Q allora P", "Se non Q allora non P", "Se non P allora non Q"],
    hint: "L'inversa scambia ipotesi e conclusione; nient'altro cambia.",
    explanation: "L'inversa scambia ipotesi e conclusione e dà ‘Se Q allora P’, che chiede qualcosa che l'originale non ha mai promesso. ‘Se x = 2 allora x² = 4’ è vera, eppure la lettura rovesciata crolla a <strong>x = −2</strong>, dove x² = 4 arriva senza x = 2. La contronominale supera la stessa prova solo perché mantiene intatto il verso dell'implicazione, e l'inversa no.",
    point: "Rovesciare un condizionale non è una mossa logica, è una nuova affermazione che deve reggersi da sola.",
    championMove: "Tieni separate le quattro forme da che cosa fanno a P e Q. <strong>Scambiale e hai l'inversa, negale entrambe e hai la contraria, fai entrambe le cose e hai la contronominale</strong>, e solo l'ultima viene gratis con l'originale.",
    how: { steps: ["L'inversa scambia ipotesi e conclusione e dà ‘Se Q allora P’, che chiede qualcosa che l'originale non ha mai promesso.", "‘Se x = 2 allora x² = 4’ è vera, eppure la lettura rovesciata crolla a <strong>x = −2</strong>, dove x² = 4 arriva senza x = 2."],
           note: { label: "Perché la contronominale è diversa", text: "Supera la stessa prova perché mantiene intatto il verso dell'implicazione, e l'inversa no." } } },

  { k: "‘If it rains, the game is cancelled. The",
    q: "‘Se piove, la partita viene annullata. La partita è stata annullata. Quindi ha piovuto.’ Questo ragionamento commette la fallacia di:",
    options: ["Affermazione del conseguente", "Negazione dell'antecedente", "Nessuna fallacia: è valido"],
    hint: "Chiediti se la conclusione potrebbe avere anche diverse altre cause oltre a quella indicata.",
    explanation: "La regola vieta pioggia con la partita giocata, e non dice proprio niente di un annullamento venuto da qualche altra parte. Un campo allagato o un arbitro assente annullano la partita altrettanto bene, quindi <strong>l'annullamento</strong> è un indizio compatibile con diverse ipotesi e decisivo per nessuna. Usare l'implicazione in avanti dalla sua ipotesi è il modus ponens ed è valido, mentre leggerla all'indietro dalla sua conclusione è affermare il conseguente.",
    point: "Un effetto con diverse cause possibili non può indicare all'indietro nessuna di loro.",
    championMove: "Ogni volta che un ragionamento va all'indietro da una conclusione alla sua ipotesi, fermati e chiamalo per nome. <strong>P ⟹ Q con Q vero non dice niente su P</strong>, perché altre cause possono produrre lo stesso effetto. Anche le persone attente ci cascano di continuo.",
    how: { steps: ["La regola vieta pioggia con la partita giocata, e non dice proprio niente di un annullamento venuto da qualche altra parte.", "Un campo allagato o un arbitro assente annullano la partita altrettanto bene, quindi <strong>l'annullamento</strong> ti dice che una regola è stata soddisfatta, non quale ipotesi l'ha soddisfatta.", "Usare l'implicazione in avanti dalla sua ipotesi è il modus ponens ed è valido, mentre leggerla all'indietro dalla sua conclusione è affermare il conseguente."] } },

  { k: "The negation of ‘every prime number is o",
    q: "La negazione di ‘ogni numero primo è dispari’ è:",
    options: ["Qualche numero primo non è dispari", "Ogni numero primo è pari", "Nessun numero primo è dispari", "Ogni numero che non è primo è dispari"],
    hint: "Chiediti quale sarebbe la più piccola prova possibile che rende impossibile mantenere la promessa originale.",
    explanation: "‘Ogni primo è dispari’ promette che non c'è nessuna eccezione, quindi l'unica cosa capace di romperla è un'eccezione, ed è per questo che il segno di negazione attraversa il quantificatore e lascia ‘qualche primo non è dispari’. È un'affermazione molto più economica da stabilire di quanto l'originale fosse da difendere, e il <strong>2</strong> la stabilisce da solo. Tenere la parola ogni e negare solo il predicato chiede che tutti i primi siano pari, che è molto più di quanto l'affermazione originale abbia mai rischiato.",
    point: "Negare un'affermazione su tutti lascia un'affermazione su uno, e trovare quell'uno è tutto il lavoro.",
    championMove: "La negazione scambia il quantificatore e passa dentro. <strong>¬∀x P(x) diventa ∃x ¬P(x), e ¬∃x P(x) diventa ∀x ¬P(x).</strong> Quindi il contrario di ogni è qualche … non, mai nessuno, e quella sola riga sistema la maggior parte degli errori di negazione.",
    how: { steps: ["‘Ogni primo è dispari’ promette che non c'è nessuna eccezione, quindi l'unica cosa capace di romperla è un'eccezione.", "Il segno di negazione attraversa il quantificatore e lascia ‘qualche primo non è dispari’, un'affermazione molto più economica, e il <strong>2</strong> la stabilisce da solo.", "Tenere la parola ogni e negare solo il predicato chiede invece che tutti i primi siano pari, molto più di quanto l'originale abbia mai rischiato."] },
    marks: { "2 is even": "2 è pari" } },

  { k: "A proof about every integer n is to be r",
    q: "Una dimostrazione su ogni intero n va condotta per casi. Quale suddivisione non può reggerla?",
    options: ["n positivo e n negativo", "n pari e n dispari", "n multiplo di 3 e n non multiplo di 3"],
    hint: "Prendi a turno ogni suddivisione e prova a mandare ogni intero lungo uno dei suoi rami; un intero si rifiuterà.",
    explanation: "Ogni intero è pari o dispari, e ogni intero è o non è multiplo di 3, quindi nessuna di quelle due suddivisioni lascia qualcosa fuori. La suddivisione per segno perde lo <strong>0</strong>, che non è né positivo né negativo, quindi la dimostrazione finita non avrebbe detto niente su quell'unico intero. Un ramo mai raggiunto è un buco, e l'affermazione resta aperta per qualunque cosa ci sia caduta dentro.",
    point: "Una suddivisione in casi regge una dimostrazione solo quando ogni oggetto ha un posto dove finire, quindi il valore che non finisce da nessuna parte è quello da cercare.",
    championMove: "<strong>Controlla una suddivisione in casi chiedendoti quale oggetto ci cade attraverso</strong>, non contando i casi. Lo zero, l'insieme vuoto e il singolo valore di confine sono dove le suddivisioni perdono, e un solo fuggitivo basta ad affondare la dimostrazione.",
    how: { facts: [{ term: "pari / dispari", read: "copre ogni intero, senza lasciare niente fuori." }, { term: "multiplo di 3, o no", read: "copre anch'essa ogni intero, perché il secondo ramo è tutto ciò che il primo manca." }, { term: "positivo / negativo", read: "perde lo <strong>0</strong>, che non è né l'uno né l'altro, quindi la dimostrazione finita non avrebbe detto niente su quell'unico intero." }],
           note: { label: "Che cosa costa un ramo mancato", text: "Un ramo mai raggiunto è un buco, e l'affermazione resta aperta per qualunque cosa ci sia caduta dentro." } } },

  { k: "Proving √2 irrational, you set √2 = a/b ",
    q: "Dimostrando che √2 è irrazionale, poni √2 = a/b ridotta ai minimi termini e arrivi ad a² = 2b². L'assurdo arriva quando:",
    options: ["si mostra che a e b sono entrambi pari, quindi a/b non era mai ai minimi termini", "l'algebra mostra che √2 è razionale, il che contraddice l'affermazione da dimostrare", "a = 1 e b = 1 non soddisfano a² = 2b², quindi nessun intero può"],
    hint: "Torna alle parole attaccate ad a/b prima della prima riga di algebra, e chiediti che cosa fa loro la parità di a e b.",
    explanation: "a² = 2b² rende a² pari e quindi a pari, quindi a = 2k dà 4k² = 2b² e poi b² = 2k², che costringe anche <strong>b</strong> a essere pari. Due numeri pari condividono ancora un fattore 2, e le parole ‘ai minimi termini’ lo avevano già escluso prima di qualunque algebra, quindi l'ipotesi si è rotta contro la sua stessa impostazione. Scontrarsi invece con l'affermazione da dimostrare sarebbe circolare, e una coppia di valori fallita sarebbe un campione e non una dimostrazione.",
    point: "Una dimostrazione per assurdo si chiude contro qualcosa su cui hai insistito tu stesso all'inizio, mai contro l'affermazione che volevi dimostrare.",
    championMove: "La stessa dimostrazione vale più di quell'unico risultato. <strong>Ripetila con qualunque n che non sia un quadrato perfetto e si chiude comunque</strong>, quindi √3, √5 e √6 sono irrazionali con lo stesso identico ragionamento. L'assurdo cade sempre su ai minimi termini, mai sull'affermazione stessa.",
    how: { steps: ["a² = 2b² rende a² pari e quindi a pari, quindi scrivere a = 2k dà 4k² = 2b² e poi b² = 2k².", "Questo costringe anche <strong>b</strong> a essere pari, e due numeri pari condividono ancora un fattore 2.", "Le parole ‘ai minimi termini’ lo avevano escluso prima di qualunque algebra, quindi l'ipotesi si è rotta contro la sua stessa impostazione."],
           note: { label: "Perché le altre due non chiudono niente", text: "Scontrarsi con l'affermazione da dimostrare sarebbe circolare, e una coppia di valori fallita sarebbe un campione e non una dimostrazione." } } },

  { k: "Gödel builds a sentence G which says ‘G ",
    q: "Gödel costruisce una frase G che dice ‘G non si può dimostrare in questo sistema’. Se il sistema dimostrasse G, ne seguirebbe che:",
    options: ["Il sistema ha dimostrato qualcosa di falso, quindi è inconsistente", "Il sistema è completo, che è esattamente ciò che Gödel ha escluso", "G non è né vera né falsa, quindi la verità dipende dal sistema"],
    hint: "Prendi la frase alla lettera: leggi che cosa afferma G, poi chiediti che cosa renderebbe vero su di lei una dimostrazione di G.",
    explanation: "Una dimostrazione di G rende G dimostrabile, che è proprio ciò che G nega, quindi il sistema ha prodotto una dimostrazione di qualcosa di <strong>falso</strong> ed è inconsistente per definizione. Un sistema che si assume consistente non può quindi dimostrare G, il che lascia G vera e per sempre fuori portata, e quella lacuna è incompletezza e non errore. La verità non vacilla mai in tutto il ragionamento; ciò che si rivela più piccolo del previsto è la dimostrabilità.",
    point: "L'incompletezza è un limite della portata della dimostrazione, non un difetto dell'aritmetica, e i due fallimenti hanno nomi diversi per buone ragioni.",
    championMove: "<strong>La consistenza riguarda il non dimostrare niente di falso; la completezza riguarda il dimostrare ogni verità</strong>. Il risultato di Gödel scambia l'una con l'altra, quindi ogni volta che hai davanti un'affermazione sui suoi teoremi, nomina prima di quale delle due sta parlando.",
    how: { steps: ["Una dimostrazione di G renderebbe G dimostrabile, che è proprio ciò che G nega.", "Il sistema ha allora prodotto una dimostrazione di qualcosa di <strong>falso</strong>, e questa è l'inconsistenza per definizione.", "Un sistema che si assume consistente non può quindi dimostrare G, il che lascia G vera e per sempre fuori portata.", "La verità non vacilla mai in tutto il ragionamento; ciò che si rivela più piccolo del previsto è la dimostrabilità."] } },

  { k: "To prove ‘n is even if and only if n² is",
    q: "Per dimostrare ‘n è pari se e solo se n² è pari’, basta:",
    options: ["Dimostrare ‘n pari ⟹ n² pari’ e ‘n² pari ⟹ n pari’ separatamente", "Dimostrare ‘n pari ⟹ n² pari’, perché l'altro verso segue da lì", "Controllare che n = 4 e n² = 16 sono entrambi pari"],
    hint: "Scrivi la frase come due normali condizionali e chiediti che cosa ha fatto all'altro dimostrarne uno.",
    explanation: "Un'implicazione non si porta mai dietro la sua inversa, come mostra ‘n è multiplo di 4 ⟹ n è pari’ fallendo all'indietro con il <strong>6</strong>. Dimostrare la metà in avanti di un se e solo se lascia quindi la metà all'indietro esattamente non dimostrata come prima, quindi serve un secondo ragionamento. Una coppia di valori che coincidono non decide nessuna delle due metà, perché entrambe sono affermazioni su ogni n e non su uno.",
    point: "Un se e solo se è due affermazioni che condividono una frase, e ciascuna va guadagnata da sola.",
    championMove: "Un se e solo se è due teoremi vestiti da una frase. <strong>Dimostra P ⟹ Q e Q ⟹ P separatamente</strong>, e aspettati che richiedano metodi diversi: un verso è spesso diretto mentre l'altro è più pulito per contronominale.",
    how: { steps: ["Un'implicazione non si porta mai dietro la sua inversa, come mostra n è multiplo di 4 ⟹ n è pari fallendo all'indietro con il <strong>6</strong>.", "Dimostrare la metà in avanti di un se e solo se lascia quindi la metà all'indietro esattamente non dimostrata come prima, quindi serve un <strong>secondo ragionamento</strong>."],
           note: { label: "Perché una coppia che coincide non decide niente", text: "n=4 e n²=16 sono un caso ciascuno, ed entrambe le metà sono affermazioni su ogni n." } } },
  { k: "You want to prove ‘if n² is odd then n i",
    q: "Vuoi dimostrare ‘se n² è dispari allora n è dispari’. Dimostrare quale affermazione al suo posto la deciderebbe?",
    options: ["Se n è pari allora n² è pari", "Se n è dispari allora n² è dispari", "Se n² è dispari allora n non è pari"],
    hint: "Nega prima ‘n è dispari’ e ‘n² è dispari’, poi decidi quale delle due negazioni deve essere l'ipotesi.",
    explanation: "La contronominale nega entrambe le metà e le inverte, trasformando ‘n² dispari ⟹ n dispari’ in ‘n pari ⟹ n² pari’, e le due versioni stanno in piedi o cadono insieme. La versione scambiata si apre con <strong>n = 2k</strong>, che si può elevare al quadrato subito, mentre l'originale si apre con un quadrato dispari e non offre niente da sostituire. Invertire senza negare dà l'inversa, un'affermazione nuova che richiede una dimostrazione tutta sua, mentre riformulare ‘dispari’ come ‘non pari’ non scambia niente e lascia l'originale esattamente dov'era.",
    point: "Scambiare un'affermazione con la sua contronominale non costa niente, e conviene farlo ogni volta che l'ipotesi negata è la metà che puoi davvero scrivere.",
    championMove: "<strong>Nega entrambe le metà e scambiale ogni volta che l'ipotesi è la metà più difficile da usare</strong>. Un quadrato dispari non ti dà niente da sostituire; un n pari ti dà subito 2k, e la contronominale è gratis.",
    how: { facts: [{ term: "Negare e invertire", read: "dà la contronominale, ‘n pari ⟹ n² pari’, che sta in piedi o cade con l'originale." }, { term: "Solo invertire", read: "dà l'inversa, un'affermazione nuova che richiede una dimostrazione tutta sua." }, { term: "Solo riformulare", read: "lascia in piedi l'affermazione originale, senza scambiare niente e senza guadagnare niente." }],
           steps: ["La versione scambiata si apre con <strong>n = 2k</strong>, che si può elevare al quadrato subito.", "L'originale si apre invece con un quadrato dispari, e un quadrato dispari non offre niente da sostituire."] } },

  { k: "n² + n + 41 is prime for every n from 0 ",
    q: "n² + n + 41 è primo per ogni n da 0 a 39. Che cosa stabilisce questo su ‘n² + n + 41 è primo per ogni n ≥ 0’?",
    options: ["Niente sugli n non provati, e l'affermazione è in effetti falsa per n = 40", "L'affermazione è dimostrata, perché quaranta successi consecutivi non lasciano spazio al dubbio", "L'affermazione è dimostrata fino a 39, e oltre è indecidibile", "L'affermazione vale per ogni n, perché un caso base più uno schema chiaro sono un'induzione"],
    hint: "Porta l'espressione un valore oltre l'ultimo controllato, poi scomponi il numero che ottieni.",
    explanation: "Un passo oltre il punto in cui il controllo si è fermato, 40² + 40 + 41 fa <strong>1681</strong>, che è 41 × 41 e non è primo, quindi l'affermazione crolla subito fuori dall'intervallo provato. I quaranta successi non hanno mai avuto il potere di impedirlo, perché un'affermazione universale si mette alla prova solo dove la si calcola e ogni caso non provato porta ancora tutto il rischio. Un vero passo induttivo avrebbe dovuto imporre la primalità in n + 1 dalla primalità in n, e nessun ragionamento del genere è mai stato fatto.",
    point: "Una serie di conferme è un indizio sui casi provati e su nient'altro, per quanto lunga sia la serie.",
    championMove: "Una serie di successi è una congettura, mai una dimostrazione, e questi polinomi hanno un punto di rottura che puoi nominare senza calcolare niente. <strong>Prova n uguale al termine noto</strong>: per n = 41 ogni termine porta un fattore 41, quindi 41²+41+41 è divisibile per lui. Qui la serie si ferma un passo ancora prima, a n = 40, dove il valore è esattamente 41².",
    how: { steps: ["Un valore oltre il punto in cui il controllo si è fermato, 40² + 40 + 41 fa <strong>1681</strong>, che è 41 × 41 e non è primo.", "I quaranta successi non hanno mai avuto il potere di impedirlo, perché un'affermazione universale si mette alla prova solo dove la si calcola e ogni caso non provato porta ancora tutto il rischio."],
           note: { label: "Perché questa non è un'induzione", text: "Un vero passo induttivo impone la primalità in n + 1 dalla primalità in n, e nessun ragionamento del genere è mai stato fatto." } } },

  { k: "Proving 1 + 2 + … + n = n(n+1)/2 by indu",
    q: "Dimostrando 1 + 2 + … + n = n(n+1)/2 per induzione, il passo k+1 sostituisce i primi k termini con k(k+1)/2. Quella sostituzione è permessa perché:",
    options: ["L'ipotesi induttiva concede la formula per quell'unico valore k", "La formula è già stata dimostrata per ogni n, ed è quella che si sta usando", "Il caso base n = 1 è stato verificato, e questo autorizza la sostituzione"],
    hint: "Chiediti quale delle due parti di una dimostrazione per induzione ti consegna un fatto su k, e per quanti valori di k te lo consegna.",
    explanation: "L'ipotesi si assume per un solo <strong>k</strong> e per nessun altro valore, quindi la sostituzione prende in prestito un fatto che è stato concesso e non uno che è stato dimostrato. Ciò che il passo poi ricava è l'implicazione da k a k + 1, e ricavare quell'implicazione è il contrario di presupporre il risultato, ed è per questo che qui niente è circolare. Il caso base ancora la catena a n = 1 e non ha nessun ruolo nell'autorizzare la sostituzione.",
    point: "L'ipotesi si spende in esattamente un punto di un'induzione, e un passo che non la spende mai non è affatto un passo induttivo.",
    championMove: "<strong>Nel passo k+1, trova il punto in cui si sostituisce la formula del caso k, e assicurati che si usi esattamente una volta</strong>. Se il passo arriva alla conclusione senza mai spendere l'ipotesi, hai dimostrato il caso e non l'induzione.",
    how: { facts: [{ term: "Ipotesi induttiva", read: "la concede per un solo <strong>k</strong> e nessun altro valore, che è tutto ciò che serve alla sostituzione." }, { term: "Caso base n = 1", read: "ancora la catena, ma non autorizza proprio niente su k." }, { term: "La formula per ogni n", read: "non è ancora disponibile, e servirsene vorrebbe dire presupporre il risultato." }],
           note: { label: "Perché qui niente è circolare", text: "Ciò che il passo ricava è l'implicazione da k a k + 1, e ricavare quell'implicazione è il contrario di presupporre il risultato." } } },

  { k: "Being a multiple of 4 is a ______ condit",
    q: "Essere multiplo di 4 è una condizione ______ per essere pari.",
    options: ["Sufficiente, ma non necessaria", "Necessaria, ma non sufficiente", "Sia necessaria sia sufficiente"],
    hint: "Fatti due domande separate: impone l'essere pari, e l'essere pari potrebbe succedere senza?",
    explanation: "Ogni multiplo di 4 è pari, quindi sapere che è multiplo di 4 <strong>basta</strong>: questa è la sufficienza. Non è necessaria, perché 6 è pari senza essere multiplo di 4. Sufficiente vuol dire che garantisce la conclusione, necessaria vuol dire che la conclusione non può succedere senza, e le due vanno in versi opposti lungo la stessa freccia.",
    point: "Sufficiente punta in avanti lungo l'implicazione e necessaria all'indietro, quindi una condizione può essere l'una senza essere l'altra.",
    championMove: "<strong>P ⟹ Q rende P sufficiente e Q necessaria.</strong> Leggi la freccia ed entrambe le parole sono decise insieme, senza bisogno di ricordare quale sia quale.",
    how: { facts: [{ read: "è multiplo di 4 e pari: la freccia regge." }, { read: "è pari e <strong>non</strong> è multiplo di 4: il verso opposto non regge." }],
           steps: ["Quindi multiplo di 4 ⟹ pari, e non il contrario.", "Questo la rende sufficiente per l'essere pari e non necessaria."] } },

  { k: "Having four sides is a ______ condition ",
    q: "Avere quattro lati è una condizione ______ per essere un quadrato.",
    options: ["Necessaria, ma non sufficiente", "Sufficiente, ma non necessaria", "Né l'una né l'altra"],
    hint: "Scrivi l'implicazione che è davvero vera, poi guarda a quale estremo sta la condizione.",
    explanation: "Nessun quadrato ha un numero di lati diverso da quattro, quindi i quattro lati non si possono togliere: è <strong>necessaria</strong>. È ben lontana dal bastare, perché un rettangolo, un rombo e un aquilone hanno tutti quattro lati senza essere quadrati. È la stessa freccia del caso precedente, letta dall'altro capo: quadrato ⟹ quattro lati.",
    point: "Una condizione necessaria è una di cui la conclusione non può fare a meno, il che ne fa un test che può solo escludere.",
    championMove: "<strong>Le condizioni necessarie eliminano, quelle sufficienti confermano.</strong> Un rapido controllo dei quattro lati butta fuori subito i triangoli e non dimostra mai che qualcosa è un quadrato, e sapere che tipo di strumento hai in mano evita la conclusione sbagliata.",
    how: { facts: [{ read: "ha quattro lati e non è un quadrato." }, { read: "ne ha sempre <strong>quattro</strong>." }],
           steps: ["quadrato ⟹ quattro lati è vera.", "quattro lati ⟹ quadrato è falsa, quindi la condizione è solo necessaria."] } },

  { k: "The inductive step of a claim is proved,",
    q: "Il passo induttivo di un'affermazione è dimostrato, ma il caso base si rivela falso. Che cosa è stato stabilito?",
    options: ["Niente di niente sull'affermazione", "L'affermazione vale dal secondo valore in poi", "L'affermazione è falsa per ogni valore"],
    hint: "Pensa a tessere del domino abbastanza vicine da farsi cadere a vicenda, senza nessuno che spinga la prima.",
    explanation: "Il passo dice solo che SE l'affermazione vale in k ALLORA vale in k+1. Senza un caso di partenza vero la catena non si accende mai, e non segue niente. L'avvertimento classico è n = n + 1: assumila in k e sommando 1 a entrambi i membri la ottieni in k+1, quindi il passo è <strong>perfettamente valido</strong>, e l'affermazione è falsa ovunque perché lo è il caso base.",
    point: "L'induzione richiede una base vera e un passo valido, e il passo da solo è un condizionale che non stabilisce niente finché qualcosa non lo fa scattare.",
    championMove: "<strong>Dimostra prima il caso base e non trattarlo mai come una formalità.</strong> Di solito è una riga, ed è l'unica riga che trasforma il passo da promessa in conclusione.",
    how: { facts: [{ term: "il passo", read: "dà P(k) ⟹ P(k+1) per ogni k." }, { read: "vuol dire che l'implicazione non scatta mai." }],
           steps: ["n = n + 1 ha un passo induttivo valido e nessuna base vera.", "Quindi il passo da solo non dimostra <strong>niente</strong>, in nessuna direzione."] } },

  { k: "The contrapositive of “if a number is di",
    q: "La contronominale di “se un numero è divisibile per 6 allora è pari” è:",
    options: ["Se un numero non è pari allora non è divisibile per 6", "Se un numero è pari allora è divisibile per 6", "Se un numero non è divisibile per 6 allora non è pari"],
    hint: "Devono succedere due cose: uno scambio e due negazioni. Controllale entrambe.",
    explanation: "La contronominale scambia le due parti E le nega entrambe: non Q quindi non P. Qui diventa <strong>non pari ⟹ non divisibile per 6</strong>, che è chiaramente vera, come deve essere: un'affermazione e la sua contronominale sono la stessa affermazione scritta in due modi. Scambiare senza negare dà l'inversa, che qui è falsa perché 4 è pari e non è divisibile per 6.",
    point: "La contronominale è logicamente identica all'originale, mentre l'inversa è un'affermazione diversa che può essere vera o falsa indipendentemente.",
    championMove: "<strong>Dimostra la contronominale ogni volta che le negazioni sono più comode da usare.</strong> “Se n² è dispari allora n è dispari” è scomoda di petto e immediata come “se n è pari allora n² è pari”.",
    how: { facts: [{ term: "originale", read: "divisibile per 6 ⟹ pari." }, { term: "contronominale", read: "non pari ⟹ <strong>non</strong> divisibile per 6." }],
           steps: ["Sono entrambe vere, e sono vere insieme o false insieme, sempre.", "L'inversa, pari ⟹ divisibile per 6, è falsa per n = 4."] } },

  { k: "Claim: if a²=b² then a=b. What settles i",
    q: "Affermazione: se a²=b² allora a=b. Che cosa la decide?",
    options: ["a=2 e b=−2: i quadrati coincidono e i numeri no", "Niente: è vera per ogni coppia che puoi provare", "a=0 e b=0, che soddisfa entrambi i membri"],
    hint: "Elevare al quadrato perde qualcosa. Trova due numeri che differiscono solo in quello.",
    explanation: "Un'affermazione su ogni coppia viene distrutta da una sola coppia che non la rispetta. 2² e (−2)² fanno entrambi 4 mentre 2 ≠ −2, quindi l'affermazione è <strong>falsa</strong> e una riga l'ha decisa. La versione onesta è |a| = |b|, e il passo mancante è esattamente il ± che estrarre una radice quadrata introduce sempre.",
    point: "Un controesempio confuta completamente un'affermazione universale, mentre nessun numero di esempi che la confermano ne dimostra una.",
    championMove: "<strong>Attacca un'affermazione universale nei punti in cui si distrugge informazione.</strong> Elevare al quadrato dimentica un segno, il valore assoluto dimentica una direzione, e un controesempio di solito si nasconde proprio nel passo che ha buttato via qualcosa.",
    how: { steps: ["a = 2, b = −2: a² = b² = <strong>4</strong>.", "a ≠ b, quindi l'affermazione fallisce.", "Ciò che è vero è |a| = |b|, che è la stessa affermazione con il segno rimesso a posto."] } },

  { k: "To prove directly that the sum of two od",
    q: "Per dimostrare direttamente che la somma di due numeri dispari è pari, cominci scrivendo:",
    options: ["m=2a+1 e n=2b+1, con due lettere diverse", "m=n=2a+1, perché sono entrambi dispari", "m+n=2k, perché la somma è pari"],
    hint: "Chiediti se i due numeri devono essere uguali, e chiediti che cosa puoi assumere all'inizio.",
    explanation: "Due numeri dispari non devono essere lo stesso numero dispari, quindi ciascuno ha la sua lettera: m = 2a+1 e n = 2b+1. Allora m + n = 2a + 2b + 2 = <strong>2(a+b+1)</strong>, che è pari per definizione di pari. Scrivere m + n = 2k all'inizio presuppone esattamente ciò che la dimostrazione dovrebbe stabilire, e non è una scorciatoia, è un cerchio.",
    point: "Una dimostrazione diretta trasforma ogni ipotesi in una forma algebrica, con lettere indipendenti per oggetti indipendenti, e non scrive mai la conclusione come premessa.",
    championMove: "<strong>Una lettera per ogni oggetto indipendente.</strong> Riusare una lettera dimostra in silenzio qualcosa di più ristretto dell'affermazione, ed è il modo più comune in cui una dimostrazione che sembra finita non lo è.",
    how: { steps: ["m + n = (2a + 1) + (2b + 1) = 2a + 2b + 2.", "= <strong>2(a + b + 1)</strong>, che ha la forma di un numero pari.", "Con m = n la stessa algebra dimostra solo che un numero dispari raddoppiato è pari."] } },

  { k: "You assume P is false and derive 2=3. Wh",
    q: "Assumi che P sia falsa e ricavi 2=3. Che cosa puoi concludere?",
    options: ["P è vera", "P è falsa", "Niente: una derivazione che finisce in un'assurdità contiene un errore"],
    hint: "I passi sono corretti. Allora che cosa dice una conclusione impossibile sull'unica cosa che è stata assunta?",
    explanation: "Ogni passo dopo l'ipotesi era valido, quindi se l'ipotesi fosse vera, sarebbe vero anche 2 = 3. Non lo è, quindi l'ipotesi non può esserlo: P è <strong>vera</strong>. L'assurdità alla fine non è il segno di un errore, è il risultato che il metodo è stato costruito per produrre, ed è per questo che la tecnica si chiama dimostrazione per assurdo.",
    point: "Un assurdo raggiunto da un'ipotesi con passi validi condanna l'ipotesi, perché tutto il resto della catena era già noto come corretto.",
    championMove: "<strong>Assumi il contrario e cerca qualunque cosa di impossibile.</strong> Una frazione che era ai minimi termini e non lo è, una lista di tutti i primi a cui ne manca uno, un numero più grande di tutti con uno più grande accanto: la forma è sempre la stessa.",
    how: { facts: [{ term: "i passi", read: "sono validi, quindi conservano la verità." }, { read: "è falso, quindi l'ingresso non può essere stato vero." }],
           steps: ["Non-P porta a una falsità, quindi non-P è falsa.", "Quindi <strong>P</strong>."] } },

  { k: "“If x>2 then x>1.” Is the converse true?",
    q: "“Se x>2 allora x>1.” L'inversa è vera?",
    options: ["No: x=1,5 è maggiore di 1 e non maggiore di 2", "Sì: rovesciare un'implicazione vera la mantiene vera", "Sì, perché entrambe le affermazioni riguardano la stessa x"],
    hint: "Scrivi per intero l'inversa, poi cerca un numero tra le due soglie.",
    explanation: "L'inversa è “se x > 1 allora x > 2”, e <strong>1,5</strong> la confuta in una riga. L'originale è vera, quindi questo è un esempio pulito di un'affermazione vera la cui inversa è falsa, come la maggior parte. La contronominale, “se x non è maggiore di 1 allora x non è maggiore di 2”, è vera, come sempre.",
    point: "Un'implicazione vera non dice niente sulla sua inversa, quindi il verso opposto è un'affermazione a parte da dimostrare o confutare da sola.",
    championMove: "<strong>Quando una domanda dice se e solo se, aspettati due dimostrazioni.</strong> Ogni verso è un ragionamento a sé, e quello che si salta è quasi sempre l'inversa.",
    how: { facts: [{ term: "originale", read: "x > 2 ⟹ x > 1: <strong>vera</strong>." }, { term: "inversa", read: "x > 1 ⟹ x > 2: <strong>falsa</strong> per 1,5." }],
           steps: ["Un'affermazione e la sua inversa sono affermazioni indipendenti.", "Solo quando valgono entrambe la coppia diventa un se e solo se."] } },

  { k: "‘If a number is divisible by 4, it is ev",
    q: "‘Se un numero è divisibile per 4, è pari. 6 non è divisibile per 4. Quindi 6 non è pari.’ Quale fallacia è questa?",
    options: ["Negazione dell'antecedente", "Affermazione del conseguente", "Nessuna fallacia: il ragionamento è valido"],
    hint: "Scrivi la premessa come P ⟹ Q, poi annota quale tra P e Q il ragionamento nega e su quale conclude.",
    explanation: "La premessa è P ⟹ Q con P = divisibile per 4 e Q = pari. Il ragionamento nega P e conclude non-Q, cioè ¬P ⟹ ¬Q, la <strong>contraria</strong>, e la contraria non è ciò che ti è stato dato. Il suo nome è <strong>negazione dell'antecedente</strong>, e il 6 la decide: non divisibile per 4, e pari comunque.",
    point: "Solo un riordino di P ⟹ Q è gratis: la contronominale, ¬Q ⟹ ¬P. Negare entrambi i membri sul posto è un'affermazione diversa e di solito falsa.",
    championMove: "<strong>Cerca un controesempio prima di dare un nome a qualunque cosa</strong>. Se la premessa può valere mentre la conclusione fallisce, il ragionamento è rotto comunque si chiami, e qui il 6 lo fa con un solo numero.",
    how: { steps: ["Premessa: divisibile per 4 <strong>⟹</strong> pari. Quella freccia punta in un solo verso.", "Il ragionamento prende <strong>non divisibile per 4</strong> e conclude <strong>non pari</strong>, il che nega entrambi i capi sul posto.", "Questa è la contraria, il cui nome è <strong>negazione dell'antecedente</strong>, e la contraria non segue: 6 non è divisibile per 4 ed è pari, quindi il ragionamento è confutato del tutto."],
           note: { label: "Quale riscrittura sarebbe stata sicura", text: "¬Q ⟹ ¬P, la contronominale: non pari ⟹ non divisibile per 4. Quella è vera e dice esattamente ciò che dice la premessa." } } },
]

// The words inside the pictures that are not in a list of marks (a note
// under a figure, the two regions of an implication, a side label), added
// by the English text and merged into each question's marks.
const MORE_MARKS = {
  "Proof by induction requires showing:": {
    "tip the first, and make each one tip the next": "fai cadere il primo, e fai in modo che ognuno faccia cadere il successivo"
  },
  "‘If P then Q’ is logically equivalent to": {
    "outside Q is outside P, same picture": "fuori da Q è fuori da P, stessa figura"
  },
  "For the statement ‘If it is raining, the": {
    "raining": "piove",
    "ground wet": "terreno bagnato",
    "the dot: wet ground, no rain": "il punto: terreno bagnato, niente pioggia"
  },
  "‘If it rains, the game is cancelled. The": {
    "rains": "piove",
    "cancelled": "annullata",
    "cancelled, and it never rained": "annullata, e non è mai piovuto"
  },
  "Proving √2 irrational, you set √2 = a/b ": {
    "√2 = a/b, in lowest terms": "√2 = a/b, ridotta ai minimi termini",
    "a is even": "a è pari",
    "b is even": "b è pari",
    "lowest terms said they could not both be": "i minimi termini dicevano che non potevano esserlo entrambi"
  },
  "To prove ‘n is even if and only if n² is": {
    "n even": "n pari",
    "n² even": "n² pari",
    "iff means the two regions coincide": "se e solo se vuol dire che le due regioni coincidono"
  },
  "You want to prove ‘if n² is odd then n i": {
    "n even": "n pari",
    "n² even": "n² pari",
    "prove this and the odd version follows": "dimostra questa e la versione con i dispari segue"
  },
  "Being a multiple of 4 is a ______ condit": {
    "multiple of 4": "multiplo di 4",
    "even": "pari",
    "one way only": "in un verso solo"
  },
  "Having four sides is a ______ condition ": {
    "square": "quadrato",
    "four sides": "quattro lati",
    "necessary, not enough": "necessaria, non sufficiente"
  },
  "The inductive step of a claim is proved,": {
    "spaced to fall, with nobody to push": "distanziate per cadere, ma nessuno le spinge"
  },
  "The contrapositive of “if a number is di": {
    "not even": "non pari",
    "not divisible by 6": "non divisibile per 6",
    "the contrapositive": "la contronominale"
  },
  "To prove directly that the sum of two od": {
    "m, n both odd": "m, n entrambi dispari",
    "m + n even": "m + n pari",
    "two letters, not one": "due lettere, non una"
  },
  "You assume P is false and derive 2=3. Wh": {
    "P is false": "P è falsa",
    "so the assumption falls": "quindi l'ipotesi cade"
  }
}
for (const e of IT) if (MORE_MARKS[e.k]) e.marks = { ...(e.marks || {}), ...MORE_MARKS[e.k] }
