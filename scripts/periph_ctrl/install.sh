#!/bin/sh
# Copy the B08 periph_ctrl design files into a fresh copy of the course digital flow.
#
# Usage (on the UG machine, from anywhere):
#   sh <repo>/scripts/periph_ctrl/install.sh <path>/ece1388_digital_flow_tsmcN65
#
# Block-level RTL simulation and synthesis only: periph_ctrl is not placed and routed on its
# own. APR is done once for the whole digital top, together with the other synthesized blocks.
# It overwrites the RTL, simulation and synthesis files from Tutorial 4 Appendix A; the course
# synth.tcl, Makefiles and apr/ are untouched, except TB_TOP in sim/Makefile.
set -e

if [ $# -ne 1 ] || [ ! -f "$1/setup.csh" ] || [ ! -d "$1/synth/sdc" ]; then
    echo "usage: sh install.sh <path to ece1388_digital_flow_tsmcN65>" >&2
    exit 1
fi

HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../.." && pwd)
FLOW=$(cd "$1" && pwd)

copy() {                      # copy, stripping Windows CR line endings on the way
    tr -d '\r' < "$1" > "$2"
    echo "  $2"
}

echo "Installing B08 periph_ctrl into $FLOW"
copy "$REPO/rtl/periph_ctrl.v"                      "$FLOW/rtl/periph_ctrl.v"
copy "$HERE/rtl/rtl.f"                              "$FLOW/rtl/rtl.f"
copy "$REPO/tb/periph_ctrl/tb_periph_ctrl.v"        "$FLOW/sim/tb_periph_ctrl.v"
copy "$HERE/sim/sim_rtl.f"                          "$FLOW/sim/sim_rtl.f"
copy "$HERE/sim/sim_post_synth.f"                   "$FLOW/sim/sim_post_synth.f"
copy "$HERE/setup.csh"                              "$FLOW/setup.csh"
copy "$HERE/synth/sdc/constraints.sdc"              "$FLOW/synth/sdc/constraints.sdc"

sed -i 's/^TB_TOP ?= .*/TB_TOP ?= tb_periph_ctrl/' "$FLOW/sim/Makefile"
echo "  $FLOW/sim/Makefile (TB_TOP = tb_periph_ctrl)"

echo "Done. Next: cd $FLOW && source setup.csh   (prompt shows [ece1388_periph_ctrl])"
