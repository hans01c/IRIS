# ============================================================
# constraints.sdc -- ccu_ci (CIM interface + CCU as one block) synthesis
# ECE1388 course flow. All times in ns. Copy to synth/sdc/constraints.sdc.
# Same budget rules as constraints/ccu.sdc, so the two runs can be compared.
# ============================================================

# ------------------------------------------------------------
# 1. CLOCK
# Working point 5 ns (paper DNN-mode clock, 200 MHz); not a chip frequency.
# ------------------------------------------------------------
set PERIOD 5.0
create_clock -name CLK -period $PERIOD [get_ports CLK]
set_clock_uncertainty 0.05 [get_clocks CLK]

# ------------------------------------------------------------
# 2. I/O BUDGET (ccu_ci is a sub-block, not a chip pin)
# Inputs come from the controller, the AGU, the serial / formatter blocks and
# the periphery (m_rdata from RET_HOLD); outputs go to the controller, the
# periphery and post-processing. Each side gets 30% of the period until the
# neighbouring owners give real numbers.
# ci_prod_data and ccu_acc are no longer ports: the path from the CI capture
# register through the CCU adder tree is now an internal flop-to-flop path,
# so the 30% placeholder that limited the stand-alone CCU is gone.
# ------------------------------------------------------------
set IN_PORTS [remove_from_collection [all_inputs] [get_ports CLK]]
set_input_delay  -max [expr 0.3 * $PERIOD] -clock CLK $IN_PORTS
# min input delay = fastest clock-to-Q of an upstream flop in this library
# (DFKCNQD1, BC, 0.05 ns, from the CCU hold report); block-level assumption.
set_input_delay  -min 0.05                 -clock CLK $IN_PORTS
set_output_delay -max [expr 0.3 * $PERIOD] -clock CLK [all_outputs]
set_output_delay -min 0.0                  -clock CLK [all_outputs]

# Light, realistic drive and load instead of ideal ones. No -library here:
# the tool takes INVD1 from the library of each analysis corner (the CCU
# run used -library tcbn65gpluswc, which pinned it to the WC library).
set_driving_cell -lib_cell INVD1 -pin ZN $IN_PORTS
set_load 0.005 [all_outputs]

# ------------------------------------------------------------
# 3. SYNCHRONOUS RESET (team spec)
# RST_N is a normal synchronous input, in IN_PORTS above. It now drives the
# 32 CCU flops and the 159 CI flops; watch its transition in APR (the CCU
# needed an ECO buffer on RST_N for max_transition at TT / FF).
# ------------------------------------------------------------
