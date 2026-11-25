# ============================================================
# pre_cts.tcl -- digital_top: Innovus plug-in, copied to apr/PLUG/INNOVUS/ and
# enabled in apr/innovus_config.tcl by scripts/digital_top/install.sh.
# Runs just before clock-tree synthesis (ccopt_design).
#
# Why (second APR run, 2026-11-24): the course CTS script sets
# -ccopt_modify_clock_latency true, so after CTS Innovus puts a negative source
# latency on CLK (about -0.075 ns for hold, -0.149 ns for setup) to keep the I/O
# timing as it was with an ideal clock. After routing, the reports applied it to
# the launching flop but not to the capturing flop, even when both sit on the
# same clock buffers:
#   * flop-to-flop hold looked 75 ps worse than it is: 2,023 false hold
#     violations, 3,086 hold delay cells, density 72 % -> 86 %, and two of those
#     delay cells landed on the setup-critical CS_N paths (signoff -45 ps);
#   * flop-to-flop setup looked about 149 ps better than it is (reg2reg WNS
#     +0.009 ns after CTS, +0.138 ns after routing with nothing changed).
# Without the latency change, launch and capture are timed the same way, and the
# I/O constraints see the real clock-tree delay (inputs gain it for setup,
# outputs lose it; the output paths have more than 1 ns of margin).
# ============================================================
set_ccopt_mode -ccopt_modify_clock_latency false
