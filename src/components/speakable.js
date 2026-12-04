// ── speakable.js ─────────────────────────────────────────────────────────────
// Everything the coach says passes through here on its way to the engine.
// It used to live inside Coach.jsx, which imports React, so nothing outside
// a browser could run it and no probe could ask what a line SOUNDS like.
// It is its own module now for exactly that reason: tools and probes import
// the same table the app uses, so a check can never drift from the thing it
// is checking.

export const SPEECH_MAP = [
  // ── typographic quotes, flattened before anything else ────────────────
  // The prose is set with curly quotes and curly apostrophes, which is
  // right on the page and a gamble in the voice: a speech engine that does
  // not recognise U+2019 reads "don’t" as two words, and the project's
  // apostrophes were only ever straight by accident, so nothing downstream
  // was ever tested against the curly ones. The engine gets the ASCII
  // forms; the bubble keeps the real ones.
  [/[\u2018\u2019\u201B]/g, "'"],
  [/[\u201C\u201D\u201F]/g, '"'],
  // ── things that are marks, not words ──────────────────────────────────
  // A tombstone, a tick and a lightning bolt are punctuation for the eye.
  // Spoken they come out as "black square", "check mark" or nothing at all,
  // and in every line that carries one the prose has already said it: the
  // proof ends with "therefore", the case ends with "even", the
  // contradiction is named in the sentence before the bolt.
  [/\s*[∎✓↯]/g, ""],
  // ── notation the engine cannot read on its own ────────────────────────
  // Absolute value. Every pair of bars in this app is a size, never a
  // "such that", and a bare pipe is read as "vertical line" or skipped.
  [/\|\s*([^|\n]{1,16}?)\s*\|/g, " the absolute value of $1 "],
  // Primes on a function name. f′ is read aloud constantly in the calculus
  // chapters and the character itself is silent.
  [/″/g, " double prime "],
  [/′/g, " prime "],
  [/\^/g, " to the power "],
  [/⁻¹/g, " inverse "],
  // A RUN of superscript characters is ONE exponent. 10⁷⁷ is ten to the
  // power seventy-seven, not "ten to the seventh to the seventh", and
  // pⁿ⁻ᵏ is p to the power n minus k, not "p to the n, superscript-minus,
  // to the k". The single-character rules further down would make exactly
  // those two noises of them, so the run is read first and as a whole.
  // The run used to know only the digits, n, x, k and the minus. Measured
  // across every spoken line in the project, it was missing t, b, p, i, u,
  // the superscript plus and the superscript brackets, so "eᵏᵗ" reached the
  // ear as "e to the power k" with a silent t on the end, which is a
  // different formula.
  [/[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿˣᵏᵗᵇᵖⁱᵘ⁻⁺⁽⁾]{2,}/g, m => " to the power " + m.replace(/./g, c =>
    ({"⁰":"0","¹":"1","²":"2","³":"3","⁴":"4","⁵":"5","⁶":"6","⁷":"7",
      "⁸":"8","⁹":"9","ⁿ":"n","ˣ":"x","ᵏ":"k","ᵗ":"t","ᵇ":"b","ᵖ":"p",
      "ⁱ":"i","ᵘ":"u","⁻":" minus ","⁺":" plus ","⁽":" open ","⁾":" close "}[c] || c)) + " "],
  [/\bb²\s*[−-]\s*4ac\b/g, " b squared minus four a c "],
  // ── WHAT WAS STILL UNREADABLE AFTER ALL OF THE ABOVE ──────────────────
  // saycheck.mjs runs every one of the 7,123 spoken sentences in the
  // project through this table and reports what is left that is not
  // ordinary English. It found 467. These are the rules that answer them,
  // and the order matters: the complement mark and the function calls are
  // resolved while the brackets are still brackets, before the operators
  // below turn their contents into words.
  //
  // A SET COMPLEMENT, which is the probability chapter's whole back-door
  // trick: P(Aᶜ) is "P of A complement" and was reaching the ear as "P A".
  // A SINGLE superscript letter is not caught by the run rule above, which
  // needs two. "x" with one raised t after it is still an exponent.
  [/([A-Za-z0-9])ᵗ/g, "$1 to the power t "],
  [/([A-Za-z0-9])ᵇ/g, "$1 to the power b "],
  [/([A-Za-z0-9])ᵖ/g, "$1 to the power p "],
  [/([A-Za-z0-9])ⁱ/g, "$1 to the power i "],
  [/([A-Za-z0-9])ᵘ/g, "$1 to the power u "],
  [/([A-Za-z0-9])⁺/g, "$1 plus "],
  [/([A-Za-z0-9])⁻/g, "$1 minus "],
  [/ᶜ/g, " complement "],
  // A BINOMIAL COEFFICIENT IS NOT A FUNCTION CALL. C(n,k) spoken as "C of
  // n comma k" is the one reading nobody uses; out loud it is n choose k.
  [/\bC\s*\(\s*([^(),]{1,8})\s*,\s*([^(),]{1,8})\s*\)/g, " $1 choose $2 "],
  // A BRACKET AFTER A LETTER MEANS TWO OPPOSITE THINGS, and reading it the
  // wrong way states a different piece of mathematics out loud.
  //
  //   n(n+3)   is a product.   Said as "n of n plus 3" it is nonsense.
  //   f(x+1)   is a call.      Said as "f times x plus 1" it is wrong.
  //
  // Nothing in the string says which, so the letter decides, and the two
  // lists below are drawn from how this project actually writes: f, g, h,
  // p, q, r, v and the capitals are function names, while a, b, c, k, m, n
  // and friends are coefficients standing next to a bracket. A product is
  // only read as one when the bracket really holds an expression, so "a
  // (big) step" never matches either rule.
  // The capitals belong here too, and that surprised me: in partial
  // fractions "1 = A(x+1) + B(x−1)" the A and the B are coefficients, and
  // the cycloid is written x = R(t − sin t) with R the radius. Every one of
  // them was being read as a function call.
  [/\b([abcdeklmnstABCR])\s*\(\s*([^()]{1,18}?[+\-−×·\/][^()]{1,18}?)\s*\)/g,
   (_m, co, inner) => ` ${co} times ${inner} `],
  // And the call. The contents must not contain an English word, so a
  // bracket in ordinary prose is left alone.
  [/\b([fghpqrvxyFGHPQXY])\s*\(\s*((?![^)]*\b[a-z]{3,}\b)[^()]{1,14})\s*\)/g,
   (_m, fn, arg) => ` ${fn} of ${arg} `],
  // ── the symbols the table had never been given ────────────────────────
  [/≡/g, " is congruent to "],
  [/≅/g, " is congruent to "],
  [/⟺/g, " if and only if "],
  [/↔/g, " if and only if "],
  [/⟹/g, " implies "],
  [/∀/g, " for all "],
  [/∃/g, " there exists "],
  [/∧/g, " and "],
  [/∨/g, " or "],
  [/¬/g, " not "],
  [/⊥/g, " is perpendicular to "],
  [/∤/g, " does not divide "],
  [/‖\s*([^‖\n]{1,16}?)\s*‖/g, " the length of $1 "],
  [/ℂ/g, " the complex numbers "],
  [/ℝ/g, " the real numbers "],
  // Greek that appears in the prose as a NAME rather than as a value: the
  // sample space in probability, the sum sign, the torque in the physics
  // aside. A teacher says the letter out loud, so so does Pi.
  [/Ω/g, " omega "],
  [/Σ/g, " sigma "],
  [/τ/g, " tau "],
  [/ρ/g, " rho "],
  // Subscript letters. The digits were already handled; aₖ was not, and it
  // is read constantly in the sequences chapter.
  [/([A-Za-z])([ₐᵦᵧₖₓ₊])/g, (_m, base, sub) =>
    `${base} sub ${({"ₐ":"a","ᵦ":"b","ᵧ":"y","ₖ":"k","ₓ":"x","₊":"plus"})[sub]} `],
  // Circled marks used as labels on a diagram. Spoken they are either
  // "circled latin capital letter a" or nothing at all.
  [/[①❶]/g, " one "], [/[②❷]/g, " two "], [/[③❸]/g, " three "],
  [/Ⓐ/g, " A "], [/Ⓑ/g, " B "], [/Ⓒ/g, " C "],
  // A MEANS-INEQUALITY IS FOUR LETTERS, NOT TWO WORDS. "AM-GM" is read as
  // "am gm", which sounds like a hesitation.
  [/\bAM\s*[-–—]\s*GM\b/g, " A M G M "],
  // Initialisms this project uses, spelled rather than guessed at. Engines
  // read GCD as "gksd" about half the time and RSA as a word.
  [/\bGCD\b/g, " G C D "], [/\bLCM\b/g, " L C M "], [/\bHCF\b/g, " H C F "],
  [/\bRSA\b/g, " R S A "],
  [/\bSSS\b/g, " side side side "],
  [/\bSAS\b/g, " side angle side "],
  [/\bASA\b/g, " angle side angle "],
  // A non-breaking space is not a space to a speech engine, and an emoji is
  // either read out by name in the middle of a sentence or swallowed along
  // with the word beside it.
  [/\u00a0|\u202f/g, " "],
  [/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, " "],
  [/≠/g, " is not equal to "],
  [/≈/g, " is approximately "],
  [/≥/g, " is greater than or equal to "],
  [/≤/g, " is less than or equal to "],
  [/⇒/g, " implies "],
  // Function composition. The ring is silent in every engine, so
  // "g⁻¹ ∘ f⁻¹" reached the ear as two function names with nothing
  // between them, which is the one thing the line was there to say.
  [/∘/g, " composed with "],
  // An arrow means two different things in this app and the spacing says
  // which. "lim(x→0)" and "n→∞" are written tight, and the variable really
  // is approaching the value. A derivation step is written with air round
  // it, "n² = 2m + 1  →  n² is odd", and there "approaches" is nonsense.
  [/\s+→\s+/g, " gives "],
  [/→/g, " approaches "],
  [/∞/g, " infinity "],
  [/√/g, " the square root of "],
  [/±/g, " plus or minus "],
  [/∑/g, " the sum of "],
  [/∫/g, " the integral of "],
  [/∂/g, " partial "],
  [/∈/g, " in "],
  [/∪/g, " union "],
  [/∩/g, " intersection "],
  [/∅/g, " the empty set "],
  // Set braces. An engine either drops them, leaving a bare list of
  // numbers, or announces "left curly bracket". Naming the set once is
  // what a person reading the line out loud would do.
  [/\{\s*([^{}\n]{1,60}?)\s*\}/g, " the set $1 "],
  [/∴/g, " therefore "],
  // greek letters the app actually uses
  [/Δ/g, " the discriminant "],
  [/δ/g, " delta "],
  [/π/g, " pi "],
  [/θ/g, " theta "],
  [/α/g, " alpha "], [/β/g, " beta "], [/γ/g, " gamma "],
  [/λ/g, " lambda "], [/μ/g, " mu "], [/σ/g, " sigma "],
  [/φ/g, " phi "], [/ω/g, " omega "], [/ε/g, " epsilon "],
  // superscripts, single. The multi-digit run is already gone above.
  [/⁰/g, " to the zero "],
  [/¹/g, " to the first "],
  [/ˣ/g, " to the x "],
  [/ᵏ/g, " to the k "],
  [/²/g, " squared "],
  [/³/g, " cubed "],
  [/⁴/g, " to the fourth "],
  [/ⁿ/g, " to the n "],
  [/⁵/g, " to the fifth "], [/⁶/g, " to the sixth "],
  [/⁷/g, " to the seventh "], [/⁸/g, " to the eighth "], [/⁹/g, " to the ninth "],
  // subscripts read as plain numbers, so x₁ becomes "x one"
  [/₀/g, " zero "], [/₁/g, " one "], [/₂/g, " two "], [/₃/g, " three "],
  [/₄/g, " four "], [/₅/g, " five "], [/₆/g, " six "], [/₇/g, " seven "],
  [/₈/g, " eight "], [/₉/g, " nine "], [/ₙ/g, " n "], [/ᵢ/g, " i "],
  // vulgar fractions, which engines read inconsistently or not at all
  [/½/g, " one half "], [/¼/g, " one quarter "], [/¾/g, " three quarters "],
  [/⅓/g, " one third "], [/⅔/g, " two thirds "],
  // COMPARISONS RUN LATE, with the other operators, and not where they used
  // to sit above the Greek letters. Both rules demand a word character on
  // each side, and a Greek letter is not one as far as \w is concerned, so
  // run early they left the sign standing in exactly the lines that matter
  // most: "|f(x) − L| < ε" reached the ear as "the absolute value of f of x
  // minus L, epsilon", with the whole claim of the epsilon-delta definition
  // missing. Down here the Greek letters, the superscripts and the
  // subscripts are already words, so the lookarounds find what they need.
  [/([\w)\]])\s*>\s*(?=[\w(\[−+-])/g, "$1 is greater than "],
  [/([\w)\]])\s*<\s*(?=[\w(\[−+-])/g, "$1 is less than "],
  // operators, safe because these characters never appear in plain prose
  [/([\w)\]])\s*=\s*(?=[\w(\[−+-])/g, "$1 equals "],
  [/([\w)\]])\s*\+\s*(?=[\w(\[])/g, "$1 plus "],
  [/([\w)\]])\s*×\s*(?=[\w(\[])/g, "$1 times "],
  [/([\w)\]])\s*·\s*(?=[\w(\[])/g, "$1 times "],
  [/([\w)\]])\s*÷\s*(?=[\w(\[])/g, "$1 divided by "],
  [/([\w)\]])\s*\/\s*(?=[\w(\[])/g, "$1 over "],
  // the real minus sign, only where it is actually arithmetic
  [/−(?=\s*[\w(])/g, " minus "],
  [/([\w)\]])\s*-\s*(?=\d)/g, "$1 minus "],
  [/°/g, " degrees "],
  [/(\d)\s*%/g, "$1 percent "],
  // an em-dash is a pause when spoken, not a word
  [/\s*—\s*/g, ", "],
  [/…/g, ", "],
  // money and approximation, as they are actually written in this app
  [/€\s*([\d.,]+)/g, "$1 euro"],
  [/~(?=\s*\d)/g, " around "],
  // ── the catch-alls ────────────────────────────────────────────────────
  // The operator rules above all demand a word character on BOTH sides, so
  // they are safe but they miss the real lines: "p₁ × p₂ ×... × pₙ" leaves
  // an × standing beside an ellipsis, "pᵏ·(1−p)" leaves a middot beside a
  // superscript, and "t−½gt²" leaves a minus beside a fraction. Whatever
  // survives to here is arithmetic, because these characters do not appear
  // in this app's prose at all. A decorative middot belongs in a chip, not
  // in a line Pi says out loud.
  [/\s*×\s*/g, " times "],
  [/\s*·\s*/g, " times "],
  [/\s*÷\s*/g, " divided by "],
  [/\s*−\s*/g, " minus "],
  // ANYTHING RAISED OR LOWERED THAT GOT THIS FAR. The rules above all want
  // a character before them, and a handful of these sit after a tag or a
  // space where there is nothing to anchor to. Rather than leave them to be
  // swallowed, they are read in the plainest way that is still true.
  [/[ᵗᵇᵖⁱᵘ]/g, m => " to the power " + ({"ᵗ":"t","ᵇ":"b","ᵖ":"p","ⁱ":"i","ᵘ":"u"})[m] + " "],
  [/[ₐᵦᵧₖₓ]/g, m => " sub " + ({"ₐ":"a","ᵦ":"b","ᵧ":"y","ₖ":"k","ₓ":"x"})[m] + " "],
]

export function speakable(text) {
  if (!text) return ""
  let out = String(text)
  for (const [re, to] of SPEECH_MAP) out = out.replace(re, to)
  // collapse the whitespace all those insertions leave behind, and never let
  // a stray double punctuation mark survive into the voice
  return out.replace(/\s{2,}/g, " ").replace(/\s+([.,!?;:])/g, "$1").trim()
}

// ── THE SAME PASS, IN ITALIAN ────────────────────────────────────────────
// Simone: Pi's Italian voice did not even sound Italian. Part of that was
// the voice itself (see chosenItalianVoice in Coach.jsx and the Italian
// recordings in tools/say.py), and part of it was this: an Italian line went
// to the voice with its notation untouched, so "x²" and "√2" were left for
// the engine to guess at, and an Italian engine guesses badly. This map
// reads the notation the way an Italian teacher says it out loud.
// Two letters are left out of the coefficient and function rules on
// purpose: in Italian "a" and "e" are words, and "e (x + 1)" is "and", not
// a coefficient.
const IT_SUP = {"⁰":"0","¹":"1","²":"2","³":"3","⁴":"4","⁵":"5","⁶":"6","⁷":"7",
  "⁸":"8","⁹":"9","ⁿ":"n","ˣ":"x","ᵏ":"k","ᵗ":"t","ᵇ":"b","ᵖ":"p",
  "ⁱ":"i","ᵘ":"u","⁻":" meno ","⁺":" più ","⁽":" aperta ","⁾":" chiusa "}
export const SPEECH_MAP_IT = [
  [/[‘’‛]/g, "'"],
  [/[“”‟«»]/g, '"'],
  [/\s*[∎✓↯]/g, ""],
  // A point written the English way, (0,1), is read as a pair and not as
  // "zero virgola uno": in a spoken line an integer pair in brackets is a
  // point far more often than a decimal.
  [/\(\s*([−-]?\d{1,3}),\s?([−-]?\d{1,3})\s*\)/g, "($1; $2)"],
  [/\|\s*([^|\n]{1,16}?)\s*\|/g, " il valore assoluto di $1 "],
  [/\b([fghFGH])″\s*\(\s*([^()]{1,14})\s*\)/g, " $1 seconda di $2 "],
  [/\b([fghFGH])′\s*\(\s*([^()]{1,14})\s*\)/g, " $1 primo di $2 "],
  [/″/g, " seconda "],
  [/′/g, " primo "],
  [/\^/g, " elevato "],
  [/⁻¹/g, " alla meno uno "],
  [/[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿˣᵏᵗᵇᵖⁱᵘ⁻⁺⁽⁾]{2,}/g, m => " elevato alla " + m.replace(/./g, c => IT_SUP[c] || c) + " "],
  [/\bb²\s*[−-]\s*4ac\b/g, " b quadro meno quattro a c "],
  [/([A-Za-z0-9])([ᵗᵇᵖⁱᵘ])/g, (_m, b, s) => `${b} elevato alla ${IT_SUP[s]} `],
  [/([A-Za-z0-9])⁺/g, "$1 più "],
  [/([A-Za-z0-9])⁻/g, "$1 meno "],
  [/ᶜ/g, " complementare "],
  [/\bC\s*\(\s*([^(),;]{1,8})\s*[,;]\s*([^(),;]{1,8})\s*\)/g, " C di $1 e $2 "],
  [/\b([bcdklmnstABCR])\s*\(\s*([^()]{1,18}?[+\-−×·\/][^()]{1,18}?)\s*\)/g,
   (_m, co, inner) => ` ${co} per ${inner} `],
  [/\b([fghpqrvxyFGHPQXY])\s*\(\s*((?![^)]*\b[a-zà-ù]{3,}\b)[^()]{1,14})\s*\)/g,
   (_m, fn, arg) => ` ${fn} di ${arg} `],
  [/[≡≅]/g, " è congruente a "],
  [/[⟺↔]/g, " se e solo se "],
  [/[⟹⇒]/g, " implica "],
  [/∀/g, " per ogni "],
  [/∃/g, " esiste "],
  [/∧/g, " e "],
  [/∨/g, " o "],
  [/¬/g, " non "],
  [/⊥/g, " è perpendicolare a "],
  [/∤/g, " non divide "],
  [/‖\s*([^‖\n]{1,16}?)\s*‖/g, " la lunghezza di $1 "],
  [/ℂ/g, " i numeri complessi "],
  [/ℝ/g, " i numeri reali "],
  [/[ΩΩω]/g, " omega "],
  [/[Σσ]/g, " sigma "],
  [/τ/g, " tau "],
  [/ρ/g, " ro "],
  [/([A-Za-z])([ₐᵦᵧₖₓ₊])/g, (_m, base, sub) =>
    `${base} ${({"ₐ":"a","ᵦ":"b","ᵧ":"y","ₖ":"k","ₓ":"x","₊":"più"})[sub]} `],
  [/[①❶]/g, " uno "], [/[②❷]/g, " due "], [/[③❸]/g, " tre "],
  [/Ⓐ/g, " A "], [/Ⓑ/g, " B "], [/Ⓒ/g, " C "],
  [/\bMCD\b/g, " emme ci di "], [/\bmcm\b/g, " emme ci emme "],
  [/\bRSA\b/g, " erre esse a "],
  [/\bLLL\b/g, " lato lato lato "], [/\bLAL\b/g, " lato angolo lato "], [/\bALA\b/g, " angolo lato angolo "],
  [/ | /g, " "],
  [/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, " "],
  [/≠/g, " è diverso da "],
  [/≈/g, " è circa "],
  [/≥/g, " è maggiore o uguale a "],
  [/≤/g, " è minore o uguale a "],
  [/∘/g, " composta "],
  [/\s+→\s*(?=[−-]?\s*(?:∞|\d))/g, " tende a "],
  [/\s+→\s+/g, " va in "],
  [/→/g, " tende a "],
  [/∞/g, " infinito "],
  [/√/g, " radice quadrata di "],
  [/∛/g, " radice cubica di "],
  [/±/g, " più o meno "],
  [/∑/g, " la sommatoria di "],
  [/∫/g, " l'integrale di "],
  [/∂/g, " d "],
  [/∉/g, " non appartiene a "],
  [/∈/g, " appartiene a "],
  [/∪/g, " unione "],
  [/∩/g, " intersezione "],
  [/∅/g, " l'insieme vuoto "],
  [/\{\s*([^{}\n]{1,60}?)\s*\}/g, " l'insieme $1 "],
  [/∴/g, " quindi "],
  [/[Δδ]/g, " delta "],
  [/π/g, " pi greco "],
  [/θ/g, " teta "],
  [/α/g, " alfa "], [/β/g, " beta "], [/γ/g, " gamma "],
  [/λ/g, " lambda "], [/μ/g, " mi "], [/φ/g, " fi "], [/ε/g, " epsilon "],
  [/⁰/g, " alla zero "],
  [/¹/g, " alla prima "],
  [/ˣ/g, " alla x "],
  [/ᵏ/g, " alla k "],
  [/²/g, " al quadrato "],
  [/³/g, " al cubo "],
  [/⁴/g, " alla quarta "],
  [/ⁿ/g, " alla n "],
  [/⁵/g, " alla quinta "], [/⁶/g, " alla sesta "],
  [/⁷/g, " alla settima "], [/⁸/g, " all'ottava "], [/⁹/g, " alla nona "],
  [/₀/g, " 0 "], [/₁/g, " 1 "], [/₂/g, " 2 "], [/₃/g, " 3 "],
  [/₄/g, " 4 "], [/₅/g, " 5 "], [/₆/g, " 6 "], [/₇/g, " 7 "],
  [/₈/g, " 8 "], [/₉/g, " 9 "], [/ₙ/g, " n "], [/ᵢ/g, " i "],
  [/½/g, " un mezzo "], [/¼/g, " un quarto "], [/¾/g, " tre quarti "],
  [/⅓/g, " un terzo "], [/⅔/g, " due terzi "],
  [/([\w)\]])\s*>\s*(?=[\w(\[−+-])/g, "$1 è maggiore di "],
  [/([\w)\]])\s*<\s*(?=[\w(\[−+-])/g, "$1 è minore di "],
  [/([\w)\]])\s*=\s*(?=[\w(\[−+-])/g, "$1 uguale "],
  [/([\w)\]])\s*\+\s*(?=[\w(\[])/g, "$1 più "],
  [/([\w)\]])\s*×\s*(?=[\w(\[])/g, "$1 per "],
  [/([\w)\]])\s*·\s*(?=[\w(\[])/g, "$1 per "],
  [/([\w)\]])\s*÷\s*(?=[\w(\[])/g, "$1 diviso "],
  [/\be\/o\b/g, "e o"],
  [/([\w)\]])\s*\/\s*(?=[\w(\[])/g, "$1 fratto "],
  [/−(?=\s*[\w(])/g, " meno "],
  [/([\w)\]])\s*-\s*(?=\d)/g, "$1 meno "],
  [/°/g, " gradi "],
  [/(\d)\s*%/g, "$1 per cento "],
  [/\s*—\s*/g, ", "],
  [/…/g, ", "],
  [/€\s*(\d(?:[\d.,]*\d)?)/g, "$1 euro"],
  [/(\d(?:[\d.,]*\d)?)\s*€/g, "$1 euro"],
  [/~(?=\s*\d)/g, " circa "],
  [/\s*×\s*/g, " per "],
  [/\s*·\s*/g, " per "],
  [/\s*÷\s*/g, " diviso "],
  [/\s*−\s*/g, " meno "],
  [/[ᵗᵇᵖⁱᵘ]/g, m => " elevato alla " + IT_SUP[m] + " "],
  [/[ₐᵦᵧₖₓ]/g, m => " " + ({"ₐ":"a","ᵦ":"b","ᵧ":"y","ₖ":"k","ₓ":"x"})[m] + " "],
]

export function speakableIt(text) {
  if (!text) return ""
  let out = String(text)
  for (const [re, to] of SPEECH_MAP_IT) out = out.replace(re, to)
  return out.replace(/\s{2,}/g, " ").replace(/\s+([.,!?;:])/g, "$1").trim()
}
