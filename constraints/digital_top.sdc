# ============================================================
# digital_top -- timing constraints (SDC) for the whole synthesized part of the chip.
# Units: ns, pF. Copied to synth/sdc/constraints.sdc by scripts/digital_top/install.sh.
#
# Same clock and rules as the block SDCs (constraints/digital_ctrl.sdc,
# periph_ctrl.sdc, cim_if.sdc, ccu.sdc): one chip clock at 5 ns. The paths that
# were block-to-block budgets there are internal flop-to-flop paths here.
# Only the real boundaries are left:
#   * pads: RST_N, TEST_SCAN (asynchronous, 2-FF synchronizers inside),
#     CS_N, MOSI (host changes them on the falling edge), MISO, DONE_IRQ
#     (host samples MISO on the falling edge);
#   * the custom memory macro (mem_arrays): control outputs into its
#     WL / write / precharge / sense / CUTB buffers, and the sense-amp and
#     Group MUX outputs coming back. 30 % of the period on each side, the
#     same placeholder periph_ctrl.sdc uses, until the macro is characterized.
# ============================================================
set CLK_PERIOD 5.0
set HALF       [expr {0.5 * $CLK_PERIOD}]
set IO_DELAY   [expr {0.3 * $CLK_PERIOD}]

# 1. Clock
create_clock -name clk -period $CLK_PERIOD [get_ports CLK]
set_clock_uncertainty -setup 0.10 [get_clocks clk]
set_clock_uncertainty -hold  0.05 [get_clocks clk]

# 2. Asynchronous pad inputs: only the first synchronizer flop sees them.
set_false_path -from [get_ports {RST_N TEST_SCAN}]

# 3. Serial pins. The host drives CS_N / MOSI on the falling edge (half a
#    period before the rising edge that samples them) and samples MISO on the
#    falling edge (half a period after the rising edge that launches it).
#    They change on the falling edge only, so they also stay stable for half a
#    period after the rising edge: min delay = HALF (no hold buffers needed).
set_input_delay  -max $HALF -clock clk [get_ports {CS_N MOSI}]
set_input_delay  -min $HALF -clock clk [get_ports {CS_N MOSI}]
set_output_delay -max $HALF -clock clk [get_ports {MISO DONE_IRQ}]
set_output_delay -min 0.0   -clock clk [get_ports {MISO DONE_IRQ}]
set_load 0.02 [get_ports {MISO DONE_IRQ}]

# 4. Memory macro boundary
set mem_in  [get_ports {ws_sensed* ccu_in* dm_sensed*}]
set mem_out [remove_from_collection [all_outputs] [get_ports {MISO DONE_IRQ}]]
set_input_delay  -max $IO_DELAY -clock clk $mem_in
set_input_delay  -min 0.0       -clock clk $mem_in   ;# conservative: hold is fixed in APR (postcts_hold)
set_output_delay -max $IO_DELAY -clock clk $mem_out
set_output_delay -min 0.0       -clock clk $mem_out
# each control drives one custom buffer input plus wire (placeholder, as periph_ctrl.sdc);
# m_wdata goes to the 48 write drivers (16 per memory), so it gets a larger load
set_load 0.01 $mem_out
set_load 0.05 [get_ports m_wdata*]

# 5. Drive of every non-clock input
set_driving_cell -lib_cell INVD1 -pin ZN [remove_from_collection [all_inputs] [get_ports CLK]]
