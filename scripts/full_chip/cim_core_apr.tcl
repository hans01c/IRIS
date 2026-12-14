# cim_core_apr.tcl - cim_core: digital_top + weight_sram_macro + domem_macro + damem_macro, placed as
# fixed hard macros and connected by Innovus (signal routing only: no standard cells, no timing, no
# power routing). Decided 12/10 (reports/full_chip/README.md, section 3). Run on UG 12/10 with the
# course Innovus 18.1: routed, verifyConnectivity and verify_drc clean.
#
# Folder on UG (full_chip.tar.gz, scripts/full_chip/pack_full_chip.sh):
#   ~/CRN65GP/full_chip/cim_core_apr/   run Innovus here
#     cim_core_apr.tcl               this file
#     cim_core/                      from cim_core_gen.py: the 3 macro LEFs, cim_core_apr.v,
#                                    cim_core_apr_bits.v, cim_core_data.tcl, ...
#     digital_top.lef                from digital_top_lef.tcl (Phase A of the README)
# Usage:
#   cd ~/CRN65GP/full_chip/cim_core_apr && innovus -files cim_core_apr.tcl          (runs ccAll and stays open)
#   or in Innovus: source cim_core_apr.tcl ; ccAll    (or step by step: ccInit ccFloorplan ccRoute
#                                                      ccCheck ccExport)
# Settings (environment variables, before starting Innovus):
#   CC_FLOW     the digital flow folder used for digital_top (default ~/ece1388_digital_flow_tsmcN65):
#               the tech LEF is taken from its apr/setup.tcl, the GDS map from its export script
#   CC_TECHLEF  tech LEF, if the search above finds nothing
#   CC_MAP      GDS layer map for streamOut, if the search finds nothing
#   CC_NETLIST  cim_core_apr_bits.v if init_design does not accept the bus ports of the macros
# Output (out/):
#   cim_core.gds          routing + references to the 4 blocks by cell name (XStream In with a ref
#                         library list resolves them: final_project_lib and the digital_top import)
#   cim_core_place.txt    die box and the placed box of every block (cim_core_post.il reads it)
#   cim_core.def, cim_core_apr_out.v, cim_core.enc, conn.rpt, drc.rpt, cim_core_apr.log (summary)

set ccHere [file dirname [file normalize [info script]]]
set ccDir  [file join $ccHere cim_core]
set ccOut  [file join $ccHere out]

proc ccLog {msg} {
    global ccOut
    puts "CC: $msg"
    file mkdir $ccOut
    set f [open [file join $ccOut cim_core_apr.log] a]
    puts $f $msg
    close $f
}

proc ccSnap {v {g 0.005}} { return [format %.3f [expr {round($v / $g) * $g}]] }

proc ccSnapList {l} {
    set out {}
    foreach v $l { lappend out [ccSnap $v] }
    return $out
}

# ---------------------------------------------------------------- settings
proc ccConfig {} {
    global env ccDir ccHere cc
    set cc(flow) [expr {[info exists env(CC_FLOW)] ? $env(CC_FLOW) : [file join $env(HOME) ece1388_digital_flow_tsmcN65]}]
    # tech LEF: vars(lef_files) of the flow's apr/setup.tcl (first file = technology), else the kit
    set cc(techlef) ""
    if {[info exists env(CC_TECHLEF)]} {
        set cc(techlef) $env(CC_TECHLEF)
    } elseif {[file exists [file join $cc(flow) apr setup.tcl]]} {
        set f [open [file join $cc(flow) apr setup.tcl] r]
        set txt [read $f]
        close $f
        foreach m [regexp -all -inline {[^\s\"\{\}]+\.lef} $txt] {
            if {[file exists $m] && [regexp -nocase {tcbn65gplus.*9lm} [file tail $m]]} { set cc(techlef) $m ; break }
        }
    }
    if {$cc(techlef) eq ""} {
        set g [glob -nocomplain /CMC/kits/tsmc_65nm_libs/tcbn65gplus/TSMCHOME/digital/Back_End/lef/*/lef/tcbn65gplus_9lmT2.lef]
        if {[llength $g]} { set cc(techlef) [lindex [lsort $g] end] }
    }
    # GDS map: the -mapFile of the flow's streamOut, else apr/map_files/*out*.map
    set cc(map) ""
    set cc(units) 2000
    if {[info exists env(CC_MAP)]} {
        set cc(map) $env(CC_MAP)
    } else {
        foreach s [glob -nocomplain [file join $cc(flow) apr *.tcl] [file join $cc(flow) apr user_scripts *.tcl] \
                       [file join $cc(flow) apr scripts *.tcl] [file join $cc(flow) apr PLUG INNOVUS *.tcl]] {
            set f [open $s r]
            set txt [read $f]
            close $f
            if {![regexp {streamOut[^\n]*} $txt line]} { continue }
            if {[regexp -- {-mapFile\s+([^\s\]]+)} $line -> m] && ![string match {*$*} $m]} {
                if {[file pathtype $m] ne "absolute"} { set m [file join $cc(flow) apr $m] }
                if {[file exists $m]} { set cc(map) $m }
            }
            if {[regexp -- {-units\s+(\d+)} $line -> u]} { set cc(units) $u }
            if {$cc(map) ne ""} { break }
        }
        if {$cc(map) eq ""} {
            foreach m [glob -nocomplain [file join $cc(flow) apr map_files *.map]] {
                if {[regexp -nocase {out} [file tail $m]] && ![regexp -nocase {in\.map$} [file tail $m]]} { set cc(map) $m ; break }
            }
        }
    }
    set cc(netlist) [file join $ccDir [expr {[info exists env(CC_NETLIST)] ? $env(CC_NETLIST) : "cim_core_apr.v"}]]
    set cc(dtlef) ""
    foreach p [list [file join $ccHere digital_top.lef] [file join $ccDir digital_top.lef] \
                    [file join $cc(flow) apr outputs digital_top.lef]] {
        if {[file exists $p]} { set cc(dtlef) $p ; break }
    }
    uplevel #0 [list source [file join $ccDir cim_core_data.tcl]]   ;# ccData, ccGap: global
    ccLog "flow     $cc(flow)"
    ccLog "tech LEF [expr {$cc(techlef) eq "" ? "NOT FOUND (set CC_TECHLEF)" : $cc(techlef)}]"
    ccLog "dig LEF  [expr {$cc(dtlef) eq "" ? "NOT FOUND (run digital_top_lef.tcl, copy digital_top.lef here)" : $cc(dtlef)}]"
    ccLog "GDS map  [expr {$cc(map) eq "" ? "NOT FOUND (set CC_MAP)" : $cc(map)}], units $cc(units)"
    ccLog "netlist  $cc(netlist)"
    if {$cc(techlef) eq "" || $cc(dtlef) eq ""} { error "CC: missing input (see above)" }
}

# ---------------------------------------------------------------- init (no MMMC: physical only)
proc ccInit {} {
    global cc ccDir ccData
    ccConfig
    set lefs [list $cc(techlef) $cc(dtlef)]
    foreach m $ccData(macros) { lappend lefs [file join $ccDir [lindex $m 1].lef] }
    set ::init_lef_file $lefs
    set ::init_verilog $cc(netlist)
    set ::init_top_cell cim_core
    set ::init_design_settop 1
    set ::init_pwr_net {}
    set ::init_gnd_net {}
    init_design
    catch {setMaxRouteLayer 8}
    ccLog "init_design done: [llength [dbGet top.insts]] instances, [llength [dbGet top.nets]] nets"
}

# ---------------------------------------------------------------- floorplan and placement
# Same rules as cim_core_gen.py, from the real LEF sizes:
#   left column  weight_sram_macro R0 (top at the core's top) over domem_macro R180 (dm_bot above
#                the bottom); right-aligned to each other
#   next         damem_macro R0, da_top below the core's top, col right of the left column
#   right        digital_top R0 at the core's top right corner, dig right of damem_macro
proc ccSize {cell} {
    set p [dbGet head.libCells.name $cell -p]
    if {$p eq "" || $p eq "0x0"} { error "CC: no LEF cell $cell" }
    return [list [dbGet $p.size_x] [dbGet $p.size_y]]
}

proc ccFloorplan {} {
    global ccData ccGap cc
    foreach m $ccData(macros) {
        lassign $m inst cell orient w h
        lassign [ccSize $cell] lw lh
        if {abs($lw - $w) > 0.01 || abs($lh - $h) > 0.01} {
            ccLog "WARNING: $cell is $lw x $lh in the LEF, $w x $h in cim_core_data.tcl"
        }
        set sz($inst) [list $lw $lh]
        set or($inst) $orient
        set cl($inst) $cell
    }
    set sz(U_DIG) [ccSize digital_top]
    set or(U_DIG) [lindex $ccData(dig) 1]
    lassign $sz(U_WS) wws hws
    lassign $sz(U_DM) wdm hdm
    lassign $sz(U_DA) wda hda
    lassign $sz(U_DIG) wdt hdt
    set H [expr {max($hdt, $hws + $hdm + $ccGap(dm_bot) + $ccGap(mid), $hda + $ccGap(da_top) + $ccGap(da_bot))}]
    set c1 [expr {max($wws, $wdm)}]
    set W [expr {$c1 + $ccGap(col) + $wda + $ccGap(dig) + $wdt}]
    set W [expr {ceil($W / 0.2 - 1e-6) * 0.2}]
    set H [expr {ceil($H / 0.2 - 1e-6) * 0.2}]
    if {[catch {floorPlan -noSnapToGrid -d $W $H 0 0 0 0}]} { floorPlan -d $W $H 0 0 0 0 }
    catch {deleteRow -all}
    set b [dbGet top.fPlan.box]
    if {[llength $b] == 1} { set b [lindex $b 0] }
    lassign $b x0 y0 x1 y1
    set cc(die) [list $x0 $y0 $x1 $y1]
    set W [expr {$x1 - $x0}]
    set H [expr {$y1 - $y0}]
    ccLog "die $x0 $y0 $x1 $y1 ($W x $H um)"
    set pos(U_WS)  [list [expr {$c1 - $wws}] [expr {$H - $hws}]]
    set pos(U_DM)  [list [expr {$c1 - $wdm}] $ccGap(dm_bot)]
    set pos(U_DA)  [list [expr {$c1 + $ccGap(col)}] [expr {$H - $ccGap(da_top) - $hda}]]
    set pos(U_DIG) [list [expr {$W - $wdt}] [expr {$H - $hdt}]]
    foreach inst {U_WS U_DM U_DA U_DIG} {
        lassign $pos($inst) x y
        set x [ccSnap [expr {$x0 + $x}]]
        set y [ccSnap [expr {$y0 + $y}]]
        placeInstance $inst $x $y $or($inst) -fixed
        set cc(pos,$inst) [list $x $y {*}$sz($inst)]
        ccLog "placed $inst at ($x, $y) $or($inst), [lindex $sz($inst) 0] x [lindex $sz($inst) 1]"
    }
    ccBlockages
}

# LEF-frame box (0-based) -> core coordinates for an instance placed with ccFloorplan
proc ccXf {inst orient a0 b0 a1 b1} {
    global cc
    lassign $cc(pos,$inst) x y w h
    switch -- $orient {
        R0   { return [list [expr {$x + $a0}] [expr {$y + $b0}] [expr {$x + $a1}] [expr {$y + $b1}]] }
        R180 { return [list [expr {$x + $w - $a1}] [expr {$y + $h - $b1}] [expr {$x + $w - $a0}] [expr {$y + $h - $b0}]] }
        MX   { return [list [expr {$x + $a0}] [expr {$y + $h - $b1}] [expr {$x + $a1}] [expr {$y + $h - $b0}]] }
        MY   { return [list [expr {$x + $w - $a1}] [expr {$y + $b0}] [expr {$x + $w - $a0}] [expr {$y + $b1}]] }
        default { error "CC: orientation $orient not handled" }
    }
}

proc ccBlk {name box layers} {
    set box [ccSnapList $box]
    if {[catch {createRouteBlk -name $name -box $box -layer $layers} e]} {
        if {[catch {createRouteBlk -name $name -box {*}$box -layer $layers} e2]} {
            ccLog "WARNING: createRouteBlk $name failed: $e / $e2"
            return
        }
    }
}

# Route blockages:
#  - each memory macro's VDD / VSS: from the pin to the core edge, pg wider on each side, on the
#    pin's layer (cim_core_post.il ccPower() draws the supply wire there after the import);
#  - over digital_top on M1-M8, 1 um short of its left and right edges (its pins are there): nothing
#    is routed over it, whatever OBS write_lef_abstract wrote.
# No ring along the core edge (run 1, 12/10: it covered digital_top's end pins, e.g. m_wdata[15] at
# 0.15 um below the top, and made shorts). chip_gen.py lands only on pins Innovus already keeps the
# space to (digital_top's labels inside its OBS, the macro supply pins in their lanes).
proc ccBlockages {} {
    global ccData ccGap cc
    lassign $cc(die) X0 Y0 X1 Y1
    set all {M1 M2 M3 M4 M5 M6 M7 M8}
    set k 0
    foreach p $ccData(pg) {
        lassign $p inst net lay a0 b0 a1 b1
        set or [lindex [lsearch -inline -index 0 $ccData(macros) $inst] 2]
        lassign [ccXf $inst $or $a0 $b0 $a1 $b1] r0 r1 r2 r3
        lassign $cc(pos,$inst) x y w h
        set side ""
        foreach {s dist} [list L [expr {$r0 - $x}] R [expr {$x + $w - $r2}] B [expr {$r1 - $y}] T [expr {$y + $h - $r3}]] {
            if {$side eq "" || $dist < $best} { set side $s ; set best $dist }
        }
        set m $ccGap(pg)
        # pin included (it is never routed: PG), so the slot in the macro OBS stays empty too
        switch -- $side {
            T { set box [list [expr {$r0 - $m}] $r1 [expr {$r2 + $m}] $Y1] ; set gap [expr {$Y1 - $r3}] }
            B { set box [list [expr {$r0 - $m}] $Y0 [expr {$r2 + $m}] $r3] ; set gap [expr {$r1 - $Y0}] }
            L { set box [list $X0 [expr {$r1 - $m}] $r2 [expr {$r3 + $m}]] ; set gap [expr {$r0 - $X0}] }
            R { set box [list $r0 [expr {$r1 - $m}] $X1 [expr {$r3 + $m}]] ; set gap [expr {$X1 - $r2}] }
        }
        if {$gap < 0.01} {
            ccLog "$net of $inst ($lay, side $side): pin on the core edge, no blockage needed"
            continue
        }
        ccBlk cc_pg[incr k] $box $lay
        ccLog "$net of $inst ($lay, side $side): blockage [ccSnapList $box]"
    }
    lassign $cc(pos,U_DIG) x y w h
    ccBlk cc_dig [list [expr {$x + 1.0}] $y [expr {$x + $w - 1.0}] [expr {$y + $h}]] $all
    ccLog "blockages: $k supply corridors, over digital_top"
}

# ---------------------------------------------------------------- routing
proc ccRoute {} {
    # (Innovus 18.1 has no setDesignMode -topRoutingLayer: IMPTCM-48 in run 1)
    catch {setNanoRouteMode -routeTopRoutingLayer 8 -routeBottomRoutingLayer 2}
    catch {setNanoRouteMode -routeWithTimingDriven false -routeWithSiDriven false}
    catch {setNanoRouteMode -drouteFixAntenna true}
    routeDesign -globalDetail
    ccLog "routeDesign done"
}

# ---------------------------------------------------------------- checks
proc ccCheck {} {
    global ccOut
    file mkdir $ccOut
    catch {verifyConnectivity -type regular -error 10000 -warning 1000 -report [file join $ccOut conn.rpt]}
    if {[catch {verify_drc -limit 10000 -report [file join $ccOut drc.rpt]}]} {
        catch {verifyGeometry -error 10000 -report [file join $ccOut drc.rpt]}
    }
    foreach r {conn.rpt drc.rpt} {
        set p [file join $ccOut $r]
        if {![file exists $p]} { ccLog "$r: not written" ; continue }
        set f [open $p r]
        set lines [split [string trim [read $f]] \n]
        close $f
        # every violation: its description line and its Bounds line (first 40)
        set n 0
        set prev ""
        foreach line $lines {
            if {[regexp {Bounds\s*:} $line] && [incr n] <= 40} {
                ccLog "$r: [string trim $prev] [string trim $line]"
            }
            if {[string trim $line] ne ""} { set prev $line }
        }
        ccLog "$r: [join [lrange $lines end-2 end] { | }]"
    }
}

# ---------------------------------------------------------------- export
proc ccExport {} {
    global cc ccOut
    file mkdir $ccOut
    if {$cc(map) eq ""} {
        ccLog "WARNING: no GDS map (CC_MAP): out/cim_core.gds not written"
    } else {
        streamOut [file join $ccOut cim_core.gds] -mapFile $cc(map) -libName DesignLib -units $cc(units) -mode ALL
        ccLog "wrote out/cim_core.gds (map $cc(map))"
    }
    catch {defOut -floorplan -netlist -routing [file join $ccOut cim_core.def]}
    catch {saveNetlist [file join $ccOut cim_core_apr_out.v]}
    catch {saveDesign [file join $ccOut cim_core.enc]}
    set f [open [file join $ccOut cim_core_place.txt] w]
    set b [dbGet top.fPlan.box]
    if {[llength $b] == 1} { set b [lindex $b 0] }
    puts $f "DIE [join $b]"
    foreach i [dbGet top.insts] {
        set ib [dbGet $i.box]
        if {[llength $ib] == 1} { set ib [lindex $ib 0] }
        puts $f "INST [dbGet $i.name] [dbGet $i.cell.name] [dbGet $i.orient] [join $ib]"
    }
    close $f
    ccLog "wrote out/cim_core_place.txt, cim_core.def, cim_core_apr_out.v, cim_core.enc"
}

proc ccAll {} {
    global ccOut
    file delete -force [file join $ccOut cim_core_apr.log]
    ccInit
    ccFloorplan
    ccRoute
    ccCheck
    ccExport
    ccLog "done: copy out/cim_core.gds and out/cim_core_place.txt as the README says"
}

if {![info exists ccNoRun]} { ccAll }
