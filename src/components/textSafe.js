// Accent hues written as literals rather than taken from a module palette.
//
// A palette hue carries its own text-safe partner (warm/warmT), and the per
// module TXT map is keyed by the hue, so it can only answer for one surface.
// For a hue whose literal is the same string in both themes that is not
// enough: #7050d0 reads at 5.2:1 on the cream page and 3.2:1 on the dark card,
// and one entry cannot be right about both. Each line here is a pair,
// [dark surface, light surface].
//
// The values were computed, not chosen: each one is its hue walked along
// lightness, with hue and saturation held, until it cleared 4.6:1 against the
// surface it has to be read on. The surfaces used are not the bare page and
// the bare card but the darkest and lightest the app actually puts type on,
// rgb(236,226,216) and rgb(56,40,28): cards carry a wash of their own accent,
// and a value tuned to the bare page misses by a few tenths exactly where
// most of the type is. A hue that already cleared a surface is left exactly
// as it was for that surface, so nothing moves where nothing was wrong.
//
// White, near-white, ink and greys are deliberately absent. They are used as
// text ON a coloured fill, which is the opposite problem: there the question
// is whether the fill is dark enough, and that is a decision about the
// drawing, not a substitution a table can make.
export const LIT_TEXT = {
  "#7050d0": ["#9c86de", "#6347b8"],          // 221 uses · 4.62 dark / 4.64 light on the card, 4.39 on the tint it is read on in Geom3D#7; retuned to 4.64 there
  "#a32d2d": ["#d97777", "#a32d2d"],          // 102 uses · 4.61 dark / 5.53 light
  "#c04000": ["#ff5e0e", "#a03500"],          // 49 uses · 4.61 dark / 4.10 on the readout tint in Parametric#4; retuned to 4.79 there
  "#c03050": ["#dc738a", "#b92e4d"],          // 39 uses · 4.61 dark / 4.62 light
  "#d04808": ["#f76622", "#b23e07"],          // 23 uses · 4.62 dark / 4.58 light
  "#2060c0": ["#5f94e4", "#2060c0"],          // 20 uses · 4.6 dark / 4.7 light
  "#7b5ea7": ["#9f8abf", "#73569e"],          // 16 uses · 4.61 dark / 4.63 light
  "#6030c0": ["#a283e0", "#6030c0"],          // 13 uses · 4.61 dark / 6.13 light
  "#c04030": ["#da776b", "#9b3427"],          // 10 uses · 4.59 dark / 4.22 on the runner chip in Combinatorics#4; retuned to 4.71 there
  "#c8a020": ["#c8a020", "#7a6113"],          // 10 uses · 5.71 dark / 4.63 light
  "#d44020": ["#e67158", "#b6371c"],          // 10 uses · 4.61 dark / 4.63 light
  "#ff7030": ["#ff7030", "#b63800"],          // 10 uses · 5.11 dark / 4.62 light
  "#40b870": ["#40b870", "#277145"],          // 9 uses · 5.58 dark / 4.65 light
  "#c83030": ["#de7474", "#bc2d2d"],          // 9 uses · 4.61 dark / 4.63 light
  // Light value deepened from #a04d22. The 4.59 below was measured on the
  // bare card; the same label on a hue-tinted panel, which is where these
  // actually sit, composites to a lighter surface and came out at 4.42.
  "#c8602a": ["#d97b4a", "#914114"],          // 8 uses · 4.62 dark / 5.33 light on a tinted panel, 7.07 on the card
  "#2878d8": ["#5896e1", "#2164b5"],          // 7 uses · 4.61 dark / 4.62 light
  "#c03030": ["#dd7575", "#bb2f2f"],          // 7 uses · 4.62 dark / 4.62 light
  "#c080f0": ["#c080f0", "#9122e5"],          // 7 uses · 5.1 dark / 4.61 light
  "#c09030": ["#c09030", "#7f5f20"],          // 7 uses · 4.89 dark / 4.62 light
  "#2d5a4e": ["#51a18c", "#2d5a4e"],          // 6 uses · 4.59 dark / 6.12 light
  // Light value deepened from #78622c, for the reason given at #c8602a:
  // measured 4.29 as the label of a sand-tinted aside.
  "#a8893e": ["#b09041", "#685424"],          // 5 uses · 4.64 dark / 5.33 light on a tinted panel, 7.29 on the card
  "#e03060": ["#e96a8c", "#c21d4a"],          // 5 uses · 4.64 dark / 4.61 light
  "#3060c0": ["#6f93db", "#2a55aa"],          // 4 uses · 4.62 dark / 4.21 on the runner chip in Combinatorics#4; retuned to 4.60 there
  "#8aa0c8": ["#8aa0c8", "#486498"],          // 4 uses · 5.34 dark / 4.63 light
  "#20a060": ["#22a865", "#177345"],          // 3 uses · 4.61 dark / 4.6 light
  "#805010": ["#cf821a", "#805010"],          // 3 uses · 4.61 dark / 5.35 light
  "#80c0f0": ["#80c0f0", "#1468a7"],          // 3 uses · 7.2 dark / 4.61 light
  "#c06020": ["#dd7936", "#9d4f1a"],          // 3 uses · 4.61 dark / 4.61 light
  "#c83820": ["#e5715e", "#b9341e"],          // 3 uses · 4.61 dark / 4.6 light
  "#c8a8ff": ["#c8a8ff", "#7829ff"],          // 3 uses · 7.06 dark / 4.62 light
  "#3090a0": ["#35a0b2", "#246d79"],          // 2 uses · 4.58 dark / 4.65 light
  "#5080d0": ["#6b94d7", "#3163b5"],          // 2 uses · 4.6 dark / 4.59 light
  "#80e0b0": ["#80e0b0", "#1c7247"],          // 2 uses · 8.87 dark / 4.63 light
  "#80ffb0": ["#80ffb0", "#00742c"],          // 2 uses · 11.32 dark / 4.65 light
  "#a09050": ["#a39352", "#6f6438"],          // 2 uses · 4.6 dark / 4.62 light
  "#f0a060": ["#f0a060", "#9e4e0f"],          // 2 uses · 6.65 dark / 4.63 light
  "#ffcc88": ["#ffcc88", "#955500"],          // 2 uses · 9.57 dark / 4.59 light
  "#ffd060": ["#ffd060", "#855d00"],          // 2 uses · 9.7 dark / 4.61 light
  "#ffe066": ["#ffe066", "#7a6200"],          // 2 uses · 10.82 dark / 4.6 light
  "#1a7a6a": ["#23a590", "#187162"],          // 1 use · 4.61 dark / 4.59 light
  "#2d6a8a": ["#4d9cc5", "#2d6a8a"],          // 1 use · 4.62 dark / 4.64 light
  "#2d8a55": ["#36a767", "#257246"],          // 1 use · 4.62 dark / 4.6 light
  "#2d8a6a": ["#36a67f", "#257056"],          // 1 use · 4.65 dark / 4.66 light
  "#4060e0": ["#788ee9", "#3557de"],          // 1 use · 4.6 dark / 4.6 light
  "#40d0ff": ["#40d0ff", "#006c90"],          // 1 use · 7.85 dark / 4.63 light
  "#4a8070": ["#5ca08c", "#3f6d60"],          // 1 use · 4.61 dark / 4.61 light
  "#5040c0": ["#938ad8", "#5040c0"],          // 1 use · 4.61 dark / 5.8 light
  "#6fc9a8": ["#6fc9a8", "#2a7056"],          // 1 use · 7.12 dark / 4.63 light
  "#80ff80": ["#80ff80", "#007500"],          // 1 use · 11.11 dark / 4.64 light
  "#8fd8b8": ["#8fd8b8", "#277151"],          // 1 use · 8.52 dark / 4.61 light
  "#9060c0": ["#a984ce", "#8049b7"],          // 1 use · 4.62 dark / 4.62 light
  "#9060e8": ["#a67fed", "#783de3"],          // 1 use · 4.62 dark / 4.6 light
  "#a05010": ["#e67317", "#9e4f10"],          // 1 use · 4.59 dark / 4.59 light
  "#a05090": ["#bf7fb2", "#944a85"],          // 1 use · 4.63 dark / 4.59 light
  "#a06030": ["#ca834e", "#90562b"],          // 1 use · 4.61 dark / 4.63 light
  "#b02800": ["#ff5d2d", "#b02800"],          // 1 use · 4.61 dark / 5.22 light
  "#c03060": ["#dc7295", "#b72e5c"],          // 1 use · 4.63 dark / 4.62 light
  "#c04090": ["#d174ae", "#a9387f"],          // 1 use · 4.58 dark / 4.62 light
  "#c05030": ["#d77b60", "#a8462a"],          // 1 use · 4.63 dark / 4.6 light
  "#c07000": ["#d87e00", "#935600"],          // 1 use · 4.64 dark / 4.6 light
  "#c08020": ["#c88521", "#895b17"],          // 1 use · 4.59 dark / 4.6 light
  "#c08030": ["#c88532", "#764f1d"],          // 1 use · 4.61 dark / 4.43 on the runner chip in Combinatorics#4; retuned to 4.74 there
  "#c84898": ["#d572b0", "#ad347f"],          // 1 use · 4.61 dark / 4.6 light
  "#e04020": ["#e87058", "#b8341a"],          // 1 use · 4.63 dark / 4.64 light
  "#e06020": ["#e4743c", "#a74717"],          // 1 use · 4.61 dark / 4.62 light
  "#e8905a": ["#e8905a", "#a24b17"],          // 1 use · 5.76 dark / 4.62 light
  "#e8e0d4": ["#e8e0d4", "#77613f"],          // 1 use · 10.78 dark / 4.61 light
  "#ff40a0": ["#ff4da6", "#c50063"],          // 1 use · 4.61 dark / 4.62 light
  "#ff8040": ["#ff8040", "#b33c00"],          // 1 use · 5.65 dark / 4.61 light
  "#ffb870": ["#ffb870", "#9d4f00"],          // 1 use · 8.29 dark / 4.63 light
  "#ffff60": ["#ffff60", "#686800"],          // 1 use · 13.25 dark / 4.61 light

  // Added after a second sweep. These were being read AS TEXT with no entry
  // here at all, so TXT handed each one straight back: the teal numeral on
  // Combinatorics#3 measured 2.02:1 and the gold on #7 measured 2.16. Light
  // values are against rgb(214,210,205), the tint the runner chips and the
  // figure washes actually composite to, which is darker than the bare card.
  "#308050": ["#46a66c", "#26643f"],          // runner green · 4.65 dark / 4.67 light
  "#408060": ["#59a680", "#316149"],          // runner green 2 · 4.82 dark / 4.74 light
  "#a04060": ["#ee6d98", "#923a58"],          // runner rose · 4.89 dark / 4.69 light
  "#d04060": ["#ff5980", "#9e3149"],          // strawberry · 4.70 dark / 4.67 light
  "#c8a040": ["#c8a040", "#695422"],          // vanilla · 5.75 dark / 4.80 light
  "#909090": ["#969696", "#585858"],          // the silver medal · 4.79 dark / 4.70 light
  "#1dc9b2": ["#1dc9b2", "#0e6458"],          // 4.69 light, was 2.02
  "#229ec3": ["#25a5cb", "#156178"],          // 4.63 light, was 2.91
  "#7030c0": ["#cc6bff", "#7030c0"],          // runner violet · 4.77 dark / 4.86 light
  "#208080": ["#33a6a6", "#186161"],          // runner teal · 4.79 dark / 4.76 light
  "#406080": ["#6d98c3", "#3c5a78"],          // runner slate · 4.65 dark / 4.75 light
  "#305080": ["#6695db", "#305080"],          // runner navy · 4.61 dark / 5.40 light
  "#b4aea6": ["#b4aea6", "#726e69"],          // the grey legend on Function#6 · 4.73 light, was 2.06

  // Coach Pi's mood colours, which are the bar, the border AND the uppercase
  // eyebrow of every speech bubble in the app. As a surface they are right;
  // as 14px type on their own 7% tint they are not, and the eyebrow is the
  // one word in the bubble that says whether the answer landed. Measured on
  // a wrong-answer bubble inside a question card: 4.04:1. The other four
  // moods clear 4.5 on their own and stay out of this table.
  "#c03208": ["#f2683c", "#962705"],          // wrong · 5.40 dark / 6.81 light
  "#a87808": ["#d9a322", "#7d5905"],          // celebrate · 6.89 dark / 5.49 light
}

// The hue as it has to be when it is TEXT, for the surface it is read on.
// `dark` left out means the light surface, which is what every call site
// assumed before the second surface existed.
export function litText(c, dark) {
  const e = LIT_TEXT[String(c || "").toLowerCase()]
  return e ? (dark ? e[0] : e[1]) : null
}

// The colour a label wears when its control is off.
//
// A disabled control is dimmed on purpose and the guidelines exempt it, which
// is how two dimmings end up stacked on the same word: a near-background text
// colour, and then an opacity on top of it. The measured result was 1.2:1 on
// "← back" and 1.3:1 on "lock it in", and the second of those is the only
// place the slide says what unlocks the button. One mechanism is enough, so
// the opacity goes and this carries the dimming alone: ink2 walked lighter,
// hue and saturation held, until it read 3.2:1 on rgb(236,226,216), the
// darkest surface the app puts type on. Visibly off, still a word.
export function quietText(dark) { return dark ? "#8a7b6c" : "#837c75" }

// The outline a label wears when it is drawn inside a figure.
//
// Labels are painted after the figure, so an axis line, a dashed guide or
// the curve itself runs straight through their glyphs: measured across the
// project, 235 of them stood on drawing, from "(1, 1)" struck out by its own
// parabola to a tick "0" sitting on the y axis. Giving the label the panel's
// own colour as a stroke, painted UNDER the fill, lets whatever is behind it
// pass behind it. The figure keeps its geometry and nothing moves.
//
// `bg` is the colour of the panel the label sits on, not the page: a figure
// on a dark playground needs the dark one or the halo becomes a glow.
// 3.5 of outline is 1.75 a side, and the curves in this project are drawn at
// 2.5 to 3.5: wide enough to cross a glyph's stem and come out the other
// side, and much wider than the gaps between the glyphs of a number, which
// is where it showed even on labels that already had the outline. Measured
// on Derivatives#5 and Function#4, 5 covers the crossing and 7 closes the
// gaps. 5 is the default because it is the one that costs nothing: the
// outline is painted UNDER the fill, so a wider one eats more of the panel
// around the glyph and never a pixel of the glyph itself.
export function figHalo(bg, width = 5) {
  return { stroke: bg, strokeWidth: width, paintOrder: "stroke", strokeLinejoin: "round" }
}

// The colour a hue has to be when it is a SURFACE CARRYING WHITE TYPE.
//
// A hue in this project does three jobs: it fills and glows, it is read as
// text, and it is read ON. The third is the one that keeps being missed,
// because a chip looks finished the moment it has white type in it. White
// needs 4.5:1 for body type, and that is a ceiling on the fill rather than a
// matter of taste: at most 0.1833 relative luminance. Measured across the
// project, the warm hue sits at 0.208 and gave 4.07:1 under fourteen white
// labels, the gold at 0.322 and gave 2.47, the sand at 0.246 and gave 3.33.
// Near misses, every one of them, which is exactly why they survived so long.
//
// A table keyed on a hue's NAME cannot answer here: most of these fills
// arrive as a value out of a step array or a slide's accent, so the hue is
// known only by what it IS. So this answers by value. It walks the colour
// toward black in 3% steps until white clears the bar, which moves lightness
// and leaves hue and saturation where the designer put them, and it hands
// back the colour untouched when the colour already passes. A gradient, an
// rgba() or a named colour it cannot read, it leaves alone.
//
// `ratio` drops to 3 for large type, which is what the guidelines allow and
// what keeps a 2rem number on a warm chip from going brown for no reason.
const _lin = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4) }
const _lum = (r, g, b) => 0.2126 * _lin(r) + 0.7152 * _lin(g) + 0.0722 * _lin(b)
const _hx = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0")

export function whiteOn(c, ratio = 4.5) {
  if (typeof c !== "string") return c
  const m = /^#([0-9a-fA-F]{6})$/.exec(c.trim())
  if (!m) return c
  const n = parseInt(m[1], 16)
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
  const ceiling = 1.05 / ratio - 0.05
  if (_lum(r, g, b) <= ceiling) return c
  for (let i = 0; i < 48 && _lum(r, g, b) > ceiling; i++) { r *= 0.97; g *= 0.97; b *= 0.97 }
  return "#" + _hx(r) + _hx(g) + _hx(b)
}

// The colour an axis letter, a tick number or a figure's small heading wears.
//
// A figure's furniture is meant to recede, and the way several playgrounds
// said so was an alpha: rgba(0,0,0,0.22) for an x, 0.6 of the axis hue for a
// z, 0.35 for a "we know". Measured on the panels they sit on, those came out
// between 1.55:1 and 2.89:1, under the 3:1 an SVG label needs, and the letter
// naming an axis is not decoration: it is the only thing saying which way is
// x. This is the colour the shared Axes component already uses for its own
// numbers, lifted out so the hand-drawn figures can give the same answer.
// Recessive by being grey and small, not by being faint.
export function axisLabel(dark) { return dark ? "#9e9080" : "#6b6258" }

// Quiet, and still a sentence.
//
// quietText above is the OFF state: a control that cannot be used is exempt
// from the contrast rule, so it can sit at 3.2:1 and look switched off. Three
// other things were borrowing it and should not have been. A frame of a
// progress strip that has not been reached is not a disabled control, it is a
// preview; the word "waiting" in an empty podium slot is a status; the
// superseded side of a before-and-after table is still the before. None of
// them can be used, all of them have to be read, and at 3.59:1 they were not
// being. This is the same grey carried far enough to clear 4.6:1 on
// rgb(236,226,216), the darkest surface the app puts type on, which leaves it
// a clear step below ink2 and two steps below the ink.
export function mutedText(dark) { return dark ? "#a1958a" : "#67615c" }
