// ── Beliefs taken apart in chapter 16, in Italian ────────────────────────
// Keyed by the same ids as beliefs/b16.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "rate-times-term": {
    you: "Una crescita del 10% all'anno per tre anni fa il 30% in totale, perché ogni anno lavora sulla somma da cui sono partito.",
    but: "Ogni anno moltiplica ciò che c'è sul conto in quel momento, quindi gli anni si accumulano in una potenza invece che in un prodotto con il loro numero. Tre anni al 10% fanno 1,1³, cioè il 33,1%, e la differenza si allarga ogni anno in cui il denaro resta lì.",
    what: "la slide dell'interesse composto, dove la curva si disegna contro la retta di tasso per durata e la distanza tra le due si misura in tempo reale",
    world: "In trent'anni quella differenza tra sommare e capitalizzare è la maggior parte di una pensione.",
  },
  "rate-applied-once": {
    you: "Un'applicazione del tasso decide tutto, qualunque sia il numero di anni che nomina la domanda.",
    but: "La durata è ciò che dice quante volte agisce il fattore. Due anni al 5% pagano interessi due volte, e una commissione annua si addebita in ciascuno dei suoi trent'anni, quindi un'applicazione sola risponde in silenzio a una domanda su un periodo solo che nessuno ha fatto.",
    what: "la tabella anno per anno, dove lo stesso tasso si applica di nuovo per ogni singolo anno della durata",
    world: "È per questo che una commissione annua dell'uno per cento si prende in silenzio circa un quarto di un investimento a lungo termine.",
  },
  "returns-subtract": {
    you: "Le variazioni percentuali si combinano sommandole e sottraendole, quindi un guadagno del 50% e una perdita del 50% lasciano il denaro dov'era.",
    but: "Ogni variazione moltiplica ciò che c'è in quel momento, e la seconda agisce su una somma diversa dalla prima. 1,5 × 0,5 = 0,75, quindi la perdita cade sul capitale ingrandito e un quarto del denaro se n'è andato.",
    what: "il pannello di capitalizzazione e attualizzazione, dove un fattore aggiunge più andando avanti di quanto toglie tornando indietro, perché ogni mossa agisce su una somma diversa",
    world: "Su del cinquanta e giù del cinquanta ti lascia sotto di un quarto, ed è per questo che il rendimento medio di un fondo non è ciò che hanno ottenuto i suoi investitori.",
  },
  "schedule-does-not-matter": {
    you: "Il tasso è il tasso, quindi quando gli interessi vengono davvero accreditati non può cambiare quanto fa un anno.",
    but: "Gli interessi accreditati prima cominciano a rendere prima. Lo stesso 5% aggiunge 100 € in due anni finché l'accordo resta semplice e 102,50 € una volta accreditato ogni anno, e il 5% al mese si capitalizza al 79,6% in un anno invece del 60% della pubblicità.",
    what: "il tasso della carta di credito, dove un 5% mensile si trasforma in quanto costa davvero un anno",
    world: "Gli interessi accreditati prima cominciano a rendere prima, quindi lo stesso tasso dichiarato paga due somme diverse. È tutto il motivo per cui i finanziatori devono pubblicare un tasso annuo equivalente accanto a quello pubblicizzato.",
  },
  "money-earns-from-arrival": {
    you: "Il denaro guadagna un periodo intero di interessi dal momento in cui arriva, quindi un deposito fatto oggi ha già un anno sopra.",
    but: "Gli interessi si pagano per il tempo passato, e non ne è passato ancora. L'ultimo di tre depositi da 200 € vale ancora esattamente 200 € nel momento della valutazione, mentre il primo, con due anni alle spalle, è arrivato a 220,50 €. Dare comunque un periodo al nuovo arrivato accredita al conto un anno che il calendario non ha mai fornito.",
    what: "la slide del costo dell'attesa, dove ogni euro conta esattamente per il numero di mesi che è stato sul conto",
    world: "L'ultimo versamento in un piano di risparmio non ha guadagnato niente, ed è per questo che il totale non è mai la semplice somma per un fattore di crescita.",
  },
  "factor-direction-does-not-matter": {
    you: "Far crescere il denaro e attualizzarlo sono la stessa mossa, quindi in che verso va il fattore non fa differenza.",
    but: "Una moltiplica per (1+r)ᵗ e l'altra divide, quindi le due risposte cadono da parti opposte della somma di partenza, e quale grandezza sta sopra decide quale delle due si sta misurando. Un valore attuale guarda indietro a oggi, e moltiplicare manda invece la promessa più lontano.",
    what: "la sfida dell'attualizzazione, dove l'opzione che moltiplica invece di dividere è indicata come l'errore più comune della materia",
    world: "Ogni valutazione di un'azienda, di un'obbligazione o di un leasing dipende dal prendere bene quel verso.",
  },
  "rule-of-72-multiplies": {
    you: "La regola del 72 si combina direttamente con il tasso, quindi l'8% dà circa 8 anni, oppure 72 e 8 si moltiplicano.",
    but: "Divide: 72/8 fa 9 anni. La divisione è ciò che la rende una regola, perché il tempo di raddoppio deve scendere quando il tasso sale, e solo il quoziente lo fa.",
    what: "lo scorrimento del tasso, dove si guarda il tempo di raddoppio scendere mentre il tasso sale",
    world: "Al nove per cento il tuo denaro raddoppia in otto anni, e puoi verificarlo sul retro di uno scontrino.",
  },
  "risk-adds-like-money": {
    you: "Dividere una posizione tra due titoli decide da solo l'oscillazione, quindi che cosa si fanno a vicenda i due titoli non c'entra.",
    but: "C'entra del tutto. Indipendenti, metà in ciascuno dà √(0,1²+0,1²) ≈ 14,1%, e quella discesa dal 20 è tutta la diversificazione. Se si muovono esattamente insieme, la stessa divisione oscilla comunque del 20% pieno, perché due titoli che salgono e scendono insieme sono un solo titolo con due nomi.",
    what: "la slide della diversificazione, dove due fondi si mettono affiancati e si guardano le oscillazioni compensarsi in parte",
    world: "Il rischio si somma in quadrati quando due posizioni si muovono indipendentemente, quindi due oscillazioni del venti per cento si combinano in circa quattordici. Quella differenza è la diversificazione, ed è l'unico pranzo gratis che qualcuno abbia mai trovato in finanza.",
  },
  "compounding-splits-the-rate": {
    you: "La capitalizzazione spezza il tasso in pezzi più piccoli, quindi deve fare meno che addebitarlo tutto in una volta.",
    but: "Non si spezza niente: lo stesso tasso si applica a una somma più grande a ogni periodo, perché anche gli interessi già pagati rendono. 1.000 € al 10% semplice aggiungono 100 € all'anno e arrivano a 1.300 € in tre anni, mentre in regime composto arrivano a 1.331 €. La differenza si allarga soltanto col tempo e non va mai nell'altro verso.",
    what: "la slide dell'interesse composto, dove la curva si disegna contro la retta di tasso per durata e la distanza tra le due si misura in tempo reale",
    world: "Più spesso è sempre di più, ed è esattamente per questo che le carte di credito capitalizzano ogni mese.",
  },
  "discounting-confused-with-indexing": {
    you: "Spostare denaro nel tempo è un'operazione sola, quindi riportare indietro una somma futura e aggiornare un prezzo passato sono lo stesso lavoro.",
    but: "Il valore attuale divide una somma futura per il rendimento che avrebbe potuto guadagnare nel frattempo: 1.400 € tra cinque anni al 7% valgono oggi circa 1.000 €. Riportare un prezzo del 1990 in denaro di oggi va nell'altro verso e moltiplica per l'inflazione. Una divide per un fattore di crescita, l'altra moltiplica per uno.",
    what: "il pannello di capitalizzazione e attualizzazione, dove un fattore aggiunge più andando avanti di quanto toglie tornando indietro, perché ogni mossa agisce su una somma diversa",
    world: "Una riguarda ciò che il denaro avrebbe potuto guadagnare nel frattempo, l'altra ciò che hanno fatto i prezzi da allora. Scambiale e una valutazione di progetto approva il progetto sbagliato con ogni numero giusto.",
  },
  "deposits-are-the-balance": {
    you: "I depositi sono il conto, quindi sommarli dà il suo valore.",
    but: "Ogni deposito rende dal momento in cui arriva. I primi 200 € hanno avuto due anni e valgono 200 × 1,05² = 220,50, i secondi ne hanno avuto uno e valgono 210, e i terzi sono appena arrivati a 200. Il totale è 630,50, e i 30,50 oltre i 600 versati sono gli interessi che i depositi precedenti hanno guadagnato aspettando.",
    what: "la slide del costo dell'attesa, dove ogni euro conta esattamente per il numero di mesi che è stato sul conto",
    world: "Ogni deposito comincia a rendere nel momento in cui arriva, quindi alla fine i primi valgono più del loro valore nominale. Sommare i depositi è l'unico numero sicuramente troppo piccolo.",
  },
  "more-often-means-without-limit": {
    you: "Capitalizzare più spesso rende di più, quindi capitalizzare in modo continuo cresce senza limite.",
    but: "Ogni divisione in più aggiunge meno di quella prima. Al 100% all'anno, la capitalizzazione annua dà 2, quella mensile 2,613, quella giornaliera 2,715, e la successione si chiude su e = 2,71828 invece di scappare. Quel tetto è P·e^r, che è esattamente ciò che vuol dire capitalizzazione continua.",
    what: "la slide dell'interesse composto, dove si alza la frequenza di capitalizzazione e si guarda il totale avvicinarsi a un tetto",
    world: "Il tetto a cui arriva è e, ed è da lì che viene quel numero e per questo che compare in tutto ciò che cresce in modo continuo.",
  },
  "the-loss-is-the-whole-story": {
    you: "Un guadagno del 50% e una perdita del 50% lasciano il denaro sotto del 50%, perché la perdita è la mossa che conta.",
    but: "Ogni mossa agisce su ciò che c'è in quel momento. 100 cresce a 150, e si toglie metà di 150, il che lascia 75: sotto di un quarto, non di metà. Le due percentuali non si possono sommare perché la seconda si misura rispetto a una somma più grande della prima.",
    what: "la slide della volatilità, dove due percorsi con lo stesso rendimento medio finiscono in posti diversi",
    world: "Ogni mossa agisce su ciò che c'è in quel momento, quindi un rialzo e un ribasso uguali non si annullano mai, in qualunque ordine arrivino. Il risultato è sempre una perdita, ed è ciò che la volatilità costa in silenzio.",
  },
}
