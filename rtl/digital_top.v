// ============================================================================
// digital_top.v -- the whole synthesized part of the ECE1388 SRAM-CIM chip
// Owner : Jiawei (wiring only; every block inside is its owner's file, unchanged)
//
// One block, synthesized and placed/routed once (team plan 11/11: "one digital
// top"). Outside it there are only the pads and the custom memory macro
// (Hans's `mem_arrays`: 09 Weight SRAM, 10 DAMEM + Group MUX, 12 DOMEM and the
// 08 custom periphery). Its ports are therefore:
//   * the 7 chip signal pins (padframe.js): CLK, RST_N, TEST_SCAN, CS_N, MOSI,
//     MISO, DONE_IRQ;
//   * the memory side, with exactly the pin names of `mem_arrays` (same names as
//     periph_ctrl's ports), so the core schematic connects by name.
//
//   pads --> [2-FF RST_N sync] [2-FF TEST_SCAN sync] [scan flop]
//            digital_ctrl (01-06, 13, 14; SECURE = 1)  -- Jiawei
//            puf_ascon_top (PUF key + ASCON)          -- Ana / Alex
//            cim_if (07) + ccu (11)                    -- Ana
//            periph_ctrl (08 digital part)             -- Hans
//   --> mem_arrays (custom, outside this block)
//
// Top-level logic added here (5 flip-flops, nothing else):
//   * RST_N: 2-FF synchronizer (padframe.js / ccu.js: "one reset synchronizer at
//     the top"). Every block resets synchronously from rst_n_s, so CLK must run
//     during reset; hold the pad low for >= 4 CLK cycles. The internal reset
//     releases 2 clocks after the pad.
//   * TEST_SCAN: its own 2-FF synchronizer (padframe.js proposal 11/18, agreed
//     here): the blocks use !TEST_SCAN as a register enable and the controller
//     samples it as the enrollment strap, so it must change on a clock edge.
//     Both synchronizers have the same delay, so the strap rule is unchanged:
//     TEST_SCAN high before RST_N rises, held >= 4 CLK after it rises.
//   * Scan: digital_ctrl puts scan_out on MISO in scan mode (blocked once the
//     key exists). No scan chain is inserted in the course flow, so scan_out is
//     one flip-flop fed by scan_in (= MOSI): in TEST_SCAN, MISO repeats MOSI one
//     clock later. That is a pad/clock continuity test; a real chain can be
//     stitched between scan_in and scan_out later without touching any block.
//
// Parameters of the blocks are their defaults (periph_ctrl: every phase 1 clock,
// Hans's 11/19 table says that is enough; puf_ascon_top E = 7; ccu ACC_W = 32).
// Clock: 5 ns (constraints/digital_top.sdc). Verilog-2005, synthesizable.
// ============================================================================
`timescale 1ns/1ps

module digital_top (
    // ---------------- chip pins (through the pads) ----------------
    input  wire         CLK,
    input  wire         RST_N,          // async at the pad, synchronized here
    input  wire         TEST_SCAN,      // async at the pad (pull-down), synchronized here
    input  wire         CS_N,
    input  wire         MOSI,
    output wire         MISO,
    output wire         DONE_IRQ,

    // ---------------- memory side: to / from mem_arrays ----------------
    output wire [15:0]  m_wdata,        // write data from 07 to all write drivers (DIN)
    // 09 Weight SRAM
    output wire [31:0]  ws_wl,
    output wire         ws_pre,
    output wire         ws_sae,
    output wire         ws_wdrv_en,
    output wire [31:0]  ws_fbcut,
    output wire         puf_eval,
    input  wire [15:0]  ws_sensed,
    // 10 DAMEM + Group MUX
    output wire [15:0]  da_wwl,
    output wire         da_wdrv_en,
    output wire         da_pre,
    output wire         da_eval,
    output wire [15:0]  weight_lines,
    output wire         grp_sel,
    input  wire [127:0] ccu_in,
    // 12 DOMEM
    output wire [15:0]  dm_wwl,
    output wire [15:0]  dm_rwl,
    output wire         dm_pre,
    output wire         dm_sae,
    output wire         dm_wdrv_en,
    input  wire [15:0]  dm_sensed
);

    // ---------------- synchronizers and scan flop ----------------
    reg  [1:0] RST_SYNC_Q;              // [1] is the internal reset
    reg  [1:0] TS_SYNC_Q;               // [1] is the internal TEST_SCAN
    reg        SCAN_Q;
    wire       scan_in;                 // = MOSI, from serial_if
    always @(posedge CLK) begin
        RST_SYNC_Q <= {RST_SYNC_Q[0], RST_N};
        TS_SYNC_Q  <= {TS_SYNC_Q[0],  TEST_SCAN};
        SCAN_Q     <= scan_in;
    end
    wire rst_n_s     = RST_SYNC_Q[1];
    wire test_scan_s = TS_SYNC_Q[1];
    wire scan_out    = SCAN_Q;

    // ---------------- nets between the blocks ----------------
    // controller (03) <-> 07
    wire         job_init, invalidate_job;
    wire         ci_req_valid, ci_req_ready, ci_idle, ci_rsp_valid, ci_rsp_error, ci_rsp_ready;
    wire [1:0]   ci_target, ci_op;
    wire [4:0]   ws_addr;
    wire [3:0]   da_row, dm_addr;
    wire         g;
    wire [15:0]  fmt_row_data;
    wire [31:0]  raw_data;
    wire         raw_valid;
    // controller (03) <-> 11
    wire         mac_en, acc_clear, ccu_first, ccu_sub, ccu_prod_ready, mac_fire;
    wire [127:0] ci_prod_data;
    wire         ci_prod_valid;
    wire [31:0]  ccu_acc;
    // controller / serial <-> PUF + ASCON
    wire [15:0]  host_w_data;
    wire         puf_start, key_valid, ecc_fail, puf_kdf;
    wire         helper_valid, helper_ready, helper_error;
    wire [5:0]   helper_addr;
    wire [15:0]  helper_data;
    wire         asc_start, asc_ct_valid, asc_ct_last, asc_ct_ready;
    wire         asc_w_valid, asc_w_accept, asc_done, tag_ok, zeroize;
    wire [15:0]  asc_w_data;
    wire [127:0] asc_nonce, asc_tag_in;
    wire         enroll_mode, puf_raw_req, puf_raw_ready, puf_raw_valid;
    wire [4:0]   puf_raw_row;
    wire [15:0]  puf_raw_data;
    // 07 <-> PUF + ASCON (PUF_EVAL requests at power-up / enrollment)
    wire         puf_req_valid, puf_req_ready, puf_rsp_valid, puf_rsp_error, puf_rsp_ready;
    wire [4:0]   puf_req_row;
    wire [15:0]  puf_rsp_data;
    // 07 <-> 08
    wire         m_req_valid, m_req_ready, m_idle, m_rsp_valid, m_rsp_error, m_quiescent, m_rsp_ready;
    wire [1:0]   m_target, m_op;
    wire [4:0]   m_addr;
    wire [127:0] m_rdata;

    // ---------------- 01-06, 13, 14: serial, CSR, controller, AGU, buffers, post ----------------
    digital_ctrl #(.SECURE(1), .REQUIRE_CONSUME(1)) U_DC (
        .CLK            (CLK),
        .RST_N          (rst_n_s),
        .TEST_SCAN      (test_scan_s),
        .CS_N           (CS_N),
        .MOSI           (MOSI),
        .MISO           (MISO),
        .DONE_IRQ       (DONE_IRQ),
        .scan_in        (scan_in),
        .scan_out       (scan_out),
        .job_init       (job_init),
        .invalidate_job (invalidate_job),
        .ci_req_valid   (ci_req_valid),
        .ci_target      (ci_target),
        .ci_op          (ci_op),
        .ci_req_ready   (ci_req_ready),
        .ci_idle        (ci_idle),
        .ci_rsp_valid   (ci_rsp_valid),
        .ci_rsp_error   (ci_rsp_error),
        .ci_rsp_ready   (ci_rsp_ready),
        .mac_en         (mac_en),
        .acc_clear      (acc_clear),
        .ccu_first      (ccu_first),
        .ccu_sub        (ccu_sub),
        .ccu_prod_ready (ccu_prod_ready),
        .mac_fire       (mac_fire),
        .ws_addr        (ws_addr),
        .da_row         (da_row),
        .dm_addr        (dm_addr),
        .g              (g),
        .host_w_data    (host_w_data),
        .fmt_row_data   (fmt_row_data),
        .raw_data       (raw_data),
        .raw_valid      (raw_valid),
        .puf_start      (puf_start),
        .key_valid      (key_valid),
        .ecc_fail       (ecc_fail),
        .helper_valid   (helper_valid),
        .helper_addr    (helper_addr),
        .helper_data    (helper_data),
        .helper_ready   (helper_ready),
        .helper_error   (helper_error),
        .asc_start      (asc_start),
        .asc_ct_valid   (asc_ct_valid),
        .asc_ct_last    (asc_ct_last),      // not needed by puf_ascon_top (it counts the 32 words)
        .asc_ct_ready   (asc_ct_ready),
        .asc_w_valid    (asc_w_valid),
        .asc_w_accept   (asc_w_accept),
        .asc_done       (asc_done),
        .tag_ok         (tag_ok),
        .zeroize        (zeroize),
        .asc_nonce      (asc_nonce),
        .asc_tag_in     (asc_tag_in),
        .enroll_mode    (enroll_mode),
        .puf_raw_req    (puf_raw_req),
        .puf_raw_row    (puf_raw_row),
        .puf_raw_ready  (puf_raw_ready),
        .puf_raw_valid  (puf_raw_valid),
        .puf_raw_data   (puf_raw_data)
    );

    // ---------------- PUF key + ASCON decryption ----------------
    puf_ascon_top U_SEC (
        .CLK            (CLK),
        .RST_N          (rst_n_s),
        .TEST_SCAN      (test_scan_s),
        .puf_start      (puf_start),
        .key_valid      (key_valid),
        .ecc_fail       (ecc_fail),
        .puf_kdf        (puf_kdf),          // status only; the controller does not need it
        .puf_req_valid  (puf_req_valid),
        .puf_req_row    (puf_req_row),
        .puf_req_ready  (puf_req_ready),
        .puf_rsp_valid  (puf_rsp_valid),
        .puf_rsp_error  (puf_rsp_error),
        .puf_rsp_data   (puf_rsp_data),
        .puf_rsp_ready  (puf_rsp_ready),
        .host_h_valid   (helper_valid),
        .host_h_addr    ({2'b00, helper_addr}),
        .host_h_data    (helper_data),
        .host_h_ready   (helper_ready),
        .host_h_error   (helper_error),
        .host_w_data    (host_w_data),
        .ct_step        (asc_ct_valid),
        .asc_restart    (asc_start),
        .asc_in_ready   (asc_ct_ready),
        .asc_nonce      (asc_nonce),
        .asc_tag_in     (asc_tag_in),
        .asc_w_valid    (asc_w_valid),
        .asc_w_data     (asc_w_data),
        .asc_w_accept   (asc_w_accept),
        .asc_done       (asc_done),
        .tag_ok         (tag_ok),
        .enroll_mode    (enroll_mode),
        .puf_raw_req    (puf_raw_req),
        .puf_raw_row    (puf_raw_row),
        .puf_raw_ready  (puf_raw_ready),
        .puf_raw_valid  (puf_raw_valid),
        .puf_raw_data   (puf_raw_data)
    );

    // ---------------- 07 CIM interface ----------------
    cim_if U_CI (
        .CLK            (CLK),
        .RST_N          (rst_n_s),
        .TEST_SCAN      (test_scan_s),
        .job_init       (job_init),
        .invalidate_job (invalidate_job),
        .ci_req_valid   (ci_req_valid),
        .ci_target      (ci_target),
        .ci_op          (ci_op),
        .ci_req_ready   (ci_req_ready),
        .ci_idle        (ci_idle),
        .ci_rsp_valid   (ci_rsp_valid),
        .ci_rsp_error   (ci_rsp_error),
        .ci_rsp_ready   (ci_rsp_ready),
        .ws_addr        (ws_addr),
        .da_row         (da_row),
        .dm_addr        (dm_addr),
        .g              (g),
        .asc_w_data     (asc_w_data),
        .zeroize        (zeroize),
        .fmt_row_data   (fmt_row_data),
        .ccu_acc        (ccu_acc),
        .key_valid      (key_valid),
        .puf_req_valid  (puf_req_valid),
        .puf_req_row    (puf_req_row),
        .puf_req_ready  (puf_req_ready),
        .puf_rsp_valid  (puf_rsp_valid),
        .puf_rsp_error  (puf_rsp_error),
        .puf_rsp_data   (puf_rsp_data),
        .puf_rsp_ready  (puf_rsp_ready),
        .ci_prod_data   (ci_prod_data),
        .ci_prod_valid  (ci_prod_valid),
        .raw_data       (raw_data),
        .raw_valid      (raw_valid),
        .m_req_valid    (m_req_valid),
        .m_req_ready    (m_req_ready),
        .m_idle         (m_idle),
        .m_target       (m_target),
        .m_op           (m_op),
        .m_addr         (m_addr),
        .m_wdata        (m_wdata),
        .m_rsp_valid    (m_rsp_valid),
        .m_rsp_error    (m_rsp_error),
        .m_quiescent    (m_quiescent),
        .m_rdata        (m_rdata),
        .m_rsp_ready    (m_rsp_ready)
    );

    // ---------------- 11 CCU ----------------
    ccu #(.ACC_W(32)) U_CCU (
        .CLK            (CLK),
        .RST_N          (rst_n_s),
        .TEST_SCAN      (test_scan_s),
        .ci_prod_data   (ci_prod_data),
        .ci_prod_valid  (ci_prod_valid),
        .mac_en         (mac_en),
        .acc_clear      (acc_clear),
        .ccu_first      (ccu_first),
        .ccu_sub        (ccu_sub),
        .ccu_acc        (ccu_acc),
        .ccu_prod_ready (ccu_prod_ready),
        .mac_fire       (mac_fire)
    );

    // ---------------- 08 periphery control (digital part) ----------------
    periph_ctrl U_PC (
        .CLK            (CLK),
        .RST_N          (rst_n_s),
        .TEST_SCAN      (test_scan_s),
        .m_req_valid    (m_req_valid),
        .m_target       (m_target),
        .m_op           (m_op),
        .m_addr         (m_addr),
        .m_req_ready    (m_req_ready),
        .m_idle         (m_idle),
        .m_rsp_valid    (m_rsp_valid),
        .m_rsp_error    (m_rsp_error),
        .m_quiescent    (m_quiescent),
        .m_rdata        (m_rdata),
        .m_rsp_ready    (m_rsp_ready),
        .ws_wl          (ws_wl),
        .ws_pre         (ws_pre),
        .ws_sae         (ws_sae),
        .ws_wdrv_en     (ws_wdrv_en),
        .ws_fbcut       (ws_fbcut),
        .puf_eval       (puf_eval),
        .ws_sensed      (ws_sensed),
        .da_wwl         (da_wwl),
        .da_wdrv_en     (da_wdrv_en),
        .da_pre         (da_pre),
        .da_eval        (da_eval),
        .weight_lines   (weight_lines),
        .grp_sel        (grp_sel),
        .ccu_in         (ccu_in),
        .dm_wwl         (dm_wwl),
        .dm_rwl         (dm_rwl),
        .dm_pre         (dm_pre),
        .dm_sae         (dm_sae),
        .dm_wdrv_en     (dm_wdrv_en),
        .dm_sensed      (dm_sensed)
    );

endmodule
