#!/bin/tcsh
# run_apr.csh -- stage 3, v8: APR of the digital top cim_chip_core with the real macro layouts
# (ws_macro, dm_macro, da_macro), with the course flow (Innovus 18 foundation flow:
# init place cts postcts_hold route postroute signoff).
# Usage (ug145 terminal in VNC):
#   cd ~/ci_work/dtop_flow ; tar xf ~/CRN65GP/dtop_apr_v8.tar ; cd apr ; tcsh run_apr.csh
# Every run starts from init (old DBS / RPT / LOG are removed). Summary -> apr_summary.txt,
# packed with FF / LOG / RPT into /tmp/<user>_dtop_apr_v8_out.tgz.
# [v8c] after the flow: block_map.py writes RPT/block_map.csv and RPT/block_area.txt.
# [v8] before the flow: pd_v8/mac_v8.lef -> ~/CRN65GP/pd_v8/, macros_v8_*.lib made from the stage-2
#      macros_*.lib (make_lib_v8.py), netlist copy with dagm_macro -> da_macro.
echo "[1/5] input files"
foreach f ( pd_v8/mac_v8.lef make_lib_v8.py block_map.py ~/CRN65GP/pd_char/macros_wc.lib ~/CRN65GP/pd_char/macros_tc.lib \
            ~/CRN65GP/pd_char/macros_bc.lib ../synth/outputs/cim_chip_core_synth.v \
            ../synth/outputs/constraints_synth.sdc macro_paths.sdc \
            /CMC/kits/tsmc_65nm/CRN65GP-OA/TN65CMSP018K3_V1.0C/Assura/online/1p9m_6X1Z1U/qrcTechFile )
    if ( ! -e $f ) then
        echo "missing: $f"; exit 1
    endif
end
grep -q "slew_derate_from_library : 0.50" ~/CRN65GP/pd_char/macros_tc.lib
if ( $status != 0 ) then
    echo "macros_tc.lib is the old one (derate): run python3 make_lib.py in ~/CRN65GP/pd_char first"; exit 1
endif

echo "[2/5] macro LEF and .lib (v8)"
mkdir -p ~/CRN65GP/pd_v8
cp -f pd_v8/mac_v8.lef ~/CRN65GP/pd_v8/mac_v8.lef
md5sum ~/CRN65GP/pd_v8/mac_v8.lef
python3 make_lib_v8.py ~/CRN65GP/pd_char ~/CRN65GP/pd_v8
if ( $status != 0 ) then
    echo "make_lib_v8.py failed"; exit 1
endif

echo "[3/5] netlist: dagm_macro -> da_macro"
sed -e 's/\<dagm_macro\>/da_macro/g' ../synth/outputs/cim_chip_core_synth.v > cim_chip_core_v8.v
set nda = `grep -c '\<da_macro\>' cim_chip_core_v8.v`
set nold = `grep -c 'dagm_macro' cim_chip_core_v8.v`
echo "  lines with da_macro: $nda, lines still with dagm_macro: $nold"
if ( $nda == 0 || $nold != 0 ) then
    echo "netlist rename failed"; exit 1
endif

# The course zip's SCRIPTS folder has no gen_flow.tcl (the Makefile calls SCRIPTS/gen_flow.tcl to
# write the FF/ step scripts). Use the foundation-flow SCRIPTS of an earlier working run.
if ( ! -e SCRIPTS/gen_flow.tcl ) then
    foreach d ( ~/ci_work/ci_flow/apr ~/ci_work/ccu_ci_flow/apr ~/ccu_work/ccu_flow/apr )
        if ( -e $d/SCRIPTS/gen_flow.tcl ) then
            echo "copying the foundation-flow SCRIPTS folder from $d"
            rm -rf SCRIPTS ; cp -r $d/SCRIPTS .
            break
        endif
    end
endif
if ( ! -e SCRIPTS/gen_flow.tcl ) then
    echo "no SCRIPTS/gen_flow.tcl here or in the earlier flows: copy the SCRIPTS folder of a working foundation-flow apr run here"; exit 1
endif
set here = `pwd`
cd ..
source setup.csh > /dev/null
cd $here
rm -rf make/* DBS/* RPT/* LOG/* outputs/* FF
mkdir -p LOG RPT DBS outputs make
echo "[4/5] APR started `date` on `hostname`; about 30-60 minutes. Progress: tail -f LOG/make_all.log"
echo "      (floorplan / power checks: RPT/apr_checks.txt; the run stops before placement if one failed)"
make all >& LOG/make_all.log
echo "make finished `date` (exit status $status)"
echo "[5/5] summary"
python3 apr_summary.py
# [v8c] block map for the floorplan picture and the area per block
if ( -e outputs/cim_chip_core.def ) then
    python3 block_map.py outputs/cim_chip_core.def
endif
tar czf /tmp/${USER}_dtop_apr_v8_out.tgz apr_summary.txt FF LOG RPT
echo "results: `ls -l /tmp/${USER}_dtop_apr_v8_out.tgz`"
