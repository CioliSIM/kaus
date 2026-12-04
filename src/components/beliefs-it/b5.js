// ── Beliefs taken apart in chapter 5, in Italian ─────────────────────────
// Keyed by the same ids as beliefs/b5.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "no-restriction-unless-stated": {
    you: "Una regola accetta ogni numero reale e restituisce ogni numero reale, a meno che da qualche parte non sia scritta una restrizione.",
    but: "Una restrizione non deve essere annunciata, è costruita dentro l'aritmetica. Un denominatore che può annullarsi e la radice di un negativo rifiutano ingressi da soli, e un quadrato che non scende mai sotto zero rifiuta uscite da solo, quindi entrambi gli insiemi vengono più piccoli di tutta la retta.",
    what: "la macchina della slide iniziale, dove il dominio è tutto ciò che accetta e i valori sono solo ciò che restituisce davvero",
    world: "Un programma che divide senza controllare lo zero è a una riga di dati da un crash, e anche lì nessuno aveva scritto quella regola.",
  },
  "root-and-fraction-ask-the-same": {
    you: "Una radice e una frazione chiedono la stessa cosa a ciò che contengono, quindi in entrambi i casi il dominio viene della stessa forma.",
    but: "Chiedono cose opposte. Una frazione rifiuta solo lo zero e accetta ogni negativo, quindi toglie un solo punto. Una radice rifiuta ogni negativo e accetta lo zero, perché √0 = 0 è un'uscita come le altre, quindi l'insieme dei valori è una semiretta con l'estremo incluso.",
    what: "le quattro famiglie, dove una radice e una frazione rifiutano cose opposte",
    world: "Una lascia un buco nei tuoi dati, l'altra lascia una regione in cui il modello non ha niente da dire.",
  },
  "machine-sees-x-not-the-bracket": {
    you: "Ogni macchina agisce su x stessa, e tutto ciò che è scritto accanto a x dentro le parentesi si sistema dopo.",
    but: "Una macchina vede solo ciò che riceve. f∘g dà a f l'uscita di g, √(x−7) dà alla radice x−7 e non x, e (x−4)² eleva al quadrato tutta la parentesi invece di elevare x e togliere 4 al risultato.",
    what: "la slide sulla composizione, dove f∘g si scarta dall'interno verso l'esterno e l'uscita della macchina interna è tutto ciò che quella esterna riceve",
    world: "Una macchina vede solo ciò che riceve, ed è tutta l'idea di una catena di elaborazione. Ogni filtro per immagini, effetto audio e passo di compilazione funziona perché ogni stadio non sa niente di quello prima.",
  },
  "composition-order-ignored": {
    you: "f∘g e g∘f sono la stessa catena scritta in due modi, quindi quale macchina va per prima non conta.",
    but: "Solo la macchina interna incontra l'ingresso, e quella esterna vede solo ciò che riceve. In 2, f∘g eleva prima al quadrato e arriva a 9, mentre g∘f prima raddoppia e aggiunge uno e arriva a 25. I due ordini rispondono a domande diverse e coincidono solo per caso.",
    what: "il cursore dei due ordini, dove ogni catena viene fatta girare fino al numero restituito dalla macchina esterna",
    world: "Ruota e poi sposta arriva in un posto diverso da sposta e poi ruota. Un braccio robotico che riceve queste due istruzioni al contrario arriva dove nessuno voleva, con sicurezza.",
  },
  "inner-value-is-the-answer": {
    you: "Il numero prodotto dalla prima macchina è la risposta che cercava la domanda.",
    but: "Quel numero è solo ciò che sta per ricevere la macchina successiva. g(2) = 4 è il punto da cui parte f, non quello in cui finisce la catena, e la radice cubica dentro f(f⁻¹(9)) è lì per essere disfatta proprio dal passo successivo.",
    what: "il cursore dei due ordini, dove ogni catena viene fatta girare fino al numero restituito dalla macchina esterna",
    world: "Riportalo e una conversione in due passi restituisce gradi Celsius a una domanda che chiedeva Fahrenheit.",
  },
  "even-and-odd-are-one-symmetry": {
    you: "Pari e dispari sono due parole per la stessa cosa, un grafico simmetrico.",
    but: "Sono due simmetrie diverse. Pari ripiega la curva lungo l'asse y, quindi −x e x hanno la stessa uscita, e già questo rende impossibile far girare al contrario una funzione pari. Dispari la fa ruotare di mezzo giro attorno all'origine, quindi f(−x) è l'opposto di f(x), cosa che non decide niente né in un senso né nell'altro: x³ si può invertire e x³ − x no, perché vale zero in −1, in 0 e in 1.",
    what: "il giro dello specchio, dove f(−3) e f(3) si calcolano fianco a fianco e la coppia con la stessa uscita è ciò che poi rompe l'inversa",
    world: "Sono due simmetrie diverse e la differenza è fisica. Un segnale pari resta uguale in uno specchio, uno dispari viene capovolto, e la membrana di un altoparlante non confonde mai i due.",
  },
  "inverse-is-the-rule-run-forwards": {
    you: "Disfare una regola è lo stesso lavoro che farla, quindi f⁻¹(4) è quello che restituisce f quando riceve 4, e nessuna regola può non avere un'inversa.",
    but: "L'inversa fa la domanda opposta: quale ingresso ha prodotto questa uscita. Cioè 3x − 5 = 4 e non 3(4) − 5, e ha una risposta solo quando nessuna coppia di ingressi ha la stessa uscita, che è esattamente ciò che x² − 1 non può promettere.",
    what: "il costruttore dell'inversa, dove ogni passo si disfa in ordine inverso e solo una regola iniettiva chiude il viaggio di andata e ritorno",
    world: "Quale ingresso ha prodotto questa uscita è la domanda che fa davvero ogni decodificatore, ogni conversione di unità e ogni controllo di password. Ha una risposta solo quando niente è stato buttato via all'uscita.",
  },
  "constant-is-decoration": {
    you: "Un termine costante è decorazione: la funzione è la parte della regola che contiene la x.",
    but: "Ogni uscita lo sente. Togliere 4 abbassa tutta la curva di quattro, e aggiungere 1 solleva una curva dall'origine così che ingressi opposti smettono di dare risposte opposte. Una costante non cambia niente della forma e cambia tutto di dove si trova.",
    what: "la leva k, dove una costante da sola fa scorrere ogni punto della curva e lascia intatta la forma",
    world: "Una costante è il livello del mare in una misura di altitudine e lo zero di un termometro. Spostala e ogni numero che qualcuno riporta si muove con lei, mentre la forma della curva non cambia affatto.",
  },
  "two-functions-not-one": {
    you: "Una regola a tratti sono due funzioni scritte insieme, quindi ogni pezzo si può leggere da solo.",
    but: "È una funzione sola, e sono le condizioni a renderla una: ogni ingresso ne soddisfa esattamente una, quindi in x = 5 solo 3x − 4 ha qualcosa da dire. Nella giuntura la continuità è un'affermazione sui due pezzi che si incontrano, che nessuno dei due pezzi può decidere da solo.",
    what: "la giuntura, dove il limite da sinistra, il limite da destra e il valore nell'attaccatura si confrontano",
    world: "Gli scaglioni delle tasse, le fasce delle tariffe postali e le tariffe di spedizione sono tutti una sola funzione scritta a pezzi, e sono le condizioni a renderla una. Ogni ingresso ne soddisfa esattamente una, ed è questo il punto.",
  },
  "approach-is-arrival": {
    you: "Un valore a cui la curva si accosta è un valore che la funzione assume.",
    but: "Avvicinarsi non è arrivare. (x²−9)/(x−3) si avvicina a 6 quando x si avvicina a 3, mentre in 3 stesso l'aritmetica dà 0/0 e non riporta niente, e 2ˣ si riduce verso 0 senza mai arrivarci, quindi 2ˣ−4 non è mai davvero uguale a −4.",
    what: "la metà della slide sulle proprietà dedicata agli asintoti, dove la curva si avvicina a un'altezza che non le è mai permesso raggiungere",
    world: "Un freno a disco si avvicina all'arresto e il modello non ha niente da dire proprio nell'arresto, dove l'aritmetica riporta zero su zero. Avvicinarsi a un valore non è raggiungerlo.",
  },
  "even-needs-both-symmetries": {
    you: "Una curva conta come pari solo se è simmetrica in tutti i sensi insieme, quindi un test fallito la rende né l'una né l'altra.",
    but: "Pari e dispari sono due test separati, non due metà di uno. Pari chiede se f(−x) = f(x), e x² lo passa: sia 3 sia −3 restituiscono 9. Fallire il test del dispari è proprio come appare l'essere pari, quindi a parte la funzione nulla niente può valere entrambi.",
    what: "il giro dello specchio, dove f(−3) e f(3) si calcolano fianco a fianco",
    world: "La maggior parte delle curve del mondo non supera nessuno dei due, e questo è un risultato, non una lacuna nel ragionamento.",
  },
  "inverse-flips-the-sign": {
    you: "Un'inversa è la stessa regola con i segni girati, quindi f⁻¹ di un numero è l'opposto di quello che restituisce f.",
    but: "Un'inversa disfa i passi in ordine inverso e non cambia segno a niente. f moltiplica per 3 e poi toglie 5, quindi f⁻¹ rimette il 5 e poi divide per 3: (4 + 5)/3 = 3. Falla girare in avanti per controllare, 3·3 − 5 = 4, cosa che una risposta negativa non fa mai.",
    what: "il costruttore dell'inversa, dove i passi si tolgono in ordine inverso",
    world: "Prima il cappotto e poi il maglione. L'ordine conta molto più di quanto potrebbe mai contare un segno.",
  },
  "the-owning-piece-settles-it": {
    you: "Il pezzo che POSSIEDE la giuntura decide lì la continuità: se f(2) viene dalla regola x² e la regola x² arriva a 4, la funzione è continua in 2.",
    but: "La continuità in un punto ha bisogno che tre numeri coincidano, e il pezzo che contiene il punto ne fornisce solo due. Il terzo è l'arrivo dall'ALTRO lato, che qui è la regola x + 3 diretta a 5. Il grafico arriva a 5 da sinistra e il punto stesso sta a 4, quindi salta di uno in x = 2 per quanto ordinato sia il pezzo di destra. Una giuntura si controlla da entrambi i lati o non è controllata.",
    what: "la slide della giuntura, dove le due regole si percorrono verso x = 2 da ciascun lato e la distanza tra i due arrivi è tutto il test",
    world: "Quella distanza è il punto in cui una tariffa salta di un euro proprio sul confine, ed è il motivo per cui a lamentarsi sono le persone sul confine.",
  },
  "a-failed-inverse-cannot-be-repaired": {
    you: "Una regola o ha un'inversa o non ce l'ha, quindi quando fallisce non c'è niente da fare.",
    but: "Di solito il fallimento ha una causa che si può togliere. x² − 1 non è invertibile per un solo motivo: 3 e −3 arrivano alla stessa uscita, quindi un'inversa a cui si chiede l'ingresso dietro 8 dovrebbe due risposte. Restringi il dominio a x ≥ 0 e uno di ogni coppia sparisce, con la regola intatta, e l'inversa è √(x + 1). È questa riparazione il motivo per cui √ indica la radice positiva e arcsin risponde solo tra −π/2 e π/2.",
    what: "la slide dell'inversa, dove premi una y su x² − 1 e vedi tornare due x, che è ciò che deve sparire perché un'inversa possa esistere",
    world: "Ogni tasto della radice quadrata e ogni arcsin sulla tua calcolatrice è questa riparazione, già fatta: il dominio è stato tagliato perché la risposta potesse essere un numero solo. Tratta il fallimento come definitivo e perdi uno strumento che era a una restrizione dal funzionare.",
  },
  "one-direction-proves-an-inverse": {
    you: "Se una delle due catene torna a x, è questo che vuol dire inversa e non resta niente da controllare.",
    but: "Un'inversa deve disfare la regola in entrambi i versi. √9 e poi al quadrato fa 9, quindi prima g e poi f torna. Prima f e poi g no: −3 al quadrato fa 9 e √9 fa 3, non −3. La radice quadrata non può recuperare un segno che il quadrato ha buttato via, ed è la seconda catena a cogliere gli ingressi che la regola diretta ha fuso.",
    what: "il costruttore dell'inversa, dove ogni passo si disfa in ordine inverso e solo una regola iniettiva chiude il viaggio di andata e ritorno",
    world: "Una chiave che apre la serratura ma non la richiude non fa coppia. Prova un solo verso e ottieni un tasto annulla che ripristina quasi tutto il documento.",
  },
  "opposite-looking-rules-are-inverses": {
    you: "Il quadrato e la radice quadrata sono opposti, quindi uno disfa l'altro e non serve nessuna prova.",
    but: "I nomi non sono una dimostrazione, e la prova costa un numero. −3 al quadrato fa 9, e √9 fa 3: la catena non è tornata al punto di partenza. Il quadrato ha mandato 3 e −3 nello stesso posto e niente a valle può più distinguerli. Solo quando il quadrato è ristretto a x ≥ 0 i due sono davvero l'uno l'inverso dell'altro.",
    what: "il costruttore dell'inversa, dove ogni passo si disfa in ordine inverso e solo una regola iniettiva chiude il viaggio di andata e ritorno",
    world: "Cifrare e poi decifrare deve restituire il messaggio per ogni messaggio, non per quello comodo. Una coppia provata in un solo verso, su un solo esempio, non è stata provata.",
  },
}
