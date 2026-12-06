import { motion } from "framer-motion"
import { L, isIt } from "./lang"
import Glyph from "./glyphs"
import { textSafe } from "./PlayCard"
import { getModuleStats } from "./useProgress"
import { getAllSkills } from "./useSkillRating"
import { chapterOf, CHAPTERS } from "./skillChapters"
import { RunTerms } from "./ui"
import { CHAPTER_TRAPS, CHAPTER_SAMPLES } from "./chapterTraps"
import { ctaStyle } from "./cta"
import { getMisconception, beliefExists } from "./misconceptions"
import { useBeliefText } from "./useBeliefText"

// ── The two pieces every chapter landing opens with ─────────────────
//
// Both of these were written out by hand in all twenty-two chapters, which
// is why they stayed plain: a title, a grey paragraph under it, and two
// cards with an emoji, a word and a sentence. Twenty-two copies of a thing
// nobody wants to improve twenty-two times. They are one component each
// now, so the chapter keeps what is its own (its name, what it covers, its
// glyph, where its buttons go) and the look is decided in one place.
//
// NO WASH HERE. The first pass answered "make the text better" by putting
// a gradient behind it, twice, which is the same non-answer twice over.
// Simone: "ti avevo chiesto di migliorare il testo e come appare e invece
// ci hai fatto lo sfondo sfumato pure qua, qui non e da sfondo sfumato,
// piuttosto da contorno colorato." So: the chapter's sentence is set at
// reading size with nothing behind it at all, and the two doors are plain
// cards with a coloured edge. A wash belongs on the home page banners,
// where the colour has a whole section to introduce; here it was a tint
// smeared under three lines of text.

// Three chapters run on a palette of their own and have no warm or sage in
// it (Proofs, Olympiad, Financial Math). They pass their own hues; the
// fallbacks below are the house pair, so a chapter that passes nothing and
// has nothing still comes out coloured rather than black on transparent.
const HOUSE_WARM = (dark) => (dark ? "#d4703a" : "#c8602a")
const HOUSE_SAGE = (dark) => (dark ? "#4a8070" : "#2d5a4e")

// The chapter's name and the sentence that says what is in it. Elegance
// here is restraint, not emphasis: a pass that set this at 1.56rem of
// serif earned "hai ingrandito, scritto piu intenso, ma questo e il
// contrario di elegante." What the sentence needed was never size. It
// needed to stop being grey sans at caption weight: it is the serif, a
// shade larger than it was and no more, on a measure that breaks at about
// a dozen words. There was a short rule between the two for one pass; it
// was a mark on the page doing no work, so it is gone and the space is
// the only thing separating them.
export function ChapterTitle({ pal, title, blurb }) {
  return (
    // THE RHYTHM OF THE OPENING, measured on chapter 13 at 390. The
    // symbol row, the name, the sentence and the coach strip were
    // separated by 1.3, 0.9, 1.7 and 1.8rem, four gaps of nearly the same
    // size, so nothing on the screen was grouped with anything else: four
    // objects evenly spaced read as a list of four unrelated things. The
    // name belongs to the sentence under it and both belong to the symbol
    // above them, so those gaps close and the one before the strip stays
    // open. Same elements, same order, told apart by the space.
    <div style={{ marginBottom: "1.35rem" }}>
      {/* THE NAME OF THE CHAPTER IS THE BIGGEST THING ON ITS OWN LANDING,
          AND IT WAS SET IN BOOK WEIGHT. 2.3rem at 400 beside a bar that
          names the same chapter, a coloured formula above it and a blurb
          under it: the thinnest object on a screen full of heavier ones.
          Simone, on the chapter header: the title is too small, it was
          nicer inside the slide. It is the slide's title that carries the
          chapter, so that is the one that grows. */}
      {/* AN h2, UNDER THE CHAPTER'S NAME IN THE BAR. This used to be the
          page's only heading, which left every slide after it with none at
          all. The bar's breadcrumb is the h1 on every screen of a chapter
          now, so this line is the section under it, which is also what it
          reads as: the name of the page, then what the chapter is. The type
          is stated here in full, so the tag change moves nothing. */}
      <h2 style={{ fontFamily: "'Fraunces',serif", fontSize: "clamp(1.95rem, 9.4vw, 2.9rem)",
        fontWeight: 700, color: pal.ink, lineHeight: 1.12, letterSpacing: "-0.028em",
        margin: "0 0 0.7rem", maxWidth: "22ch" }}>
        {title}
      </h2>
      {/* THE SENTENCE ABOUT THE CHAPTER HAS ITS OWN GROUND NOW.
          Simone: "voglio la intro che pero abbia il suo spazio, non
          attaccato al resto, manco distaccato, e piuttosto un discorso di
          organizzazione grafica."
          It was a paragraph of grey serif with nothing around it, sitting
          between a 2.9rem name and two large buttons, so it read as the gap
          between them rather than as a thing in its own right. It is now the
          only prose on this screen, and it carries what the chapter is for.
          A rule down its left edge in the chapter's own colour, and the
          indent that comes with it, give it a territory without boxing it
          in: no fill, no border, nothing that reads as a panel dropped on
          the page. The rule fades out downward so it ends with the text
          rather than stopping dead under it, and the type comes up a step,
          because the quietest thing on a page should not be the one
          sentence that says why the page exists. */}
      {/* AND NO RULE DOWN THE SIDE OF IT EITHER. The rule was there to give
          the sentence a territory of its own, and it did, but a coloured bar
          beside a paragraph is the house mark for somebody speaking: the
          coach panels, the repair cards and the etymology panel all carry
          one, so the chapter's own lead read as a quotation from a fourth
          voice. The space does the same job and claims nothing: a step of
          air above it, the type a notch up from where it was, and the
          measure held to about thirty-five characters short of the page. */}
      <div style={{ fontFamily: "'Fraunces',serif",
        fontSize: "clamp(1.19rem, 3.6vw, 1.32rem)", fontWeight: 400,
        color: pal.ink2, lineHeight: 1.66, letterSpacing: "-0.008em",
        maxWidth: "35rem", marginTop: "1.15rem" }}>
        {blurb}
      </div>
      {/* AND NOTHING FOLLOWS THE SENTENCE.
          Three real-world items used to stand under the doors; one of them
          was then moved up here, beside the chapter's own lead. Simone, on
          the one: "non aggiungono niente ma aggiungono volume fastidioso
          all'intro." He is right about the survivor for the same reason he
          was right about the three. The opening of a chapter is a name, a
          sentence about the subject and two doors, and every further
          paragraph put in front of those doors is a paragraph somebody has
          to get past to reach them. What the chapter is about belongs in
          the chapter. The block lives on in chapterOut.jsx. SkillsMap
          printed each chapter's lure from it until the map's subtitles went
          the same way, so nothing imports it now; it is kept as the record
          of what each chapter is for. */}
    </div>
  )
}

// The two doors. A fixed 1fr 1fr put them in 165px columns on a phone, so
// they wrap now; the rest is a plain card with a coloured edge.
//
// ONE WORD, BIG. A pass put a mono kicker above the name, a second line of
// Fraunces under it and a call to action at the foot, which is four pieces
// of furniture around a card whose whole job is to be pressed. The name is
// the headline again ("preferivo i titoli grossi learn e practice, erano
// piu belli"), the sentence sits under it, and the call is gone: a card
// with a coloured edge and a cursor does not need to be told it can be
// clicked.
// ── WHICH DOOR, FOR SOMEBODY WHO HAS NOT BEEN IN HERE ────────────────
// The two doors were exactly equal in weight, so a first-time reader had no
// way of knowing that one of them is where the chapter is explained and the
// other is sixteen questions on a chapter they have not read. Simone, who
// did not want the choice taken away either: "si dovrebbe far capire che
// learn e da guardare, e che non volevo impedire a chi sentiva di gia saper
// l'argomento di essere costretto a fare learn, cmq ci sta consigliare di
// fare il learn."
// So it is a recommendation and not a gate: one quiet mark on the Learn
// door, and one line under the pair saying in so many words that Practice
// is open now. Both disappear the moment the chapter has been read, because
// at that point the suggestion would be wrong.
export function ChapterDoors({ n, dark, pal, learnIcon, learnDesc, practiceDesc,
                               learnCol, practiceCol, onLearn, onPractice, style }) {
  const st = n != null ? (getModuleStats(n) || {}) : {}
  const suggestLearn = n != null && !st.learnCompleted && !st.lastSlide
  // Whether a run of THIS chapter would end on a last one, which is true
  // only of a reader the engine has already rated on something this chapter
  // asks about. Asked here so the practice door promises what the run will
  // actually do. See pickBoss in chapterPool.js.
  const ratedHere = (() => {
    if (n == null) return false
    try { return Object.keys(getAllSkills() || {}).some(id => chapterOf(id) === n) }
    catch { return false }
  })()
  // ONE MARK PER CHAPTER, AND IT IS THE ONE THE CHAPTER ALREADY HAS.
  // The Learn card used to carry whatever glyph each module happened to
  // pass: nine chapters showed an open book, five showed the same
  // triangular ruler (quadratics, Euclid, money, 3D and derivatives all at
  // once), and only two of the twenty-two wore the mark the rest of the app
  // uses for them. A reader meets a chapter as a tile on the home page, as
  // a tile on the skills map and as this door, and until now twenty of the
  // twenty-two changed appearance on the way. CHAPTERS in skillChapters.js
  // is where that mark lives and is already the source for the other two
  // places, so it is the source here too, and a module can still override
  // it by passing learnIcon.
  //
  // The practice card takes the pencil the Practice tab carries directly
  // above it. It was a lightning bolt, which is chapter 1's own mark, so
  // quadratic equations would have opened with the same glyph on both of
  // its doors.
  // AND NOW NEITHER DOOR BORROWS ANYTHING. The learn door used to take the
  // chapter's own emoji and the practice door a pencil, so one chapter
  // opened with a lightning bolt beside a pencil: two glyphs from two
  // different alphabets, neither of them drawn here. Both are the marks
  // glyphs.jsx draws for the two halves of a chapter, the same pair the
  // Learn and Practice tabs carry directly above these cards. A module can
  // still override the learn mark by passing learnIcon, and a mark passed
  // that way is printed as before.
  const doors = [
    { key: "learn", icon: learnIcon || null, glyph: learnIcon ? null : "learn",
      head: L("Learn", "Impara"),
      col: learnCol || pal.warm || HOUSE_WARM(dark),
      desc: learnDesc, go: onLearn, tip: suggestLearn ? L("start here", "parti da qui") : null },
    { key: "practice", icon: null, glyph: "practice", head: L("Practice", "Pratica"),
      col: practiceCol || pal.sage || HOUSE_SAGE(dark),
      desc: practiceDesc, go: onPractice, tip: null },
  ]
  return (
    // THE GAP BEFORE THE DOORS BELONGS TO THE DOORS.
    //
    // It used to be carried by the two things above them: the title block's
    // own bottom margin, and the coach strip's, written into all twenty-two
    // chapters as marginBottom. The strip is conditional. It says nothing
    // at all to a reader who has already been through the chapter, and on
    // that visit its margin went with it, so the sentence about the subject
    // ended twenty-two pixels above the Learn door and the whole opening
    // read as one undivided block. Nobody sees that while building, because
    // a chapter you are working on is a chapter you have not finished.
    //
    // The doors hold their own distance now, and because these are adjacent
    // block siblings the two margins collapse to the larger rather than
    // adding up, so the spacing is the same whether the strip is there or
    // not.
    <div style={{ marginTop: "2rem", ...style }}>
    <div style={{ display: "grid", gap: "1rem",
      gridTemplateColumns: "repeat(auto-fit, minmax(min(248px, 100%), 1fr))" }}>
      {doors.map(({ key, icon, glyph, col, head, desc, go, tip }) => {
        const colT = textSafe(col, dark)
        return (
          <motion.button key={key} onClick={() => go?.()}
            whileHover={{ y: -3, boxShadow: `0 14px 34px ${col}33` }}
            whileTap={{ scale: 0.98 }}
            style={{ display: "flex", flexDirection: "column",
              textAlign: "left", cursor: "pointer", borderRadius: 16,
              padding: "1.3rem 1.3rem 1.2rem",
              borderWidth: 2, borderStyle: "solid", borderColor: col,
              background: pal.card }}>
            {/* The glyph on its own, as it was. A tinted disc behind it
                added a shape the card did not need and turned the emoji
                ones into a grey blob. Fraunces and the accent so the
                mathematical glyphs (an integral sign, a circled plus) are
                set rather than defaulted; an emoji ignores both. */}
            <span aria-hidden="true" style={{ fontSize: "1.85rem", lineHeight: glyph ? 0 : 1,
              color: colT, fontFamily: "'Fraunces',serif", fontWeight: 600,
              marginBottom: "0.6rem", display: glyph ? "grid" : undefined,
              placeItems: glyph ? "start" : undefined }}>
              {glyph ? <Glyph id={glyph} col={colT} size={32}/> : icon}
            </span>
            <div style={{ display: "flex", alignItems: "baseline", gap: "0.6rem",
              flexWrap: "wrap", marginBottom: "0.55rem" }}>
              <div style={{ fontFamily: "'Fraunces',serif", fontSize: "1.7rem",
                fontWeight: 500, color: pal.ink, lineHeight: 1.15,
                letterSpacing: "-0.022em" }}>
                {head}
              </div>
              {/* 0.72rem measured 11.5px, under this project's 12.4 floor.
                  A chip the size of a footnote is not a recommendation. */}
              {tip && (
                <span style={{ fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.8rem)",
                  fontWeight: 800, letterSpacing: "0.13em", textTransform: "uppercase",
                  color: colT, background: `${col}18`, border: `1px solid ${col}3d`,
                  borderRadius: 999, padding: "0.16rem 0.5rem", whiteSpace: "nowrap" }}>
                  {tip}
                </span>
              )}
            </div>
            <div style={{ fontSize: "1.12rem", color: pal.ink2, lineHeight: 1.62,
              maxWidth: "26rem" }}>
              {desc}
            </div>
            {/* THE RULES OF THE GAME, UNDER THE DOOR THAT STARTS IT. The
                sentence above used to carry them, differently worded in
                every chapter; it says what this chapter's run is LIKE now,
                and the counts are the same four chips everywhere. */}
            {key === "practice" && (
              <RunTerms col={col} colT={colT} dark={dark} last={ratedHere}
                style={{ marginTop:"0.8rem" }}/>
            )}
            {/* The three small pills that sat under the Learn door ("nothing
                is scored", "the problem before the formula", "stop and come
                back") are gone: Simone asked for the small print nobody reads
                to go, and the door's own sentence already says what the half
                is. The practice pills stay, because they are numbers. */}
          </motion.button>
        )
      })}
    </div>
    {n != null && <ChapterTraps n={n} dark={dark} pal={pal} col={learnCol || pal.warm || HOUSE_WARM(dark)}
      sageCol={practiceCol || pal.sage || HOUSE_SAGE(dark)} onPractice={onPractice}/>}
    {/* THE LINE UNDER THE PAIR IS GONE. It said that Practice is open as
        well, under two buttons that are both plainly there and both plainly
        pressable, so it spent three lines explaining that a door nobody had
        locked was unlocked. The recommendation it was written to soften is
        already one word on the Learn door, which is the whole of what the
        reader needs. */}
    </div>
  )
}

// ── WHAT THE CHAPTER IS ACTUALLY ABOUT, UNDER THE TWO DOORS ──────────────
// A chapter's landing was a name, one sentence and two buttons: about seven
// hundred characters, which is also all a search engine saw when it opened
// the chapter's own page, and Google filed two of them as crawled and not
// indexed. What makes a Kaus chapter different from any other page on the
// same subject is the list of wrong thoughts it takes apart, so the four the
// question bank sets a trap for most often (chapterTraps.js) are printed here
// in the reader's own voice.
// Only the thought, never the reason it is wrong: the chapter is where that
// is found out, and printing the answer on the door would spend the very
// surprise the practice is built on. Nothing is drawn until the sentences
// have arrived, and a belief that no longer exists is skipped.
function ChapterTraps({ n, dark, pal, col, sageCol, onPractice }) {
  const ids = (CHAPTER_TRAPS[n] || []).filter(beliefExists)
  useBeliefText(ids)
  const lines = ids.map(id => getMisconception(id)).filter(m => m && m.you)
  const samples = (CHAPTER_SAMPLES[n] || []).map(q => (isIt() ? q.it : q.en)).filter(Boolean)
  if (!lines.length && !samples.length) return null
  const colT = textSafe(col, dark)
  const sageT = textSafe(sageCol, dark)
  return (
    <>
    {lines.length > 0 && (
    <section aria-labelledby={`traps-${n}`} style={{ marginTop: "2.4rem" }}>
      <h2 id={`traps-${n}`} style={{ fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.82rem)",
        fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", color: colT,
        margin: "0 0 0.5rem" }}>
        {L("Thoughts this chapter takes apart", "Idee che questo capitolo smonta")}
      </h2>
      <p style={{ fontSize: "1.08rem", color: pal.ink2, lineHeight: 1.6, margin: "0 0 1rem",
        maxWidth: "40rem" }}>
        {L("Each one is the reason behind a common wrong answer. If one of them sounds right to you, this chapter is for you.",
           "Ognuna è il motivo dietro una risposta sbagliata molto comune. Se una ti sembra giusta, questo capitolo fa per te.")}
      </p>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "0.8rem",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))" }}>
        {lines.map((m, i) => (
          <li key={i} style={{ borderLeft: `3px solid ${col}`, background: pal.card,
            borderRadius: "0 12px 12px 0", padding: "0.85rem 1rem 0.9rem",
            fontFamily: "'Fraunces',serif", fontStyle: "italic", fontSize: "1.12rem",
            lineHeight: 1.5, color: pal.ink }}>
            “{m.you}”
          </li>
        ))}
      </ul>
    </section>
    )}
    {/* THREE OF ITS QUESTIONS, AS A TASTE AND NEVER WITH THE ANSWER. The
        options stay in the practice, so a question here is only the
        question, and the button under the list is the place to answer it. */}
    {samples.length > 0 && (
    <section aria-labelledby={`taste-${n}`} style={{ marginTop: "2.2rem" }}>
      <h2 id={`taste-${n}`} style={{ fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.82rem)",
        fontWeight: 800, letterSpacing: "0.14em", textTransform: "uppercase", color: sageT,
        margin: "0 0 0.7rem" }}>
        {L("Questions you will meet in Practice", "Domande che troverai nella Pratica")}
      </h2>
      <ol style={{ margin: "0 0 1rem", paddingLeft: "1.4rem", display: "grid", gap: "0.45rem",
        fontSize: "1.1rem", lineHeight: 1.55, color: pal.ink }}>
        {samples.map((q, i) => <li key={i} style={{ paddingLeft: "0.2rem" }}>{q}</li>)}
      </ol>
      {onPractice && (
        <button type="button" onClick={() => onPractice()}
          style={{ ...ctaStyle(sageCol, { kind: "ghost", dark }), minHeight: 44 }}>
          {L("Answer them in Practice", "Rispondi nella Pratica")} <span aria-hidden="true">→</span>
        </button>
      )}
    </section>
    )}
    </>
  )
}
