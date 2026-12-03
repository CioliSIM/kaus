// ── Beliefs taken apart in chapter 22, in Italian ────────────────────────
// Keyed by the same ids as beliefs/b22.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "integral-reads-f-at-the-bounds": {
    you: "Un integrale definito è il valore della funzione stessa all'estremo superiore meno il suo valore all'estremo inferiore.",
    but: "Quelle sono due altezze, e una differenza di altezze è ancora un'altezza, non un'area. L'integrale chiede un accumulatore la cui velocità di crescita è f, ed è la differenza in ciò che quell'accumulatore ha raccolto a misurare la regione.",
    what: "la slide del teorema fondamentale, dove F si costruisce come l'area raccolta fin lì e solo dopo si legge ai due estremi",
    world: "L'integrale chiede un accumulatore, ed è per questo che un contatore dell'acqua segna litri e il rubinetto litri al secondo.",
  },
  "divides-by-the-old-exponent": {
    you: "Integrare una potenza vuol dire dividere per l'esponente che è già visibile.",
    but: "Il divisore deve essere l'esponente a cui arrivi, non quello da cui parti: derivare xⁿ⁺¹ porta n+1 davanti, e solo dividere per quello stesso n+1 lo annulla. Dividi per quello che era visibile e persino eˣ, il cui esponente è la variabile stessa, viene fatto a pezzi.",
    what: "la regola della potenza fatta al contrario, dove la divisione usa il nuovo esponente e la risposta si verifica derivandola di nuovo",
    world: "Integra un flusso cubico e dividere per il 3 che vedi invece che per il 4 a cui arrivi riporta un terzo di volume in più di quanto sia mai passato nel tubo. Ogni totale costruito così eredita il fattore, e niente a valle lo metterà in dubbio.",
  },
  "raises-the-power-and-stops": {
    you: "Integrare una potenza si fa alzando l'esponente di uno.",
    but: "Alzare da solo esagera: deriva x⁴ e torna 4x³, quattro volte l'x³ che si voleva. La divisione per il nuovo esponente serve ad annullare il fattore che la regola della potenza fa cadere davanti, quindi è metà della mossa e non un passo di pulizia.",
    what: "la regola della potenza come due mosse separate, con la verifica gratuita che coglie la divisione dimenticata",
    world: "Saltala e ogni distanza che ricavi da una velocità esce troppo grande, e di più quanto più cresce la potenza.",
  },
  "integrating-is-differentiating-again": {
    you: "Integrare è applicare un'altra volta le regole di derivazione, quindi l'esponente scende ancora davanti.",
    but: "È la stessa relazione letta dall'altro capo, non fatta una seconda volta. Derivare x³ dà 3x², quindi 3x² non può essere anche la cosa da cui viene x³: la primitiva è qualunque cosa si derivi di nuovo in x³.",
    what: "la tabella dove ogni regola è una derivata letta al contrario, e ogni riga si verifica derivando di nuovo la risposta",
    world: "Derivare e integrare si annullano a vicenda, e quel solo fatto è il motivo per cui tutta la materia sta insieme.",
  },
  "trig-antiderivative-signs-guessed": {
    you: "Integrare seno o coseno scambia i due e fa cadere un meno da qualche parte, e chi dei due lo prende è testa o croce.",
    but: "Non resta niente da indovinare, perché ogni riga è una derivata letta al contrario. Derivare sin dà +cos, quindi ∫cos dx è +sin; derivare cos dà −sin, quindi ∫sin dx è −cos. Derivare di nuovo la tua risposta decide il segno ogni volta.",
    what: "la tabella dove ogni regola è una derivata letta al contrario, e ogni riga si verifica derivando di nuovo la risposta",
    world: "Sbaglia un segno in un'oscillazione e il tuo modello è sfasato di un quarto di ciclo, che in una rete elettrica è un guasto serio.",
  },
  "reverses-the-subtraction": {
    you: "In che verso va una sottrazione non vale la pena controllarlo, perché i due ordini differiscono solo per un segno.",
    but: "Quel segno è la direzione della risposta. L'area si raccoglie da sinistra a destra, quindi è la lettura in alto meno quella in basso, e lo spazio tra due curve è quella di sopra meno quella di sotto. Inverti l'una o l'altra e la risposta torna esattamente opposta alla verità.",
    what: "i tre passi del teorema fondamentale, dove l'ultimo sottrae in un ordine fisso",
    world: "L'area si raccoglie da sinistra a destra, quindi è la lettura successiva meno quella precedente, esattamente come un estratto conto calcola ciò che è entrato.",
  },
  "exponential-treated-as-a-constant": {
    you: "eˣ è un numero fisso che moltiplica la funzione integranda, quindi si può lasciare fuori mentre il resto si integra da solo.",
    but: "Una costante esce da un integrale proprio perché non si muove quando si muove x, ed eˣ si muove più in fretta di qualunque cosa le stia accanto. Portata fuori da ∫x·eˣ dx lascerebbe eˣ·x²/2, la cui derivata per la regola del prodotto porta un eˣ·x²/2 in più che la funzione integranda non ha mai avuto.",
    what: "l'integrazione per parti, dove un prodotto si scambia con un integrale più semplice invece di essere diviso in due",
    world: "Portala fuori e hai detto all'integrale che la cosa più veloce dell'espressione sta ferma. Su una dose infusa mentre decade è proprio il termine che non si può tenere fisso, e il totale torna per un altro farmaco.",
  },
  "log-integral-starts-from-zero": {
    you: "Un integrale che torna come logaritmo comincia a contare da zero, quindi l'estremo inferiore non contribuisce niente.",
    but: "ln(1) è zero, non ln(0), ed è l'unico motivo per cui questo viene ordinato. L'area sotto 1/x da 1 a e è ln(e) − ln(1) = 1, e l'estremo inferiore sta lavorando: è dove il totale corrente è stato messo a zero.",
    what: "la slide del teorema fondamentale, dove F si costruisce come l'area raccolta fin lì e solo dopo si legge ai due estremi",
    world: "Il logaritmo di 0 non esiste proprio, ed è per questo che un integrale di uno su x non può mai partire dall'origine.",
  },
  "reads-the-integrand-as-the-answer": {
    you: "Il valore di un integrale definito è più o meno la grandezza dei numeri che contiene.",
    but: "Un integrale è un'area accumulata, non una lettura dell'espressione. Tra 1 ed e l'altezza 1/x scende da 1 a circa 0,37 su una larghezza di 1,718, e l'area che costruiscono insieme è esattamente 1, che non è né la larghezza né nessuna altezza lungo il percorso.",
    what: "i tre passi del teorema fondamentale, dove l'ultimo sottrae in un ordine fisso",
    world: "Un'altezza di circa un mezzo mantenuta per un tratto raccoglie un totale che non ha niente a che fare con il mezzo, che è la differenza tra un ritmo di dosaggio e una dose.",
  },
  "integral-hands-back-the-integrand": {
    you: "Integrare cos lascia cos, perché il segno di integrale è un'etichetta e non un'operazione.",
    but: "Una primitiva è una funzione la cui derivata è la funzione integranda, quindi deve derivarsi di nuovo in cos: sin(x) lo fa, mentre cos(x) si deriva invece in −sin(x). Quella verifica è sempre disponibile, ed è ciò che rende un integrale verificabile a mano.",
    what: "la regola della potenza fatta al contrario, dove la divisione usa il nuovo esponente e la risposta si verifica derivandola di nuovo",
    world: "Quella verifica è gratis e non ha mai mancato di cogliere l'errore.",
  },
  "the-integral-is-a-number": {
    you: "Un integrale è un numero, quindi derivarlo dà 0.",
    but: "∫₀ˣ t³ dt porta x nel suo estremo superiore, quindi è una funzione di x: l'area raccolta fin lì, che cresce man mano che x si muove. La sua velocità di crescita è l'altezza della curva sul bordo mobile, x³, e questo è il teorema fondamentale. Un integrale tra due numeri fissi si deriverebbe davvero in 0.",
    what: "la slide del teorema fondamentale, dove F si costruisce come l'area raccolta fin lì e solo dopo si legge ai due estremi",
    world: "È la lettura su un contatore dell'acqua, e la sua velocità di cambiamento è il flusso.",
  },
  "factor-used-twice-in-substitution": {
    you: "Il 2x forma du e può anche restare davanti alla risposta.",
    but: "Non può fare entrambi i lavori. Con u = x², du = 2x dx, e il 2x dx nella funzione integranda si consuma tutto per diventare du, lasciando ∫eᵘ du = eᵘ + C = e^(x²) + C. Tenere un 2 fuori raddoppia la risposta, e derivarla di nuovo dà 4x·e^(x²), che non è mai stata la funzione integranda.",
    what: "la slide della sostituzione, dove la derivata interna che sta già nella funzione integranda è ciò che lo scambio consuma",
    world: "Usalo due volte e hai contato due volte, gonfiando la risposta esattamente del fattore che hai riusato.",
  },
  "parts-keeps-the-harder-factor": {
    you: "Nell'integrazione per parti il fattore più difficile è quello da tenere come u, perché è la parte che richiede il lavoro.",
    but: "u è il fattore che stai per derivare, quindi dovrebbe essere quello che diventa più semplice. In ∫ x·cos(x) dx, u = x si deriva in 1 e ciò che resta è ∫ sin x dx, che è finito. Prendi invece u = cos x e resta dietro un x²/2, quindi il nuovo integrale è peggio di quello di partenza. Entrambi sono usi leciti della formula; le parti sono uno scambio, e solo uno dei due scambi fa progressi.",
    what: "la slide dell'integrazione per parti, dove la regola del prodotto si fa al contrario e la scelta di u è la scelta di quale integrale ti resta in mano",
    world: "La dose totale di un farmaco che decade mentre viene infuso è questo integrale. Tieniti l'esponenziale e il prossimo è peggio del primo; tieniti la t e si chiude in un altro passo.",
  },
  "parts-choice-does-not-matter": {
    you: "L'integrazione per parti è una formula, quindi una volta nominati i due fattori viene comunque in entrambi i modi.",
    but: "È uno scambio e non una soluzione: ti consegna un secondo integrale e quello devi ancora farlo. In ∫ x·cos(x) dx prendere u = x lascia ∫ sin x dx, che è finito. Prendere u = cos x lascia ∫ (x²/2)·sin x dx, che è peggio dell'integrale di partenza. Entrambi sono usi leciti della formula e solo uno dei due è un progresso.",
    what: "la slide dell'integrazione per parti, dove la regola del prodotto si fa al contrario e la scelta di u è la scelta di quale integrale ti resta in mano",
    world: "Ogni coefficiente di Fourier di un'onda a dente di sega è un integrale di x contro un seno, fatto per parti. Scegli di derivare il seno e la x cresce invece di far chiudere l'integrale, e la formula non avvisa in nessuno dei due casi.",
  },
}
