// test top (patched for Jiawei's v4 digital_ctrl, 2026-11-17): chip pads -> v3 digital_ctrl + 07 v2 + 11 + PUF/ASCON top + 08 model
`timescale 1ns/1ps
module dtop_sim (
    input  wire CLK, input wire RST_N, input wire TEST_SCAN,
    input  wire CS_N, input wire MOSI, output wire MISO, output wire DONE_IRQ
);
    wire job_init, invalidate_job, ci_req_valid, ci_req_ready, ci_idle, ci_rsp_valid, ci_rsp_error, ci_rsp_ready;
    wire [1:0] ci_target, ci_op;
    wire mac_en, acc_clear, ccu_first, ccu_sub, ccu_prod_ready, mac_fire;
    wire [4:0] ws_addr; wire [3:0] da_row, dm_addr; wire g;
    wire [15:0] host_w_data, fmt_row_data; wire [31:0] raw_data; wire raw_valid;
    wire puf_start, key_valid, ecc_fail, puf_kdf;
    wire helper_valid, helper_ready, helper_error; wire [5:0] helper_addr; wire [15:0] helper_data;
    wire asc_start, asc_ct_valid, asc_ct_last, asc_ct_ready, asc_w_valid, asc_w_accept, asc_done, tag_ok, zeroize;
    wire [15:0] asc_w_data; wire [127:0] asc_nonce, asc_tag_in;
    wire puf_req_valid, puf_req_ready, puf_rsp_valid, puf_rsp_error, puf_rsp_ready; wire [4:0] puf_req_row; wire [15:0] puf_rsp_data;
    wire [127:0] ci_prod_data; wire ci_prod_valid; wire [31:0] ccu_acc;
    wire m_req_valid, m_req_ready, m_idle, m_rsp_valid, m_rsp_error, m_quiescent, m_rsp_ready;
    wire [1:0] m_target, m_op; wire [4:0] m_addr; wire [15:0] m_wdata; wire [127:0] m_rdata; wire grp_sel;
    wire scan_in;

    digital_ctrl #(.SECURE(1)) u_dc (
        .CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN), .CS_N(CS_N), .MOSI(MOSI), .MISO(MISO),
        .DONE_IRQ(DONE_IRQ), .scan_in(scan_in), .scan_out(1'b0),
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
        .asc_start(asc_start), .asc_ct_valid(asc_ct_valid), .asc_ct_last(asc_ct_last), .asc_ct_ready(asc_ct_ready),
        .asc_w_valid(asc_w_valid), .asc_w_accept(asc_w_accept), .asc_done(asc_done), .tag_ok(tag_ok),
        .zeroize(zeroize), .asc_nonce(asc_nonce), .asc_tag_in(asc_tag_in),
        // v4 (2026-11-17): enrollment = TEST_SCAN strap during reset (no pad).
        // Raw-read side tied off until puf_ctrl has the port (Alex); then connect
        // enroll_mode / puf_raw_* to it through puf_ascon_top.
        .enroll_mode(), .puf_raw_req(), .puf_raw_row(),
        .puf_raw_ready(1'b0), .puf_raw_valid(1'b0), .puf_raw_data(16'd0)
    );
    cim_if u_ci (
        .CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN), .job_init(job_init), .invalidate_job(invalidate_job),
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
    periph_real u_periph (
        .CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN),
        .m_req_valid(m_req_valid), .m_target(m_target), .m_op(m_op), .m_addr(m_addr),
        .m_wdata(m_wdata), .m_req_ready(m_req_ready), .m_idle(m_idle), .m_rsp_ready(m_rsp_ready),
        .m_rsp_valid(m_rsp_valid), .m_rsp_error(m_rsp_error), .m_quiescent(m_quiescent),
        .m_rdata(m_rdata), .grp_sel(grp_sel), .stall_en(1'b0), .inject_err(1'b0)
    );
    ccu u_ccu (
        .CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN),
        .ci_prod_data(ci_prod_data), .ci_prod_valid(ci_prod_valid), .mac_en(mac_en),
        .acc_clear(acc_clear), .ccu_first(ccu_first), .ccu_sub(ccu_sub),
        .ccu_acc(ccu_acc), .ccu_prod_ready(ccu_prod_ready), .mac_fire(mac_fire)
    );
    puf_ascon_top u_sec (
        .CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN),
        .puf_start(puf_start), .key_valid(key_valid), .ecc_fail(ecc_fail), .puf_kdf(puf_kdf),
        .puf_req_valid(puf_req_valid), .puf_req_row(puf_req_row), .puf_req_ready(puf_req_ready),
        .puf_rsp_valid(puf_rsp_valid), .puf_rsp_error(puf_rsp_error), .puf_rsp_data(puf_rsp_data),
        .puf_rsp_ready(puf_rsp_ready),
        .host_h_valid(helper_valid), .host_h_addr({2'b00, helper_addr}), .host_h_data(helper_data),
        .host_h_ready(helper_ready), .host_h_error(helper_error),
        .host_w_data(host_w_data), .ct_step(asc_ct_valid), .asc_restart(asc_start),
        .asc_in_ready(asc_ct_ready), .asc_nonce(asc_nonce), .asc_tag_in(asc_tag_in),
        .asc_w_valid(asc_w_valid), .asc_w_data(asc_w_data), .asc_w_accept(asc_w_accept),
        .asc_done(asc_done), .tag_ok(tag_ok)
    );
endmodule
