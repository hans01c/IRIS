// ============================================================================
// sec_stub.v -- stand-ins for the PUF and ASCON blocks. Simulation only.
//
// They exist so that the controller's security states can be tested before
// Alex's puf_ctrl.v and ascon_dec.v are written. They follow the port names
// of the 11/11 proposal, but they are NOT cryptography:
//
//   puf_stub   like the real puf_ctrl (Alex, 2026-11-17): after puf_start it
//              waits until all 64 helper words have arrived, then BOOT_CLOCKS
//              more clocks (the row evaluations through 07), then raises
//              key_valid (or ecc_fail when the testbench sets fail = 1). Both
//              are levels held until RST_N. LOAD_H words are accepted in order
//              0..63 while helper_ready = ~key_valid & ~ecc_fail; out of order
//              -> error. Every committed word is logged (h_log) so the test can
//              prove that an invalid address never reaches the PUF.
//              Enrollment (enroll_mode = 1): never builds a key. Each
//              puf_raw_req evaluates row r once: RAW_CLOCKS later one
//              puf_raw_valid pulse with puf_raw_data = raw_row(r, read#).
//              Every row has a fixed value and two weak bits (r % 16 and
//              (r + 7) % 16) that change from read to read, like noisy cells.
//              puf_raw_ready = 0 while an evaluation runs. If the testbench
//              sets raw_fail = 1, the next raw evaluation ends in ecc_fail
//              (07 returned puf_rsp_error) and no data.
//
//   ascon_stub "decrypts" word n of a batch as  ct ^ ks(n, nonce)  with
//                 ks(n, nonce) = nonce[15:0] ^ nonce[127:112] ^ (n * 16'h1F3D) ^ 16'hA5C3
//              After every 8 accepted ciphertext words it waits DEC_CLOCKS
//              clocks (asc_ct_ready = 0), then offers the 8 plaintext words one
//              at a time on asc_w_data with asc_w_valid, moving on at each
//              asc_w_accept. After word 31 has been taken it waits TAG_CLOCKS
//              clocks and raises asc_done; tag_ok = (asc_tag_in == tag), where
//                 tag = {4{32'h1388_0000 ^ sum}}, sum = sum of the 32 plaintext
//                 words, each multiplied by (word index + 1)
//              asc_done stays high until the next asc_start.
// The testbench uses the same two formulas to make its ciphertext and tag.
// ============================================================================
`timescale 1ns/1ps

module puf_stub #(
    parameter integer BOOT_CLOCKS = 40,
    parameter integer RAW_CLOCKS  = 120
)(
    input  wire        CLK,
    input  wire        RST_N,
    input  wire        fail,            // testbench: 1 = the key cannot be made
    input  wire        puf_start,
    output reg         key_valid,
    output reg         ecc_fail,
    input  wire        helper_valid,
    input  wire [5:0]  helper_addr,
    input  wire [15:0] helper_data,
    output wire        helper_ready,
    output wire        helper_error,
    // enrollment
    input  wire        enroll_mode,
    input  wire        raw_fail,        // testbench: 1 = the next raw evaluation fails
    input  wire        puf_raw_req,
    input  wire [4:0]  puf_raw_row,
    output wire        puf_raw_ready,
    output reg         puf_raw_valid,
    output reg  [15:0] puf_raw_data
);
    // the "silicon": fixed bits per row; two weak bits per row
    function [15:0] raw_base;
        input [4:0] r;
        begin
            raw_base = {r, 3'b101, r[2:0], r[4:0]} ^ 16'hC3A5 ^ ({11'd0, r} * 16'h0457);
        end
    endfunction
    function [15:0] raw_weak;
        input [4:0] r;
        begin
            raw_weak = (16'd1 << r[3:0]) | (16'd1 << ((r + 5'd7) & 5'd15));
        end
    endfunction
    integer raw_cnt, raw_reads;
    reg     raw_busy;
    reg     raw_err;                    // set by a failed raw evaluation; turned into ecc_fail below
    reg [4:0] raw_r;
    assign puf_raw_ready = RST_N & enroll_mode & ~raw_busy & ~ecc_fail;
    initial raw_reads = 0;
    always @(posedge CLK) begin
        if (!RST_N) begin
            raw_busy <= 1'b0; raw_cnt <= 0; puf_raw_valid <= 1'b0; puf_raw_data <= 16'd0; raw_err <= 1'b0;
        end else begin
            puf_raw_valid <= 1'b0;
            if (puf_raw_req) begin
                if (!enroll_mode || raw_busy) $display("ERROR puf_stub %0t: puf_raw_req while not ready", $time);
                raw_busy <= 1'b1; raw_cnt <= RAW_CLOCKS; raw_r <= puf_raw_row;
            end else if (raw_busy) begin
                if (raw_cnt > 0) raw_cnt <= raw_cnt - 1;
                else begin
                    raw_busy <= 1'b0;
                    if (raw_fail) raw_err <= 1'b1;            // 07 error: puf_ctrl -> ecc_fail
                    else begin
                        raw_reads = raw_reads + 1;
                        puf_raw_valid <= 1'b1;
                        // weak bits: a different pattern on every read
                        puf_raw_data  <= raw_base(raw_r) ^ (raw_weak(raw_r) & ({$random} & 16'hFFFF));
                    end
                end
            end
        end
    end

    integer cnt;
    integer n_helper;                   // helper words accepted
    integer n_start;                    // puf_start pulses seen
    reg     running;
    reg [15:0] helper_sum;              // all helper words XORed (for the testbench)
    reg [15:0] h_log [0:63];            // committed helper words, by address

    assign helper_ready = RST_N & ~key_valid & ~ecc_fail & ~enroll_mode;
    assign helper_error = (helper_addr != n_helper[5:0]) || (n_helper >= 64);

    initial begin
        n_start = 0;
        n_helper = 0;
    end

    always @(posedge CLK) begin
        if (!RST_N) begin
            key_valid <= 1'b0; ecc_fail <= 1'b0; running <= 1'b0; cnt <= 0;
            n_helper = 0; helper_sum <= 16'd0;
        end else begin
            if (raw_err) ecc_fail <= 1'b1;
            if (puf_start && !enroll_mode) begin
                n_start = n_start + 1;
                running <= 1'b1; cnt <= BOOT_CLOCKS;
            end else if (running && n_helper == 64) begin
                if (cnt > 0) cnt <= cnt - 1;
                else begin
                    running <= 1'b0;
                    key_valid <= ~fail;
                    ecc_fail  <= fail;
                end
            end
            if (helper_valid && helper_ready && !helper_error) begin
                h_log[helper_addr] <= helper_data;
                n_helper = n_helper + 1;
                helper_sum <= helper_sum ^ helper_data;
            end
        end
    end
endmodule

module ascon_stub #(
    parameter integer DEC_CLOCKS = 12,
    parameter integer TAG_CLOCKS = 20
)(
    input  wire         CLK,
    input  wire         RST_N,
    input  wire         asc_start,
    input  wire         asc_ct_valid,
    input  wire         asc_ct_last,
    input  wire [15:0]  asc_ct_data,    // serial's host_w_data
    input  wire [127:0] asc_nonce,
    input  wire [127:0] asc_tag_in,
    output wire         asc_ct_ready,
    output wire         asc_w_valid,
    output wire [15:0]  asc_w_data,
    input  wire         asc_w_accept,
    output reg          asc_done,
    output reg          tag_ok
);
    reg [15:0] pt [0:31];
    integer    n_ct;                    // ciphertext words taken in this batch
    integer    n_out;                   // plaintext words handed to 07
    integer    wait_cnt;
    integer    st;                      // 0 collect, 1 decrypt, 2 output, 3 tag wait, 4 done
    reg [31:0] sum;
    integer    n_last;                  // asc_ct_last pulses seen (for the testbench)
    integer    n_batch;                 // asc_start pulses seen

    function [15:0] ks;
        input integer      n;
        input [127:0]      nonce;
        begin
            ks = nonce[15:0] ^ nonce[127:112] ^ (n[15:0] * 16'h1F3D) ^ 16'hA5C3;
        end
    endfunction

    // ready while collecting a block, and again after the tag check (a new batch may start)
    assign asc_ct_ready = RST_N & (((st == 0) & (n_ct < 32)) | (st == 4));
    assign asc_w_valid  = RST_N & (st == 2);
    assign asc_w_data   = asc_w_valid ? pt[n_out] : 16'hxxxx;

    initial begin
        n_last = 0;
        n_batch = 0;
    end

    always @(posedge CLK) begin
        if (!RST_N) begin
            n_ct = 0; n_out = 0; st = 0; wait_cnt = 0; sum = 32'd0;
            asc_done <= 1'b0; tag_ok <= 1'b0;
        end else begin
            if (asc_ct_valid && asc_ct_last) n_last = n_last + 1;
            if (asc_start) begin                    // new batch (the first word arrives with it)
                n_batch = n_batch + 1;
                n_ct = 0; n_out = 0; st = 0; sum = 32'd0;
                asc_done <= 1'b0; tag_ok <= 1'b0;
            end
            case (st)
                0: if (asc_ct_valid) begin
                       pt[n_ct] = asc_ct_data ^ ks(n_ct, asc_nonce);
                       sum = sum + pt[n_ct] * (n_ct + 1);
                       n_ct = n_ct + 1;
                       if (n_ct % 8 == 0) begin st = 1; wait_cnt = DEC_CLOCKS; end
                   end
                1: if (wait_cnt > 0) wait_cnt = wait_cnt - 1; else st = 2;
                2: if (asc_w_accept) begin
                       n_out = n_out + 1;
                       if (n_out == 32)          begin st = 3; wait_cnt = TAG_CLOCKS; end
                       else if (n_out % 8 == 0)  st = 0;
                   end
                3: if (wait_cnt > 0) wait_cnt = wait_cnt - 1;
                   else begin
                       st = 4;
                       asc_done <= 1'b1;
                       tag_ok   <= (asc_tag_in === {4{32'h1388_0000 ^ sum}});
                   end
                default: ;
            endcase
        end
    end
endmodule
