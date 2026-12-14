# floorplan.tcl -- [dtop v8] digital top cim_chip_core with the real macro layouts (stage 3, v8).
# Macros (mac_v8.lef): ws_macro 87.8 x 123.0, dm_macro 117.4 x 91.4, da_macro 119.8 x 291.65 um.
# They use M1-M6 inside (da_macro also has 256 DOUT lines on M7, in 16 row bands); max route
# layer stays M7 (M8 / M9 are left for the chip top, as in v7).
# Layout "C": the CIM macros on the left, the digital logic on the right.
#   left column  u_dm (R180) at the top, u_ws (R180) at the bottom: their pins face right (toward
#                the channel and u_dagm) and toward the gap between them (m_wdata, sensed data);
#                std cells fill the gap and the space right of u_ws
#   middle       u_dagm = da_macro (R0): ccu_in<127:0> on its right edge, facing the digital logic
#   right        digital logic
# Signals from the left column to the digital logic cross u_dagm on M7 between its DOUT bands
# (about 640 free M7 tracks across it; the LEF blocks only the bands, with 0.2 um margin).
# Core 460.0 x 300.6 um (2300 sites x 167 rows of 1.8 um), 8 um ring margin -> die 476.0 x 316.6.
# Results and checks -> RPT/apr_checks.txt (the flow's own log does not show puts).
set APR_CHK [open RPT/apr_checks.txt w]
set APR_FAILS 0
proc chk {msg} {
    global APR_CHK APR_FAILS
    if {[string match "FAIL*" $msg]} { incr APR_FAILS }
    puts $APR_CHK $msg; flush $APR_CHK; puts "APRCHK $msg"
}

set ROW 1.8
proc r3 {v} { return [format %.3f $v] }   ;# coordinates on a clean 1 nm grid
floorPlan -site core -s 460.0 300.6 8.0 8.0 8.0 8.0
set CORE [lindex [dbGet top.fPlan.coreBox] 0]
set DIE  [lindex [dbGet top.fPlan.box] 0]
lassign $CORE cx0 cy0 cx1 cy1
chk "die  $DIE"
chk "core $CORE"

# expected macro sizes (a different LEF would move everything)
foreach {m w h} {u_ws 87.8 123.0 u_dm 117.4 91.4 u_dagm 119.8 291.65} {
    set i [dbGet -e top.insts.name $m -p]
    if {$i == "" || $i == "0x0"} { chk "FAIL $m not found"; continue }
    set c [dbGet $i.cell]
    if {abs([dbGet $c.size_x] - $w) > 0.001 || abs([dbGet $c.size_y] - $h) > 0.001} {
        chk "FAIL $m [dbGet $c.name] size [dbGet $c.size_x] x [dbGet $c.size_y], expected $w x $h"
    } else {
        chk "$m [dbGet $c.name] $w x $h"
    }
}

# macro lower-left corners (x on the 0.2 um site grid, y on a row boundary), 2 um from the core
# edge or from each other's halo
set MAC [list \
    u_dm   [r3 [expr {$cx0 + 2.0}]]   [r3 [expr {$cy0 + 115 * $ROW}]] R180 \
    u_ws   [r3 [expr {$cx0 + 2.0}]]   [r3 [expr {$cy0 + 2 * $ROW}]]   R180 \
    u_dagm [r3 [expr {$cx0 + 135.6}]] [r3 [expr {$cy0 + 3 * $ROW}]]   R0 ]
foreach {m x y o} $MAC {
    if {[catch {placeInstance $m $x $y $o -fixed} e]} { chk "FAIL placeInstance $m: $e" }
}
foreach {m x y o} $MAC {
    set i [dbGet -e top.insts.name $m -p]
    if {$i == "" || $i == "0x0"} { continue }
    set b [lindex [dbGet $i.box] 0]
    chk "$m [dbGet $i.cell.name] box $b status [dbGet $i.pStatus] orient [dbGet $i.orient]"
    if {[lindex $b 0] < $cx0 || [lindex $b 1] < $cy0 || [lindex $b 2] > $cx1 || [lindex $b 3] > $cy1} {
        chk "FAIL $m is outside the core"
    }
}

# 2 um placement halo around every macro; hard blockage in the channel between u_dm and u_dagm
# (u_dm's right-edge pins and u_dagm's left-edge pins share it)
if {[catch {addHaloToBlock 2.0 2.0 2.0 2.0 -allBlock} e]} { chk "FAIL addHaloToBlock: $e" }
set dmb [lindex [dbGet [dbGet top.insts.name u_dm -p].box] 0]
set dab [lindex [dbGet [dbGet top.insts.name u_dagm -p].box] 0]
set CH [list [r3 [expr {[lindex $dmb 2] + 2.0}]] [r3 [expr {[lindex $dmb 1] - 2.0}]] [r3 [expr {[lindex $dab 0] - 2.0}]] $cy1]
if {[catch {createPlaceBlockage -type hard -box $CH -name ch_dm_dagm} e]} { chk "FAIL createPlaceBlockage: $e" }
chk "channel blockage $CH"
# no rows (so no follow-pin rails) under the macros, their halos and the channel
if {[catch {cutRow} e]} { chk "FAIL cutRow: $e" }
set rowarea 0.0
foreach r [dbGet -e top.fPlan.rows] {
    lassign [lindex [dbGet $r.box] 0] a b c d
    set rowarea [expr {$rowarea + ($c - $a) * ($d - $b)}]
}
chk "rows after cutRow: [llength [dbGet -e top.fPlan.rows]], row area [format %.0f $rowarea] um2 (v7 std cells 47444 um2 -> [format %.1f [expr {100.0 * 47444 / max($rowarea, 1.0)}]] %)"
