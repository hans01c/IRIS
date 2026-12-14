#!/bin/sh
# calibre_setup.sh - run folders and rules files for Calibre DRC / LVS / PEX of one cell.
#
# Run on UG in the Virtuoso folder, after sourcing Calibre (tcsh, VLSI_USER_MANUAL 2.1):
#   source /CMC/tools/CSHRCs/Mentor.Calibre
#   cd ~/CRN65GP
#   sh calibre_setup.sh [cell]          (default chip_top)
#
# Makes ~/CRN65GP/calibre_<cell>/ with
#   drc/   DRC rules for Calibre Interactive (manual 4.6.1):
#            chip_top     the TSMC deck itself: FULL_CHIP and CHECK_LOW_DENSITY stay defined
#                         (full-chip checks, density included)
#            other cells  drc/calibre_block.drc: a copy of the deck with those two #DEFINE lines
#                         commented out, as the manual says for smaller designs
#   lvs/   run folder; the rules are the TSMC LVS deck itself (as for the macros, LVS CORRECT)
#   pex/   pex_rules: LAYOUT CASE YES, SOURCE CASE YES, then INCLUDE of the TSMC RCX deck. Without
#          it Calibre writes every name in upper case and the calibre view pins do not match the
#          symbol (reports/group_mux, "Post-layout: block PEX").
# The deck copy stays on UG. It is TSMC material: never copy it (or any Calibre report) into the repo.
# The script prints what to enter in Calibre Interactive.
set -e
cell=${1:-chip_top}
KIT=/CMC/kits/tsmc_65nm/CRN65GP-OA/TN65CMSP018K3_V1.0C/Calibre
DRC_DECK=$KIT/drc/calibre.drc
LVS_DECK=$KIT/lvs/calibre.lvs
PEX_DECK=$KIT/rcx/calibre.rcx
CELLMAP=/CMC/kits/tsmc_65nm/CRN65GP-OA/PDK_OA/Calibre/rcx/calview.cellmap
for f in "$DRC_DECK" "$LVS_DECK" "$PEX_DECK" "$CELLMAP"; do
    [ -r "$f" ] || { echo "cannot read $f (kit moved? VLSI_USER_MANUAL 4.6)" >&2; exit 1; }
done
run=$(pwd)/calibre_$cell
mkdir -p "$run/drc" "$run/lvs" "$run/pex"

if [ "$cell" = chip_top ]; then
    drc_rules=$DRC_DECK
else
    sed -e 's|^\([[:space:]]*\)#DEFINE\([[:space:]][[:space:]]*\)FULL_CHIP|\1//#DEFINE\2FULL_CHIP|' \
        -e 's|^\([[:space:]]*\)#DEFINE\([[:space:]][[:space:]]*\)CHECK_LOW_DENSITY|\1//#DEFINE\2CHECK_LOW_DENSITY|' \
        "$DRC_DECK" > "$run/drc/calibre_block.drc"
    left=$(grep -c -E '^[[:space:]]*#DEFINE[[:space:]]+(FULL_CHIP|CHECK_LOW_DENSITY)' "$run/drc/calibre_block.drc" || true)
    [ "$left" = 0 ] || echo "WARNING: $left FULL_CHIP / CHECK_LOW_DENSITY DEFINE lines are still on in calibre_block.drc"
    drc_rules=$run/drc/calibre_block.drc
fi

cat > "$run/pex/pex_rules" <<EOF
// pex_rules for $cell (scripts/full_chip/calibre_setup.sh): case-sensitive names, then the TSMC deck.
LAYOUT CASE YES
SOURCE CASE YES
INCLUDE "$PEX_DECK"
EOF

cat <<EOF
Made $run
Calibre Interactive (from the layout window of final_project_lib/$cell: Calibre -> Run nmDRC / nmLVS / PEX):
  DRC   Rules: $drc_rules
        Run directory: $run/drc     Inputs: Export from layout viewer
  LVS   Rules: $LVS_DECK
        Run directory: $run/lvs     Inputs: Layout and Netlist both "Export from ... viewer"
  PEX   Rules: $run/pex/pex_rules
        Run directory: $run/pex
        Outputs: Extraction type Transistor Level, R + C (+ CC), No Inductance, Format CALIBREVIEW,
                 Use Names From SCHEMATIC; for chip_top choose hierarchical extraction (manual 4.6.3)
        Ground node name: VSS (group_mux lesson)
        Calibre View Setup: view calibre, type schematic, Device placement Arrayed,
                 Cellmap file $CELLMAP
Cancel the "Load Runset" dialog the first time (manual 4.6.1). After a good run, File -> Save Runset
as $run/<drc|lvs|pex>/<tool>.runset; calibre_batch.sh can then repeat the run without the GUI.
EOF
