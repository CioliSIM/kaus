// Web Audio feedback sounds, built from oscillators on one shared
// AudioContext. A browser only starts that context after a user gesture, so
// every sound is a no-op before the first tap.

import { playOnCtx, markChime } from "./audio"

// THE FIRST CHIME WAS SWALLOWED. Every sound here asked for a context that
// was already running and returned silently when it was not, and the
// context is created suspended and takes a few tens of milliseconds to
// resume after the first tap: so the very first "correct" of a visit, the
// one that teaches a reader the app has sound at all, was the one that
// never played. sfx.js learned this already; these go through the same
// playOnCtx, which waits out that one resume and then plays.

function note(c, freq, start, dur, vol=0.15, type="sine", attack=0.04) {
  try {
    const o = c.createOscillator()
    const g = c.createGain()
    o.connect(g); g.connect(c.destination)
    o.frequency.value = freq; o.type = type
    g.gain.setValueAtTime(0.001, start)
    g.gain.linearRampToValueAtTime(vol, start + attack)
    g.gain.exponentialRampToValueAtTime(0.001, start + dur)
    o.start(start); o.stop(start + dur + 0.05)
  } catch {}
}

export function useSounds() {
  return {
    // Ascending major chord, bright and satisfying
    correct: () => (markChime(), playOnCtx(c => {
      const t = c.currentTime
      // Root + third + fifth + octave, a classic major chord sweep
      note(c, 523, t,      0.25, 0.12) // C5
      note(c, 659, t+0.08, 0.25, 0.15) // E5
      note(c, 784, t+0.16, 0.25, 0.15) // G5
      note(c, 1047,t+0.24, 0.45, 0.18) // C6, held
      // Subtle harmony underneath
      note(c, 262, t,      0.45, 0.06) // C4 bass
    })),

    // Descending minor, clear but not harsh
    wrong: () => (markChime(), playOnCtx(c => {
      const t = c.currentTime
      note(c, 392, t,      0.15, 0.12, "triangle")
      note(c, 311, t+0.12, 0.30, 0.14, "triangle") // Eb4, minor feel
    })),

    // Full fanfare for completion
    levelUp: () => playOnCtx(c => {
      // THE SEMICOLON IS LOAD-BEARING. Without it the next line, which
      // starts with "[", is read as an index into c.currentTime: the whole
      // fanfare became `undefined.forEach` and threw every single time it
      // was asked for. The one caller wraps it in a try/catch and warns to
      // the console, so the end of a practice run has been silent since
      // this was written and nothing on screen ever said so. Found by
      // calling all eight sounds and counting the oscillators each one
      // started: this was the only one that started none.
      const t = c.currentTime;
      // Triumphant ascending run
      [[392,0],[494,0.1],[523,0.2],[659,0.3],[784,0.4],[1047,0.55]].forEach(([f,d]) => {
        note(c, f, t+d, 0.35, 0.18)
      })
      // Final chord
      note(c, 523, t+0.9, 0.8, 0.15)
      note(c, 659, t+0.9, 0.8, 0.15)
      note(c, 784, t+0.9, 0.8, 0.15)
      note(c, 262, t+0.9, 0.8, 0.08) // bass
    }),

    click: () => playOnCtx(c => {
      note(c, 880, c.currentTime, 0.06, 0.06, "sine", 0.01)
    }),
  }
}
