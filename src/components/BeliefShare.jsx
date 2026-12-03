// BeliefShare.jsx: the one thing in here somebody would actually post.
//
// WHY THIS AND NOT A SCORE. Every learning app ends in a number, and a
// number is the least shareable object there is: it says nothing about the
// person holding it and nothing about the thing that produced it. What this
// app has instead is a list of sentences in the reader's own voice, found by
// watching which wrong options they chose, and a sentence like "a
// discriminant cannot come out negative, so I take whichever sign makes it
// positive" is interesting to a stranger in a way that "rating 1180" never
// is. It is also an advertisement that cannot be written: the proof that the
// app does something unusual IS the content of the card.
//
// WHAT IT WILL NOT DO. It invents nothing. Every line on the image is a
// belief that is actually on the reader's record, in the words the record
// already holds, and the card refuses to exist before there is one. No
// score, no rank, no streak, no invented statistic. Nothing is uploaded: the
// image is drawn in the page, on a canvas, and goes nowhere until the reader
// presses one of the two buttons that send it somewhere.
//
// WHY A CANVAS AND NOT A SCREENSHOT OF THE PAGE. A screenshot of a scrolling
// UI is a bad object: wrong shape, wrong density, full of chrome that means
// nothing outside the app. This is drawn as a poster at 1080 by 1350, which
// is the portrait shape every feed accepts, with the typography of the site
// and nothing on it that is not the argument.
import { L, isIt } from "./lang"
import { useState, useRef, useEffect, useMemo, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { getBeliefs } from "./useMisconceptions"
import { getMisconception } from "./misconceptions"
import { useBeliefText } from "./useBeliefText"
import { skillLabel } from "./skillLabel"
import { siteRoot } from "./routes"
import { PAL } from "./ui"
import { textSafe } from "./PlayCard"
import KausMark from "./KausMark"

const W = 1080, H = 1350
const PAD = 86
const SERIF = "Fraunces"
const MONO = "DM Mono"
const MAX_ITEMS = 4
const WORDS = ["no", "One", "Two", "Three", "Four", "Five", "Six", "Seven",
  "Eight", "Nine", "Ten", "Eleven", "Twelve"]
function count(n) { return WORDS[n] || String(n) }
// The same, in Italian, for the card's headline.
const WORDS_IT = ["Nessuna", "Una", "Due", "Tre", "Quattro", "Cinque", "Sei", "Sette", "Otto",
                  "Nove", "Dieci", "Undici", "Dodici"]
function countIt(n) { return WORDS_IT[n] || String(n) }
function headIt(n, all) {
  if (all > n) return `${countIt(n)} delle ${countIt(all).toLowerCase()} idee che Kaus mi ha sorpreso ad avere.`
  return n === 1 ? "Un'idea che Kaus mi ha sorpreso ad avere." : `${countIt(n)} idee che Kaus mi ha sorpreso ad avere.`
}

// ── reading the record ───────────────────────────────────────────────────────
// Live beliefs first, strongest first, because those are the ones still
// costing something. Closed ones come after and are labelled closed: a case
// that was made and then shut is worth showing, and hiding it would turn the
// card into a complaint rather than a record.
export function cardBeliefs() {
  let all = []
  try { all = getBeliefs() } catch { all = [] }
  const rows = []
  for (const b of all) {
    const m = getMisconception(b.id)
    if (!m || !m.you) continue
    rows.push({
      id: b.id, you: m.you, but: m.but || "", skill: m.skill,
      closed: b.status === "retired", strength: b.strength || 0,
      lastHit: b.lastHit ? new Date(b.lastHit).getTime() : 0,
    })
  }
  const live = rows.filter(r => !r.closed).sort((a, b) => b.strength - a.strength || b.lastHit - a.lastHit)
  const shut = rows.filter(r => r.closed).sort((a, b) => b.lastHit - a.lastHit)
  return { live, shut, items: [...live, ...shut].slice(0, MAX_ITEMS) }
}

// ── canvas helpers ───────────────────────────────────────────────────────────
// Letter spacing on a canvas context is still not safe to assume, so the
// tracked lines are drawn a character at a time. Every tracked string on
// this card is short, so the cost is nothing.
function trackedWidth(ctx, text, sp) {
  let w = 0
  for (const ch of text) w += ctx.measureText(ch).width + sp
  return w - (text.length ? sp : 0)
}
function drawTracked(ctx, text, x, y, sp) {
  let cx = x
  for (const ch of text) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + sp }
  return cx - sp
}
function wrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/)
  const lines = []
  let line = ""
  for (const w of words) {
    const next = line ? line + " " + w : w
    if (ctx.measureText(next).width > maxW && line) { lines.push(line); line = w }
    else line = next
  }
  if (line) lines.push(line)
  return lines
}
function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}
// A soft wash, built from radial gradients rather than a blur filter, which
// is the one canvas feature old Safari does not have.
function wash(ctx, x, y, r, hex, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, hex + alpha)
  g.addColorStop(1, hex + "00")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
}

export async function loadFonts() {
  if (!document.fonts) return
  const want = [
    `700 64px "${SERIF}"`, `500 36px "${SERIF}"`, `italic 500 36px "${SERIF}"`,
    `400 30px "${SERIF}"`, `italic 400 28px "${SERIF}"`,
    `500 24px "${MONO}"`, `400 22px "${MONO}"`,
  ]
  try { await Promise.all(want.map(f => document.fonts.load(f, "Agj0"))) } catch {}
  try { await document.fonts.ready } catch {}
}

// ── the poster ───────────────────────────────────────────────────────────────
export function drawCard(canvas, items, totals, host) {
  const ctx = canvas.getContext("2d")
  canvas.width = W; canvas.height = H
  ctx.textBaseline = "alphabetic"

  // paper
  ctx.fillStyle = PAL.paper; ctx.fillRect(0, 0, W, H)
  wash(ctx, 150, 110, 760, PAL.warm, "1c")
  wash(ctx, W - 90, H - 140, 820, PAL.sage, "16")
  wash(ctx, W - 160, 60, 420, PAL.sand, "14")

  // the plate: a hairline frame, so the image reads as an object and not as
  // a screenshot with the edges cropped off
  ctx.strokeStyle = PAL.ink + "1a"; ctx.lineWidth = 2
  roundRect(ctx, 26, 26, W - 52, H - 52, 26); ctx.stroke()

  let y = PAD + 46

  // ── the mark and the name ──
  // The mark is the therefore sign, three dots, drawn as geometry for the
  // same reason KausMark.jsx draws it that way: as a glyph it is dust.
  const dotR = 7, dx = PAD + 10, dy = y - 26
  ctx.fillStyle = PAL.clay
  for (const [ox, oy] of [[13, 4.6], [4.6, 18.4], [21.4, 18.4]]) {
    ctx.beginPath(); ctx.arc(dx + ox * 1.25, dy + oy * 1.25, dotR, 0, Math.PI * 2); ctx.fill()
  }
  ctx.font = `800 40px "${SERIF}", Georgia, serif`
  ctx.fillStyle = PAL.ink
  drawTracked(ctx, "KAUS", PAD + 56, y, 4)

  // THE NAME ON THE CARD.
  // It said THE MAP OF WHAT I BELIEVE, which is a label describing the
  // contents, and a describing label is the one thing a poster does not
  // need: the headline under it already says what is on it. Simone asked
  // for the name to be worth a lot more than that.
  // A card is an object, so it wants the name of an object, and this
  // project already has the right word for the thing a reader's own
  // sentences are kept in: the file. First person, because the whole card
  // is in the first person, and because "the file on me" is the one phrase
  // here that makes somebody want to read the rest.
  ctx.font = `400 23px "${MONO}", monospace`
  ctx.fillStyle = PAL.ink3
  const rightLabel = L("THE FILE ON ME", "IL MIO FASCICOLO")
  const rw = trackedWidth(ctx, rightLabel, 3.2)
  drawTracked(ctx, rightLabel, W - PAD - rw, y - 4, 3.2)

  y += 26
  ctx.strokeStyle = PAL.line; ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(PAD, y); ctx.lineTo(W - PAD, y); ctx.stroke()

  // ── the headline ──
  y += 86
  const n = items.length
  const word = isIt() ? (n === 1 && !(totals.live + totals.shut > n) ? "Un'idea" : countIt(n)) : count(n)
  ctx.font = `700 64px "${SERIF}", Georgia, serif`
  const headMax = W - PAD * 2
  // A card that shows four of eight says four OF EIGHT. Printing "four"
  // over a record of eight would be the one dishonest line on the poster,
  // and the true version is the better sentence anyway.
  const all = totals.live + totals.shut
  const head = isIt() ? headIt(n, all) : all > n
    ? `${word} of the ${count(all).toLowerCase()} ideas Kaus caught me holding.`
    : `${word} ${n === 1 ? "idea" : "ideas"} Kaus caught me holding.`
  const headLines = wrap(ctx, head, headMax)
  for (const line of headLines) {
    // the count is the one coloured word, and only where it starts the line
    if (line.startsWith(word + " ")) {
      ctx.fillStyle = PAL.clay
      ctx.fillText(word, PAD, y)
      const off = ctx.measureText(word + " ").width
      ctx.fillStyle = PAL.ink
      ctx.fillText(line.slice(word.length + 1), PAD + off, y)
    } else {
      ctx.fillStyle = PAL.ink
      ctx.fillText(line, PAD, y)
    }
    y += 74
  }

  // ── the line that explains what is on the card ──
  y += 4
  ctx.font = `400 23px "${MONO}", monospace`
  ctx.fillStyle = PAL.ink2
  drawTracked(ctx, L("NOT ANSWERS I GOT WRONG.", "NON RISPOSTE SBAGLIATE."), PAD, y, 3)
  y += 34
  ctx.fillStyle = PAL.clay
  drawTracked(ctx, L("SENTENCES I WAS ACTING ON.", "FRASI SU CUI AGIVO."), PAD, y, 3)

  // ── the beliefs ──
  const listTop = y + 56
  const footTop = H - PAD - 96
  const avail = footTop - listTop - 24
  const textW = W - PAD * 2 - 34

  // AUTO-FIT, BOTH WAYS. The reader's own sentences are never shortened, so
  // the type moves instead: the largest size that fits is the one used. It
  // grows as well as shrinks, because a card carrying one sentence and a
  // card carrying four are different posters, and setting the single
  // sentence at the size of four of them would leave two thirds of the
  // paper empty for no reason.
  // ONE BELIEF GETS THE ANSWER PRINTED UNDER IT. A card with a single
  // sentence on it has room, and the sentence that breaks the belief is the
  // most interesting thing this app owns: it turns the poster from a
  // confession into the demonstration. With two or more there is no room
  // for four refutations, and printing one of them would be arbitrary.
  const solo = items.length === 1 && items[0].but ? items[0].but : null
  const SOLO_SIZE = 30, SOLO_LH = 42
  let soloLines = []
  if (solo) {
    ctx.font = `400 ${SOLO_SIZE}px "${SERIF}", Georgia, serif`
    soloLines = wrap(ctx, solo, textW)
  }
  const soloH = solo ? 58 + soloLines.length * SOLO_LH : 0

  const LADDER = [62, 56, 50, 45, 41, 38, 35, 32, 29, 26, 24]
  let size = 24, lh = 32, gap = 34, layout = null, totalH = 0
  for (const s of LADDER) {
    const l = Math.round(s * 1.3)
    const g = Math.max(30, Math.round(s * 0.92))
    ctx.font = `italic 500 ${s}px "${SERIF}", Georgia, serif`
    const blocks = items.map(it => wrap(ctx, it.you, textW))
    const total = blocks.reduce((acc, b) => acc + 34 + b.length * l, 0)
      + g * (items.length - 1) + soloH
    if (total <= avail || s === LADDER[LADDER.length - 1]) {
      size = s; lh = l; gap = g; layout = blocks; totalH = total; break
    }
  }
  // Whatever is left over after the largest fitting size is shared out: a
  // little into the gaps, the rest above and below, so the column sits in
  // the middle of the paper rather than hanging from the top of it.
  const spare = Math.max(0, avail - totalH)
  if (items.length > 1) {
    const extra = Math.min(34, spare / (items.length - 1) * 0.55)
    gap += extra
    totalH += extra * (items.length - 1)
  }

  let iy = listTop + Math.max(0, (avail - totalH) / 2)
  items.forEach((it, i) => {
    const lines = layout[i]
    const blockH = 34 + lines.length * lh
    // the rule down the left edge, one per belief
    ctx.fillStyle = (it.closed ? PAL.sage : PAL.clay) + (it.closed ? "55" : "")
    roundRect(ctx, PAD, iy - 22, 5, blockH + 6, 3); ctx.fill()

    // eyebrow: the number, the skill it corrupts, and whether it is shut
    ctx.font = `500 22px "${MONO}", monospace`
    ctx.fillStyle = it.closed ? PAL.sage : PAL.clay
    const num = String(i + 1).padStart(2, "0")
    let ex = drawTracked(ctx, num, PAD + 34, iy, 3)
    ctx.fillStyle = PAL.ink3
    ex = drawTracked(ctx, "  ·  " + String(skillLabel(it.skill) || "").toUpperCase(), ex, iy, 3)
    if (it.closed) {
      ctx.font = `500 19px "${MONO}", monospace`
      const t = "CLOSED"
      const tw = trackedWidth(ctx, t, 3)
      ctx.fillStyle = PAL.sage + "1f"
      roundRect(ctx, ex + 18, iy - 20, tw + 26, 30, 15); ctx.fill()
      ctx.fillStyle = PAL.sage
      drawTracked(ctx, t, ex + 31, iy, 3)
    }

    // the sentence, in the reader's own words, untouched
    ctx.font = `italic 500 ${size}px "${SERIF}", Georgia, serif`
    ctx.fillStyle = it.closed ? PAL.ink2 : PAL.ink
    let ly = iy + 34 + size * 0.82
    for (const line of lines) { ctx.fillText(line, PAD + 34, ly); ly += lh }
    iy += blockH + gap

    // the refutation, on a single-belief card only
    if (solo && i === 0) {
      ctx.font = `500 21px "${MONO}", monospace`
      ctx.fillStyle = PAL.clay
      drawTracked(ctx, L("WHAT BREAKS IT", "COSA LA SMONTA"), PAD + 34, iy + 4, 3)
      ctx.font = `400 ${SOLO_SIZE}px "${SERIF}", Georgia, serif`
      ctx.fillStyle = PAL.ink2
      let sy = iy + 58 + SOLO_SIZE * 0.78
      for (const line of soloLines) { ctx.fillText(line, PAD + 34, sy); sy += SOLO_LH }
      iy += soloH
    }
  })

  // ── the foot ──
  ctx.strokeStyle = PAL.line; ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(PAD, footTop); ctx.lineTo(W - PAD, footTop); ctx.stroke()

  ctx.font = `italic 400 29px "${SERIF}", Georgia, serif`
  ctx.fillStyle = PAL.ink2
  ctx.fillText(L("A mistake is what shows. A kaus is what made it show.", "Un errore è ciò che si vede. Un kaus è ciò che l'ha fatto vedere."), PAD, footTop + 50)

  ctx.font = `400 23px "${MONO}", monospace`
  ctx.fillStyle = PAL.ink3
  const tally = totals.shut > 0
    ? L(`${totals.live} open · ${totals.shut} closed · ${host}`, `${totals.live} aperte · ${totals.shut} chiuse · ${host}`)
    : L(`${totals.live} on file · ${host}`, `${totals.live} nel fascicolo · ${host}`)
  drawTracked(ctx, tally, PAD, footTop + 90, 3)
  // A DATE IS WHAT MAKES IT A RECORD RATHER THAN A SLOGAN.
  // The same four sentences posted in March and in November are two
  // different claims about somebody, and the card had no way of saying
  // which one it was. It is also the line that makes a second card, months
  // later, worth making.
  const stamp = (() => {
    try {
      return new Date().toLocaleDateString(L("en-GB", "it-IT"),
        { day: "numeric", month: "long", year: "numeric" })
    } catch { return "" }
  })()
  if (stamp) {
    const sw = trackedWidth(ctx, stamp, 3)
    drawTracked(ctx, stamp, W - PAD - sw, footTop + 90, 3)
  }
}

// The words, for the people who would rather paste text than an image, and
// for the share sheet's own body on the platforms that take one.
export function cardText(items, totals, url) {
  const n = items.length
  const all = totals.live + totals.shut
  const head = isIt() ? headIt(n, all) + " Non risposte sbagliate, frasi su cui agivo." : (all > n
    ? `${count(n)} of the ${count(all).toLowerCase()} ideas Kaus caught me holding.`
    : `${count(n)} ${n === 1 ? "idea" : "ideas"} Kaus caught me holding.`)
    + " Not answers I got wrong, sentences I was acting on."
  const list = items.map((it, i) => `${i + 1}. ${it.you}${it.closed ? L(" (closed)", " (chiusa)") : ""}`).join("\n")
  return `${head}\n\n${list}\n\n${url}`
}

// ── the surfaces ─────────────────────────────────────────────────────────────
// Two of them, because the two places a reader meets their own beliefs are
// the card on the home page and the map. The sheet itself is the same one.
//
// ShareCardAction renders nothing of its own: it hands a function to the
// caller and lets the caller draw the button in whatever the surrounding
// surface uses, which is how the home page gets a house button and the map
// gets a small one without either of them importing the other's styles.
export function ShareCardAction({ render }) {
  // THE BUTTON NEVER APPEARED ON THE HOME PAGE, AND THE REASON IS THE BUG
  // THIS PROJECT HAS ALREADY WRITTEN DOWN TWICE.
  // cardBeliefs() reads getMisconception, which is lazy: a belief whose
  // chapter file has not landed yet has no sentence, so it is skipped, so
  // the list is empty, so this returns null. The memo's only dependency
  // was `open`, which cannot change while there is no button to press, so
  // the empty answer from the first render was the permanent one. The
  // sheet next door works because it waits for the text and puts that in
  // its deps. So does this, now.
  const [open, setOpen] = useState(false)
  let myIds = []
  try { myIds = (getBeliefs() || []).map(b => b.id) } catch { myIds = [] }
  const ready = useBeliefText(myIds)
  const read = useMemo(() => cardBeliefs(), [open, ready])
  if (!read.items.length) return null
  return (
    <>
      {render(() => setOpen(true))}
      <AnimatePresence>
        {open && <ShareSheet items={read.items}
          totals={{ live: read.live.length, shut: read.shut.length }}
          onClose={() => setOpen(false)}/>}
      </AnimatePresence>
    </>
  )
}

export default function BeliefShare({ narrow }) {
  const [open, setOpen] = useState(false)
  // The card prints the sentences, so it fetches them rather than trusting
  // the screen around it to have done so: ready is part of the memo key, so
  // the card is built once the wordings are actually here.
  let myIds = []
  try { myIds = (getBeliefs() || []).map(b => b.id) } catch { myIds = [] }
  const ready = useBeliefText(myIds)
  const read = useMemo(() => cardBeliefs(), [open, ready])
  const items = read.items
  const totals = { live: read.live.length, shut: read.shut.length }

  if (!items.length) return null

  return (
    <>
      {/* A BUTTON NOBODY PRESSES IS A BUTTON NOBODY UNDERSTOOD.
          It was a small outlined pill in the quietest voice on the screen,
          pushed to the right-hand end of a row whose other half was a
          count, and nothing anywhere said what pressing it would do.
          Simone asked for both halves of that: the button properly made,
          and a real line explaining it.
          So it is a control with a mark on it, at the size of something
          worth pressing, and the line under it says what comes out: an
          object, in the reader's own words, that they can keep. The line
          deliberately does not say "nothing is uploaded" even though that
          is the other true thing about it, because the sheet it opens says
          exactly that at the moment it matters, which is the moment of
          sending. */}
      <div style={{ display: "flex", alignItems: "center", gap: ".7rem", flexWrap: "wrap",
        padding: narrow ? ".1rem .1rem .45rem" : ".1rem .2rem .55rem" }}>
        <span style={{ fontFamily: `'${MONO}',monospace`, fontSize:"max(12.4px, .86rem)", letterSpacing: ".09em",
          textTransform: "uppercase", color: PAL.ink2, fontWeight: 700 }}>
          {totals.live > 0
            ? L(`${totals.live} open${totals.shut ? `, ${totals.shut} closed` : ""}`, `${totals.live} aperte${totals.shut ? `, ${totals.shut} chiuse` : ""}`)
            : L(`${totals.shut} closed`, `${totals.shut} chiuse`)}
        </span>
        {/* ON A PHONE IT STOPPED TAKING A ROW OF ITS OWN. Full width under
            the count, the control and its line came to a hundred and sixty
            pixels before the first belief, on the one screen whose whole
            point is the list of them. The control sits beside the count now,
            with a shorter label that still says what it makes, and the line
            explaining it goes under both, full width, where it costs one row
            instead of two. The line is what makes it fit: at 46ch it is 322
            pixels wide, so a column holding the button AND the line could
            never share a 358 pixel row with anything. Nothing is demoted: it
            is the same control at the same size, in the same colour. */}
        <div style={{ marginLeft: "auto", display: "flex",
                      flexDirection: "column", alignItems: "flex-end",
                      gap: ".3rem", minWidth: 0, flex: "0 1 auto" }}>
          <motion.button type="button" onClick={() => setOpen(true)}
            whileHover={{ y: -2, boxShadow: `0 12px 28px ${PAL.clay}3d` }}
            whileTap={{ y: 0, scale: 0.99 }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
            style={{ cursor: "pointer", borderRadius: 999, minHeight: 46,
              display: "inline-flex", alignItems: "center", gap: ".55rem",
              justifyContent: narrow ? "center" : undefined,
              border: `1.5px solid ${PAL.clay}`,
              background: `linear-gradient(150deg, ${PAL.clay}24, ${PAL.card} 76%)`,
              color: textSafe(PAL.clay), boxShadow: `0 4px 14px ${PAL.clay}1f`,
              padding: ".5rem 1.15rem", fontFamily: `'${SERIF}',serif`, fontSize: "1.04rem",
              fontWeight: 800, letterSpacing: "-0.01em" }}>
            <KausMark color={textSafe(PAL.clay)} size={0.62} />
            {narrow ? <>{L("Make a card", "Fanne una scheda")} &rarr;</> : <>{L("Make a card of these", "Fanne una scheda")} &rarr;</>}
          </motion.button>
          {!narrow && (
            <span style={{ fontSize: ".92rem", color: PAL.ink2, lineHeight: 1.45,
                           textAlign: "right", maxWidth: "46ch" }}>
              {L(<>One image with {totals.live + totals.shut === 1 ? "that sentence" : "these sentences"}{" "}
              on it, in your own words, to keep or to send.</>, <>Un'immagine con {totals.live + totals.shut === 1 ? "quella frase" : "queste frasi"},{" "}
              con parole tue, da tenere o da mandare.</>)}
            </span>
          )}
        </div>
        {narrow && (
          <span style={{ flex: "1 1 100%", fontSize: ".92rem", color: PAL.ink2,
                         lineHeight: 1.45, marginTop: "-.15rem" }}>
            {L(<>One image with {totals.live + totals.shut === 1 ? "that sentence" : "these sentences"}{" "}
            on it, in your own words, to keep or to send.</>, <>Un'immagine con {totals.live + totals.shut === 1 ? "quella frase" : "queste frasi"},{" "}
            con parole tue, da tenere o da mandare.</>)}
          </span>
        )}
      </div>
      <AnimatePresence>
        {open && <ShareSheet items={items} totals={totals} onClose={() => setOpen(false)}/>}
      </AnimatePresence>
    </>
  )
}

function ShareSheet({ items, totals, onClose }) {
  const [url, setUrl] = useState("")
  const [blob, setBlob] = useState(null)
  const [said, setSaid] = useState("")
  const host = typeof location !== "undefined" ? location.host.replace(/^www\./, "") : ""
  const link = siteRoot()

  useEffect(() => {
    let dead = false
    const cv = document.createElement("canvas")
    ;(async () => {
      await loadFonts()
      if (dead) return
      drawCard(cv, items, totals, host || "kaus")
      cv.toBlob(b => {
        if (dead) return
        if (b) { setBlob(b); setUrl(URL.createObjectURL(b)) }
        else setUrl(cv.toDataURL("image/png"))
      }, "image/png")
    })()
    return () => { dead = true }
  }, [items, totals, host])

  useEffect(() => () => { if (url.startsWith("blob:")) URL.revokeObjectURL(url) }, [url])

  // ── keyboard ───────────────────────────────────────────────────────────
  // Escape closes it, because a layer over the whole screen that only one
  // small button can dismiss is a trap. Tab stays inside it, because a
  // dialog whose focus walks out behind the backdrop is the same trap with
  // the lights off: the reader goes on tabbing through a page they cannot
  // see and cannot reach. Focus lands on the panel when it opens and goes
  // back to whatever opened it when it closes.
  const panel = useRef(null)
  const opener = useRef(null)
  useEffect(() => {
    opener.current = document.activeElement
    const el = panel.current
    if (el) el.focus()
    const onKey = e => {
      if (e.key === "Escape") { onClose(); return }
      if (e.key !== "Tab" || !panel.current) return
      const able = [...panel.current.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
        .filter(n => !n.disabled && n.offsetParent !== null)
      if (!able.length) { e.preventDefault(); return }
      const first = able[0], last = able[able.length - 1]
      const here = document.activeElement
      if (e.shiftKey && (here === first || here === panel.current)) {
        e.preventDefault(); last.focus()
      } else if (!e.shiftKey && here === last) {
        e.preventDefault(); first.focus()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      const back = opener.current
      if (back && typeof back.focus === "function") back.focus()
    }
  }, [onClose])

  const file = useMemo(() => {
    if (!blob) return null
    try { return new File([blob], "kaus-the-file-on-me.png", { type: "image/png" }) } catch { return null }
  }, [blob])
  const canShare = !!(file && navigator.canShare && navigator.canShare({ files: [file] }))

  const say = useCallback(msg => { setSaid(msg); setTimeout(() => setSaid(""), 2200) }, [])

  const doShare = async () => {
    if (!file) return
    try {
      await navigator.share({ files: [file], text: cardText(items, totals, link) })
    } catch (e) {
      if (e && e.name !== "AbortError") say(L("That did not go through.", "Non è andato a buon fine."))
    }
  }
  const doSave = () => {
    if (!url) return
    const a = document.createElement("a")
    a.href = url; a.download = "kaus-the-file-on-me.png"
    document.body.appendChild(a); a.click(); a.remove()
    say(L("Saved to your downloads.", "Salvato nei download."))
  }
  const doCopy = async () => {
    try { await navigator.clipboard.writeText(cardText(items, totals, link)); say(L("Copied.", "Copiato.")) }
    catch { say(L("Your browser would not let me copy.", "Il browser non mi ha lasciato copiare.")) }
  }

  const btn = (kind) => ({
    cursor: "pointer", borderRadius: 999, padding: ".6rem 1.1rem",
    fontFamily: `'${MONO}',monospace`, fontSize:"max(12.4px, .82rem)", fontWeight: 700,
    letterSpacing: ".05em", whiteSpace: "nowrap",
    border: kind === "solid" ? `1.5px solid ${PAL.clay}` : `1.5px solid ${PAL.ink}26`,
    background: kind === "solid" ? PAL.clay : "transparent",
    color: kind === "solid" ? "#fff" : PAL.ink,
  })

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 90, background: "#1a181499",
        backdropFilter: "blur(3px)", WebkitBackdropFilter: "blur(3px)",
        display: "grid", placeItems: "center",
        padding: "1rem", overflowY: "auto" }}>
      <motion.div role="dialog" aria-modal="true" aria-label={L("Your card", "La tua scheda")}
        ref={panel} tabIndex={-1}
        initial={{ opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.99 }}
        transition={{ type: "spring", stiffness: 320, damping: 30 }}
        onClick={e => e.stopPropagation()}
        style={{ background: PAL.card, borderRadius: 22, border: `1px solid ${PAL.line}`,
          boxShadow: "0 30px 80px #1a181466", padding: "1.1rem", maxWidth: 470, width: "100%",
          display: "flex", flexDirection: "column", gap: ".8rem" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: ".6rem" }}>
          <span style={{ fontFamily: `'${SERIF}',serif`, fontSize: "1.24rem", fontWeight: 700,
            color: PAL.ink, letterSpacing: "-0.01em" }}>{L("Your card", "La tua scheda")}</span>
          <button type="button" onClick={onClose} aria-label={L("Close", "Chiudi")}
            style={{ marginLeft: "auto", cursor: "pointer", border: "none", background: "none",
              color: PAL.ink3, fontFamily: `'${MONO}',monospace`, fontSize: ".9rem" }}>{L("close", "chiudi")}</button>
        </div>

        <div style={{ borderRadius: 14, overflow: "hidden", border: `1px solid ${PAL.line}`,
          background: PAL.paper, minHeight: 180, display: "grid", placeItems: "center" }}>
          {url
            ? <img src={url} alt={L("A card listing the ideas this app has caught you holding", "Una scheda con le idee che questa app ti ha sorpreso ad avere")}
                style={{ display: "block", width: "100%", height: "auto" }}/>
            : <span style={{ fontFamily: `'${MONO}',monospace`, fontSize:"max(12.4px, .8rem)",
                color: PAL.ink3, padding: "3rem 0" }}>{L("drawing it", "la sto disegnando")}</span>}
        </div>

        <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
          {canShare && <button type="button" style={btn("solid")} onClick={doShare}>{L("share it", "condividila")}</button>}
          <button type="button" style={btn(canShare ? "ghost" : "solid")} onClick={doSave}>
            {L("save the image", "salva l'immagine")}
          </button>
          <button type="button" style={btn("ghost")} onClick={doCopy}>{L("copy the words", "copia il testo")}</button>
        </div>

        <div style={{ fontFamily: `'${MONO}',monospace`, fontSize:"max(12.4px, .72rem)", color: PAL.ink3,
          lineHeight: 1.6 }}>
          {said
            ? <span style={{ color: PAL.sage, fontWeight: 700 }}>{said}</span>
            : L(<>Drawn here, on this device. Nothing about you is uploaded anywhere, by this
                button or by anything else on the site, and the card goes nowhere until you
                send it.</>, <>Disegnata qui, su questo dispositivo. Niente di te viene caricato da nessuna
                parte, né da questo pulsante né da altro sul sito, e la scheda non va da nessuna parte
                finché non la mandi tu.</>)}
        </div>
      </motion.div>
    </motion.div>
  )
}
