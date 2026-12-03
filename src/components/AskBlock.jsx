import { L } from "./lang"
import { Fragment, isValidElement, cloneElement } from "react"

// ─────────────────────────────────────────────────────────────────────────────
// AskBlock: how a challenge question is put on the page.
//
// A question written as one undifferentiated paragraph at a single size
// hides the ask inside itself: the scene setting, the data given and the
// thing actually being asked all look alike, so the reader has to parse the
// sentence to find out what the task is. Speech marks the question with
// intonation; writing has to mark it some other way.
//
// This component does the marking, and derives it from the prompt as
// written, so no question has to be rewritten to benefit:
//
//   SET-UP          the sentences before the ask, quieter and smaller
//   ─────
//   THE QUESTION    the ask itself, on its own line, at full size
//
// Inside both, anything that is data rather than prose (a number, an
// equation, an expression) is set in mono and in the slide's accent colour,
// so the eye can pick the figures out of the sentence without reading it
// twice.
//
// Anything that cannot be parsed confidently is rendered exactly as it
// arrives: a prompt that is already a laid-out block (its own equation
// panel, chips, a diagram) is left alone, because those are built question
// by question.
// ─────────────────────────────────────────────────────────────────────────────

// Inline tags a prose prompt is allowed to contain. Anything else (a div, an
// svg, a component) means the prompt owns its own layout and is left alone.
const INLINE = new Set(["strong", "b", "em", "i", "span", "code", "sub", "sup", "u", "mark", "small", "br"])

function flatten(node, out) {
  if (node === null || node === undefined || node === false || node === true) return out
  if (typeof node === "string" || typeof node === "number") { out.push(String(node)); return out }
  if (Array.isArray(node)) { node.forEach(n => flatten(n, out)); return out }
  if (isValidElement(node)) {
    if (node.type === Fragment) { flatten(node.props.children, out); return out }
    out.push(node)
    return out
  }
  return out
}

// THE QUESTION, AS A SENTENCE PI CAN SAY.
//
// Pi reads the ask out loud now, which means the ask has to exist as plain
// text as well as as JSX. Everything inside the prompt is walked, including
// the nested spans that carry the coloured values, so what is spoken is the
// whole question and not the bits that happened to be bare strings.
// Tags that sit INSIDE a word or carry an exponent. Everything else is a
// boundary between two things that are spoken apart, and needs a gap: a
// prompt built out of a heading, a row of chips and a sentence used to be
// read out as "3 spots in the frameleftcentrerightSwapping two of them",
// because the walk joined the pieces with nothing between them.
const GLUED = new Set(["b", "strong", "em", "i", "u", "mark", "code", "sup", "sub"])

// PI DOES NOT READ THE MATHEMATICS OUT LOUD.
//
// A prompt whose card is a heading of symbols, a row of chips and then the
// actual ask was being spoken whole, so the voice opened with "x squared
// minus nine less than zero and nine minus x squared less than zero" before
// it reached the question. Simone, on exactly that card: "non metterti a far
// leggere persino le inequalities al coach, senno sembra una macchina di
// lettura con la voce... se gli fai leggere anche le condizioni, se sono
// puramente matematiche non ha senso farle leggere al coach, si capisce poco
// e non ha senso, questo vale per ogni chapter non solo qui."
//
// So a BLOCK of the prompt that is nothing but mathematics is left on the
// card for the eye and skipped by the voice. The test is deliberately crude
// and deliberately conservative: a block with fewer than two real words in
// it is a formula. "x² − 9 < 0 and 9 − x² < 0" has one ("and") and goes;
// "both have roots x = −3 and x = 3" has four and stays, because that one is
// a sentence about the mathematics rather than the mathematics itself.
// Inline symbols inside a sentence are never touched: "solve x² + 6x = 0 for
// x" is one block with real words in it and is spoken as written.
// If the filter would leave nothing at all, as on a card that is only
// "tan(60°) = ?", the unfiltered text comes back, because a silent coach is
// worse than a clumsy one.
const BLOCK = new Set(["div", "p", "li", "ul", "ol", "section", "h1", "h2", "h3", "h4", "h5", "h6",
                       "figcaption", "blockquote", "td", "th", "tr"])
const REAL_WORDS = /[A-Za-z]{3,}/g
function speakableBlock(text) {
  const words = String(text || "").match(REAL_WORDS)
  return !!words && words.length >= 2
}

export function askText(node, { keepFormulaBlocks = false } = {}) {
  const out = []
  const gap = () => { if (out.length && !/\s$/.test(out[out.length - 1])) out.push(" ") }
  const walk = n => {
    if (n === null || n === undefined || n === false || n === true) return
    if (typeof n === "string" || typeof n === "number") { out.push(String(n)); return }
    if (Array.isArray(n)) { n.forEach(walk); return }
    if (isValidElement(n)) {
      const tag = typeof n.type === "string" ? n.type : null
      const glued = tag && GLUED.has(tag)
      // A block is measured on its own before it is allowed into the line.
      if (!keepFormulaBlocks && tag && BLOCK.has(tag)) {
        const inner = []
        const save = out.length
        walk(n.props && n.props.children)
        for (let i = save; i < out.length; i++) inner.push(out[i])
        const text = inner.join("").replace(/\s+/g, " ").trim()
        if (text && !speakableBlock(text)) out.length = save
        else { out.splice(save, 0, " "); out.push(" ") }
        return
      }
      if (!glued) gap()
      walk(n.props && n.props.children)
      if (!glued) gap()
      return
    }
  }
  walk(node)
  const said = tidy(out.join(""))
  if (said || keepFormulaBlocks) return said
  // Everything on the card was formula. Better a clumsy line than none.
  return askText(node, { keepFormulaBlocks: true })
}

// The tidying the walk used to do inline, now shared with the fallback.
// A gap inserted before punctuation reads as a pause in the wrong place.
function tidy(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;:!?%)\]])/g, "$1")
    .replace(/([(\[])\s+/g, "$1")
    .trim()
}

function isProse(items) {
  if (!items.length) return false
  let textLen = 0
  for (const it of items) {
    if (typeof it === "string") { textLen += it.length; continue }
    if (!isValidElement(it)) return false
    if (typeof it.type !== "string" || !INLINE.has(it.type)) return false
    // an inline tag may itself hold text; count it so short prompts are not
    // mistaken for empty ones
    const inner = []
    flatten(it.props && it.props.children, inner)
    textLen += inner.reduce((n, x) => n + (typeof x === "string" ? x.length : 2), 0)
  }
  return textLen >= 12
}

// A question sentence is the last sentence of the prompt when the prompt
// ends in a question mark, and otherwise a sentence opening with an
// instruction verb.
const ASK_OPENERS = /^(which|what|whats|what’s|how|where|when|why|who|find|choose|pick|give|work out|compute|calculate|solve|name|identify|select|decide|tell|predict|estimate|write|express|determine|spot|match|order|rank|true or false|say|state|read off|complete|fill)\b/i

function splitPoint(text) {
  const bounds = []
  let m
  const hard = /[.!?:;]\s+/g
  while ((m = hard.exec(text))) bounds.push({ at: m.index + m[0].length, hard: true })
  // A good many questions are one sentence with the ask hung off a comma,
  // "In RSA with primes p = 3 and q = 11, what is φ(n)?", so a comma counts
  // too, but only when what follows it actually opens an instruction.
  const soft = /,\s+/g
  while ((m = soft.exec(text))) bounds.push({ at: m.index + m[0].length, hard: false })
  if (!bounds.length) return -1
  bounds.sort((a, b) => a.at - b.at)
  const lastQ = text.lastIndexOf("?")
  let boundary = -1
  for (const b of bounds) {
    if (b.at < 14) continue                   // too little set-up to split
    if (text.length - b.at < 10) continue     // the tail is a fragment
    const tail = text.slice(b.at).trim()
    if (!b.hard) { if (ASK_OPENERS.test(tail)) boundary = b.at; continue }
    if (lastQ >= 0) { if (b.at <= lastQ) boundary = b.at }
    else if (ASK_OPENERS.test(tail)) boundary = b.at
  }
  return boundary
}

// ── Picking the data out of the prose ────────────────────────────────────────
// A coefficient belongs to the term it multiplies. The leading \d* in
// OPERAND is what lets an operand be "2x"; without it "x²+2x+5=0" splits
// into "x²+2" and "x+5=0" and the reader sees one equation typeset as two
// fragments.
// THE NAME OF A FUNCTION BELONGS TO ITS OWN CALL, AND AN EXPONENT BELONGS
// TO THE BRACKET IT SITS ON.
// Two shapes fell outside an operand and broke a single expression into
// fragments typeset two different ways. "f(x)=x²" came out as a serif f
// followed by a mono "(x)=x²", because an identifier could not be followed
// by a bracket; "(x − 4)² = 25" came out as a mono "x − 4", a serif ")² =",
// and a mono "25", because a bracketed group could not carry its own power.
// Measured over the bank: 36 of the 368 questions set an expression in two
// faces, and all 36 come back as one run. The only runs that grow into
// something word-like are P(owns a dog)=0.5 and x=R(t−sint), which are
// notation and belong in the notation face.
// The superscripts an identifier or a bracket may carry: powers, indices,
// primes, and the ⁻¹ of an inverse function.
const SUP = "[₀-₉²³⁴ⁿ′'⁰¹⁵⁶⁷⁸⁹⁻]"
// A CALL IS ONE OPERAND: ITS NAME, ITS BRACKET AND ITS POWER.
// The name may be up to four letters, because lim, sin, cos, log and ln
// are function names as much as f and g are: with a single letter allowed,
// "lim(x→2)" matched from the m and the reader saw "li" in prose followed
// by "m(x→2)" in the notation face. The lookbehind is what stops the same
// rule from biting the end of an ordinary word that happens to be followed
// by a bracket.
// SAFARI BELOW 16.4 HAS NO LOOKBEHIND, and this one lives in a string that
// `new RegExp` compiles at module load, so an old iPhone would throw here
// and take every chapter that imports AskBlock down with it. Detected once
// and dropped when it is missing: without the guard a call can also match
// at the tail of an ordinary word followed by a bracket, which is a worse
// line break, not a broken page.
const HAS_LOOKBEHIND = (() => { try { new RegExp("(?<=a)b"); return true } catch { return false } })()
const CALL_CORE = `\\d*[A-Za-zα-ωΑ-Ω]{1,4}${SUP}*\\([^()]{0,28}\\)${SUP}*`
const CALL = HAS_LOOKBEHIND ? `(?<![A-Za-zα-ωΑ-Ω])${CALL_CORE}` : CALL_CORE
const OPERAND = `(?:${CALL}|\\d*[A-Za-zα-ωΑ-Ω]${SUP}*|\\d+(?:[.,]\\d+)?|\\([^()]{0,28}\\)${SUP}*|√(?:\\([^()]{0,28}\\)|[0-9A-Za-z]+)|π|∞|Δ)`
const OP = "[+\\-−×·⋅*/÷=≠<>≤≥≈^]"
// A negative number keeps its sign. Without SIGNED_NUM, "roots 3 and −5"
// has nothing to match the −5 with except the letter before it, and the
// reader sees "an" in prose followed by "d −5" set as an expression. The
// word-boundary guard in markMath is the other half of the same rule.
const SIGNED_NUM = "[−\\-+]?\\d+(?:[.,]\\d+)?"
// A CALL ON ITS OWN COUNTS, WITH NO OPERATOR AFTER IT. "find f⁻¹(4):" had
// nothing in it for the expression branch to match, so the only thing set
// as notation was the 4, and the reader saw a serif "f⁻¹(" wrapped round a
// mono orange "4". The IS_DATA test below still applies, so a bracket with
// no number or symbol in it stays prose.
// AND AN EXPRESSION MAY OPEN ON A SIGN.
//
// Simone, on the quadratic inequality question: "da come è scritto e con i
// colori evidenziato non capisco se il meno sia appartenente alla x quadra o
// no". He is reading exactly what this regex did. OPERAND carries no sign,
// so on "−x² + 4x − 3 ≥ 0" the match began at the x: the expression went
// mono and accent-coloured from "x²" onwards and the leading minus was left
// behind in the prose face, in ink, looking like a dash in the sentence
// rather than the sign of the first term. On an inequality whose whole
// answer turns on that minus, the typography was arguing against the
// question. Counted across the bank: 41 strings where a sign is glued to a
// letter, a bracket or a root and would be orphaned the same way.
//
// The sign only counts when it is written tight against its operand, which
// is how notation is written and not how prose is: "and −5" keeps its gap
// and is still handled by SIGNED_NUM, while "−x²" is one thing. The IS_DATA
// test below still applies, so "well-known" and "x-axis" stay prose.
// AND SO MAY EVERY TERM AFTER AN OPERATOR, which is the other half of the
// same sentence: "cos(150°) = −cos(30°)" put the run's end at the equals,
// because the thing after it opens on a sign, and the minus was orphaned
// again one character further along. The sign still has to be written tight
// against its term, so "a = − b" with a gap is left as prose.
const FIRST = `[−+]?${OPERAND}`
const MATH_RX = new RegExp(`(${FIRST}(?:\\s*${OP}\\s*${FIRST})+|${CALL}|${SIGNED_NUM})`, "g")
// A run of letters joined by hyphens ("well-known", "step-by-step") matches
// the shape of an expression, so a match only counts as data when it carries
// a digit or a symbol that prose never uses.
const IS_DATA = /[\d²³⁴₀-₉=√π∫∞≤≥≠×·÷Δ]/

function markMath(text, col, key) {
  const out = []
  let last = 0, m, i = 0
  MATH_RX.lastIndex = 0
  while ((m = MATH_RX.exec(text))) {
    const hit = m[0]
    // A single letter counts as a variable, so the last letter of an ordinary
    // word could open an expression: "roots 3 and −5" matched from the d and
    // the reader saw "an" in prose followed by "d −5" set as maths.
    //
    // The tell is the whitespace. Real notation is written tight, "kx+9=0",
    // while the prose case always has a gap around the operator, "and −5". So
    // a match that begins mid-word is rejected only when it is spaced out;
    // an expression glued to the end of a word is left alone, which is what
    // keeps "x²+kx+9=0" from shattering into three pieces.
    if (/^[A-Za-zα-ωΑ-Ω]/.test(hit) && m.index > 0 &&
        /[A-Za-zα-ωΑ-Ω]/.test(text[m.index - 1]) && /\s/.test(hit)) {
      MATH_RX.lastIndex = m.index + 1
      continue
    }
    if (!IS_DATA.test(hit)) continue
    if (m.index > last) out.push(text.slice(last, m.index))
    out.push(
      // AND ON THE NARROWEST PHONE, A WRAPPED FORMULA BEATS A CLIPPED ONE.
      // nowrap is right almost everywhere: "3×2 −" on one line and "1×6" on
      // the next is unreadable. But the question card has 249px of content
      // at 320px, and an expression like f(x)=(x+3)/(x²−9) needs 262 of
      // them, so the nowrap was not holding the formula together, it was
      // cutting thirteen pixels off the end of it behind the card's own
      // overflow:hidden. kaus-nowrap-wide is the project's existing answer
      // to exactly this, and it gives way below 360px. The inline
      // whiteSpace has to go with it, because an inline style beats a class.
      <span key={`${key}-m${i++}`}
        className={breaksAtCommas(hit) ? undefined : "kaus-nowrap-wide"}
        style={{
        fontFamily: "'DM Mono',monospace", fontSize: "1.12em", fontWeight: 800,
        color: col, ...(breaksAtCommas(hit) ? { whiteSpace: "normal" } : null),
        letterSpacing: "-0.01em",
        // A MONOSPACED SPACE IS TWICE THE WIDTH OF THE ONE AROUND IT.
        // An author who writes "Solve (x − 4)² = 25" with spaces round the
        // operator is right to: that is how an equation is set. In DM Mono
        // at 1.12em those spaces come out near two thirds of an em and the
        // expression reads as "x   −   4", which looks like a mistake
        // rather than like notation. Pulled back to roughly the space the
        // surrounding serif uses, so a spaced equation is spaced and not
        // scattered. The string itself is untouched, so what Pi reads out
        // is exactly what the author wrote.
        wordSpacing: "-0.28em",
      }}>{hit}</span>
    )
    last = m.index + hit.length
  }
  if (!out.length) return text
  if (last < text.length) out.push(text.slice(last))
  return out
}

// An author who wrapped an expression in <strong> was pointing at exactly the
// thing markMath picks out of plain prose, so the two have to look the same.
// Without this the incidental numbers in a sentence ended up typeset more
// carefully than the equation the question is actually about. A colour the
// author set deliberately wins; everything else is taken over.
const DATA_TAGS = new Set(["strong", "b", "code", "em", "i"])
function elementText(el, out) {
  const acc = []
  flatten(el.props && el.props.children, acc)
  return acc.map(x => (typeof x === "string" ? x : "")).join("")
}
// <b> around an expression points at notation. <b> around a sentence that
// happens to contain notation is ordinary emphasis, and the two cannot be
// treated alike: taking over a whole sentence as a mono run that must not
// break produced a 602px question inside a 232px card, clipped at "What do
// the first three". The test is what is left when the notation is removed.
// An expression leaves punctuation behind; prose leaves words.
const PROSE_RX = /[A-Za-z\u03b1-\u03c9\u0391-\u03a9]{3,}/
function isExpression(txt) {
  if (txt.length > 34) return false
  return !PROSE_RX.test(txt.replace(MATH_RX, " "))
}
function markElement(el, col, key) {
  if (!isValidElement(el) || typeof el.type !== "string" || !DATA_TAGS.has(el.type)) return el
  const txt = elementText(el)
  if (!txt || !IS_DATA.test(txt)) return el
  if (!isExpression(txt.trim())) return el
  const own = (el.props && el.props.style) || {}
  // Same reasoning as the span above: the class, not an inline nowrap, so
  // that below 360px a formula too wide for the card wraps instead of being
  // clipped by it.
  const cls = [el.props && el.props.className, breaksAtCommas(txt) ? null : "kaus-nowrap-wide"]
    .filter(Boolean).join(" ") || undefined
  return cloneElement(el, {
    key,
    className: cls,
    style: {
      fontFamily: "'DM Mono',monospace", fontSize: "1.12em", fontWeight: 800,
      ...(breaksAtCommas(txt) ? { whiteSpace: "normal" } : null),
      color: col, letterSpacing: "-0.01em", wordSpacing: "-0.28em", ...own,
    },
  })
}

// Rebuild a run of the flattened prompt between two character offsets, where
// every item that is not text counts as a single character.
function rebuild(items, from, to, col, tag) {
  const out = []
  let pos = 0
  items.forEach((it, idx) => {
    if (typeof it === "string") {
      const s = Math.max(from, pos), e = Math.min(to, pos + it.length)
      if (e > s) {
        const piece = it.slice(s - pos, e - pos)
        const marked = markMath(piece, col, `${tag}-${idx}`)
        if (Array.isArray(marked)) out.push(<Fragment key={`${tag}-${idx}`}>{marked}</Fragment>)
        else out.push(marked)
      }
      pos += it.length
    } else {
      if (pos >= from && pos < to) out.push(<Fragment key={`${tag}-${idx}`}>{markElement(it, col, `${tag}-${idx}`)}</Fragment>)
      pos += 1
    }
  })
  return out
}

// ── The given ────────────────────────────────────────────────────────────────
// A question about an equation that does not show the equation is a question
// you answer by scrolling. The thing being worked on is printed three or four
// blocks higher, in the step column or the worked line above, and by the time
// the reader has the options in front of them it is off the top of the
// screen. They scroll up to read it, scroll down to pick, and hold the
// algebra in their head in between.
//
// `given` puts it back inside the card, directly under the label and above
// the ask, at a size that can be read at a glance beside the options. A
// string, or an array of strings for a system or a worked line and its
// result.
export function Given({ given, col, dark }) {
  if (!given) return null
  const lines = Array.isArray(given) ? given : [given]
  if (!lines.length) return null
  return (
    <div style={{
      border: `2px solid ${col}`,
      background: dark ? `${col}18` : `${col}0c`,
      borderRadius: 13, padding: "0.75rem 1rem", marginBottom: "0.75rem",
      // STRETCH, not center. Each line already centres its own text, so
      // stretching changes nothing for the ordinary case of two equations.
      // What it fixes is a `given` that is a NODE rather than a string: a
      // centred flex item shrinks to its content, so a grid handed in here
      // resolved its own `width:100%` against a width it was itself
      // defining, collapsed to one narrow column and printed four systems
      // in a 115px strip down the middle of the card.
      display: "flex", flexDirection: "column", gap: "0.2rem", alignItems: "stretch",
    }}>
      {lines.map((l, i) => (
        <div key={i} style={{
          fontFamily: "'DM Mono',monospace",
          // Big on purpose. This is the object the question is about, so it
          // outranks the sentence asking about it.
          fontSize: i === 0 ? "clamp(1.5rem,3.2vw,1.95rem)" : "clamp(1.3rem,2.8vw,1.68rem)",
          fontWeight: 800, letterSpacing: "-0.01em", lineHeight: 1.35,
          color: dark ? "#e8e0d4" : "#1a1814", textAlign: "center",
        }}>{l}</div>
      ))}
    </div>
  )
}

// ── splitAsk ──────────────────────────────────────────────────────
// The same split AskBlock performs, handed back as two nodes instead of
// rendered. A question is usually a situation followed by the thing being
// asked, and those two want different voices: the situation is Pi talking,
// and belongs in a speech bubble where it is obvious who is saying it; the
// ask is the card's own line. Rendering them as one block made the setup a
// small grey caption floating above the question with nothing to say whose
// words it was.
//
// `setup` is null when the prompt has no such split, in which case the whole
// node is the ask.
// A detected expression is set nowrap so a formula never breaks mid-symbol:
// "3×2 −" on one line and "1×6" on the next is unreadable. But a COMMA
// SEPARATED LIST of little expressions, "a=3, b=1, c=6, d=2", is not one
// expression, it is four, and holding four of them on one unbreakable line
// is how a prompt runs off the side of a 360px phone with nowhere legal to
// break.
//
// The comma has to be at the TOP LEVEL to count. A comma inside brackets
// binds rather than separates: "(3, 5)" is one point, "(−∞, −2) ∪ [3, ∞)"
// is one answer and "C(n, k)" is one symbol, and letting any of those come
// apart at the comma would be worse than the overflow this is fixing.
const breaksAtCommas = (t) => {
  if (typeof t !== "string") return false
  let depth = 0
  for (let i = 0; i < t.length - 1; i++) {
    const c = t[i]
    if (c === "(" || c === "[" || c === "{") depth += 1
    else if (c === ")" || c === "]" || c === "}") depth -= 1
    else if (c === "," && depth <= 0 && /\s/.test(t[i + 1])) return true
  }
  return false
}

// THE SPLIT IS OFF. It cut every question into a set-up and an ask, and the
// eight modules that call this rendered the set-up in a paler, smaller block
// above the question, often beside a Pi sprite, which read as a second voice
// saying something before the question started. Simone, repeatedly and about
// several different slides: "se ce ne sono altre cosi sconnesse con la
// scritta del messaggio del coach prima sbiadito e piccolo e brutto cosi
// cambiale e migliorale totalmente, voglio che la compatti alla domanda e che
// la scrivi come la stessa, cosi organizzi anche meglio lo spazio."
//
// So a prompt is one block now. The situation and the thing being asked are
// the same object, in the same type, and the space the two blocks used to
// take between them is back. The `setup` key stays in the return so the call
// sites keep working; it is simply always null.
export function splitAsk(node, col) {
  const items = flatten(node, [])
  if (!isProse(items)) return { setup: null, ask: node }
  const text = items.map(it => (typeof it === "string" ? it : "\u0001")).join("")
  return { setup: null, ask: rebuild(items, 0, text.length, col, "a") }
}

export default function AskBlock({ node, col, dark, ink, ink2, given, lead, label }) {
  if (label == null) label = L("The question", "La domanda")
  const INK = ink || (dark ? "#e8e0d4" : "#1a1814")

  // Splitting the set-up off as its own captioned block is the wrong tool.
  // Giving it a separate eyebrow, a muted grey, a smaller size and a rule
  // underneath turns it into a caption, and captions get skipped, so the
  // reader jumps straight to the big bold line and throws away the numbers
  // the ask depends on.
  //
  // One block, one label, no divider. The set-up keeps the question's own
  // typeface and full ink at nearly the ask's size, so it reads as the
  // opening of the question rather than as a note about it; the ask still
  // lands on its own line, but is marked by weight and an accent rule beside
  // it instead of by being cut off from what comes before.
  const eyebrow = (text, c) => (!text ? null : (
    <div style={{
      // This label tells the reader what they are looking at, and it sits
      // above a question set at 1.62rem and up, so a smaller size reads as
      // decoration rather than as a heading. It keeps that size and weight.
      //
      // What it gave up is the accent colour. Most of these cards sit
      // directly under a challenge banner whose own label is uppercase mono
      // in the same accent, so the reader met two identical-looking headings
      // fifty pixels apart, each announcing the same arriving question. The
      // banner names the kind of moment and keeps the colour; this one names
      // a part of the card and is set in ink, so the pair reads as a heading
      // and a sub-heading rather than as the same shout twice.
      fontFamily: "'DM Mono',monospace", fontSize: "0.92rem", fontWeight: 800,
      letterSpacing: "0.15em", textTransform: "uppercase", marginBottom: "0.5rem",
      color: ink2 || (dark ? "#9e9080" : "#4a4540"), opacity: 0.9,
    }}>{text}</div>
  ))
  const ASK = {
    fontFamily: "'Fraunces',serif", fontSize: "clamp(1.5rem,3.3vw,1.95rem)", fontWeight: 800,
    color: INK, lineHeight: 1.34, letterSpacing: "-0.012em",
  }
  // THE HAND-OVER FROM THE LESSON, AS THE FIRST LINE OF THE QUESTION.
  // Modules used to render it above the card, with an avatar and a speaker
  // button of its own, so one question arrived as two blocks. It comes in as
  // `lead` now and is set exactly like the set-up below: same face, same
  // size, same ink, directly under the label and above the ask.
  const SETUP = {
    fontFamily: "'Fraunces',serif", fontSize: "1.2rem", fontWeight: 500,
    color: INK, lineHeight: 1.5,
  }
  const LEAD = lead ? <div style={{ ...SETUP, marginBottom: "0.4rem" }}>{lead}</div> : null

  const items = flatten(node, [])
  if (!isProse(items)) {
    return <>{eyebrow(label, col)}{LEAD}<Given given={given} col={col} dark={dark}/><div style={ASK}>{node}</div></>
  }

  const text = items.map(it => (typeof it === "string" ? it : "\u0001")).join("")
  const cut = splitPoint(text)
  if (cut < 0) {
    return <>{eyebrow(label, col)}{LEAD}<Given given={given} col={col} dark={dark}/><div style={ASK}>{rebuild(items, 0, text.length, col, "a")}</div></>
  }

  return (
    <>
      {eyebrow(label, col)}
      {LEAD}
      <Given given={given} col={col} dark={dark}/>
      <div style={SETUP}>
        {rebuild(items, 0, cut, col, "s")}
      </div>
      <div style={{
        ...ASK, marginTop: "0.55rem", paddingLeft: "0.75rem",
        borderLeft: `3px solid ${col}`,
      }}>
        {rebuild(items, cut, text.length, col, "a")}
      </div>
    </>
  )
}
