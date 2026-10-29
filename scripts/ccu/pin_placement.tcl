# CCU pin placement (2026-10-29). Replaces the course multiplier version.
# Source from the PRE-PLACE plugin after floorplan.tcl.
#
# Sides follow the CIM block diagram (temporary, until the chip floorplan
# fixes where the CCU neighbours are):
#   TOP    : ci_prod_data[127:0] from Group MUX / CI
#   BOTTOM : ccu_acc[31:0] to CI / DOMEM
#   RIGHT  : controller signals, clock, reset and test mode
# Layers follow the course script: M2 on top/bottom edges, M3 on left/right.

set data_pins [lsort -dictionary [get_object_name [get_ports ci_prod_data*]]]
set acc_pins  [lsort -dictionary [get_object_name [get_ports ccu_acc*]]]
set ctrl_pins {CLK RST_N TEST_SCAN ci_prod_valid mac_en acc_clear ccu_first ccu_sub ccu_prod_ready mac_fire}

# 128 data inputs along the top edge (0.5 um spacing -> about 64 um wide)
editPin -side TOP -layer M2 -spreadType CENTER -spacing 0.5 -pin $data_pins -fixedPin 1

# 32 result outputs along the bottom edge
editPin -side BOTTOM -layer M2 -spreadType CENTER -spacing 1 -pin $acc_pins -fixedPin 1

# Controller handshake, clock, reset and test mode along the right edge
editPin -side RIGHT -layer M3 -spreadType CENTER -spacing 2 -pin $ctrl_pins -fixedPin 1

# Legalize pin positions
legalizePin
