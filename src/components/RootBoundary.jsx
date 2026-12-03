// RootBoundary.jsx: the last thing between any thrown error and a white page.
//
// WHY. Every chapter is already wrapped (ChapterBoundary in Module.jsx) and
// so is Practice, but the shell around them was not, and neither was Home,
// the opening essay, the map or the onboarding questions. Anything that
// threw outside a chapter unmounted the whole tree and left the reader with
// a blank window: no header, no message, no way back, and nothing on screen
// to suggest the site was even running.
//
// The cases are ordinary rather than exotic. A reader with the tab open
// while a new version is published asks for a chunk that no longer exists.
// A saved record written by an older build reaches a newer one. A phone
// drops its connection half way through a lazy import. None of those is a
// bug worth a white page.
//
// THIS SCREEN IS MEANT TO BE UNREACHABLE. Two things try before it:
// lazyRetry.js fetches every screen twice and then reloads the page once by
// itself, and the check below does the same for a failed import that threw
// from somewhere else. By the time these words are on screen, the automatic
// cures have been spent, which is why the one button that acts is a reload
// and not a retry: React keeps the REJECTED promise of a failed lazy
// import, so re-rendering the same screen returns the same failure without
// touching the network.
//
// NOTHING HERE DELETES ANYTHING. An earlier version of this page offered to
// clear the saved record, which is a cure for exactly one family of causes
// and a loss for every other, offered at the worst possible moment: to
// somebody who has just been told something broke and who cannot know which
// family they are in. Progress belongs to the reader, and a page that has
// failed has no standing to propose throwing it away. The second button is
// the opposite of that one: it writes the record out to a file and changes
// nothing.
import { Component } from "react"
import { L } from "./lang"
import { requestChunkReload } from "./lazyRetry"

const MONO = "'DM Mono',monospace"
const SERIF = "'Fraunces',serif"

// Our own keys, and only ours, and the writer that puts them in a file.
// Both come from record.js rather than being declared here a second time:
// the home page offers the same copy, and a record saved from the crash
// screen and a record saved from the foot of the home page have to be the
// same file or the import is a lottery.
import { OURS, saveRecord } from "./record"

// A failed module fetch, as the browsers word it. Chrome says "Failed to
// fetch dynamically imported module", Firefox "error loading dynamically
// imported module", Safari "Importing a module script failed". Deliberately
// narrow: a missing export or a syntax error is a build that is broken for
// everybody and reloading cannot cure it, so those are not matched and the
// reader gets the message instead of a pointless round trip.
const CHUNK = /(dynamically imported module|importing a module script failed|chunkloaderror|failed to fetch dynamically)/i

function Failed({ dark, onReload, onSave, saveState, hasRecord }) {
  const ink  = dark ? "#e8e0d4" : "#1a1814"
  const ink2 = dark ? "#9e9080" : "#4a4540"
  const bdr  = dark ? "#2a2620" : "#ddd5c8"
  const warm = dark ? "#d4703a" : "#c8602a"
  const btn = {
    cursor: "pointer", borderRadius: 12, padding: "0.72rem 1.15rem",
    fontFamily: MONO, fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.04em",
    minHeight: 44,
  }
  const saved = saveState === "done"
  const failedToSave = saveState === "failed"
  return (
    <div role="alert" style={{
      minHeight: "100dvh", background: dark ? "#0f0e0c" : "#f9f6f0",
      display: "flex", alignItems: "center", justifyContent: "center",
      padding: "2rem 1.2rem" }}>
      <div style={{ maxWidth: 560 }}>
        <div style={{ fontFamily: MONO, fontSize: "0.9rem", fontWeight: 800,
          letterSpacing: "0.16em", textTransform: "uppercase", color: warm,
          marginBottom: "0.7rem" }}>
          {L("This page did not load", "Questa pagina non si è caricata")}
        </div>
        <h1 style={{ fontFamily: SERIF, fontSize: "clamp(1.7rem, 6vw, 2.3rem)",
          fontWeight: 400, letterSpacing: "-0.02em", color: ink,
          lineHeight: 1.15, margin: "0 0 0.9rem" }}>
          {L("Not your doing, and nothing you have done here is lost.", "Non è colpa tua, e niente di quello che hai fatto qui è andato perso.")}
        </h1>
        <p style={{ fontSize: "1.12rem", color: ink2, lineHeight: 1.7, margin: "0 0 0.8rem" }}>
          {L(`The most common reason is the dullest one: a new version of the site
          went up while this tab was open, so the page asked for a piece of the
          old one. If that is what happened, this page has already tried again
          on its own, so reloading by hand is the next thing worth pressing.`,
          "Il motivo più comune è il più noioso: mentre questa scheda era aperta è uscita una nuova versione del sito, e la pagina ha chiesto un pezzo di quella vecchia. Se è andata così, la pagina ha già riprovato da sola, quindi la prossima cosa da premere è ricaricare a mano.")}
        </p>
        <p style={{ fontSize: "1.12rem", color: ink2, lineHeight: 1.7, margin: "0 0 1.4rem" }}>
          {L(`Your ratings, your season and the mistakes being held for you are
          saved on this device and are untouched by any of this.`,
          "I tuoi rating, la tua stagione e gli errori che ti teniamo da parte sono salvati su questo dispositivo, e niente di tutto questo li ha toccati.")}
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.7rem" }}>
          <button type="button" onClick={onReload}
            style={{ ...btn, border: "none", background: warm, color: "#fff" }}>
            {L("Reload the page", "Ricarica la pagina")}
          </button>
          {hasRecord ? (
            <button type="button" onClick={onSave} disabled={saved}
              style={{ ...btn, background: "transparent", color: saved ? ink2 : ink,
                border: `1.5px solid ${bdr}`, opacity: saved ? 0.6 : 1 }}>
              {saved ? L("Saved to your downloads", "Salvato nei download") : L("Save a copy of your record", "Salva una copia del tuo registro")}
            </button>
          ) : null}
        </div>
        {hasRecord ? (
          <p style={{ fontFamily: MONO, fontSize: "max(12.4px, 0.88rem)", color: ink2,
            lineHeight: 1.6, margin: "1.1rem 0 0" }}>
            {failedToSave
              ? L("The file could not be written, which this browser sometimes refuses to explain. Reloading is unaffected, and nothing was changed.", "Il file non si è potuto scrivere, e a volte questo browser si rifiuta di spiegare perché. Ricaricare funziona lo stesso, e non è cambiato niente.")
              : L("The second one copies what is saved here into a file you keep. It takes a copy, it moves nothing, and it deletes nothing.", "Il secondo copia quello che è salvato qui in un file che tieni tu. Fa una copia, non sposta niente e non cancella niente.")}
          </p>
        ) : null}
      </div>
    </div>
  )
}

export default class RootBoundary extends Component {
  constructor(props) { super(props); this.state = { failed: false, saveState: "" } }
  static getDerivedStateFromError() { return { failed: true } }

  componentDidCatch(error, info) {
    // Logged rather than swallowed: a reader who reports this can be asked
    // for the console, and there is no error reporting service to send it to.
    console.error("Kaus failed at the root:", error, info && info.componentStack)
    // A piece of the site that did not arrive is worth one silent reload,
    // from the same budget lazyRetry spends, so this screen stays something
    // a reader never sees. Errors that a reload cannot cure fall straight
    // through to the message.
    const text = String((error && (error.message || error.name)) || "")
    if (CHUNK.test(text) && requestChunkReload()) {
      try { window.location.reload() } catch {}
    }
  }

  // Read once, and only when this screen is being drawn, so an ordinary load
  // never touches storage on behalf of a failure that did not happen.
  //
  // A key has to hold something before it is worth offering a copy of. Half
  // the keys this app owns are one-character flags (the essay has been read,
  // the room has been seen), and a button promising to save your record to
  // somebody whose record is the single character 1 is a button that lies in
  // a small way. Everything that is actually a record, the progress, the
  // ratings, the beliefs, is stored as JSON and is far longer than this.
  hasRecord() {
    if (this._has === undefined) {
      try {
        this._has = Object.keys(localStorage).some(
          (k) => OURS.test(k) && String(localStorage.getItem(k) || "").length > 8
        )
      } catch { this._has = false }
    }
    return this._has
  }

  reload = () => { try { window.location.reload() } catch {} }

  // A copy, never a move, and the same writer the home page uses. See
  // record.js for what goes in the file and why localStorage is left
  // exactly as it was.
  save = () => {
    this.setState({ saveState: saveRecord() ? "done" : "failed" })
  }

  render() {
    if (this.state.failed) {
      return <Failed dark={!!this.props.dark} onReload={this.reload}
        onSave={this.save} saveState={this.state.saveState}
        hasRecord={this.hasRecord()} />
    }
    return this.props.children
  }
}
