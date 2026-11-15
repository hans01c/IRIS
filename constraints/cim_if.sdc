# ============================================================
# constraints.sdc -- cim_if (CIM interface, block 07, version 2) synthesis
# ECE1388 course flow. All times in ns. Copy to synth/sdc/constraints.sdc.
# Same rules as constraints/ccu.sdc and constraints/ccu_ci.sdc, so the
# stand-alone pair (cim_if + ccu) and the merged block (ccu_ci) can be compared.
# ============================================================

# ------------------------------------------------------------
# 1. CLOCK
# Working point 5 ns (paper DNN-mode clock, 200 MHz); not a chip frequency.
# ------------------------------------------------------------
set PERIOD 5.0
create_clock -name CLK -period $PERIOD [get_ports CLK]
set_clock_uncertainty 0.05 [get_clocks CLK]

# ------------------------------------------------------------
# 2. I/O BUDGET (cim_if is a sub-block, not a chip pin)
# Default: every input arrives at 30% of the period and every output must
# leave 30% before the next edge, as in ccu.sdc.
# ------------------------------------------------------------
set IN_PORTS [remove_from_collection [all_inputs] [get_ports CLK]]
set_input_delay  -max [expr 0.3 * $PERIOD] -clock CLK $IN_PORTS
set_input_delay  -min 0.05                 -clock CLK $IN_PORTS
set_output_delay -max [expr 0.3 * $PERIOD] -clock CLK [all_outputs]
set_output_delay -min 0.0                  -clock CLK [all_outputs]

# The two links to the CCU must fit the CCU's signed-off constraints
# (constraints/ccu.sdc), so one clock period is split between the blocks:
#   CI -> CCU (ci_prod_data, ci_prod_valid): the CCU assumes they arrive at
#     30%, so the CI must deliver them by 30% (output delay = 70%).
#   CCU -> CI (ccu_acc): the CCU only promises them by 70% (its output delay
#     is 30%), so the CI sees them at 70% (input delay = 70%).
# In the merged block ccu_ci these are one real flop-to-flop path instead.
set_output_delay -max [expr 0.7 * $PERIOD] -clock CLK [get_ports {ci_prod_data* ci_prod_valid}]
set_input_delay  -max [expr 0.7 * $PERIOD] -clock CLK [get_ports ccu_acc*]

# RST_N and TEST_SCAN also gate ci_prod_valid / ci_prod_data inside the CI
# (valid outputs are forced low in reset and test). With the split budget
# above, RST_N (arrives at 30%) -> ci_prod_data (must leave by 30%) has no
# time at all. The path is false: whenever RST_N or TEST_SCAN changes, the
# CCU blocks the update by itself (ccu_prod_ready = RST_N & ~TEST_SCAN &
# mac_en & ~acc_clear, and RST_N clears A), so ci_prod_data in that cycle is
# never stored. In ccu_ci this path is internal and meets timing without an
# exception.
set_false_path -from [get_ports {RST_N TEST_SCAN}] -to [get_ports {ci_prod_data* ci_prod_valid}]

# Light, realistic drive and load (same as ccu_ci.sdc: INVD1 taken from the
# library of each analysis corner).
set_driving_cell -lib_cell INVD1 -pin ZN $IN_PORTS
set_load 0.005 [all_outputs]

# ------------------------------------------------------------
# 3. SYNCHRONOUS RESET (team spec)
# RST_N is a normal synchronous input in IN_PORTS; it drives the 160 CI flops
# (version 2 adds SRC_REG).
# ------------------------------------------------------------
