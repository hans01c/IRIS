# sta_corners.tcl - setup and hold of digital_top in EVERY analysis view of the signoff database.
# TO CONFIRM on UG: written for the course Innovus flow (Tutorial 4, 6.2 / 6.8), not yet run.
#
# The flow's signoff already checks setup in its setup view(s) and hold in its hold view(s)
# (reports/digital_top/README.md: setup +0.005 ns, hold +0.029 ns). This script makes every view
# active for both checks, so the corner table has all of them.
#
# Usage, in the APR folder of the digital flow after `make signoff` (Innovus 18 sourced):
#   innovus -no_gui -files <repo>/scripts/full_chip/sta_corners.tcl
# or, in a running Innovus with the design loaded:  source <repo>/scripts/full_chip/sta_corners.tcl
# Output:
#   RPT/sta_corners/<view>_<setup|hold>.rpt   full path reports: they list standard cells with their
#                                             delays (TSMC library data): keep them on UG
#   RPT/sta_corners/summary.txt               view, check, worst slack, violating paths: this is what
#                                             sta_summary.py turns into the table for the repo
if {[llength [info commands all_analysis_views]] == 0 || [catch {all_analysis_views} v] || [llength $v] == 0} {
    if {[file exists DBS/signoff.enc]} {
        source DBS/signoff.enc
    } else {
        puts "STA: no design loaded and no DBS/signoff.enc (run make signoff first)"
        return
    }
}
set views [all_analysis_views]
puts "STA: analysis views: $views"
catch {set_analysis_view -setup $views -hold $views}
file mkdir RPT/sta_corners
set sum [open RPT/sta_corners/summary.txt w]
puts $sum "# view check worst_slack_ns violating_paths reported_paths"
foreach v $views {
    foreach {chk flag} {setup -late hold -early} {
        set rpt RPT/sta_corners/${v}_${chk}.rpt
        if {[catch {report_timing -view $v $flag -max_paths 500 -nworst 1 > $rpt} err]} {
            puts "STA: $v $chk: report_timing failed: $err"
            puts $sum "$v $chk - - -"
            continue
        }
        set worst ""
        set nviol 0
        set npath 0
        set f [open $rpt r]
        while {[gets $f line] >= 0} {
            if {[regexp {Slack( Time)?\s*:?\s*=?\s*(-?[0-9]+\.[0-9]+)} $line -> _ s]} {
                incr npath
                if {$worst eq "" || $s < $worst} { set worst $s }
                if {$s < 0} { incr nviol }
            }
        }
        close $f
        if {$worst eq ""} { set worst - }
        puts $sum "$v $chk $worst $nviol $npath"
        puts "STA: $v $chk worst $worst ns, $nviol of $npath reported paths violate"
    }
}
close $sum
puts "STA: wrote RPT/sta_corners/summary.txt"
