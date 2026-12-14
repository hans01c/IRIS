#!/bin/sh
# pack_full_chip.sh - collect what the full-chip steps need on UG into full_chip/ and
# full_chip.tar.gz (Unix line endings), for scp -O to UG and tar xzf in ~/CRN65GP.
#
# Usage (Git Bash or any POSIX shell):  sh scripts/full_chip/pack_full_chip.sh [output_dir]
#   output_dir defaults to the folder that contains the repo.
#   Run py -3 scripts/full_chip/cim_core_gen.py first (it writes scripts/full_chip/cim_core/).
# Contents (reports/full_chip/README.md has the steps):
#   chip_probe.il calibre_setup.sh calibre_batch.sh pex_summary.py corner_summary.py
#   sta_corners.tcl sta_summary.py virtuoso_clean.sh
#   gds_cells.py                                       from scripts/full_chip/
#   drc_summary.py lvs_summary.py                      from scripts/mem_arrays/
#   mem_ams_build.il                                   from tb/periph_ctrl/ams/ (chSchematic needs it
#                                                      in ~/CRN65GP/mem_ams/; copy it there if missing)
#   chip_build.il corner_*.ocn                         from reports/full_chip/local/, if chip_gen.py /
#                                                      corner_ocean.py have written them
#   cim_core_apr/cim_core_apr.tcl, digital_top_lef.tcl Innovus: cim_core APR, digital_top abstract
#   cim_core_apr/cim_core/                             from cim_core_gen.py: macro LEFs, netlists,
#                                                      cim_core_data.tcl, cim_core_post.il
#   cim_core_apr/digital_top.lef                       if reports/full_chip/local/ has one
#   digital_top_src/                                   what scripts/digital_top/install.sh reads, in the
#                                                      repo's layout: sh digital_top_src/scripts/
#                                                      digital_top/install.sh <flow> works on UG
set -e
repo=$(cd "$(dirname "$0")/../.." && pwd)
out=${1:-$(dirname "$repo")}
stage="$out/full_chip"
[ -f "$repo/scripts/full_chip/cim_core/cim_core_post.il" ] || {
    echo "no scripts/full_chip/cim_core/ yet: run py -3 scripts/full_chip/cim_core_gen.py first" >&2
    exit 1
}

rm -rf "$stage"
mkdir -p "$stage/cim_core_apr/cim_core"
for f in chip_probe.il calibre_setup.sh calibre_batch.sh pex_summary.py corner_summary.py \
         sta_corners.tcl sta_summary.py virtuoso_clean.sh gds_cells.py; do
    cp "$repo/scripts/full_chip/$f" "$stage/"
done
cp "$repo/scripts/mem_arrays/drc_summary.py" "$repo/scripts/mem_arrays/lvs_summary.py" "$stage/"
cp "$repo/tb/periph_ctrl/ams/mem_ams_build.il" "$stage/"
for f in "$repo"/reports/full_chip/local/chip_build.il "$repo"/reports/full_chip/local/corner_*.ocn; do
    [ -f "$f" ] && cp "$f" "$stage/"
done

# cim_core APR
cp "$repo/scripts/full_chip/cim_core_apr.tcl" "$repo/scripts/full_chip/digital_top_lef.tcl" "$stage/cim_core_apr/"
cp "$repo"/scripts/full_chip/cim_core/* "$stage/cim_core_apr/cim_core/"
[ -f "$repo/reports/full_chip/local/digital_top.lef" ] && cp "$repo/reports/full_chip/local/digital_top.lef" "$stage/cim_core_apr/"

# digital_top sources for install.sh (same relative paths as in the repo)
src="$stage/digital_top_src"
mkdir -p "$src/scripts/digital_top/plug" "$src/rtl" "$src/constraints" "$src/tb/full_chip_ams/ams" "$src/tb/periph_ctrl/ams"
cp "$repo"/scripts/digital_top/install.sh "$repo"/scripts/digital_top/rtl_files.txt \
   "$repo"/scripts/digital_top/floorplan.tcl "$repo"/scripts/digital_top/pin_placement.tcl "$src/scripts/digital_top/"
cp "$repo"/scripts/digital_top/plug/*.tcl "$src/scripts/digital_top/plug/"
for f in $(tr -d '\r' < "$repo/scripts/digital_top/rtl_files.txt"); do
    cp "$repo/rtl/$f" "$src/rtl/"
done
cp "$repo/constraints/digital_top.sdc" "$src/constraints/"
cp "$repo/tb/full_chip_ams/ams/tb_chip_top.v" "$repo/tb/full_chip_ams/ams/chip_host_driver.v" "$src/tb/full_chip_ams/ams/"
cp "$repo/tb/periph_ctrl/ams/mem_arrays.v" "$src/tb/periph_ctrl/ams/"

find "$stage" -type f | while read -r f; do
    tr -d '\r' < "$f" > "$f.tmp" && mv "$f.tmp" "$f"
done
(cd "$out" && tar czf full_chip.tar.gz full_chip)
echo "made $out/full_chip.tar.gz:"
(cd "$stage" && find . -type f | sort | sed 's|^\./|  |')
