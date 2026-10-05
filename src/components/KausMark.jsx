import { motion } from "framer-motion"

// ── KausMark ──────────────────────────────────────────────────────────────────
// The mark is ∴, the sign mathematics uses for "therefore": one premise above,
// two consequences under it. The glyph itself is drawn as dust by most faces
// and disappears next to a 4rem serif name, so it is set here as geometry
// instead. The SVG box ends exactly at the bottom of the lower dots, which is
// what a baseline-aligned flex row needs: the two feet sit on the name's own
// baseline and the apex rises into the x-height, so the mark reads as part of
// the word rather than a superscript added to it.
//
// `size` is in em, so the mark scales with whatever type it sits beside and
// never needs a second number when the heading is re-tuned.
//
// `draw` plays the inference instead of printing it: the premise lands first,
// the two consequences follow it. It is the shortest possible demonstration of
// the thing the whole app is about, it costs 0.6s, and it is only ever used
// where the mark is the subject rather than the decoration.
export default function KausMark({ color, size = 0.5, style, draw = false }) {
  const DOTS = [[13, 4.6], [4.6, 18.4], [21.4, 18.4]]
  return (
    <svg aria-hidden="true" viewBox="0 0 26 23" width={`${size}em`} height={`${size}em`}
      style={{ display: "inline-block", flex: "0 0 auto", overflow: "visible", ...style }}>
      {DOTS.map(([cx, cy], i) => (
        draw ? (
          <motion.circle key={i} cx={cx} cy={cy} r={3.5} fill={color}
            initial={{ opacity: 0, scale: 0.3 }}
            animate={{ opacity: 1, scale: 1 }}
            style={{ originX: `${cx}px`, originY: `${cy}px` }}
            transition={{ duration: 0.3, delay: 0.1 + i * 0.16, ease: "backOut" }} />
        ) : (
          <circle key={i} cx={cx} cy={cy} r={3.5} fill={color} />
        )
      ))}
    </svg>
  )
}
