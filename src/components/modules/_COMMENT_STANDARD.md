# Comment standard

Every comment in this project explains the code underneath it. Nothing else.

## Remove, without exception

- Names of people, in any form.
- Dates (2026-09-17), and round or session numbers ("Round 20d", "Round 54").
- Quoted instructions, requests or reactions, in any language.
- Italian. Not one word survives, not in a quotation, not in a parenthesis.
- Narrative of how the code got here: "this used to be", "the first attempt was
  wrong", "then it was changed to". The exception is below.
- Em dashes, curly quotes, curly apostrophes, ellipsis characters.

## Keep, and rewrite into the comment

The reason a decision was made, whenever a reader could otherwise undo it by
accident. This is the whole value of the existing comments and it must survive.

  Bad   (narrates a session)
    // Round 20h — the first fix was wrong: I blamed a transform on an ancestor
    // and portaled everything to document.body. Position was right, bug intact.

  Bad   (claims authorship)
    // I decided to cap the height here because I measured the window.

  Good  (explains the code)
    // The bar is anchored to the bottom with no height cap, so on a short
    // window the box grows off the top of the screen and only its bottom strip
    // stays visible. The cap plus overflow-y is what keeps it on screen; moving
    // where it is anchored does not help, because the problem is its size.

A hard-won fact about a browser, an engine or a framework is kept and stated as
a present-tense fact, with no story around it:

  // speechSynthesis reports speaking === true in Chrome even when no audio is
  // being produced, so it cannot be used to decide whether to reset the engine.

  // StrictMode runs every effect mount/unmount/mount in development, so a
  // cleanup with a real side effect has to be deferred a tick and cancelled on
  // the following commit, or it fires against a tree that is still alive.

## Voice

English. Present tense. Third person about the code, never first person about a
person. No "I", no "we", no "he", no "the user asked". A comment makes no claim
about who wrote anything, which is also what makes it a comment and not a log.

Plain sentences. A comment that is one good sentence stays one sentence; do not
pad it back up to the length of the thing it replaced.

## Shape

- Banner lines (`// ── Name ──────`) are kept exactly as they are.
- Indented lists, tables and little diagrams keep their indentation.
- Wrap at 78 columns.
- A block that was three paragraphs of story and holds one real fact becomes one
  short paragraph. Shrinking is the expected outcome.
- A block that says nothing about the code is deleted entirely.

## What must not change

Not one line of code. Not one character inside a string, a JSX text node or a
prop value. The comment cleaner is a comment cleaner: after it runs, the file
stripped of its `//` lines must be byte-identical to what it was before.

## Three channels, not one

All three carry the same rules.

1. Own-line `// ...` blocks.
2. `/* ... */` blocks, including the JSX form `{/* ... */}`. In this project
   these hold MORE round numbers and dates than the `//` lines do.
3. A trailing `// ...` on a line of code. Only the text after the `//` is
   rewritten; the code before it is untouched.

## Traps found the hard way

- A JSX comment closes with `*/}`, not `*/`. Break that `}` and the counters and
  the identity check both pass straight through it. Only esbuild catches it, so
  esbuild is not optional.
- Long blocks accumulate references to identifiers that no longer exist. Grep
  every backticked name before carrying it into the rewrite, and drop the
  sentence if the thing it names is gone.
- A banner line that embeds a round number cannot be "kept exactly". The
  no-round-numbers rule wins: rebuild the banner without it, same width.
- `come` is an English word as well as an Italian one. If the counter trips on
  it, rephrase the English rather than contort the sentence.
- Trailing spaces in an edit are stripped, which silently joins a word to the
  next line's first token. Do not split a line mid-sentence.
- No first person, anywhere, in any channel. That includes a reader's voice
  quoted inside a comment: "I dragged it down" becomes "dragged it down".

## More traps, found on the second file

- A `{/* ... */}` node is a JSX expression child. Rewrite each one IN PLACE.
  Merging two adjacent ones, or splitting one in two, changes the code once
  comments are stripped and fails the identity check. Own-line `//` groups are
  removed entirely, so those may be merged freely.
- The counters have known false positives. Rephrase the English; never weaken
  the check. "Playground 1" and "a round 150" trip `round`. "Non-blocking" and
  any hyphenated `non-` trip `italian`. "our", "his", "her" in ordinary prose
  trip `firstperson`, and the fix is usually better anyway: "Pi opening on his
  own animation" becomes "on its own".
- `// Round 87 - voice` style stubs, a label and one word, appear about ten
  times per module. They say nothing about the code. Delete them.
- Cross-references like "Rule 7", "Section E", "Fix 1", "part 3" point into the
  standards documents and read as artifacts. They pass every counter, so the
  gate will not catch them. Rewrite each as the fact it stands for, and keep at
  most a bare file reference.

## Stale claims

Some comments assert things that later work silently undid. A comment that says
a feature "is gone" or "nothing in this file does X" may be false today. Before
carrying a claim into the rewrite, grep the identifiers it names. If the claim
is false, rewrite it to describe what the code actually does now, and say so in
the report. Do not preserve a false statement just because it was there.

## Traps found on the third file

- A `{/* ... */}` node can never be DELETED, even when it says nothing, because
  the identity check collapses it to `{}` and that line still has to exist.
  Replace its text with a real sentence instead. Indentation and anything after
  `*/}` stay byte for byte.
- A CSS comment inside a `<style>{` ... `}</style>` template literal is shipped
  to the browser in the production bundle. It is in the blocks channel and it
  gets the same treatment, which also takes session metadata off the live site.
- Banner widths vary, 78 to 83 columns in places. Each banner keeps its OWN
  original width: pad the rebuilt title to the original length, not to 78.
- An aligned trailing comment (`useState({})       // qIdx -> ...`) cannot be
  brought inside 78 columns without editing the alignment padding, which is
  whitespace on a code line. Shorten the text or leave the line long.
- If you wrap text with `textwrap`, pass `break_on_hyphens=False` and
  `break_long_words=False`, or it splits `request-` across a line break.
- Build the whole new file text in memory before opening the file for writing.
  An `open(path, "w")` whose argument expression then raises has already
  truncated the file to zero bytes.

## Traps found on the fifth file

- The `curly` counter now also catches the ellipsis character and guillemets.
  An ellipsis hides in maths ranges, not only in quoted speech: `the 1...1024
  ladder`. A real ellipsis in USER-FACING text is correct typography and stays.
- `\bnon\b` fires on `Non-blocking` at the start of a sentence, and `\bwe\b`
  fires inside `we'll` in a quoted UI string. Drop the quote rather than
  reword inside it.
- `Round\s+[0-9]` is case-insensitive, so a lowercase `round 2` in ordinary
  prose trips it. "round trip", "round label" and "the three rounds" are safe.
- In a banner-prose hybrid (`// -- Title ...` then prose then a closing dash
  run), rewriting the body changes which words land on the last line, so the
  trailing dash run has to be re-measured.
- A one-line `{/* ... */}` that grows past 78 columns is wrapped, not left
  long, and `*/}` does not always fit after the last word: reserve 4 columns.
- Em dashes survive in the tiny label nodes nobody re-reads: `{/* station 1 -
  what goes in */}`. Sweep the whole comment surface at the end, do not rely on
  having read the long blocks.
- Some user-facing copy legitimately contains the word "Round" (a round of an
  exercise). That is JSX text, not a comment. Leave it alone.

## Traps found on the sixth file

- Check `curly` before you start, not only the counters quoted in the brief. A
  file handed over as curly-silent can still hold real ellipsis characters.
- `\bI\b` is matched case-sensitively, so a standard reference like
  `Section I` trips `firstperson` while `Section E` does not. Drop such
  references altogether: the reference implementations keep none, only a bare
  file name.
- A quoted non-English identifier can pass every counter. `leak-risposta` is
  the known one; rewrite it as "answer leak" by hand.
- Banner widths vary WITHIN one file, 80, 81 and 82 columns in the same file.
  Measure each banner individually.
- Bare `/* ... */` blocks also appear inside JSX expression containers. They
  look like JSX nodes but are ordinary JS comments. Keep them one for one.
- At the end, scan the whole file for comment lines over 78 columns, including
  blocks you never touched. They pass every counter and the gate.

## Traps found on the seventh file

- Do NOT re-type a banner's box-drawing run. Substitute the ORIGINAL banner
  line back verbatim and rewrap only the prose under it. Rebuild a banner only
  when it embeds a round number or an em dash. Widths differ line to line: one
  file had 57, 76, 77, 79, 80, 81 and 82, with 82 and 81 on consecutive lines.
- A banner can be the first line of a `/* */` block, not only of a `//` group.
  Same rule: keep that line byte-identical.
- A `{/* ... */}` node can ride the tail of a 2500-character code line. Rewrite
  it in place and leave the line long; wrapping it would split the code line.
- `\bnon\b` fires mid-sentence too: "two non-wrapping halves" trips `italian`.
- Lowercase `he` and `our` trip `firstperson` in ordinary prose about the
  coach. "or he keeps quiet" becomes "or says nothing at all".
- Em dashes hide in trailing inline comments, which a sweep of own-line groups
  and JSX nodes both miss. Sweep all three channels at the end.
- `strcheck.sh` takes TWO arguments, the file and its backup. With one it
  silently diffs against an empty file.
- The `curly` counter now also catches en dash, figure dash, prime and double
  prime. A range written `0-100%` is correct; `0–100%` is not. Mathematical
  prime in a comment becomes a plain apostrophe.

## Traps found on the eighth file

- Reserve FOUR columns at the end of a `{/* ... */}` node, not three: the
  closing is ` */}`. And the node's first line starts at its indent column,
  not at column 0, so a wrapper measuring that line's own string length
  under-measures it by the whole indent. Both bugs produce long lines nothing
  flags.
- A banner can bracket a `{/* ... */}` at BOTH ends, a dash run on the opening
  line and another before the closing ` */}`. Rebuild the opening to the
  original width and close with a plain ` */}`, which removes the trailing run
  instead of re-measuring one that moves with every rewrap.
- Two own-line groups can be byte-identical copies placed above different
  functions, where only one describes its code. Diff duplicated prose against
  what it actually sits on before carrying either forward.
- A historical mathematician's name in a teaching note is still a person's
  name, and the counter only greps one name. Rewrite without it.
- `textwrap` splits an equation across a line break (`cos(pi)` / `= -1`). Read
  the wrapped output and reword where a formula gets cut.
- Final step, always: scan EVERY comment line in the file for over 78 columns,
  including blocks never touched. One file had 9 untouched blocks over.
