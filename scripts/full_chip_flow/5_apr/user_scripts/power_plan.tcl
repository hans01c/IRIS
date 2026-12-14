# power_plan.tcl -- [dtop v8] three supply nets (11/19 decision, unchanged):
#   VDD_DIG  every std cell             1.0 V
#   VDD_CIM  the 3 hard macros          1.0 V (separate pad, separate current measurement)
#   VSS      one ground net for all
# v8: the macros are the real layouts. They use M1-M6 inside, so nothing of the chip grid goes over
# them on M5/M6 (v7 did). Their VDD / VSS pins are 1.0 um M6 straps along one edge.
# Layers (M1 H, M2 V, M3 H, M4 V, M5 H, M6 V, M7 H):
#   ring     M7 top/bottom, M6 left/right, VSS / VDD_DIG / VDD_CIM, in the 8 um core margin (as v7)
#   VDD_CIM  M7 stripes right over each macro's M6 VDD / VSS straps (via6 down to the straps):
#            u_dagm (straps at its top) from the left die edge to the right die edge;
#            u_dm / u_ws from the left die edge to the end of their straps; pins at the die edge
#   VDD_DIG  M6 columns over the std-cell areas only (never over a macro), two M7 stripes across
#            the gap between u_ws and u_dm, M1 follow-pin rails
proc pp {name script} {
    if {[catch {uplevel 1 $script} e]} { chk "FAIL $name: [string map {\n { }} $e]" } else { chk "OK   $name" }
}
proc pq {name script} {   ;# a check command: report, but do not stop the flow if it errors
    if {[catch {uplevel 1 $script} e]} { chk "WARN $name: [string map {\n { }} $e]" } else { chk "OK   $name" }
}
set DIE_W [lindex $DIE 2]
set DIE_H [lindex $DIE 3]

clearGlobalNets
globalNetConnect VDD_DIG -type pgpin -pin VDD -instanceBasename *
globalNetConnect VSS     -type pgpin -pin VSS -instanceBasename *
globalNetConnect VDD_DIG -type tiehi -instanceBasename *
globalNetConnect VSS     -type tielo -instanceBasename *
foreach m {u_ws u_dagm u_dm} { globalNetConnect VDD_CIM -type pgpin -pin VDD -inst $m -override }
applyGlobalNets
foreach m {u_ws u_dagm u_dm} {
    set i [dbGet top.insts.name $m -p]
    chk "$m VDD -> [dbGet -e [dbGet $i.pgInstTerms.name VDD -p].net.name], VSS -> [dbGet -e [dbGet $i.pgInstTerms.name VSS -p].net.name]"
}

# 1. core ring (as v7): 0.4 + 3 x 1.6 + 2 x 0.5 = 6.2 um < 8 um margin
setAddRingMode -stacked_via_bottom_layer M1 -stacked_via_top_layer M7
pp ring { addRing -nets {VSS VDD_DIG VDD_CIM} -type core_rings -follow core \
    -layer {top M7 bottom M7 left M6 right M6} -width 1.6 -spacing 0.5 -offset 0.4 }

# 2. VDD_CIM / VSS on M7 over the macro straps.
# Strap rectangles in each macro's own coordinates (mac_v8.lef, PIN VDD / VSS, LAYER M6):
set STRAPS [dict create \
    ws_macro {VDD {0.3 1.8 87.5 2.8}     VSS {0.3 0.4 87.5 1.4}} \
    dm_macro {VDD {0.3 88.6 117.1 89.6}  VSS {0.3 90.0 117.1 91.0}} \
    da_macro {VDD {0.3 288.7 116.18 289.7} VSS {0.3 290.25 119.5 291.25}} ]
proc strap_box {inst lr} {
    # a rectangle in the macro's coordinates -> chip coordinates, for the macro's orientation
    set i [dbGet top.insts.name $inst -p]
    lassign [lindex [dbGet $i.box] 0] bx0 by0 bx1 by1
    set W [expr {$bx1 - $bx0}]; set H [expr {$by1 - $by0}]
    lassign $lr x0 y0 x1 y1
    switch -- [dbGet $i.orient] {
        R0   { set r [list $x0 $y0 $x1 $y1] }
        R180 { set r [list [expr {$W - $x1}] [expr {$H - $y1}] [expr {$W - $x0}] [expr {$H - $y0}]] }
        MX   { set r [list $x0 [expr {$H - $y1}] $x1 [expr {$H - $y0}]] }
        MY   { set r [list [expr {$W - $x1}] $y0 [expr {$W - $x0}] $y1] }
        default { error "orientation [dbGet $i.orient] of $inst not handled" }
    }
    lassign $r a b c d
    return [list [r3 [expr {$bx0 + $a}]] [r3 [expr {$by0 + $b}]] [r3 [expr {$bx0 + $c}]] [r3 [expr {$by0 + $d}]]]
}
# The stripe area is the strap's height + 0.5 um on both sides, first stripe 0.5 um in: the 1.0 um
# stripe then lies on the strap (or, at worst, half on it), so via6 can be placed either way.
setAddStripeMode -stacked_via_bottom_layer M6 -stacked_via_top_layer M7
set SBOX {}
foreach {m xa full} [list u_dagm 0.0 1 u_dm 0.0 0 u_ws 0.0 0] {
    set cell [dbGet [dbGet top.insts.name $m -p].cell.name]
    foreach pn {VDD VSS} {
        set sb [strap_box $m [dict get $STRAPS $cell $pn]]
        dict set SBOX $m $pn $sb
        lassign $sb sx0 sy0 sx1 sy1
        set xb [expr {$full ? $DIE_W : $sx1}]
        set gnet [expr {$pn eq "VDD" ? "VDD_CIM" : "VSS"}]
        set area [list $xa [r3 [expr {$sy0 - 0.5}]] $xb [r3 [expr {$sy1 + 0.5}]]]
        chk "strap $m $pn $sb -> $gnet stripe area $area"
        pp "m7_${m}_$pn" { addStripe -nets $gnet -layer M7 -direction horizontal -width 1.0 -spacing 1.0 \
            -set_to_set_distance 50.0 -area $area -start_offset 0.5 -stop_offset 0.0 \
            -skip_via_on_pin Standardcell -create_pins 1 }
    }
}
# v8b: addStripe makes no via here (run 1: IMPPP-532, the M6 strap and the M7 stripe run in the same
# direction and ViaGen only places vias where layers cross). editPowerVia with -orthogonal_only 0
# places them in the parallel overlap, one strap at a time (-area = the strap).
proc vias_in {net box} {
    lassign $box x0 y0 x1 y1
    set n 0
    foreach v [dbGet -e [dbGet top.nets.name $net -p].sVias] {
        set p [dbGet $v.pt]
        if {[llength $p] == 1} { set p [lindex $p 0] }
        lassign $p x y
        if {$x >= $x0 - 0.01 && $x <= $x1 + 0.01 && $y >= $y0 - 0.01 && $y <= $y1 + 0.01} { incr n }
    }
    return $n
}
foreach m {u_dagm u_dm u_ws} {
    foreach pn {VDD VSS} {
        set gnet [expr {$pn eq "VDD" ? "VDD_CIM" : "VSS"}]
        set sb [dict get $SBOX $m $pn]
        set tries [list \
            [list editPowerVia -add_vias 1 -orthogonal_only 0 -bottom_layer M6 -top_layer M7 -nets $gnet -area $sb] \
            [list editPowerVia -add_vias 1 -orthogonal_only 0 -bottom_layer M6 -top_layer M7 -nets $gnet -area $sb -skip_via_on_pin Standardcell] ]
        set k 0
        foreach cmd $tries {
            incr k
            if {[catch {eval $cmd} e]} { chk "WARN pvia $m $pn try $k: [string map {\n { }} $e]" }
            set n [vias_in $gnet $sb]
            if {$n > 0} { chk "pvia $m $pn try $k: $n vias"; break }
        }
    }
}

# 3. VDD_DIG / VSS columns on M6 over the std-cell areas, every 20 um (as v7):
#      R1 right of u_dagm (the digital logic), full height to the top and bottom edges (pins there)
#      R2 the gap between u_ws and u_dm;  R3 right of u_ws, from the bottom edge up to the gap
#    R3 starts so that its columns line up with the R2 columns (they meet at the gap's lower edge)
set wsb [lindex [dbGet [dbGet top.insts.name u_ws -p].box] 0]
lassign $wsb wx0 wy0 wx1 wy1
lassign $dmb dx0 dy0 dx1 dy1
lassign $dab ax0 ay0 ax1 ay1
set R1 [list [r3 [expr {$ax1 + 2.0}]] 0.0 $cx1 $DIE_H]
set R2 [list $cx0 [r3 [expr {$wy1 + 2.0}]] [r3 [expr {$ax0 - 2.0}]] [r3 [expr {$dy0 - 2.0}]]]
set R3 [list [r3 [expr {$wx1 + 2.0}]] 0.0 [r3 [expr {$ax0 - 2.0}]] [r3 [expr {$wy1 + 2.0}]]]
set off3 [r3 [expr {6.0 + 20.0 * ceil(($wx1 + 2.0 - $cx0 - 6.0) / 20.0) - ($wx1 + 2.0 - $cx0)}]]
chk "VDD_DIG regions R1 $R1 R2 $R2 R3 $R3 (R3 offset $off3)"
setAddStripeMode -stacked_via_bottom_layer M1 -stacked_via_top_layer M7
pp m6_dig_r1 { addStripe -nets {VDD_DIG VSS} -layer M6 -direction vertical -width 1.2 -spacing 1.0 \
    -set_to_set_distance 20.0 -area $R1 -start_offset 4.0 -stop_offset 2.0 -create_pins 1 }
pp m6_dig_r2 { addStripe -nets {VDD_DIG VSS} -layer M6 -direction vertical -width 1.2 -spacing 1.0 \
    -set_to_set_distance 20.0 -area $R2 -start_offset 6.0 -stop_offset 2.0 }
pp m6_dig_r3 { addStripe -nets {VDD_DIG VSS} -layer M6 -direction vertical -width 1.2 -spacing 1.0 \
    -set_to_set_distance 20.0 -area $R3 -start_offset $off3 -stop_offset 2.0 }
# two VDD_DIG / VSS sets on M7 across the gap, from the left ring: the gap's columns reach no ring
set G7 [list 0.0 [r3 [expr {($wy1 + $dy0) / 2.0 - 12.0}]] [r3 [expr {$ax0 - 2.0}]] [r3 [expr {($wy1 + $dy0) / 2.0 + 12.0}]]]
chk "VDD_DIG M7 stripes across the gap: area $G7"
pp m7_dig_gap { addStripe -nets {VDD_DIG VSS} -layer M7 -direction horizontal -width 1.2 -spacing 1.0 \
    -set_to_set_distance 20.0 -area $G7 -start_offset 1.0 -stop_offset 1.0 }

# 4. follow-pin rails for the std cells
# v8c: the rails are not extended past the row ends any more. In run 2 (v7 settings: -corePinTarget
# firstAfterRowEnd -allowLayerChange 1) the rails of the rows right of u_ws went up to M7 at x ~98
# and over u_ws to the left ring; those via stacks shorted the u_ws pin wires (ws_wl, ws_fbcut,
# ws_pre, ws_wdrv_en): 26 of the 27 geometry violations. Every row segment crosses a VDD_DIG / VSS
# M6 column (R1 / R2 / R3), so the rails connect there.
setSrouteMode -viaConnectToShape {ring stripe}
if {[catch {sroute -nets {VDD_DIG VSS} -connect {corePin} -corePinTarget none -allowJogging 0 -allowLayerChange 0} e]} {
    chk "WARN sroute -corePinTarget none: [string map {\n { }} $e]"
    pp sroute_rails { sroute -nets {VDD_DIG VSS} -connect {corePin} -corePinTarget firstAfterRowEnd \
        -allowJogging 0 -allowLayerChange 0 }
} else {
    chk "OK   sroute_rails (corePinTarget none)"
}
# no VDD_DIG wire over a macro; VSS over a macro only on the M7 strap stripes
set mboxes {}
foreach m {u_ws u_dm u_dagm} { lappend mboxes $m [lindex [dbGet [dbGet top.insts.name $m -p].box] 0] }
set nover 0
foreach n {VDD_DIG VSS} {
    foreach w [dbGet -e [dbGet top.nets.name $n -p].sWires] {
        lassign [lindex [dbGet $w.box] 0] a b c d
        foreach {m mb} $mboxes {
            lassign $mb p q r s
            if {$c <= $p + 0.01 || $a >= $r - 0.01 || $d <= $q + 0.01 || $b >= $s - 0.01} { continue }
            set ok 0
            if {$n eq "VSS"} {
                dict for {mm dd} $SBOX { lassign [dict get $dd VSS] x0 y0 x1 y1
                    if {abs($b - $y0) < 0.01 && abs($d - $y1) < 0.01} { set ok 1 } }
            }
            if {!$ok} {
                incr nover
                if {$nover <= 10} { chk "FAIL $n [dbGet $w.layer.name] wire [list $a $b $c $d] over $m" }
            }
        }
    }
}
chk "power wires over macros that should not be there: $nover"

# 5. checks: every macro strap has via6 to its M7 stripe; every power net connected
foreach m {u_dagm u_dm u_ws} {
    foreach pn {VDD VSS} {
        set gnet [expr {$pn eq "VDD" ? "VDD_CIM" : "VSS"}]
        set n [vias_in $gnet [dict get $SBOX $m $pn]]
        if {$n == 0} { chk "FAIL $m $pn strap: no via to the M7 stripe" } else { chk "$m $pn strap: $n vias" }
    }
}
pq pg_connectivity { verifyConnectivity -type special -nets {VDD_DIG VDD_CIM VSS} -noAntenna \
    -error 1000 -warning 100 -report RPT/pg_connectivity.rpt }
pq pg_vias { verifyPowerVia -report RPT/pg_vias.rpt }
foreach f {RPT/pg_connectivity.rpt RPT/pg_vias.rpt} {
    if {![file exists $f]} { continue }
    set fh [open $f]; set n 0
    foreach l [split [read $fh] "\n"] {
        if {[regexp -nocase {viol|problem|open|unconnect|dangling|total} $l] && $n < 12} { chk "  [file tail $f]: [string trim $l]"; incr n }
    }
    close $fh
}
foreach n {VDD_DIG VDD_CIM VSS} {
    chk "$n special wires: [llength [dbGet -e [dbGet top.nets.name $n -p].sWires]], vias: [llength [dbGet -e [dbGet top.nets.name $n -p].sVias]]"
}
# v8b: the VDD_CIM wires one by one (run 1 reported "special routes with opens" for VDD_CIM and VSS)
foreach w [dbGet -e [dbGet top.nets.name VDD_CIM -p].sWires] {
    catch { chk "  VDD_CIM wire [dbGet $w.layer.name] [lindex [dbGet $w.box] 0] [dbGet $w.shape]" }
}
catch { chk "PG pins (pgTerms): [dbGet -e top.pgTerms.name]" }
# stop here if something above failed: placement on a broken floorplan / power plan only wastes time
if {$APR_FAILS > 0 || $unpl > 0} {
    chk "STOP before placement: $APR_FAILS FAIL line(s), $unpl unplaced pin(s)"; close $APR_CHK; exit 97
}
chk "pre-place OK"
