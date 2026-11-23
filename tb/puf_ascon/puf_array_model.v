// ============================================================================
// puf_array_model.v -- behavioural model of B08 + the weight SRAM in PUF mode
//                      (testbench only)
//
// Serves the "evaluate row r" requests of puf_ctrl. Each cell i of the
// 512-cell array has a 16-bit threshold thr[i]; one evaluation reads the cell
// as 1 when a fresh 16-bit random number is below thr[i] (P(1) = thr/65536).
// The thresholds come from puf_golden.py (cell mismatch m_i and noise sigma:
// P(1) = Phi(m_i / sigma)), one file per chip and noise condition.
// After a request is accepted, the answer comes LAT_MIN .. LAT_MAX cycles
// later (B08 runs write-reset, evaluate and read, paper Fig. 7b) and is held
// until it is accepted.
// Checks: a request must stay valid with the same row until accepted; no
// request while an answer is still pending. Only the first 20 are printed.
// Timing: inputs are sampled at the falling edge, outputs change 1 ns after
// the rising edge, so the same model works with the RTL and the netlist.
// ============================================================================
`timescale 1ns/1ps

module puf_array_model #(
    parameter integer SEED    = 1,
    parameter integer LAT_MIN = 2,
    parameter integer LAT_MAX = 6
)(
    input  wire        CLK,
    input  wire        RST_N,
    input  wire        req_valid,
    input  wire [4:0]  req_row,
    output reg         req_ready,
    output reg         rsp_valid,
    output reg  [15:0] rsp_data,
    input  wire        rsp_ready
);

    reg  [15:0] thr [0:511];
    integer seed, n_eval, errors, wait_cnt, i;
    reg  [4:0]  row_q;
    reg         busy;
    reg         s_req_fire, s_rsp_fire, s_req_valid, s_was_valid, s_rst_n;
    reg  [4:0]  s_row, s_prev_row;

    initial begin
        seed = SEED; n_eval = 0; errors = 0; s_rst_n = 1'b0;
        req_ready = 1'b0; rsp_valid = 1'b0; rsp_data = 16'd0; busy = 1'b0;
        s_was_valid = 1'b0; s_prev_row = 5'd0; wait_cnt = 0;
        for (i = 0; i < 512; i = i + 1) thr[i] = 16'd0;
    end

    task load_cells;                // called by the testbench between power-ups
        input [8*40-1:0] fname;
        begin
            $readmemh(fname, thr);
        end
    endtask

    always @(negedge CLK) begin
        s_rst_n     = (RST_N === 1'b1);
        s_req_valid = (req_valid === 1'b1);
        s_req_fire  = s_req_valid && req_ready;
        s_rsp_fire  = rsp_valid && (rsp_ready === 1'b1);
        s_row       = req_row;
        if (s_was_valid && !s_req_valid && s_rst_n) begin
            if (errors < 20) $display("PFAIL @%0t: puf_req_valid dropped before it was accepted", $time); errors = errors + 1;
        end
        if (s_was_valid && s_req_valid && s_row !== s_prev_row && s_rst_n) begin
            if (errors < 20) $display("PFAIL @%0t: puf_req_row changed while waiting", $time); errors = errors + 1;
        end
        s_was_valid = s_req_valid && !s_req_fire;
        s_prev_row  = s_row;
    end

    always @(posedge CLK) begin
        #1;
        if (!s_rst_n) begin
            busy = 1'b0; rsp_valid = 1'b0; req_ready = 1'b0; s_was_valid = 1'b0;
        end else begin
            if (s_rsp_fire) begin
                rsp_valid = 1'b0;
                busy = 1'b0;
            end
            if (s_req_fire) begin
                if (busy) begin
                    if (errors < 20) $display("PFAIL @%0t: request while an answer is pending", $time); errors = errors + 1;
                end
                row_q = s_row;
                busy = 1'b1;
                wait_cnt = LAT_MIN + (($random(seed) & 32'h7FFFFFFF) % (LAT_MAX - LAT_MIN + 1));
            end else if (busy && !rsp_valid) begin
                wait_cnt = wait_cnt - 1;
                if (wait_cnt <= 0) begin
                    for (i = 0; i < 16; i = i + 1)
                        rsp_data[i] = (($random(seed) & 32'h0000FFFF) < thr[16 * row_q + i]);
                    rsp_valid = 1'b1;
                    n_eval = n_eval + 1;
                end
            end
            req_ready = !busy;
        end
    end

endmodule
