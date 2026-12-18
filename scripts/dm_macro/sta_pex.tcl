# sta_pex.tcl -- run by sta_pex.csh in Innovus (no GUI). TO CONFIRM on UG.
# Environment: STA_DB (DBS/signoff.enc or DBS/pex.enc), STA_OUT (report folder),
# STA_EXPECT (v8 or pex: which macro libraries must be loaded).
set db  $env(STA_DB)
set out $env(STA_OUT)
set exp $env(STA_EXPECT)
source $db

# 1. which macro libraries are loaded (merge renames the library to cim_macros_<c>_pex)
set libs {}
catch {set libs [get_object_name [get_libs]]}
puts "STA_PEX: libraries loaded: $libs"
set npex [llength [lsearch -all -glob $libs *_pex]]
if {$exp eq "pex" && $npex == 0} {
    puts "STA_PEX ERROR: no *_pex macro library is loaded; the database still uses the old .lib"
    exit 1
}
if {$exp eq "v8" && $npex > 0} {
    puts "STA_PEX ERROR: a *_pex library is loaded in the base run"
    exit 1
}

# 2. the same extraction and signoff timing as post_signoff.tcl, every view for setup and hold
set views [all_analysis_views]
catch {set_analysis_view -setup $views -hold $views}
setExtractRCMode -engine postRoute -effortLevel high -coupled true
extractRC
file mkdir $out
timeDesign -signoff -reportOnly -expandedViews -outDir $out -prefix sta
timeDesign -signoff -reportOnly -hold -expandedViews -outDir $out -prefix sta

# 3. worst slack per view: all paths, and the paths into / out of each macro
proc worst {rpt} {
    set w ""
    set n 0
    set f [open $rpt r]
    while {[gets $f line] >= 0} {
        if {[regexp {Slack( Time)?\s*:?\s*=?\s*(-?[0-9]+\.[0-9]+)} $line -> _ s]} {
            if {$w eq "" || $s < $w} { set w $s }
            if {$s < 0} { incr n }
        }
    }
    close $f
    if {$w eq ""} { set w - }
    return [list $w $n]
}
set scopes [list all {}]
foreach m {u_ws u_dagm u_dm} {
    set ins {}
    set outs {}
    catch {set ins  [get_pins -of_objects [get_cells $m] -filter "direction == in"]}
    catch {set outs [get_pins -of_objects [get_cells $m] -filter "direction == out"]}
    if {[sizeof_collection $ins] > 0}  { lappend scopes "into_$m"  [list -to $ins] }
    if {[sizeof_collection $outs] > 0} { lappend scopes "out_of_$m" [list -through $outs] }
}
set sum [open $out/summary.txt w]
puts $sum "# sta_pex.tcl, database $db, macro libraries: $exp"
puts $sum "# view check scope worst_slack_ns violating_paths(of 50)"
foreach v $views {
    foreach {chk flag} {setup -late hold -early} {
        foreach {scope opts} $scopes {
            set rpt $out/${v}_${chk}_${scope}.rpt
            if {[catch {eval report_timing -view $v $flag -max_paths 50 -nworst 1 $opts > $rpt} err]} {
                puts $sum "$v $chk $scope failed"
                continue
            }
            lassign [worst $rpt] w n
            puts $sum "$v $chk $scope $w $n"
        }
    }
}
close $sum
puts "STA_PEX: wrote $out/summary.txt"
exit
