# ============================================================
# digital_ctrl / blocks 01-06, 13, 14 -- timing constraints (SDC). Units: ns, pF.
# Copy to synth/sdc/constraints.sdc (install.sh does this).
# Same rules as constraints/periph_ctrl.sdc and constraints/cim_if.sdc so the
# results can be compared: one chip clock at 5 ns, 30 % of the period for
# each side of a block boundary until the digital top is put together.
# ============================================================
set CLK_PERIOD 5.0
set IO_DELAY   [expr {0.3 * $CLK_PERIOD}]

# 1. Clock (port CLK in every block of this set)
create_clock -name clk -period $CLK_PERIOD [get_ports CLK]
set_clock_uncertainty -setup 0.10 [get_clocks clk]
set_clock_uncertainty -hold  0.05 [get_clocks clk]

# 2. Inputs (other blocks, pads after their synchronizers, RST_N, TEST_SCAN)
set in_ports [remove_from_collection [all_inputs] [get_ports CLK]]
set_input_delay  -max $IO_DELAY -clock clk $in_ports
set_input_delay  -min 0.05      -clock clk $in_ports
set_driving_cell -lib_cell INVD1 -pin ZN $in_ports

# 3. Outputs
set_output_delay -max $IO_DELAY -clock clk [all_outputs]
set_output_delay -min 0.0       -clock clk [all_outputs]
set_load 0.005 [all_outputs]

# Notes
# * Every block here has combinational paths from inputs to outputs on
#   purpose (valid/ready answered in the same clock, e.g. serial edge 49:
#   req_valid -> route -> csr/controller -> req_ready -> reply). In a block run
#   such a path gets only 5 - 1.5 - 1.5 = 2 ns; if a report shows a violation
#   that starts at an input port and ends at an output port, it is this budget,
#   not a design error. Inside the digital top those paths become internal.
