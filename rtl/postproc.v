// ============================================================================
// postproc.v -- final bias / ReLU / shift / clip (block 13)
// Owner : Jiawei
//
// For each result slot the CI hands over one complete signed 32-bit sum
// (raw_data, held while raw_valid = 1). This block makes one unsigned byte:
//     t  = sign_extend33(raw) + sign_extend33(bias)      33-bit add, no overflow
//     r  = max(0, t)                                     ReLU
//     s  = r >> shift                                    shift 0..31, truncation
//     u8 = min(s, 255)                                   clip
// Formula confirmed by Irene (architecture review, 2026-11-17): signed
// two's-complement raw and bias, ReLU after the bias, truncating shift,
// no rounding, bias / shift per output channel j.
// and writes it into the output bank at out_addr = slot (AGU).
// bias and shift come from block 02, selected by channel_sel = j.
//
// Handshake with the controller (POST_REQ / POST_WAIT):
//   request  : post_req_valid & post_req_ready. On that edge the byte is
//              written (out_we = 1) and a response becomes pending.
//   response : post_rsp_valid from the next clock, held until post_rsp_ready.
//              So the response always means "the byte is already stored".
//   error    : the request arrived with raw_valid = 0, or the output bank
//              could not take the byte (out_wready = 0: no bank reserved or
//              this slot already written). Nothing is written, and the
//              response carries post_rsp_error = 1 (controller -> FAULT).
// One request = one write = one response; a second request is not accepted
// until the response has been taken.
// Storage: RSP_Q + ERR_Q = 2 bits. The arithmetic is combinational.
// ============================================================================
`timescale 1ns/1ps
`default_nettype none

module postproc (
    input  wire        CLK,
    input  wire        RST_N,           // synchronous, active-low
    input  wire        TEST_SCAN,
    input  wire        job_init,        // new job: drop a pending response
    input  wire        invalidate_job,  // fault: drop a pending response
    // data
    input  wire [31:0] raw_data,        // from the CI, held
    input  wire        raw_valid,
    input  wire [31:0] bias,            // from block 02, channel j
    input  wire [4:0]  shift,
    // controller
    input  wire        post_req_valid,
    output wire        post_req_ready,
    output wire        post_rsp_valid,
    output wire        post_rsp_error,
    input  wire        post_rsp_ready,
    // output bank
    input  wire        out_wready,      // the addressed slot can be written now
    output wire [7:0]  out_wdata,
    output wire        out_we
);

    reg RSP_Q;                          // a response is waiting for the controller
    reg ERR_Q;                          // that response is an error

    wire run = RST_N & ~TEST_SCAN;

    // ---- arithmetic ----
    wire signed [32:0] t_sum  = $signed({raw_data[31], raw_data}) + $signed({bias[31], bias});
    wire        [32:0] r_relu = t_sum[32] ? 33'd0 : t_sum;
    wire        [32:0] s_shr  = r_relu >> shift;
    wire        [7:0]  u8     = (|s_shr[32:8]) ? 8'd255 : s_shr[7:0];

    // ---- handshake ----
    assign post_req_ready = run & ~RSP_Q & ~invalidate_job & ~job_init;
    wire   req_fire       = post_req_valid & post_req_ready;
    wire   store_ok       = raw_valid & out_wready;

    assign out_we    = req_fire & store_ok;
    assign out_wdata = u8;

    assign post_rsp_valid = run & RSP_Q;
    assign post_rsp_error = post_rsp_valid & ERR_Q;
    wire   rsp_fire       = post_rsp_valid & post_rsp_ready;

    // synopsys sync_set_reset "RST_N"
    always @(posedge CLK) begin
        if (!RST_N) begin
            RSP_Q <= 1'b0;
            ERR_Q <= 1'b0;
        end else if (!TEST_SCAN) begin
            if (invalidate_job || job_init) begin
                RSP_Q <= 1'b0;
                ERR_Q <= 1'b0;
            end else if (req_fire) begin
                RSP_Q <= 1'b1;
                ERR_Q <= ~store_ok;
            end else if (rsp_fire) begin
                RSP_Q <= 1'b0;
                ERR_Q <= 1'b0;
            end
        end
    end

endmodule

`default_nettype wire
