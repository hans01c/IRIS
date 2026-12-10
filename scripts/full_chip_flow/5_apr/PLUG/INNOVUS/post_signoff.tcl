##################################################################################
#                           POST-SIGNOFF PLUG-IN
##################################################################################
# Called after timeDesign -signoff from run_signoff.tcl.
# [dtop] 1. export (GDS, netlists, geometry / connectivity) as the course flow does
#        2. DEF and SDF for the next steps (PrimeTime, gate-level simulation)
#        3. the same signoff timing in all three corners (the flow itself checks setup in
#           func_ss only; hold in func_ff only before v7, in all three corners from v7)
source ${DESIGN_ROOT}/apr/user_scripts/export_design.tcl
catch { defOut -floorplan -netlist -routing outputs/${DESIGN_NAME}.def }
catch { write_sdf -view func_ss outputs/${DESIGN_NAME}_ss.sdf }
catch { write_sdf -view func_ff outputs/${DESIGN_NAME}_ff.sdf }
catch { report_area > RPT/signoff.area.rpt }
catch { summaryReport -noHtml -outfile RPT/signoff.summaryReport.rpt }

file mkdir RPT/corners
# [dtop] v7: func_tt is already a hold view of the flow (setup.tcl); this only makes it if missing
catch { create_analysis_view -name func_tt -constraint_mode func -delay_corner tt }
set_analysis_view -setup {func_ss func_tt func_ff} -hold {func_ff func_tt func_ss}
# [dtop] v6: the same extraction as the signoff step (v5 used effortLevel low here, i.e. the
# captables x the RC-corner factors, so its corner reports were not the QRC-level ones)
setExtractRCMode -engine postRoute -effortLevel [expr {[info exists vars(signoff_extraction_effort)] ? $vars(signoff_extraction_effort) : "high"}] -coupled true
extractRC
timeDesign -signoff -reportOnly -expandedViews -outDir RPT/corners -prefix corners
timeDesign -signoff -reportOnly -hold -expandedViews -outDir RPT/corners -prefix corners
foreach v {func_ss func_tt func_ff} {
    report_timing -late  -view $v -max_paths 3 > RPT/corners/setup_$v.rpt
    report_timing -early -view $v -max_paths 3 > RPT/corners/hold_$v.rpt
    catch { report_power -view $v -outfile RPT/corners/power_$v.rpt }
    # [dtop] v5: reg-to-reg paths alone, for the PrimeTime correlation per path group (from all
    # registers to all registers: the reg2reg path group does not exist here, TA-201 in v4)
    catch { report_timing -late  -view $v -from [all_registers] -to [all_registers] -max_paths 1 > RPT/corners/setup_reg2reg_$v.rpt }
    catch { report_timing -early -view $v -from [all_registers] -to [all_registers] -max_paths 1 > RPT/corners/hold_reg2reg_$v.rpt }
}
# paths through the macros, slowest corner
foreach {tag pins} {thru_ws u_ws/ws_sensed* thru_dm u_dm/dm_sensed* thru_dagm u_dagm/ccu_in*} {
    report_timing -late -view func_ss -through [get_pins $pins] -max_paths 1 > RPT/corners/${tag}_ss.rpt
}
# [dtop] v4: paths to the macro control pins (the 1.5 ns max delay of macro_paths.sdc), all corners
# (pin list written out here: the SDC variable macro_ctrl_pins does not exist in this Tcl session)
set mc_pins [get_pins {u_ws/ws_wl* u_ws/ws_pre u_ws/ws_wdrv_en u_ws/ws_fbcut* u_ws/puf_eval u_ws/m_wdata* u_dagm/da_wwl* u_dagm/da_wdrv_en u_dagm/m_wdata* u_dm/dm_wwl* u_dm/dm_rwl* u_dm/dm_pre u_dm/dm_wdrv_en u_dm/m_wdata*}]
foreach {v c} {func_ss ss func_tt tt func_ff ff} {
    report_timing -late -view $v -to $mc_pins -max_paths 3 > RPT/corners/to_macro_ctrl_$c.rpt
}
# [dtop] v7: input-to-register hold paths per corner (the CS_N paths that failed in v6), and the
# hold-fix cells left in the design (name and cell type)
foreach v {func_ss func_tt func_ff} {
    catch { report_timing -early -view $v -from [all_inputs] -max_paths 3 > RPT/corners/hold_in2reg_$v.rpt }
}
catch {
    set f [open RPT/corners/hold_cells.rpt w]
    foreach p [dbGet -e -p top.insts.name FE_PHC*] { puts $f "[dbGet $p.name] [dbGet $p.cell.name]" }
    close $f
}
