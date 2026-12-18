# ============================================================
# pin_placement.tcl -- digital_top (replaces apr/user_scripts/pin_placement.tcl)
# Copied by scripts/digital_top/install.sh.
#
# Floorplan idea (docs/archive/floorplan, padframe.js): the CIM core (mem_arrays) sits
# on the LEFT of the digital block, the pads with the serial pins on the RIGHT.
# So every memory-side pin is on the LEFT edge, grouped by memory in the order
# below (top to bottom), and the 7 chip pins are on the RIGHT edge.
# -spreadType SIDE spreads each group evenly over its share of the edge, so the
# script works whatever size the floorplan gives the block.
# PROVISIONAL: once the core layout is placed, reorder the LEFT groups so each
# pin faces the macro pin it connects to (agree with Hans / Irene / Alex / Ana).
# ============================================================
proc pins_of {patterns} {
    set out {}
    foreach p $patterns { set out [concat $out [lsort -dictionary [get_object_name [get_ports $p]]]] }
    return $out
}

# memory side, top to bottom: Weight SRAM, DAMEM + Group MUX, DOMEM, write data
set ws_pins  [pins_of {ws_wl* ws_fbcut* ws_pre ws_sae ws_wdrv_en puf_eval ws_sensed*}]
set da_pins  [pins_of {da_wwl* da_wdrv_en da_pre da_eval weight_lines* grp_sel ccu_in*}]
set dm_pins  [pins_of {dm_wwl* dm_rwl* dm_pre dm_sae dm_wdrv_en dm_sensed*}]
set wd_pins  [pins_of {m_wdata*}]
set mem_pins [concat $ws_pins $da_pins $dm_pins $wd_pins]
editPin -side LEFT -layer M3 -spreadType SIDE -pin $mem_pins -fixedPin 1

# chip pins: to the pads
set chip_pins {CLK RST_N TEST_SCAN CS_N MOSI MISO DONE_IRQ}
editPin -side RIGHT -layer M3 -spreadType CENTER -spacing 5 -pin $chip_pins -fixedPin 1

legalizePin
