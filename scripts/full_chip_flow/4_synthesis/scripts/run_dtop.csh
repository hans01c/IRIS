#!/bin/tcsh
# ============================================================
# run_dtop.csh -- digital top, stage 1: RTL simulation -> DC synthesis
# (12 blocks in one run, 3 black-box macros) -> netlist check ->
# post-synthesis simulation -> one-page summary (dtop_summary.txt).
# Full logs stay in sim/*.log, synth/logs/synth.log, synth/reports/.
#
# Usage (ug136 terminal in VNC):
#   cd ~/ci_work/dtop_flow
#   tcsh scripts/run_dtop.csh
# ============================================================
set top = `pwd`
if ( ! -e $top/setup.csh ) then
    echo "run it from the dtop_flow folder"; exit 1
endif
source setup.csh > /dev/null
echo "dtop_flow run on `hostname`, start `date`"

cd $top/sim
make clean > /dev/null
echo "[1/4] RTL simulation   `date +%H:%M`"
make compile_rtl >& compile_rtl.log
make sim_rtl >& rtl_sim.log
grep -E 'PASS:|FAIL' rtl_sim.log | tail -1

cd $top/synth
make clean > /dev/null
echo "[2/4] DC synthesis     `date +%H:%M`  (several minutes)"
make synth >& synth_make.log
grep -E 'RESULT' reports/${DESIGN_NAME}_netlist_check.rpt

cd $top/sim
echo "[3/4] gate simulation  `date +%H:%M`"
make compile_gate >& compile_gate.log
make sim_gate >& gate_sim.log
grep -E 'PASS:|FAIL' gate_sim.log | tail -1

cd $top
echo "[4/4] summary          `date +%H:%M`"
python3 scripts/summary.py > dtop_summary.txt
echo "done `date`  ->  $top/dtop_summary.txt"
