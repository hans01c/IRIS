// ============================================================================
// tb_serial_if.v -- self-checking testbench for serial_if.v (block 01)
//
// The testbench is the host (tb/common/host_bfm.vh) and also the target: it
// drives req_ready / req_error / rd_data and watches the request. Only
// top-level ports of serial_if are used, so the same file runs on the
// synthesized netlist (make compile_post_synth / sim_post_synth).
//
// Checks (block 01 task list):
//   1 all seven opcodes, field values, bit and byte order
//   2 read values 0, 1, 2 and patterns; writes always reply data 0
//   3 req_valid is high for exactly one clock, the one that ends at edge 49
//   4 BUSY and ERROR replies, ERROR wins over BUSY, no acceptance
//   5 unknown opcodes: ERROR without req_valid
//   6 abort (CS_N high) after every edge 1..95: never a second request,
//     accepted only if edge 49 was reached; the next frame works
//   7 read data changing right after edge 49 does not change the reply
//   8 extra clocks with CS_N low after edge 96: last bit held, no request
//   9 reset in the middle of a frame; TEST_SCAN: MISO = scan_out,
//     scan_in = MOSI, no request; with scan_lock = 1 MISO stays 0
//  10 random frames with random ready / error / read data
// Expected last line: "PASS: tb_serial_if ..."; any problem prints FAIL.
// ============================================================================
`timescale 1ns/1ps

module tb_serial_if;

    parameter SEED     = 1388;
    parameter N_RANDOM = 400;

    reg         CLK, RST_N, CS_N, MOSI, TEST_SCAN;
    wire        MISO;
    wire        req_valid;
    wire [7:0]  req_op, req_addr;
    wire [31:0] req_wdata;
    reg         req_ready, req_error;
    reg  [31:0] rd_data;
    wire        scan_in;
    reg         scan_out, scan_lock;

    serial_if DUT (
        .CLK       (CLK),
        .RST_N     (RST_N),
        .CS_N      (CS_N),
        .MOSI      (MOSI),
        .TEST_SCAN (TEST_SCAN),
        .MISO      (MISO),
        .req_valid (req_valid),
        .req_op    (req_op),
        .req_addr  (req_addr),
        .req_wdata (req_wdata),
        .req_ready (req_ready),
        .req_error (req_error),
        .rd_data   (rd_data),
        .scan_in   (scan_in),
        .scan_out  (scan_out),
        .scan_lock (scan_lock)
    );

    initial CLK = 1'b0;
    always #5 CLK = ~CLK;

    `include "host_bfm.vh"

    // ---------------- bookkeeping ----------------
    integer seed, errors, checks, i, n;
    task chk;
        input            cond;
        input [8*72-1:0] msg;
        begin
            checks = checks + 1;
            if (cond !== 1'b1) begin
                errors = errors + 1;
                if (errors <= 30) $display("FAIL t=%0t %0s", $time, msg);
            end
        end
    endtask

    // ---------------- request monitor (values just before each rising edge) ----------------
    integer     edge_cnt;       // rising edges seen with CS_N low in this frame
    integer     n_valid;        // clocks with req_valid = 1
    integer     n_accept;       // accepted requests
    integer     valid_edge;     // edge number of the last req_valid
    reg  [7:0]  acc_op, acc_addr;
    reg  [31:0] acc_wdata;
    reg         jam_en;         // 1 = change rd_data right after edge 49

    always @(posedge CLK) begin
        if (RST_N === 1'b1 && TEST_SCAN === 1'b0 && CS_N === 1'b0) edge_cnt = edge_cnt + 1;
        else                                                       edge_cnt = 0;
        if (req_valid === 1'b1) begin
            n_valid    = n_valid + 1;
            valid_edge = edge_cnt;
            if (req_ready === 1'b1 && req_error === 1'b0) begin
                n_accept  = n_accept + 1;
                acc_op    = req_op;
                acc_addr  = req_addr;
                acc_wdata = req_wdata;
            end
            if (jam_en) rd_data <= ~rd_data;      // after the edge: must not reach the reply
        end
        if (req_valid === 1'bx) begin
            errors = errors + 1;
            if (errors <= 30) $display("FAIL t=%0t req_valid is X", $time);
        end
    end

    // one frame, then compare with what the contract says
    reg [7:0]  st;
    reg [31:0] rd;
    task frame_check;
        input [7:0]  op;
        input [7:0]  addr;
        input [31:0] wdata;
        input        ready;
        input        err;
        input [31:0] rdv;
        reg          known, isrd;
        reg   [7:0]  exp_st;
        reg   [31:0] exp_rd;
        integer      v0, a0;
        begin
            req_ready = ready;
            req_error = err;
            rd_data   = rdv;
            v0 = n_valid;
            a0 = n_accept;
            known  = (op >= 8'h01) && (op <= 8'h07);
            isrd   = (op == 8'h02) || (op == 8'h05);
            exp_st = (!known || err) ? HOST_ERR : (!ready ? HOST_BUSY : HOST_OK);
            exp_rd = (exp_st == HOST_OK && isrd) ? rdv : 32'd0;
            host_frame(op, addr, wdata, st, rd);
            chk(st === exp_st, "reply status");
            chk(rd === exp_rd, "reply data");
            chk(n_valid - v0 == (known ? 1 : 0), "req_valid count in one frame");
            chk(!known || valid_edge == 49, "req_valid not at edge 49");
            chk(n_accept - a0 == ((exp_st == HOST_OK) ? 1 : 0), "acceptance count in one frame");
            if (exp_st == HOST_OK)
                chk(acc_op === op && acc_addr === addr && acc_wdata === wdata, "accepted fields");
            if ((st !== exp_st || rd !== exp_rd) && errors <= 10)
                $display("      op %h addr %h: got %h %h, expected %h %h", op, addr, st, rd, exp_st, exp_rd);
        end
    endtask

    initial begin
        #200000000;
        $display("FAIL watchdog: simulation did not finish");
        $finish;
    end

    integer v0, a0, k;
    reg [7:0]  r_op;
    reg        last_bit;
    initial begin
        seed = SEED; errors = 0; checks = 0;
        edge_cnt = 0; n_valid = 0; n_accept = 0; valid_edge = 0; jam_en = 1'b0;
        RST_N = 1'b0; CS_N = 1'b1; MOSI = 1'b0; TEST_SCAN = 1'b0;
        req_ready = 1'b1; req_error = 1'b0; rd_data = 32'd0; scan_out = 1'b0; scan_lock = 1'b0;

        // reset: low over at least two rising edges, released on a falling edge
        repeat (3) @(negedge CLK);
        RST_N = 1'b1;
        @(negedge CLK);
        chk(req_valid === 1'b0, "req_valid after reset");

        // ---- 1, 2: six opcodes, bit / byte order, read values ----
        frame_check(8'h01, 8'h10, 32'h8000_0001, 1'b1, 1'b0, 32'hFFFF_FFFF);   // WR_CSR: data 0 back
        frame_check(8'h02, 8'h01, 32'h0000_0000, 1'b1, 1'b0, 32'h0000_0000);   // RD_CSR value 0
        frame_check(8'h02, 8'h02, 32'h0000_0000, 1'b1, 1'b0, 32'h0000_0001);   // value 1
        frame_check(8'h02, 8'h03, 32'h0000_0000, 1'b1, 1'b0, 32'h0000_0002);   // value 2
        frame_check(8'h02, 8'h04, 32'h0000_0000, 1'b1, 1'b0, 32'h8000_0001);   // first and last bit
        frame_check(8'h02, 8'h05, 32'h0000_0000, 1'b1, 1'b0, 32'h0123_4567);
        frame_check(8'h02, 8'h06, 32'h0000_0000, 1'b1, 1'b0, 32'hDEAD_BEEF);
        frame_check(8'h03, 8'h1F, 32'h1234_A5C3, 1'b1, 1'b0, 32'h5555_5555);   // LOAD_W
        frame_check(8'h04, 8'h0C, 32'h0000_0035, 1'b1, 1'b0, 32'hAAAA_AAAA);   // LOAD_X (guide example)
        frame_check(8'h05, 8'h07, 32'h0000_0000, 1'b1, 1'b0, 32'h0000_00FF);   // READ_OUT
        frame_check(8'h06, 8'h3F, 32'h0000_BEEF, 1'b1, 1'b0, 32'h0000_0000);   // LOAD_H
        frame_check(8'h07, 8'h1F, 32'h0000_0000, 1'b1, 1'b0, 32'h1234_5678);   // RD_PUF: OK, data 0 (two-step read)
        frame_check(8'h01, 8'hFF, 32'hFFFF_FFFF, 1'b1, 1'b0, 32'h0000_0000);   // all ones
        frame_check(8'h01, 8'h00, 32'h0000_0000, 1'b1, 1'b0, 32'h0000_0000);   // all zeros
        frame_check(8'h01, 8'hAA, 32'h5555_AAAA, 1'b1, 1'b0, 32'h0000_0000);
        $display("directed commands ................. done, errors so far: %0d", errors);

        // ---- 4: BUSY, ERROR, ERROR over BUSY ----
        for (i = 1; i <= 7; i = i + 1) begin
            frame_check(i[7:0], 8'h21, 32'hCAFE_F00D, 1'b0, 1'b0, 32'h1111_1111);   // BUSY
            frame_check(i[7:0], 8'h22, 32'hCAFE_F00D, 1'b1, 1'b1, 32'h2222_2222);   // ERROR
            frame_check(i[7:0], 8'h23, 32'hCAFE_F00D, 1'b0, 1'b1, 32'h3333_3333);   // ERROR wins
        end
        // ---- 5: unknown opcodes ----
        frame_check(8'h00, 8'h00, 32'h0, 1'b1, 1'b0, 32'h4444_4444);
        frame_check(8'h08, 8'h00, 32'h0, 1'b1, 1'b0, 32'h4444_4444);
        frame_check(8'h80, 8'h00, 32'h0, 1'b1, 1'b0, 32'h4444_4444);
        frame_check(8'hFF, 8'hFF, 32'hFFFF_FFFF, 1'b1, 1'b0, 32'h4444_4444);
        $display("BUSY / ERROR / unknown opcode ..... done, errors so far: %0d", errors);

        // ---- 6: abort after every edge 1..95 ----
        for (n = 1; n <= 95; n = n + 1) begin
            req_ready = 1'b1; req_error = 1'b0; rd_data = 32'h7777_0000 + n;
            v0 = n_valid; a0 = n_accept;
            host_abort(8'h04, n[7:0], 32'hA5A5_0000 + n, n);
            chk(n_valid  - v0 == ((n >= 49) ? 1 : 0), "abort: req_valid count");
            chk(n_accept - a0 == ((n >= 49) ? 1 : 0), "abort: acceptance count");
            // the next frame must be a normal one
            frame_check(8'h02, n[7:0], 32'h0, 1'b1, 1'b0, 32'h0BAD_0000 + n);
        end
        $display("abort after edges 1..95 ........... done, errors so far: %0d", errors);

        // ---- 7: read data changes right after edge 49 ----
        jam_en = 1'b1;
        frame_check(8'h02, 8'h03, 32'h0, 1'b1, 1'b0, 32'h1357_9BDF);
        frame_check(8'h05, 8'h03, 32'h0, 1'b1, 1'b0, 32'h0000_00A5);
        jam_en = 1'b0;

        // ---- 8: extra clocks with CS_N still low ----
        req_ready = 1'b1; req_error = 1'b0; rd_data = 32'hFEDC_BA99;
        v0 = n_valid; a0 = n_accept;
        for (i = 47; i >= 0; i = i - 1) begin
            CS_N = 1'b0;
            MOSI = (48'h02_09_0000_0000 >> i) & 1'b1;
            @(negedge CLK);
        end
        MOSI = 1'b0;
        repeat (8) @(negedge CLK);
        for (i = 39; i >= 0; i = i - 1) begin
            @(negedge CLK);
            last_bit = MISO;
        end
        chk(last_bit === 1'b1, "last reply bit");
        for (i = 0; i < 150; i = i + 1) begin           // more than one extra frame of clocks
            MOSI = $random(seed);
            @(negedge CLK);
            chk(MISO === last_bit, "last reply bit not held in HOLD");
        end
        chk(n_valid - v0 == 1 && n_accept - a0 == 1, "second request from extra clocks");
        CS_N = 1'b1; MOSI = 1'b0;
        @(negedge CLK);
        frame_check(8'h02, 8'h0A, 32'h0, 1'b1, 1'b0, 32'h600D_F00D);
        $display("read snapshot, extra clocks ....... done, errors so far: %0d", errors);

        // ---- 9a: reset in the middle of a frame (after 20 and after 60 edges) ----
        for (k = 0; k < 2; k = k + 1) begin
            v0 = n_valid;
            for (i = 0; i < (k ? 60 : 20); i = i + 1) begin
                CS_N = 1'b0;
                MOSI = 1'b1;
                @(negedge CLK);
            end
            RST_N = 1'b0;
            repeat (2) @(negedge CLK);
            chk(req_valid === 1'b0, "req_valid during reset");
            CS_N = 1'b1; MOSI = 1'b0;
            RST_N = 1'b1;
            @(negedge CLK);
            frame_check(8'h01, 8'h11, 32'h0000_001F, 1'b1, 1'b0, 32'h0);
        end
        // ---- 9b: reset held while a whole frame is sent: no request ----
        RST_N = 1'b0;
        v0 = n_valid;
        req_ready = 1'b1; req_error = 1'b0;
        host_frame(8'h01, 8'h00, 32'h1, st, rd);
        chk(n_valid == v0, "request while RST_N = 0");
        RST_N = 1'b1;
        @(negedge CLK);

        // ---- 9c: TEST_SCAN ----
        TEST_SCAN = 1'b1;
        v0 = n_valid;
        for (i = 0; i < 40; i = i + 1) begin
            scan_out = $random(seed);
            MOSI     = $random(seed);
            #1;
            chk(MISO === scan_out, "MISO != scan_out in scan mode");
            chk(scan_in === MOSI, "scan_in != MOSI");
            @(negedge CLK);
        end
        host_frame(8'h01, 8'h00, 32'h1, st, rd);        // a full frame in scan mode: nothing happens
        chk(n_valid == v0, "request while TEST_SCAN = 1");
        // scan_lock (key exists): nothing may come out of MISO in scan mode
        scan_lock = 1'b1;
        for (i = 0; i < 40; i = i + 1) begin
            scan_out = $random(seed);
            #1;
            chk(MISO === 1'b0, "scan data on MISO while scan_lock = 1");
            @(negedge CLK);
        end
        scan_lock = 1'b0;
        // scan mode entered in the middle of a frame, right before edge 49: no request
        TEST_SCAN = 1'b0;
        RST_N = 1'b0; repeat (2) @(negedge CLK); RST_N = 1'b1; @(negedge CLK);
        for (i = 47; i >= 0; i = i - 1) begin
            CS_N = 1'b0;
            MOSI = (48'h01_10_0000_0001 >> i) & 1'b1;
            @(negedge CLK);
        end
        TEST_SCAN = 1'b1;                               // the next rising edge would be edge 49
        repeat (4) @(negedge CLK);
        chk(n_valid == v0, "request when TEST_SCAN rises before edge 49");
        CS_N = 1'b1; MOSI = 1'b0;
        TEST_SCAN = 1'b0;
        scan_out  = 1'b1;
        // back to normal mode: reset first (block 01 rule), then normal traffic
        RST_N = 1'b0;
        repeat (2) @(negedge CLK);
        RST_N = 1'b1;
        @(negedge CLK);
        frame_check(8'h02, 8'h01, 32'h0, 1'b1, 1'b0, 32'h0000_0000);  // MISO must be TX, not scan_out = 1
        frame_check(8'h03, 8'h00, 32'h0000_FFFF, 1'b1, 1'b0, 32'h0);
        $display("reset and scan mode ............... done, errors so far: %0d", errors);

        // ---- 10: random frames ----
        for (n = 0; n < N_RANDOM; n = n + 1) begin
            r_op = ({$random(seed)} % 10 == 0) ? $random(seed) : (1 + ({$random(seed)} % 7));
            host_gap = {$random(seed)} % 3;
            frame_check(r_op, $random(seed), $random(seed),
                        ({$random(seed)} % 4 != 0), ({$random(seed)} % 5 == 0), $random(seed));
        end
        host_gap = 0;
        $display("random frames (%0d) ............... done, errors so far: %0d", N_RANDOM, errors);

        if (errors == 0)
            $display("PASS: tb_serial_if, %0d frames, %0d requests seen, %0d accepted, %0d checks, 0 errors",
                     host_frames, n_valid, n_accept, checks);
        else
            $display("FAIL: tb_serial_if, %0d errors in %0d checks", errors, checks);
        $finish;
    end

endmodule
