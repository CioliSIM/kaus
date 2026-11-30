// ── Frac ──────────────────────────────────────────────────────────────────
// The precomposed glyphs (½, ¼, ⅛ and the rest) are typographically cramped:
// the two digits are shrunk and jammed either side of a short solidus, and at
// the body sizes this app uses they stop being readable as numbers at all.
// Measured where it hurt most, "½ + ¼ + ⅛ + …" in the Zeno card and in the
// geometric series, the reader sees three smudges rather than three halvings.
//
// This is the form that already reads cleanly in the partial-fractions slide:
// numerator over a rule over denominator, at full body size. Use it wherever
// a fraction is RENDERED.
//
// Where a fraction lives inside a plain string (a formula prop, a label, a
// line Pi speaks) a component cannot go, and there the written form "1/2" is
// used instead: in DM Mono it is unambiguous and the speech engine reads it
// correctly.
export default function Frac({ num, den, color, size = "1em", dark = false }) {
  return (
    <span style={{
      display: "inline-flex", flexDirection: "column", alignItems: "center",
      // middle, not a fixed em offset: the surrounding line-height varies
      // a lot between a hero line and body prose, and a fixed drop left the
      // plus signs floating above the fractions in the Zeno card.
      verticalAlign: "middle", margin: "0 0.22em", lineHeight: 1.06,
      color: color || "inherit",
    }}>
      <span style={{ fontSize: size, fontWeight: 700, padding: "0 0.12em",
        textAlign: "center", width: "100%" }}>{num}</span>
      <span aria-hidden="true" style={{ display: "block", height: "1.5px",
        width: "100%", background: color || "currentColor", margin: "0.08em 0",
        opacity: 0.85 }}/>
      <span style={{ fontSize: size, fontWeight: 700, padding: "0 0.12em",
        textAlign: "center", width: "100%" }}>{den}</span>
    </span>
  )
}
