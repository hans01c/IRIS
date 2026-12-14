# digital_top_lef.tcl - abstract (LEF) of the finished digital_top, for the cim_core APR
# (cim_core_apr.tcl places it as a hard macro). TO CONFIRM on UG: written for the course Innovus
# (18.x).
#
# Usage, in the apr/ folder of the digital_top flow (scripts/digital_top/install.sh, then make all):
#   innovus -no_gui -files ~/CRN65GP/full_chip/cim_core_apr/digital_top_lef.tcl
# or, in a running Innovus with digital_top loaded:  source ~/CRN65GP/full_chip/cim_core_apr/digital_top_lef.tcl
# Writes outputs/digital_top.lef, prints its size and pins per side, and copies it next to this
# script (~/CRN65GP/full_chip/cim_core_apr/digital_top.lef), where cim_core_apr.tcl looks for it.
# It stops without writing anything if the design in this folder is not digital_top (e.g. the
# Tutorial 4 example). The LEF holds only the block's outline, pins and obstructions (no standard
# cell data); still keep it on UG or in reports/full_chip/local/.
# Everything runs inside procs (prefix dtl): the restored design leaves its own global variables.

set dtlHere [file dirname [file normalize [info script]]]

proc dtlTop {} {
    set top ""
    catch {set top [dbGet top.name]}
    return $top
}

proc dtlLoad {} {
    if {[dtlTop] eq "digital_top"} { return 1 }
    set db ""
    foreach d {DBS/signoff.enc DBS/route.enc DBS/postroute.enc} {
        if {[file exists $d]} { set db $d ; break }
    }
    if {$db eq ""} {
        puts "LEF: digital_top is not loaded and there is no DBS/signoff.enc here ([pwd]); run the APR flow first"
        return 0
    }
    puts "LEF: restoring $db"
    uplevel #0 [list source $db]
    set top [dtlTop]
    if {$top ne "digital_top"} {
        puts "LEF: STOP: the design in [pwd] is '$top', not digital_top. Run this in the apr/ folder of the"
        puts "LEF:       flow where scripts/digital_top/install.sh and make all ran (DESIGN_NAME digital_top)."
        return 0
    }
    return 1
}

proc dtlSummary {out} {
    set f [open $out r]
    set txt [read $f]
    close $f
    if {![regexp {MACRO\s+(\S+)} $txt -> name] || $name ne "digital_top"} {
        puts "LEF: STOP: $out has no MACRO digital_top"
        return 0
    }
    if {![regexp {SIZE\s+([0-9.]+)\s+BY\s+([0-9.]+)} $txt -> w h]} {
        puts "LEF: STOP: no SIZE in $out"
        return 0
    }
    puts "LEF: digital_top $w x $h um"
    # pins per side: first RECT of every PIN, side = the nearest edge of the outline
    array set cnt {L 0 R 0 B 0 T 0}
    set layers {}
    set n 0
    set cur ""
    set got 0
    set lay ""
    foreach line [split $txt \n] {
        if {[regexp {^\s*PIN\s+(\S+)} $line -> cur]} { set got 0 ; set lay "" ; continue }
        if {$cur eq ""} { continue }
        if {[regexp {^\s*END\s+(\S+)} $line -> e] && $e eq $cur} { set cur "" ; continue }
        if {[regexp {^\s*LAYER\s+(\S+)} $line -> lay]} { continue }
        if {$got || ![regexp {RECT\s+(-?[0-9.]+)\s+(-?[0-9.]+)\s+(-?[0-9.]+)\s+(-?[0-9.]+)} $line -> x0 y0 x1 y1]} { continue }
        set got 1
        incr n
        set s "" ; set best ""
        foreach {k v} [list L $x0 R [expr {$w - $x1}] B $y0 T [expr {$h - $y1}]] {
            if {$best eq "" || $v < $best} { set s $k ; set best $v }
        }
        incr cnt($s)
        if {[lsearch $layers $lay] < 0} { lappend layers $lay }
    }
    puts "LEF: $n pins: left $cnt(L), right $cnt(R), bottom $cnt(B), top $cnt(T); layers $layers"
    puts "LEF: expected about 7 on the right (chip pins) and about 315 on the left (memory side)"
    return 1
}

proc dtlRun {} {
    global dtlHere
    if {![dtlLoad]} { return }
    file mkdir outputs
    set out outputs/digital_top.lef
    file delete -force $out
    if {[catch {write_lef_abstract -5.8 -specifyTopLayer 8 $out} err]} {
        puts "LEF: write_lef_abstract with options failed ($err); trying without"
        write_lef_abstract $out
    }
    if {![dtlSummary $out]} { return }
    set dst [file join $dtlHere digital_top.lef]
    file copy -force $out $dst
    puts "LEF: wrote [file normalize $out] and copied it to $dst"
}

dtlRun
