# ============================================================
# pre_postroute.tcl -- digital_top: Innovus plug-in, copied to apr/PLUG/INNOVUS/
# and enabled in apr/innovus_config.tcl by scripts/digital_top/install.sh.
# Runs just before optDesign in the postroute step.
#
# Why (APR runs of 2026-11-24):
#  * The course config lets hold fixing make setup worse
#    (fix_hold_allow_tns_degradation TRUE): in run 1 Innovus put a 0.29 ns DEL01
#    hold delay cell on the shared end of a setup-critical path. Turned off here,
#    so hold delay goes on the short branch only.
#  * The signoff step extracts the wires with coupling capacitance
#    (setExtractRCMode -coupled true) and times them SI-aware, but the course
#    postroute step extracts without it, so optDesign never saw the crosstalk:
#    in run 3 the worst CS_N -> ASCON path was +57 ps after postroute and -28 ps
#    at signoff. Postroute now extracts the same way as signoff.
#  * Even with the same extraction, signoff's SI analysis (Tempus) is more exact
#    than optDesign's: in run 4 one CS_N -> ASCON path was +65 ps after postroute
#    and -28 ps at signoff, all of it on one net between two weakest cells
#    (XOR3D0 -> XNR3D0, 0.348 -> 0.433 ns). With a +50 ps target optDesign did
#    not touch that path. The +150 ps setup target makes it upsize such cells;
#    +30 ps hold stays.
# ============================================================
setExtractRCMode -engine postRoute -effortLevel low -coupled true
setOptMode -fixHoldAllowSetupTnsDegrade false -setupTargetSlack 0.15 -holdTargetSlack 0.03
