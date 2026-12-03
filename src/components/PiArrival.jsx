import { useEffect, useRef, useState } from "react"
import { L as tr, isIt, markItalian } from "./lang"
import { createPortal } from "react-dom"
import { motion, AnimatePresence, useReducedMotion } from "framer-motion"
import Coach, { estimateSpeechMs, useVoiceOn, setVoiceOn, useAudioBlocked, useAudioNeedsGesture, stopSpeaking, QuietOffer } from "./Coach"

// ── Pi arrives ───────────────────────────────────────────────────────────────
// The home page used to introduce the coach the way a brochure introduces a
// person: a card with his name on it, and later a five-step walk-through
// with a button marked "Keep going". Both of them described a companion.
// Neither of them WAS one, and the difference is the whole point of the
// character: a companion is something that turns up on its own.
//
// So he turns up. A second and a half after the page settles, Pi flies in
// from off the bottom-right corner, lands, says what he has to say, drifts
// about while he says it, and then stays in the corner, floating, for as
// long as the reader is on this page. Nothing is pressed to start it and
// nothing is pressed to continue it.
//
// HOW A LINE ARRIVES. It types itself out, at about sixty characters a
// second, and his mouth moves while it does. Both halves of that matter.
// Text that simply appears is a caption; text that arrives at the speed of
// speech is somebody talking. And a figure whose mouth is shut while words
// come out beside him is a poster with a sticker on it, which is why Coach
// gained a `mouthing` prop: the mouth runs on the typing, not on the audio,
// so he is visibly speaking even when nothing is audible.
//
// Five rules this thing has to obey to be a companion rather than a popup:
//
//   1. ONCE A SESSION. He greets on the first view of the home page in a
//      tab and never again until the tab is new. A character who says
//      hello every time you come back from a chapter is not pleased to see
//      you, he is a notification.
//   2. HE TALKS, UNLESS TOLD NOT TO. He reads his lines out loud, like
//      every other line Pi says anywhere in this app, and the mute switch
//      is the same one: the speaker beside any of his lines, which this
//      bubble carries too. He was silent here until pressed, which sounds
//      considerate and is not: a reader meets the companion, watches him
//      speak with no sound, and concludes the voice is broken. A browser
//      that refuses to speak before the page has been touched simply
//      stays quiet and the words are on screen anyway, and the first
//      press of anything unlocks it.
//   3. DISMISSIBLE, AND IT STICKS FOR THE SESSION. One small cross. A
//      companion you cannot get rid of is a pop-up with a face.
//   4. HE NEVER COVERS THE ANSWER. Bottom-right, out of the reading
//      column, with the bubble opening to the left on a wide screen and
//      upward on a phone. CoachOverlay, the ambient figure that lives in
//      the same corner inside a chapter, is already switched off on this
//      screen by App.jsx, so there is only ever one Pi on the page.
//   5. HE REACTS TO BEING PRODDED. Pressed mid-sentence he takes it as
//      "yes, go on" and moves to the next line. Pressed once he has
//      settled he says something. Pressed over and over he starts to
//      comment on being pressed over and over, because that is funnier
//      than a loop, and a reader who finds the joke has found a character.
//
// What he SAYS on arrival is not decided here. Home holds the reader's
// record, so Home writes the script and hands it over as plain strings;
// this file is the arrival, the timing, the drifting, the typing and the
// bubble. The idle lines below belong here, because they are about nothing
// and need no record at all.

// Whether he has already said hello during THIS LOADING of the page.
//
// This was a sessionStorage key, and sessionStorage survives a reload. The
// effect of that, which took a real person looking for Pi and not finding
// him to notice, is that the greeting fires on the first view of the home
// page in a tab and then that tab is locked out of it for good: reload,
// reload again, open the home page a dozen times, and nothing. Anybody
// developing the thing, or anybody who simply missed him the first time,
// never sees him again without opening a new tab, which is not a thing
// people do to make a mascot reappear.
//
// A module-level variable has exactly the semantics that were wanted and
// no storage at all. It survives moving about inside the app, so coming
// back to the home page from a chapter does not make him re-introduce
// himself, and it resets on a page load, so reloading always brings him
// back.
let greetedThisLoad = false

// WHERE HE WAS CUT OFF, IF HE WAS.
// The front page and the training ground are two screens now, and each
// mounts its own Pi. A reader who pressed "Back to training" while he was
// half way through his hello left one Pi mid-sentence and met another who
// had been told the hello was already done, so he stood in the corner with
// nothing to say. Simone: the coach wanted to speak and could not. The line
// he was on is kept here when a Pi leaves mid-script, and the next one to
// mount picks the script up at that line instead of resting.
let resumeBeat = null

// HOW LONG TO HOLD A LINE WHOSE VOICE HAS NOT STARTED YET.
//
// This is the number that lost Pi's opening line on the home page, and it is
// worth writing down why, because nothing about it looks wrong.
//
// `holdFor` below answers "how long does this line stay up", and for a line
// nobody can hear it answers in reading speed: a floor of 1500ms. The opening
// line, "Oh. Somebody actually came.", is twenty-seven characters, so it got
// the floor exactly.
//
// Chrome does not start audio at the moment you ask for it. Measured in this
// project: about 1312ms from speak() to the first sound on a 196-character
// line, about 1486ms on a 281-character one, and longer on a loaded machine
// or in a tab that has been open for days. So the first line had its clock
// set to 1500ms while the engine was still getting ready, and when the clock
// won the race the next line went out with priority, which cancels whatever
// is still inside the engine. The reader watched the opening sentence type
// itself in silence and heard the second one.
//
// It is a race, which is exactly why it happened sometimes and not always,
// and why it happened to the FIRST line and not the others: the first line
// is the only one whose clock starts before any audio has ever played, and
// the shortest line in the script gets the shortest clock. Every later line
// is paced by `estimateSpeechMs`, because by then audio has been heard once.
//
// So a line whose audio has not started yet, with the voice switched on, is
// held long enough for any sane engine to have begun: past the worst case
// measured here, and past the first watchdog inside Coach, which gives a
// refused line a second attempt of its own. It is a ceiling rather than a
// wait, because the moment audio does start the clock below is recomputed
// from the length of the sentence.
// THE CEILING HAS TO OUTLAST THE ENGINE'S OWN RECOVERY, OR IT KILLS IT.
//
// This was 3200ms for a short line, and Coach needs longer than that before
// the first sound of a page can possibly arrive: up to 1500ms waiting for
// the voice list, then a watchdog of 2500ms deciding nothing started, then
// a second attempt, then a second or so of engine preparation. The clock
// fired first, the script moved on, the line it had moved past was marked
// stale, and the retry that was on its way was cancelled before it could
// make a sound. That is the whole of the reported fault: the opening two
// lines were not refused, they were overtaken.
//
// It is a backstop rather than a wait. Coach reports the end of a line even
// when the end is a failure, and the clock below is rescheduled the moment
// it does, so this number is only reached when the engine says nothing at
// all, ever, about a line it was given.
function waitForVoiceMs(text) {
  return Math.max(6400, 3400 + (text || "").length * 10)
}

// How long a line stays up once it has finished typing.
//
// A LINE NOBODY CAN HEAR HAS TO BE READABLE, AND THIS ONE WAS NOT. Measured
// on the running home with the voice unavailable, which is what a phone does
// until the reader has tapped something, what a muted browser does, and what
// every machine with no speech engine does:
//
//      "Oh. Somebody actually came."                 1.5s on screen
//      "Right. I'm Pi. I live in here."               1.2s
//      "My job is the awkward question, ten           2.0s
//       seconds after you think you have got it."
//      "Go on, pick a chapter. I will be here,        1.8s
//       quietly delighted about parabolas."
//
// Four sentences, the first thing this project ever says to anybody, and
// every one of them leaves before it can be read. The old dwell asked for
// 17ms a character, which is 59 characters a second: subtitling for adults
// is written to 17 characters a second and has a century of practice behind
// the number. The ceiling of 4200ms then took the long lines twice: a
// 164-character marvel out of the WONDER pool was on screen for five
// seconds and wants ten.
//
// So the dwell is the READING TIME, with no ceiling, minus the typing that
// has already happened, because the reader starts reading at the first
// character and not at the last. Checked against the script this replaces:
// the first meeting now runs 14.2 seconds end to end, and the comment on
// `budget` in Home.jsx records that the designed, spoken version ran 15.5.
// Nothing got slower. The lines stopped being taken away.
const READ_CPS = 17
function holdFor(text, speaking) {
  if (speaking) return estimateSpeechMs(text) + 600
  const n = (text || "").length
  // Half a second on top is the beat it takes to notice the bubble changed
  // and find the start of the line again.
  const need = Math.round((n * 1000) / READ_CPS) + 500
  return Math.max(1500, need - typeMs(text))
}

// And the LAST line of a script does not get taken away at all, for a while.
// Every beat before it is followed by another, so a reader who misses one
// still has Pi talking; the last one used to be followed by an empty bubble,
// which means the sentence chosen to send somebody into a chapter is the one
// most likely to be missed. It stays, with the dismiss cross it already had,
// and the idle fidgets wait their turn.
const LINGER_LAST = 9000

// The typing itself. Fast enough to read as speech rather than as a
// gimmick: a forty-character line is out in two thirds of a second, and
// nothing ever takes longer than a second and a half however long it is.
function typeMs(text) {
  return Math.min(1500, Math.max(260, (text || "").length * 15))
}

// Where he drifts to while he talks. Not random: random movement on every
// render is a twitch, and these are four places that read as somebody
// shifting their weight between sentences. Offsets from the resting
// corner, in pixels, and the spring does the rest.
const DRIFT = [{ x: 0, y: 0 }, { x: -22, y: -16 }, { x: 8, y: -7 }, { x: -14, y: -22 }]

// Idle lines, for a reader who presses him after he has settled. Dry,
// short, about nothing in particular: this is the moment where a companion
// is simply company. Three groups, in the order they are used, so the joke
// builds instead of looping.
// EIGHT OF THESE WERE THE HOME PAGE'S OWN LINES, WORD FOR WORD. The
// shuffle, zero arriving late, six over pi squared, the folded paper, Euler
// blind, the sphere, the primes and Euclid are all in Home.jsx's WONDER
// list, which plays as a sign-off on the SAME screen, so a reader who
// poked Pi could be told the same fact twice in one visit. Replaced with
// eight he does not say anywhere else.
const QUIPS = [
  // ── WHAT PI SAYS ON THE WAY IN, AND IT IS NOT A MATHS FACT ─────────────
  // Simone, 30 November: "nella home vorrei che dicesse cose divertenti e
  // brevi, intriganti sull'utente e per incuriosirlo ad aprire il tutto."
  //
  // These used to be anecdotes: the taxi and the number 1729, the rice on
  // the chessboard, the soap bubble. All true, all good, and all the wrong
  // job. A person standing outside a door does not want to be taught
  // something, they want a reason to open it. So every line here is short,
  // is about the READER rather than about mathematics, and leaves something
  // unfinished that is only finished inside.
  //
  // NOTHING HERE INVENTS A NUMBER. No line claims a proportion of people
  // get anything wrong, because nobody has measured it. What they claim is
  // what the app actually does, which is checkable in ten minutes.
  "Still here.",
  "I know nothing about you yet. Open one chapter and that changes quickly.",
  "Ask me something inside a chapter. Out here I am mostly decorative.",
  "Six questions is usually enough for me to name something you believe that is not true.",
  "You are allowed to be wrong in here. That is the entire point of it.",
  "Most of this kind of thing tells you the answer was wrong. I tell you what made the wrong one look right.",
  "Nothing you do here leaves your browser. Not the answers, not the mistakes, none of it.",
  "The chapters are further down. I have no plans, I will wait.",
  "Open anything at all. Worst case you lose four minutes.",
  "It is free and there is nothing to sign up for. I checked twice, it made me suspicious too.",
  "You scroll like someone deciding. Decide.",
  "Twenty-two doors down there and I have no idea which one is yours.",
  "I am better at this than I look. Admittedly I look like a pi sign in a tracksuit.",
]
// ONE unprompted second thought, somewhere between a minute and two after
// he settles, and never a second one. This is the line that decides
// whether he is a companion or a greeter: somebody who says hello and then
// stands in the corner in silence forever is a greeter. Somebody who,
// a minute later, remembers something and mentions it, is in the room with
// you. Twice would be nagging, so there is a flag and it is only ever set
// once.
const AFTERTHOUGHTS = [
  // The second thing he says, a minute later, once. Same rule as the quips:
  // short, about the reader, and a reason to open something rather than a
  // fact to be taught. Somebody who stands in a corner in silence forever
  // is a greeter. Somebody who, a minute later, says one more thing is in
  // the room with you. Twice would be nagging, so there is a flag and it is
  // only ever set once.
  "One more thing and then I will leave you alone. The chapters are further down.",
  "Still reading, I see. I will stop hovering.",
  "Take your time. I have nothing but time.",
  "If you are looking for the one everybody finds hard, it is Limits. Chapter seven.",
  "Whatever you pick first, I will have something to say about how you answered it. That is a promise and a warning.",
  "You have read more of this page than most people read of anything. Go on then.",
  "No rush. The mathematics has been here for two thousand years, it will hold.",
]

// From here on he has noticed.
// The same three pools in Italian. Chosen at the moment they are used, so
// the switch applies at once.
const QUIPS_IT = [
  "Sono ancora qui.",
  "Non so ancora niente di te. Apri un capitolo e la cosa cambia in fretta.",
  "Chiedimi qualcosa dentro un capitolo. Qui fuori sono più che altro decorativo.",
  "Di solito mi bastano sei domande per dare un nome a qualcosa che credi e che non è vero.",
  "Qui dentro puoi sbagliare. È tutto il senso di questo posto.",
  "Quasi tutto quello che c'è in giro ti dice che la risposta era sbagliata. Io ti dico cosa ha fatto sembrare giusta quella sbagliata.",
  "Niente di quello che fai qui esce dal tuo browser. Né le risposte, né gli errori, niente.",
  "I capitoli sono più giù. Non ho impegni, aspetto.",
  "Apri qualsiasi cosa. Al massimo perdi quattro minuti.",
  "È gratis e non c'è niente a cui iscriversi. Ho controllato due volte, insospettiva anche me.",
  "Scorri come qualcuno che sta decidendo. Decidi.",
  "Ventidue porte là sotto e non ho idea di quale sia la tua.",
  "Sono più bravo di quanto sembri. Certo, sembro un pi greco in tuta.",
]
const AFTERTHOUGHTS_IT = [
  "Un'ultima cosa e poi ti lascio in pace. I capitoli sono più giù.",
  "Stai ancora leggendo, vedo. Smetto di ronzarti intorno.",
  "Prenditi il tuo tempo. Io ne ho in abbondanza.",
  "Se cerchi quello che tutti trovano difficile, è Limiti. Capitolo sette.",
  "Qualunque cosa scegli per prima, avrò qualcosa da dire su come hai risposto. È una promessa e un avvertimento.",
  "Hai letto più di questa pagina di quanto la gente legga di qualsiasi cosa. Dai, allora.",
  "Nessuna fretta. La matematica è qui da duemila anni, regge.",
]
const POKED_IT = [
  "Adesso mi stai solo premendo.",
  "Continua pure. Non ho nessun posto dove andare.",
  "È la maggiore attenzione che ricevo da una settimana.",
  "Potrei andare avanti tutto il giorno. Dovrò farlo, se continui così.",
  "Bene. Uno di noi due dovrebbe mettersi a lavorare.",
]
const pool = (en, it) => (isIt() ? it.map(markItalian) : en)

const POKED = [
  "You are just pressing me now.",
  "Keep going. I have nowhere to be.",
  "This is the most attention I have had all week.",
  "I could do this all day. I am going to have to, if you keep this up.",
  "Right. One of us should get some work done.",
]

export default function PiArrival({ lines = [], dark = false }) {
  // THE FIRST THING PI EVER SAYS, AND A ONE-TAP SWITCH BESIDE IT.
  // This is the likeliest place in the whole application for a reader to
  // silence him before he has said anything worth keeping, and it used to
  // take a single press of a small glyph. It is the same two steps as
  // everywhere else now: the press stops the line that is playing, and the
  // quiet switch appears beside it in words. See QuietOffer in Coach.jsx.
  const [quietOffer, setQuietOffer] = useState(false)
  const quietTimer = useRef(null)
  useEffect(() => () => clearTimeout(quietTimer.current), [])
  // A line is either a bare string or { t, m }: the text, and the face he
  // says it with. Four sentences delivered with one unchanging expression
  // is somebody reading an autocue, so the script names the face and the
  // raised eyebrow lands on the awkward-question line rather than on all
  // of them.
  const L = lines.map(x => (typeof x === "string" ? { t: x, m: "idle" } : x))
  // "wait" nothing on screen yet, "land" in the air and on his way down,
  // "in" talking, "rest" settled in the corner, "gone" dismissed for this
  // session.
  const [phase, setPhase] = useState("wait")
  const [beat, setBeat] = useState(0)
  // Mirrored for the unmount below, which runs once and cannot read state.
  const phaseNow = useRef(phase), beatNow = useRef(beat)
  useEffect(() => { phaseNow.current = phase; beatNow.current = beat }, [phase, beat])
  useEffect(() => () => {
    if (phaseNow.current === "in" || phaseNow.current === "land") resumeBeat = beatNow.current
  }, [])
  // The voice follows the one preference the whole app shares, rather
  // than a switch that only exists here.
  const voice = useVoiceOn()
  const blocked = useAudioBlocked()
  // THE BROWSER WILL SAY IN ADVANCE THAT IT IS GOING TO REFUSE.
  //
  // Chrome plays no sound in a tab nobody has touched, and a reader who
  // opens the site and lands straight on this page has touched nothing.
  // Everything else here and in Coach recovers a line AFTER it has been
  // swallowed, which is worth having and is not enough on its own: the
  // opening sentence is spent finding out. `hasBeenActive` answers the
  // question before the sentence is spent, so the note that asks for a
  // press appears at once instead of two seconds late, and the script
  // stops walking forward while nobody can hear it.
  const needsGesture = useAudioNeedsGesture()
  // And he does not wait for ever. A reader who has pressed nothing in
  // fifteen seconds is reading, not waiting, and the lines are worth having
  // on screen even unspoken.
  const [waitedOut, setWaitedOut] = useState(false)
  // And the same question one step earlier: whether he has waited long
  // enough for a press that never came, and should come in anyway. See the
  // arrival effect, which is where this is decided and why.
  const [cameInUnheard, setCameInUnheard] = useState(false)
  // Whether speech has actually been heard to start, AND ON WHICH LINE. A
  // browser that refuses audio never fires it, and the pacing below then
  // falls back to reading speed instead of dragging every line out to the
  // length of a sentence nobody can hear.
  //
  // This was a bare boolean, set the first time any audio started anywhere
  // and never cleared. That is correct for every line after the first, since
  // by then audio has been heard, and it is the reason the first line had
  // nothing protecting it: there was no way to ask "has THIS line started",
  // only "has anything ever started". Keyed by the text, so the question can
  // be asked about the sentence currently on screen.
  // `ended` is the other half, and it is what keeps a line from sitting on
  // screen in silence: Coach reports the end of every line it is given,
  // including the end of one that never made a sound, so a sentence the
  // engine refused is known to be over rather than waited out.
  const [vox, setVox] = useState({ key: null, started: false, ended: false })
  // "Has the voice started on THIS sentence." Asked about whichever line is
  // on screen, which is a beat of the script or a quip.
  const startedOn = text => !!text && vox.started && vox.key === text
  const endedOn = text => !!text && vox.ended && vox.key === text
  const [quip, setQuip] = useState(null)
  const [narrow, setNarrow] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [typed, setTyped] = useState("")
  // Small involuntary things he does when nobody is talking to him. A
  // figure that only bobs is a loop; one that occasionally looks around,
  // tilts his head or hops is somebody standing there.
  const [fidget, setFidget] = useState(null)
  const [glance, setGlance] = useState(0)
  const reduce = useReducedMotion()
  const pokes = useRef(0)
  const thought = useRef(false)
  const timer = useRef(null)

  useEffect(() => {
    setMounted(true)
    const mq = () => {
      try { setNarrow(window.matchMedia("(max-width:600px)").matches) } catch {}
    }
    mq()
    window.addEventListener("resize", mq)
    return () => window.removeEventListener("resize", mq)
  }, [])

  // HE DOES NOT ARRIVE INTO A SILENCE HE CANNOT BREAK.
  //
  // Chrome plays no sound in a tab nobody has touched. Everything below
  // this was built to cope with that AFTER he had already arrived: the line
  // is held, a note beside his name asks for a press, and fifteen seconds
  // later the script gives up and runs mute. Measured on the home page of a
  // reader who opens the site straight on it, with the browser answering
  // the way a real fresh tab answers: he lands at 2.2s, opens his mouth at
  // 3.2s, and the words "press anywhere to hear him" sit beside his name
  // for fifteen seconds. That is a character introducing himself and then
  // asking to be let in.
  //
  // The browser says in advance that it will refuse, so the entrance waits
  // for the thing that lifts the refusal rather than spending the entrance
  // on finding out. A reader who came through the opening has already
  // pressed something and nothing here changes for them: this is for the
  // one who arrives on the home page cold. The first press anywhere on the
  // page is the gesture, and he comes in a beat after it, on his own, late
  // enough that he does not look summoned by the click.
  //
  // The cap is for the reader who presses nothing at all. He still comes
  // in, and he comes in KNOWING he will not be heard: `cameInUnheard` goes
  // to the hold below as well, so the script runs at reading pace from the
  // first line instead of stalling another fifteen seconds for a press that
  // the last forty-five seconds say is not coming.
  useEffect(() => {
    // HE NO LONGER HIDES WHILE HE WAITS. Simone, on a phone: the coach is
    // silent when you arrive, and anybody who does not know to tap him
    // never hears him at all. Holding the whole entrance for a tap that a
    // phone reader has no reason to give meant forty-five seconds of no Pi,
    // and then a Pi who talked in silence. He comes in at once now, and his
    // first line waits on screen with a clear "Tap to hear Pi" until the
    // reader's first tap, anywhere, which is also what lets him be heard.
    if (!voice || !needsGesture || cameInUnheard) return
    const t = setTimeout(() => setCameInUnheard(true), 0)
    return () => clearTimeout(t)
  }, [voice, needsGesture, cameInUnheard, reduce])

  // The arrival. Deliberately late: the hero above runs its own entrance for
  // about a second, and a character who lands in the middle of it is one
  // more thing moving rather than somebody coming in.
  useEffect(() => {
    if (!mounted || !lines.length) return
    // ONCE. This effect decides how he comes in, and it re-runs whenever the
    // browser's answer about audio changes. Measured on a phone-sized page:
    // the reader's first tap flipped that answer, the effect ran again, found
    // he had already greeted, and sent him straight to rest. So the one tap
    // that was meant to let him be heard was the tap that silenced him, after
    // his first sentence. Once he is anywhere but waiting in the wings, how
    // he arrived is settled.
    if (phase !== "wait") return
    // The hold above. Nothing is on screen yet, so there is nothing to
    // explain and nothing to apologise for: he simply has not come in.
    if (voice && needsGesture && !cameInUnheard) return
    // Already said hello, so he is simply HERE: in the corner, settled,
    // quiet, and still somebody you can press. He used to be set to "gone"
    // in this case, which meant that every time you came back to the home
    // page from a chapter the companion was not on the page at all. A
    // companion who exists only during his own introduction is an
    // announcement.
    if (greetedThisLoad) {
      if (resumeBeat != null && resumeBeat < lines.length) {
        const b = resumeBeat
        resumeBeat = null
        setBeat(b); setPhase("land"); return
      }
      setPhase("rest"); return
    }

    // HE DOES NOT INTERRUPT A FIRST PARAGRAPH ON A PHONE.
    //
    // On a wide screen the bubble opens into the gutter beside the column
    // and covers nothing anybody is reading. On a phone there is no
    // gutter: measured at 390 wide, the bubble sat on top of two lines of
    // the opening paragraph for twenty seconds, which is a greeting
    // delivered by standing in front of the page. So on a narrow screen he
    // waits until the reader has moved: four tenths of a screen of
    // scrolling says they have read the top and are travelling, and the
    // two lines he then lands on are not the two they are looking at.
    // After forty seconds he comes in anyway, because a companion nobody
    // ever meets is not a companion, and a reader who has sat still that
    // long is not mid-sentence either.
    const land = () => {
      if (greetedThisLoad) return
      greetedThisLoad = true
      setPhase("land")
    }
    if (narrow) {
      let fired = false
      const go = () => { if (!fired) { fired = true; cleanup(); land() } }
      const onScroll = () => {
        if (window.scrollY > window.innerHeight * 0.4) go()
      }
      // Six seconds, not forty: he now arrives with the invitation to tap
      // him, and an invitation nobody sees for forty seconds is no use.
      const late = setTimeout(go, reduce ? 1200 : 6000)
      const cleanup = () => {
        clearTimeout(late)
        window.removeEventListener("scroll", onScroll)
      }
      window.addEventListener("scroll", onScroll, { passive: true })
      onScroll()
      return cleanup
    }
    const t = setTimeout(land, reduce ? 400 : 2200)
    return () => clearTimeout(t)
  }, [mounted, lines.length, reduce, narrow, voice, needsGesture, cameInUnheard, phase])

  // He lands, and THEN he speaks. The gap is the difference between
  // somebody arriving and a dialogue box opening: you get to see him come
  // in and put his feet down before any words appear.
  //
  // It was 620ms, which is how long the spring takes to settle, so the
  // first word landed the instant the bouncing stopped and the two read as
  // one event: a thing appeared and it was already talking. Simone, on the
  // home page: do not have him speak the moment you walk in. So the two are
  // separated properly. He arrives, he is visibly there, he does one of his
  // idle fidgets, and then he says something, which is what a person in a
  // room does and what a notification does not.
  //
  // The arrival itself moved from 1500ms to 2200ms for the same reason: the
  // hero above runs its own entrance for about seven tenths of a second,
  // and landing at 1.5s put him in the corner while the reader was still on
  // the first sentence. First word now at about 3.9 seconds.
  useEffect(() => {
    if (phase !== "land") return
    const t = setTimeout(() => setPhase("in"), reduce ? 120 : 1700)
    return () => clearTimeout(t)
  }, [phase, reduce])

  const talking = phase === "in"
  const cur = quip ? { t: quip, m: "idle" } : (talking ? L[beat] : null)
  const said = cur ? cur.t : null
  // HOLDING, NOT WITHHOLDING. The line is still handed to the engine, and
  // on a browser that was going to play it anyway (Firefox, Safari, a tab
  // the reader has already used) nothing below changes anything: audio
  // starts, `startedOn` turns true, and the script runs as usual. What
  // this does is stop the CLOCK while the browser is telling us, in
  // advance, that it will refuse, so a sentence nobody can hear is not
  // walked past before the press that would have played it. Verified on a
  // real Windows machine: `hasBeenActive` is false in a tab nobody has
  // touched, and some builds then speak anyway, which is exactly why this
  // holds the pacing rather than holding the sentence.
  const waiting = talking && voice && needsGesture && !waitedOut
    && !startedOn(said)

  // The cap on the wait above. Armed only while he is actually waiting, so
  // a reader who presses at once never starts the clock.
  useEffect(() => {
    if (!waiting) return
    // A minute, not fifteen seconds: while he waits the first line is on
    // screen with the invitation beside it, which is worth more than the
    // rest of the script read in silence.
    const t = setTimeout(() => setWaitedOut(true), 60000)
    return () => clearTimeout(t)
  }, [waiting])

  // The typewriter. One interval per line, killed the moment the line
  // changes, and skipped entirely for a reader who has asked the operating
  // system for less motion: for them the sentence is simply there.
  useEffect(() => {
    if (!said) { setTyped(""); return }
    if (reduce) { setTyped(said); return }
    setTyped("")
    const step = Math.max(12, Math.round(typeMs(said) / said.length))
    let i = 0
    const id = setInterval(() => {
      i += 1
      setTyped(said.slice(0, i))
      if (i >= said.length) clearInterval(id)
    }, step)
    return () => clearInterval(id)
  }, [said, reduce])

  const done = !said || typed.length >= said.length

  // One beat at a time, on its own, and the clock does not start until the
  // line has finished typing. Re-armed on `voice`, because turning the
  // voice on mid-sentence lengthens the line already on screen.
  // A LINE THAT IS WAITING FOR THE FIRST TOUCH DOES NOT GET OVERTAKEN.
  // Chrome refuses speech until the page has been pressed, so Pi's opening
  // line is parked and replayed on that press. While it was parked the clock
  // below kept running, so by the time the press came the parked line was no
  // longer the line on screen and was dropped: the reader saw two lines in
  // silence and first heard the third. So the clock stops while audio is
  // blocked. He holds the sentence, the bubble says what it is waiting for,
  // and the press starts the voice on the line the reader is actually
  // looking at. The flag clears on the press or when the wait gives up, and
  // the line he is holding is the one that is spoken.
  useEffect(() => {
    if (phase !== "in" || !done) return
    if (voice && blocked) return
    // Waiting for the press. The script has not begun, so there is nothing
    // to advance, and the line on screen is the invitation itself.
    if (waiting) return
    const text = L[beat] && L[beat].t
    if (text == null) { setPhase("rest"); return }
    clearTimeout(timer.current)
    // Three clocks, and which one is running is the whole of the pacing.
    // Voice off: read it. Voice on and this sentence is being spoken: hold it
    // for as long as the sentence takes. Voice on and the engine has the
    // sentence but has not started: hold it long enough that the clock cannot
    // interrupt audio that is still on its way. See waitForVoiceMs.
    // Four clocks now, and which one is running is the whole of the pacing.
    // Voice off: read it. The voice has finished this sentence, or has
    // given up on it: a beat, and on. The voice is speaking it: hold it for
    // as long as the sentence takes. The voice has it and has not started:
    // the backstop above, which is long enough that the clock can never be
    // what stops a line from being heard.
    //
    // AND "ENDED" IS NOT THE SAME AS "WAS HEARD". Coach reports the end of a
    // line even when the end is a failure, which is deliberate and is what
    // keeps the script moving on a machine with no voices at all. Every such
    // line was then given the 700ms that belongs to a sentence the reader
    // has just LISTENED to. Measured on the running home with the engine
    // unavailable: the four lines of the first meeting lasted 1.2 to 2.0
    // seconds each, so the first thing this project says to anybody was
    // unreadable, and it happened on exactly the machines that cannot hear
    // him. A line that ended without ever starting was never heard, so it is
    // paced by reading, like any other silent line.
    const wait = !voice ? holdFor(text, false)
      : endedOn(text) ? (startedOn(text) ? 700 : holdFor(text, false))
      : startedOn(text) ? holdFor(text, true)
      : waitForVoiceMs(text)
    const last = beat + 1 >= L.length
    timer.current = setTimeout(() => {
      if (last) setPhase("rest")
      else setBeat(b => b + 1)
    }, last ? wait + LINGER_LAST : wait)
    return () => clearTimeout(timer.current)
  }, [phase, beat, vox, lines, done, voice, blocked, waiting])

  // The idle loop. Only while he is settled and saying nothing, so a
  // fidget never cuts across a sentence, and never oftener than every nine
  // seconds, because a character who moves constantly is a character you
  // want to close. Three things: a glance around the room, a hop, and a
  // moment of looking thoughtful about nothing.
  useEffect(() => {
    if (phase !== "rest" || said || reduce) return
    let alive = true
    const timers = []
    const after = (ms, fn) => { const t = setTimeout(() => { if (alive) fn() }, ms); timers.push(t) }
    const schedule = () => {
      after(9000 + Math.random() * 7000, () => {
        const kind = ["look", "hop", "peek"][Math.floor(Math.random() * 3)]
        if (kind === "look") {
          setGlance(-1)
          after(700, () => setGlance(1))
          after(1500, () => { setGlance(0); schedule() })
        } else if (kind === "hop") {
          setFidget("hop")
          after(800, () => { setFidget(null); schedule() })
        } else {
          setFidget("peek")
          after(1600, () => { setFidget(null); schedule() })
        }
      })
    }
    schedule()
    return () => { alive = false; timers.forEach(clearTimeout); setFidget(null); setGlance(0) }
  }, [phase, said, reduce])

  // The second thought. Only once, only while he is settled and quiet, and
  // only if the reader has not sent him away.
  useEffect(() => {
    if (phase !== "rest" || said || thought.current) return
    const t = setTimeout(() => {
      thought.current = true
      { const A = pool(AFTERTHOUGHTS, AFTERTHOUGHTS_IT); setQuip(A[Math.floor(Math.random() * A.length)]) }
    }, 70000 + Math.random() * 40000)
    return () => clearTimeout(t)
  }, [phase, said])

  // A quip clears itself, so pressing him does not leave a bubble hanging
  // over the page forever.
  useEffect(() => {
    if (!quip || !done) return
    const t = setTimeout(() => setQuip(null),
      !voice ? holdFor(quip, false)
        : endedOn(quip) ? (startedOn(quip) ? 700 : holdFor(quip, false))
        : startedOn(quip) ? holdFor(quip, true)
        : waitForVoiceMs(quip))
    return () => clearTimeout(t)
  }, [quip, vox, done, voice])

  const inkC  = dark ? "#e8e0d4" : "#1a1814"
  const cardC = dark ? "#1b1813" : "#fffdf8"
  const warmC = dark ? "#d4703a" : "#b3541f"

  // Nothing at all before the component is on a client with a document to
  // portal into, and nothing if the page handed over an empty script.
  if (!mounted || !lines.length) return null

  // Sent away, and therefore a way back. Without one, a reader who presses
  // the cross once has removed the companion from the page with no hint
  // that he was ever there or that he could return, which is a strange
  // thing to do to the character the whole page is about. A small disc
  // with his mark on it, in the corner he left from.
  if (phase === "gone") {
    return createPortal(
      <motion.button onClick={() => { pokes.current = 0; setPhase("rest") }}
        initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }}
        whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.94 }}
        aria-label={tr("Bring Pi back", "Richiama Pi")}
        title={tr("Bring Pi back", "Richiama Pi")}
        style={{ position: "fixed", right: narrow ? 12 : 22, bottom: narrow ? 12 : 18,
                 zIndex: 140, width: 38, height: 38, borderRadius: 999, cursor: "pointer",
                 border: `1.5px solid ${warmC}55`, background: cardC, color: warmC,
                 fontFamily: "Georgia,serif", fontSize: "1.15rem", fontWeight: 700,
                 lineHeight: 1, padding: 0, display: "grid", placeItems: "center",
                 boxShadow: dark ? "0 6px 18px rgba(0,0,0,0.4)"
                                 : "0 6px 18px rgba(26,24,20,0.12)" }}>
        π
      </motion.button>, document.body)
  }

  if (phase === "wait") return null

  const size = narrow ? 56 : 76
  // Where he is looking. At the words while he says them, which on a wide
  // screen are to his left; wherever the fidget sent him when he is idle;
  // and straight ahead otherwise.
  const look = said ? (narrow ? 0 : -1) : glance
  const drift = reduce ? { x: 0, y: 0 } : DRIFT[beat % DRIFT.length]
  // Mouth moving while the words arrive, still once the line is out. The
  // voice, when it is on, drives the mouth through Coach's own speech
  // state, so this is only for the silent case.
  // THE MOUTH FOLLOWS THE VOICE, NOT THE TYPEWRITER, WHENEVER THERE IS A
  // VOICE. Mouthing along with the typing was written for a silent Pi and it
  // is right when the voice is off. With the voice on it is wrong: the
  // engine takes over a second to produce the first sound, so the mouth ran
  // through the whole line in silence and then started again when the audio
  // finally arrived. Measured here: nine mouth movements before a word came
  // out. With the voice on the mouth now waits and moves only while there is
  // something to hear.
  const mouthing = !!said && !done && !startedOn(said) && !voice

  // Pressing Pi does two things at once, and they are the same thing: it
  // gives the browser the gesture it wants before it will play any audio,
  // and it asks him to say something.
  const poke = () => {
    // A PRESS WHILE HE IS WAITING TO BE HEARD MEANS "SPEAK", NOT "NEXT".
    // The browser wants a gesture before it will play anything, and this
    // press IS that gesture: by the time this handler runs, the line that
    // was parked is already on its way to the speakers. Advancing the
    // script here would move to the next line and cut off the sentence the
    // press had just bought, which is the one thing a reader pressing a
    // note that says "press to hear him" cannot have meant.
    if (voice && blocked) { if (!done) setTyped(said); return }
    // Pressing him while the browser is still refusing is the press that
    // lifts the refusal, and nothing else. The line on screen is already
    // parked and on its way to the speakers; advancing here would move to
    // the next one and cut off the sentence the press just bought.
    if (waiting) return
    if (talking) {
      // Mid-sentence: finish the typing on the first press, move on with
      // the next. Jumping straight to the next line on a half-typed one
      // loses the half he had not said yet.
      if (!done) { setTyped(said); return }
      clearTimeout(timer.current)
      if (beat + 1 >= L.length) setPhase("rest")
      else setBeat(b => b + 1)
      return
    }
    if (!done) { setTyped(said); return }
    const n = pokes.current++
    { const Q = pool(QUIPS, QUIPS_IT), K = pool(POKED, POKED_IT)
      setQuip(n < Q.length ? Q[n] : K[(n - Q.length) % K.length]) }
  }

  const ink = inkC, card = cardC, warm = warmC

  const node = (
    <div style={{ position: "fixed", right: narrow ? 12 : 22, bottom: narrow ? 12 : 18,
                  zIndex: 140, pointerEvents: "none" }}>
      <motion.div
        initial={reduce ? { opacity: 0 } : { opacity: 0, x: 150, y: 210, rotate: 14, scale: 0.7 }}
        animate={reduce
          ? { opacity: 1 }
          : { opacity: 1, x: drift.x, y: drift.y, rotate: 0, scale: 1 }}
        transition={reduce
          ? { duration: 0.4 }
          : { type: "spring", stiffness: 70, damping: 13, mass: 0.9 }}
        // Speech comes out of a head, so the bubble is level with his, not
        // with his shoes. column-REVERSE on a phone, so Pi stays in the
        // corner he landed in and the words go above him: plain column put
        // the bubble in the corner and lifted Pi up the screen the moment
        // he opened his mouth, which is a figure being pushed about by its
        // own speech.
        style={{ display: "flex", flexDirection: narrow ? "column-reverse" : "row-reverse",
                 alignItems: narrow ? "flex-end" : "flex-start",
                 gap: narrow ? 8 : 14 }}>

        {/* Pi, floating. The bob is a separate layer from the arrival and
            the drift, so a spring settling and a slow float can both be
            true at the same time without fighting over one transform.

            `autoSpeak` is tied to whether there is a line, not left on.
            <Coach> invents one when it has no message and its mood
            changes, which is right inside a chapter, where a mood change
            IS the event. Here it meant that the instant Pi landed, before
            his first word, he said a random sentence out of the idle pool
            out loud. Measured: "Still here." arriving half a second
            before "Oh. Somebody actually came." */}
        <motion.div
          animate={reduce ? {} : (fidget === "hop"
            ? { y: [0, -18, 2, -6, 0] }
            : { y: [0, -7, 0] })}
          transition={fidget === "hop"
            ? { duration: 0.75, ease: "easeOut" }
            : { repeat: Infinity, duration: 3.4, ease: "easeInOut" }}
          // He settles when he stops talking: a step smaller, out of the
          // way, still there. The scale lives on this wrapper rather than
          // on the `size` prop so the drawing is never re-laid-out.
          // THE TAP, ON A PHONE, BELONGS TO WHATEVER HE IS STANDING ON.
          // He overlaps the chapter cards there and every card is the button
          // that opens its chapter, so index.css turns pointer-events off
          // for `.pi-row.pi-solo > .pi-figure` under 600px. It is done in CSS
          // and not here because the flags this component has for "he is
          // saying something" stay set long after the words are gone: two
          // attempts from this line read auto sixteen seconds into silence.
          // AND ON A PHONE, WHEN HE HAS NOTHING TO SAY, HE LETS THE PAGE
          // THROUGH HIM. He stands in the bottom right corner of a 390px
          // screen, which is on top of whatever the reader has scrolled to:
          // caught on the home page standing over the first words of "Your
          // mathematical mind", and on a chapter slide over the button that
          // throws the keys. The taps already pass through him, so what was
          // left was the ink. Quiet, he is a little over half there and
          // still perfectly visible as a figure; the moment he speaks he is
          // whole again, because then he is the thing being read. `said` is
          // the line itself and is null at rest, which is the one flag in
          // here that genuinely tracks silence.
          style={{ pointerEvents: "auto", cursor: "pointer", flexShrink: 0,
                   position: "relative", lineHeight: 0,
                   opacity: narrow && !said ? 0.6 : 1,
                   transform: said ? "scale(1)" : "scale(0.8)",
                   transformOrigin: "bottom right",
                   transition: "transform 0.5s cubic-bezier(0.22,0.61,0.36,1), opacity 0.45s ease" }}
          onClick={poke}
          title={voice ? "Pi" : tr("Press Pi to hear him", "Premi Pi per sentirlo")}>
          <Coach mood={cur ? cur.m : (fidget === "peek" ? "thinking" : "idle")}
            look={look} dark={dark} size={size} message={said}
            // THE LINE IS STILL HANDED OVER, EVEN PAST THE CAP. Holding it
            // back was tried here and is wrong: `hasBeenActive` is false on
            // some builds that then speak perfectly well, and on those a
            // withheld line is a voice switched off by a guess. The reader
            // who gets this far pressed nothing for forty-five seconds, and
            // for them the note beside his name is the old honest answer to
            // a coach with his mouth shut. What has changed is that nobody
            // else ever reaches it.
            showBubble={false} autoSpeak={!!said} mouthing={mouthing} quietFx rowGap="0"
            onSpeechStart={() => setVox({ key: said, started: true, ended: false })}
            onSpeechEnd={() => setVox(v =>
              v.key === said ? { ...v, ended: true }
                             : { key: said, started: false, ended: true })}/>
        </motion.div>

        <AnimatePresence mode="wait">
          {said && (
            <motion.div key={said}
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.97 }}
              transition={{ duration: 0.24, ease: [0.22, 0.61, 0.36, 1] }}
              style={{ pointerEvents: "auto", position: "relative",
                       maxWidth: narrow ? "min(80vw, 330px)" : 380,
                       background: card, border: `1.5px solid ${warm}55`,
                       borderRadius: 18, padding: "0.9rem 1.1rem 1rem",
                       // A CARD THAT LANDS ON A PARAGRAPH HAS TO LOOK
                       // LIKE IT IS IN FRONT OF IT. On a phone there is
                       // no margin to sit in, so the bubble always comes
                       // down on the reading column, and one soft shadow
                       // at 14% left the lines underneath running
                       // straight into its edge: the eye read the card
                       // and the paragraph as the same plane and tried
                       // to carry on reading through it. Two layers do
                       // the job a backdrop blur would do without
                       // blurring anything: a tight dark edge that
                       // separates the border from whatever is behind
                       // it, and the wide soft one that was already
                       // there, deepened.
                       boxShadow: dark
                         ? "0 2px 6px rgba(0,0,0,0.5), 0 18px 44px rgba(0,0,0,0.55)"
                         : "0 2px 6px rgba(26,24,20,0.10), 0 18px 44px rgba(26,24,20,0.22)" }}>
              {/* The tail, pointing at the head it came out of. A rotated
                  square with two of its borders showing, so the card's own
                  outline carries on round the point. On a phone the stack
                  turns vertical and the tail goes to the bottom edge. */}
              <span aria-hidden="true" style={{ position: "absolute",
                ...(narrow ? { bottom: -7, right: 24 } : { right: -7, top: 30 }),
                width: 12, height: 12, background: card, transform: "rotate(45deg)",
                borderTop: narrow ? "none" : `1.5px solid ${warm}55`,
                borderRight: `1.5px solid ${warm}55`,
                borderBottom: narrow ? `1.5px solid ${warm}55` : "none",
                borderLeft: "none" }}/>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem",
                            marginBottom: "0.45rem" }}>
                {/* 11.8px, the only type on the home page under the floor
                    this project set for its own eyebrows. */}
                <span style={{ fontFamily: "'DM Mono',monospace", fontSize: "max(12.4px, 0.8rem)",
                               letterSpacing: "0.16em", textTransform: "uppercase",
                               color: warm, fontWeight: 800 }}>
                  Pi
                </span>
                {/* SAYING WHY HE IS SILENT, INSTEAD OF JUST BEING SILENT.
                    Chrome refuses to speak until the page has been touched,
                    and refuses without a word: the reader watches a coach
                    whose mouth is shut and concludes the voice is broken.
                    When a line is sitting in that queue the note turns into
                    an invitation, and because pressing it is itself the
                    touch that unlocks the engine, pressing it plays the
                    line that is on screen. It disappears the moment
                    anything on the page is pressed, here or elsewhere. */}
                {voice && (blocked || waiting) && (
                  <motion.span role="button" tabIndex={0}
                    animate={{ boxShadow: [`0 0 0 0 ${warm}55`, `0 0 0 7px ${warm}00`] }}
                    transition={{ duration: 1.5, repeat: Infinity, ease: "easeOut" }}
                    style={{ display:"inline-flex", alignItems:"center", gap:"0.35rem", cursor:"pointer",
                             fontFamily:"'DM Mono',monospace", fontSize:"max(12.4px, 0.84rem)",
                             letterSpacing:"0.05em", color:"#fffdf8", fontWeight: 800,
                             background: warm, borderRadius: 999, padding: "0.3rem 0.7rem",
                             whiteSpace:"nowrap" }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3.6 9.4h3.1L11.4 5.4a0.6 0.6 0 0 1 1 0.46v12.3a0.6 0.6 0 0 1-1 0.46L6.7 14.6H3.6a0.9 0.9 0 0 1-0.9-0.9v-3.4a0.9 0.9 0 0 1 0.9-0.9z" fill="#fffdf8"/>
                      <path d="M15.6 9.3a3.9 3.9 0 0 1 0 5.4M18.4 6.9a7.6 7.6 0 0 1 0 10.2" stroke="#fffdf8" strokeWidth="1.9" fill="none" strokeLinecap="round"/>
                    </svg>
                    {tr("Tap to hear Pi", "Tocca per sentire Pi")}
                  </motion.span>
                )}
                {/* The same mute switch as everywhere else in the app, in
                    the place a reader is most likely to want it: beside the
                    first thing he ever says to them. */}
                {/* A TARGET, NOT A GLYPH. Measured on a phone these two were
                    12x14 and 14x13 px of pressable area, which is a quarter
                    of what a thumb aims at, and they sit next to each other:
                    the mute and the dismiss, two presses apart in effect and
                    two pixels apart on screen. The mark stays the size it
                    was; the box around it grows to forty, and a negative
                    margin keeps the header the height it already had. */}
                <button onClick={() => {
                    if (!voice) { setVoiceOn(true); setQuietOffer(false); return }
                    stopSpeaking()
                    setQuietOffer(true)
                    clearTimeout(quietTimer.current)
                    quietTimer.current = setTimeout(() => setQuietOffer(false), 6000)
                  }}
                  aria-label={voice ? tr("Stop this line", "Ferma questa frase") : tr("Let Pi speak", "Fai parlare Pi")}
                  title={voice ? tr("Stop this line.", "Ferma questa frase.") : tr("Let Pi speak", "Fai parlare Pi")}
                  style={{ marginLeft: "auto", background: "none", border: "none",
                           // Forty measured 39 at 360 and the floor is 44.
                           width: 44, height: 44, margin: "-11px 0 -11px auto", padding: 0,
                           display: "inline-flex", alignItems: "center", justifyContent: "center",
                           cursor: "pointer", color: warm,
                           fontSize: "0.9rem", lineHeight: 1, opacity: voice ? 0.75 : 0.35 }}>
                  {voice ? "\u266a" : "\u266a\u0338"}
                </button>
                {voice && quietOffer && (
                  <QuietOffer dark={dark} onQuiet={() => { setQuietOffer(false); setVoiceOn(false) }}/>
                )}
                {/* THE WAY OUT BELONGS TO THE THING IT CLOSES. It used
                    to be pinned to the corner of the whole arrangement,
                    twenty-four pixels above it and twenty-three to the
                    right, which on a phone puts a small circle in the
                    middle of a paragraph with nothing around it to say
                    what it shuts. While there is a bubble it sits in the
                    bubble's own header, next to the speaker, where the
                    two controls that act on Pi are one pair. The corner
                    button below takes over once he has stopped talking,
                    because then there is no header to put it in. */}
                <button onClick={() => setPhase("gone")} aria-label={tr("Send Pi away", "Manda via Pi")}
                  title={tr("Send Pi away", "Manda via Pi")}
                  style={{ background: "none", border: "none",
                           width: 44, height: 44, margin: "-11px -10px -11px 0", padding: 0,
                           display: "inline-flex", alignItems: "center", justifyContent: "center",
                           cursor: "pointer", color: warm,
                           fontSize: "max(12.4px, 0.82rem)", lineHeight: 1, opacity: 0.6 }}>
                  ✕
                </button>
              </div>
              {/* The line, at reading size. It was a step under body text,
                  which is the wrong way round: this is the one thing on the
                  page somebody is being asked to read right now. The box
                  holds the FULL line at its final height from the first
                  frame, so the card does not grow line by line while the
                  words type into it and shove the page about. */}
              <div style={{ position: "relative",
                            fontFamily: "'Fraunces',serif",
                            fontSize: narrow ? "1.1rem" : "1.2rem",
                            color: ink, lineHeight: 1.5, fontWeight: 500 }}>
                <span aria-hidden="true" style={{ visibility: "hidden" }}>{said}</span>
                <span style={{ position: "absolute", inset: 0 }}>
                  {typed}
                  {!done && (
                    <span aria-hidden="true"
                      style={{ display: "inline-block", width: "0.46em", height: "1.05em",
                               marginLeft: 1, verticalAlign: "-0.14em", borderRadius: 2,
                               background: warm, opacity: 0.55 }}/>
                  )}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* The way out. Small, quiet, and always there once he has landed.
          Sending him away is for this page view only: the next load he is
          back, because a companion dismissed once is not a companion
          dismissed for ever. */}
      {/* The painted circle stays 21px, which is the size this corner wants.
          The thing a finger has to hit does not: measured on a phone the
          target was 21 by 21, half the 44 a touch target needs, so sending
          him away on the device where he takes up the most room was the
          hardest press on the page. The button is 44 and transparent, the
          circle is drawn inside it, and the corner looks exactly as it
          did. */}
      {/* AND A WAY BACK, WHEREVER HE IS. The quiet switch lives in the
          bubble's header, and the bubble closes the moment he stops
          talking, so a reader who went quiet on this page and changed
          their mind a minute later had nothing to press until they opened
          a chapter. The crossed mark sits in the corner for exactly as
          long as the voice is off, and one tap brings him back. */}
      {!voice && <button onClick={() => setVoiceOn(true)} aria-label={tr("Let Pi speak", "Fai parlare Pi")}
        title={tr("Let Pi speak", "Fai parlare Pi")}
        style={{ position: "absolute", top: -24, right: 21, width: 44, height: 44,
                 border: "none", background: "transparent", padding: 0,
                 cursor: "pointer", pointerEvents: "auto",
                 display: "grid", placeItems: "center" }}>
        <span aria-hidden="true"
          style={{ width: 21, height: 21, borderRadius: 999,
                   border: `1px solid ${warm}44`, background: card, color: warm,
                   fontSize: "max(12.4px, 0.78rem)", lineHeight: 1, opacity: 0.8,
                   display: "grid", placeItems: "center" }}>
          {"\u266a\u0338"}
        </span>
      </button>}
      {!said && <button onClick={() => setPhase("gone")} aria-label={tr("Send Pi away", "Manda via Pi")}
        style={{ position: "absolute", top: -24, right: -23, width: 44, height: 44,
                 border: "none", background: "transparent", padding: 0,
                 cursor: "pointer", pointerEvents: "auto",
                 display: "grid", placeItems: "center" }}>
        <span aria-hidden="true"
          style={{ width: 21, height: 21, borderRadius: 999,
                   border: `1px solid ${warm}44`, background: card, color: warm,
                   fontSize: "max(12.4px, 0.78rem)", lineHeight: 1, opacity: 0.8,
                   display: "grid", placeItems: "center" }}>
          ✕
        </span>
      </button>}
    </div>
  )

  return createPortal(node, document.body)
}
