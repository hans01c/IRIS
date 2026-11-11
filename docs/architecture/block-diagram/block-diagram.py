#!/usr/bin/env python3
"""Run: python3 docs/architecture/block-diagram/block-diagram.py
then:  node docs/cim-chip-guide/tools/sync-arch.js   (copies the SVG into the guide)

Block diagram of the whole chip for the guide page (11/11 version, all black).
The rules it shows:
  * every write, read and compute on the three memory arrays (09, 10, 12) is one transaction
    issued by 07 (CIM interface) and executed by 08 (memory periphery); no other block touches them;
  * weights enter only as ciphertext: 01 -> ASCON -> 07 -> 08 -> 09;
  * at power-up the PUF uses 07 to evaluate weight-SRAM rows (PUF_EVAL).
Layers from top to bottom: host side and control (01, 02/03/04) / the blocks that use 07 /
07 / 08 / the memory arrays.

The same drawing is slide 1 of SRAM_CIM_block_diagram_v6.pptx. Geometry is in inches on a
20 x 15 inch slide; the SVG uses 300 units per inch. content/diagram.js (regions, wires) uses
the same units: x0 = y0 = 0 because the drawing group is translate(-77 -45) and every shape is
drawn 77, 45 units further right and down (tools/check.js derives x0, y0 from that translate).

  --json   also print the region boxes and the line polylines in figure units (for diagram.js)

Needs python3 with fontTools and Carlito Regular and Bold (metric-compatible with Calibri,
SIL Open Font License); they are embedded as a subset so the <img> looks the same everywhere.
"""
import argparse
import base64
import glob
import io
import json
import logging
import os
import subprocess
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

logging.getLogger('fontTools').setLevel(logging.ERROR)
HERE = os.path.dirname(os.path.abspath(__file__))
FAMILY = 'CIM Carlito'
U = 300.0                     # units per inch
XMIN, YMIN = 0.1, 1.3         # top-left corner of the figure window, inches
W_IN, H_IN = 19.7, 12.65      # window size, inches
OX, OY = 77, 45               # drawing offset that the translate(-77 -45) cancels
INK, GREY, GRID = '#151515', '#5A5A5A', '#B6B6B6'
PAGE_BG = '#EDF0F2'           # light --bg of docs/cim-chip-guide/site/style.css
BOX_W, LINE_W = 2.4 / 72, 2.25 / 72   # stroke widths, inches


def ux(x): return round((x - XMIN) * U, 1)
def uy(y): return round((y - YMIN) * U, 1)
def px(pt): return round(pt / 72 * U, 1)          # font size in points -> units


# ---------------- geometry (inches) ----------------
RY, RH, RW = 3.9, 1.2, 2.1
X = [2.3, 4.8, 7.3, 9.8, 12.3, 14.8, 17.3]
BOXES = [  # id, x, y, w, h, title, font pt
    ('host', 0.2, 1.85, 1.3, 1.1, 'Host', 19),
    ('serial', 2.3, 1.85, 2.4, 1.1, '01  Serial I/F', 19),
    ('ctrl', 5.05, 1.85, 14.35, 1.1, '02  Config / status            03  Controller            04  Address generation', 19),
    ('puf', X[0], RY, RW, RH, 'PUF key generation', 16),
    ('ascon', X[1], RY, RW, RH, 'ASCON-AEAD128', 16),
    ('ib', X[2], RY, RW, RH, '05  Input buffer', 16),
    ('fmt', X[3], RY, RW, RH, '06  Row formatter', 16),
    ('ccu', X[4], RY, RW, RH, '11  CCU', 19),
    ('post', X[5], RY, RW, RH, '13  Post-process', 16),
    ('ob', X[6], RY, RW, RH, '14  Output buffer', 16),
    ('ci', 2.3, 5.85, 14.6, 0.6, '07  CIM interface', 19),
    ('periph', 2.3, 7.25, 17.1, 0.6, '08  Memory periphery', 19),
    ('ws', 2.3, 8.65, 3.0, 2.4, '09  Weight SRAM', 18),
    ('domem', 15.4, 8.65, 4.0, 2.4, '12  DOMEM', 18),
]
MUX = (7.3, 8.5, 6.6, 0.7)                 # narrow side (top) faces 08
DAMEM = (7.3, 9.6, 6.6, 3.9)
DAMEM_LABEL = (8.85, 10.95, 3.5, 1.2)
CHIP = (1.75, 1.4, 17.95, 12.45)

# lines: id, points, arrow at end, arrow at start, dashed
LINES = [
    ('host_serial', [(1.5, 2.4), (2.3, 2.4)], True, True, False),
    ('serial_ctrl', [(4.7, 2.4), (5.05, 2.4)], True, True, False),
    ('a8', [(4.05, 2.95), (4.05, 3.35), (7.9, 3.35), (7.9, 3.9)], True, False, False),
    ('readout', [(17.9, 3.9), (17.9, 3.15), (4.5, 3.15), (4.5, 2.95)], True, False, False),
    ('ib2fmt', [(9.4, 4.5), (9.8, 4.5)], True, False, False),
    ('p2o', [(16.9, 4.5), (17.3, 4.5)], True, False, False),
    ('helper', [(2.9, 2.95), (2.9, 3.9)], True, False, False),
    ('ct', [(3.5, 2.95), (3.5, 3.6), (5.4, 3.6), (5.4, 3.9)], True, False, False),
    ('key', [(4.4, 4.5), (4.8, 4.5)], True, False, False),
    ('puf_ci', [(3.3, 5.1), (3.3, 5.85)], True, True, False),
    ('asc_ci', [(5.85, 5.1), (5.85, 5.85)], True, False, False),
    ('fmt_ci', [(10.85, 5.1), (10.85, 5.85)], True, False, False),
    ('ci_ccu', [(12.9, 5.85), (12.9, 5.1)], True, False, False),
    ('ccu_ci', [(13.8, 5.1), (13.8, 5.85)], True, False, False),
    ('ci_post', [(15.9, 5.85), (15.9, 5.1)], True, False, False),
    ('ci_pe', [(6.5, 6.45), (6.5, 7.25)], True, True, False),
    ('pe_ci_prod', [(12.2, 7.25), (12.2, 6.45)], True, False, False),
    ('pe_ws', [(3.8, 7.85), (3.8, 8.65)], True, True, False),
    ('pe_dm', [(17.4, 7.85), (17.4, 8.65)], True, True, False),
    ('pe_da_w', [(6.75, 7.85), (6.75, 10.4), (7.3, 10.4)], True, False, False),
    ('pe_da_wl', [(6.25, 7.85), (6.25, 12.4), (7.3, 12.4)], True, False, False),
    ('da_mux', [(10.6, 9.6), (10.6, 9.2)], True, False, False),
    ('mux_pe', [(10.6, 8.5), (10.6, 7.85)], True, False, False),
    ('irq', [(5.35, 1.85), (5.35, 1.62), (0.85, 1.62), (0.85, 1.85)], True, False, True),
    ('c_puf', [(5.2, 2.95), (5.2, 3.78), (4.0, 3.78), (4.0, 3.9)], True, False, True),
    ('c_asc', [(6.3, 2.95), (6.3, 3.9)], True, False, True),
    ('c_ib', [(8.85, 2.95), (8.85, 3.9)], True, False, True),
    ('c_fmt', [(11.3, 2.95), (11.3, 3.9)], True, False, True),
    ('c_ccu', [(13.6, 2.95), (13.6, 3.9)], True, False, True),
    ('c_post', [(16.35, 2.95), (16.35, 3.9)], True, False, True),
    ('c_ob', [(18.85, 2.95), (18.85, 3.9)], True, False, True),
    ('c_ci', [(14.62, 2.95), (14.62, 5.85)], True, False, True),
    ('grpsel', [(9.0, 7.85), (9.0, 8.5)], True, False, True),
]


def find_font(style, folder):
    if folder:
        hits = glob.glob(os.path.join(folder, f'Carlito-{style}.ttf'))
        return hits[0] if hits else None
    try:
        p = subprocess.run(['fc-match', '-f', '%{file}', f'Carlito:style={style}'], capture_output=True, text=True, check=True).stdout.strip()
        if os.path.basename(p).lower().startswith('carlito'):
            return p
    except (OSError, subprocess.CalledProcessError):
        pass
    for d in ('/usr/share/fonts', '/usr/local/share/fonts', os.path.expanduser('~/.fonts'),
              os.path.expanduser('~/Library/Fonts'), '/Library/Fonts'):
        hits = glob.glob(os.path.join(d, '**', f'Carlito-{style}.ttf'), recursive=True)
        if hits:
            return hits[0]
    return None


def woff_subset(path, text):
    font = TTFont(path, recalcTimestamp=False)
    opts = subset.Options()
    opts.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]   # keep the copyright and licence entries
    opts.notdef_outline = True
    opts.hinting = False
    sub = subset.Subsetter(opts)
    sub.populate(text=text)
    sub.subset(font)
    font.flavor = 'woff'
    buf = io.BytesIO()
    font.save(buf)
    return base64.b64encode(buf.getvalue()).decode('ascii')


def esc(s):
    return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def draw():
    out, texts = [], []
    T = lambda x: round(x + OX, 1)
    V = lambda y: round(y + OY, 1)
    bw, lw = round(BOX_W * U, 1), round(LINE_W * U, 1)

    # chip edge
    x, y, w, h = CHIP
    out.append(f'<rect x="{T(ux(x))}" y="{V(uy(y))}" width="{round(w * U, 1)}" height="{round(h * U, 1)}" fill="none" '
               f'stroke="{GREY}" stroke-width="{round(1.25 / 72 * U, 1)}" stroke-dasharray="21 14"/>')

    def box(x, y, w, h, title, pt):
        out.append(f'<rect x="{T(ux(x))}" y="{V(uy(y))}" width="{round(w * U, 1)}" height="{round(h * U, 1)}" '
                   f'fill="{PAGE_BG}" stroke="{INK}" stroke-width="{bw}"/>')
        label(x + w / 2, y + h / 2, title, pt)

    def label(cx, cy, s, pt):
        size = px(pt)
        out.append(f'<text x="{T(ux(cx))}" y="{V(uy(cy) + 0.35 * size)}" font-size="{size}" font-weight="700" '
                   f'text-anchor="middle" fill="{INK}">{esc(s)}</text>')
        texts.append(s)

    for _, x, y, w, h, title, pt in BOXES:
        box(x, y, w, h, title, pt)

    # Group MUX
    x, y, w, h = MUX
    pts = [(x + 0.5, y), (x + w - 0.5, y), (x + w, y + h), (x, y + h)]
    out.append('<polygon points="' + ' '.join(f'{T(ux(a))},{V(uy(b))}' for a, b in pts) + f'" fill="{PAGE_BG}" stroke="{INK}" stroke-width="{bw}"/>')
    label(x + w / 2, y + h / 2, 'Group MUX', 20)

    # DAMEM with its grid
    x, y, w, h = DAMEM
    g = []
    for i in range(1, 16):
        xi, yi = x + i * w / 16, y + i * h / 16
        g.append(f'M{T(ux(xi))} {V(uy(y))}V{V(uy(y + h))}M{T(ux(x))} {V(uy(yi))}H{T(ux(x + w))}')
    out.append(f'<path d="{"".join(g)}" fill="none" stroke="{GRID}" stroke-width="2"/>')
    lx, ly, lw2, lh = DAMEM_LABEL
    out.append(f'<rect x="{T(ux(lx))}" y="{V(uy(ly))}" width="{round(lw2 * U, 1)}" height="{round(lh * U, 1)}" fill="{PAGE_BG}"/>')
    out.append(f'<rect x="{T(ux(x))}" y="{V(uy(y))}" width="{round(w * U, 1)}" height="{round(h * U, 1)}" fill="none" stroke="{INK}" stroke-width="{bw}"/>')
    label(lx + lw2 / 2, ly + lh / 2, '10  DAMEM', 30)

    # lines
    for _, pts, end, begin, dashed in LINES:
        d = 'M' + 'L'.join(f'{T(ux(a))} {V(uy(b))}' for a, b in pts)
        attrs = f'fill="none" stroke="{INK}" stroke-width="{lw}" stroke-linejoin="miter"'
        if dashed:
            attrs += ' stroke-dasharray="28 20"'
        if end:
            attrs += ' marker-end="url(#ah)"'
        if begin:
            attrs += ' marker-start="url(#ah)"'
        out.append(f'<path d="{d}" {attrs}/>')
    return out, texts


def geometry():
    regions = {b[0]: [round(ux(b[1])), round(uy(b[2])), round(b[3] * U), round(b[4] * U)] for b in BOXES}
    regions['mux'] = [round(ux(MUX[0])), round(uy(MUX[1])), round(MUX[2] * U), round(MUX[3] * U)]
    regions['damem'] = [round(ux(DAMEM[0])), round(uy(DAMEM[1])), round(DAMEM[2] * U), round(DAMEM[3] * U)]
    regions['chip'] = [round(ux(CHIP[0])), round(uy(CHIP[1])), round(CHIP[2] * U), round(CHIP[3] * U)]
    lines = {l[0]: [[round(ux(a)), round(uy(b))] for a, b in l[1]] for l in LINES}
    mux = [[round(ux(MUX[0] + dx)), round(uy(MUX[1] + dy))] for dx, dy in ((0.5, 0), (MUX[2] - 0.5, 0), (MUX[2], MUX[3]), (0, MUX[3]))]
    return {'w': round(W_IN * U), 'h': round(H_IN * U), 'regions': regions, 'lines': lines, 'mux': mux}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--out', default=os.path.join(HERE, 'block-diagram.svg'))
    ap.add_argument('--fonts', help='folder with Carlito-Regular.ttf and Carlito-Bold.ttf')
    ap.add_argument('--json', action='store_true', help='print region boxes and line polylines')
    a = ap.parse_args()

    body, texts = draw()
    chars = ''.join(sorted(set(''.join(texts)) | {' '}))
    path = find_font('Bold', a.fonts)
    if not path:
        sys.exit('Carlito Bold not found; install fonts-crosextra-carlito or pass --fonts DIR.')
    face = (f'@font-face{{font-family:"{FAMILY}";font-weight:700;'
            f'src:url(data:font/woff;base64,{woff_subset(path, chars)}) format("woff")}}')
    W, H = round(W_IN * U), round(H_IN * U)
    head = (f'<svg viewBox="0 0 {W} {H}" width="1920" height="{round(1920 * H / W)}" xmlns="http://www.w3.org/2000/svg">'
            '<title>65 nm SRAM CIM accelerator: block diagram (11/11)</title>'
            f'<style>{face}text{{font-family:"{FAMILY}",Calibri,Carlito,Arial,sans-serif;white-space:pre}}</style>'
            '<defs><marker id="ah" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="3.6" markerHeight="3.6" '
            f'markerUnits="strokeWidth" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="{INK}"/></marker></defs>'
            f'<g transform="translate({-OX} {-OY})">')
    svg = head + ''.join(body) + '</g></svg>\n'
    with open(a.out, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(svg)
    print(f'Wrote {os.path.relpath(a.out)} ({len(svg) // 1024} KB, {len(chars)} characters embedded)', file=sys.stderr)
    if a.json:
        print(json.dumps(geometry()))


if __name__ == '__main__':
    main()
