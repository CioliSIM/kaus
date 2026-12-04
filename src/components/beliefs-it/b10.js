// ── Beliefs taken apart in chapter 10, in Italian ────────────────────────
// Keyed by the same ids as beliefs/b10.js. See beliefs-it/b1.js.
export const BELIEFS_IT = {
  "power-count-off-by-one": {
    you: "Il logaritmo è più o meno quanti numeri hai scritto salendo fino all'argomento.",
    but: "È il numero di moltiplicazioni, e l'1 di partenza non è stato moltiplicato per niente. Raddoppiando da 1 si scrivono 1, 2, 4, 8, 16, 32, 64, che sono sette numeri ma solo sei raddoppi, quindi log₂ 64 fa 6. Lo stesso errore di uno trasforma log₄ 64 da 3 in 4.",
    what: "la slide del conteggio, dove log₂(x) si legge come ‘quante volte devo moltiplicare 2 per ottenere x’",
    world: "Una pila di dieci fogli ha nove spazi tra un foglio e l'altro, e un raddoppio che arriva a 1024 ha fatto dieci passi, non undici.",
  },
  "log-as-division": {
    you: "log₂(8) è 8 diviso 2, perché il numero piccolo sotto è quello per cui si divide quello grande.",
    but: "La base è ciò che si moltiplica, non ciò per cui si divide. log₂(8) conta quanti 2 moltiplicati tra loro arrivano a 8, e 2 × 2 × 2 sono tre, quindi la risposta è 3 per quanto ordinato sembri il 4.",
    what: "la slide del conteggio, dove log₂(x) si legge come ‘quante volte devo moltiplicare 2 per ottenere x’",
    world: "Quanto è grande una parte e quante volte hai raddoppiato sono domande diverse con risposte diverse. Solo la seconda spiega perché cercare in un milione di record richiede circa venti passi.",
  },
  "divides-by-the-base-not-its-log": {
    you: "Facendo il logaritmo di 3ˣ = 50 resta x = log 50 diviso 3.",
    but: "La regola della potenza porta giù l'esponente come moltiplicatore di log 3, non di 3, quindi si divide per log 3 e non per la base stessa. log 50 / 3 fa 0,566, e 3^0,566 fa circa 1,9, lontanissimo da 50, cosa che il controllo coglie subito.",
    what: "il selettore traduttore, dove log₂(64) passa per una nuova base e si confronta con il 6 che avevi già contato a mano",
    world: "Dividi per la base stessa e un tempo di dimezzamento viene sbagliato di un fattore che nessuno nota finché le dosi non smettono di funzionare.",
  },
  "base-and-argument-swapped": {
    you: "Quale dei due numeri sia la base non cambia la risposta, quindi log₂(8) e log₈(2) contano la stessa cosa e una frazione di cambiamento di base può andare in entrambi i versi.",
    but: "Sono domande opposte, e le risposte sono esattamente reciproche: log₂(8) fa 3 e log₈(2) fa un terzo. Sbagliare l'ordine non sposta la risposta di poco, la capovolge. La base va sempre sotto.",
    what: "il selettore traduttore, dove log₂(64) passa per una nuova base e si confronta con il 6 che avevi già contato a mano",
    world: "La differenza tra 3 e un terzo è la differenza tra un programma che finisce e uno che non finisce.",
  },
  "log-passes-the-operation-through": {
    you: "Qualunque operazione unisca due logaritmi unisce invariati i numeri dentro, quindi log(a) + log(b) è log(a + b) e log(x³) è log(x) al cubo.",
    but: "Cambiare l'operazione è tutto lo scopo di un logaritmo. Moltiplicare due numeri somma i loro esponenti, e un logaritmo è un esponente, quindi la moltiplicazione fuori arriva come addizione dentro. Se il segno passasse dritto, un logaritmo non farebbe proprio niente.",
    what: "le tre proprietà costruite da un'unica idea, dove entra la moltiplicazione ed esce l'addizione",
    world: "Cambiare l'operazione è tutto lo scopo di un logaritmo, ed è per questo che funzionava il regolo calcolatore. Far scorrere due lunghezze le somma, sommare logaritmi moltiplica i numeri, e tre secoli di navigazione si sono basati su questo.",
  },
  "log-rules-swapped": {
    you: "Sommare due logaritmi e sottrarli fa più o meno la stessa cosa ai numeri dentro, quindi log(27) + log(3) potrebbe ragionevolmente venire log(27 ÷ 3).",
    but: "Le due regole vanno in versi opposti e il motivo è l'unico fatto su cui si basa un logaritmo: un logaritmo È un esponente. Moltiplicare numeri somma i loro esponenti e dividerli li sottrae, quindi sommare logaritmi deve moltiplicare dentro e sottrarli deve dividere. Scegliere quella sbagliata della coppia non dà un quasi-errore, dà il reciproco della risposta giusta.",
    what: "le tre proprietà costruite da un'unica idea, dove il verso di ogni regola si legge da ciò che fanno gli esponenti invece di memorizzarlo",
    world: "Scambiale e una somma di decibel diventa una differenza, cioè lo stesso suono che si abbassa invece di alzarsi.",
  },
  "quotient-of-logs-is-log-of-quotient": {
    you: "log(a) ÷ log(b) e log(a) − log(b) dicono la stessa cosa, quindi una frazione di cambiamento di base si può scrivere altrettanto bene come sottrazione.",
    but: "Stanno a livelli diversi. Sottrarre logaritmi divide i numeri dentro e risponde a una domanda su a/b nella base da cui sei partito. Dividere logaritmi cambia la base stessa, e nessuna quantità di sottrazioni lo farà mai.",
    what: "il controllo del cambiamento di base, dove si mostra che la sottrazione che tenta risponde a tutt'altra domanda",
    world: "Uno chiede di un rapporto, l'altro cambia la scala su cui misuri. È la differenza tra confrontare due terremoti e passare dalla scala Richter a tutt'altra cosa.",
  },
  "exponent-is-a-multiplier": {
    you: "Una potenza è una moltiplicazione: t² è t per 2, e 3ˣ = 50 si risolve dividendo 50 per 3.",
    but: "Un esponente conta una moltiplicazione ripetuta, non una sola. Tre raddoppi danno 2 × 2 × 2 = 8, non 2 × 3 = 6, e la differenza si allarga a ogni passo perché un lato cresce della propria grandezza attuale mentre l'altro aggiunge sempre la stessa quantità.",
    what: "la slide del modello, dove la curva esponenziale è disegnata accanto alla retta che parte dallo stesso punto con lo stesso ritmo iniziale",
    world: "È per questo che l'interesse composto batte quello semplice, e per cui un'epidemia non è una coda.",
  },
  "power-and-value-interchangeable": {
    you: "L'esponente e il numero che produce sono intercambiabili, quindi log₂(8) vuol dire 2⁸ ed eˣ = 20 dà x = 20.",
    but: "Uno chiede che cosa produce una potenza, l'altro chiede quale potenza l'ha prodotto, e le risposte stanno ai due lati opposti dello specchio. 2⁸ fa 256 mentre log₂(8) fa 3, quindi leggerlo al contrario non costa un po' di precisione, cambia del tutto la grandezza della risposta.",
    what: "la slide dello specchio, dove ogni punto di eˣ ricompare su ln(x) con le coordinate scambiate ed e^(ln 5) si legge dall'interno",
    world: "Ogni codifica di password al mondo dipende dal fatto che una delle due sia facile e l'altra impossibile.",
  },
  "amplitude-read-as-energy": {
    you: "Ogni punto della scala Richter è un fattore dieci, quindi due punti sono cento volte più grandi.",
    but: "Dieci per punto è vero per l'ampiezza dell'onda che disegna lo strumento. L'energia rilasciata sale di circa 31,6 per punto, quindi due punti sono 31,6², vicino a 1000. La scala porta due moltiplicatori diversi e la domanda decide quale si chiede.",
    what: "la slide della scala logaritmica, dove un passo su per la scala è una moltiplicazione e il selettore dice quale quantità viene moltiplicata",
    world: "L'energia sale di circa 32 volte per punto, ed è per questo che due punti sulla scala Richter sono mille volte l'energia e non cento.",
  },
  "richter-is-linear": {
    you: "Due passi su per la scala Richter sono più o meno il doppio dell'energia.",
    but: "È una scala logaritmica, quindi un passo è una moltiplicazione e non un'addizione. Ogni unità è circa trentadue volte l'energia rilasciata, il che mette due unità a circa mille volte, ed è per questo che un 7 e un 5 non sono vicini in nessun senso che un edificio possa notare.",
    what: "la slide della scala logaritmica, dove un intervallo troppo ampio da disegnare si comprime contando moltiplicazioni invece che unità",
    world: "È la differenza tra magnitudo 6 e magnitudo 8: una città danneggiata e una regione rasa al suolo.",
  },
  "inverse-pair-cancels-to-one": {
    you: "e e ln si annullano, quindi e^(ln 5) si riduce a 1.",
    but: "Si annullano nel senso che la coppia lascia intatto l'ingresso, non nel senso che lascia 1. ln 5 è la potenza a cui va elevato e per arrivare a 5, circa 1,609, ed elevare e a quella potenza arriva a 5 per costruzione. L'espressione che dà 1 è e⁰, ed è lì che porta ln 1.",
    what: "la slide dello specchio, dove ogni punto di eˣ ricompare su ln(x) con le coordinate scambiate ed e^(ln 5) si legge dall'interno",
    world: "Un tasto annulla ti riporta dov'eri, non al niente.",
  },
  "power-rule-operation-guessed": {
    you: "Il 3 in log(x³) si unisce al 2 con l'operazione che capita, somma o divisione.",
    but: "x³ è x moltiplicato per se stesso tre volte, e un logaritmo trasforma la moltiplicazione in addizione, quindi log(x³) è log x tre volte: 3 × 2 = 6. Sommare dà 5 e dividere dà 2/3, e un caso che puoi controllare a mano li esclude entrambi, perché log₁₀(100³) è log₁₀(1.000.000) = 6 mentre log₁₀(100) = 2.",
    what: "le tre proprietà costruite da un'unica idea, dove entra la moltiplicazione ed esce l'addizione",
    world: "Un logaritmo trasforma la moltiplicazione in addizione, quindi un cubo dentro diventa un 3 davanti. È per questo che moltiplicare per mille aggiunge sempre la stessa quantità a una lettura in decibel, qualunque sia il punto di partenza.",
  },
  "natural-log-read-as-base-ten": {
    you: "Un logaritmo è un logaritmo, quindi eˣ = 20 si risolve con log 20.",
    but: "La base del logaritmo deve disfare la base della potenza. log₁₀ 20 = 1,301 risponde a 10ˣ = 20, ed e^1,301 fa solo 3,67. L'esponente che porta e a 20 è ln 20 = 2,996, e i due differiscono esattamente per il fattore ln 10 che converte tra le basi.",
    what: "la slide di e, dove la base naturale si costruisce dalla crescita invece di sceglierla per comodità",
    world: "Confondile e ottieni l'errore silenzioso di ogni calcolo di crescita venuto plausibile e sbagliato di un fattore 2,3.",
  },
  "two-minuses-left-uncancelled": {
    you: "Il logaritmo di un numero sotto 1 è negativo, quindi anche la risposta all'equazione viene negativa.",
    but: "In quella riga ci sono due segni meno e si annullano. −0,5t = ln(0,25) = −1,386, e dividere un negativo per −0,5 dà t = +2,77. Un decadimento che arriva a un quarto della sua grandezza avviene in un tempo positivo e non prima che partisse il cronometro, che è il controllo da fare su qualunque risposta di questa forma.",
    what: "la slide di e, dove la base naturale si costruisce dalla crescita invece di sceglierla per comodità",
    world: "Un laboratorio di datazione, un farmacista e un medico legale leggono tutti un tempo da quest'unica riga. Il segno è l'unica parte della risposta che chiunque può controllare a colpo d'occhio, ed è quella che nessuno controlla.",
  },
  "doubling-time-from-one-hundred": {
    you: "Il tempo di raddoppio è 100 diviso il tasso.",
    but: "La costante è 72, perché raddoppiare richiede che il fattore di crescita arrivi a 2 e ln 2 ≈ 0,693, che finisce vicino a 72 una volta scritto il tasso come percentuale. All'8% dà 9 anni contro un esatto 9,006. La versione con 100 dà 12,5, quasi quattro anni in ritardo.",
    what: "la slide che porta giù una x da un esponente facendo il logaritmo di entrambi i membri, che è tutto ciò che è un tempo di raddoppio",
    world: "Usa 100 invece di 72 e sovrastimi ogni tempo di raddoppio di quasi il quaranta per cento.",
  },
}
