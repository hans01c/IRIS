// ============================================================================
// csr.v -- configuration, status and counters (block 02)
// Owner : Jiawei
//
// Register map (ADDR is an 8-bit index, hex):
//   00 CONTROL      W1 command, reads 0     bit0 START, bit1 CLEAR_STATUS
//   01 STATUS       RO   {11'b0, ENROLL_MODE, PUF_RAW_VALID, PUF_ERROR, AUTH_ERROR,
//                         KEY_VALID, STATE[7:0], SERVICE_BUSY,
//                         JOB_ACTIVE, OUTPUT_READY, WEIGHTS_READY, INPUT_READY,
//                         ERROR, DONE, BUSY}
//   02 FORMAT       RO   0x00200808  (activation 8, weight 8, sum 32)
//   03 CYCLE_COUNT  RO   clocks with job_active = 1 since the last START
//   04 MAC_COUNT    RO   +16 per dot_commit (8 x 16 = 128 for a good job)
//   05 STALL_COUNT  RO   clocks with wait_tick = 1 inside the job
//   06 SHAPE        RO   0x08040210  (16 terms, 2 inputs, 4 outputs, 8 results)
//   07 PUF_RAW      RO   {11'b0, ROW[4:0], BITS[15:0]}: the last RD_PUF result
//                        (enrollment). Cleared to 0 and PUF_RAW_VALID = 0 when
//                        an RD_PUF is accepted; filled, PUF_RAW_VALID = 1, when
//                        puf_ctrl returns the bits. Bit k = column k of the row.
//   10/12/14/16 BIAS0..3   RW  32 bits
//   11/13/15/17 SHIFT0..3  RW  bits[4:0], read back zero-extended
//   20..23 NONCE0..3  RW  NONCE0 = bits 127:96 of the ASCON nonce
//   24..27 TAG0..3    RW  TAG0   = bits 127:96 of the host's tag
//
// Requests (from serial_route, same clock as serial edge 49):
//   csr_error = unlisted address, a write to a read-only word (01..07), or
//               a START write in enrollment mode
//   csr_ready = read                       : always
//               write                      : not busy (no job, no weight write)
//               write with START (bit 0)   : also start_ready
//               write to NONCE / TAG       : also nt_lock = 0 (no weight load)
//   A request changes something only if  csr_valid & csr_ready & ~csr_error
//   (and not in reset / TEST_SCAN). Reads never change anything.
// CONTROL is a command, not storage: start_fire and the status clear are
// pulses on the accepting edge. Writing 3 gives one START and one clear.
// Sticky flags: DONE_next = job_done | (DONE_Q & ~clear); ERROR likewise, so
// a hardware set on the same edge as a clear wins.
// Counters: START clears all three (clear wins over increment); they hold
// after the job, so the host reads a stable set after DONE.
//
// Storage: 4 x 32 + 4 x 5 + 2 + 3 x 32 + 2 x 128 + PUF_RAW 16 + 5 + 1 = 524 bits.
// ============================================================================
`timescale 1ns/1ps
`default_nettype none

module csr (
    input  wire         CLK,
    input  wire         RST_N,          // synchronous, active-low
    input  wire         TEST_SCAN,
    // serial routing (WR_CSR / RD_CSR)
    input  wire         csr_valid,
    input  wire         csr_write,
    input  wire [7:0]   csr_addr,
    input  wire [31:0]  csr_wdata,
    output wire         csr_ready,
    output wire         csr_error,
    output wire [31:0]  csr_rdata,      // combinational, captured by serial at edge 49
    // controller
    input  wire         job_active,
    input  wire         service_busy,
    input  wire         start_ready,
    input  wire         input_ready,
    input  wire         weights_ready,
    input  wire         output_ready,
    input  wire         job_done,
    input  wire         error_event,
    input  wire         dot_commit,
    input  wire         wait_tick,
    input  wire [7:0]   state_code,
    input  wire         nt_lock,        // 1 = a weight load is running: NONCE / TAG not writable
    input  wire         auth_error,     // tag mismatch (controller)
    input  wire         key_valid,      // PUF key ready
    input  wire         puf_error,      // PUF could not make the key (ecc_fail, level)
    // enrollment (2026-11-17)
    input  wire         enroll_mode,    // level: chip is in enrollment mode
    input  wire         puf_raw_req,    // controller accepted an RD_PUF of row puf_raw_row
    input  wire [4:0]   puf_raw_row,
    input  wire         puf_raw_valid,  // puf_ctrl: one pulse, puf_raw_data = the 16 raw bits
    input  wire [15:0]  puf_raw_data,
    input  wire [1:0]   channel_sel,    // j of the sum entering post-processing
    output wire         start_fire,
    output wire         done_flag,
    output wire         error_flag,
    // post-processing
    output wire [31:0]  bias,
    output wire [4:0]   shift,
    // ASCON
    output wire [127:0] asc_nonce,
    output wire [127:0] asc_tag_in
);

    localparam [31:0] FORMAT_CONST = 32'h0020_0808;
    localparam [31:0] SHAPE_CONST  = 32'h0804_0210;

    reg [31:0] BIAS_REG  [0:3];
    reg [4:0]  SHIFT_REG [0:3];
    reg [31:0] NONCE_REG [0:3];
    reg [31:0] TAG_REG   [0:3];
    reg        DONE_Q;
    reg        ERROR_Q;
    reg [31:0] CYCLE_COUNT;
    reg [31:0] MAC_COUNT;
    reg [31:0] STALL_COUNT;
    reg [15:0] RAW_BITS;
    reg [4:0]  RAW_ROW;
    reg        RAW_VALID_Q;

    wire run  = RST_N & ~TEST_SCAN;
    wire busy = job_active | service_busy;

    // ------------------------------------------------------------------
    // 1. Address decode
    // ------------------------------------------------------------------
    wire a_ctrl  = (csr_addr == 8'h00);
    wire a_ro    = (csr_addr >= 8'h01) && (csr_addr <= 8'h07);
    wire a_bs    = (csr_addr[7:3] == 5'b00010);         // 10..17
    wire a_bias  = a_bs & ~csr_addr[0];                 // 10, 12, 14, 16
    wire a_shift = a_bs &  csr_addr[0];                 // 11, 13, 15, 17
    wire a_nonce = (csr_addr[7:2] == 6'b001000);        // 20..23
    wire a_tag   = (csr_addr[7:2] == 6'b001001);        // 24..27
    wire a_known = a_ctrl | a_ro | a_bs | a_nonce | a_tag;

    wire [1:0] ch  = csr_addr[2:1];                     // bias / shift channel
    wire [1:0] idx = csr_addr[1:0];                     // nonce / tag word

    // ------------------------------------------------------------------
    // 2. Acceptance
    // ------------------------------------------------------------------
    wire wr_start = a_ctrl & csr_wdata[0];
    // enrollment mode: no job can ever run, so START is an error, not BUSY
    assign csr_error = ~a_known | (csr_write & a_ro) | (csr_write & wr_start & enroll_mode);
    assign csr_ready = ~csr_write |
                       (~busy & (~wr_start | start_ready) & ~((a_nonce | a_tag) & nt_lock));

    wire csr_fire = csr_valid & csr_ready & ~csr_error & run;
    wire wr_fire  = csr_fire & csr_write;

    assign start_fire        = wr_fire & a_ctrl & csr_wdata[0];
    wire   clear_status_fire = wr_fire & a_ctrl & csr_wdata[1];
    wire   clear_flags       = start_fire | clear_status_fire;

    // ------------------------------------------------------------------
    // 3. Outputs to the other blocks
    // ------------------------------------------------------------------
    assign done_flag  = DONE_Q;
    assign error_flag = ERROR_Q;
    assign bias       = BIAS_REG[channel_sel];
    assign shift      = SHIFT_REG[channel_sel];
    assign asc_nonce  = {NONCE_REG[0], NONCE_REG[1], NONCE_REG[2], NONCE_REG[3]};
    assign asc_tag_in = {TAG_REG[0],   TAG_REG[1],   TAG_REG[2],   TAG_REG[3]};

    // ------------------------------------------------------------------
    // 4. Read mux
    // ------------------------------------------------------------------
    wire [31:0] status_word = {11'd0, enroll_mode, RAW_VALID_Q, puf_error, auth_error, key_valid, state_code,
                               service_busy, job_active, output_ready, weights_ready,
                               input_ready, ERROR_Q, DONE_Q, busy};

    wire [31:0] bias_rd  = BIAS_REG[ch];
    wire [4:0]  shift_rd = SHIFT_REG[ch];
    wire [31:0] nonce_rd = NONCE_REG[idx];
    wire [31:0] tag_rd   = TAG_REG[idx];

    reg [31:0] rd_mux;
    always @* begin
        rd_mux = 32'd0;                                 // CONTROL and unlisted addresses read 0
        if (a_ro) begin
            case (csr_addr[2:0])
                3'd1:    rd_mux = status_word;
                3'd2:    rd_mux = FORMAT_CONST;
                3'd3:    rd_mux = CYCLE_COUNT;
                3'd4:    rd_mux = MAC_COUNT;
                3'd5:    rd_mux = STALL_COUNT;
                3'd6:    rd_mux = SHAPE_CONST;
                default: rd_mux = {11'd0, RAW_ROW, RAW_BITS};   // 07 PUF_RAW
            endcase
        end else if (a_bias) begin
            rd_mux = bias_rd;
        end else if (a_shift) begin
            rd_mux = {27'd0, shift_rd};
        end else if (a_nonce) begin
            rd_mux = nonce_rd;
        end else if (a_tag) begin
            rd_mux = tag_rd;
        end
    end
    assign csr_rdata = rd_mux;

    // ------------------------------------------------------------------
    // 5. Registers
    // ------------------------------------------------------------------
    integer n;
    // synopsys sync_set_reset "RST_N"
    always @(posedge CLK) begin
        if (!RST_N) begin
            for (n = 0; n < 4; n = n + 1) begin
                BIAS_REG[n]  <= 32'd0;
                SHIFT_REG[n] <= 5'd0;
                NONCE_REG[n] <= 32'd0;
                TAG_REG[n]   <= 32'd0;
            end
            DONE_Q      <= 1'b0;
            ERROR_Q     <= 1'b0;
            CYCLE_COUNT <= 32'd0;
            MAC_COUNT   <= 32'd0;
            STALL_COUNT <= 32'd0;
            RAW_BITS    <= 16'd0;
            RAW_ROW     <= 5'd0;
            RAW_VALID_Q <= 1'b0;
        end else if (!TEST_SCAN) begin
            // enrollment raw read: a new request clears the old result
            if (puf_raw_req) begin
                RAW_ROW     <= puf_raw_row;
                RAW_BITS    <= 16'd0;
                RAW_VALID_Q <= 1'b0;
            end else if (puf_raw_valid) begin
                RAW_BITS    <= puf_raw_data;
                RAW_VALID_Q <= 1'b1;
            end

            // settings: one word per accepted write
            if (wr_fire && a_bias)  BIAS_REG[ch]   <= csr_wdata;
            if (wr_fire && a_shift) SHIFT_REG[ch]  <= csr_wdata[4:0];
            if (wr_fire && a_nonce) NONCE_REG[idx] <= csr_wdata;
            if (wr_fire && a_tag)   TAG_REG[idx]   <= csr_wdata;

            // sticky flags: hardware set wins over software clear
            DONE_Q  <= job_done    | (DONE_Q  & ~clear_flags);
            ERROR_Q <= error_event | (ERROR_Q & ~clear_flags);

            // counters: clear on START > increment > hold
            if (start_fire) begin
                CYCLE_COUNT <= 32'd0;
                MAC_COUNT   <= 32'd0;
                STALL_COUNT <= 32'd0;
            end else if (job_active) begin
                CYCLE_COUNT <= CYCLE_COUNT + 32'd1;
                if (dot_commit) MAC_COUNT   <= MAC_COUNT + 32'd16;
                if (wait_tick)  STALL_COUNT <= STALL_COUNT + 32'd1;
            end
        end
    end

endmodule

`default_nettype wire
