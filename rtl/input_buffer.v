// ============================================================================
// input_buffer.v -- input ping-pong register buffer (block 05)
// Owner : Jiawei
//
// Two banks of 32 bytes (X0, X1) built from flip-flops with clock enables,
// not an SRAM macro. One bank holds both activation vectors of one job:
//   address 0..15 = A0[0..15],  address 16..31 = A1[0..15]
// The host fills the selected bank with 32 LOAD_X commands in order
// (address 0 restarts the batch, any other address must equal X_COUNT).
// START locks the bank for the whole job; the formatter reads one byte at
// a time ({fmt_group, k}); a successful FINISH releases the bank and
// switches to the other one. v1 never loads while a job runs.
//
//   event                      payload          X_COUNT  BANK_SEL   LOCKED
//   reset                      -                0        0          0
//   accepted LOAD_X address 0  write byte 0     1        hold       hold (0)
//   accepted LOAD_X address n  write byte n     +1       hold       hold (0)
//   rejected / not ready       -                hold     hold       hold
//   input_lock (START)         -                hold     hold       1
//   input_release (FINISH)     -                0        toggled    0
//   invalidate_job (fault)     -                0        0          0
//   TEST_SCAN                  -                hold     hold       hold
//
// Storage: 2 x 256 payload bits (no reset: they are never read before 32
// accepted writes) + X_COUNT 6 + BANK_SEL 1 + LOCKED 1 = 520 bits.
// ============================================================================
`timescale 1ns/1ps
`default_nettype none

module input_buffer (
    input  wire       CLK,
    input  wire       RST_N,            // synchronous, active-low
    input  wire       TEST_SCAN,
    // host write (LOAD_X), already gated by the controller to the load phase
    input  wire       in_write_valid,
    input  wire [7:0] host_x_addr,      // full address: checked before it is cut to 5 bits
    input  wire [7:0] host_x_data,
    output wire       in_write_ready,   // bank is not locked
    output wire       in_write_error,   // address out of range or out of order
    output wire       input_bank_ready, // 32 bytes loaded and not locked
    // ownership, from the controller
    input  wire       input_lock,
    input  wire       input_release,
    input  wire       invalidate_job,
    // formatter read (combinational)
    input  wire [4:0] in_addr,          // {fmt_group, k}
    input  wire       fmt_rd_en,
    output wire [7:0] fmt_rdata,        // 0 when not valid
    output wire       fmt_rvalid
);

    reg [7:0] X0 [0:31];
    reg [7:0] X1 [0:31];
    reg [5:0] X_COUNT;                  // accepted bytes in the selected bank, 0..32
    reg       BANK_SEL;
    reg       LOCKED;

    wire normal = RST_N & ~TEST_SCAN & ~invalidate_job;

    // ---- write side ----
    wire x_addr_ok = (host_x_addr[7:5] == 3'b000) &&
                     ((host_x_addr[4:0] == 5'd0) ||
                      ((X_COUNT < 6'd32) && (host_x_addr[4:0] == X_COUNT[4:0])));

    assign in_write_ready   = normal & ~LOCKED;
    assign in_write_error   = ~x_addr_ok;
    wire   write_fire       = in_write_valid & in_write_ready & ~in_write_error;
    assign input_bank_ready = normal & ~LOCKED & (X_COUNT == 6'd32);

    // ---- read side: 32:1 byte mux per bank, then the 2:1 bank mux ----
    wire [7:0] rd0 = X0[in_addr];
    wire [7:0] rd1 = X1[in_addr];
    assign fmt_rvalid = normal & LOCKED & fmt_rd_en;
    assign fmt_rdata  = fmt_rvalid ? (BANK_SEL ? rd1 : rd0) : 8'd0;

    // ---- payload: exactly one byte per accepted write, clock enables only ----
    always @(posedge CLK) begin
        if (write_fire && !BANK_SEL) X0[host_x_addr[4:0]] <= host_x_data;
        if (write_fire &&  BANK_SEL) X1[host_x_addr[4:0]] <= host_x_data;
    end

    // ---- metadata ----
    // synopsys sync_set_reset "RST_N"
    always @(posedge CLK) begin
        if (!RST_N) begin
            X_COUNT  <= 6'd0;
            BANK_SEL <= 1'b0;
            LOCKED   <= 1'b0;
        end else if (!TEST_SCAN) begin
            if (invalidate_job) begin
                X_COUNT  <= 6'd0;
                BANK_SEL <= 1'b0;
                LOCKED   <= 1'b0;
            end else if (input_release) begin
                X_COUNT  <= 6'd0;
                BANK_SEL <= ~BANK_SEL;
                LOCKED   <= 1'b0;
            end else if (input_lock) begin
                LOCKED   <= 1'b1;
            end else if (write_fire) begin
                X_COUNT  <= (host_x_addr[4:0] == 5'd0) ? 6'd1 : (X_COUNT + 6'd1);
            end
        end
    end

endmodule

`default_nettype wire
