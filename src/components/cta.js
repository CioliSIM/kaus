// ── THE HOUSE BUTTON ────────────────────────────────────────────────────────
// One look for every button that starts something, so a reader learns it
// once. Before this the site spoke in two hands: the intro, the questions
// and the chapter doors set their buttons in the serif, sentence case, and
// the front page and the training ground set theirs in the mono, all
// capitals, so "Go on" and "START TRAINING" sat one tap apart looking like
// two different products. Simone: too many things presented in a mediocre
// way. The serif wins because it is the voice of everything a reader is
// asked to read here; the mono stays for what is chrome rather than an
// invitation: the small pills that move you between places, eyebrows,
// counts.
//
//   solid   the one thing to press on its card, filled, white type
//   ghost   the second door beside it, outlined in the same hue
//   quiet   a way out ("Not now", "Skip"): text only, underlined, never
//           competing with the door it sits beside
//
// The fill is walked down until white type on it clears 4.5:1 (whiteOn), the
// same guarantee the shared Btn gives, so a warm button is never the pale
// orange that white text disappears into.
import { whiteOn } from "./textSafe"

export function ctaStyle(hue, { kind = "solid", wide = false, size = "md", dark = false } = {}) {
  const h = size === "lg" ? 56 : size === "sm" ? 42 : 50
  const base = {
    display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "0.5rem",
    minHeight: h, padding: size === "sm" ? "0 0.95rem" : "0 1.25rem",
    width: wide ? "100%" : undefined, boxSizing: "border-box",
    borderRadius: 14, cursor: "pointer", textAlign: "center",
    fontFamily: "'Fraunces',serif", fontWeight: 700, lineHeight: 1.2,
    fontSize: size === "lg" ? "1.12rem" : size === "sm" ? "0.98rem" : "1.05rem",
    letterSpacing: "-0.005em",
    transition: "background 0.18s, color 0.18s, box-shadow 0.18s, transform 0.18s",
  }
  if (kind === "quiet") {
    return { ...base, minHeight: 44, padding: "0 0.4rem", background: "none", border: "none",
             boxShadow: "none", fontFamily: "inherit", fontWeight: 600,
             fontSize: size === "sm" ? "0.95rem" : "1rem",
             color: hue, textDecoration: "underline", textUnderlineOffset: "0.22em",
             textDecorationThickness: "1px", textDecorationColor: `${hue}80` }
  }
  if (kind === "ghost") {
    return { ...base, background: dark ? "transparent" : "#fffdf8", color: hue,
             border: `1.5px solid ${hue}99`, boxShadow: "none" }
  }
  const fill = whiteOn(hue)
  return { ...base, background: fill, color: "#fffdf8", border: "none",
           boxShadow: `0 8px 20px ${hue}3d` }
}

// The arrow every forward button carries, drawn the same way everywhere.
export const ARROW = "→"
