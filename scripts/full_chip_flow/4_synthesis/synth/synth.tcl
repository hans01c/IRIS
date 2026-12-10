# synth.tcl -- digital top (cim_chip_core v6) synthesis, Design Compiler (course flow).
# All 12 digital blocks in one run: digital_ctrl (01-06, 13, 14), cim_if (07),
# periph_ctrl (08), ccu (11), puf_ascon_top (PUF + ASCON), plus the RST_N
# synchronizer and one TIEL at the top. The three hard macros (ws_macro,
# dagm_macro, dm_macro) are black boxes.
#
# Differences from the block scripts (periph_ctrl, ccu, puf_ascon_top, ...):
#   * hierarchy: the five block instances (u_dc u_ci u_pctrl u_ccu u_sec) stay
#     as hierarchy, everything inside each one is flattened. APR can then put
#     a module guide per block (e.g. u_pctrl next to the macros), and the
#     reports give area and timing per block.
#   * compile_ultra -no_autoungroup -no_boundary_optimization: keeps every
#     block port, so no logic is removed or moved across a block boundary
#     (also what a later LEC run expects).
#   * black boxes: rtl/macro_bb.v gives only their ports; dont_touch on the
#     designs, the three instances and the nets on their pins, so DC neither
#     removes them nor buffers or merges those nets (APR does that, with the
#     macro .lib). DC has no timing for the macro pins: paths from periph_ctrl
#     to a macro and from a macro back are unconstrained here (check_timing
#     lists them) and get timed in APR.
#   * synthesis-only setup margin: DC times with zero wire load and an ideal
#     clock, so its slack is optimistic. In the 07 block run, setup went from
#     +0.56 ns (DC) to +0.015 ns (post-route, SS): about 0.55 ns lost to wires,
#     clock tree and SI. So DC compiles with SYN_MARGIN = 0.40 ns more setup
#     uncertainty (0.10 + 0.40 = 0.50 ns, 10 % of the period). After compile
#     the uncertainty goes back to 0.10 ns: the *_real reports and the SDC
#     written for APR use the real constraint, so the margin APR starts
#     with is visible in the *_real reports.
#   * the netlist is written as *_synth_raw.v; the Makefile then removes the
#     three empty macro modules -> *_synth.v, so APR takes the macros from LEF.

# Timing constraints
set SDC_FILE "$env(DESIGN_ROOT)/synth/sdc/constraints.sdc"

# Design and paths
set DESIGN_ROOT $env(DESIGN_ROOT)
set TOP_DESIGN $env(DESIGN_NAME)
set RTL_FLIST "$env(DESIGN_ROOT)/rtl/rtl.f"
set OUTPUT_DIR "$env(DESIGN_ROOT)/synth/outputs"
set REPORT_DIR "$env(DESIGN_ROOT)/synth/reports"

set BLOCKS  {u_dc u_ci u_pctrl u_ccu u_sec}
set MACROS  {u_ws u_dagm u_dm}
set MACRO_DESIGNS {ws_macro dagm_macro dm_macro}

# Standard-cell libraries (WC for setup, BC for hold), same as every block
set LIB_DIR /CMC/kits/tsmc_65nm_libs/tcbn65gplus/TSMCHOME/digital/Front_End/timing_power_noise/NLDM/tcbn65gplus_140b
set search_path [concat $search_path [list . $LIB_DIR]]
set target_library {tcbn65gpluswc.db}
set link_library [concat [list "*"] $target_library]
set_min_library tcbn65gpluswc.db -min_version tcbn65gplusbc.db

# Read and elaborate RTL
analyze -format sverilog -vcs "-f $RTL_FLIST"
elaborate $TOP_DESIGN
current_design $TOP_DESIGN
link
uniquify

# Black boxes: keep them and the nets on their pins untouched
set_dont_touch [get_designs $MACRO_DESIGNS]
set_dont_touch [get_cells $MACROS]
set_dont_touch [get_nets -of_objects [get_pins -of_objects [get_cells $MACROS]]]

# Check RTL and apply operating conditions and timing constraints
set_operating_conditions -max WCCOM -min BCCOM
check_design > $REPORT_DIR/${TOP_DESIGN}_check_design_pre.rpt
source $SDC_FILE
set SYN_MARGIN 0.40
set_clock_uncertainty -setup [expr {0.10 + $SYN_MARGIN}] [get_clocks clk]
check_timing > $REPORT_DIR/${TOP_DESIGN}_check_timing_pre.rpt

# One driver per output port (no assign statements in the netlist)
set_fix_multiple_port_nets -all -buffer_constants

# Synthesize, then flatten inside each block only
compile_ultra -no_autoungroup -no_boundary_optimization
foreach b $BLOCKS {
    set subs [get_cells -quiet -filter "is_hierarchical == true" $b/*]
    if {[sizeof_collection $subs] > 0} { ungroup -flatten $subs }
}

# Reports
check_design > $REPORT_DIR/${TOP_DESIGN}_check_design.rpt
check_timing > $REPORT_DIR/${TOP_DESIGN}_check_timing.rpt
report_qor > $REPORT_DIR/${TOP_DESIGN}_qor.rpt
report_timing -delay_type max -max_paths 20 > $REPORT_DIR/${TOP_DESIGN}_setup.rpt
report_timing -delay_type min -max_paths 20 > $REPORT_DIR/${TOP_DESIGN}_hold.rpt
foreach b $BLOCKS {
    # worst setup path that ends at a register inside each block
    set ends [filter_collection [all_registers -data_pins] "full_name =~ $b/*"]
    if {[sizeof_collection $ends] > 0} {
        report_timing -delay_type max -max_paths 1 -to $ends > $REPORT_DIR/${TOP_DESIGN}_setup_to_${b}.rpt
    }
}
report_area > $REPORT_DIR/${TOP_DESIGN}_area.rpt
report_area -hierarchy > $REPORT_DIR/${TOP_DESIGN}_area_hier.rpt
report_power > $REPORT_DIR/${TOP_DESIGN}_power.rpt
report_constraint -all_violators > $REPORT_DIR/${TOP_DESIGN}_constraints.rpt
report_net_fanout -high_fanout > $REPORT_DIR/${TOP_DESIGN}_high_fanout.rpt
report_reference -hierarchy > $REPORT_DIR/${TOP_DESIGN}_cells.rpt
report_cell [all_registers] > $REPORT_DIR/${TOP_DESIGN}_registers.rpt

# Back to the real constraint (0.10 ns): reports without the synthesis margin
set_clock_uncertainty -setup 0.10 [get_clocks clk]
report_qor > $REPORT_DIR/${TOP_DESIGN}_qor_real.rpt
report_timing -delay_type max -max_paths 20 > $REPORT_DIR/${TOP_DESIGN}_setup_real.rpt

# Export netlist and sdc for APR (the SDC carries the real 0.10 ns uncertainty)
change_names -rules verilog -hierarchy
# Calibre LVS ignores case: rename one of each pair of names that differ only in case
define_name_rules no_case_clash -case_insensitive
change_names -rules no_case_clash -hierarchy
write -hierarchy -format verilog -output $OUTPUT_DIR/${TOP_DESIGN}_synth_raw.v
write -hierarchy -format ddc -output $OUTPUT_DIR/${TOP_DESIGN}.ddc
write_sdc $OUTPUT_DIR/constraints_synth.sdc

exit
