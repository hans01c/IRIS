// ============================================================================
// formatter.v -- data formatter: fixed 8-bit row packer (block 06)
// Owner : Jiawei
//
// For DAMEM row k it reads A0[k] and then A1[k] from the locked input bank
// (in_addr = {fmt_group, k}) and offers the 16-bit row {A1[k], A0[k]} to the
// CIM interface. The row stays valid and unchanged until the CI takes it
// (row_accept) or the job is initialised / invalidated.
//
//   code  state     action                                   next
//   00    READ_A0   fmt_group 0; capture A0_REG on a valid   captured -> READ_A1
//                   byte while format_en
//   01    READ_A1   fmt_group 1; capture A1_REG likewise     captured -> ROW_HOLD
//   10    ROW_HOLD  no reads; fmt_row_valid; bytes held      row_accept -> READ_A0
//   11    illegal   nothing; leaves only by reset, job_init or invalidate_job
//
// fmt_rd_en does not depend on fmt_rvalid, so there is no combinational loop
// with the input buffer. Storage: 2 + 8 + 8 = 18 bits.
// ============================================================================
`timescale 1ns/1ps
`default_nettype none

module formatter (
    input  wire        CLK,
    input  wire        RST_N,           // synchronous, active-low
    input  wire        TEST_SCAN,
    input  wire        job_init,
    input  wire        invalidate_job,
    input  wire        format_en,       // controller is in DA_REQ
    input  wire        row_accept,      // the CI took the DAMEM write request
    input  wire [7:0]  fmt_rdata,
    input  wire        fmt_rvalid,
    output wire        fmt_group,       // 0 -> A0[k], 1 -> A1[k]
    output wire        fmt_rd_en,
    output wire [15:0] fmt_row_data,    // {A1_REG, A0_REG}, 0 when not valid
    output wire        fmt_row_valid
);

    localparam [1:0] READ_A0 = 2'b00, READ_A1 = 2'b01, ROW_HOLD = 2'b10;

    reg [1:0] STATE_Q;
    reg [7:0] A0_REG;
    reg [7:0] A1_REG;

    wire normal = RST_N & ~TEST_SCAN & ~invalidate_job & ~job_init;

    wire in_a0   = (STATE_Q == READ_A0);
    wire in_a1   = (STATE_Q == READ_A1);
    wire in_hold = (STATE_Q == ROW_HOLD);

    assign fmt_rd_en     = normal & format_en & (in_a0 | in_a1);
    assign fmt_group     = normal & in_a1;
    wire   capture_a0    = fmt_rd_en & fmt_rvalid & in_a0;
    wire   capture_a1    = fmt_rd_en & fmt_rvalid & in_a1;
    assign fmt_row_valid = normal & in_hold;
    assign fmt_row_data  = fmt_row_valid ? {A1_REG, A0_REG} : 16'd0;

    // synopsys sync_set_reset "RST_N"
    always @(posedge CLK) begin
        if (!RST_N) begin
            STATE_Q <= READ_A0;
            A0_REG  <= 8'd0;
            A1_REG  <= 8'd0;
        end else if (!TEST_SCAN) begin
            if (invalidate_job || job_init) begin
                STATE_Q <= READ_A0;
            end else begin
                case (STATE_Q)
                    READ_A0: if (capture_a0) begin
                                 A0_REG  <= fmt_rdata;
                                 STATE_Q <= READ_A1;
                             end
                    READ_A1: if (capture_a1) begin
                                 A1_REG  <= fmt_rdata;
                                 STATE_Q <= ROW_HOLD;
                             end
                    ROW_HOLD: if (row_accept) STATE_Q <= READ_A0;   // fmt_row_valid is 1 here
                    default: STATE_Q <= STATE_Q;                    // illegal: hold
                endcase
            end
        end
    end

    // synopsys translate_off
    always @(posedge CLK) begin
        if (RST_N === 1'b1 && STATE_Q === 2'b11)
            $display("ERROR formatter %0t: illegal state 11", $time);
    end
    // synopsys translate_on

endmodule

`default_nettype wire
