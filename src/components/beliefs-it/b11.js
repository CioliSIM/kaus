// ── Beliefs taken apart in chapter 11, in Italian ────────────────────────
// Keyed by the same ids as beliefs/b11.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "adds-instead-of-multiplying": {
    you: "Le scelte fatte in passi separati si sommano: 3 pani, 4 farciture e 2 salse danno 3 + 4 + 2 panini.",
    but: "Ogni pane sopravvive al passo della farcitura e si porta dietro tutte e 4 le farciture, quindi il conteggio è già 12 prima di arrivare alla salsa. Sommare sarebbe giusto solo se si dovesse scegliere un passo e abbandonare gli altri.",
    what: "l'albero dei vestiti, dove un ramo si apre in un intero insieme di rami al passo successivo invece di stare accanto a loro",
    world: "È per questo che un menu con una manciata di opzioni può pubblicizzare migliaia di combinazioni e dire la verità.",
  },
  "order-counted-when-none-was-asked": {
    you: "Scegliere 2 oggetti su 5 si conta posto per posto, quindi la risposta è 5 × 4.",
    but: "Posto per posto conta A poi B e B poi A come due risultati, anche se è stata scelta una sola coppia. Ogni scelta di k oggetti sta in quel conteggio k! volte, e dividere per k! è ciò che trasforma di nuovo le disposizioni in scelte.",
    what: "la slide della squadra, dove sei ordinamenti degli stessi tre nomi si riducono a una sola scelta",
    world: "A un podio importa chi è arrivato primo e a una squadra no, e il rapporto tra i due conteggi è esattamente la correzione.",
  },
  "multiplying-stops-early": {
    you: "Il conteggio sono i primi due o tre fattori: 5! è 5 × 4, e quello che segue è troppo piccolo per contare.",
    but: "Ogni posto ancora da riempire moltiplica di nuovo tutto il conteggio, e 5 × 4 ne ha riempiti solo due su cinque. Una sequenza che si ferma presto ha risposto a una domanda più piccola: è in quanti modi si possono mettere in fila due dei cinque, non cinque.",
    what: "la scala dei fattoriali, dove il conteggio si ricostruisce un corridore alla volta e ogni fattore fino all'ultimo ha il suo turno",
    world: "Una sequenza che si ferma presto non è più o meno giusta, è più piccola di ogni fattore che ha saltato, ed è così che 120 viene riportato come 20.",
  },
  "pool-never-shrinks": {
    you: "Riempire un posto non consuma niente, quindi il posto successivo ha ancora tutte le n scelte: 8 velocisti e 3 medaglie danno 8 × 8 × 8.",
    but: "Il velocista che prende l'oro non è disponibile per l'argento, quindi la scelta si restringe di uno a ogni passo e il prodotto è 8 × 7 × 6. Una scelta che mantiene la sua grandezza è il caso speciale, e succede solo quando ciò che è stato scelto viene davvero rimesso al suo posto, come una cifra di un PIN.",
    what: "la slide delle password, dove una riga delle regole decide tra nᵏ e una scelta che si restringe di uno ogni volta",
    world: "Che la scelta si restringa è la differenza tra una password che può ripetere caratteri e un'estrazione del lotto che non può, e i conteggi non sono neanche vicini.",
  },
  "corrects-only-one-repeat": {
    you: "Dividi via la lettera ripetuta e il conteggio è giusto.",
    but: "Ogni ripetizione conta in eccesso per conto suo, e si moltiplicano. BANANA ha tre A e due N, quindi 720 contiene ogni disposizione vera 3!·2! = 12 volte. Dividere solo per 6 lascia 120 e solo per 2 lascia 360, entrambi che contano ancora scambi che non cambiano niente.",
    what: "la regola finale della slide sulle sovrapposizioni: conta tutto, poi correggi ciò che è stato contato più di una volta",
    world: "È per questo che gli anagrammi di una parola crollano così in fretta appena le lettere si ripetono, e perché mescolare tessere identiche non è affatto mescolare.",
  },
  "overcount-needs-no-correction": {
    you: "Una volta raggiunte tutte le possibilità, il conteggio è finito, che alcune siano state raggiunte due volte o no.",
    but: "I 7 che praticano entrambi gli sport stanno dentro il 18 e dentro il 15, e le tre A di BANANA si possono scambiare senza che la parola cambi. Una seconda strada verso un risultato non è un secondo risultato, quindi le ripetizioni vanno tolte prima che il totale conti qualcosa di reale.",
    what: "la regola finale della slide sulle sovrapposizioni: conta tutto, poi correggi ciò che è stato contato più di una volta",
    world: "Raggiungere tutto non è raggiungere tutto una volta sola. Contare due volte chi pratica entrambi gli sport è il modo in cui un circolo con 26 iscritti dichiara con sicurezza 33.",
  },
  "edge-case-not-counted": {
    you: "Il caso proprio sul bordo non è una delle possibilità: ‘almeno 2’ comincia sopra 2, una pizza senza condimenti non è una pizza, e un bambino che non riceve niente non ha ricevuto una parte.",
    but: "Ciascuna di quelle frasi nomina il suo bordo apposta, perché è quello il caso che si perde senza far rumore. ‘Almeno 2’ include 2, la base semplice è una delle 2ⁿ scelte di condimenti, e il bambino che non riceve niente è una delle parti. Lasciare fuori un bordo costa al conteggio esattamente il numero di modi in cui poteva succedere.",
    what: "la slide di stelline e barre, dove una scatola che può restare vuota e una che ne vuole almeno uno sono due conteggi diversi",
    world: "Almeno due include due, e una pizza senza condimenti è comunque nel menu.",
  },
  "at-least-means-exactly": {
    you: "‘Almeno 2 donne’ indica le commissioni che hanno esattamente 2 donne.",
    but: "Almeno 2 è soddisfatto da 2, da 3 e da 4, e sono commissioni diverse che appartengono tutte alla risposta. Una frase che nomina un minimo copre tutto ciò che sta sopra, quindi il conteggio è una somma di casi e non un caso solo.",
    what: "la conclusione su ‘almeno uno’, dove la frase si legge come ogni caso sopra il minimo, o come tutto meno nessuno",
    world: "Ogni specifica scritta così lo intende davvero, ed è per questo che è scritta così.",
  },
  "combination-is-the-default": {
    you: "Qualunque cosa che sceglie k elementi tra n è C(n,k), e quella formula si può scrivere prima di leggere il resto della domanda.",
    but: "C(n,k) ha dentro due ipotesi: l'ordine della scelta viene buttato via, e niente viene rimesso. Oro, argento e bronzo sono tre premi diversi, quindi gli ordini sono tutto il punto, e dividerli via butta fuori cinque sesti della risposta.",
    what: "la tabella delle decisioni, dove due domande, l'ordine conta e le cose si possono ripetere, scelgono la casella prima di scrivere una formula",
    world: "Oro, argento e bronzo rompono la prima, un PIN rompe la seconda, e ciascuno cambia enormemente il conteggio.",
  },
  "binomial-forgets-the-coefficients": {
    you: "In (2x+3)⁴ il coefficiente binomiale è tutta la storia, quindi il 2 e il 3 vengono dietro invariati.",
    but: "Ogni termine è C(4,k)·(2x)^k·3^(4−k), ed entrambi i numeri vengono elevati a una potenza propria. Per il termine in x² fa 6·4·9, cioè 216, e dimenticare una delle due potenze ne perde la maggior parte.",
    what: "la tabella delle decisioni, dove due domande, l'ordine conta e le cose si possono ripetere, scelgono la casella prima di scrivere una formula",
    world: "Entrambi i numeri nella parentesi vengono elevati a potenze proprie. Saltale e un modello di probabilità è sbagliato di un fattore che cresce con ogni termine che scrivi.",
  },
  "divides-by-the-wrong-orderings": {
    you: "Per trasformare gli ordinamenti in insiemi, dividi per quanti ne sono stati scelti.",
    but: "Dividi per quanti modi ci sono di DISPORRE quelli scelti, che per quattro è 4! = 24, non 4. Ogni insieme di quattro compare una volta per ogni ordine di corsa, quindi 3024/24 = 126, e dividere per 4 o per 6 lascia in piedi diverse copie di ogni insieme.",
    what: "la slide della squadra, dove sei ordinamenti degli stessi tre nomi si riducono a una sola scelta",
    world: "Per quattro è 24 e non 4, quindi le due risposte differiscono di un fattore sei.",
  },
  "ordered-count-is-the-set-count": {
    you: "Il numero di modi di scegliere quattro atleti è il numero di modi di sceglierli e ordinarli.",
    but: "Ogni insieme di quattro compare una volta per ciascun ordine di corsa, e quattro corridori si possono ordinare in 24 modi. Quindi 3024 ordinamenti sono 3024/24 = 126 insiemi distinti, e dividere per gli ordinamenti è tutta la differenza tra una disposizione e una combinazione.",
    what: "la slide della squadra, dove sei ordinamenti degli stessi tre nomi si riducono a una sola scelta",
    world: "Scegliere una squadra di staffetta e decidere chi corre quale frazione sono due lavori separati, e gli allenatori li trattano come due lavori separati per un motivo.",
  },
  "counting-and-chance-confused": {
    you: "C(n,r) dà la probabilità di una scelta.",
    but: "Dà un conteggio di scelte, un numero intero senza tetto: C(10,5) fa 252, che nessuna probabilità può valere. Una probabilità si costruisce con i conteggi, favorevoli su totali, quindi C(n,r) è di solito un ingrediente di una probabilità e non la risposta.",
    what: "la tabella delle decisioni, dove due domande, l'ordine conta e le cose si possono ripetere, scelgono la casella prima di scrivere una formula",
    world: "Una probabilità è una parte di qualcosa e non può mai superare uno. Qualunque risposta sopra 1 è l'aritmetica che ti dice quale delle due hai davvero calcolato.",
  },
  "complement-misses-a-case": {
    you: "Contare almeno 2 donne per sottrazione vuol dire togliere dal totale le commissioni di soli uomini.",
    but: "Il contrario di almeno 2 è 0 o 1, quindi vanno tolte entrambe. Da C(11,4) = 330 le 15 commissioni di soli uomini lasciano 315, ma le 100 con esattamente una donna sono ancora dentro, e 330 − 15 − 100 = 215. Un complementare funziona solo una volta elencati per intero i casi che lascia fuori.",
    what: "la regola finale della slide sulle sovrapposizioni: conta tutto, poi correggi ciò che è stato contato più di una volta",
    world: "Dimenticarne uno è il modo in cui la strada furba, che di solito è quella corta, produce con sicurezza un numero sbagliato.",
  },
  "repeats-silently-forbidden": {
    you: "Un conteggio di disposizioni restringe sempre la scelta di uno a ogni passo.",
    but: "Se la scelta si restringa lo dice la domanda. Un PIN può ripetere le sue cifre, quindi tutti e quattro i posti hanno davanti dieci scelte e il conteggio è 10⁴ = 10.000. Il prodotto che si restringe 10 × 9 × 8 × 7 = 5.040 risponde al PIN con cifre tutte diverse, un insieme più piccolo dentro questo.",
    what: "la slide delle password, dove una riga delle regole decide tra nᵏ e una scelta che si restringe di uno ogni volta",
    world: "Diecimila contro cinquemilaquaranta è tutta la sicurezza di una carta bancaria.",
  },
  "overlap-added-instead-of-subtracted": {
    you: "I 7 che fanno entrambi appartengono al totale, quindi si sommano insieme agli altri.",
    but: "Sono già dentro sia il 18 sia il 15, quindi sommarli di nuovo li conta tre volte. 18 + 15 = 33 li contiene due volte, e togliendo il 7 una volta resta 26, ognuno contato esattamente una volta. Sommare dà 40, più alunni di quanti ne contengano i due gruppi.",
    what: "la regola finale della slide sulle sovrapposizioni: conta tutto, poi correggi ciò che è stato contato più di una volta",
    world: "Ogni interrogazione di un database su insiemi che si sovrappongono va scritta tenendone conto.",
  },
  "base-and-exponent-swapped": {
    you: "Sei condimenti con due stati ciascuno danno 6².",
    but: "La base è quante scelte offre un passo e l'esponente è quanti passi ci sono, quindi sei decisioni indipendenti di tipo acceso o spento fanno 2⁶ = 64. 6² = 36 descrive due condimenti con sei stati ciascuno. Dire la frase ad alta voce li tiene separati: due modi, sei volte.",
    what: "la slide delle password, dove una riga delle regole decide tra nᵏ e una scelta che si restringe di uno ogni volta",
    world: "Sei condimenti accesi o spenti fanno due alla sesta, ed è per questo che una breve lista di interruttori produce un menu che nessuno può scrivere per intero.",
  },
}
