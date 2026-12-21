# Final report

[← IRIS overview](../../README.md) · [All reports](../README.md)

The ECE1388 final report of IRIS: two pages of text, then figures and tables.

| File | Contents |
|---|---|
| [ECE1388_final_report.html](ECE1388_final_report.html) | HTML version, figures embedded. GitHub shows it as source: download it and open it in a browser |
| [ECE1388_final_report.tex](ECE1388_final_report.tex) | LaTeX source |
| [figures/](figures/) | Figures of the report |
| [make_html.py](make_html.py) | Builds the HTML version from the LaTeX source |

PDF: [docs/presentation/ECE1388_final_report.pdf](../../docs/presentation/ECE1388_final_report.pdf).

## Rebuilding

```sh
pdflatex ECE1388_final_report.tex      # run twice, for the figure and table numbers
python3 make_html.py ECE1388_final_report.tex ECE1388_final_report.html   # needs pandoc
```

Copy the new PDF to `docs/presentation/` so both versions stay the same.
