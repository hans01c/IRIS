##################################################################################
#                          POST-POST_ROUTE PLUG-IN
##################################################################################
#
# This plug-in script is called after optDesign -postRoute from the
# run_postroute.tcl script.
#
##################################################################################
# [dtop] v7: a second hold pass on the real routing. In v6 the hold fix inside
# optDesign -postRoute -setup -hold reached +10 ps in its own estimate, but after its ECO route
# the CS_N input paths were at -18 ps in func_ff (and -29 ps in func_ss, which was not a hold view).
# This pass starts from the routed, extracted design with all three hold views active.
catch { puts "\[dtop\] hold views before the second hold pass: [all_analysis_views -type hold]" }
optDesign -postRoute -hold -outDir ./RPT -prefix postroute_hold2
catch { puts "\[dtop\] second hold pass done" }

# [v8c] geometry check after the hold pass; if there are violations, an ECO route that fixes
# them (run 2: one router via on a std-cell M1 blockage in u_sec), then check again.
# Results -> RPT/postroute_geom_fix.txt (shown in apr_summary.txt).
set gfh [open RPT/postroute_geom_fix.txt w]
proc geom_count {f} {
    if {![file exists $f]} { return -1 }
    set fh [open $f]; set t [read $fh]; close $fh
    if {[regexp {Total Violations\s*:\s*(\d+)} $t -> n]} { return $n }
    if {[regexp -nocase {no (DRC|geometry)? ?violations} $t]} { return 0 }
    return -1
}
catch { verifyGeometry -report RPT/postroute_geom_before.rpt }
set g0 [geom_count RPT/postroute_geom_before.rpt]
puts $gfh "geometry violations after the post-route hold pass: $g0"
if {$g0 != 0} {
    if {[catch {ecoRoute -fix_drc} e]} {
        puts $gfh "ecoRoute -fix_drc failed: [string map {\n { }} $e]"
    } else {
        catch { verifyGeometry -report RPT/postroute_geom_after.rpt }
        puts $gfh "after ecoRoute -fix_drc: [geom_count RPT/postroute_geom_after.rpt]"
    }
}
close $gfh
