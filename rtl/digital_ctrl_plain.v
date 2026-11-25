// ============================================================================
// digital_ctrl_plain.v -- digital_ctrl with SECURE = 0 (plaintext bring-up)
// Owner : Jiawei
//
// The same eight blocks, with the PUF / ASCON ports tied off, so that the
// control path can be simulated and synthesized with the team RTL that
// exists today (rtl/cim_if.v still takes host_w_data). LOAD_W writes the
// weight SRAM directly; LOAD_H answers ERROR; STATUS.KEY_VALID reads 0.
// SIMULATION / BRING-UP ONLY. Never instantiate it in the chip top: the
// chip has no plaintext weight path (security review 2026-11-17). The chip
// uses digital_ctrl (SECURE = 1).
// ============================================================================
`timescale 1ns/1ps
`default_nettype none

module digital_ctrl_plain (
    input  wire         CLK,
    input  wire         RST_N,
    input  wire         TEST_SCAN,
    input  wire         CS_N,
    input  wire         MOSI,
    output wire         MISO,
    output wire         DONE_IRQ,
    output wire         scan_in,
    input  wire         scan_out,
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
    output wire [15:0]  host_w_data,
    output wire [15:0]  fmt_row_data,
    input  wire [31:0]  raw_data,
    input  wire         raw_valid
);

    digital_ctrl #(.SECURE(0), .REQUIRE_CONSUME(1)) u_core (
        .CLK            (CLK),
        .RST_N          (RST_N),
        .TEST_SCAN      (TEST_SCAN),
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
        .puf_start      (),
        .key_valid      (1'b0),
        .ecc_fail       (1'b0),
        .helper_valid   (),
        .helper_addr    (),
        .helper_data    (),
        .helper_ready   (1'b0),
        .helper_error   (1'b1),
        .asc_start      (),
        .asc_ct_valid   (),
        .asc_ct_last    (),
        .asc_ct_ready   (1'b0),
        .asc_w_valid    (1'b0),
        .asc_w_accept   (),
        .asc_done       (1'b0),
        .tag_ok         (1'b0),
        .zeroize        (),
        .asc_nonce      (),
        .asc_tag_in     (),
        .enroll_mode    (),
        .puf_raw_req    (),
        .puf_raw_row    (),
        .puf_raw_ready  (1'b0),
        .puf_raw_valid  (1'b0),
        .puf_raw_data   (16'd0)
    );

endmodule

`default_nettype wire
