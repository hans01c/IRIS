# ============================================================
# cim_chip_core (digital top, v6) -- timing constraints (SDC). Units: ns, pF.
# Same clock and I/O rule as every block run (5 ns clock, 30 % of the period
# for each side of a boundary), so the numbers compare with the block runs.
# The difference: the boundaries between the 12 blocks are now inside this
# design, so those paths are real register-to-register paths with no budget.
# Only the 6 chip pins (through the pads) keep an I/O budget.
# ============================================================
set CLK_PERIOD 5.0
set IO_DELAY   [expr {0.3 * $CLK_PERIOD}]

# 1. Clock (pad CLK)
create_clock -name clk -period $CLK_PERIOD [get_ports CLK]
set_clock_uncertainty -setup 0.10 [get_clocks clk]   ;# synth.tcl adds 0.40 ns for compile only
set_clock_uncertainty -hold  0.05 [get_clocks clk]

# 2. Inputs from the pads: CS_N, MOSI (single-clock serial, the host is timed
#    to CLK); RST_N and TEST_SCAN go to synchronizers (false paths below)
set in_ports [remove_from_collection [all_inputs] [get_ports CLK]]
set_input_delay  -max $IO_DELAY -clock clk $in_ports
set_input_delay  -min 0.05      -clock clk $in_ports
set_driving_cell -lib_cell INVD1 -pin ZN $in_ports

# RST_N only reaches the asynchronous clear of the 2-flop synchronizer
# (rst_sync); its release is re-timed by the synchronizer, so the pad-to-clear
# path is not a timing path.
set_false_path -from [get_ports RST_N]

# TEST_SCAN only reaches the first flop of its 2-flop synchronizer (ts_sync);
# it is asynchronous to CLK by design, so the pad-to-flop path is not timed.
set_false_path -from [get_ports TEST_SCAN]

# 3. Outputs to the pads: MISO, DONE_IRQ
set_output_delay -max $IO_DELAY -clock clk [all_outputs]
set_output_delay -min 0.0       -clock clk [all_outputs]
set_load 0.005 [all_outputs]

# Not constrained here: the pins of the three hard macros (black boxes in
# synthesis). periph_ctrl -> macro and macro -> periph_ctrl paths are timed in
# APR with the macro .lib.
