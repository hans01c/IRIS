# ============================================================
# pre_postcts_hold.tcl -- digital_top: Innovus plug-in, copied to apr/PLUG/INNOVUS/ and
# enabled in apr/innovus_config.tcl by scripts/digital_top/install.sh.
# Runs just before optDesign in the postcts_hold step.
#
# Why (first APR run, 2026-11-24): signoff had 5 setup violations (-55 ps, all
# from the CS_N pad) and 80 hold violations (-11 ps).
#  * The course config lets hold fixing make setup worse
#    (fix_hold_allow_tns_degradation TRUE): Innovus put a 0.29 ns DEL01 hold
#    delay cell on the shared end of a setup-critical path. Turned off here, so
#    hold delay goes on the short branch only.
#  * optDesign -postRoute aims at 0 ps, but the signoff timing (coupled RC) came
#    out ~30 ps worse for setup and ~5 ps worse for hold. The target slacks
#    below leave that margin.
# ============================================================
setOptMode -fixHoldAllowSetupTnsDegrade false -setupTargetSlack 0.05 -holdTargetSlack 0.03
