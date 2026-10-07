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
const ASK_OPENERS = /^(which|what|whats|what's|how|where|when|why|who|find|choose|pick|give|work out|compute|calculate|solve|name|identify|select|decide|tell|predict|estimate|write|express|determine|spot|match|order|rank|true or false|say|state|read off|complete|fill)\b/i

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
const OPERAND = "(?:\\d*[A-Za-zα-ωΑ-Ω][₀-₉²³⁴ⁿ′']*|\\d+(?:[.,]\\d+)?|\\([^()]{0,28}\\)|√[0-9A-Za-z]+|π|∞|Δ)"
const OP = "[+\\-−×·⋅*/÷=≠<>≤≥≈^]"
// A negative number keeps its sign. Without SIGNED_NUM, "roots 3 and −5"
// has nothing to match the −5 with except the letter before it, and the
// reader sees "an" in prose followed by "d −5" set as an expression. The
// word-boundary guard in markMath is the other half of the same rule.
const SIGNED_NUM = "[−\\-+]?\\d+(?:[.,]\\d+)?"
const MATH_RX = new RegExp(`(${OPERAND}(?:\\s*${OP}\\s*${OPERAND})+|${SIGNED_NUM})`, "g")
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
      <span key={`${key}-m${i++}`} style={{
        fontFamily: "'DM Mono',monospace", fontSize: "0.94em", fontWeight: 700,
        color: col, whiteSpace: "nowrap",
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
function markElement(el, col, key) {
  if (!isValidElement(el) || typeof el.type !== "string" || !DATA_TAGS.has(el.type)) return el
  const txt = elementText(el)
  if (!txt || !IS_DATA.test(txt)) return el
  const own = (el.props && el.props.style) || {}
  return cloneElement(el, {
    key,
    style: {
      fontFamily: "'DM Mono',monospace", fontSize: "0.94em", fontWeight: 700,
      whiteSpace: "nowrap", color: col, ...own,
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

export default function AskBlock({ node, col, dark, ink, ink2, label = "The question" }) {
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
    fontFamily: "'Fraunces',serif", fontSize: "clamp(1.62rem,3.4vw,2.05rem)", fontWeight: 800,
    color: INK, lineHeight: 1.34, letterSpacing: "-0.012em",
  }

  const items = flatten(node, [])
  if (!isProse(items)) {
    return <>{eyebrow(label, col)}<div style={ASK}>{node}</div></>
  }

  const text = items.map(it => (typeof it === "string" ? it : "\u0001")).join("")
  const cut = splitPoint(text)
  if (cut < 0) {
    return <>{eyebrow(label, col)}<div style={ASK}>{rebuild(items, 0, text.length, col, "a")}</div></>
  }

  return (
    <>
      {eyebrow(label, col)}
      <div style={{
        fontFamily: "'Fraunces',serif", fontSize: "1.32rem", fontWeight: 500,
        color: INK, lineHeight: 1.55,
      }}>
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
