###################################################################################
#                             POST-PLACE PLUG-IN
###################################################################################
# Called after place_opt_design from run_place.tcl.
# [dtop] checks after placement -> RPT/apr_checks.txt (opened by user_scripts/floorplan.tcl)
checkPlace RPT/checkPlace.rpt
foreach {m} {u_ws u_dagm u_dm} {
    set i [dbGet top.insts.name $m -p]
    chk "after place: $m box [lindex [dbGet $i.box] 0] status [dbGet $i.pStatus]"
}
set nunpl [llength [dbGet -e top.insts.pStatus unplaced]]
chk "after place: unplaced instances $nunpl, std cells [llength [dbGet -e top.insts.cell.subClass core]]"
if {[file exists RPT/checkPlace.rpt]} {
    set fh [open RPT/checkPlace.rpt]
    foreach l [split [read $fh] "\n"] {
        if {[regexp -nocase {density|overlap|violation|unplaced|placed} $l]} { chk "  checkPlace: [string trim $l]" }
    }
    close $fh
}
close $APR_CHK
if {$nunpl > 0} { exit 98 }
