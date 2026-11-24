# ============================================================
# floorplan.tcl -- digital_top (replaces apr/user_scripts/floorplan.tcl)
# Course defaults (Tutorial 4 section 6.4) except the aspect ratio: a tall block
# (height = 2 x width) gives a long LEFT edge for the ~315 memory-side pins and
# matches the floorplan draft (digital column to the right of the CIM core).
# Change fp_aspect_ratio once the core height is known.
# ============================================================
set fp_aspect_ratio 2.0
set fp_utilization  0.70
set fp_margin       6.0

floorPlan -r $fp_aspect_ratio $fp_utilization \
    $fp_margin $fp_margin $fp_margin $fp_margin
