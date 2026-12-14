// ============================================================================
// macro_models.v -- behavioural models of the three hard macros, for
// simulation only (RTL and post-synthesis runs of tb_chip_core). Same module
// names and ports as rtl/macro_bb.v. 2026-11-18.
//
// Split from the one-cell model mem_arrays_model.v (top_flow v5, which passed
// tb_chip_core 1500 frames / 1652 checks) with the same behaviour:
//   * a write lands when the wordline turns off while the write drivers are
//     on (periph_ctrl turns the WL off at the end of ACCESS and keeps the
//     drivers on through RELEASE; 07 holds m_wdata for the whole command);
//   * PUF (per-row feedback cut): while puf_eval and the WL are on, the row
//     is wiped (X); it resolves to its made-up PUF value only when that row's
//     own ws_fbcut bit falls, so a cut on the wrong row reads X;
//   * read data is X outside the sense window;
//   * each model counts control-order violations in model_errors
//     (tb_chip_core checks the sum is 0): sense without a precharge before
//     it, puf_eval without ws_fbcut on the wordline row, feedback rejoined
//     with the wordline still on.
// One change: dagm_macro has no da_eval pin (the DAMEM and the Group MUX are
// static logic, so the circuit does not use it). Instead of "X outside
// da_eval", every ccu_in bit that changes is X for T_SETTLE ns after the
// change, so a capture right after weight_lines, grp_sel or a DAMEM write
// still shows up as an error. T_SETTLE = 2 ns is far above the measured
// DAMEM + Group MUX delay (worst 155.6 ps, SS 0.9 V 125 C) and below one
// 5 ns clock.
// The "on" flags use === so power-up X does not fake an edge.
// ============================================================================
`timescale 1ns/1ps

// ---------------------------------------------------------------- 09 weight SRAM
module ws_macro (
    input  wire [15:0]  m_wdata,
    input  wire [31:0]  ws_wl,
    input  wire         ws_pre,
    input  wire         ws_sae,
    input  wire         ws_wdrv_en,
    input  wire [31:0]  ws_fbcut,
    input  wire         puf_eval,
    output reg  [15:0]  ws_sensed
);
    integer model_errors;
    integer k;

    function [15:0] puf_pat;              // same made-up PUF value as periph_real.v
        input [4:0] r;
        reg   [31:0] t;
        begin
            t       = (32'd40503 * ({27'd0, r} + 32'd1)) ^ (32'h0000_3F0F >> r[3:0]);
            puf_pat = t[15:0] ^ {t[7:0], t[15:8]};
        end
    endfunction

    function integer idx32;
        input [31:0] v;
        integer j;
        begin
            idx32 = 0;
            for (j = 0; j < 32; j = j + 1) if (v[j]) idx32 = j;
        end
    endfunction

    reg [15:0] ws_mem [0:31];
    integer    ws_row, pf_row;
    reg        ws_wr_on, pf_on, pf_armed, ws_pre_seen;

    initial begin
        for (k = 0; k < 32; k = k + 1) ws_mem[k] = 16'd0;
        ws_row = 0; pf_row = 0; ws_wr_on = 1'b0; pf_on = 1'b0; pf_armed = 1'b0;
        ws_pre_seen = 1'b0; model_errors = 0;
    end

    always @(posedge ws_pre) ws_pre_seen = 1'b1;
    always @(posedge ws_sae) begin
        if (ws_pre_seen !== 1'b1) begin
            model_errors = model_errors + 1;
            $display("FAIL t=%0t ws_macro: sense without a precharge before it", $time);
        end
        ws_pre_seen = 1'b0;
    end
    always @(posedge puf_eval) begin
        #1;
        if (!(((|ws_wl) === 1'b1) && (ws_fbcut === ws_wl))) begin
            model_errors = model_errors + 1;
            $display("FAIL t=%0t ws_macro: puf_eval without ws_fbcut on the wordline row", $time);
        end
    end

    always @(ws_wl) if ((|ws_wl) === 1'b1) ws_row = idx32(ws_wl);
    always @* ws_wr_on = (ws_wdrv_en === 1'b1) && ((|ws_wl) === 1'b1);
    always @* pf_on    = (puf_eval   === 1'b1) && ((|ws_wl) === 1'b1);
    always @(negedge ws_wr_on) ws_mem[ws_row] = m_wdata;
    always @(posedge pf_on) begin ws_mem[ws_row] = 16'hxxxx; pf_row = ws_row; pf_armed = 1'b1; end
    always @(ws_fbcut) begin
        if (pf_armed && ws_fbcut[pf_row] === 1'b0) begin
            if ((|ws_wl) === 1'b1) begin
                model_errors = model_errors + 1;
                $display("FAIL t=%0t ws_macro: feedback rejoined with the wordline still on", $time);
            end
            ws_mem[pf_row] = puf_pat(pf_row);
            pf_armed = 1'b0;
        end
    end

    always @(ws_sae or ws_wl or ws_wr_on or pf_on or pf_armed)
        ws_sensed = (ws_sae && (ws_wl != 32'd0)) ? ws_mem[idx32(ws_wl)] : 16'hxxxx;
endmodule

// ---------------------------------------------------------------- 10 DAMEM + Group MUX
module dagm_macro (
    input  wire [15:0]  m_wdata,
    input  wire [15:0]  da_wwl,
    input  wire         da_wdrv_en,
    input  wire [15:0]  weight_lines,
    input  wire         grp_sel,
    output wire [127:0] ccu_in
);
    parameter real T_SETTLE = 2.0;
    integer model_errors;                 // nothing to count here; kept for the common check
    integer k;

    function integer idx16;
        input [15:0] v;
        integer j;
        begin
            idx16 = 0;
            for (j = 0; j < 16; j = j + 1) if (v[j]) idx16 = j;
        end
    endfunction

    reg [15:0] da_mem [0:15];
    integer    da_row;
    reg        da_wr_on;
    event      da_written;

    initial begin
        for (k = 0; k < 16; k = k + 1) da_mem[k] = 16'd0;
        da_row = 0; da_wr_on = 1'b0; model_errors = 0;
    end

    always @(da_wwl) if ((|da_wwl) === 1'b1) da_row = idx16(da_wwl);
    always @* da_wr_on = (da_wdrv_en === 1'b1) && ((|da_wwl) === 1'b1);
    always @(negedge da_wr_on) begin da_mem[da_row] = m_wdata; -> da_written; end

    // row k gives A AND w (dout[16k + c] = mem[k][c] & weight_lines[k]); the
    // inverting Group MUX picks columns 8g..8g+7: ccu_in[8k + p] = ~dout[16k + 8g + p]
    reg [127:0] gm, gm_d;
    always @(weight_lines or grp_sel or da_written) begin : b_and_mux
        integer kk;
        for (kk = 0; kk < 16; kk = kk + 1)
            gm[8*kk +: 8] = ~((grp_sel ? da_mem[kk][15:8] : da_mem[kk][7:0]) & {8{weight_lines[kk]}});
    end
    always @(gm) gm_d <= #(T_SETTLE) gm;   // transport delay: every change arrives T_SETTLE later

    genvar b;
    generate
        for (b = 0; b < 128; b = b + 1) begin : g_out
            assign ccu_in[b] = (gm[b] === gm_d[b]) ? gm[b] : 1'bx;   // X while the bit settles
        end
    endgenerate
endmodule

// ---------------------------------------------------------------- 12 DOMEM
module dm_macro (
    input  wire [15:0]  m_wdata,
    input  wire [15:0]  dm_wwl,
    input  wire [15:0]  dm_rwl,
    input  wire         dm_pre,
    input  wire         dm_sae,
    input  wire         dm_wdrv_en,
    output reg  [15:0]  dm_sensed
);
    integer model_errors;
    integer k;

    function integer idx16;
        input [15:0] v;
        integer j;
        begin
            idx16 = 0;
            for (j = 0; j < 16; j = j + 1) if (v[j]) idx16 = j;
        end
    endfunction

    reg [15:0] dm_mem [0:15];
    integer    dm_row;
    reg        dm_wr_on, dm_pre_seen;

    initial begin
        for (k = 0; k < 16; k = k + 1) dm_mem[k] = 16'd0;
        dm_row = 0; dm_wr_on = 1'b0; dm_pre_seen = 1'b0; model_errors = 0;
    end

    always @(posedge dm_pre) dm_pre_seen = 1'b1;
    always @(posedge dm_sae) begin
        if (dm_pre_seen !== 1'b1) begin
            model_errors = model_errors + 1;
            $display("FAIL t=%0t dm_macro: sense without a precharge before it", $time);
        end
        dm_pre_seen = 1'b0;
    end

    always @(dm_wwl) if ((|dm_wwl) === 1'b1) dm_row = idx16(dm_wwl);
    always @* dm_wr_on = (dm_wdrv_en === 1'b1) && ((|dm_wwl) === 1'b1);
    always @(negedge dm_wr_on) dm_mem[dm_row] = m_wdata;

    always @(dm_sae or dm_rwl or dm_wr_on)
        dm_sensed = (dm_sae && (dm_rwl != 16'd0)) ? dm_mem[idx16(dm_rwl)] : 16'hxxxx;
endmodule
