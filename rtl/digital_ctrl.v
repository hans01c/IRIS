// ============================================================================
// digital_ctrl.v -- blocks 01-06, 13 and 14 wired together
// Owner : Jiawei
//
// The host and control half of the chip's digital logic:
//   01 serial_if + serial_route   02 csr           03 controller   04 agu
//   05 input_buffer               06 formatter     13 postproc     14 output_buffer
// Each block keeps its own file and testbench; this wrapper only connects
// them, so that they can be simulated (and later synthesized inside the
// digital top) as one unit. No logic lives here.
//
// Its other side goes to:
//   cim_if + ccu (block 07 CIM interface + block 11 CCU, Ana)  -- ci_*, addresses,
//           fmt_row_data, zeroize, CCU controls, raw_data
//   PUF (puf_ctrl, Alex) and ASCON (Ana), SECURE = 1      -- puf_start,
//           helper_*, asc_*, key_valid, ecc_fail, zeroize
//   pads    CLK, RST_N, TEST_SCAN, CS_N, MOSI, MISO, DONE_IRQ
//
// SECURE = 1 (the chip): host_w_data is ciphertext and goes to ASCON only.
//             The weight write data is chosen inside Ana's cim_if v2
//             (origin/ana 635bb93): WS data = zeroize ? 0 : asc_w_data; there
//             is no host_w_data port on cim_if, so no plaintext weight path.
//             puf_ctrl talks to cim_if directly (puf_req / puf_rsp) and gives
//             key_valid / ecc_fail to this block; the key goes puf_ctrl ->
//             ASCON only. key_valid also locks the scan output (scan_lock).
//             STATUS bit 18 PUF_ERROR = ecc_fail.
//             Enrollment (11/17): TEST_SCAN held high during reset (a strap,
//             no extra pad) -> no key is built; RD_PUF (07) reads one raw row
//             at a time into CSR PUF_RAW (0x07); only RD_PUF, RD_CSR and WR_CSR
//             (not START) are accepted. In normal mode RD_PUF answers ERROR.
//             No OTP / eFuse: after enrollment TEST_SCAN is tied to ground on
//             the board.
// SECURE = 0 (digital_ctrl_plain): simulation / bring-up only, never in the
//             chip top: LOAD_W is plaintext for the 11-09 cim_if (host_w_data
//             port); key_valid, ecc_fail, asc_* tied to 0, LOAD_H answers ERROR.
//             The 2026-11-17 security review keeps plaintext writes out of
//             the chip; synthesizing digital_ctrl with SECURE = 1 removes
//             every SECURE = 0 path as constant logic.
// ============================================================================
`timescale 1ns/1ps
`default_nettype none

module digital_ctrl #(
    parameter SECURE          = 1,
    parameter REQUIRE_CONSUME = 1
)(
    // ---- pads ----
    input  wire         CLK,
    input  wire         RST_N,          // synchronous, active-low (synchronized at the top level)
    input  wire         TEST_SCAN,
    input  wire         CS_N,
    input  wire         MOSI,
    output wire         MISO,
    output wire         DONE_IRQ,
    output wire         scan_in,
    input  wire         scan_out,
    // ---- CIM interface + CCU (cim_if + ccu) ----
    output wire         job_init,
    output wire         invalidate_job,
    output wire         ci_req_valid,
    output wire [1:0]   ci_target,
    output wire [1:0]   ci_op,
    input  wire         ci_req_ready,
    input  wire         ci_idle,
    input  wire         ci_rsp_valid,
    input  wire         ci_rsp_error,
    output wire         ci_rsp_ready,
    output wire         mac_en,
    output wire         acc_clear,
    output wire         ccu_first,
    output wire         ccu_sub,
    input  wire         ccu_prod_ready,
    input  wire         mac_fire,
    output wire [4:0]   ws_addr,
    output wire [3:0]   da_row,
    output wire [3:0]   dm_addr,
    output wire         g,
    output wire [15:0]  host_w_data,    // LOAD_W DATA[15:0]: plaintext (SECURE = 0) or ciphertext
    output wire [15:0]  fmt_row_data,
    input  wire [31:0]  raw_data,
    input  wire         raw_valid,
    // ---- PUF (SECURE = 1) ----
    output wire         puf_start,
    input  wire         key_valid,
    input  wire         ecc_fail,
    output wire         helper_valid,
    output wire [5:0]   helper_addr,
    output wire [15:0]  helper_data,
    input  wire         helper_ready,
    input  wire         helper_error,
    // ---- ASCON (SECURE = 1) ----
    output wire         asc_start,
    output wire         asc_ct_valid,
    output wire         asc_ct_last,
    input  wire         asc_ct_ready,
    input  wire         asc_w_valid,
    output wire         asc_w_accept,
    input  wire         asc_done,
    input  wire         tag_ok,
    output wire         zeroize,
    output wire [127:0] asc_nonce,
    output wire [127:0] asc_tag_in,
    // ---- enrollment (SECURE = 1; strap = TEST_SCAN during reset, 2026-11-17) ----
    output wire         enroll_mode,    // to puf_ctrl: never build a key, serve raw reads
    output wire         puf_raw_req,    // to puf_ctrl: one pulse = evaluate row puf_raw_row once
    output wire [4:0]   puf_raw_row,
    input  wire         puf_raw_ready,  // puf_ctrl: can start a raw evaluation now
    input  wire         puf_raw_valid,  // puf_ctrl: one pulse, the 16 bits are on puf_raw_data
    input  wire [15:0]  puf_raw_data
);

    // serial <-> route
    wire        req_valid, req_ready, req_error;
    wire [7:0]  req_op, req_addr;
    wire [31:0] req_wdata, rd_data;
    // route <-> targets
    wire        csr_valid, csr_write, csr_ready, csr_error;
    wire [7:0]  csr_addr;
    wire [31:0] csr_wdata, csr_rdata;
    wire        host_w_valid, host_w_ready, host_w_error;
    wire [7:0]  host_w_addr;
    wire        host_x_valid, host_x_ready, host_x_error;
    wire [7:0]  host_x_addr, host_x_data;
    wire        host_out_valid, host_out_ready, host_out_error;
    wire        host_p_valid, host_p_ready, host_p_error;
    wire [4:0]  host_p_row;
    wire [7:0]  host_out_addr;
    // csr <-> controller
    wire        start_fire, start_ready, done_flag, error_flag;
    wire        job_active, service_busy, job_done, error_event, dot_commit, wait_tick;
    wire [7:0]  state_code;
    wire        input_ready, weights_ready, output_ready, nt_lock, auth_error;
    wire [31:0] bias;
    wire [4:0]  shift;
    // controller <-> agu
    wire        row_step, plane_init, q_step, slot_step, post_init;
    wire        w_load_restart, w_load_step, ct_step, half_sel, w_wr_sel, host_out_sel;
    wire        weights_complete, w_load_addr_ok, w_last, host_out_addr_ok;
    wire        last_row, first_q, last_q, last_slot;
    wire [4:0]  in_addr;
    wire [2:0]  out_addr;
    wire [1:0]  j;
    // input buffer / formatter
    wire        in_write_valid, in_write_ready, in_write_error, input_bank_ready;
    wire        input_lock, input_release, format_en, row_accept;
    wire        fmt_group, fmt_rd_en, fmt_rvalid, fmt_row_valid;
    wire [7:0]  fmt_rdata;
    // post-processing / output buffer
    wire        post_req_valid, post_req_ready, post_rsp_valid, post_rsp_error, post_rsp_ready;
    wire        out_begin_job, out_publish_valid, out_invalidate, out_can_start, out_publish_ready;
    wire        out_valid, out_wready, out_we;
    wire [7:0]  out_wdata, out_rdata;

    // security (SECURE = 1 only): STATUS.PUF_ERROR and the scan-out lock
    wire puf_error = (SECURE != 0) & ecc_fail;
    wire scan_lock = (SECURE != 0) & key_valid;

    // an accepted READ_OUT marks its byte as read
    wire out_rd_fire = host_out_valid & host_out_ready & ~host_out_error;

    serial_if u_serial (
        .CLK       (CLK),
        .RST_N     (RST_N),
        .CS_N      (CS_N),
        .MOSI      (MOSI),
        .TEST_SCAN (TEST_SCAN),
        .MISO      (MISO),
        .req_valid (req_valid),
        .req_op    (req_op),
        .req_addr  (req_addr),
        .req_wdata (req_wdata),
        .req_ready (req_ready),
        .req_error (req_error),
        .rd_data   (rd_data),
        .scan_in   (scan_in),
        .scan_out  (scan_out),
        .scan_lock (scan_lock)
    );

    serial_route u_route (
        .req_valid      (req_valid),
        .req_op         (req_op),
        .req_addr       (req_addr),
        .req_wdata      (req_wdata),
        .req_ready      (req_ready),
        .req_error      (req_error),
        .rd_data        (rd_data),
        .csr_valid      (csr_valid),
        .csr_write      (csr_write),
        .csr_addr       (csr_addr),
        .csr_wdata      (csr_wdata),
        .csr_ready      (csr_ready),
        .csr_error      (csr_error),
        .csr_rdata      (csr_rdata),
        .host_w_valid   (host_w_valid),
        .host_w_addr    (host_w_addr),
        .host_w_data    (host_w_data),
        .host_w_ready   (host_w_ready),
        .host_w_error   (host_w_error),
        .host_x_valid   (host_x_valid),
        .host_x_addr    (host_x_addr),
        .host_x_data    (host_x_data),
        .host_x_ready   (host_x_ready),
        .host_x_error   (host_x_error),
        .host_out_valid (host_out_valid),
        .host_out_addr  (host_out_addr),
        .host_out_ready (host_out_ready),
        .host_out_error (host_out_error),
        .out_rdata      (out_rdata),
        .helper_valid   (helper_valid),
        .helper_addr    (helper_addr),
        .helper_data    (helper_data),
        .helper_ready   (helper_ready),
        .helper_error   (helper_error),
        .enroll_mode    (enroll_mode),
        .host_p_valid   (host_p_valid),
        .host_p_row     (host_p_row),
        .host_p_ready   (host_p_ready),
        .host_p_error   (host_p_error)
    );

    csr u_csr (
        .CLK           (CLK),
        .RST_N         (RST_N),
        .TEST_SCAN     (TEST_SCAN),
        .csr_valid     (csr_valid),
        .csr_write     (csr_write),
        .csr_addr      (csr_addr),
        .csr_wdata     (csr_wdata),
        .csr_ready     (csr_ready),
        .csr_error     (csr_error),
        .csr_rdata     (csr_rdata),
        .job_active    (job_active),
        .service_busy  (service_busy),
        .start_ready   (start_ready),
        .input_ready   (input_ready),
        .weights_ready (weights_ready),
        .output_ready  (output_ready),
        .job_done      (job_done),
        .error_event   (error_event),
        .dot_commit    (dot_commit),
        .wait_tick     (wait_tick),
        .state_code    (state_code),
        .nt_lock       (nt_lock),
        .auth_error    (auth_error),
        .key_valid     (key_valid),
        .puf_error     (puf_error),
        .enroll_mode   (enroll_mode),
        .puf_raw_req   (puf_raw_req),
        .puf_raw_row   (puf_raw_row),
        .puf_raw_valid (puf_raw_valid),
        .puf_raw_data  (puf_raw_data),
        .channel_sel   (j),
        .start_fire    (start_fire),
        .done_flag     (done_flag),
        .error_flag    (error_flag),
        .bias          (bias),
        .shift         (shift),
        .asc_nonce     (asc_nonce),
        .asc_tag_in    (asc_tag_in)
    );

    controller #(.SECURE(SECURE)) u_ctrl (
        .CLK               (CLK),
        .RST_N             (RST_N),
        .TEST_SCAN         (TEST_SCAN),
        .start_fire        (start_fire),
        .done_flag         (done_flag),
        .error_flag        (error_flag),
        .start_ready       (start_ready),
        .job_active        (job_active),
        .service_busy      (service_busy),
        .job_done          (job_done),
        .error_event       (error_event),
        .dot_commit        (dot_commit),
        .wait_tick         (wait_tick),
        .state_code        (state_code),
        .input_ready       (input_ready),
        .weights_ready     (weights_ready),
        .output_ready      (output_ready),
        .nt_lock           (nt_lock),
        .auth_error        (auth_error),
        .host_w_valid      (host_w_valid),
        .host_w_addr       (host_w_addr),
        .host_w_ready      (host_w_ready),
        .host_w_error      (host_w_error),
        .host_x_valid      (host_x_valid),
        .host_x_ready      (host_x_ready),
        .host_x_error      (host_x_error),
        .in_write_valid    (in_write_valid),
        .host_out_ready    (host_out_ready),
        .host_out_error    (host_out_error),
        .weights_complete  (weights_complete),
        .w_load_addr_ok    (w_load_addr_ok),
        .w_last            (w_last),
        .host_out_addr_ok  (host_out_addr_ok),
        .last_row          (last_row),
        .first_q           (first_q),
        .last_q            (last_q),
        .last_slot         (last_slot),
        .job_init          (job_init),
        .row_step          (row_step),
        .plane_init        (plane_init),
        .q_step            (q_step),
        .slot_step         (slot_step),
        .post_init         (post_init),
        .w_load_restart    (w_load_restart),
        .w_load_step       (w_load_step),
        .ct_step           (ct_step),
        .invalidate_job    (invalidate_job),
        .half_sel          (half_sel),
        .w_wr_sel          (w_wr_sel),
        .host_out_sel      (host_out_sel),
        .input_bank_ready  (input_bank_ready),
        .in_write_ready    (in_write_ready),
        .in_write_error    (in_write_error),
        .fmt_row_valid     (fmt_row_valid),
        .input_lock        (input_lock),
        .input_release     (input_release),
        .format_en         (format_en),
        .row_accept        (row_accept),
        .ci_req_ready      (ci_req_ready),
        .ci_rsp_valid      (ci_rsp_valid),
        .ci_rsp_error      (ci_rsp_error),
        .ci_idle           (ci_idle),
        .raw_valid         (raw_valid),
        .ci_req_valid      (ci_req_valid),
        .ci_rsp_ready      (ci_rsp_ready),
        .ci_target         (ci_target),
        .ci_op             (ci_op),
        .ccu_prod_ready    (ccu_prod_ready),
        .mac_fire          (mac_fire),
        .acc_clear         (acc_clear),
        .mac_en            (mac_en),
        .ccu_first         (ccu_first),
        .ccu_sub           (ccu_sub),
        .post_req_ready    (post_req_ready),
        .post_rsp_valid    (post_rsp_valid),
        .post_rsp_error    (post_rsp_error),
        .out_can_start     (out_can_start),
        .out_publish_ready (out_publish_ready),
        .out_valid         (out_valid),
        .post_req_valid    (post_req_valid),
        .post_rsp_ready    (post_rsp_ready),
        .out_begin_job     (out_begin_job),
        .out_publish_valid (out_publish_valid),
        .out_invalidate    (out_invalidate),
        .DONE_IRQ          (DONE_IRQ),
        .key_valid         (key_valid),
        .ecc_fail          (ecc_fail),
        .asc_ct_ready      (asc_ct_ready),
        .asc_w_valid       (asc_w_valid),
        .asc_done          (asc_done),
        .tag_ok            (tag_ok),
        .puf_start         (puf_start),
        .asc_start         (asc_start),
        .asc_ct_valid      (asc_ct_valid),
        .asc_ct_last       (asc_ct_last),
        .asc_w_accept      (asc_w_accept),
        .zeroize           (zeroize),
        .enroll_mode       (enroll_mode),
        .host_p_valid      (host_p_valid),
        .host_p_row        (host_p_row),
        .host_p_ready      (host_p_ready),
        .host_p_error      (host_p_error),
        .puf_raw_req       (puf_raw_req),
        .puf_raw_row       (puf_raw_row),
        .puf_raw_ready     (puf_raw_ready)
    );

    agu u_agu (
        .CLK              (CLK),
        .RST_N            (RST_N),
        .TEST_SCAN        (TEST_SCAN),
        .job_init         (job_init),
        .row_step         (row_step),
        .plane_init       (plane_init),
        .q_step           (q_step),
        .slot_step        (slot_step),
        .post_init        (post_init),
        .w_load_restart   (w_load_restart),
        .w_load_step      (w_load_step),
        .ct_step          (ct_step),
        .invalidate_job   (invalidate_job),
        .half_sel         (half_sel),
        .w_wr_sel         (w_wr_sel),
        .host_out_sel     (host_out_sel),
        .host_w_addr      (host_w_addr),
        .host_out_addr    (host_out_addr),
        .fmt_group        (fmt_group),
        .ws_addr          (ws_addr),
        .da_row           (da_row),
        .dm_addr          (dm_addr),
        .in_addr          (in_addr),
        .out_addr         (out_addr),
        .q                (),             // only the fields j and g are used at this level
        .slot             (),
        .j                (j),
        .g                (g),
        .last_row         (last_row),
        .first_q          (first_q),
        .last_q           (last_q),
        .last_slot        (last_slot),
        .w_last           (w_last),
        .weights_complete (weights_complete),
        .w_load_addr_ok   (w_load_addr_ok),
        .host_out_addr_ok (host_out_addr_ok)
    );

    input_buffer u_inbuf (
        .CLK              (CLK),
        .RST_N            (RST_N),
        .TEST_SCAN        (TEST_SCAN),
        .in_write_valid   (in_write_valid),
        .host_x_addr      (host_x_addr),
        .host_x_data      (host_x_data),
        .in_write_ready   (in_write_ready),
        .in_write_error   (in_write_error),
        .input_bank_ready (input_bank_ready),
        .input_lock       (input_lock),
        .input_release    (input_release),
        .invalidate_job   (invalidate_job),
        .in_addr          (in_addr),
        .fmt_rd_en        (fmt_rd_en),
        .fmt_rdata        (fmt_rdata),
        .fmt_rvalid       (fmt_rvalid)
    );

    formatter u_fmt (
        .CLK            (CLK),
        .RST_N          (RST_N),
        .TEST_SCAN      (TEST_SCAN),
        .job_init       (job_init),
        .invalidate_job (invalidate_job),
        .format_en      (format_en),
        .row_accept     (row_accept),
        .fmt_rdata      (fmt_rdata),
        .fmt_rvalid     (fmt_rvalid),
        .fmt_group      (fmt_group),
        .fmt_rd_en      (fmt_rd_en),
        .fmt_row_data   (fmt_row_data),
        .fmt_row_valid  (fmt_row_valid)
    );

    postproc u_post (
        .CLK            (CLK),
        .RST_N          (RST_N),
        .TEST_SCAN      (TEST_SCAN),
        .job_init       (job_init),
        .invalidate_job (invalidate_job),
        .raw_data       (raw_data),
        .raw_valid      (raw_valid),
        .bias           (bias),
        .shift          (shift),
        .post_req_valid (post_req_valid),
        .post_req_ready (post_req_ready),
        .post_rsp_valid (post_rsp_valid),
        .post_rsp_error (post_rsp_error),
        .post_rsp_ready (post_rsp_ready),
        .out_wready     (out_wready),
        .out_wdata      (out_wdata),
        .out_we         (out_we)
    );

    output_buffer #(.REQUIRE_CONSUME(REQUIRE_CONSUME)) u_outbuf (
        .CLK               (CLK),
        .RST_N             (RST_N),
        .TEST_SCAN         (TEST_SCAN),
        .out_addr          (out_addr),
        .out_wdata         (out_wdata),
        .out_we            (out_we),
        .out_wready        (out_wready),
        .out_begin_job     (out_begin_job),
        .out_publish_valid (out_publish_valid),
        .out_invalidate    (out_invalidate),
        .out_can_start     (out_can_start),
        .out_publish_ready (out_publish_ready),
        .out_valid         (out_valid),
        .out_rd_fire       (out_rd_fire),
        .out_rdata         (out_rdata)
    );

endmodule

`default_nettype wire
