# three_corners.tcl -- three-corner report for a signed-off block (course APR flow)
# Run from apr/ after make all (DESIGN_NAME from setup.csh):
#     innovus -nowin -init <path>/three_corners.tcl -log LOG/three_corners.log
# Default database: DBS/signoff.enc. For another one (e.g. signoff_eco), first
#     setenv APR_DB signoff_eco
# The database is not changed (no saveDesign). Reports go to RPT/corners_<db>/.
#
# The course flow analyses setup in func_ss only and hold in func_ff only.
# Here the typical view is added and ss / tt / ff are all active for setup,
# hold and DRV (max_tran, max_cap), with the flow's postroute RC settings.

set design $env(DESIGN_NAME)
set db signoff
if {[info exists env(APR_DB)]} { set db $env(APR_DB) }
set out RPT/corners_$db

restoreDesign DBS/$db.enc.dat $design

# Same analysis settings as the flow's postroute / signoff steps
setDesignMode -process 65
setAnalysisMode -analysisType onChipVariation -cppr none
setDelayCalMode -siAware true -engine aae
setExtractRCMode -engine postRoute -effortLevel low -coupled true

if {[lsearch [all_analysis_views] func_tt] < 0} {
    create_analysis_view -name func_tt -constraint_mode func -delay_corner tt
}
set_analysis_view -setup {func_ss func_tt func_ff} -hold {func_ff func_tt func_ss}

# The saved database has no RC data; extract again with the flow settings
extractRC

file mkdir $out

# Summary tables per view: setup + DRV, then hold (gzip files, read with zcat)
timeDesign -signoff -reportOnly -expandedViews -outDir $out -prefix corners
timeDesign -signoff -reportOnly -hold -expandedViews -outDir $out -prefix corners

# Ten worst paths and power per view
foreach v {func_ss func_tt func_ff} {
    report_timing -late  -view $v -max_paths 10 -path_type summary > $out/setup_$v.rpt
    report_timing -early -view $v -max_paths 10 -path_type summary > $out/hold_$v.rpt
    report_power -view $v -outfile $out/power_$v.rpt
}

# Full path for the worst setup path (SS) and the worst hold path (FF)
report_timing -late  -view func_ss -max_paths 1 -path_type full > $out/setup_func_ss_full.rpt
report_timing -early -view func_ff -max_paths 1 -path_type full > $out/hold_func_ff_full.rpt

# Block size, cell area, density, wire length
summaryReport -noHtml -outfile $out/summary.rpt

# One file with the numbers for the comparison table
set fp [open $out/table.txt w]
puts $fp "design $design  database $db"
puts $fp "die box (um) [dbGet top.fPlan.box]"
puts $fp "core box (um) [dbGet top.fPlan.coreBox]"
puts $fp "ports [sizeof_collection [get_ports *]]"
foreach v {func_ss func_tt func_ff} {
    foreach {kind flag} {setup -late hold -early} {
        if {[catch {
            set p [report_timing -collection $flag -view $v -max_paths 1]
            puts $fp [format "%-8s %-5s slack %8s  %s -> %s" $v $kind \
                [get_property $p slack] \
                [get_object_name [get_property $p launching_point]] \
                [get_object_name [get_property $p capturing_point]]]
        } msg]} {
            puts $fp "$v $kind: see $out/${kind}_$v.rpt ($msg)"
        }
    }
}
close $fp
puts "three_corners done: $out"
exit
