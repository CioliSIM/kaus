import { motion } from "framer-motion"
import { textSafe } from "./PlayCard"

// ── BackPill ─────────────────────────────────────────────────────────────────
// The quiet back control shared across the app: a tinted capsule, a hairline
// border in the same hue, small caps in mono, and an arrow that nudges
// leftward on a slow loop so the control reads as alive without competing
// with the page. A solid filled pill is louder than anything around it, so
// the tint and the hairline are the whole look.
//
// It lives in its own file because the same control written out separately
// in three components is exactly how three different back buttons end up in
// one app. One component, one look, every way out of every screen.
export default function BackPill({ onClick, children = "Home", hue, dark = false, style }) {
  const col = hue || (dark ? "#d4703a" : "#c8602a")
  // THE LABEL IS TEXT, THE TINT AND THE HAIRLINE ARE SURFACES, and the
  // same hue cannot do both jobs. `col` was used for all three, so the
  // warm accent printed its own small caps at 3.74:1 on its own 12%
  // tint: the way out of every chapter in the app, below the threshold
  // for type this size. textSafe deepens a hue only as far as it has
  // to, so the capsule and its border are unchanged and only the
  // lettering moves.
  const ink = textSafe(col, dark)
  return (
    <motion.button onClick={onClick}
      whileHover={{ x: -3, boxShadow: `0 8px 22px ${col}3d` }}
      whileTap={{ scale: 0.97 }}
      style={{ background: dark ? `${col}1e` : `${col}12`,
        border: `1.5px solid ${col}66`, borderRadius: 999,
        padding: "0.55rem 1.2rem 0.55rem 1rem", color: ink,
        fontFamily: "'DM Mono',monospace", fontSize: "0.92rem", fontWeight: 800,
        letterSpacing: "0.12em", textTransform: "uppercase", cursor: "pointer",
        display: "inline-flex", alignItems: "center", gap: "0.55rem",
        boxShadow: `0 3px 12px ${col}1f`, transition: "box-shadow 0.2s",
        ...style }}>
      <motion.span aria-hidden="true"
        animate={{ x: [0, -4, 0] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
        style={{ display: "inline-block", fontSize: "1.05rem" }}>←</motion.span>
      {children}
    </motion.button>
  )
}
