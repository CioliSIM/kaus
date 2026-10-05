#!/usr/bin/env python3
"""
Round 21 — make the accent colours legible where they land on WORDS, and leave
every fill, border, chip and curve exactly as it is today.

Measured on the live page, against the real composited background:

    light  warm  #c8602a   4.00 on card / 3.80 on page   FAILS AA (needs 4.5)
    light  sand  #a8893e   3.27 / 3.11                   FAILS
    dark   sage  #4a8070   4.00 / 4.26                   FAILS
    (light sage, dark warm, dark sand all already pass)

So each palette gains warmT / sageT / sandT: identical to the base colour in the
mode where the base already passes, and nudged only in the mode where it fails.

    warmT = dark ? #d4703a (unchanged) : #b3541f   -> 4.91 / 4.67
    sandT = dark ? #b89848 (unchanged) : #7f6626   -> 5.39 / 5.12
    sageT = dark ? #569182              : #2d5a4e (unchanged)  -> 5.00 / 5.33

Then every `color:` VALUE gets its accents swapped for the T variant. Only
`color:` — never background, border, stroke, fill, boxShadow or gradient — so
the drawing stays byte-identical and only the type gets deeper.

The value after `color:` is read as a whole expression, not a single token, so
ternaries (`color: ok ? pal.sage : pal.warm`) are handled properly rather than
half-replaced.
"""
import re, sys, pathlib

T_LIGHT = {"warm": "#b3541f", "sage": "#2d5a4e", "sand": "#7f6626"}
T_DARK  = {"warm": "#d4703a", "sage": "#569182", "sand": "#b89848"}

BASE = re.compile(
    r'(?P<key>warm|sage|sand)(?P<sp1>\s*):(?P<sp2>\s*)dark(?P<sp3>\s*)\?(?P<sp4>\s*)"(?P<d>#[0-9a-fA-F]{6})"(?P<sp5>\s*):(?P<sp6>\s*)"(?P<l>#[0-9a-fA-F]{6})"'
)

def add_t_keys(src):
    """Give every palette object a text-safe twin for each accent it defines."""
    out, n = [], 0
    pos = 0
    for m in BASE.finditer(src):
        key = m.group("key")
        if f"{key}T:" in src or f"{key}T :" in src:
            continue
        whole = m.group(0)
        twin = (f'{key}T{m.group("sp1")}:{m.group("sp2")}dark{m.group("sp3")}?{m.group("sp4")}'
                f'"{T_DARK[key]}"{m.group("sp5")}:{m.group("sp6")}"{T_LIGHT[key]}"')
        out.append(src[pos:m.end()])
        out.append(", " + twin)
        pos = m.end()
        n += 1
    out.append(src[pos:])
    return "".join(out), n


CLOSERS = {"(": ")", "[": "]", "{": "}"}

def read_value(src, i):
    """From just after `color:`, return the end index of the value expression."""
    depth, n = 0, len(src)
    while i < n:
        ch = src[i]
        if ch in "\"'`":
            q, i = ch, i + 1
            while i < n:
                if src[i] == "\\":
                    i += 2; continue
                if src[i] == q:
                    break
                if q == "`" and src[i] == "$" and i + 1 < n and src[i + 1] == "{":
                    d2, i = 1, i + 2
                    while i < n and d2:
                        if src[i] in CLOSERS: d2 += 1
                        elif src[i] == "}": d2 -= 1
                        i += 1
                    continue
                i += 1
            i += 1
            continue
        if ch in CLOSERS:
            depth += 1
        elif ch in ")]}":
            if depth == 0:
                return i
            depth -= 1
        elif ch == "," and depth == 0:
            return i
        elif ch == "\n" and depth == 0:
            # a value can wrap, but a bare newline after a complete token ends it
            j = i - 1
            while j >= 0 and src[j] in " \t":
                j -= 1
            if j >= 0 and src[j] not in "?:+(&|,":
                return i
        i += 1
    return n


ACCENT = re.compile(r'\b(pal|P\(dark\)|PAL)\.(warm|sage|sand)\b|(?<![\w.])(warm|sage|sand)(?![\w:])')

def swap_in_value(val):
    def rep(m):
        if m.group(2):
            return f"{m.group(1)}.{m.group(2)}T"
        return f"{m.group(3)}T"
    return ACCENT.sub(rep, val)


def process(path, bare_ok):
    src = pathlib.Path(path).read_text(encoding="utf-8")
    src, added = add_t_keys(src)

    out, i, swapped = [], 0, 0
    for m in re.finditer(r'\bcolor\s*:\s*', src):
        if m.start() < i:
            continue
        # skip backgroundColor / borderColor / WebkitTextFillColor etc.
        pre = src[max(0, m.start() - 20):m.start()]
        if re.search(r'[\w]$', pre):
            continue
        end = read_value(src, m.end())
        val = src[m.end():end]
        new = swap_in_value(val) if bare_ok else re.sub(
            r'\b(pal|P\(dark\)|PAL)\.(warm|sage|sand)\b', lambda x: f"{x.group(1)}.{x.group(2)}T", val)
        if new != val:
            swapped += 1
        out.append(src[i:m.end()]); out.append(new)
        i = end
    out.append(src[i:])
    res = "".join(out)
    pathlib.Path(path).write_text(res, encoding="utf-8")
    return added, swapped


if __name__ == "__main__":
    total_a = total_s = 0
    for f in sys.argv[1:]:
        # only Home.jsx uses bare destructured accents as colour values
        a, s = process(f, bare_ok=pathlib.Path(f).name == "Home.jsx")
        print(f"  {pathlib.Path(f).name:32} +{a} palette twins, {s} text colours swapped")
        total_a += a; total_s += s
    print(f"\nTOTAL: {total_a} twins, {total_s} text colours")
