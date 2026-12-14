#!/bin/sh
# pack_chip_ams.sh - collect the whole-chip AMS testbench (tb_chip_ams) into chip_ams/ and
# chip_ams.tar.gz for scp to UG.
#
# Usage (Git Bash or any POSIX shell):  sh scripts/full_chip/pack_chip_ams.sh [output_dir]
#   output_dir defaults to the folder that contains the repo.
# Contents, with Unix line endings:
#   digital_top_ams.v, chip_host_driver.v, tb_chip_top.v, README.md   from tb/full_chip/ams/
#   mem_arrays.v, mem_dump.il                                         from tb/periph_ctrl/ams/
# Run python3 scripts/digital_top/make_virtuoso_files.py first if an RTL file changed.
# Steps after scp: reports/digital_ctrl/full_chip_sim.md section 3 (summary in tb/full_chip/ams/README.md).
set -e
repo=$(cd "$(dirname "$0")/../.." && pwd)
out=${1:-$(dirname "$repo")}
stage="$out/chip_ams"

rm -rf "$stage"
mkdir -p "$stage"
cp "$repo"/tb/full_chip/ams/digital_top_ams.v "$repo"/tb/full_chip/ams/chip_host_driver.v \
   "$repo"/tb/full_chip/ams/tb_chip_top.v "$repo"/tb/full_chip/ams/README.md "$stage/"
cp "$repo"/tb/periph_ctrl/ams/mem_arrays.v "$repo"/tb/periph_ctrl/ams/mem_dump.il "$stage/"
for f in "$stage"/*; do
  tr -d '\r' < "$f" > "$f.tmp" && mv "$f.tmp" "$f"
done
(cd "$out" && tar czf chip_ams.tar.gz chip_ams)
echo "made $out/chip_ams.tar.gz:"
ls "$stage"
