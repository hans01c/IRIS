// ============================================================================
// output_buffer.v -- output ping-pong register buffer (block 14)
// Owner : Jiawei
//
// Two banks of 8 bytes (O0, O1), flip-flops. At any time one bank is the
// published one (what READ_OUT returns) and the other is the fill bank
// (where the running job's bytes go). A job's results become visible only
// in one step, when all 8 bytes are stored and the controller publishes:
//
//   out_begin_job      (START)   reserve the fill bank, clear its write mask
//   out_we             (post)    store out_wdata at out_addr = slot, once per slot
//   out_publish_valid  (PUBLISH) accepted when all 8 slots are stored
//                                (out_publish_ready): the fill bank becomes the
//                                published bank, the read mask is cleared
//   out_invalidate     (FAULT)   drop the unfinished fill bank; a bank that
//                                was published earlier stays as it is
//   out_rd_fire        (READ_OUT accepted) mark byte out_addr as read
//
// Rule for "consumed" (confirmed by the team, 2026-11-17): a published
// bank counts as consumed once each of its 8 bytes has been read at least
// once (any order, repeats allowed). With REQUIRE_CONSUME = 1 the next START
// is refused until then (out_can_start = 0). With REQUIRE_CONSUME = 0 a new
// job may start at any time; the old results stay readable until the new
// ones are published. The published bank stays readable after it is
// consumed, until the next publish replaces it.
//
// out_addr comes from the AGU: slot while a job runs, host_out_addr[2:0] for
// READ_OUT. The controller answers READ_OUT only when no job runs, so the
// two uses never meet on the same clock.
// Storage: 2 x 64 payload bits (no reset; never read before they are
// written) + PUB_SEL + PUB_VALID + FILL_BUSY + WR_MASK 8 + RD_MASK 8 = 147 bits.
// ============================================================================
`timescale 1ns/1ps
`default_nettype none

module output_buffer #(
    parameter REQUIRE_CONSUME = 1       // 1 = next START waits until all 8 bytes were read
)(
    input  wire       CLK,
    input  wire       RST_N,            // synchronous, active-low
    input  wire       TEST_SCAN,
    input  wire [2:0] out_addr,         // AGU: slot (write) or host_out_addr[2:0] (read)
    // write side: post-processing
    input  wire [7:0] out_wdata,
    input  wire       out_we,
    output wire       out_wready,       // bank reserved and this slot not written yet
    // controller
    input  wire       out_begin_job,
    input  wire       out_publish_valid,
    input  wire       out_invalidate,
    output wire       out_can_start,
    output wire       out_publish_ready,
    output wire       out_valid,        // a published bank exists (STATUS.OUTPUT_READY)
    // read side: READ_OUT
    input  wire       out_rd_fire,      // an accepted READ_OUT of byte out_addr
    output wire [7:0] out_rdata         // combinational, 0 when nothing is published
);

    reg [7:0] O0 [0:7];
    reg [7:0] O1 [0:7];
    reg       PUB_SEL;                  // which bank is published
    reg       PUB_VALID;
    reg       FILL_BUSY;                // the other bank is reserved by a running job
    reg [7:0] WR_MASK;                  // slots stored in the fill bank
    reg [7:0] RD_MASK;                  // bytes of the published bank read by the host

    wire run = RST_N & ~TEST_SCAN;

    wire [7:0] sel_bit  = 8'd1 << out_addr;
    wire       consumed = (RD_MASK == 8'hFF);

    assign out_wready        = run & FILL_BUSY & ~out_invalidate & ~WR_MASK[out_addr];
    wire   wr_fire           = out_we & out_wready;
    assign out_publish_ready = run & FILL_BUSY & ~out_invalidate & (WR_MASK == 8'hFF);
    wire   publish_fire      = out_publish_valid & out_publish_ready;
    assign out_can_start     = run & ~FILL_BUSY & ~out_invalidate &
                               (~PUB_VALID | consumed | (REQUIRE_CONSUME == 0));
    assign out_valid         = run & PUB_VALID;

    wire [7:0] rd0 = O0[out_addr];
    wire [7:0] rd1 = O1[out_addr];
    assign out_rdata = out_valid ? (PUB_SEL ? rd1 : rd0) : 8'd0;

    // ---- payload: the fill bank is the one that is not published ----
    always @(posedge CLK) begin
        if (wr_fire &&  PUB_SEL) O0[out_addr] <= out_wdata;
        if (wr_fire && !PUB_SEL) O1[out_addr] <= out_wdata;
    end

    // ---- metadata ----
    // synopsys sync_set_reset "RST_N"
    always @(posedge CLK) begin
        if (!RST_N) begin
            PUB_SEL   <= 1'b0;
            PUB_VALID <= 1'b0;
            FILL_BUSY <= 1'b0;
            WR_MASK   <= 8'd0;
            RD_MASK   <= 8'd0;
        end else if (!TEST_SCAN) begin
            if (out_invalidate) begin
                FILL_BUSY <= 1'b0;
                WR_MASK   <= 8'd0;
            end else if (publish_fire) begin
                PUB_SEL   <= ~PUB_SEL;
                PUB_VALID <= 1'b1;
                FILL_BUSY <= 1'b0;
                WR_MASK   <= 8'd0;
                RD_MASK   <= 8'd0;
            end else if (out_begin_job) begin
                FILL_BUSY <= 1'b1;
                WR_MASK   <= 8'd0;
            end else if (wr_fire) begin
                WR_MASK   <= WR_MASK | sel_bit;
            end
            // a read and a publish never share a clock (READ_OUT only when idle)
            if (out_rd_fire && PUB_VALID && !publish_fire)
                RD_MASK <= RD_MASK | sel_bit;
        end
    end

endmodule

`default_nettype wire
