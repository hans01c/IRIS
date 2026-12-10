# Digital top (cim_chip_core v6) with tb_chip_core (S1-S11, M1-M4, chip_vec_v2.hex).
#   RTL : every block as RTL, macros = macro_models.v
#   gate: the digital-top netlist ../synth/outputs/cim_chip_core_synth.v
#         (one file, block hierarchy kept), macros = macro_models.v,
#         +define+GATE (S7-S9 left out)
clean:
	rm -rf work_rtl work_gate transcript *.wlf

compile_rtl:
	vlib work_rtl
	vlog -sv -work work_rtl -f sim_rtl.f

sim_rtl:
	vsim -c work_rtl.tb_chip_core -do "run -all; quit -f"

compile_gate:
	vlib work_gate
	vlog -work work_gate +define+GATE -f sim_gate.f

sim_gate:
	vsim -c work_gate.tb_chip_core -do "run -all; quit -f"

.PHONY: clean compile_rtl sim_rtl compile_gate sim_gate
