// ============================================================================
// group_mux.v -- behavioural model of the Group MUX (DAMEM edge), simulation only
// Owner : Ana
//
// The real block is the transistor-level schematic group_mux in
// AL_1388_final_project: 128 inverting 2:1 muxes (grp_mux_bit) plus the
// grp_sel buffer (grp_sel_drv). This model gives the same function for
// system-level simulation:
//     ccu_in[8k+p] = ~dout[ grp_sel ? 16k+8+p : 16k+p ]   (k = 0..15, p = 0..7)
// The DAMEM cell gives AND, so the outputs are 16 NAND bytes; the CCU applies
// the matching correction once.
// ============================================================================
`timescale 1ns/1ps

module group_mux (
    input  wire [255:0] dout,       // DAMEM outputs, dout[16k+8g+p] = A[g][k][p] & W[k]
    input  wire         grp_sel,    // 0 = group 0 (A0), 1 = group 1 (A1)
    output wire [127:0] ccu_in      // 16 NAND bytes, byte k = ccu_in[8k+7:8k]
);
    genvar k;
    generate
        for (k = 0; k < 16; k = k + 1) begin : g_row
            assign ccu_in[8*k +: 8] = ~(grp_sel ? dout[16*k + 8 +: 8] : dout[16*k +: 8]);
        end
    endgenerate
endmodule
