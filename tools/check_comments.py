# -*- coding: utf-8 -*-
"""Independent check for one cleaned file. Usage: check.py <file> <backup>"""
import io, re, sys, subprocess, difflib
F, B = sys.argv[1], sys.argv[2]

def strip_all(p):
    t = io.open(p, encoding="utf-8").read()
    t = re.sub(r'/\*.*?\*/', '', t, flags=re.S)
    out = []
    for l in t.split("\n"):
        if l.strip().startswith("//"): continue
        l = re.sub(r'(?<![:"\'])//.*$', '', l)
        if l.strip(): out.append(l.rstrip())
    return out

a, b = strip_all(B), strip_all(F)
ok_code = (a == b)

t = io.open(F, encoding="utf-8").read()
own    = "\n".join(l for l in t.split("\n") if l.strip().startswith("//"))
inline = "\n".join(l for l in t.split("\n")
                   if not l.strip().startswith("//") and re.search(r'[^:"\']//[^/]', l))
blocks = "\n".join(re.findall(r'/\*.*?\*/', t, re.S))
C = own + "\n" + inline + "\n" + blocks

IT = (r'\b(che|non|più|perché|quando|molto|tutto|questo|questa|della|sono|deve'
      r'|anche|senza|ogni|fare|dire|tipo|cosa|quello|troppo|poco|modo|mi piace|vorrei)\b')
CH = [('round', r'Round\s+[0-9]'), ('name', r'Simone'),
      ('date', r'20[0-9]{2}-[01][0-9]'), ('emdash', '—'),
      ('curly', '[“”‘’…«»′″‐–]'), ('italian', IT)]
counts = {n: len(re.findall(p, C, re.I)) for n, p in CH}
counts['firstperson'] = len(re.findall(r'\b(I|we|he|she|my|our|his|her)\b', C))

r = subprocess.run(["npx", "esbuild", "--loader:.jsx=jsx", "--log-level=error",
                    "--outfile=/dev/null", F], cwd="/home/claude/labapp",
                   capture_output=True, text=True)
ok_build = (r.returncode == 0)

bad = [k for k, v in counts.items() if v]
print(f"{F.split('/')[-1]:30} code={'OK' if ok_code else 'ALTERED'} "
      f"esbuild={'OK' if ok_build else 'FAIL'} "
      + ("counters=clean" if not bad else "DIRTY: " + ", ".join(f"{k}={counts[k]}" for k in bad)))
if not ok_code:
    print("\n".join(list(difflib.unified_diff(a, b, lineterm=""))[:30]))
if not ok_build:
    print(r.stderr[:800])
sys.exit(0 if (ok_code and ok_build and not bad) else 1)
