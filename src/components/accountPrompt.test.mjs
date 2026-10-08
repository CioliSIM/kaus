// Pure-logic test: no browser, no storage. `state` is injected.
import { decide, stakeOf, GATES, T } from './accountPrompt.js'
const DAY = 86400000, NOW = Date.UTC(2026,9,8)
let pass = 0, fail = 0
function is(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  ok ? pass++ : fail++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}` + (ok ? '' : `\n       got  ${JSON.stringify(got)}\n       want ${JSON.stringify(want)}`))
}
const S = o => ({ answers:0, streak:0, chaptersFinished:0, closed:0, ...o })
const g = r => r && r.gate
const blank = { signedIn:false, asks:[] }

// ── nothing yet ───────────────────────────────────────────────────────────
is('silent on a brand new visitor', decide(S({}), { state: blank, now: NOW }), null)
is('silent after 6 answers',        decide(S({answers:6}), { state: blank, now: NOW }), null)
is('silent at 39 answers',          decide(S({answers:39}), { state: blank, now: NOW }), null)
is('silent at a 2 day streak',      decide(S({streak:2}), { state: blank, now: NOW }), null)

// ── the three gates ───────────────────────────────────────────────────────
is('40 answers opens FIRST_KEEP',   g(decide(S({answers:40}), { state: blank, now: NOW })), GATES.FIRST_KEEP)
is('a finished chapter opens it',   g(decide(S({chaptersFinished:1}), { state: blank, now: NOW })), GATES.FIRST_KEEP)
is('a closed belief opens it',      g(decide(S({closed:1}), { state: blank, now: NOW })), GATES.FIRST_KEEP)
is('3 days opens STREAK',           g(decide(S({streak:3}), { state: blank, now: NOW })), GATES.STREAK)
is('3 evidenced chapters: PORTRAIT',
   g(decide(S({answers:30}), { evidenceChapters:3, state: blank, now: NOW })), GATES.PORTRAIT)
is('portrait outranks a streak',
   g(decide(S({streak:9, answers:200}), { evidenceChapters:4, state: blank, now: NOW })), GATES.PORTRAIT)

// ── it never blocks and never doubles up ──────────────────────────────────
is('silent while onboarding is open',
   decide(S({answers:99, streak:9}), { onboardingResolved:false, state: blank, now: NOW }), null)
is('silent once signed in',
   decide(S({answers:99, streak:9}), { state: { signedIn:true, asks:[] }, now: NOW }), null)

// ── after a decline ───────────────────────────────────────────────────────
const asked = v => ({ signedIn:false, asks:[{ gate:GATES.FIRST_KEEP, value:v, at:new Date(NOW).toISOString() }] })
is('never the same gate twice',
   decide(S({answers:300}), { state: asked(40), now: NOW + 40*DAY }), null)
is('a new gate still waits out the week',
   decide(S({answers:60, streak:5}), { state: asked(40), now: NOW + 3*DAY }), null)
is('a new gate needs the stake to grow',
   decide(S({answers:41, streak:3}), { state: asked(400), now: NOW + 30*DAY }), null)
is('a new gate, a week on, stake doubled',
   g(decide(S({answers:120, streak:4}), { state: asked(40), now: NOW + 8*DAY })), GATES.STREAK)

// ── the ceiling ───────────────────────────────────────────────────────────
const three = { signedIn:false, asks:[
  { gate:GATES.FIRST_KEEP, value:40,  at:new Date(NOW-60*DAY).toISOString() },
  { gate:GATES.STREAK,     value:120, at:new Date(NOW-40*DAY).toISOString() },
  { gate:GATES.PORTRAIT,   value:400, at:new Date(NOW-20*DAY).toISOString() },
]}
is('never a fourth ask',
   decide(S({answers:5000, streak:99, closed:20}), { evidenceChapters:22, state: three, now: NOW }), null)

// ── the stake arithmetic is what the comment says it is ───────────────────
is('stake: answers dominate', stakeOf({answers:47, streak:3, closed:1}), 47 + 30 + 20)

console.log(`\n${pass} passed, ${fail} failed`)
process.exit(fail ? 1 : 0)
