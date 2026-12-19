#!/bin/sh
# run_lint.sh -- Verilator lint of the IRIS RTL, both synthesized tops, with reviewed waivers.
#
#   sh scripts/lint/run_lint.sh            # from the repository root; needs Verilator 5.x
#
# Tops:
#   cim_chip_core  the final chip (scripts/full_chip_flow/4_synthesis/rtl/rtl.f, Ana's flow)
#   digital_top    the earlier digital top (scripts/digital_top/rtl_files.txt, Jiawei's flow)
# Rules: -Wall (lint + style). DECLFILENAME is off: macro_bb.v holds three modules on purpose.
# Waivers: scripts/lint/waivers.vlt, each with its reason. Logs: lint_out/ (ignored by git).
# Exit status 0 = no warning outside the waivers, 1 = new warnings (see the log).
set -u
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
cd "$ROOT" || exit 2
command -v verilator >/dev/null 2>&1 || { echo "verilator not found"; exit 2; }
OUT=lint_out
mkdir -p "$OUT"
FLAGS="--lint-only -Wall -Wno-DECLFILENAME scripts/lint/waivers.vlt"
STATUS=0

lint_top () {   # $1 = top module, then the source files
    top=$1; shift
    log="$OUT/$top.log"
    verilator $FLAGS --top-module "$top" "$@" > "$log" 2>&1
    n=$(grep -c '^%Warning' "$log")
    e=$(grep '^%Error' "$log" | grep -vc 'Exiting due to')
    if [ "$n" -eq 0 ] && [ "$e" -eq 0 ]; then
        echo "PASS  $top: 0 warnings outside the waivers"
    else
        echo "FAIL  $top: $n warning(s), $e error(s) -- see $log"
        grep -E '^%(Warning|Error)' "$log" | grep -v 'Exiting due to' | sed 's/^/      /'
        STATUS=1
    fi
}

# Final chip: rtl.f lists ${DESIGN_ROOT}/rtl/<file>; the two top-level files live next to rtl.f.
FC=scripts/full_chip_flow/4_synthesis/rtl
FC_FILES=""
for f in $(sed -n 's#^\${DESIGN_ROOT}/rtl/##p' "$FC/rtl.f"); do
    if [ -f "$FC/$f" ]; then FC_FILES="$FC_FILES $FC/$f"; else FC_FILES="$FC_FILES rtl/$f"; fi
done
# shellcheck disable=SC2086
lint_top cim_chip_core $FC_FILES scripts/lint/stdcell_stubs.v

# Earlier digital top
DT_FILES=$(sed 's#^#rtl/#' scripts/digital_top/rtl_files.txt)
# shellcheck disable=SC2086
lint_top digital_top $DT_FILES

exit $STATUS
