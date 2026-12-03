// ── Beliefs taken apart in chapter 19, in Italian ────────────────────────
// Keyed by the same ids as beliefs/b19.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "examples-count-as-proof": {
    you: "Un'affermazione su ogni numero è decisa una volta provati abbastanza casi e se funzionano tutti.",
    but: "Provare casi mette alla prova l'affermazione solo dove la si calcola, e ogni caso non provato porta ancora tutto il rischio. n² + n + 41 supera quaranta controlli di fila e poi si rompe a n = 40, quindi la serie di successi non stava mai facendo il lavoro che sembrava fare.",
    what: "le colonne Indizio e Dimostrazione, dove ‘molti esempi funzionano tutti’ è archiviato dalla parte che non decide niente",
    world: "Ogni caso che non hai provato porta ancora tutto il rischio, ed è per questo che un programma che supera mille test può fallire al prossimo ingresso. I settori che non possono permettersi un guasto pagano per dimostrare invece che per provare.",
  },
  "base-case-is-enough": {
    you: "Una volta verificata l'affermazione al primo valore, l'induzione la porta avanti per tutto il resto.",
    but: "Il caso base fissa un gradino e niente sopra. Ciò che raggiunge il resto della scala è il passo induttivo, il ragionamento per cui la verità in k impone la verità in k+1, e senza di lui il primo gradino è solo un altro esempio verificato.",
    what: "la scheda dei due passi, dove il caso base spinge la prima tessera e il passo è ciò che fa cadere a ciascuna la successiva",
    world: "Ogni funzione ricorsiva mai scritta è un'induzione, e una che controlla solo la condizione di partenza è un crash che aspetta un ingresso più grande.",
  },
  "converse-comes-free": {
    you: "Se P impone Q, allora anche Q impone P.",
    but: "‘Se P allora Q’ esclude una sola combinazione, P vero con Q falso, e non dice niente di Q che arriva per un'altra strada. x = 2 dà x² = 4, eppure x² = 4 succede anche per x = −2, quindi la lettura al contrario è un'affermazione nuova che va guadagnata a parte.",
    what: "il cancello delle riscritture, dove l'inversa di ‘divisibile per 4 implica pari’ viene abbattuta da n = 6",
    world: "È l'errore dietro ogni falso positivo: positivo quando sei malato non è la stessa affermazione di malato quando il test è positivo.",
  },
  "negation-leaves-the-shape-alone": {
    you: "Negare un'affermazione vuol dire negarne i pezzi e lasciarne la forma com'era.",
    but: "La forma è la prima cosa su cui agisce la negazione. ¬ che attraversa ‘ogni x’ lascia ‘qualche x non’, non ‘ogni x non’, e negare una freccia la inverte oltre a negarla. Tieni la forma e hai in mano un'altra affermazione: ‘ogni primo è pari’ muore con il 3, e ‘non divisibile per 4 implica non pari’ muore con il 6.",
    what: "il cancello della negazione, dove scrivi che cosa lascia ¬ su un quantificatore prima di applicare lo stesso rovesciamento a una freccia",
    world: "È per questo che una clausola di un contratto e la sua negazione vanno scritte con cura, e che un non fuori posto restituisce il contrario di ciò che cercavi.",
  },
  "unproved-means-undecided": {
    you: "Un'affermazione che nessuno ha dimostrato non è ancora né vera né falsa.",
    but: "La verità non viene distribuita dalle dimostrazioni. n² + n + 41 era già falsa per n = 40 molto prima che qualcuno lo controllasse, e la frase di Gödel è vera proprio perché il sistema non può dimostrarla. Ciò che resta corto è la portata della dimostrazione, mai il fatto in sé.",
    what: "le due colonne di ciò che Gödel vuol dire e non vuol dire, dove ‘qualunque cosa può essere vera o falsa’ è messo contro una verità più grande della dimostrazione",
    world: "La crittografia che protegge i tuoi messaggi è sicura o rotta adesso, oggi, qualunque cosa qualcuno sia riuscito a dimostrare su di lei.",
  },
  "assumes-what-it-proves": {
    you: "Una dimostrazione può appoggiarsi sull'affermazione che vuole stabilire.",
    but: "Qualunque cosa poggi sulla conclusione mostra solo che la conclusione è d'accordo con se stessa. Il ragionamento su √2 si chiude contro ‘ai minimi termini’, una condizione imposta nell'impostazione, e un'induzione spende un'ipotesi concessa per un solo k, quindi in entrambi i casi ciò che si rompe è qualcosa di assunto e non la cosa da dimostrare.",
    what: "il percorso su √2, dove l'assurdo cade sul ‘nessun fattore comune’ scritto nell'impostazione prima di qualunque riga di algebra",
    world: "È il difetto più comune in un ragionamento che sembra del tutto convincente, in matematica e in tutto il resto.",
  },
  "cases-need-not-cover-everything": {
    you: "Dividere in positivi e negativi copre ogni intero, perché ogni numero è l'uno o l'altro.",
    but: "Lo zero non è nessuno dei due, quindi quella suddivisione lascia un caso non dimostrato, e una dimostrazione con un buco non dimostra niente sul buco. Pari e dispari copre ogni intero senza lasciare niente, ed è ciò che la rende una suddivisione legittima e l'altra no.",
    what: "le colonne Indizio e Dimostrazione, dove ‘molti esempi funzionano tutti’ è archiviato dalla parte che non decide niente",
    world: "È lo stesso buco di un ramo non provato in un programma, ed è esattamente lì che vive il bug.",
  },
  "step-without-a-base": {
    you: "Il passo induttivo porta avanti l'affermazione, quindi dimostrarlo basta.",
    but: "Il passo dice solo che ogni caso impone il successivo, quindi senza un primo caso vero non porta niente: ‘n = n + 1 implica n + 1 = n + 2’ è un passo perfettamente buono per un'affermazione falsa. Il caso base è la spinta che fa partire il domino, e l'induzione ha bisogno di entrambe le metà.",
    what: "la scheda dei due passi, dove il caso base spinge la prima tessera e il passo è ciò che fa cadere a ciascuna la successiva",
    world: "Una catena di ragionamenti perfetti ancorata a niente è il modo in cui un ragionamento plausibile arriva a una conclusione assurda.",
  },
  "a-condition-must-be-the-only-cause": {
    you: "Se qualcos'altro può bagnare il terreno, la pioggia non può essere una condizione per lui.",
    but: "Sufficiente vuol dire che basta da sola, e la pioggia basta: ogni volta che piove, il terreno è bagnato. Necessaria vorrebbe dire che nient'altro potrebbe farlo, e un irrigatore mostra che non è così. Le due parole nominano i versi opposti di un'implicazione, e un evento può avere l'una senza l'altra.",
    what: "il cancello delle riscritture, dove l'inversa di ‘divisibile per 4 implica pari’ viene abbattuta da n = 6",
    world: "Confondile e una diagnosi, un criterio legale o un requisito di sicurezza viene letto al contrario, e le due letture chiedono azioni opposte.",
  },
  "every-proof-is-a-contradiction-proof": {
    you: "Una dimostrazione comincia assumendo il contrario e cercando un assurdo.",
    but: "È uno strumento, per quando la negazione è la metà che puoi davvero scrivere. ‘Se n è pari allora n² è pari’ va dritta: n = 2k dà n² = 4k² = 2(2k²), che è pari, e non si è mai assunto niente di falso. Usare l'assurdo qui aggiunge uno strato senza niente da mostrare.",
    what: "la slide della dimostrazione diretta, dove l'ipotesi si traduce e si porta avanti fino alla conclusione",
    world: "Usarlo ogni volta è il modo in cui un ragionamento diretto di due righe diventa una pagina di niente.",
  },
  "converse-and-contrapositive-confused": {
    you: "Scambiare un condizionale e negarlo portano alla stessa cosa.",
    but: "‘Se Q allora P’ è l'inversa ed è un'affermazione nuova: ‘divisibile per 4 implica pari’ è vera mentre la sua inversa fallisce con il 6. ‘Se non Q allora non P’ è la contronominale, l'originale travestito, vera esattamente quando lo è l'originale. Una vale la pena di dimostrarla, l'altra è già dimostrata.",
    what: "il cancello delle riscritture, dove l'inversa di ‘divisibile per 4 implica pari’ viene abbattuta da n = 6",
    world: "L'altra è la stessa affermazione e viene gratis con lei. Sulla pagina sembrano quasi identiche.",
  },
  "negation-swaps-the-subject": {
    you: "Negare un'affermazione vuol dire negare ciò di cui parla.",
    but: "La negazione di ‘ogni primo è dispari’ nega l'affermazione e non il soggetto: qualche primo non è dispari, e il 2 è quello. ‘Ogni numero che non è primo è dispari’ è un'altra affermazione su altri numeri, falsa per motivi suoi. Un'affermazione universale si rompe con un caso, mai riscrivendo di chi parla.",
    what: "il cancello delle riscritture, dove si nega un'affermazione e si cerca l'unico caso che la rompe",
    world: "Non ogni primo è dispari richiede un primo pari, e ce n'è esattamente uno, che è un intero ragionamento chiuso da un solo numero.",
  },
  "consistency-and-completeness-confused": {
    you: "Un sistema che dimostrasse la propria frase indecidibile sarebbe completo.",
    but: "Se dimostrasse G, allora G, che dice di non poter essere dimostrata, sarebbe insieme falsa e dimostrata, quindi il sistema sarebbe inconsistente. La completezza è la proprietà separata per cui ogni verità è dimostrabile, e il punto di Gödel è proprio che un sistema consistente non può averla.",
    what: "le due colonne di ciò che Gödel vuol dire e non vuol dire, dove ‘qualunque cosa può essere vera o falsa’ è messo contro una verità più grande della dimostrazione",
    world: "Un sistema che dimostrasse la propria frase indimostrabile non sarebbe completo, sarebbe inconsistente. Quello scambio è il risultato di Gödel, ed è per questo che nessun singolo sistema formale ha l'ultima parola sull'aritmetica.",
  },
  "restating-is-not-trading": {
    you: "Scambiare “dispari” con “non pari” dà la contronominale, quindi “se n² è dispari allora n non è pari” è l'affermazione da dimostrare al suo posto.",
    but: "È la stessa affermazione con una parola riscritta, e ti lascia esattamente dove eri partito: si apre ancora con un quadrato dispari, che non offre niente da sostituire. La contronominale nega ENTRAMBE le metà e le scambia, trasformando “n² dispari ⟹ n dispari” in “n pari ⟹ n² pari”. Il senso dello scambio è che la nuova versione si apre con n = 2k, che si può elevare al quadrato subito. Se la riscrittura non ha cambiato che cosa puoi assumere, nessuno scambio è avvenuto.",
    what: "la tabella delle riscritture, dove la contronominale è l'unica riga che insieme nega e inverte, e la riga riformulata è segnata come l'errore che è",
    world: "La contronominale scambia le due metà e le nega entrambe, e solo questo ti consegna qualcosa di diverso da cui partire, che è tutto il motivo per usarla.",
  },
}
