#!/usr/bin/env python3
# ── tools/casecheck.py ───────────────────────────────────────────────────────
# Fails when two files in the same folder have names that a case-insensitive
# disk cannot tell apart once the extension is dropped.
#
# WHY THIS EXISTS. Voices.jsx and voices.js sat side by side in
# src/components for a day. On Linux everything passed: the dev server, the
# production build, twenty page loads with no console error. On Windows the
# home page threw on every single load and no reload could help.
#
# A bundler resolving `import Voices from "./Voices"` tries the extensions in
# order, .mjs then .js then .jsx, and asks the filesystem whether each one
# exists. Windows and macOS answer yes to Voices.js when the file on disk is
# voices.js, so the import came back with the DATA module. Its default export
# does not exist, React was handed undefined where a component belonged, and
# the whole page went down.
#
# The bug cannot be caught by running the site on Linux, by any linter in
# this project, or by reading the diff. It can be caught by this, in a
# second, which is the only reason it is a file rather than a lesson.
#
#   python3 tools/casecheck.py            # scans src/
#   python3 tools/casecheck.py some/dir
#
# Exits 1 and prints the offending pairs if there are any.
import os, sys, collections

root = sys.argv[1] if len(sys.argv) > 1 else "src"
# Extensions a bare import can resolve to, in the order bundlers try them.
CODE = {".mjs", ".js", ".mts", ".ts", ".jsx", ".tsx", ".json"}

groups = collections.defaultdict(list)
for folder, dirs, files in os.walk(root):
    dirs[:] = [d for d in dirs if d != "node_modules"]
    for f in files:
        base, ext = os.path.splitext(f)
        if ext.lower() in CODE:
            groups[(folder, base.lower())].append(f)

bad = {k: v for k, v in groups.items() if len(v) > 1}
for (folder, base), names in sorted(bad.items()):
    print(f"COLLISION in {folder}: {', '.join(sorted(names))}")
    print(f"  an import of ./{base} resolves to whichever of these the disk "
          f"offers first, and on Windows that is not the one you meant.")
if bad:
    print(f"\n{len(bad)} collision(s). Rename one side of each pair.")
    sys.exit(1)
print(f"casecheck: no collisions under {root}/")
