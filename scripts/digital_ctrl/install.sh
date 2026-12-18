#!/bin/sh
# Install one of Jiawei's blocks (01-06, 13, 14) into a fresh copy of the
# course digital flow (Tutorial 4), ready for: RTL sim -> synthesis -> post-synth sim.
#
# Usage (on a UG machine):
#   sh <repo>/scripts/digital_ctrl/install.sh <block> <path>/ece1388_digital_flow_tsmcN65
#   <block> = serial_if | csr | controller | agu | input_buffer | formatter |
#             postproc | output_buffer | digital_ctrl_plain | digital_ctrl
#
#   digital_ctrl_plain = all eight blocks wired together, SECURE = 0 (plaintext
#                        weights), simulated with Ana's cim_if + ccu and block 08 models
#   digital_ctrl       = the same with SECURE = 1 (PUF / ASCON stand-ins in the testbench)
# Use one fresh unzip of the flow per block (DESIGN_NAME differs).
# The course Makefiles and synth.tcl are not changed, except TB_TOP in sim/Makefile.
set -e
if [ $# -ne 2 ] || [ ! -f "$2/setup.csh" ] || [ ! -d "$2/synth/sdc" ]; then
    echo "usage: sh install.sh <block> <path to ece1388_digital_flow_tsmcN65>" >&2
    exit 1
fi
BLOCK=$1
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../.." && pwd)
FLOW=$(cd "$2" && pwd)
LINE=$(grep "^$BLOCK " "$HERE/blocks.txt" || true)
if [ -z "$LINE" ]; then echo "unknown block: $BLOCK" >&2; exit 1; fi
TB_TOP=$(echo "$LINE" | awk '{print $2}')
RTLS=$(echo "$LINE" | awk '{print $3}')
TBS=$(echo "$LINE" | awk '{print $4}')
ALL="serial_if.v serial_route.v csr.v controller.v agu.v input_buffer.v formatter.v postproc.v output_buffer.v digital_ctrl.v digital_ctrl_plain.v"
[ "$RTLS" = "ALL" ] && RTLS="$ALL"

copy() { tr -d '\r' < "$1" > "$2"; echo "  $2"; }

echo "Installing $BLOCK (testbench $TB_TOP) into $FLOW"
rm -f "$FLOW"/rtl/*.v "$FLOW"/rtl/*.sv
: > "$FLOW/rtl/rtl.f"
for f in $RTLS; do
    copy "$REPO/rtl/$f" "$FLOW/rtl/$f"
    echo "\${DESIGN_ROOT}/rtl/$f" >> "$FLOW/rtl/rtl.f"
done

copy "$REPO/tb/common/host_bfm.vh" "$FLOW/sim/host_bfm.vh"
copy "$REPO/sw/cim_regs.vh"        "$FLOW/sim/cim_regs.vh"
SIMF="\${DESIGN_ROOT}/sim"
if [ "$TBS" = "SYSTEM" ]; then
    # teammates' files used by the system testbench (simulation only)
    for f in ccu.v cim_if.v periph_ctrl.v; do
        if [ ! -f "$REPO/rtl/$f" ]; then
            echo "missing $REPO/rtl/$f: it should be in main; git pull first" >&2; exit 1
        fi
        copy "$REPO/rtl/$f" "$FLOW/sim/$f"
    done
    copy "$REPO/tb/cim_if/periph_stub.v"  "$FLOW/sim/periph_stub.v"
    copy "$REPO/tb/cim_if/periph_real.v"  "$FLOW/sim/periph_real.v"
    copy "$REPO/tb/system/sec_stub.v"     "$FLOW/sim/sec_stub.v"
    copy "$REPO/tb/system/tb_system.v"    "$FLOW/sim/tb_system.v"
    MODELS="$SIMF/ccu.v $SIMF/cim_if.v $SIMF/periph_ctrl.v $SIMF/periph_stub.v $SIMF/periph_real.v $SIMF/sec_stub.v"
    TBFILE="$SIMF/tb_system.v"
else
    TBN=$(basename "$TBS")
    copy "$REPO/tb/$TBS" "$FLOW/sim/$TBN"
    MODELS=""
    TBFILE="$SIMF/$TBN"
fi
LIB=/CMC/kits/tsmc_65nm_libs/tcbn65gplus/TSMCHOME/digital/Front_End/verilog/tcbn65gplus_140b/tcbn65gplus.v
{
    echo "+incdir+\${DESIGN_ROOT}/sim"
    echo "-f \${DESIGN_ROOT}/rtl/rtl.f"
    for m in $MODELS; do echo "$m"; done
    echo "$TBFILE"
} > "$FLOW/sim/sim_rtl.f"
for stage in post_synth post_apr; do
    if [ $stage = post_synth ]; then NET="\${DESIGN_ROOT}/synth/outputs/\${DESIGN_NAME}_synth.v"
    else NET="\${DESIGN_ROOT}/apr/outputs/\${DESIGN_NAME}_apr.v"; fi
    {
        echo "+incdir+\${DESIGN_ROOT}/sim"
        echo "+define+POST_SYNTH"
        echo "$LIB"
        echo "$NET"
        for m in $MODELS; do echo "$m"; done
        echo "$TBFILE"
    } > "$FLOW/sim/sim_$stage.f"
done
echo "  $FLOW/sim/sim_rtl.f, sim_post_synth.f, sim_post_apr.f"

sed "s/^setenv DESIGN_NAME .*/setenv DESIGN_NAME \"$BLOCK\"/" "$FLOW/setup.csh" > "$FLOW/setup.csh.new" && mv "$FLOW/setup.csh.new" "$FLOW/setup.csh"
echo "  $FLOW/setup.csh (DESIGN_NAME = $BLOCK)"
copy "$REPO/constraints/digital_ctrl.sdc" "$FLOW/synth/sdc/constraints.sdc"
sed -i "s/^TB_TOP ?= .*/TB_TOP ?= $TB_TOP/" "$FLOW/sim/Makefile"
echo "  $FLOW/sim/Makefile (TB_TOP = $TB_TOP)"
echo "Done. Next: cd $FLOW && source setup.csh"
