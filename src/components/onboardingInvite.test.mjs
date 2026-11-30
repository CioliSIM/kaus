globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
const { onboardingInviteDue, ONBOARDING_RETURN_DAYS, ONBOARDING_MAX_DISMISSALS } =
  await import('./useProgress.js')
const DAY = 86400000, ago = d => new Date(Date.now() - d*DAY).toISOString()
let pass=0, fail=0
const is = (n,g,w) => { const ok = g===w; ok?pass++:fail++; console.log(`${ok?'ok  ':'FAIL'} ${n}${ok?'':`  got ${g} want ${w}`}`) }
is('fresh visitor sees it',            onboardingInviteDue({}), true)
is('hidden once onboarding is done',   onboardingInviteDue({ onboardingDone:true }), false)
is('hidden right after a "not now"',   onboardingInviteDue({ onboardingDismissals:[ago(0)] }), false)
is('still hidden after 13 days',       onboardingInviteDue({ onboardingDismissals:[ago(13)] }), false)
is('back after 14 days',               onboardingInviteDue({ onboardingDismissals:[ago(14)] }), true)
is('gone for good after two',          onboardingInviteDue({ onboardingDismissals:[ago(90), ago(60)] }), false)
is('an old boolean dismissal is final',onboardingInviteDue({ onboardingPromptDismissed:true }), false)
is('a corrupt date does not hide it',  onboardingInviteDue({ onboardingDismissals:['nonsense'] }), true)
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0)
