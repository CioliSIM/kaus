// ── glyphs.jsx: the marks this site draws instead of borrowing ───────────
//
// Simone, comparing Kaus to Brilliant: "il nostro stile e veramente tanto
// indietro a loro e cattura molto di meno". The single cheapest-looking
// thing on any screen a stranger sees was the system emoji: a lightning
// bolt, a ruler, a pair of crossed swords and a globe, rendered by whatever
// phone the reader happens to hold, in colours that belong to nothing else
// here, sitting on a grey pasticca.
//
// These are the replacements, drawn in the app's own two-pixel line and in
// whatever colour the thing they label already owns. Each one is its
// subject rather than a mascot for it. They started in the onboarding, on
// the ten choices of questions two and three, and they live here because
// the same six disciplines are named on the home page and in the
// Cross-Training table, where the emoji were the same emoji.
//
// `size` is the rendered edge in pixels. The stroke is quoted in the box's
// own units, so a mark drawn small would arrive as a hairline: the weight
// is divided by the scale instead, which keeps every one of these at about
// two real pixels whether it is drawn at 18 or at 44.

export default function Glyph({ id, col, size = 30 }) {
  // THE STROKE IS IN BOX UNITS, NOT PIXELS. A 40-unit viewBox drawn at 30px
  // scales everything by three quarters, so the 2.1 these were first drawn
  // with arrived as a 1.6px hairline next to type set at 500 weight. The
  // weight is worked back from the size instead, so the line lands at about
  // two real pixels at any of them.
  const w = 2.1 * (40 / Math.max(12, size))
  const S = { fill: "none", stroke: col, strokeWidth: w,
              strokeLinecap: "round", strokeLinejoin: "round" }
  const body = {
    // An equation is two sides of a balance, and that is the whole subject.
    // DRAWN AS A BEAM ON A FULCRUM, NOT AS A SET OF SCALES. The first
    // version had a beam, a post, a base and a weight hanging at each end,
    // which is a balance at 30px and a letter T at 20: the two weights sat
    // against the beam's own ends and read as the beam thickening, and the
    // post and base read as the stem. Three strokes and a triangle survive
    // any size, and a beam resting level on a point is the picture of an
    // equation holding.
    algebra: (<>
      <line x1="6" y1="14" x2="34" y2="14" {...S} />
      <path d="M20 16 L27 29 L13 29 Z" fill={col} stroke="none" />
      <line x1="10" y1="32" x2="30" y2="32" {...S} />
    </>),
    // a curve and the straight line that touches it at one point
    analysis: (<>
      <path d="M6 33 C 13 33, 16 24, 20 20 C 24 16, 28 11, 34 10" {...S} />
      <line x1="11" y1="27" x2="29" y2="13" {...S} strokeWidth={w * 0.78} />
      <circle cx="20" cy="20" r="2.6" fill={col} />
    </>),
    // a triangle and the circle that goes through all three of its corners
    geometry: (<>
      <circle cx="20" cy="20" r="13" {...S} />
      <path d="M20 7 L9 26 L31 26 Z" {...S} />
    </>),
    // every arrangement there is, as the tree you count them off
    discrete: (<>
      <path d="M20 9 L9 26 M20 9 L31 26" {...S} />
      {/* The three nodes carry the meaning: without them the mark is an
          inverted V. At 26px a 3.2 radius came to two real pixels and the
          lower two merged into the ends of their own branches. */}
      <circle cx="20" cy="9" r="4" fill={col} />
      <circle cx="9" cy="28" r="3.8" fill={col} />
      <circle cx="31" cy="28" r="3.8" fill={col} />
    </>),
    // a coin, and the rate that is quietly doing something to it
    applied: (<>
      <circle cx="13" cy="21" r="8" {...S} />
      <line x1="13" y1="16" x2="13" y2="26" {...S} strokeWidth={w * 0.8} />
      <path d="M23 31 L33 15" {...S} />
      <path d="M28 14.5 L33.5 14 L33 19.5" {...S} strokeWidth={w * 0.8} />
    </>),
    // therefore: one premise, two consequences, the mark on the masthead
    foundations: (<>
      <circle cx="20" cy="10" r="3.2" fill={col} />
      <circle cx="12" cy="27" r="3.2" fill={col} />
      <circle cx="28" cy="27" r="3.2" fill={col} />
    </>),
    // nothing before the thing it stands on
    understand: (<>
      <path d="M6 32 L6 26 L15 26 L15 19 L24 19 L24 12 L34 12" {...S} />
    </>),
    // one of every area before a second of anything
    exam: (<>
      {/* Circles rather than squares: six outlined squares at this size read
          as a solid block, and the app already says "a set of things" in
          dots, on the masthead mark and under the four intro cards. */}
      {[[10, 14], [20, 14], [30, 14], [10, 26], [20, 26], [30, 26]].map(([cx, cy], n) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="4.3"
          fill={n === 0 ? col : "none"} stroke={col} strokeWidth={w * 0.8} />
      ))}
    </>),
    // the summit, and the flag that is only there because somebody got up it
    olympiad: (<>
      <path d="M4 34 L17 14 L30 34" {...S} />
      <line x1="17" y1="14" x2="17" y2="3.5" {...S} strokeWidth={w * 0.86} />
      <path d="M17.6 3.5 L30 8 L17.6 12.5 Z" fill={col} stroke="none" />
    </>),
    // ── THE TWO HALVES OF A CHAPTER ────────────────────────────────────
    // Drawn in this project's own vocabulary rather than in the schoolroom's.
    // Learn is the page with the mathematics drawn on it, which is what a
    // slide here actually is; practice is a hurdle, which is the figure the
    // home page opens with and the one the intro ends on. A book and a
    // pencil would have been the obvious pair and would have said school,
    // which is the one thing this site is not.
    learn: (<>
      <rect x="8" y="9" width="24" height="23" rx="3.5" {...S} />
      <path d="M13 25 Q20 13 27 21" {...S} strokeWidth={w * 0.82} />
    </>),
    practice: (<>
      <line x1="6" y1="17" x2="34" y2="17" {...S} />
      <line x1="11" y1="17" x2="11" y2="32" {...S} strokeWidth={w * 0.86} />
      <line x1="29" y1="17" x2="29" y2="32" {...S} strokeWidth={w * 0.86} />
    </>),
    // ── THE SCOREBOARD ─────────────────────────────────────────────────
    // Three lives and a hint counter, and both were emoji: a red heart, a
    // black heart and a yellow bulb, on the screen this app is used on more
    // than any other. The red of that heart is in no palette here, so the
    // drawn one is the warm the rest of the site is accented with, and a
    // spent life is the same shape in outline, which says spent without
    // saying broken.
    life: (<>
      <path d="M20 31 C 8 22, 7 12.5, 13.2 10.4 C 17 9, 20 12, 20 14.2
               C 20 12, 23 9, 26.8 10.4 C 33 12.5, 32 22, 20 31 Z"
            fill={col} stroke="none" />
    </>),
    lifeOut: (<>
      <path d="M20 31 C 8 22, 7 12.5, 13.2 10.4 C 17 9, 20 12, 20 14.2
               C 20 12, 23 9, 26.8 10.4 C 33 12.5, 32 22, 20 31 Z"
            {...S} strokeWidth={w * 0.9} />
    </>),
    // The hint: a bulb and two rays. Not a metaphor anybody needs explained,
    // and the one place a borrowed glyph was doing no harm except that it
    // was borrowed.
    hint: (<>
      <path d="M14 18.5 A 6.6 6.6 0 1 1 26 18.5 C 24.6 20.6, 23.6 21.8, 23.4 24 L 16.6 24
               C 16.4 21.8, 15.4 20.6, 14 18.5 Z" {...S} />
      <line x1="17" y1="28" x2="23" y2="28" {...S} strokeWidth={w * 0.8} />
      <line x1="18.4" y1="31.5" x2="21.6" y2="31.5" {...S} strokeWidth={w * 0.8} />
      {/* The two rays sat at the far corners of the box, six units clear of
          the glass, and at 19px they read as a pair of quotation marks
          around a shape rather than as light coming off it. The bulb's edge
          is at 13.4 and 26.6, so they start a unit and a half out from it. */}
      <line x1="28" y1="13" x2="31.5" y2="10.5" {...S} strokeWidth={w * 0.72} />
      <line x1="12" y1="13" x2="8.5" y2="10.5" {...S} strokeWidth={w * 0.72} />
    </>),
    // a needle, and no particular place it has to point
    curious: (<>
      <circle cx="20" cy="20" r="13" {...S} />
      <path d="M14 26 L23 23 L26 14 L17 17 Z" {...S} strokeWidth={w * 0.86} />
    </>),
  }
  if (!body[id]) return null
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true"
         style={{ display: "block", overflow: "visible" }}>
      {body[id]}
    </svg>
  )
}
