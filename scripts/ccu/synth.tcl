# synth.tcl -- ccu (block 11 CCU, stand-alone, synthesis only) synthesis (ECE1388 course flow,
# Design Compiler). Same steps as the other digital blocks:
#   * the netlist is flattened after compile (ungroup -all -flatten), so the
#     Verilog-In schematic, APR and LVS see one flat block
#   * a cell-type report and a register list

# Timing constraints (change if needed)
set SDC_FILE "$env(DESIGN_ROOT)/synth/sdc/constraints.sdc"

# Design and paths
set DESIGN_ROOT $env(DESIGN_ROOT)
set TOP_DESIGN $env(DESIGN_NAME)
set RTL_FLIST "$env(DESIGN_ROOT)/rtl/rtl.f"
set OUTPUT_DIR "$env(DESIGN_ROOT)/synth/outputs"
set REPORT_DIR "$env(DESIGN_ROOT)/synth/reports"

# Standard-cell libraries (WC for setup, BC for hold)
set LIB_DIR /CMC/kits/tsmc_65nm_libs/tcbn65gplus/TSMCHOME/digital/Front_End/timing_power_noise/NLDM/tcbn65gplus_140b
set search_path [concat $search_path [list . $LIB_DIR]]
set target_library {tcbn65gpluswc.db}
set link_library [concat [list "*"] $target_library]
set_min_library tcbn65gpluswc.db -min_version tcbn65gplusbc.db

# Read and elaborate RTL
analyze -format sverilog -vcs "-f $RTL_FLIST"
elaborate $TOP_DESIGN
link

# Check RTL and apply operating conditions and timing constraints
set_operating_conditions -max WCCOM -min BCCOM
check_design
source $SDC_FILE
check_timing
report_net_fanout -high_fanout > $REPORT_DIR/${TOP_DESIGN}_high_fanout_pre.rpt ;# before mapping

# One driver per output port (no assign statements in the netlist)
set_fix_multiple_port_nets -all -buffer_constants

# Synthesize
compile_ultra
ungroup -all -flatten

# Reports
check_design

report_timing -delay_type max -max_paths 10 > $REPORT_DIR/${TOP_DESIGN}_setup.rpt ;# Setup timing report
report_timing -delay_type min -max_paths 10 > $REPORT_DIR/${TOP_DESIGN}_hold.rpt ;# Hold timing report
report_timing -delay_type min -from [remove_from_collection [all_inputs] [get_ports CLK]] -max_paths 10 > $REPORT_DIR/${TOP_DESIGN}_hold_inputs.rpt ;# Hold paths that start at input ports
report_area > $REPORT_DIR/${TOP_DESIGN}_area.rpt ;# Area report
report_power > $REPORT_DIR/${TOP_DESIGN}_power.rpt ;# Power report
report_constraint -all_violators > $REPORT_DIR/${TOP_DESIGN}_constraints.rpt ;# Violated constraints
report_net_fanout -high_fanout > $REPORT_DIR/${TOP_DESIGN}_high_fanout.rpt ;# after mapping
report_reference > $REPORT_DIR/${TOP_DESIGN}_cells.rpt ;# cell types and counts
report_cell [all_registers] > $REPORT_DIR/${TOP_DESIGN}_registers.rpt ;# every flop and its cell type

# Export netlist and sdc for apr
change_names -rules verilog -hierarchy
write -hierarchy -format verilog -output $OUTPUT_DIR/${TOP_DESIGN}_synth.v
write -hierarchy -format ddc -output $OUTPUT_DIR/${TOP_DESIGN}.ddc
write_sdc $OUTPUT_DIR/constraints_synth.sdc

# Comment out if you do not want the tool to quit automatically
exit
