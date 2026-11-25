// ============================================================================
// serial_if.v -- single-clock serial host interface (block 01)
// Owner : Jiawei
//
// One command per CS_N low period, always 96 rising CLK edges:
//   edges  1..48  request  : OP8, ADDR8, DATA[31:24], [23:16], [15:8], [7:0]
//   edge   49     decision : the only edge on which a request can be accepted
//   edges 50..56  turnaround (TX_SHIFT does not move)
//   edges 57..96  reply    : STATUS8, RDATA[31:24], [23:16], [15:8], [7:0]
// Every byte is MSB first. The host changes CS_N / MOSI on falling edges and
// samples MISO on falling edges; every register here uses the rising edge.
//
// Edge 49 (state TURN, BIT_COUNT = 0), in this priority order:
//   unknown opcode          -> reply {ERROR, 0}, req_valid stays 0
//   req_error               -> reply {ERROR, 0}
//   !req_ready              -> reply {BUSY , 0}
//   otherwise               -> accepted once: reply {OK, rd_data} for the two
//                              read commands (RD_CSR, READ_OUT), {OK, 0} else
//   The target must use  req_valid & req_ready & ~req_error  as its own
//   enable on that same edge; this block does not hold the request longer.
//   The 40-bit reply is copied into TX_SHIFT on edge 49, so read data cannot
//   change while it is being shifted out.
// CS_N high on any rising edge returns to IDLE. Before edge 49 that aborts the
// frame with no side effect (req_valid needs CS_N low).
// After edge 96 the block waits in HOLD (last reply bit stays on MISO) until
// CS_N is high for one rising edge; extra clocks or MOSI bits are ignored.
//
// Storage: RX_SHIFT 7 + BIT_COUNT 3 + BYTE_COUNT 3 + OP_REG 8 + ADDR_REG 8
//          + DATA_REG 32 + STATE_REG 3 + TX_SHIFT 40 = 104 bits.
//          (RX_SHIFT holds the first 7 bits of a byte; the 8th bit goes from
//          MOSI straight into the field register, so an 8th flop would never
//          be read.)
// Reset: synchronous, active-low RST_N. TEST_SCAN = 1 holds every register,
// forces req_valid low and puts scan_out on MISO -- unless scan_lock = 1:
// then MISO stays 0 in scan mode, so no scan chain can be shifted out.
// digital_ctrl drives scan_lock = key_valid (SECURE = 1): once the PUF key
// exists, nothing secret (key, ASCON state, plaintext, raw PUF bits) can
// leave through MISO (security review 2026-11-17, questionnaire F / Alex).
// The key_valid flop itself must stay off any scan chain.
// ============================================================================
`timescale 1ns/1ps
`default_nettype none   // a typo in a net name becomes a compile error

module serial_if (
    input  wire        CLK,
    input  wire        RST_N,       // synchronous, active-low
    input  wire        CS_N,        // active-low select; one command per low period
    input  wire        MOSI,
    input  wire        TEST_SCAN,   // 1 = scan mode, normal commands disabled
    output wire        MISO,        // TX_SHIFT[39], or scan_out in scan mode
    // one request, offered only during the clock that ends at edge 49
    output wire        req_valid,
    output wire [7:0]  req_op,
    output wire [7:0]  req_addr,
    output wire [31:0] req_wdata,
    input  wire        req_ready,   // selected target can take it now
    input  wire        req_error,   // illegal address / order / forbidden command
    input  wire [31:0] rd_data,     // combinational read value, valid before edge 49
    // scan
    output wire        scan_in,
    input  wire        scan_out,
    input  wire        scan_lock    // 1 = scan data may not leave the chip
);

    localparam [2:0] IDLE = 3'd0, RX = 3'd1, TURN = 3'd2, RESP = 3'd3, HOLD = 3'd4;
    localparam [7:0] ST_OK = 8'h00, ST_BUSY = 8'h01, ST_ERR = 8'h02;
    localparam [7:0] OP_RD_CSR = 8'h02, OP_READ_OUT = 8'h05;

    reg [2:0]  STATE_REG;
    reg [6:0]  RX_SHIFT;
    reg [2:0]  BIT_COUNT;
    reg [2:0]  BYTE_COUNT;
    reg [7:0]  OP_REG;
    reg [7:0]  ADDR_REG;
    reg [31:0] DATA_REG;
    reg [39:0] TX_SHIFT;

    wire run = RST_N & ~TEST_SCAN;

    // ------------------------------------------------------------------
    // 1. Receive: the byte that is complete on the 8th bit includes the
    //    MOSI bit of this edge (the old RX_SHIFT would miss it).
    // ------------------------------------------------------------------
    wire [7:0] byte_now  = {RX_SHIFT, MOSI};
    wire       byte_done = (BIT_COUNT == 3'd7);

    // ------------------------------------------------------------------
    // 2. Edge 49: decision and reply
    // ------------------------------------------------------------------
    wire known_op  = (OP_REG >= 8'h01) && (OP_REG <= 8'h07);    // 07 RD_PUF (11/17)
    wire is_read   = (OP_REG == OP_RD_CSR) || (OP_REG == OP_READ_OUT);
    wire edge49    = (STATE_REG == TURN) && (BIT_COUNT == 3'd0);

    assign req_valid = run & edge49 & known_op & ~CS_N;
    assign req_op    = OP_REG;
    assign req_addr  = ADDR_REG;
    assign req_wdata = DATA_REG;

    wire rep_error = ~known_op | req_error;

    wire [39:0] reply = rep_error  ? {ST_ERR,  32'd0} :
                        ~req_ready ? {ST_BUSY, 32'd0} :
                        is_read    ? {ST_OK,   rd_data} :
                                     {ST_OK,   32'd0};

    // ------------------------------------------------------------------
    // 3. Pins
    // ------------------------------------------------------------------
    assign MISO    = TEST_SCAN ? (scan_out & ~scan_lock) : TX_SHIFT[39];
    assign scan_in = MOSI;

    // ------------------------------------------------------------------
    // 4. Registers
    // ------------------------------------------------------------------
    // synopsys sync_set_reset "RST_N"
    always @(posedge CLK) begin
        if (!RST_N) begin
            STATE_REG  <= IDLE;
            RX_SHIFT   <= 7'd0;
            BIT_COUNT  <= 3'd0;
            BYTE_COUNT <= 3'd0;
            OP_REG     <= 8'd0;
            ADDR_REG   <= 8'd0;
            DATA_REG   <= 32'd0;
            TX_SHIFT   <= 40'd0;
        end else if (!TEST_SCAN) begin
            if (CS_N) begin
                // deselected: abort or end of frame. Fields and TX keep their
                // values; only the sequencing restarts.
                STATE_REG  <= IDLE;
                BIT_COUNT  <= 3'd0;
                BYTE_COUNT <= 3'd0;
            end else begin
                case (STATE_REG)
                    IDLE: begin                               // edge 1
                        RX_SHIFT   <= byte_now[6:0];
                        BIT_COUNT  <= 3'd1;
                        BYTE_COUNT <= 3'd0;
                        STATE_REG  <= RX;
                    end
                    RX: begin                                 // edges 2..48
                        RX_SHIFT  <= byte_now[6:0];
                        BIT_COUNT <= BIT_COUNT + 3'd1;        // 7 wraps to 0
                        if (byte_done) begin
                            case (BYTE_COUNT)
                                3'd0:    OP_REG          <= byte_now;
                                3'd1:    ADDR_REG        <= byte_now;
                                3'd2:    DATA_REG[31:24] <= byte_now;
                                3'd3:    DATA_REG[23:16] <= byte_now;
                                3'd4:    DATA_REG[15:8]  <= byte_now;
                                default: DATA_REG[7:0]   <= byte_now;
                            endcase
                            if (BYTE_COUNT == 3'd5) begin
                                BYTE_COUNT <= 3'd0;
                                STATE_REG  <= TURN;
                            end else begin
                                BYTE_COUNT <= BYTE_COUNT + 3'd1;
                            end
                        end
                    end
                    TURN: begin                               // edges 49..56
                        if (BIT_COUNT == 3'd0) TX_SHIFT <= reply;   // edge 49 only
                        BIT_COUNT <= BIT_COUNT + 3'd1;
                        if (byte_done) STATE_REG <= RESP;
                    end
                    RESP: begin                               // edges 57..96
                        // edge 57: the first reply bit is already on MISO, no shift
                        if (!((BYTE_COUNT == 3'd0) && (BIT_COUNT == 3'd0)))
                            TX_SHIFT <= {TX_SHIFT[38:0], 1'b0};
                        BIT_COUNT <= BIT_COUNT + 3'd1;
                        if (byte_done) begin
                            if (BYTE_COUNT == 3'd4) begin     // edge 96
                                BYTE_COUNT <= 3'd0;
                                STATE_REG  <= HOLD;
                            end else begin
                                BYTE_COUNT <= BYTE_COUNT + 3'd1;
                            end
                        end
                    end
                    HOLD: begin                               // wait for CS_N high
                        STATE_REG <= HOLD;
                    end
                    default: begin                            // illegal code: wait for CS_N high
                        STATE_REG <= HOLD;
                    end
                endcase
            end
        end
    end

endmodule

`default_nettype wire
