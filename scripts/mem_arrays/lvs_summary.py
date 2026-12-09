#!/usr/bin/env python3
"""lvs_summary.py - shorten a Calibre LVS report to what we need to debug our own layout.

Kept:   the overall result (CORRECT / INCORRECT), the cell summary, the comparison results (object
        counts, incorrect nets / instances / ports with our net and instance names), and the
        information and warnings section; from <report>.ext, the extraction errors and warnings.
Dropped on purpose: the report header (rule file, run directory, user name, paths) and the
        LVS PARAMETERS section (deck options: PDK material). Any path left in a kept line is
        replaced by <path>.

    python3 lvs_summary.py <cell>.lvs.report [out.txt] [--max 300]

Writes <cell>_lvs_summary.txt (or out.txt).
"""
import os
import re
import sys

KEEP = ("OVERALL COMPARISON RESULTS", "CELL SUMMARY", "CELL COMPARISON RESULTS",
        "INFORMATION AND WARNINGS")
# header-style lines (the header section itself is never kept; this guards the .ext file)
DROP_WORDS = ("USER NAME", "CURRENT DIRECTORY", "RULE FILE", "HOST NAME", "LAYOUT NAME:", "SOURCE NAME:",
              "REPORT FILE", "CREATION TIME", "CALIBRE VERSION", "LVS PARAMETERS")
PATH = re.compile(r"(~|\.{0,2})?(/[\w.\-+~$]+){2,}/?")


def clean(line):
    if any(w in line.upper() for w in DROP_WORDS):
        return None
    return PATH.sub("<path>", line.rstrip())


def sections(lines):
    """-> [(title, [lines])]. A section starts at a title line framed by '****' lines, or at the
    OVERALL COMPARISON RESULTS title (not framed in every Calibre version)."""
    out, title, body = [], "HEADER", []
    i, n = 0, len(lines)
    while i < n:
        s = lines[i].strip()
        framed = (i + 1 < n and s and not s.startswith("*") and lines[i - 1].strip().startswith("****")
                  and lines[i + 1].strip().startswith("****")) if i > 0 else False
        if framed or s == "OVERALL COMPARISON RESULTS":
            out.append((title, body))
            title, body = " ".join(s.split()), []
            i += 2 if framed else 1
            continue
        if not s.startswith("****"):
            body.append(lines[i])
        i += 1
    out.append((title, body))
    return out


def result_word(body):
    for line in body:
        m = re.search(r"#\s+(INCORRECT|CORRECT|NOT COMPARED|[A-Z ]*ERROR[A-Z ]*)\s+#", line)
        if m:
            return m.group(1).strip()
    return "?"


def ext_lines(path, mx):
    """Extraction report: lines that report errors / warnings / conflicts, cleaned."""
    if not os.path.exists(path):
        return None
    keep = []
    for line in open(path, encoding="utf-8", errors="replace").read().splitlines():
        u = line.upper()
        if any(w in u for w in ("ERROR", "WARNING", "CONFLICT", "SHORT", "OPEN", "TEXT", "PORT")) \
                and "LVS PARAMETERS" not in u:
            c = clean(line)
            if c and c.strip():
                keep.append(c)
    return keep[:mx], len(keep)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    mx = 300
    if "--max" in sys.argv:
        mx = int(sys.argv[sys.argv.index("--max") + 1])
        args = [a for a in args if a != str(mx)]
    src = args[0]
    base = os.path.basename(src).split(".")[0]
    out = args[1] if len(args) > 1 else base + "_lvs_summary.txt"
    lines = open(src, encoding="utf-8", errors="replace").read().splitlines()
    secs = sections(lines)
    word = "?"
    for title, body in secs:
        if title.startswith("OVERALL COMPARISON RESULTS"):
            word = result_word(body)
    with open(out, "w") as f:
        f.write(f"LVS summary of {os.path.basename(src)}: {word} "
                f"(header and LVS PARAMETERS removed, paths replaced by <path>)\n")
        for title, body in secs:
            if not title.startswith(KEEP) or title.startswith("OVERALL"):
                continue
            kept = [c for c in (clean(l) for l in body) if c is not None]
            while kept and not kept[0].strip():
                kept.pop(0)
            while kept and not kept[-1].strip():
                kept.pop()
            f.write(f"\n==== {title}\n")
            for c in kept[:mx]:
                f.write(c + "\n")
            if len(kept) > mx:
                f.write(f"... {len(kept) - mx} more lines\n")
        ext = ext_lines(src + ".ext", 60)
        if ext is not None:
            f.write(f"\n==== EXTRACTION ({os.path.basename(src)}.ext): {ext[1]} error / warning lines\n")
            for c in ext[0]:
                f.write(c + "\n")
    print(f"wrote {out}: {word}")


if __name__ == "__main__":
    main()
