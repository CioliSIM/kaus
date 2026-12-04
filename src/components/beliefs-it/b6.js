// ── Beliefs taken apart in chapter 6, in Italian ─────────────────────────
// Keyed by the same ids as beliefs/b6.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "counts-terms-not-gaps": {
    you: "Contare i termini e contare i passi tra loro è la stessa cosa.",
    but: "Differiscono di uno, sempre. a₁ è già al suo posto prima di fare un solo passo, quindi n termini hanno n − 1 intervalli tra loro, e ogni forma chiusa applica il passo una volta per intervallo e non una volta per termine.",
    what: "le due regole costruite fianco a fianco, dove si mostra che per andare da a₁ ad aₙ si attraversano n − 1 intervalli",
    world: "Dieci pannelli di recinzione hanno bisogno di undici pali, e ogni forma chiusa di questo capitolo è costruita su quell'unico errore di uno.",
  },
  "first-term-not-counted": {
    you: "Il primo termine è il punto da cui parte la successione, quindi non è tra le cose da contare o da sommare.",
    but: "a₁ è un termine come gli altri e appartiene a ogni totale. Lasciato fuori, una somma viene esattamente a₁ in meno, e un termine si legge come la strada percorsa invece che come il punto in cui sei arrivato.",
    what: "la slide sulle somme, dove entrambe le forme chiuse si costruiscono con a₁ come primo degli n termini",
    world: "Lascialo fuori da un piano di rimborso e il prestito viene esattamente una rata in meno e non si chiude mai.",
  },
  "endless-means-unbounded": {
    you: "Tutto ciò che va avanti per sempre scappa via, quindi alla fine non c'è nessun numero finito ad aspettare.",
    but: "Quanti termini ci sono non decide niente; quanto in fretta si rimpiccioliscono decide tutto. In 8+4+2+1+… quello che resta ancora da aggiungere si dimezza a ogni passo, quindi il totale parziale non supera mai 16 per quanto a lungo vada avanti.",
    what: "la slide sulle serie infinite, dove una somma senza fine arriva esattamente a 2 e il criterio con p dice quanto in fretta devono calare i termini",
    world: "Quanti termini ci sono non decide niente. Quanto in fretta si rimpiccioliscono decide tutto, ed è per questo che una palla che rimbalza riesce a fare infiniti rimbalzi in un numero finito di secondi.",
  },
  "verdict-read-off-the-visible-run": {
    you: "Il punto a cui è arrivata una sequenza nei termini che vedo è quanto fa.",
    but: "Quei valori sono solo l'inizio di una successione che continua, quindi la risposta la decide ciò che resta e non ciò che è già arrivato. 8+4+2 è arrivato a 14 con esattamente 2 ancora da venire.",
    what: "la slide sui limiti, dove il verdetto si legge dalla distanza che resta invece che dai termini già sullo schermo",
    world: "L'inizio di una successione non è il suo verdetto, perché la risposta la decide ciò che deve ancora venire. Ogni previsione che ha prolungato la sequenza visibile lo ha imparato a caro prezzo.",
  },
  "difference-read-as-ratio": {
    you: "Una successione la guida un numero solo, quindi una differenza 0 è una ragione 0.",
    but: "Aggiungere 0 lascia un termine esattamente dov'era, mentre moltiplicare per 0 lo distrugge. Una sequenza costante di 4 ha d=0 e r=1, e questi sono i numeri neutri di due operazioni diverse, quindi nessuno dei due può sostituire l'altro. La sequenza piatta è davvero geometrica, e la sua ragione è 1.",
    what: "le due regole fianco a fianco, dove un passo sommato e un passo moltiplicato si applicano sugli stessi n − 1 intervalli",
    world: "Un aumento di stipendio di 50 euro e uno del 5 per cento vogliono dire la stessa cosa per una persona nella stanza e niente di simile per tutte le altre.",
  },
  "equal-shares-per-step": {
    you: "La crescita tra due termini si divide in quantità uguali, una per ogni passo.",
    but: "Vale solo per una successione costruita sommando, e solo finché la differenza si ripete davvero. Un fattore 8 distribuito su tre passi è la radice cubica di 8 e non un terzo di 8, perché ogni passo moltiplica quello che ha lasciato il precedente.",
    what: "le due regole fianco a fianco, dove un passo sommato e un passo moltiplicato si applicano sugli stessi n − 1 intervalli",
    world: "Parti uguali per passo è ciò che fa la somma. La crescita che moltiplica si distribuisce invece come una radice, ed è per questo che triplicare in tre anni non è affatto un cento per cento all'anno.",
  },
  "constant-sequence-is-not-arithmetic": {
    you: "Una successione che non cambia mai non è davvero aritmetica, perché non si aggiunge niente.",
    but: "Zero è una differenza come le altre, e aggiungerlo a ogni passo è proprio ciò che rende costante la successione. Escludere d=0 escluderebbe anche l'unico caso su cui ogni regola aritmetica deve continuare a funzionare, che è la prova che la regola è stata enunciata bene.",
    what: "le due regole costruite fianco a fianco, dove si mostra che per andare da a₁ ad aₙ si attraversano n − 1 intervalli",
    world: "Una linea piatta è la successione aritmetica che conta di più nella pratica: la dose costante, la rata fissa, il livello che tiene. Escluderla escluderebbe gran parte degli usi delle successioni.",
  },
  "gauss-sum-off-by-a-pair": {
    you: "Da 1 a 10 si accoppia in 45, o in 65, a seconda di come si abbinano gli estremi.",
    but: "Cinque coppie che sommano a 11 danno 55. Quarantacinque è lo stesso trucco fermato a 9, e il controllo è immediato: il termine medio è 5,5 e ce ne sono dieci.",
    what: "la slide sulle somme, dove entrambe le forme chiuse si costruiscono con a₁ come primo degli n termini",
    world: "Accoppia gli estremi e una somma di un milione di termini diventa una moltiplicazione. Il controllo prende un secondo: il termine medio, per quanti sono, e nient'altro.",
  },
  "first-term-counted-twice": {
    you: "La somma dei primi n termini è a₁ più la forma chiusa, dato che la formula conta da a₁ in poi.",
    but: "La forma chiusa contiene già a₁: a₁(rⁿ − 1)/(r − 1) conta n termini con il primo dentro. Per 2, 6, 18, 54, 162 fa 242, e aggiungere di nuovo il 2 dà 244, un termine in più di quanto chiedeva la domanda. Conta i numeri che hai davvero sommato: cinque termini, cinque numeri.",
    what: "la slide sulle somme, dove entrambe le forme chiuse si costruiscono con a₁ come primo degli n termini",
    world: "L'errore sopravvive a ogni rilettura, perché ogni riga dei conti è giusta.",
  },
  "radius-is-always-one": {
    you: "Una serie di potenze converge per |x| < 1, perché è quello il raggio delle serie di potenze.",
    but: "Il raggio è quello che restituisce il criterio del rapporto, e può essere qualunque cosa da 0 all'infinito. Per ∑xⁿ/n! il rapporto è |x|/(n+1), che va a 0 per ogni x, quindi non c'è nessun confine da trovare. L'1 appartiene a ∑xⁿ e a nient'altro di diritto.",
    what: "il punto cieco del criterio del rapporto, dove due serie con lo stesso L vanno in direzioni opposte",
    world: "Per la serie dietro l'esponenziale il raggio è infinito, ed è per questo che la calcolatrice accetta qualunque ingresso e risponde subito. Il raggio è quello che restituisce il criterio, non una costante.",
  },
  "shrinking-terms-guarantee-a-sum": {
    you: "I termini vanno a zero, quindi il totale deve fermarsi su un numero.",
    but: "Termini che vanno a zero impediscono solo che un termine da solo rovini la somma. Non dicono niente sul fatto che il mucchio smetta di crescere. 1 + 1/2 + 1/3 + 1/4 + … ha termini che vanno a zero e supera comunque ogni numero che nomini, perché si rimpiccioliscono più lentamente di quanto cresca il loro numero, mentre ∑ 1/n² ha termini che vanno a zero e si ferma. Stesso sintomo, esito opposto.",
    what: "il punto cieco del criterio del rapporto, dove due serie con lo stesso L vanno in direzioni opposte",
    world: "Fette sempre più sottili possono comunque sommare a qualunque cosa, ed è per questo che nessun ingegnere accetta una serie senza aver controllato se converge.",
  },
  "geometric-sum-forgets-the-one-minus": {
    you: "Una serie geometrica infinita somma a 1/r.",
    but: "Somma a a₁/(1 − r), e l'1 − r misura quanto della distanza lascia ancora ogni termine. Con r = 1/3 il denominatore è 2/3 e il totale è 3/2, non 3. Anche la forma deve passare un controllo: quando r si avvicina a 1 la somma deve esplodere, cosa che 1/(1 − r) fa e 1/r no.",
    what: "la slide sulle serie infinite, dove una somma senza fine arriva esattamente a 2 e il criterio con p dice quanto in fretta devono calare i termini",
    world: "È il moltiplicatore in economia, la dose totale di un farmaco ripetuto, e il motivo per cui due specchi uno di fronte all'altro non vanno avanti per sempre.",
  },
  "series-shape-recalled-not-built": {
    you: "Una serie comincia con la forma che ricordo per quella funzione.",
    but: "Ogni coefficiente si calcola invece di ricordarlo: cₙ = f⁽ⁿ⁾(0)/n!. Ogni derivata di eˣ in 0 vale 1, quindi l'inizio è 1, x, x²/2, e il termine in x non si può saltare. Una serie che comincia con 1 + x² appartiene a una funzione la cui derivata prima in 0 è zero, e quella di eˣ è 1.",
    what: "la slide in cui la serie si costruisce termine per termine dalle derivate in 0",
    world: "Ogni coefficiente si calcola dalle derivate in un solo punto, non si ricorda mai. È questa la parte sorprendente: ciò che una funzione fa vicino a un posto basta per ricostruirla ovunque.",
  },
  "factorial-loses-to-the-power": {
    you: "Qualcosa con xⁿ dentro può sopravvivere solo per x piccole, quindi la risposta sicura è x = 0 e nient'altro.",
    but: "Il fattoriale sotto cresce più di qualunque potenza sopra. Un termine diviso il successivo fa |x|/(n+1), che scende a 0 per OGNI x per quanto grande, quindi questa converge ovunque. È esattamente la differenza tra eˣ e ∑xⁿ, il cui raggio è davvero 1.",
    what: "il criterio del rapporto, dove il limite di un termine diviso il successivo decide il raggio",
    world: "È per questo che la serie dell'esponenziale converge ovunque, e che la tua calcolatrice risponde qualunque cosa tu scriva.",
  },
  "sum-formula-fits-every-series": {
    you: "Una serie geometrica ha una formula, quindi a₁/(1 − r) risponde a qualunque ce ne sia davanti.",
    but: "La formula riporta un numero solo mentre i termini si rimpiccioliscono, che è ciò che dice |r| < 1. Metti r = 2 per 2 + 4 + 8 + 16 + … e restituisce 2/(1 − 2) = −2: una somma di numeri positivi che viene negativa. Non è un quasi-errore, è la formula che segnala di essere stata usata fuori dal suo campo. Controlla |r| prima di prenderla.",
    what: "la slide sulle serie infinite, dove una somma senza fine arriva esattamente a 2 e il criterio con p dice quanto in fretta devono calare i termini",
    world: "Una formula usata fuori dal suo campo non protesta, risponde. Quella risposta poi viaggia, in un foglio di calcolo, in una relazione, in una decisione, e niente, strada facendo, chiederà se i termini si stavano rimpicciolendo.",
  },
  "recursion-only-one-step-deep": {
    you: "Una regola ricorsiva nomina i due termini di cui ha bisogno, quindi sono quei due da trovare e nient'altro.",
    but: "Anche quei due devono venire da qualche parte. a₄₉ ha bisogno di a₄₈ e a₄₇, che hanno bisogno di a₄₆, e la catena si ferma solo ai termini dati direttamente. Ne vanno costruiti quarantotto per arrivare al quarantanovesimo. È il prezzo di una definizione ricorsiva, ed è per questo che una forma chiusa, che porta n direttamente alla risposta, vale la pena di essere cercata.",
    what: "la slide in cui lo stesso termine si chiede per la strada lunga e per quella corta, e la differenza tra le due strade è il punto",
    world: "Chiedi a un programma il cinquantesimo numero di Fibonacci in modo ricorsivo e si mette a costruire tutti i quarantanove sotto. Quel percorso è ciò da cui ti libera una forma chiusa, ed è il motivo per cui qualcuno si prende la briga di cercarne una.",
  },
  "recursive-rule-read-as-a-formula": {
    you: "Una regola con n dentro è una formula, quindi mettere 50 al posto di n restituisce il cinquantesimo termine.",
    but: "Una formula è scritta in funzione di n; questa è scritta in funzione dei suoi termini precedenti. aₙ = aₙ₋₁ + aₙ₋₂ non contiene niente che tu possa calcolare finché non conosci i due prima, e quei due sono nella stessa situazione. La catena va percorsa a partire dai termini dati, che è esattamente il lavoro che toglie una forma chiusa.",
    what: "la slide in cui lo stesso termine si chiede per la strada lunga e per quella corta, e la differenza tra le due strade è il punto",
    world: "Gli interessi su un saldo, una popolazione l'anno prossimo, la rata che resta su un prestito: sono tutti scritti in funzione di dove sei già. Leggine uno come formula in n e ottieni subito un numero, e non è quello che volevi.",
  },
}
