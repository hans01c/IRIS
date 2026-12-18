"""Build the HTML version of the report from the LaTeX source with pandoc, then embed the figures.

Usage: python3 make_html.py ECE1388_final_report.tex ECE1388_final_report.html
"""
import base64
import mimetypes
import os
import re
import subprocess
import sys

src, out = sys.argv[1], sys.argv[2]
here = os.path.dirname(os.path.abspath(src))
s = open(src).read()
pre, body = s.split("\\begin{document}", 1)
body = re.sub(r"\\fig\{([^}]*)\}\{[^}]*\}", r"\\includegraphics{figures/\1}", body)
body = re.sub(r"\\includegraphics\[[^\]]*\]\{", r"\\includegraphics{", body)
body = re.sub(r"\\includegraphics\{(?!figures/)", r"\\includegraphics{figures/", body)
body = body.replace("\\libroot", "\\texttt{\\$HOME/CRN65GP}")
body = body.replace("\\maketitle", "").replace("\\clearpage", "")
body = body.replace("\\begin{enumerate}[label={[\\arabic*]},leftmargin=*,itemsep=1pt]", "\\begin{enumerate}")
tex = ("\\documentclass{article}\n\\usepackage{graphicx}\n\\usepackage{booktabs}\n\\usepackage{subcaption}\n"
       "\\begin{document}" + body)
html = subprocess.run(["pandoc", "-f", "latex", "-t", "html5", "--mathml", "--number-sections"],
                      input=tex, capture_output=True, text=True, check=True).stdout


def embed(m):
    path = os.path.join(here, m.group(1))
    if not os.path.exists(path):
        return f'<img alt="missing: {os.path.basename(path)}" style="border:1px dashed #999;min-width:120px;min-height:80px"'
    mime = mimetypes.guess_type(path)[0]
    data = base64.b64encode(open(path, "rb").read()).decode()
    alt = os.path.splitext(os.path.basename(path))[0].replace("_", " ")
    return f'<img src="data:{mime};base64,{data}" alt="{alt}"'


html = re.sub(r'<img src="([^"]+)"', embed, html)

css = """
body { font-family: Georgia, 'Times New Roman', serif; max-width: 880px; margin: 2em auto; padding: 0 1em;
       line-height: 1.5; color: #111; counter-reset: fig; }
header { text-align: center; margin-bottom: 2em; }
header h1 { font-size: 1.6em; margin: 0 0 .2em; }
header .subtitle { font-size: 1.1em; margin: 0 0 .8em; }
header .authors, header .date { margin: .2em 0; }
h1 { font-size: 1.25em; margin-top: 1.6em; }
code { font-size: .92em; }
table { border-collapse: collapse; margin: 1em auto; font-size: .95em; }
th, td { padding: .25em .7em; border-bottom: 1px solid #ccc; vertical-align: top; }
thead th { border-bottom: 1.5px solid #111; }
caption { caption-side: top; margin-bottom: .4em; }
#tab\\:spec caption::before { content: "Table 1: "; font-weight: bold; }
#tab\\:drc caption::before { content: "Table 2: "; font-weight: bold; }
body > figure { margin: 2em 0; text-align: center; counter-increment: fig; counter-reset: sub; }
body > figure > figcaption { font-size: .92em; margin-top: .6em; text-align: left; }
body > figure > figcaption::before { content: "Figure " counter(fig) ": "; font-weight: bold; }
img, figure img { max-width: 100%; height: auto; }
figure figure { display: inline-block; vertical-align: bottom; margin: 0 .5em; max-width: 30%; counter-increment: sub; }
figure figure img { max-height: 320px; max-width: 100%; width: auto; }
figure figure figcaption { font-size: .9em; }
#fig\\:cellsch figure { display: block; max-width: 70%; margin: 1em auto; }
#fig\\:cellsch figure img { max-height: none; width: 100%; }
#fig\\:cells figure { max-width: 30%; }
#fig\\:puf img, #fig\\:lvs img { width: 60%; }
.area-chart { margin: 1em 0; }
.area-chart img { width: 100%; }
figure figure figcaption::before { content: "(" counter(sub, lower-alpha) ") "; font-weight: bold; }
pre { display: inline-block; text-align: left; background: #f5f5f5; padding: .8em 1.2em; }
.center { text-align: left; }
body > ol:last-of-type { list-style: none; padding-left: 0; counter-reset: ref; }
body > ol:last-of-type > li { counter-increment: ref; padding-left: 2.2em; text-indent: -2.2em; margin: .3em 0; }
body > ol:last-of-type > li::before { content: "[" counter(ref) "] "; }
body > ol:last-of-type > li > p { display: inline; }
"""
head = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ECE1388 Final Project Report: IRIS</title>
<style>{css}</style>
</head>
<body>
<header>
<h1>ECE1388 Final Project Report</h1>
<p class="subtitle">IRIS: A 65-nm Secure Digital SRAM Compute-in-Memory Accelerator<br>with a PUF Key and Authenticated Weight Loading</p>
<p class="authors">Kuan-Yu Liu &nbsp; Irene Li &nbsp; Shenghao Jin &nbsp; Kuan-Yu Chang &nbsp; Jiawei Yang</p>
</header>
"""
open(out, "w").write(head + html + "\n</body>\n</html>\n")
print(out, os.path.getsize(out), "bytes")
