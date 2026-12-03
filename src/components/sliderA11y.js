// ── A dragged value, reached from the keyboard ──────────────────────────────
// Every continuous control in this app is a div the pointer drags, not an
// <input type="range">, because the drag IS the lesson on most of these
// slides: x walking toward a, the cut sliding along the bar, t running round
// the circle. That decision is right and it cost the keyboard everything. A
// div has no value, no role, no focus and no arrow keys, so a reader working
// without a mouse could not move a single variable in twenty-one of the
// twenty-two chapters.
//
// This is the missing half, in one place so the twenty-one controls cannot
// drift apart. A control calls both helpers and spreads them onto the element
// the pointer already drags:
//
//   <div {...sliderKeys({value, min, max, step, onChange, disabled})}
//        {...sliderAria({value, min, max, label, valueText, disabled})}
//        onPointerDown={...} style={{...}}>
//
// What the keys do, and why these keys:
//   ArrowRight / ArrowUp    one step up        the step the slide was built on
//   ArrowLeft  / ArrowDown  one step down
//   PageUp     / PageDown   a tenth of the range, so crossing a long track
//                           does not take forty presses
//   Home / End              the two ends, which on these slides are usually
//                           the two cases being compared
//
// `step` can be a fraction, so every result is rounded back onto the step
// grid and to the step's own number of decimals: adding 0.1 ten times in
// binary floating point does not land on 1, and a value of 0.9999999999 shows
// up as a readout that will not sit still.

function decimalsOf(step) {
  const s = String(step)
  if (s.includes("e-")) return Math.abs(Number(s.split("e-")[1]))
  return (s.split(".")[1] || "").length
}

import { L, isIt } from "./lang"

export function clampToStep(raw, min, max, step) {
  const d = decimalsOf(step)
  const stepped = Math.round((raw - min) / step) * step + min
  const c = Math.min(max, Math.max(min, stepped))
  return d ? Number(c.toFixed(d)) : c
}

export function sliderKeys({ value, min, max, step = 1, onChange, disabled }) {
  return {
    onKeyDown(e) {
      if (disabled || typeof onChange !== "function") return
      const page = Math.max(step, (max - min) / 10)
      let next
      switch (e.key) {
        case "ArrowRight": case "ArrowUp":   next = clampToStep(value + step, min, max, step); break
        case "ArrowLeft":  case "ArrowDown": next = clampToStep(value - step, min, max, step); break
        case "PageUp":                       next = clampToStep(value + page, min, max, step); break
        case "PageDown":                     next = clampToStep(value - page, min, max, step); break
        case "Home":                         next = min; break
        case "End":                          next = max; break
        default: return
      }
      // Arrow keys scroll the page and Home jumps to the top of it. A control
      // that moves its value and scrolls the page away from itself at the
      // same time is worse than one that does nothing.
      e.preventDefault()
      e.stopPropagation()
      if (next !== value) onChange(next)
    },
  }
}

// `label` is what the control is for, in words: a screen reader announces it
// on focus and it is the only thing distinguishing three gauges on one slide.
// `valueText` is the value as a reader would say it, units and all ("2.5
// seconds", "120 degrees", "a = 1.4"); without it a bare number is announced
// with no idea what it counts. Both are required in spirit: a control with no
// label is a control nobody can tell apart.
export function sliderAria({ value, min, max, label, valueText, disabled, orientation }) {
  return {
    role: "slider",
    tabIndex: disabled ? -1 : 0,
    "aria-label": label,
    "aria-valuemin": min,
    "aria-valuemax": max,
    "aria-valuenow": value,
    "aria-valuetext": valueText == null ? undefined : String(valueText),
    "aria-disabled": disabled ? true : undefined,
    "aria-orientation": orientation || undefined,
  }
}

// ── A number, said out loud ────────────────────────────────────────────────
// Every figure in this app writes a real minus sign rather than a hyphen,
// because a hyphen in front of a number is a typographic mistake the project
// decided not to make. The same decision applies to the spoken layer: a
// screen reader handed "-2.5" may read the hyphen as a dash, a pause, or
// nothing at all, and "x = 2.5" where the value is negative is worse than
// clumsy. This says the word.
//
// `digits` is the number of decimals to speak, and trailing zeros go: a
// reader does not want to hear "two point five zero zero zero".
export function say(n, digits = 2) {
  if (n === null || n === undefined || Number.isNaN(n)) return L("nothing", "niente")
  const r = Number(n).toFixed(digits)
  const t = r.includes(".") ? r.replace(/\.?0+$/, "") : r
  // In Italian the decimal point is spoken as a comma, the way it is written.
  const trimmed = isIt() ? t.replace(".", ",") : t
  return trimmed.startsWith("-") ? L("minus ", "meno ") + trimmed.slice(1) : trimmed
}
