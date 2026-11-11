# ============================================================
# B08 periph_ctrl timing constraints (SDC). Units: ns, pF.
# ============================================================
# One chip clock (CLK) at 5 ns, the same target as the CCU.
# I/O budget: 30% of the period on each side of the block, the same placeholder the
# CIM interface uses until the top-level paths are known. Revisit once cim_if and the
# custom periphery are placed.

set CLK_PERIOD 5.0
set IO_DELAY   [expr {0.3 * $CLK_PERIOD}]

# 1. Clock
create_clock -name clk -period $CLK_PERIOD [get_ports CLK]
set_clock_uncertainty -setup 0.10 [get_clocks clk]
set_clock_uncertainty -hold  0.05 [get_clocks clk]

# 2. Inputs: CI handshake/command, sense data, Group MUX words, RST_N, TEST_SCAN
set in_ports [remove_from_collection [all_inputs] [get_ports CLK]]
set_input_delay  -max $IO_DELAY -clock clk $in_ports
set_input_delay  -min 0.0       -clock clk $in_ports
set_input_transition 0.05 $in_ports

# 3. Outputs: CI response, wordlines and enables into the custom periphery
#    (the custom WL / write / sense drivers buffer them; 10 fF is a placeholder load)
set_output_delay -max $IO_DELAY -clock clk [all_outputs]
set_output_delay -min 0.0       -clock clk [all_outputs]
set_load 0.01 [all_outputs]
