#!/bin/sh
# Install the whole digital top into a fresh copy of the course digital flow
# (Tutorial 4): RTL sim -> synthesis -> post-synth sim -> APR -> post-APR sim
# -> Virtuoso import. DESIGN_NAME = digital_top, testbench = tb_chip_top.
#
# Usage (on a UG machine, from anywhere):
#   sh <repo>/scripts/digital_top/install.sh <path>/ece1388_digital_flow_tsmcN65
#
# Copies (Windows CR line endings are stripped on the way):
#   rtl/        every RTL file of the digital top (scripts/digital_top/rtl_files.txt) + rtl.f
#   synth/sdc/  constraints/digital_top.sdc as constraints.sdc
#   sim/        tb/full_chip_ams/ams/tb_chip_top.v, tb/full_chip_ams/ams/chip_host_driver.v,
#               tb/periph_ctrl/ams/mem_arrays.v (Hans's ideal arrays), sim_rtl.f,
#               sim_post_synth.f, sim_post_apr.f; TB_TOP in sim/Makefile
#   apr/user_scripts/  pin_placement.tcl and floorplan.tcl for digital_top
#   apr/setup.tcl      max_route_layer 8 (routing on M1-M8 only; see below)
#   apr/PLUG/INNOVUS/  pre_cts.tcl, pre_postcts_hold.tcl, pre_postroute.tcl (timing), enabled in
#               apr/innovus_config.tcl together with fix_hold_allow_tns_degradation FALSE
#   setup.csh   DESIGN_NAME = digital_top
# The course synth.tcl, Makefiles and the rest of apr/ are not changed.
# Safe to run again on a flow that is already installed (nothing is applied twice).
set -e
if [ $# -ne 1 ] || [ ! -f "$1/setup.csh" ] || [ ! -d "$1/synth/sdc" ]; then
    echo "usage: sh install.sh <path to ece1388_digital_flow_tsmcN65>" >&2
    exit 1
fi
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../.." && pwd)
FLOW=$(cd "$1" && pwd)
copy() { tr -d '\r' < "$1" > "$2"; echo "  $2"; }
need() { [ -f "$1" ] || { echo "missing $1 (git pull main first)" >&2; exit 1; }; }

echo "Installing digital_top into $FLOW"
rm -f "$FLOW"/rtl/*.v "$FLOW"/rtl/*.sv
: > "$FLOW/rtl/rtl.f"
for f in $(tr -d '\r' < "$HERE/rtl_files.txt"); do
    need "$REPO/rtl/$f"
    copy "$REPO/rtl/$f" "$FLOW/rtl/$f"
    echo "\${DESIGN_ROOT}/rtl/$f" >> "$FLOW/rtl/rtl.f"
done
echo "  $FLOW/rtl/rtl.f"

copy "$REPO/constraints/digital_top.sdc" "$FLOW/synth/sdc/constraints.sdc"

for f in tb/full_chip_ams/ams/tb_chip_top.v tb/full_chip_ams/ams/chip_host_driver.v tb/periph_ctrl/ams/mem_arrays.v; do
    need "$REPO/$f"
    copy "$REPO/$f" "$FLOW/sim/$(basename $f)"
done
S="\${DESIGN_ROOT}/sim"
TB="$S/mem_arrays.v
$S/chip_host_driver.v
$S/tb_chip_top.v"
LIB=/CMC/kits/tsmc_65nm_libs/tcbn65gplus/TSMCHOME/digital/Front_End/verilog/tcbn65gplus_140b/tcbn65gplus.v
printf '%s\n%s\n' "-f \${DESIGN_ROOT}/rtl/rtl.f" "$TB" > "$FLOW/sim/sim_rtl.f"
printf '%s\n%s\n%s\n' "$LIB" "\${DESIGN_ROOT}/synth/outputs/\${DESIGN_NAME}_synth.v" "$TB" > "$FLOW/sim/sim_post_synth.f"
printf '%s\n%s\n%s\n' "$LIB" "\${DESIGN_ROOT}/apr/outputs/\${DESIGN_NAME}_apr.v" "$TB" > "$FLOW/sim/sim_post_apr.f"
echo "  $FLOW/sim/sim_rtl.f, sim_post_synth.f, sim_post_apr.f"
sed -i "s/^TB_TOP ?= .*/TB_TOP ?= tb_chip_top/" "$FLOW/sim/Makefile"
echo "  $FLOW/sim/Makefile (TB_TOP = tb_chip_top)"

copy "$HERE/pin_placement.tcl" "$FLOW/apr/user_scripts/pin_placement.tcl"
copy "$HERE/floorplan.tcl"     "$FLOW/apr/user_scripts/floorplan.tcl"

# timing closure (APR runs of 11/24; reasons in scripts/digital_top/plug/*.tcl):
# CTS does not shift the clock source latency (it made the reports time launch and
# capture differently), hold fixing may not degrade setup, and post-CTS / post-route
# optimization aim at +50 ps setup / +30 ps hold so that the signoff timing passes.
for s in pre_cts pre_postcts_hold pre_postroute; do
    copy "$HERE/plug/$s.tcl" "$FLOW/apr/PLUG/INNOVUS/$s.tcl"
done
CFG="$FLOW/apr/innovus_config.tcl"
sed -i 's|^set vars(fix_hold_allow_tns_degradation) .*|set vars(fix_hold_allow_tns_degradation)           FALSE|' "$CFG"
sed -i 's|^# *set vars(pre_cts_tcl) .*|set vars(pre_cts_tcl)                 PLUG/INNOVUS/pre_cts.tcl|' "$CFG"
sed -i 's|^# *set vars(pre_postcts_hold_tcl) .*|set vars(pre_postcts_hold_tcl)        PLUG/INNOVUS/pre_postcts_hold.tcl|' "$CFG"
sed -i 's|^# *set vars(pre_postroute_tcl) .*|set vars(pre_postroute_tcl)           PLUG/INNOVUS/pre_postroute.tcl|' "$CFG"
echo "  $CFG (fix_hold_allow_tns_degradation FALSE; pre_cts / pre_postcts_hold / pre_postroute plug-ins on)"

# routing layers (11/25): the course Calibre deck is the 1P9M 6X1Z1U stack (M9 = ultra-thick:
# width/spacing >= 2.0 um, VIA8 enclosure 0.3 um), but the LEF (tcbn65gplus_9lmT2.lef) has a
# thin M9 (0.4 um). M1-M8 are the same in both, so routing is limited to M8: no M9 / VIA8 in the
# block, and M9 stays free above it for chip-level routing. The flow runs setMaxRouteLayer at init.
SET="$FLOW/apr/setup.tcl"
sed -i 's|^set vars(max_route_layer) .*|set vars(max_route_layer)                          8|' "$SET"
echo "  $SET (max_route_layer 8: M1-M8 only)"

sed "s/^setenv DESIGN_NAME .*/setenv DESIGN_NAME \"digital_top\"/" "$FLOW/setup.csh" > "$FLOW/setup.csh.new" && mv "$FLOW/setup.csh.new" "$FLOW/setup.csh"
echo "  $FLOW/setup.csh (DESIGN_NAME = digital_top)"
echo "Done. Next: cd $FLOW && source setup.csh   (prompt shows [ece1388_digital_top])"
