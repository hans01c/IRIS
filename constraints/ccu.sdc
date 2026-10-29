# ============================================================
# constraints.sdc -- CCU stand-alone synthesis (ECE1388 course flow)
# All times in ns. Replaces synth/sdc/constraints.sdc of the course kit.
# ============================================================

# ------------------------------------------------------------
# 1. CLOCK
# The team has no clock target yet. Start from the paper's DNN-mode clock
# (GPCIM JSSC 2025: 200 MHz DNN power point, 245 MHz max) = 5 ns, then try
# 4.08 ns (245 MHz) and Project 3's 1 ns to see where slack turns negative.
# Report the slack for each period; do not claim a chip frequency from this.
# ------------------------------------------------------------
set PERIOD 5.0
create_clock -name CLK -period $PERIOD [get_ports CLK]
set_clock_uncertainty 0.05 [get_clocks CLK]

# ------------------------------------------------------------
# 2. I/O BUDGET (the CCU is a sub-block, not a chip pin)
# ci_prod_data comes from the CI capture register in another block, and
# ccu_acc goes to the CI / DOMEM write path. Give each side 30% of the period
# until the neighbouring owners give real numbers.
# ------------------------------------------------------------
set IN_PORTS [remove_from_collection [all_inputs] [get_ports CLK]]
set_input_delay  -max [expr 0.3 * $PERIOD] -clock CLK $IN_PORTS
# min input delay = the earliest time an input can change after the clock
# edge = clock-to-Q of the flip-flop that drives it in the neighbouring block
# (CI DATA_REG, controller state), in the same library and clock domain.
# We use the fastest BC clock-to-Q seen in this block's own hold report:
# DFKCNQD1 = 0.05 ns (rise and fall, ccu_hold.rpt, EECG 2026-10-29). The real
# path also has logic and wire after the upstream flop, which only add delay.
# If a neighbour block reports a faster clock-to-Q, use that value instead.
# This is a block-level assumption, not a hold sign-off: the upstream cells,
# the reset synchronizer, clock skew and routing are not known yet.
# History: with 0.0, the pure-logic path mac_en/acc_clear/TEST_SCAN ->
# ccu_prod_ready showed a hold violation (-0.02 ns) under that assumption;
# 0.06 came from the old async-reset flop DFCND1. Hold is checked again after
# CTS in Innovus (it reads this value through synth/outputs/constraints_synth.sdc)
# and finally in chip-level timing with the real flop-to-flop paths.
set_input_delay  -min 0.05                 -clock CLK $IN_PORTS
set_output_delay -max [expr 0.3 * $PERIOD] -clock CLK [all_outputs]
set_output_delay -min 0.0                  -clock CLK [all_outputs]

# Light, realistic drive and load instead of ideal ones.
# The library name must match the one inside tcbn65gpluswc.db; if DC reports
# that it cannot find it, run "list_libs" in dc_shell and use the name shown.
set_driving_cell -library tcbn65gpluswc -lib_cell INVD1 -pin ZN $IN_PORTS
set_load 0.005 [all_outputs]

# ------------------------------------------------------------
# 3. SYNCHRONOUS RESET (team spec)
# RST_N is a normal synchronous input, so it is in IN_PORTS above and gets
# the same input delays and driving cell as the other inputs. Paths
# RST_N -> acc_q and RST_N -> ccu_prod_ready / mac_fire are now timed.
# At chip level RST_N should come from one reset synchronizer at the top.
# ------------------------------------------------------------
