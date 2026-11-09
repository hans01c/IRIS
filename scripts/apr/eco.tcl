# eco.tcl -- post-route ECO for a signed-off block (course APR flow)
# Run from apr/ after make all (DESIGN_NAME from setup.csh):
#     innovus -nowin -init <path>/eco.tcl -log LOG/eco.log
# Same steps as the CCU ECO (eco/ccu_eco_*.tcl), for any block:
#   restore DBS/signoff.enc, make ss / tt / ff active for setup and hold,
#   fix DRV (max_tran, max_cap), hold and setup after route,
#   put the fillers back, ecoRoute, check, and save under new names:
#     DBS/signoff_eco.enc, outputs/<design>_eco_apr.v,
#     outputs/<design>_eco_apr_for_virtuoso.v, outputs/<design>_eco.gds
# The signoff database and the original outputs are not changed.
# Check the result with three_corners.tcl (setenv APR_DB signoff_eco).

set design $env(DESIGN_NAME)
restoreDesign DBS/signoff.enc.dat $design

# Same analysis settings as the flow's postroute / signoff steps
setDesignMode -process 65
setAnalysisMode -analysisType onChipVariation -cppr none
setDelayCalMode -siAware true -engine aae
setExtractRCMode -engine postRoute -effortLevel low -coupled true

if {[lsearch [all_analysis_views] func_tt] < 0} {
    create_analysis_view -name func_tt -constraint_mode func -delay_corner tt
}
set_analysis_view -setup {func_ss func_tt func_ff} -hold {func_ff func_tt func_ss}
extractRC

file mkdir RPT/eco

# Remove fillers so new cells can be placed, then fix DRV, hold and setup.
# Targets: hold 5 ps, setup 80 ps, and hold fixing may not cost setup.
# Why (cim_if ECO runs on 11/08):
#   1. hold target 0     : signoff still -0.001 ns hold (18 paths); optDesign's
#                          own timing and timeDesign -signoff differ by a few ps.
#   2. hold target 20 ps : hold clean, but delay cells on almost every
#                          interface bit (cell area +14 %, wire +30 %) and SS
#                          setup +0.015 -> -0.016 ns on STATE_REG -> ci_prod_data.
#   3. hold target 5 ps, no setup TNS loss : hold clean (+0.003 ns), cell area
#                          +5.8 %, but SS setup -0.001 ns (1 path), the same
#                          few-ps difference on the setup side.
#   4. + setup pass to 5 ps and a last hold pass : no change, SS setup still
#                          -0.001 ns (1 path); the optimizer already sees that
#                          path as met.
#   5. setup target 20 ps: exactly the same result as 4. The optDesign log
#                          shows why: optDesign sees setup WNS +0.052 ns
#                          (default group) before and after every pass, while
#                          signoff sees +0.015 ns before the ECO and -0.001 ns
#                          after it. The gap is 37-53 ps, not a few ps (most
#                          likely the signoff SI analysis, which uses infinite
#                          timing windows), so any target below +0.052 ns does
#                          nothing.
#   6. (this version)    : setup target 80 ps (above the optimizer's +0.052 ns),
#                          hold target stays 5 ps. A setup margin is cheap here
#                          (only a few paths are near critical; reg2reg has
#                          +2.35 ns), a hold margin is expensive (about 300
#                          interface paths are near 0).
deleteFiller -prefix FILL
setDelayCalMode -reset -siMode
setOptMode -holdTargetSlack 0.005 -setupTargetSlack 0.08
setOptMode -fixHoldAllowSetupTnsDegrade false
optDesign -postRoute -drv  -outDir RPT/eco -prefix eco_drv
optDesign -postRoute -hold -outDir RPT/eco -prefix eco_hold
optDesign -postRoute       -outDir RPT/eco -prefix eco_setup
optDesign -postRoute -hold -outDir RPT/eco -prefix eco_hold2

# Put the fillers back (same cells and prefix as the route step), clean up routing
setFillerMode -core "FILL1 FILL2 FILL4 FILL8 FILL16 FILL32 FILL64" -corePrefix FILL
addFiller
ecoRoute

# Physical checks
verifyConnectivity -noAntenna -report RPT/eco/connectivity.rpt
verify_drc -report RPT/eco/drc.rpt
verifyProcessAntenna -reportfile RPT/eco/antenna.rpt

# Save under new names
saveDesign DBS/signoff_eco.enc -compress
saveNetlist outputs/${design}_eco_apr.v -flat -excludeLeafCell
saveNetlist outputs/${design}_eco_apr_for_virtuoso.v -flat -excludeLeafCell -includePowerGround
setStreamOutMode -virtualConnection false
streamOut outputs/${design}_eco.gds -mapFile map_files/streamOut.map \
    -libName tsmcN65 -structureName $design -units 1000 -mode ALL
puts "eco done"
exit
