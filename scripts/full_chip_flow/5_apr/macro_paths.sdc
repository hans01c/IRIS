# ============================================================
# macro_paths.sdc -- constraints for the pins of the 3 hard macros (APR only; the macros
# are black boxes in synthesis). Read after constraints_synth.sdc. Units: ns.
#
# Timed through the macro .lib (no constraint needed here):
#   ws_sae  -> ws_sensed[15:0]    sense amp, positive unate
#   dm_sae  -> dm_sensed[15:0]
#   weight_lines[k] -> ccu_in[8k+7:8k], grp_sel -> ccu_in[127:0]   DAMEM NAND + Group MUX
#   These are ordinary register-to-register paths: periph_ctrl CTRL_Q / W_HOLD flops ->
#   macro -> W_HOLD / RET_HOLD flops and the CCU.
#   Not in the .lib: the bitline development between the wordline and SAE. periph_ctrl
#   gives it by construction: every phase (PREP, GAP, ACCESS, SENSE, CAPTURE, ...) lasts
#   one full clock, so SAE comes one clock after the read wordline.
#
# Pins with no timing arc inside the macro (wordlines, precharge, write enables, write
# data, feedback cut, PUF evaluate): each drives a custom buffer that starts an analog
# phase, and periph_ctrl changes them only on phase boundaries. They must settle early in
# their phase, so they get the same budget as every block boundary in this chip:
# 30 % of the clock period from the clock edge at the core CLK pin.
# No max delay on ws_sae, dm_sae, weight_lines, grp_sel: a max delay on a pin that has a
# timing arc would cut the paths through the macro.
# ============================================================
set MACRO_IN_BUDGET [expr {0.3 * 5.0}]

set macro_ctrl_pins [get_pins {u_ws/m_wdata* u_ws/ws_wl* u_ws/ws_pre u_ws/ws_wdrv_en u_ws/ws_fbcut* u_ws/puf_eval
                                u_dagm/m_wdata* u_dagm/da_wwl* u_dagm/da_wdrv_en
                                u_dm/m_wdata* u_dm/dm_wwl* u_dm/dm_rwl* u_dm/dm_pre u_dm/dm_wdrv_en}]

# The budget is counted from the CLK pin of the chip core (the clock source), so the launch
# clock-tree insertion delay (about 0.14 ns) is part of it. Both tools use this definition:
# Innovus 18 has no set_max_delay -ignore_clock_latency (TCLCMD-1313: the whole command was
# dropped in APR v3, so these paths were not optimized), and with vars(update_io_latency) false
# Innovus keeps the real insertion delay after CTS, like PrimeTime.
set_max_delay $MACRO_IN_BUDGET -to $macro_ctrl_pins
