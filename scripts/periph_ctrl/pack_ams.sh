#!/bin/sh
# pack_ams.sh - collect the memory AMS testbench (tb_mem_ams) into mem_ams/ and mem_ams.tar.gz for scp to UG.
#
# Usage (Git Bash or any POSIX shell):  sh scripts/periph_ctrl/pack_ams.sh [output_dir]
#   output_dir defaults to the folder that contains the repo.
# Contents: rtl/periph_ctrl.v plus everything in tb/periph_ctrl/ams/ (Verilog, SKILL, README),
# converted to Unix line endings. Steps after scp: tb/periph_ctrl/ams/README.md.
set -e
repo=$(cd "$(dirname "$0")/../.." && pwd)
out=${1:-$(dirname "$repo")}
stage="$out/mem_ams"

rm -rf "$stage"
mkdir -p "$stage"
cp "$repo/rtl/periph_ctrl.v" "$stage/"
cp "$repo"/tb/periph_ctrl/ams/*.v "$repo"/tb/periph_ctrl/ams/*.il "$repo"/tb/periph_ctrl/ams/README.md "$stage/"
for f in "$stage"/*; do
  tr -d '\r' < "$f" > "$f.tmp" && mv "$f.tmp" "$f"
done
(cd "$out" && tar czf mem_ams.tar.gz mem_ams)
echo "made $out/mem_ams.tar.gz:"
ls "$stage"
