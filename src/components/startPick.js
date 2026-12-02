// ── WHERE A READER WITHOUT A PLAN SHOULD START ──────────────────────────────
// For a reader who has not answered the three questions, "a good place to
// start" used to be the first chapter nobody had opened, in catalogue order,
// which is Quadratic Equations for everyone on earth. Simone: why Quadratics,
// let them try some of our best chapters, and decide by the reader, do not
// suggest Quadratics to all of them.
//
// So it is decided in two ways, in this order.
//   1  The reader has a history here: the discipline they have spent the most
//      time in is the one they are suggested more of, starting with that
//      discipline's strongest chapter they have not opened, then the most
//      approachable one.
//   2  The reader has no history at all: one of the showcase chapters, the
//      ones that make the best first impression of what this place does and
//      need nothing before them. Which one is fixed per browser, so the
//      suggestion does not change on every visit, and spread across readers,
//      so a hundred strangers do not all meet the same chapter.
// A reader who has answered the questions never reaches this file: their
// season decides, see getRecommendation.
import { getModuleStats } from "./useProgress"
import { CHAPTERS } from "./skillChapters"

// The strongest first impressions, none of which needs another chapter first.
export const SHOWCASE = [5, 1, 12, 8, 14, 6]

// Every chapter from the most approachable to the most demanding, the same
// depths the season is ordered by (DEPTH in recommend.js).
const EASE = [1, 2, 3, 16, 4, 5, 6, 10, 8, 9, 14, 7, 11, 12, 17, 13, 15, 18, 21, 22, 19, 20]

function browserSeed() {
  try {
    let s = localStorage.getItem("kaus_start_seed")
    if (!s) { s = String(Math.floor(Math.random() * 9973)); localStorage.setItem("kaus_start_seed", s) }
    return Number(s) || 0
  } catch { return 0 }
}

const stats = n => { try { return getModuleStats(n) || {} } catch { return {} } }

export function startChapter() {
  const opened = n => !!stats(n).introSeen
  const weight = {}
  for (const n of EASE) {
    const s = stats(n)
    const w = (s.visited ? 1 : 0) + (s.introSeen ? 1 : 0) + (s.learnCompleted ? 2 : 0)
            + (s.practiceTotalQ ? 2 : 0)
    if (w && CHAPTERS[n]) weight[CHAPTERS[n].cat] = (weight[CHAPTERS[n].cat] || 0) + w
  }
  const fav = Object.entries(weight).sort((a, b) => b[1] - a[1])[0]?.[0] || null
  if (fav) {
    const left = EASE.filter(n => CHAPTERS[n] && CHAPTERS[n].cat === fav && !opened(n))
    const pick = left.find(n => SHOWCASE.includes(n)) ?? left[0]
    if (pick) return { n: pick, why: "more", cat: fav }
  }
  const k = browserSeed() % SHOWCASE.length
  const turn = [...SHOWCASE.slice(k), ...SHOWCASE.slice(0, k)]
  const pick = turn.find(n => !opened(n)) ?? EASE.find(n => !opened(n))
  return pick ? { n: pick, why: "showcase", cat: CHAPTERS[pick] && CHAPTERS[pick].cat } : null
}
