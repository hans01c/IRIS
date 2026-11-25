// ============================================================================
// host_bfm.vh -- testbench host for the serial interface (block 01)
// Owner : Jiawei
//
// `include this file inside a testbench module that declares
//     reg CLK, CS_N, MOSI;   wire MISO;
// It adds the frame tasks the host uses. The host changes CS_N / MOSI on
// falling CLK edges and samples MISO on falling edges, as in the block 01
// contract. Every task starts and ends at a falling edge with CS_N high.
//
//   host_frame(op, addr, wdata, status, rdata)   one 96-clock transaction
//   host_abort(op, addr, wdata, n_edges)         CS_N raised after n_edges
//                                                rising edges (1..95)
// Status codes: 00 OK, 01 BUSY, 02 ERROR.
// ============================================================================

localparam [7:0] HOST_OK = 8'h00, HOST_BUSY = 8'h01, HOST_ERR = 8'h02;
localparam [7:0] OP_WR_CSR = 8'h01, OP_RD_CSR = 8'h02, OP_LOAD_W = 8'h03,
                 OP_LOAD_X = 8'h04, OP_READ_OUT = 8'h05, OP_LOAD_H = 8'h06, OP_RD_PUF = 8'h07;

integer host_frames;            // completed 96-clock frames
integer host_gap;               // extra idle clocks between frames (default 0)
initial begin
    host_frames = 0;
    host_gap    = 0;
end

// One full transaction: 6 request bytes, 1 turnaround byte, 5 reply bytes.
task host_frame;
    input  [7:0]  op;
    input  [7:0]  addr;
    input  [31:0] wdata;
    output [7:0]  status;
    output [31:0] rdata;
    reg    [47:0] tx;
    reg    [39:0] rx;
    integer       i;
    begin
        tx = {op, addr, wdata};
        // edges 1..48: the bit set at each falling edge is taken at the next rising edge
        for (i = 47; i >= 0; i = i - 1) begin
            CS_N = 1'b0;
            MOSI = tx[i];
            @(negedge CLK);
        end
        // edges 49..56: turnaround, host sends zeros
        MOSI = 1'b0;
        repeat (8) @(negedge CLK);
        // edges 57..96: sample MISO on the falling edge after each rising edge
        for (i = 39; i >= 0; i = i - 1) begin
            @(negedge CLK);
            rx[i] = MISO;
        end
        status = rx[39:32];
        rdata  = rx[31:0];
        CS_N = 1'b1;                        // high for at least one full CLK
        repeat (1 + host_gap) @(negedge CLK);
        host_frames = host_frames + 1;
    end
endtask

// A frame that the host gives up: CS_N goes high after n_edges rising edges.
task host_abort;
    input [7:0]  op;
    input [7:0]  addr;
    input [31:0] wdata;
    input integer n_edges;
    reg   [47:0] tx;
    integer      i;
    begin
        tx = {op, addr, wdata};
        for (i = 0; i < n_edges; i = i + 1) begin
            CS_N = 1'b0;
            MOSI = (i < 48) ? tx[47 - i] : 1'b0;
            @(negedge CLK);
        end
        CS_N = 1'b1;
        MOSI = 1'b0;
        @(negedge CLK);
    end
endtask
