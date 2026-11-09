# pin_placement.tcl -- cim_if (CIM interface, block 07) stand-alone APR
# Copy to apr/user_scripts/pin_placement.tcl. Sourced from the PRE-PLACE
# plugin after floorplan.tcl.
#
# Sides follow the chip floorplan (cim_if sits directly above the CCU, the
# VDD_CIM region is on the left):
#   LEFT   : m_* to / from block 08 (periph_ctrl)                   160 pins
#   BOTTOM : ci_prod_data, ci_prod_valid, ccu_acc to / from the CCU 161 pins
#   TOP    : controller, AGU, Fmt and host signals                   58 pins
#   RIGHT  : raw_data, raw_valid to post-processing; clock, reset,
#            test mode                                               36 pins
# Layers follow the course script: M2 on the top and bottom edges, M3 on the
# left and right edges.
# Results are added to RPT/floorplan_pins.txt. The run stops here (exit 97)
# if a port is left unplaced, instead of failing later in routing.

# Pin spacing is a whole number of routing tracks. editPin rounds any other
# value up: in the first cim_if run 0.5 um became 0.6 um on the M2 / M3
# track grid, so 21 of the 160 left-edge pins did not fit.
#   wide buses     : 2 tracks
#   other signals  : 1 um (rounded up to whole tracks)
#   clock / reset  : 2 um (rounded up to whole tracks)
proc pp_track_pitch {} {
    set p 0.2
    catch {
        set p2 [dbGet [dbGet -p head.layers.name M2].pitchX]
        set p3 [dbGet [dbGet -p head.layers.name M3].pitchY]
        set p  [expr {max($p2, $p3)}]
    }
    return $p
}
proc pp_snap {s p} { return [expr {ceil($s / $p - 1e-6) * $p}] }
set pp_pitch [pp_track_pitch]
set sp_bus   [pp_snap [expr {2 * $pp_pitch}] $pp_pitch]
set sp_ctrl  [pp_snap 1.0 $pp_pitch]
set sp_clk   [pp_snap 2.0 $pp_pitch]

set left_pins   [lsort -dictionary [get_object_name [get_ports m_*]]]
set bottom_pins [concat \
    [lsort -dictionary [get_object_name [get_ports ci_prod_data*]]] \
    ci_prod_valid \
    [lsort -dictionary [get_object_name [get_ports ccu_acc*]]]]
set top_pins    [lsort -dictionary [get_object_name [get_ports {job_init invalidate_job ci_req_valid ci_target* ci_op* ci_rsp_ready ci_req_ready ci_idle ci_rsp_valid ci_rsp_error ws_addr* da_row* dm_addr* g host_w_data* fmt_row_data*}]]]
set right_pins  [concat {CLK RST_N TEST_SCAN} \
    [lsort -dictionary [get_object_name [get_ports raw_data*]]] \
    raw_valid]

# All four sides in one batch (as editPin recommends); an error on one side
# is recorded and does not skip the others.
set pin_errors {}
setPinAssignMode -pinEditInBatch true
foreach {side layer sp pins} [list \
    LEFT   M3 $sp_bus  $left_pins \
    BOTTOM M2 $sp_bus  $bottom_pins \
    TOP    M2 $sp_ctrl $top_pins \
    RIGHT  M3 $sp_ctrl $right_pins] {
    if {[catch {editPin -side $side -layer $layer -spreadType CENTER \
                  -spacing $sp -pin $pins -fixedPin 1} msg]} {
        lappend pin_errors "$side: $msg"
    }
}
setPinAssignMode -pinEditInBatch false
legalizePin

# ci_req_ready and ci_idle are the same signal. Synthesis puts a buffer
# between the two output ports so each port has its own net (Verilog-In and
# LVS need this). In the first cim_if run the place step's deleteBufferTree
# removed it; the two ports then shared one net and routing stopped
# (NRDB-631). The buffer is marked dont-touch here.
proc pp_link_insts {a b} {
    set ia {}
    set ib {}
    catch { set ia [dbGet -e [dbGet -p top.nets.name $a].instTerms.inst.name] }
    catch { set ib [dbGet -e [dbGet -p top.nets.name $b].instTerms.inst.name] }
    set both {}
    foreach i $ia { if {[lsearch -exact $ib $i] >= 0} { lappend both $i } }
    return $both
}
set keep_insts [pp_link_insts ci_req_ready ci_idle]
set keep_lines {}
foreach i $keep_insts {
    set how {}
    if {![catch {dbSet [dbGet -p top.insts.name $i].dontTouch true}]} { lappend how dbSet }
    if {![catch {set_dont_touch [get_cells $i] true}]} { lappend how set_dont_touch }
    set now {?}
    catch { set now [dbGet [dbGet -p top.insts.name $i].dontTouch] }
    lappend keep_lines "kept $i ([dbGet [dbGet -p top.insts.name $i].cell.name]) between ci_req_ready and ci_idle: set by $how, dontTouch = $now"
}
if {[llength $keep_insts] == 0} {
    lappend keep_lines "WARNING: no buffer found between ci_req_ready and ci_idle"
}

# Check: every port placed exactly once (415 for cim_if)
set n_ports    [sizeof_collection [get_ports *]]
set n_listed   [expr {[llength $left_pins] + [llength $right_pins] + [llength $top_pins] + [llength $bottom_pins]}]
set n_unplaced [llength [lsearch -all -exact [dbGet top.terms.pStatus] unplaced]]
set fp_rpt [open RPT/floorplan_pins.txt a]
puts $fp_rpt "pins: left [llength $left_pins], right [llength $right_pins], top [llength $top_pins], bottom [llength $bottom_pins]; listed $n_listed of $n_ports ports"
puts $fp_rpt "unplaced ports after legalizePin: $n_unplaced"
foreach e $pin_errors { puts $fp_rpt "editPin error: $e" }
foreach l $keep_lines { puts $fp_rpt $l }
close $fp_rpt

if {$n_unplaced > 0 || $n_listed != $n_ports || [llength $pin_errors] > 0} {
    puts "pin_placement.tcl: pins not all placed, see RPT/floorplan_pins.txt"
    exit 97
}
