#!/usr/bin/env python3
"""Run: python3 docs/architecture/block-diagram/block-diagram.py

Block diagram of the whole chip (the team slide) for the guide page.
  src/powerpoint-export.svg   the slide saved as SVG from PowerPoint, unchanged
  block-diagram.svg           what the guide shows; copy it with: node docs/cim-chip-guide/tools/sync-arch.js

What changes from the export, and why:
  1. viewBox: the export has only width and height, so a web page cannot scale it.
  2. Font: the export asks for Calibri, which most Macs and Linux machines do not have. The fallback
     font is wider and the labels run into each other. The script embeds Carlito, which has the same
     letter widths as Calibri (SIL Open Font License), cut down to the characters the figure uses.
  3. white-space: pre keeps the runs of spaces that PowerPoint uses inside labels.
  4. White fills (boxes and the patches behind labels) take the page background colour, so the
     figure has no white block around it on the page. PAGE_BG must match --bg in site/style.css.

Needs python3 with fontTools, and Carlito Regular and Bold
(Debian/Ubuntu: fonts-crosextra-carlito; otherwise pass --fonts DIR).
"""
import argparse
import base64
import glob
import io
import logging
import os
import re
import subprocess
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

logging.getLogger('fontTools').setLevel(logging.ERROR)  # some Carlito builds have an odd 'created' date; harmless
HERE = os.path.dirname(os.path.abspath(__file__))
FAMILY = 'CIM Carlito'
WIDTH = 1920  # size when the file is opened on its own; the page scales it anyway
PAGE_BG = '#EDF0F2'  # light --bg of docs/cim-chip-guide/site/style.css


def find_font(style, folder):
    if folder:
        hits = glob.glob(os.path.join(folder, f'Carlito-{style}.ttf'))
        return hits[0] if hits else None
    try:
        path = subprocess.run(['fc-match', '-f', '%{file}', f'Carlito:style={style}'],
                              capture_output=True, text=True, check=True).stdout.strip()
        if os.path.basename(path).lower().startswith('carlito'):
            return path
    except (OSError, subprocess.CalledProcessError):
        pass
    for d in ('/usr/share/fonts', '/usr/local/share/fonts', os.path.expanduser('~/.fonts'),
              os.path.expanduser('~/Library/Fonts'), '/Library/Fonts'):
        hits = glob.glob(os.path.join(d, '**', f'Carlito-{style}.ttf'), recursive=True)
        if hits:
            return hits[0]
    return None


def woff_subset(path, text):
    font = TTFont(path, recalcTimestamp=False)  # keep the date, so reruns give the same bytes
    opts = subset.Options()
    opts.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]  # keep the copyright and licence entries
    opts.notdef_outline = True
    opts.hinting = False                        # browsers draw these sizes fine without hints
    sub = subset.Subsetter(opts)
    sub.populate(text=text)
    sub.subset(font)
    font.flavor = 'woff'                        # zlib; woff2 would need brotli
    buf = io.BytesIO()
    font.save(buf)
    return base64.b64encode(buf.getvalue()).decode('ascii')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--src', default=os.path.join(HERE, 'src', 'powerpoint-export.svg'))
    ap.add_argument('--out', default=os.path.join(HERE, 'block-diagram.svg'))
    ap.add_argument('--fonts', help='folder with Carlito-Regular.ttf and Carlito-Bold.ttf')
    a = ap.parse_args()

    svg = open(a.src, encoding='utf-8').read()
    m = re.match(r'\s*<svg\b([^>]*)>', svg)
    if not m or 'viewBox' in m.group(1):
        sys.exit('The source must be the PowerPoint export: an <svg> with width and height and no viewBox.')
    w = float(re.search(r'\bwidth="([\d.]+)"', m.group(1)).group(1))
    h = float(re.search(r'\bheight="([\d.]+)"', m.group(1)).group(1))
    attrs = re.sub(r'\s(width|height)="[\d.]+"', '', m.group(1))
    head = (f'<svg viewBox="0 0 {w:g} {h:g}" width="{WIDTH}" height="{round(WIDTH * h / w)}"{attrs}>'
            '<title>65 nm SRAM CIM accelerator: block diagram</title>')

    families = set(re.findall(r'font-family="([^"]+)"', svg))
    if any('Calibri' not in f for f in families):
        sys.exit(f'Unexpected fonts in the export: {sorted(families)}')
    chars = set(''.join(re.findall(r'<text\b[^>]*>([^<]*)</text>', svg))) | {' '}
    text = ''.join(sorted(chars))

    faces = []
    for style, weight in (('Regular', 400), ('Bold', 700)):
        path = find_font(style, a.fonts)
        if not path:
            sys.exit(f'Carlito {style} not found; install fonts-crosextra-carlito or pass --fonts DIR.')
        faces.append(f'@font-face{{font-family:"{FAMILY}";font-weight:{weight};'
                     f'src:url(data:font/woff;base64,{woff_subset(path, text)}) format("woff")}}')
    style = '<style>' + ''.join(faces) + 'text{white-space:pre}</style>'

    body = svg[m.end():]
    for f in families:
        body = body.replace(f'font-family="{f}"', f'font-family="\'{FAMILY}\',{f}"')
    body = body.replace('fill="#FFFFFF"', f'fill="{PAGE_BG}"')
    out = head + style + body
    with open(a.out, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(out)
    print(f'Wrote {os.path.relpath(a.out)} ({len(out) // 1024} KB, {len(chars)} characters embedded)')


if __name__ == '__main__':
    main()
