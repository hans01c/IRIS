// ============================================================================
// cim_chip_core.v -- the chip core (everything inside the pad ring) for the
// digital-top APR. Version 6 (2026-11-18).
//
//   digital_ctrl  u_dc     blocks 01-06, 13, 14 (v4, SECURE = 1, default
//                          parameters)
//   cim_if        u_ci     07 CIM interface v2
//   periph_ctrl   u_pctrl  08 control (11/16 RTL: per-row cut ws_fbcut[31:0])
//   ccu           u_ccu    11 CCU
//   puf_ascon_top u_sec    PUF control + key, ASCON decryption (enrollment
//                          raw reads, 11/18)
//   ws_macro      u_ws     hard macro: 09 weight SRAM 32 x 16 (8T feedback-
//                          cut cells, PUF) with its periphery
//   dagm_macro    u_dagm   hard macro: 10 DAMEM 16 x 16 + Group MUX 128 x 2:1
//                          with its periphery
//   dm_macro      u_dm     hard macro: 12 DOMEM 16 x 16 dual-port with its
//                          periphery
//   TIEL          u_tie0   one tie-low cell for the constant inputs
//   rst_sync      2 flops  RST_N synchronizer; every block takes rst_n_sync
//   ts_sync       2 flops  TEST_SCAN synchronizer; every block takes test_scan_sync
//
// Changes from version 5 (the schematic top): the one arrays cell mem_arrays
// is split into the three hard macros above, one per array, as in the core
// floorplan draft (Weight SRAM, DAMEM with the Group MUX below it, DOMEM).
// The Group MUX stays in the DAMEM macro: the 256 dout wires between them are
// not routed by APR. Each macro keeps only the pins its circuit uses: CLK,
// da_pre and da_eval are not used inside the arrays (the DAMEM and the Group
// MUX are static logic), so the macros do not have them and the three
// periph_ctrl outputs da_pre, da_eval stay open here (CLK is not needed).
// puf_eval stays on ws_macro (the PUF pull-down of the weight SRAM uses it).
// m_wdata goes to all three macros (one write-driver row in each).
// Reset: the padframe spec puts a 2-flop RST_N synchronizer at the top
// ("the internal reset releases about 2 CLK after the pad"), and every block
// says its RST_N is synchronized at the top level, so it is here (it was
// missing in versions 1-5, where each block took the pad RST_N directly).
// TEST_SCAN also gets 2 flops (padframe page proposal, 11/18), with no reset
// so the enrollment strap passes during reset.
// Power: the macros' power pins are in their LEF only (connected in APR), so
// this netlist has no power pins, as usual for a synthesis netlist.
//
// Constants: host_h_addr is 8 bits and helper_addr 6 bits, so its top two
// bits are 0; digital_ctrl's scan_out is 0 (no scan chain). They come from
// one TIEL cell (a gate input is never tied straight to a rail).
// Open outputs: u_dc.scan_in (no scan chain), u_dc.asc_ct_last
// (puf_ascon_top counts the 4 blocks itself), u_sec.puf_kdf (the v2
// controller has no input for it), u_pctrl.da_pre and u_pctrl.da_eval.
//
// Used two ways:
//   * Synthesis (synth/): the macros are black boxes (rtl/macro_bb.v gives
//     only their ports); the netlist keeps their three instances.
//   * Simulation (sim/): tb_chip_core with sim/macro_models.v.
// ============================================================================
`timescale 1ns/1ps

module cim_chip_core (
    input  wire CLK,
    input  wire RST_N,
    input  wire TEST_SCAN,
    input  wire CS_N,
    input  wire MOSI,
    output wire MISO,
    output wire DONE_IRQ
);

    // ---------------- digital_ctrl <-> 07 / 11 / PUF + ASCON ----------------
    wire         job_init, invalidate_job;
    wire         ci_req_valid, ci_req_ready, ci_idle, ci_rsp_valid, ci_rsp_error, ci_rsp_ready;
    wire [1:0]   ci_target, ci_op;
    wire         mac_en, acc_clear, ccu_first, ccu_sub, ccu_prod_ready, mac_fire;
    wire [4:0]   ws_addr;
    wire [3:0]   da_row, dm_addr;
    wire         g;
    wire [15:0]  host_w_data, fmt_row_data;
    wire [31:0]  raw_data;
    wire         raw_valid;
    wire         puf_start, key_valid, ecc_fail;
    wire         helper_valid, helper_ready, helper_error;
    wire [5:0]   helper_addr;
    wire [15:0]  helper_data;
    wire         asc_start, asc_ct_valid, asc_ct_ready;
    wire         asc_w_valid, asc_w_accept, asc_done, tag_ok, zeroize;
    wire [15:0]  asc_w_data;
    wire [127:0] asc_nonce, asc_tag_in;
    wire         tie0;
    wire         enroll_mode, puf_raw_req, puf_raw_ready, puf_raw_valid;
    wire [4:0]   puf_raw_row;
    wire [15:0]  puf_raw_data;

    // ---------------- 07 <-> PUF / 11 / 08 ----------------
    wire         puf_req_valid, puf_req_ready, puf_rsp_valid, puf_rsp_error, puf_rsp_ready;
    wire [4:0]   puf_req_row;
    wire [15:0]  puf_rsp_data;
    wire [127:0] ci_prod_data;
    wire         ci_prod_valid;
    wire [31:0]  ccu_acc;
    wire         m_req_valid, m_req_ready, m_idle, m_rsp_valid, m_rsp_error, m_quiescent, m_rsp_ready;
    wire [1:0]   m_target, m_op;
    wire [4:0]   m_addr;
    wire [15:0]  m_wdata;
    wire [127:0] m_rdata;

    // ---------------- 08 control <-> custom arrays ----------------
    wire [31:0]  ws_wl, ws_fbcut;
    wire         ws_pre, ws_sae, ws_wdrv_en, puf_eval;
    wire [15:0]  ws_sensed;
    wire [15:0]  da_wwl;
    wire         da_wdrv_en;
    wire [15:0]  weight_lines;
    wire         grp_sel;
    wire [127:0] ccu_in;
    wire [15:0]  dm_wwl, dm_rwl;
    wire         dm_pre, dm_sae, dm_wdrv_en;
    wire [15:0]  dm_sensed;

    // ---------------- RST_N synchronizer (block 15 spec: 2 flops, RST_N only) ----------------
    // Asynchronous assert, synchronous release: the pad RST_N clears both
    // flops at once; after it rises, a 1 shifts in, so rst_n_sync rises on
    // the second CLK edge (the internal reset releases about 2 CLK after the
    // pad). Every block takes rst_n_sync; they all use a synchronous reset,
    // so CLK must run during reset (padframe spec).
    reg  [1:0] rst_sync;
    wire       rst_n_sync = rst_sync[1];
    always @(posedge CLK or negedge RST_N)
        if (!RST_N) rst_sync <= 2'b00;
        else        rst_sync <= {rst_sync[0], 1'b1};

    // ---------------- TEST_SCAN synchronizer (2 flops, no reset) ----------------
    // TEST_SCAN comes from a pad, not timed to CLK. Without this, one change
    // near a clock edge could be seen as 0 by some flops and as 1 by others
    // in the same cycle (e.g. a half-done PUF_EVAL -> ENROLL_ST step in the
    // controller). No reset on purpose: during reset TEST_SCAN is the
    // enrollment strap, so its value must reach the blocks while RST_N is
    // still low; CLK runs during reset (padframe spec), so the flops hold the
    // pad value after 2 edges. RST_N and TEST_SCAN both get 2 flops, so the
    // strap still has the spec's >= 4 CLK margin after the release.
    reg  [1:0] ts_sync;
    wire       test_scan_sync = ts_sync[1];
    always @(posedge CLK)
        ts_sync <= {ts_sync[0], TEST_SCAN};

    TIEL u_tie0 (.ZN(tie0));

    digital_ctrl u_dc (
        .CLK(CLK), .RST_N(rst_n_sync), .TEST_SCAN(test_scan_sync), .CS_N(CS_N), .MOSI(MOSI), .MISO(MISO),
        .DONE_IRQ(DONE_IRQ), .scan_in(), .scan_out(tie0),          // no scan chain
        .job_init(job_init), .invalidate_job(invalidate_job),
        .ci_req_valid(ci_req_valid), .ci_target(ci_target), .ci_op(ci_op), .ci_req_ready(ci_req_ready),
        .ci_idle(ci_idle), .ci_rsp_valid(ci_rsp_valid), .ci_rsp_error(ci_rsp_error), .ci_rsp_ready(ci_rsp_ready),
        .mac_en(mac_en), .acc_clear(acc_clear), .ccu_first(ccu_first), .ccu_sub(ccu_sub),
        .ccu_prod_ready(ccu_prod_ready), .mac_fire(mac_fire),
        .ws_addr(ws_addr), .da_row(da_row), .dm_addr(dm_addr), .g(g),
        .host_w_data(host_w_data), .fmt_row_data(fmt_row_data), .raw_data(raw_data), .raw_valid(raw_valid),
        .puf_start(puf_start), .key_valid(key_valid), .ecc_fail(ecc_fail),
        .helper_valid(helper_valid), .helper_addr(helper_addr), .helper_data(helper_data),
        .helper_ready(helper_ready), .helper_error(helper_error),
        .asc_start(asc_start), .asc_ct_valid(asc_ct_valid), .asc_ct_last(), .asc_ct_ready(asc_ct_ready),   // asc_ct_last: not used
        .asc_w_valid(asc_w_valid), .asc_w_accept(asc_w_accept), .asc_done(asc_done), .tag_ok(tag_ok),
        .zeroize(zeroize), .asc_nonce(asc_nonce), .asc_tag_in(asc_tag_in),
        .enroll_mode(enroll_mode), .puf_raw_req(puf_raw_req), .puf_raw_row(puf_raw_row),
        .puf_raw_ready(puf_raw_ready), .puf_raw_valid(puf_raw_valid), .puf_raw_data(puf_raw_data)
    );

    cim_if u_ci (
        .CLK(CLK), .RST_N(rst_n_sync), .TEST_SCAN(test_scan_sync), .job_init(job_init), .invalidate_job(invalidate_job),
        .ci_req_valid(ci_req_valid), .ci_target(ci_target), .ci_op(ci_op), .ci_req_ready(ci_req_ready),
        .ci_idle(ci_idle), .ci_rsp_valid(ci_rsp_valid), .ci_rsp_error(ci_rsp_error), .ci_rsp_ready(ci_rsp_ready),
        .ws_addr(ws_addr), .da_row(da_row), .dm_addr(dm_addr), .g(g),
        .asc_w_data(asc_w_data), .zeroize(zeroize), .fmt_row_data(fmt_row_data), .ccu_acc(ccu_acc),
        .key_valid(key_valid), .puf_req_valid(puf_req_valid), .puf_req_row(puf_req_row),
        .puf_req_ready(puf_req_ready), .puf_rsp_valid(puf_rsp_valid), .puf_rsp_error(puf_rsp_error),
        .puf_rsp_data(puf_rsp_data), .puf_rsp_ready(puf_rsp_ready),
        .ci_prod_data(ci_prod_data), .ci_prod_valid(ci_prod_valid), .raw_data(raw_data), .raw_valid(raw_valid),
        .m_req_valid(m_req_valid), .m_req_ready(m_req_ready), .m_idle(m_idle), .m_target(m_target), .m_op(m_op),
        .m_addr(m_addr), .m_wdata(m_wdata), .m_rsp_valid(m_rsp_valid), .m_rsp_error(m_rsp_error),
        .m_quiescent(m_quiescent), .m_rdata(m_rdata), .m_rsp_ready(m_rsp_ready)
    );

    periph_ctrl u_pctrl (
        .CLK(CLK), .RST_N(rst_n_sync), .TEST_SCAN(test_scan_sync),
        .m_req_valid(m_req_valid), .m_target(m_target), .m_op(m_op), .m_addr(m_addr),
        .m_req_ready(m_req_ready), .m_idle(m_idle), .m_rsp_valid(m_rsp_valid),
        .m_rsp_error(m_rsp_error), .m_quiescent(m_quiescent), .m_rdata(m_rdata),
        .m_rsp_ready(m_rsp_ready),
        .ws_wl(ws_wl), .ws_pre(ws_pre), .ws_sae(ws_sae), .ws_wdrv_en(ws_wdrv_en),
        .ws_fbcut(ws_fbcut), .puf_eval(puf_eval), .ws_sensed(ws_sensed),
        .da_wwl(da_wwl), .da_wdrv_en(da_wdrv_en), .da_pre(), .da_eval(),         // not used by the arrays
        .weight_lines(weight_lines), .grp_sel(grp_sel), .ccu_in(ccu_in),
        .dm_wwl(dm_wwl), .dm_rwl(dm_rwl), .dm_pre(dm_pre), .dm_sae(dm_sae),
        .dm_wdrv_en(dm_wdrv_en), .dm_sensed(dm_sensed)
    );

    ws_macro u_ws (
        .m_wdata(m_wdata),
        .ws_wl(ws_wl), .ws_pre(ws_pre), .ws_sae(ws_sae), .ws_wdrv_en(ws_wdrv_en),
        .ws_fbcut(ws_fbcut), .puf_eval(puf_eval), .ws_sensed(ws_sensed)
    );

    dagm_macro u_dagm (
        .m_wdata(m_wdata),
        .da_wwl(da_wwl), .da_wdrv_en(da_wdrv_en),
        .weight_lines(weight_lines), .grp_sel(grp_sel), .ccu_in(ccu_in)
    );

    dm_macro u_dm (
        .m_wdata(m_wdata),
        .dm_wwl(dm_wwl), .dm_rwl(dm_rwl), .dm_pre(dm_pre), .dm_sae(dm_sae),
        .dm_wdrv_en(dm_wdrv_en), .dm_sensed(dm_sensed)
    );

    ccu u_ccu (
        .CLK(CLK), .RST_N(rst_n_sync), .TEST_SCAN(test_scan_sync),
        .ci_prod_data(ci_prod_data), .ci_prod_valid(ci_prod_valid), .mac_en(mac_en),
        .acc_clear(acc_clear), .ccu_first(ccu_first), .ccu_sub(ccu_sub),
        .ccu_acc(ccu_acc), .ccu_prod_ready(ccu_prod_ready), .mac_fire(mac_fire)
    );

    puf_ascon_top u_sec (
        .CLK(CLK), .RST_N(rst_n_sync), .TEST_SCAN(test_scan_sync),
        .puf_start(puf_start), .key_valid(key_valid), .ecc_fail(ecc_fail), .puf_kdf(),   // puf_kdf: not used by v2
        .puf_req_valid(puf_req_valid), .puf_req_row(puf_req_row), .puf_req_ready(puf_req_ready),
        .puf_rsp_valid(puf_rsp_valid), .puf_rsp_error(puf_rsp_error), .puf_rsp_data(puf_rsp_data),
        .puf_rsp_ready(puf_rsp_ready),
        .host_h_valid(helper_valid), .host_h_addr({tie0, tie0, helper_addr}), .host_h_data(helper_data),
        .host_h_ready(helper_ready), .host_h_error(helper_error),
        .host_w_data(host_w_data), .ct_step(asc_ct_valid), .asc_restart(asc_start),
        .asc_in_ready(asc_ct_ready), .asc_nonce(asc_nonce), .asc_tag_in(asc_tag_in),
        .asc_w_valid(asc_w_valid), .asc_w_data(asc_w_data), .asc_w_accept(asc_w_accept),
        .asc_done(asc_done), .tag_ok(tag_ok),
        .enroll_mode(enroll_mode), .puf_raw_req(puf_raw_req), .puf_raw_row(puf_raw_row),
        .puf_raw_ready(puf_raw_ready), .puf_raw_valid(puf_raw_valid), .puf_raw_data(puf_raw_data)
    );

endmodule
