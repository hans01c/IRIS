# pin_placement.tcl -- [dtop v8] the 7 chip signals on the top edge, over the digital logic (right of
# u_dagm), CLK in the middle, 8 um apart (40 tracks of 0.2 um), M4, on the track grid (x = 0.1 + 0.2 k,
# as in v7). The pad order is not fixed yet; the pins move when the pad ring is drawn.
set sig {RST_N TEST_SCAN CS_N CLK MOSI MISO DONE_IRQ}
set DIE_H [lindex $DIE 3]
set x0 342.1
setPinAssignMode -pinEditInBatch true
set perr 0
set k 0
foreach p $sig {
    set x [format %.1f [expr {$x0 + 8.0 * $k}]]
    if {[catch {editPin -pin $p -assign [list $x $DIE_H] -layer M4 -side TOP -fixedPin 1} e]} {
        chk "WARN editPin -assign $p: $e"; incr perr
    }
    incr k
}
if {$perr > 0} {
    # fallback: start at x0 and spread to the right
    if {[catch {editPin -side TOP -layer M4 -spreadType START -start [list $x0 $DIE_H] -spacing 8 -pin $sig -fixedPin 1} e]} {
        chk "FAIL editPin fallback: $e"
    }
}
setPinAssignMode -pinEditInBatch false
catch {legalizePin}
set unpl 0
foreach t [dbGet top.terms] {
    if {[dbGet $t.pStatus] == "unplaced"} { incr unpl; chk "unplaced pin [dbGet $t.name]" }
    if {[lsearch $sig [dbGet $t.name]] >= 0} { chk "pin [dbGet $t.name] [dbGet $t.pStatus] at [dbGet $t.pt]" }
}
chk "unplaced signal pins: $unpl"
