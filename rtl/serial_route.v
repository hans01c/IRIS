// ============================================================================
// serial_route.v -- request routing of the serial host interface (block 01)
// Owner : Jiawei
//
// Purely combinational. Sends the one request of serial_if.v to its target
// and returns that target's ready / error / read data:
//   01 WR_CSR, 02 RD_CSR -> csr (block 02)
//   03 LOAD_W            -> controller (order check in the AGU); DATA[15:0]
//                           is the 16-bit word (ciphertext for ASCON)
//   04 LOAD_X            -> controller -> input buffer; DATA[7:0]
//   05 READ_OUT          -> controller / output buffer; byte, zero-extended
//   06 LOAD_H            -> PUF helper data; DATA[15:0]; address 0..63
//   07 RD_PUF            -> controller -> puf_ctrl: start one raw evaluation
//                           of weight-SRAM row ADDR[4:0] (enrollment only);
//                           the 16 bits are read later from CSR PUF_RAW (0x07)
// The select uses req_op only (never req_valid), so no ready/error/read path
// depends on req_valid: there is no combinational loop through a target.
//
// Enrollment mode (enroll_mode = 1, TEST_SCAN strap at reset; 2026-11-17):
//   only RD_CSR, WR_CSR and RD_PUF are allowed (csr.v refuses START); every
//   other opcode answers ERROR and
//   reaches no target. In normal mode RD_PUF answers ERROR and reaches no
//   target. Address checks that the targets cannot do themselves (because
//   the address is cut before it reaches them) are done here, and a failing
//   address also keeps the target's valid low:
//   LOAD_H ADDR[7:6] = 0 (64 words), RD_PUF ADDR[7:5] = 0 (32 rows).
// ============================================================================
`timescale 1ns/1ps
`default_nettype none

module serial_route (
    // from / to serial_if
    input  wire        req_valid,
    input  wire [7:0]  req_op,
    input  wire [7:0]  req_addr,
    input  wire [31:0] req_wdata,
    output wire        req_ready,
    output wire        req_error,
    output wire [31:0] rd_data,
    // mode
    input  wire        enroll_mode,
    // block 02
    output wire        csr_valid,
    output wire        csr_write,
    output wire [7:0]  csr_addr,
    output wire [31:0] csr_wdata,
    input  wire        csr_ready,
    input  wire        csr_error,
    input  wire [31:0] csr_rdata,
    // LOAD_W
    output wire        host_w_valid,
    output wire [7:0]  host_w_addr,
    output wire [15:0] host_w_data,
    input  wire        host_w_ready,
    input  wire        host_w_error,
    // LOAD_X
    output wire        host_x_valid,
    output wire [7:0]  host_x_addr,
    output wire [7:0]  host_x_data,
    input  wire        host_x_ready,
    input  wire        host_x_error,
    // READ_OUT
    output wire        host_out_valid,
    output wire [7:0]  host_out_addr,
    input  wire        host_out_ready,
    input  wire        host_out_error,
    input  wire [7:0]  out_rdata,
    // LOAD_H (PUF helper data)
    output wire        helper_valid,
    output wire [5:0]  helper_addr,
    output wire [15:0] helper_data,
    input  wire        helper_ready,
    input  wire        helper_error,
    // RD_PUF (enrollment raw read, to the controller)
    output wire        host_p_valid,
    output wire [4:0]  host_p_row,
    input  wire        host_p_ready,
    input  wire        host_p_error
);

    localparam [7:0] OP_WR_CSR = 8'h01, OP_RD_CSR = 8'h02, OP_LOAD_W = 8'h03,
                     OP_LOAD_X = 8'h04, OP_READ_OUT = 8'h05, OP_LOAD_H = 8'h06,
                     OP_RD_PUF = 8'h07;

    wire sel_wr  = (req_op == OP_WR_CSR);
    wire sel_rd  = (req_op == OP_RD_CSR);
    wire sel_w   = (req_op == OP_LOAD_W);
    wire sel_x   = (req_op == OP_LOAD_X);
    wire sel_out = (req_op == OP_READ_OUT);
    wire sel_h   = (req_op == OP_LOAD_H);
    wire sel_p   = (req_op == OP_RD_PUF);

    // allowed in the present mode
    wire mode_ok = enroll_mode ? (sel_rd | sel_wr | sel_p) : ~sel_p;

    // address checks done before the address is cut (fix of 2026-11-17 for LOAD_H)
    wire h_addr_ok = (req_addr[7:6] == 2'b00);
    wire p_addr_ok = (req_addr[7:5] == 3'b000);

    wire go = req_valid & mode_ok;

    assign csr_valid      = go & (sel_wr | sel_rd);
    assign csr_write      = sel_wr;
    assign csr_addr       = req_addr;
    assign csr_wdata      = req_wdata;

    assign host_w_valid   = go & sel_w;
    assign host_w_addr    = req_addr;
    assign host_w_data    = req_wdata[15:0];

    assign host_x_valid   = go & sel_x;
    assign host_x_addr    = req_addr;
    assign host_x_data    = req_wdata[7:0];

    assign host_out_valid = go & sel_out;
    assign host_out_addr  = req_addr;

    assign helper_valid   = go & sel_h & h_addr_ok;
    assign helper_addr    = req_addr[5:0];
    assign helper_data    = req_wdata[15:0];

    assign host_p_valid   = go & sel_p & p_addr_ok;
    assign host_p_row     = req_addr[4:0];

    assign req_ready = ((sel_wr | sel_rd) & csr_ready) |
                       (sel_w   & host_w_ready)   |
                       (sel_x   & host_x_ready)   |
                       (sel_out & host_out_ready) |
                       (sel_h   & helper_ready)   |
                       (sel_p   & host_p_ready);

    assign req_error = ~mode_ok |
                       ((sel_wr | sel_rd) & csr_error) |
                       (sel_w   & host_w_error)   |
                       (sel_x   & host_x_error)   |
                       (sel_out & host_out_error) |
                       (sel_h   & (helper_error | ~h_addr_ok)) |
                       (sel_p   & (host_p_error | ~p_addr_ok));

    assign rd_data = sel_rd  ? csr_rdata :
                     sel_out ? {24'd0, out_rdata} : 32'd0;

endmodule

`default_nettype wire
