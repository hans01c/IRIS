// ============================================================================
// agu.v -- address generator (block 04)
// Owner : Jiawei
//
// Five index registers (22 bits) and the addresses made from them:
//   K_REG[3:0]     DAMEM row k being written                     0..15
//   Q_REG[2:0]     weight bit plane, MSB first                   7..0
//   SLOT_REG[2:0]  result slot s = {g, j}: g = input vector, j = channel
//   W_COUNT[5:0]   weight rows written successfully              0..32
//   CT_COUNT[5:0]  LOAD_W words accepted in this batch           0..32
//
//   ws_addr  = weight write ? W_COUNT[4:0] : {j, q}      (row 8j + q)
//   da_row   = k                  g = slot[2] (COMPUTE address = {0000, g})
//   dm_addr  = {slot, half_sel}   (row 2s = low 16 bits, row 2s + 1 = high)
//   in_addr  = {fmt_group, k}     (byte k of A0 or of A1 in the input bank)
//   out_addr = host read ? host_out_addr[2:0] : slot
//
// Every register moves only on an event the controller sends exactly once.
// Priority: reset > TEST_SCAN (hold) > invalidate_job > init > step > hold.
// W_COUNT and CT_COUNT are 6 bits so that 32 is not the same as 0.
// ============================================================================
`timescale 1ns/1ps
`default_nettype none

module agu (
    input  wire       CLK,
    input  wire       RST_N,            // synchronous, active-low
    input  wire       TEST_SCAN,
    // controller events
    input  wire       job_init,         // START accepted: k = 0, slot = 0, q = 7
    input  wire       row_step,         // DAMEM row written: k + 1
    input  wire       plane_init,       // new dot product: q = 7
    input  wire       q_step,           // plane accumulated: q - 1
    input  wire       slot_step,        // slot + 1
    input  wire       post_init,        // start of read-back: slot = 0
    input  wire       w_load_restart,   // new weight batch: W_COUNT = 0, CT_COUNT = 0
    input  wire       w_load_step,      // weight row written: W_COUNT + 1
    input  wire       ct_step,          // LOAD_W word accepted: CT_COUNT + 1
    input  wire       invalidate_job,   // fault: clear everything
    input  wire       half_sel,         // 0 = low 16 bits, 1 = high 16 bits
    input  wire       w_wr_sel,         // 1 = weight write address (W_COUNT)
    input  wire       host_out_sel,     // 1 = READ_OUT address
    // serial routing (full 8-bit addresses, checked before they are cut)
    input  wire [7:0] host_w_addr,
    input  wire [7:0] host_out_addr,
    input  wire       fmt_group,        // formatter: 0 = A0[k], 1 = A1[k]
    // addresses
    output wire [4:0] ws_addr,
    output wire [3:0] da_row,
    output wire [3:0] dm_addr,
    output wire [4:0] in_addr,
    output wire [2:0] out_addr,
    output wire [2:0] q,
    output wire [2:0] slot,
    output wire [1:0] j,                // channel = slot[1:0] (channel_sel of block 02)
    output wire       g,                // input vector = slot[2]
    // flags
    output wire       last_row,
    output wire       first_q,
    output wire       last_q,
    output wire       last_slot,
    output wire       w_last,           // the row being written is row 31
    output wire       weights_complete,
    output wire       w_load_addr_ok,
    output wire       host_out_addr_ok
);

    reg [5:0] W_COUNT;
    reg [5:0] CT_COUNT;
    reg [3:0] K_REG;
    reg [2:0] Q_REG;
    reg [2:0] SLOT_REG;

    assign q    = Q_REG;
    assign slot = SLOT_REG;
    assign j    = SLOT_REG[1:0];
    assign g    = SLOT_REG[2];

    // A batch that restarts on this very edge writes row 0: the CI samples
    // ws_addr on the same edge that clears W_COUNT.
    assign ws_addr  = w_wr_sel ? (w_load_restart ? 5'd0 : W_COUNT[4:0]) : {SLOT_REG[1:0], Q_REG};
    assign da_row   = K_REG;
    assign dm_addr  = {SLOT_REG, half_sel};
    assign in_addr  = {fmt_group, K_REG};
    assign out_addr = host_out_sel ? host_out_addr[2:0] : SLOT_REG;

    assign last_row  = (K_REG == 4'd15);
    assign first_q   = (Q_REG == 3'd7);
    assign last_q    = (Q_REG == 3'd0);
    assign last_slot = (SLOT_REG == 3'd7);
    assign w_last    = (W_COUNT == 6'd31);
    assign weights_complete = (W_COUNT == 6'd32);

    assign w_load_addr_ok   = (host_w_addr[7:5] == 3'b000) &&
                              ((host_w_addr[4:0] == 5'd0) ||
                               ((CT_COUNT < 6'd32) && (host_w_addr[4:0] == CT_COUNT[4:0])));
    assign host_out_addr_ok = (host_out_addr[7:3] == 5'd0);

    // synopsys sync_set_reset "RST_N"
    always @(posedge CLK) begin
        if (!RST_N) begin
            W_COUNT  <= 6'd0;
            CT_COUNT <= 6'd0;
            K_REG    <= 4'd0;
            Q_REG    <= 3'd7;
            SLOT_REG <= 3'd0;
        end else if (!TEST_SCAN) begin
            if (invalidate_job) begin
                W_COUNT  <= 6'd0;
                CT_COUNT <= 6'd0;
                K_REG    <= 4'd0;
                Q_REG    <= 3'd7;
                SLOT_REG <= 3'd0;
            end else begin
                // K: DAMEM row
                if (job_init)      K_REG <= 4'd0;
                else if (row_step) K_REG <= K_REG + 4'd1;

                // Q: weight plane, 7 down to 0
                if (job_init || plane_init) Q_REG <= 3'd7;
                else if (q_step)            Q_REG <= Q_REG - 3'd1;

                // SLOT: result slot
                if (job_init || post_init) SLOT_REG <= 3'd0;
                else if (slot_step)        SLOT_REG <= SLOT_REG + 3'd1;

                // W_COUNT: rows written; stops at 32
                if (w_load_restart)                         W_COUNT <= 6'd0;
                else if (w_load_step && (W_COUNT < 6'd32))  W_COUNT <= W_COUNT + 6'd1;

                // CT_COUNT: LOAD_W words accepted; a restart that is itself an
                // accepted word (address 0) leaves the count at 1
                if (w_load_restart)                         CT_COUNT <= ct_step ? 6'd1 : 6'd0;
                else if (ct_step && (CT_COUNT < 6'd32))     CT_COUNT <= CT_COUNT + 6'd1;
            end
        end
    end

endmodule

`default_nettype wire
