##################################################################################
#                           ALWAYS-SOURCE PLUG-IN
##################################################################################
# Sourced at the start of every flow step, after the step has restored its database.
# [dtop] the OCV derates (vars(<corner>,data_cell_late) ... in setup.tcl, written by the flow to
# FF/timingderate.sdc) are applied again in every step, so place, CTS, hold fixing, route and
# signoff all optimize and report with the same derates as PrimeTime-SI.
if {[file exists FF/timingderate.sdc]} { source FF/timingderate.sdc }
# [dtop] v6: hold fixing aims at +10 ps instead of 0, a margin for the PrimeTime-SI / Innovus
# difference (hold differed by up to 11 ps in APR v5 / PT v8)
catch { setOptMode -holdTargetSlack 0.010 }
# [v8c] setup fixing aims at +80 ps: in APR v8 run 2 the post-route estimate (TQuantus medium) was
# +4 ps and the signoff extraction (IQuantus high) -47 ps on the same paths (u_pctrl D0 cells
# driving the long wires to u_dm, and u_ci -> u_ccu), so the optimizer stopped too early
catch { setOptMode -setupTargetSlack 0.080 }
# [dtop] v7: hold fixing only with delay cells and small buffers. In v6 the post-route hold fix
# put a BUFFD4 (FE_PHC71_CS_N) right after the CS_N input port: the port then drove 1 pin instead
# of 11, and the strong buffer gave a sharper input slew to the next gate, so the path became
# 55 ps faster in func_ss (hold worse, not better).
set dtop_hold_cells {}
foreach dtop_c {DEL0 DEL005 DEL01 DEL015 DEL02 DEL1 DEL2 DEL3 DEL4 BUFFD0 BUFFD1 BUFFD2 CKBD0 CKBD1 CKBD2} {
    if {![catch {dbGet -p head.libCells.name $dtop_c} dtop_p] && $dtop_p != "" && $dtop_p != "0x0"} { lappend dtop_hold_cells $dtop_c }
}
if {[llength $dtop_hold_cells] > 0} {
    if {[catch {setOptMode -holdFixingCells $dtop_hold_cells} dtop_e]} {
        puts "\[dtop\] holdFixingCells NOT set: $dtop_e"
    } else {
        puts "\[dtop\] holdFixingCells set: $dtop_hold_cells"
    }
} else {
    puts "\[dtop\] holdFixingCells NOT set: none of the cells found in the libraries"
}
