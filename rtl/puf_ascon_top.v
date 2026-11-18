// ============================================================================
// puf_ascon_top.v -- PUF + ASCON block top: the block's ports to the rest of
// the chip, ECE1388 65-nm secure CIM chip
// Block : PUF + ASCON, top level (ports to 07 and to the controller)
//
// puf_ascon (puf_ctrl + ascon_dec) talks in 128-bit blocks; its neighbours
// talk in 16-bit words. This top does the width conversion and the
// sequencing, so the controller only sees words:
//   * Byte order (11/17, matches 02 / sw/cim_regs.vh): the host side is a
//     big-endian byte string. asc_nonce[127:120] = N0 ... asc_nonce[7:0] = N15
//     (same for the tag), and a 16-bit word (LOAD_W DATA[15:0], asc_w_data)
//     is {earlier byte, later byte}. The core uses the SP 800-232
//     little-endian loading (byte k = bits [8k+7:8k]), so this top reverses
//     the 16 bytes of the nonce and the tag and swaps the two bytes of every
//     ciphertext and plaintext word. Wiring only, no gates.
//   * LOAD_W: serial's DATA[15:0] (host_w_data) is one ciphertext word; the
//     controller pulses ct_step on the edge it accepts LOAD_W. Word i of a
//     block = bytes 2i, 2i+1 of the block, so it goes to core bits
//     [16i+15:16i] as {DATA[7:0], DATA[15:8]}.
//   * Every 8 words make one ciphertext block for the core. The 4th block of
//     a batch is the last one (64 B of weights = 32 words).
//   * Every plaintext block is split into 8 words, word i = bytes 2i, 2i+1
//     = {asc_pt[16i+7:16i], asc_pt[16i+15:16i+8]};
//     asc_w_valid / asc_w_data go to the controller and 07, asc_w_accept
//     moves to the next word. The next ciphertext block goes to the core
//     only after all 8 words of the previous one were taken (the core keeps
//     asc_pt until the next block).
//   * asc_restart (LOAD_W address 0) starts the core with the nonce from 02,
//     sends one 16-byte AD block (AD_CONST) and drops anything left of the
//     previous batch.
//   * asc_in_ready: 1 while the block can take a ciphertext word, and also
//     once a batch is finished (4 blocks), because then the only legal
//     LOAD_W is a restart word (address 0). So a controller that waits for
//     asc_in_ready before every LOAD_W can still start the next batch.
//   * LOAD_H: helper word host_h_addr = 0..63 goes to puf_ctrl in order
//     (M_0, W_0, M_1, ...). Ready when puf_ctrl takes a helper word; error
//     when the address is not the next one or the key is already made.
//   * PUF_EVAL errors from 07 (puf_rsp_error): the PUF stops (ecc_fail) and
//     sends no more requests; the controller goes to FAULT.
//   * puf_kdf tells the controller the KDF has started (KEY_RECON).
//   * Enrollment (11/18, v4 controller): enroll_mode comes from the
//     controller (TEST_SCAN strap during reset, fixed until the next reset).
//     With enroll_mode = 1 this block never builds a key: puf_start is
//     blocked, LOAD_H is refused, puf_ctrl stays idle (key stays 0, so the
//     ASCON side never opens). Instead it serves raw reads: each puf_raw_req
//     (1 clock, row puf_raw_row, only while puf_raw_ready) sends one PUF_EVAL
//     of that row through 07 and returns the row's 16 bits once, as one
//     puf_raw_valid pulse with puf_raw_data (no voting: the host reads each
//     row several times and does the masking off chip). The 07 PUF port is
//     switched between puf_ctrl (normal) and this raw-read path (enrollment)
//     by enroll_mode. A 07 error on a raw read sets PERR -> ecc_fail, and
//     puf_raw_ready stays 0 after it (the controller goes to FAULT).
//     puf_ctrl itself is unchanged.
//
// AD_CONST = "ECE1388 CIM W v1" (16 bytes, byte 0 = 'E'): binds the
//   ciphertext to this chip and weight format; my own choice (the guide
//   leaves the AD open).
//
// Storage here: CT_BUF 128 + CT_CNT 4 + BLK_CNT 3 + AD_PEND + PT_LEFT 4
//               + PT_IDX 3 + H_COUNT 7 + PERR = 151 bits, + enrollment
//               RAW_BUSY + RAW_RSP + RAW_ROW 5 + RAW_VLD + RAW_DATA 16
//               = 24 bits -> 175 bits (plus puf_ascon).
// Reset: synchronous, active-low RST_N (team spec). TEST_SCAN = 1 holds every
// register and forces every valid / ready output low.
// ============================================================================
`timescale 1ns/1ps
`default_nettype none   // a typo in a net name becomes a compile error

module puf_ascon_top #(
    parameter integer E = 7                     // TMV evaluations per row
)(
    input  wire         CLK,
    input  wire         RST_N,                  // synchronous, active-low (team spec)
    input  wire         TEST_SCAN,
    // controller: PUF
    input  wire         puf_start,
    output wire         key_valid,
    output wire         ecc_fail,
    output wire         puf_kdf,
    // 07: PUF_EVAL
    output wire         puf_req_valid,
    output wire [4:0]   puf_req_row,
    input  wire         puf_req_ready,
    input  wire         puf_rsp_valid,
    input  wire         puf_rsp_error,
    input  wire [15:0]  puf_rsp_data,
    output wire         puf_rsp_ready,
    // serial: LOAD_H helper data
    input  wire         host_h_valid,
    input  wire [7:0]   host_h_addr,
    input  wire [15:0]  host_h_data,
    output wire         host_h_ready,
    output wire         host_h_error,
    // serial / controller: LOAD_W ciphertext
    input  wire [15:0]  host_w_data,
    input  wire         ct_step,                // a LOAD_W word was accepted
    input  wire         asc_restart,            // LOAD_W address 0: new batch
    output wire         asc_in_ready,           // a ciphertext word can be taken
    // 02: nonce and tag
    input  wire [127:0] asc_nonce,
    input  wire [127:0] asc_tag_in,
    // controller / 07: plaintext words
    output wire         asc_w_valid,
    output wire [15:0]  asc_w_data,
    input  wire         asc_w_accept,
    output wire         asc_done,
    output wire         tag_ok,
    // controller: enrollment (raw PUF reads)
    input  wire         enroll_mode,            // level, fixed from reset to reset
    input  wire         puf_raw_req,            // 1 clock: evaluate row puf_raw_row once
    input  wire [4:0]   puf_raw_row,
    output wire         puf_raw_ready,          // a raw read can start now
    output wire         puf_raw_valid,          // 1 clock: puf_raw_data is the row's 16 bits
    output wire [15:0]  puf_raw_data
);

    localparam [127:0] AD_CONST = 128'h31762057204D49432038383331454345;  // "ECE1388 CIM W v1"

    reg [127:0] CT_BUF;
    reg [3:0]   CT_CNT;         // words in CT_BUF (0..8)
    reg [2:0]   BLK_CNT;        // blocks sent to the core in this batch (0..4)
    reg         AD_PEND;        // the AD block is still to be sent
    reg [3:0]   PT_LEFT;        // plaintext words still to hand out (0..8)
    reg [2:0]   PT_IDX;         // next plaintext word
    reg [6:0]   H_COUNT;        // helper words taken (0..64)
    reg         PERR;           // 07 returned an error for PUF_EVAL
    reg         RAW_BUSY;       // enrollment: one raw read in progress
    reg         RAW_RSP;        // 0 = asking 07 for the evaluation, 1 = waiting for the row
    reg [4:0]   RAW_ROW;
    reg         RAW_VLD;        // the raw row is on puf_raw_data (1 clock)
    reg [15:0]  RAW_DATA;

    wire run = RST_N & ~TEST_SCAN;

    // byte order: host big-endian byte string <-> SP 800-232 little-endian core
    wire [127:0] core_nonce, core_tag;
    genvar gk;
    generate
        for (gk = 0; gk < 16; gk = gk + 1) begin : g_brev
            assign core_nonce[8*gk +: 8] = asc_nonce[127-8*gk -: 8];
            assign core_tag[8*gk +: 8]   = asc_tag_in[127-8*gk -: 8];
        end
    endgenerate
    wire [15:0]  ct_word = {host_w_data[7:0], host_w_data[15:8]};
    wire [15:0]  pt_word;

    // ------------------------------------------------------------------
    // 1. PUF + ASCON core
    // ------------------------------------------------------------------
    wire         c_key_valid, c_ecc_fail;
    wire         c_req_valid, c_rsp_ready;
    wire [4:0]   c_req_row;
    wire         helper_ready;
    wire         helper_valid;
    wire         asc_ready, asc_pt_valid;
    wire [127:0] asc_pt;
    wire         asc_ad_valid, asc_ct_valid, asc_ct_last;

    puf_ascon #(.E(E)) u_core (
        .CLK           (CLK),
        .RST_N         (RST_N),
        .TEST_SCAN     (TEST_SCAN),
        .puf_start     (puf_start & ~enroll_mode),   // never a key in enrollment
        .key_valid     (c_key_valid),
        .ecc_fail      (c_ecc_fail),
        .puf_busy      (),
        .puf_kdf       (puf_kdf),
        .puf_req_valid (c_req_valid),
        .puf_req_row   (c_req_row),
        .puf_req_ready (puf_req_ready & ~PERR & ~enroll_mode),
        .puf_rsp_valid (puf_rsp_valid & ~enroll_mode),
        .puf_rsp_data  (puf_rsp_data),
        .puf_rsp_ready (c_rsp_ready),
        .helper_valid  (helper_valid),
        .helper_data   (host_h_data),
        .helper_ready  (helper_ready),
        .asc_start     (asc_restart & run),
        .asc_nonce     (core_nonce),
        .asc_tag_in    (core_tag),
        .asc_ad_valid  (asc_ad_valid),
        .asc_ad_last   (1'b1),
        .asc_ct_valid  (asc_ct_valid),
        .asc_ct_last   (asc_ct_last),
        .asc_din       (asc_ad_valid ? AD_CONST : CT_BUF),
        .asc_din_bytes (5'd16),
        .asc_ready     (asc_ready),
        .asc_pt_valid  (asc_pt_valid),
        .asc_pt        (asc_pt),
        .asc_done      (asc_done),
        .tag_ok        (tag_ok)
    );

    assign key_valid     = c_key_valid;
    assign ecc_fail      = c_ecc_fail | PERR;

    // 07 PUF port: puf_ctrl (normal) or the raw-read path (enrollment)
    wire   r_req_valid   = run & enroll_mode & RAW_BUSY & ~RAW_RSP & ~PERR;
    wire   r_rsp_ready   = run & enroll_mode & RAW_BUSY &  RAW_RSP;
    assign puf_req_valid = enroll_mode ? r_req_valid : (c_req_valid & ~PERR);
    assign puf_req_row   = enroll_mode ? RAW_ROW     : c_req_row;
    assign puf_rsp_ready = enroll_mode ? r_rsp_ready : c_rsp_ready;

    // ------------------------------------------------------------------
    // 2. LOAD_H
    // ------------------------------------------------------------------
    assign host_h_error = c_key_valid | enroll_mode | (H_COUNT == 7'd64) | (host_h_addr != {1'b0, H_COUNT});
    assign host_h_ready = run & helper_ready & ~enroll_mode;
    assign helper_valid = host_h_valid & ~host_h_error;
    wire   h_fire       = helper_valid & helper_ready;

    // ------------------------------------------------------------------
    // 3. Ciphertext in, plaintext out
    // ------------------------------------------------------------------
    assign asc_in_ready = run & c_key_valid & ((BLK_CNT == 3'd4) | (CT_CNT != 4'd8));   // batch done: only a restart word is legal
    assign asc_ad_valid = run & AD_PEND & asc_ready & ~asc_restart;
    assign asc_ct_valid = run & ~AD_PEND & (CT_CNT == 4'd8) & (PT_LEFT == 4'd0) & asc_ready & ~asc_restart;
    assign asc_ct_last  = (BLK_CNT == 3'd3);

    assign asc_w_valid  = run & (PT_LEFT != 4'd0);
    assign pt_word      = asc_pt[16*PT_IDX +: 16];
    assign asc_w_data   = {pt_word[7:0], pt_word[15:8]};

    // ------------------------------------------------------------------
    // 4. Enrollment raw reads
    // ------------------------------------------------------------------
    assign puf_raw_ready = run & enroll_mode & ~RAW_BUSY & ~ecc_fail;
    wire   raw_start     = puf_raw_req & puf_raw_ready;
    assign puf_raw_valid = run & RAW_VLD;
    assign puf_raw_data  = RAW_DATA;

    // ------------------------------------------------------------------
    // 5. Registers
    // ------------------------------------------------------------------
    // synopsys sync_set_reset "RST_N"
    always @(posedge CLK) begin
        if (!RST_N) begin
            CT_BUF  <= 128'd0;
            CT_CNT  <= 4'd0;
            BLK_CNT <= 3'd0;
            AD_PEND <= 1'b0;
            PT_LEFT <= 4'd0;
            PT_IDX  <= 3'd0;
            H_COUNT <= 7'd0;
            PERR    <= 1'b0;
            RAW_BUSY <= 1'b0;
            RAW_RSP  <= 1'b0;
            RAW_ROW  <= 5'd0;
            RAW_VLD  <= 1'b0;
            RAW_DATA <= 16'd0;
        end else if (!TEST_SCAN) begin
            // enrollment raw read: request -> response -> one valid pulse
            RAW_VLD <= 1'b0;
            if (raw_start) begin
                RAW_BUSY <= 1'b1;
                RAW_RSP  <= 1'b0;
                RAW_ROW  <= puf_raw_row;
            end else if (r_req_valid & puf_req_ready) begin
                RAW_RSP  <= 1'b1;
            end else if (r_rsp_ready & puf_rsp_valid) begin
                RAW_BUSY <= 1'b0;
                RAW_RSP  <= 1'b0;
                if (!puf_rsp_error) begin
                    RAW_DATA <= puf_rsp_data;
                    RAW_VLD  <= 1'b1;
                end
            end
            // helper data
            if (h_fire) H_COUNT <= H_COUNT + 7'd1;
            // PUF_EVAL error from 07
            if (puf_rsp_valid & puf_rsp_ready & puf_rsp_error) PERR <= 1'b1;

            if (asc_restart) begin                       // new batch
                BLK_CNT <= 3'd0;
                AD_PEND <= 1'b1;
                PT_LEFT <= 4'd0;
                PT_IDX  <= 3'd0;
                if (ct_step) begin                       // word 0 of the batch
                    CT_BUF[15:0] <= ct_word;
                    CT_CNT       <= 4'd1;
                end else begin
                    CT_CNT       <= 4'd0;
                end
            end else begin
                if (asc_ad_valid & asc_ready) AD_PEND <= 1'b0;
                // ciphertext words in
                if (ct_step) begin
                    CT_BUF[16*CT_CNT[2:0] +: 16] <= ct_word;
                    CT_CNT <= CT_CNT + 4'd1;
                end else if (asc_ct_valid & asc_ready) begin
                    CT_CNT  <= 4'd0;
                    BLK_CNT <= BLK_CNT + 3'd1;
                end
                // plaintext words out
                if (asc_pt_valid) begin
                    PT_LEFT <= 4'd8;
                    PT_IDX  <= 3'd0;
                end else if (asc_w_accept && (PT_LEFT != 4'd0)) begin
                    PT_LEFT <= PT_LEFT - 4'd1;
                    PT_IDX  <= PT_IDX + 3'd1;
                end
            end
        end
    end

endmodule

`default_nettype wire
