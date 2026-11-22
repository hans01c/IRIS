#!/bin/sh
# Run every testbench of blocks 01-06, 13, 14 (RTL) plus the system tests, from the repo root.
#   sh scripts/jiawei/sim_all.sh            ModelSim (UG machines, after sourcing the course setup.csh)
#   SIM=iverilog sh scripts/jiawei/sim_all.sh   Icarus Verilog 11+ (any Linux / macOS)
# Prints one PASS / FAIL line per test; full logs go to sim_out/<test>.log.
# The system tests use the team files that are in main: rtl/cim_if.v (07 v2), rtl/ccu.v,
# rtl/periph_ctrl.v, tb/cim_if/periph_stub.v and tb/cim_if/periph_real.v.
SIM=${SIM:-modelsim}
cd "$(dirname "$0")/../.." || exit 1
mkdir -p sim_out
INC="+incdir+tb/common +incdir+sw"
ALL="rtl/serial_if.v rtl/serial_route.v rtl/csr.v rtl/controller.v rtl/agu.v rtl/input_buffer.v rtl/formatter.v rtl/postproc.v rtl/output_buffer.v rtl/digital_ctrl.v rtl/digital_ctrl_plain.v"
TEAM="rtl/ccu.v rtl/cim_if.v rtl/periph_ctrl.v tb/cim_if/periph_stub.v tb/cim_if/periph_real.v tb/system/sec_stub.v"

run() {   # name top defines files...
    name=$1; top=$2; defs=$3; shift 3
    if [ "$SIM" = iverilog ]; then
        idefs=$(echo "$defs" | sed 's/+define+/-D/g')
        iverilog -g2005 -I tb/common -I sw $idefs -s $top -o sim_out/$name.vvp "$@" > sim_out/$name.log 2>&1 &&
        vvp -n sim_out/$name.vvp >> sim_out/$name.log 2>&1
    else
        rm -rf sim_out/work_$name
        vlib sim_out/work_$name > sim_out/$name.log 2>&1
        vlog -work sim_out/work_$name $INC $defs "$@" >> sim_out/$name.log 2>&1 &&
        vsim -c -lib sim_out/work_$name $top -do "run -all; quit -f" >> sim_out/$name.log 2>&1
    fi
    res=$(grep -E "^(# )?(PASS|FAIL)" sim_out/$name.log | tail -1)
    bad=$(grep -c -E "^(# )?(FAIL|PERR|ERROR)" sim_out/$name.log)
    [ -z "$res" ] && res="NO RESULT (see sim_out/$name.log)"
    printf "%-26s %s  [%s error lines]\n" "$name" "$res" "$bad"
}

run serial_if        tb_serial_if      "" rtl/serial_if.v     tb/serial_if/tb_serial_if.v
run serial_route     tb_serial_route   "" rtl/serial_route.v  tb/serial_route/tb_serial_route.v
run csr              tb_csr            "" rtl/csr.v           tb/csr/tb_csr.v
run controller       tb_controller     "" rtl/controller.v    tb/controller/tb_controller.v
run controller_sec   tb_controller_sec "" rtl/controller.v    tb/controller/tb_controller.v
run agu              tb_agu            "" rtl/agu.v           tb/agu/tb_agu.v
run input_buffer     tb_input_buffer   "" rtl/input_buffer.v  tb/input_buffer/tb_input_buffer.v
run formatter        tb_formatter      "" rtl/formatter.v     tb/formatter/tb_formatter.v
run postproc         tb_postproc       "" rtl/postproc.v      tb/postproc/tb_postproc.v
run output_buffer    tb_output_buffer  "" rtl/output_buffer.v tb/output_buffer/tb_output_buffer.v
if [ -f rtl/cim_if.v ] && [ -f rtl/ccu.v ] && [ -f rtl/periph_ctrl.v ] && [ -f tb/cim_if/periph_real.v ]; then
    run system_plain      tb_system     ""                                $ALL $TEAM tb/system/tb_system.v
    run system_sec        tb_system_sec ""                                $ALL $TEAM tb/system/tb_system.v
    run system_plain_08   tb_system     "+define+REAL_PERIPH"             $ALL $TEAM tb/system/tb_system.v
    run system_sec_08     tb_system_sec "+define+REAL_PERIPH"             $ALL $TEAM tb/system/tb_system.v
    run system_plain_08s  tb_system     "+define+REAL_PERIPH +define+SLOW" $ALL $TEAM tb/system/tb_system.v
else
    echo "system tests skipped: teammates' files missing (see docs/jiawei/README.md, section 6)"
fi
