// ── Beliefs taken apart in chapter 15, in Italian ────────────────────────
// Keyed by the same ids as beliefs/b15.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "one-test-fits-every-divisor": {
    you: "Un test di divisibilità è un trucco generale: somma le cifre, o guarda la fine, e la stessa mossa risolve qualunque domanda sui fattori arrivi.",
    but: "Ogni regola viene da quanto vale 10 modulo il suo divisore. Dieci lascia 1 modulo 3 e modulo 9, ed è per questo che lì funziona la somma delle cifre; lascia −1 modulo 11, quindi l'11 richiede una somma a segni alterni; lascia 0 modulo 2, 5 e 10, quindi lì conta solo la fine. Puntata su un divisore per cui non è mai stata ricavata, una regola risponde su un altro numero.",
    what: "la slide della divisibilità, dove ogni regola si ricava dal solo valore di 10 mod m",
    world: "Sappi da dove viene ciascuna e non dovrai più tirare a indovinare.",
  },
  "whole-numbers-not-primes": {
    you: "Due numeri si possono confrontare così come sono: moltiplicali, o guarda quale sta nell'altro, senza mai scomporre nessuno dei due in primi.",
    but: "Tutto ciò che una coppia condivide è portato dai suoi primi. Quindici è 3 × 5, quindi 9 condivide il suo 3 senza stare per niente in 15, e moltiplicare 4 per 6 conta due volte il 2 che portano entrambi, ed è per questo che 24 supera il 12 a cui si incontrano già.",
    what: "il campo di prova di MCD e mcm, dove 12 e 18 si leggono un primo alla volta invece che come numeri interi",
    world: "Due ingranaggi con 12 e 18 denti si ritrovano sulla stessa coppia di denti dopo 36 denti, non 216. I primi che condividono fissano quel ciclo, quindi moltiplicare i due conteggi prevede un intervallo di manutenzione sei volte troppo lungo.",
  },
  "stops-at-a-common-divisor": {
    you: "Qualunque numero che li divide entrambi è il massimo comun divisore, quindi il primo che salta fuori è la risposta.",
    but: "Comune è facile, massimo è il lavoro: 1, 2, 3 e 6 dividono tutti 12 e 18. Il massimo porta ogni primo che la coppia condivide, ciascuno con la più piccola delle sue due potenze, quindi un divisore che perde anche uno solo di quei primi condivisi è comune e niente di più.",
    what: "la lettura primo per primo del MCD, dove ogni primo condiviso si prende con il più piccolo dei suoi due esponenti",
    world: "Solo il massimo porta ogni primo che la coppia condivide a piena forza, ed è ciò che riduce una frazione in un passo solo invece che in quattro.",
  },
  "gcd-and-lcm-swapped": {
    you: "Massimo comun divisore e minimo comune multiplo sono due nomi per il numero che due numeri hanno in comune, quindi una lettura qualsiasi risponde a entrambe le domande.",
    but: "Sono letture opposte della stessa lista di primi. Il MCD prende la potenza minore di ogni primo condiviso, quindi cade al numero più piccolo o sotto; il mcm prende la potenza maggiore, quindi cade al numero più grande o sopra. Per 12 e 18 sono 6 e 36, e una risposta che sta dalla parte sbagliata di entrambi i numeri è il segnale.",
    what: "il campo di prova dove gli stessi esponenti danno il MCD con il minimo e il mcm con il massimo",
    world: "Ingranaggi che si ritrovano e due orari che coincidono sono l'altro tipo, e quello cade sempre ai due numeri o sopra, mai sotto.",
  },
  "everything-reduces-by-the-modulus": {
    you: "Lavorare modulo 7 vuol dire sostituire ogni numero in vista con il suo resto nella divisione per 7, esponente compreso, e leggere ciò che resta.",
    but: "La base si può ridurre quante volte vuoi, perché il suo resto porta tutto ciò che l'aritmetica può vedere di lei: modulo 5, 7³ diventa 2³, che deve ancora essere elevato al cubo prima di arrivare a 3. L'esponente non si può trattare così. Conta moltiplicazioni, e quelle si ripetono su un giro di lunghezza p − 1, quindi modulo 7 il giro è 6 e un esponente enorme si prende modulo 6, mai modulo 7.",
    what: "la slide di Fermat, dove un esponente enorme si misura contro la lunghezza del ciclo invece che contro il modulo",
    world: "L'esponente no, perché conta moltiplicazioni, e ridurlo fa crollare una chiave crittografica in qualcosa senza senso.",
  },
  "powers-come-back-to-one": {
    you: "Il teorema di Fermat dice che le potenze tornano a 1, quindi una potenza grande è 1 e l'esponente smette di contare.",
    but: "Tornano a 1 solo ai multipli interi del giro, e modulo 7 quel giro è lungo sei. Cento è quattro oltre un multiplo di sei, quindi 3¹⁰⁰ sta esattamente dove sta 3⁴, cioè a 4. Cadere su 1 è un caso su sei, non la regola.",
    what: "il ciclo delle potenze modulo 7, percorso fino al punto in cui torna a 1 e poi oltre",
    world: "Trovare in che punto del giro sei è l'unico passo che trasforma una potenza astronomicamente grande in una risposta di una riga.",
  },
  "prime-is-a-search-that-comes-up-empty": {
    you: "Primo è il verdetto che un numero riceve quando la caccia a un divisore non trova niente, quindi 1 si qualifica e la caccia deve arrivare fino al numero stesso.",
    but: "Nessuna delle due metà si decide cercando. Primo vuol dire esattamente due divisori e 1 ne ha uno solo, ed è per questo che il teorema di fattorizzazione unica dice ‘maggiore di 1’. E un composto si divide in due fattori che non possono superare entrambi la radice quadrata, quindi una volta che i primi passano √n non c'è più posto dove un fattore possa nascondersi: dopo il 7, il primo multiplo non cancellato di 11 è già 121.",
    what: "il crivello, dove 1 si cancella prima di cominciare a contare e la cancellazione si ferma a √N",
    world: "Primo vuol dire esattamente due divisori, che è una definizione e non una caccia fallita, e la caccia stessa si ferma alla radice quadrata. Una metà mantiene unica la scomposizione, l'altra rende i test di primalità abbastanza veloci da proteggere internet.",
  },
  "mod-returns-the-divisor": {
    you: "n mod m riguarda m, quindi la risposta è m o qualcosa di vicino.",
    but: "È il resto che rimane dopo aver tolto tanti m interi quanti ne stanno, quindi è sempre strettamente più piccolo di m. Quindici contiene tre quattro con tre di avanzo, e una risposta 4 vorrebbe dire che ci sta ancora un altro quattro.",
    what: "la slide della divisibilità, dove ogni regola si ricava dal solo valore di 10 mod m",
    world: "Quella sola garanzia è ciò che fa funzionare una tabella hash.",
  },
  "digit-sum-rule-read-backwards": {
    you: "Se le cifre sommano a un multiplo di 9 il numero è divisibile per 9 e non per 3.",
    but: "Nove è un multiplo di tre, quindi qualunque cosa divisibile per 9 è divisibile anche per 3. Le cifre di 342 sommano a 9, il che decide entrambe le cose insieme, e le due regole sono la stessa regola letta a due intensità invece che due verdetti rivali.",
    what: "la slide della divisibilità, dove ogni regola si ricava dal solo valore di 10 mod m",
    world: "La divisibilità scende sempre lungo i fattori, ed è ciò che rende utile controllare la somma delle cifre.",
  },
  "prime-exponents-guessed": {
    you: "Una volta trovati i primi giusti, gli esponenti si possono disporre a piacere.",
    but: "Ogni esponente conta quante volte quel primo divide davvero il numero, e il prodotto deve tornare all'originale. 2×3²×5 fa 90 e 2×3×5² fa 150, quindi solo 2²×3×5 restituisce 60, e rimoltiplicare la risposta è la verifica gratuita.",
    what: "la lettura primo per primo del MCD, dove ogni primo condiviso si prende con il più piccolo dei suoi due esponenti",
    world: "C'è esattamente una risposta giusta, ed è la fattorizzazione unica che fa il suo lavoro.",
  },
  "divisor-count-counts-primes": {
    you: "Il numero dei divisori è il numero dei primi nella scomposizione, o dei fattori scritti.",
    but: "Ogni divisore è una scelta di quanto prendere di ogni primo, compreso niente. 72 è 2³×3², quindi le scelte sono quattro per il 2 e tre per il 3, il che dà 4×3 = 12 divisori, ed è per questo che gli esponenti prendono un +1 prima di moltiplicarsi.",
    what: "il costruttore di divisori, dove un divisore si assembla scegliendo quanti di ogni primo prendere",
    world: "È lo stesso conteggio di un menu di opzioni indipendenti, ed è per questo che gli esponenti più uno si moltiplicano tra loro.",
  },
  "remainder-assumed-zero": {
    you: "Mod riguarda la divisione, e la divisione viene esatta, quindi il resto è 0.",
    but: "Un resto 0 vuol dire che il divisore ci sta intero, e 4 non sta in 15: ci sta tre volte con 3 di avanzo, quindi 15 mod 4 = 3. Zero è una delle risposte possibili e non quella predefinita, e 3¹⁰⁰ mod 7 = 4 mostra una potenza enorme che cade ben lontano da lì.",
    what: "la slide dell'aritmetica dell'orologio, dove un numero si fa girare sul quadrante e si legge ciò che avanza",
    world: "Ogni orologio, ogni calendario e ogni ciclo di pianificazione vive dei resti che non sono zero.",
  },
  "definition-treated-as-a-convention": {
    you: "Se 1 conti come primo è una questione di convenzione.",
    but: "È una conseguenza. Ogni numero ha esattamente una scomposizione in primi, e ammettere l'1 la distruggerebbe: 6 sarebbe 2 × 3, e 1 × 2 × 3, e 1 × 1 × 2 × 3, all'infinito. Un primo ha esattamente due divisori, 1 ne ha uno, ed è l'unicità su cui poggia tutta la materia a mettere lì il confine.",
    what: "il pannello del DNA primo, dove un numero si scompone nell'unica fattorizzazione che ha",
    world: "È una conseguenza, non una scelta. Ammetti l'1 e qualunque numero si potrebbe scrivere in infiniti modi, e la fattorizzazione unica, su cui poggia tutta la materia, se ne va.",
  },
  "sieve-runs-past-the-square-root": {
    you: "Setacciare fino a 100 vuol dire cancellare i multipli di ogni primo fino a 100.",
    but: "Un composto sotto 100 deve avere un fattore minore o uguale a √100 = 10, perché i suoi due fattori non possono essere entrambi più grandi. Cancellare i multipli di 2, 3, 5 e 7 è quindi tutto il lavoro, e l'11 non ha più niente da togliere perché 11 × 11 è già oltre 100. Lo stesso ragionamento è il motivo per cui la divisione di prova si ferma alla radice quadrata.",
    what: "la griglia del crivello, dove ogni primo a turno cancella i suoi multipli e i sopravvissuti sono i primi",
    world: "Quella sola osservazione riduce il lavoro da cento controlli a quattro, ed è per questo che i test di primalità sono praticabili.",
  },
  "divisor-count-is-half-the-number": {
    you: "I divisori di un numero arrivano fino alla sua metà, quindi 72 ne ha 36.",
    but: "I divisori sono radi. 72 = 2³ × 3², e un divisore è qualunque scelta di fino a tre 2 e fino a due 3, cioè 4 × 3 = 12. La metà di 72 è quanti numeri pari stanno sotto di lui, non quanti fattori ha.",
    what: "il costruttore di divisori, dove il conteggio si legge direttamente dagli esponenti della scomposizione",
    world: "I divisori sono radi, e il conteggio viene dagli esponenti e non dalla grandezza. Un numero nell'ordine dei milioni può avere una manciata di divisori, e trovarli è la parte difficile.",
  },
  "large-odd-assumed-composite": {
    you: "Un numero che non so collocare in una tabellina deve avere un fattore da qualche parte.",
    but: "La ricerca è breve e finisce. Per 17 sono 2, 3 e 4, perché una coppia di fattori richiederebbe che uno dei due stia a √17 ≈ 4,1 o sotto, e nessuno di loro divide. Questo esaurisce le possibilità, ed è ciò che rende 17 primo invece che solo poco familiare.",
    what: "la griglia del crivello, dove si guarda il 17 sopravvivere a ogni cancellazione",
    world: "Non stare in una tabellina che ricordi è un fatto su di te, non sul numero.",
  },
  "smallest-combination-is-the-smaller-number": {
    you: "La cosa più piccola che puoi costruire con due numeri è il più piccolo dei due.",
    but: "x e y percorrono tutti gli interi, negativi compresi, quindi le combinazioni arrivano sotto entrambi: 15 − 6 − 6 = 3. La più piccola positiva è sempre il MCD della coppia, e niente sotto di lui si può raggiungere.",
    what: "il campo di prova del MCD, dove i due numeri si leggono un primo alla volta",
    world: "La più piccola positiva che possono raggiungere è il massimo comun divisore, ed è quel fatto che permette di invertire una chiave.",
  },
  "euclid-algorithm-approximates": {
    you: "L'algoritmo di Euclide si avvicina al MCD, diventando più preciso man mano che i numeri si riducono.",
    but: "Non si approssima niente: il MCD è invariato a ogni singolo passo. Scrivi a = qb + r. Qualunque cosa divida a e b divide a − qb, cioè r, quindi divide anche b e r, e il ragionamento funziona altrettanto bene al contrario. Le due coppie condividono tutto l'insieme dei divisori comuni e non solo il più grande, quindi l'algoritmo è esatto dalla prima riga e si ferma semplicemente quando il resto è 0.",
    what: "la slide dell'algoritmo di Euclide, dove ogni passo mostra che i divisori comuni si conservano invece di restringersi",
    world: "Il tuo browser lo esegue per stabilire una connessione cifrata e gli serve la risposta esatta. Un MCD approssimato non è una chiave, è una stretta di mano che fallisce.",
  },
}
