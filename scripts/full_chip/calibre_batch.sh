#!/bin/sh
# calibre_batch.sh - repeat a Calibre DRC / LVS / PEX run without the GUI, then shorten the result.
# TO CONFIRM on UG: written from the Calibre Interactive batch mode, not yet run in our setup.
#
# The first run of each tool is done in Calibre Interactive (calibre_setup.sh prints the settings).
# Save its runset there: File -> Save Runset as calibre_<cell>/<tool>/<tool>.runset. In the runset's
# Inputs, the layout file must be calibre_<cell>/<cell>.gds (this script writes it with strmout)
# and, for LVS, the source netlist must be the one the GUI exported last (re-export it in the GUI
# after a schematic change).
#
# Usage on UG, in ~/CRN65GP (Calibre and IC617 sourced, manual 2.1):
#   sh calibre_batch.sh drc|lvs|pex [cell] [lib]       (default chip_top final_project_lib)
# Steps:
#   1. strmout of lib/cell/layout to calibre_<cell>/<cell>.gds (manual 4.4; layer map: the
#      technology library's default, TO CONFIRM)
#   2. calibre -gui -<tool> -runset calibre_<cell>/<tool>/<tool>.runset -batch
#   3. the summary that may go into the repo (no TSMC rule text, no paths):
#        drc  drc_summary.py (scripts/mem_arrays)  -> calibre_<cell>/<cell>_drc_summary.txt
#        lvs  lvs_summary.py (scripts/mem_arrays)  -> calibre_<cell>/<cell>_lvs_summary.txt
#        pex  pex_summary.py (scripts/full_chip)   -> calibre_<cell>/<cell>_pex_summary.txt
#      Looked for next to this script first (pack_full_chip.sh puts them there), else in REPO
#      (a repo checkout on UG, default ~/sram-cim-accelerator).
set -e
tool=$1
cell=${2:-chip_top}
lib=${3:-final_project_lib}
REPO=${REPO:-$HOME/sram-cim-accelerator}
HERE=$(cd "$(dirname "$0")" && pwd)
helper() { if [ -r "$HERE/$1" ]; then echo "$HERE/$1"; else echo "$REPO/scripts/$2/$1"; fi; }
run=$(pwd)/calibre_$cell
case "$tool" in drc|lvs|pex) ;; *) echo "usage: sh calibre_batch.sh drc|lvs|pex [cell] [lib]" >&2; exit 1 ;; esac
rs=$run/$tool/$tool.runset
[ -r "$rs" ] || { echo "no runset $rs: run $tool once in Calibre Interactive and save the runset there" >&2; exit 1; }

echo "== strmout $lib/$cell -> $run/$cell.gds"
strmout -library "$lib" -strmFile "$run/$cell.gds" -topCell "$cell" -view layout \
        -logFile "$run/strmOut_$cell.log"

echo "== calibre $tool"
calibre -gui -"$tool" -runset "$rs" -batch > "$run/$tool/batch_$tool.log" 2>&1 || true
tail -5 "$run/$tool/batch_$tool.log"

case "$tool" in
drc)
    f=$(ls -t "$run"/drc/*.drc.results 2>/dev/null | head -1)
    [ -n "$f" ] || { echo "no .drc.results in $run/drc" >&2; exit 1; }
    python3 "$(helper drc_summary.py mem_arrays)" "$f" "$run/${cell}_drc_summary.txt" ;;
lvs)
    f=$(ls -t "$run"/lvs/*.lvs.report 2>/dev/null | head -1)
    [ -n "$f" ] || { echo "no .lvs.report in $run/lvs" >&2; exit 1; }
    python3 "$(helper lvs_summary.py mem_arrays)" "$f" "$run/${cell}_lvs_summary.txt" ;;
pex)
    set -- "$run"/pex/*.pex.netlist*
    [ -e "$1" ] || { echo "no .pex.netlist in $run/pex" >&2; exit 1; }
    python3 "$(helper pex_summary.py full_chip)" "$@" > "$run/${cell}_pex_summary.txt" ;;
esac
echo "summary: $(ls "$run"/${cell}_${tool}_summary.txt)"
