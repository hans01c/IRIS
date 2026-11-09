# floorplan.tcl -- ccu_ci (CCU + CIM interface merged block) APR
# Copy to apr/user_scripts/floorplan.tcl. Sourced from the PRE-PLACE plugin
# after init_design, before pin_placement.tcl.
#
# Same rule as the CCU and the stand-alone cim_if (so the blocks can be compared):
# core aspect ratio 1.0, utilization 0.70, 6 um core margins. If an edge is
# too short for the pins that pin_placement.tcl puts on it, the die is grown
# until they fit; the block is then pin-limited and its utilization is
# below 0.70.
# The numbers are written to RPT/floorplan_pins.txt (puts output does not
# reach the flow log).

set fp_aspect_ratio 1.0
set fp_utilization  0.70
set fp_margin       6.0
set fp_corner       2.0   ;# free space kept at each end of an edge (um)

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

# Edge length needed on each side = number of pins x spacing
# (same groups and spacings as pin_placement.tcl)
set need_left [expr {[sizeof_collection [get_ports {m_*}]] * $sp_bus}]
set need_right [expr {[sizeof_collection [get_ports {CLK RST_N TEST_SCAN}]] * $sp_clk}]
set need_top [expr {[sizeof_collection [get_ports {job_init invalidate_job ci_req_valid ci_target* ci_op* ci_rsp_ready ci_req_ready ci_idle ci_rsp_valid ci_rsp_error mac_en acc_clear ccu_first ccu_sub ccu_prod_ready mac_fire ws_addr* da_row* dm_addr* g host_w_data* fmt_row_data*}]] * $sp_ctrl}]
set need_bottom [expr {[sizeof_collection [get_ports {raw_data* raw_valid}]] * $sp_ctrl}]
set need_die_w [expr {max($need_top, $need_bottom) + 2 * $fp_corner}]
set need_die_h [expr {max($need_left, $need_right) + 2 * $fp_corner}]

proc fp_die_size {} {
    set b [join [dbGet top.fPlan.box]]
    return [list [expr {[lindex $b 2] - [lindex $b 0]}] [expr {[lindex $b 3] - [lindex $b 1]}]]
}

# 1. Size from cell area
floorPlan -r $fp_aspect_ratio $fp_utilization \
    $fp_margin $fp_margin $fp_margin $fp_margin
lassign [fp_die_size] die_w die_h
set fp_lines [list \
    "design $::env(DESIGN_NAME)" \
    "track pitch $pp_pitch um; spacing: bus $sp_bus, other $sp_ctrl, clock $sp_clk um" \
    "pins need (um): [format {left %.2f, right %.2f, top %.2f, bottom %.2f} $need_left $need_right $need_top $need_bottom]" \
    "die from utilization: [format {%.2f x %.2f} $die_w $die_h] um; die needed for pins: [format {%.2f x %.2f} $need_die_w $need_die_h] um"]

# 2. Grow the die if the pins do not fit
if {$die_w < $need_die_w || $die_h < $need_die_h} {
    set core_w [format %.3f [expr {max($die_w, $need_die_w) - 2 * $fp_margin}]]
    set core_h [format %.3f [expr {max($die_h, $need_die_h) - 2 * $fp_margin}]]
    floorPlan -s $core_w $core_h \
        $fp_margin $fp_margin $fp_margin $fp_margin
    lassign [fp_die_size] die_w die_h
    lappend fp_lines "pin-limited: die grown to [format {%.2f x %.2f} $die_w $die_h] um"
} else {
    lappend fp_lines "logic-limited: die [format {%.2f x %.2f} $die_w $die_h] um"
}

file mkdir RPT
set fp_rpt [open RPT/floorplan_pins.txt w]
foreach l $fp_lines { puts $fp_rpt $l }
close $fp_rpt
