import { useEffect, useState } from "react"
import { getLang, setLang, LANG_EVT, prefersItalian } from "./lang"
import { stopSpeaking } from "./Coach"

// Re-renders on a change of language. App uses it to redraw the screen.
export function useLang() {
  const [l, set] = useState(getLang)
  useEffect(() => {
    const f = () => set(getLang())
    window.addEventListener(LANG_EVT, f)
    return () => window.removeEventListener(LANG_EVT, f)
  }, [])
  return l
}

// ── THE SWITCH ───────────────────────────────────────────────────────────────
// Two halves of one pill, EN and IT, the current one filled. Small enough to
// sit beside the wordmark, big enough for a thumb (44px tall). For a reader
// whose browser asks for Italian and who is still reading English, the IT
// half glows until it has been pressed or the other half has: the switch is
// worth finding, and it never flips by itself.
export default function LangSwitch({ dark = false, hue = "#c8602a", compact = false, style }) {
  const lang = useLang()
  const [hint] = useState(() => {
    try { return prefersItalian() && getLang() === "en" && !localStorage.getItem("kaus_lang") } catch { return false }
  })
  const ink = dark ? "#e8e0d4" : "#1a1814"
  const pick = l => {
    if (l === lang) return
    try { stopSpeaking() } catch {}
    setLang(l)
  }
  const half = (l, label, title) => {
    const on = lang === l
    const glow = hint && l === "it" && !on
    return (
      <button type="button" onClick={() => pick(l)} aria-pressed={on} title={title} lang={l}
        className={glow ? "kaus-lang-glow" : undefined}
        style={{ minWidth: compact ? 40 : 46, minHeight: 36, padding: "0 0.6rem", border: "none",
                 borderRadius: 999, cursor: on ? "default" : "pointer",
                 background: on ? hue : "transparent", color: on ? "#fffdf8" : ink,
                 fontFamily: "'DM Mono',monospace", fontWeight: 800, fontSize: "0.86rem",
                 letterSpacing: "0.08em", transition: "background 0.2s, color 0.2s" }}>
        {label}
      </button>
    )
  }
  return (
    <span role="group" aria-label="Language / Lingua"
      style={{ display: "inline-flex", alignItems: "center", gap: 2, padding: 3, borderRadius: 999,
               minHeight: 44, boxSizing: "border-box",
               background: dark ? "rgba(255,255,255,0.06)" : "rgba(255,253,248,0.92)",
               border: `1px solid ${dark ? "rgba(255,255,255,0.14)" : "#ddd5c8"}`,
               boxShadow: dark ? "none" : "0 2px 8px rgba(60,40,20,0.06)", ...style }}>
      <style>{`@keyframes kausLangGlow { 0%,100% { box-shadow: 0 0 0 0 ${hue}00 } 50% { box-shadow: 0 0 0 5px ${hue}33 } }
        .kaus-lang-glow { animation: kausLangGlow 1.8s ease-in-out infinite }
        @media (prefers-reduced-motion: reduce) { .kaus-lang-glow { animation: none } }`}</style>
      {half("en", "EN", "English")}
      {half("it", "IT", "Italiano")}
    </span>
  )
}
