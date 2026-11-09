# eco_swap.tcl -- replace the cell of one instance after route (targeted LVS fix)
# Run from apr/ (DESIGN_NAME from setup.csh), after eco.tcl:
#     setenv SWAP_INST U597
#     setenv SWAP_CELL OAI31D1
#     innovus -nowin -init eco_swap.tcl -log LOG/eco_swap.log
# Starts from DBS/signoff_eco.enc and saves under new names:
#     DBS/signoff_eco2.enc, outputs/<design>_eco2_apr.v,
#     outputs/<design>_eco2_apr_for_virtuoso.v, outputs/<design>_eco2.gds
# signoff_eco and its outputs are not changed.
#
# Why (cim_if, 11/09): Calibre LVS is INCORRECT (layout has one net more than
# the schematic) at the B input of U597 (OAI31D0, B = RAW_VALID), the same
# instance in the M8 and the M7 routing. ccu_ci uses five OAI31D0 and is LVS
# CORRECT, so the cell type is not the problem; the connection at this one
# instance is. Changing it to another cell changes its pin shapes and the
# router's access to them.

set design $env(DESIGN_NAME)
set inst   $env(SWAP_INST)
set cell   $env(SWAP_CELL)

restoreDesign DBS/signoff_eco.enc.dat $design

# Same analysis settings as the flow's postroute / signoff steps
setDesignMode -process 65
setAnalysisMode -analysisType onChipVariation -cppr none
setDelayCalMode -siAware true -engine aae
setExtractRCMode -engine postRoute -effortLevel low -coupled true
if {[lsearch [all_analysis_views] func_tt] < 0} {
    create_analysis_view -name func_tt -constraint_mode func -delay_corner tt
}
set_analysis_view -setup {func_ss func_tt func_ff} -hold {func_ff func_tt func_ss}

file mkdir RPT/eco2
proc swap_where {i} {
    set p [dbGet -p top.insts.name $i]
    return "[dbGet $p.cell.name] at [dbGet $p.pt] orient [dbGet $p.orient]"
}
set fp [open RPT/eco2/swap.txt w]
puts $fp "before: $inst [swap_where $inst]"

# Swap the cell; fillers out first so the wider cell has room
deleteFiller -prefix FILL
ecoChangeCell -inst $inst -cell $cell
refinePlace -preserveRouting true
puts $fp "after:  $inst [swap_where $inst]"
close $fp

# Fillers back (same cells and prefix as the route step), repair the routing
setFillerMode -core "FILL1 FILL2 FILL4 FILL8 FILL16 FILL32 FILL64" -corePrefix FILL
addFiller
ecoRoute

# Physical checks
verifyConnectivity -noAntenna -report RPT/eco2/connectivity.rpt
verify_drc -report RPT/eco2/drc.rpt

# Save under new names
saveDesign DBS/signoff_eco2.enc -compress
saveNetlist outputs/${design}_eco2_apr.v -flat -excludeLeafCell
saveNetlist outputs/${design}_eco2_apr_for_virtuoso.v -flat -excludeLeafCell -includePowerGround
setStreamOutMode -virtualConnection false
streamOut outputs/${design}_eco2.gds -mapFile map_files/streamOut.map \
    -libName tsmcN65 -structureName $design -units 1000 -mode ALL
exit
