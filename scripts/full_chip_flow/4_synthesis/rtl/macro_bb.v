// ============================================================================
// macro_bb.v -- the three hard macros as black boxes, for synthesis only.
// Each module has only its ports (directions and widths) and no body. DC reads
// them so it knows the pin directions; synth.tcl puts dont_touch on them, and
// after the netlist is written their empty module definitions are removed,
// so the netlist only instantiates ws_macro, dagm_macro and dm_macro, which
// APR then takes from their LEF (shape, pins) and .lib (timing).
// Simulation uses sim/macro_models.v instead (same names and ports).
// ============================================================================

// 09 weight SRAM 32 x 16 with precharge, write drivers, sense amps, CUTB drivers
module ws_macro (
    input  wire [15:0]  m_wdata,
    input  wire [31:0]  ws_wl,
    input  wire         ws_pre,
    input  wire         ws_sae,
    input  wire         ws_wdrv_en,
    input  wire [31:0]  ws_fbcut,
    input  wire         puf_eval,
    output wire [15:0]  ws_sensed
);
endmodule

// 10 DAMEM 16 x 16 with write drivers and weight-line buffers, plus the
// inverting Group MUX 128 x 2:1
module dagm_macro (
    input  wire [15:0]  m_wdata,
    input  wire [15:0]  da_wwl,
    input  wire         da_wdrv_en,
    input  wire [15:0]  weight_lines,
    input  wire         grp_sel,
    output wire [127:0] ccu_in
);
endmodule

// 12 DOMEM 16 x 16 dual-port (port A write, port B read) with its periphery
module dm_macro (
    input  wire [15:0]  m_wdata,
    input  wire [15:0]  dm_wwl,
    input  wire [15:0]  dm_rwl,
    input  wire         dm_pre,
    input  wire         dm_sae,
    input  wire         dm_wdrv_en,
    output wire [15:0]  dm_sensed
);
endmodule
