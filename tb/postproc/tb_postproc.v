// ============================================================================
// tb_postproc.v -- self-checking testbench for postproc.v (block 13)
//
// The testbench plays the CI (raw_data / raw_valid), block 02 (bias, shift),
// the controller (request / response) and the output bank (out_wready).
// Part 1, directed:
//   * the team's example job (docs/cim-chip-guide/content/diagram.js):
//     Y = 16665, -7428, 343, 2239, 19675, -759, -951, 6490 with
//     bias 256, 100, -50, 100 and shift 7, 2, 2, 4 -> 132, 0, 73, 146, 155, 0, 0, 255
//   * positive / negative sums, bias crossing zero, shift 0 and 31,
//     clipping above 255, the two 33-bit extremes (no overflow in the add)
//   * handshake: the response comes one clock after the request and means the
//     byte was written; exactly one write per request; no second request
//     while a response is pending; response held during backpressure;
//     errors (raw not valid, bank not writable) write nothing
//   * job_init / invalidate_job / reset drop a pending response; TEST_SCAN
// Part 2, random: random data and random handshake stalls; the byte is
//   compared with a 64-bit integer reference and every output with a model.
// Only top-level ports are used. Expected last line: "PASS: tb_postproc ...".
// ============================================================================
`timescale 1ns/1ps

module tb_postproc;

    parameter SEED     = 1313;
    parameter N_RANDOM = 100000;

    reg         CLK, RST_N, TEST_SCAN, job_init, invalidate_job;
    reg  [31:0] raw_data, bias;
    reg         raw_valid;
    reg  [4:0]  shift;
    reg         post_req_valid, post_rsp_ready, out_wready;
    wire        post_req_ready, post_rsp_valid, post_rsp_error, out_we;
    wire [7:0]  out_wdata;

    postproc DUT (
        .CLK            (CLK),
        .RST_N          (RST_N),
        .TEST_SCAN      (TEST_SCAN),
        .job_init       (job_init),
        .invalidate_job (invalidate_job),
        .raw_data       (raw_data),
        .raw_valid      (raw_valid),
        .bias           (bias),
        .shift          (shift),
        .post_req_valid (post_req_valid),
        .post_req_ready (post_req_ready),
        .post_rsp_valid (post_rsp_valid),
        .post_rsp_error (post_rsp_error),
        .post_rsp_ready (post_rsp_ready),
        .out_wready     (out_wready),
        .out_wdata      (out_wdata),
        .out_we         (out_we)
    );

    initial CLK = 1'b0;
    always #5 CLK = ~CLK;

    integer seed, errors, checks, i, n, n_req, n_wr, n_rsp, n_err;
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

    // ---------------- reference arithmetic: 64-bit signed integers ----------------
    function [7:0] ref_u8;
        input [31:0] raw;
        input [31:0] b;
        input [4:0]  sh;
        reg signed [63:0] t;
        begin
            t = $signed(raw) + $signed(b);
            if (t < 0) t = 0;
            t = t >>> sh;
            ref_u8 = (t > 255) ? 8'd255 : t[7:0];
        end
    endfunction

    // ---------------- reference model of the handshake ----------------
    reg m_rsp, m_err, mon_en;
    wire m_run   = RST_N & ~TEST_SCAN;
    wire m_ready = m_run & ~m_rsp & ~invalidate_job & ~job_init;
    wire m_fire  = post_req_valid & m_ready;
    wire m_ok    = raw_valid & out_wready;

    always @(posedge CLK) begin
        if (mon_en) begin
            chk(post_req_ready === m_ready,                   "post_req_ready");
            chk(post_rsp_valid === (m_run & m_rsp),           "post_rsp_valid");
            chk(post_rsp_error === (m_run & m_rsp & m_err),   "post_rsp_error");
            chk(out_we         === (m_fire & m_ok),           "out_we");
            if (out_we === 1'b1) begin
                n_wr = n_wr + 1;
                chk(out_wdata === ref_u8(raw_data, bias, shift), "out_wdata");
            end
            if (m_fire) n_req = n_req + 1;
            if (post_rsp_valid === 1'b1 && post_rsp_ready === 1'b1) begin
                n_rsp = n_rsp + 1;
                if (post_rsp_error === 1'b1) n_err = n_err + 1;
            end
        end
        if (!RST_N) begin
            m_rsp = 1'b0; m_err = 1'b0;
        end else if (!TEST_SCAN) begin
            if (invalidate_job || job_init)            begin m_rsp = 1'b0; m_err = 1'b0; end
            else if (m_fire)                           begin m_rsp = 1'b1; m_err = ~m_ok; end
            else if (m_rsp && post_rsp_ready)          begin m_rsp = 1'b0; m_err = 1'b0; end
        end
    end

    // one value through the block with no stalls; checks the byte and the handshake order
    task one;
        input [31:0] raw;
        input [31:0] b;
        input [4:0]  sh;
        input [7:0]  exp;
        integer      w0;
        begin
            raw_data = raw; bias = b; shift = sh; raw_valid = 1'b1; out_wready = 1'b1;
            post_req_valid = 1'b1; post_rsp_ready = 1'b0;
            w0 = n_wr;
            #1;
            chk(post_req_ready === 1'b1 && out_we === 1'b1 && post_rsp_valid === 1'b0, "request clock");
            chk(out_wdata === exp, "directed byte");
            if (out_wdata !== exp && errors <= 10)
                $display("      raw %0d bias %0d shift %0d: got %0d, expected %0d",
                         $signed(raw), $signed(b), sh, out_wdata, exp);
            chk(exp === ref_u8(raw, b, sh), "testbench reference disagrees with the directed value");
            @(negedge CLK);
            post_req_valid = 1'b0; raw_data = ~raw; #1;       // the byte is stored: inputs may move
            chk(post_rsp_valid === 1'b1 && post_rsp_error === 1'b0 && out_we === 1'b0, "response clock");
            post_rsp_ready = 1'b1;
            @(negedge CLK);
            post_rsp_ready = 1'b0; #1;
            chk(post_rsp_valid === 1'b0 && post_req_ready === 1'b1, "after the response");
            chk(n_wr - w0 == 1, "writes per request");
        end
    endtask

    initial begin
        #900000000;
        $display("FAIL watchdog: simulation did not finish");
        $finish;
    end

    initial begin
        seed = SEED; errors = 0; checks = 0; n_req = 0; n_wr = 0; n_rsp = 0; n_err = 0;
        mon_en = 1'b0; m_rsp = 1'b0; m_err = 1'b0;
        RST_N = 1'b0; TEST_SCAN = 1'b0; job_init = 1'b0; invalidate_job = 1'b0;
        raw_data = 32'd0; bias = 32'd0; shift = 5'd0; raw_valid = 1'b0;
        post_req_valid = 1'b0; post_rsp_ready = 1'b0; out_wready = 1'b0;
        repeat (3) @(negedge CLK);
        RST_N = 1'b1; mon_en = 1'b1;
        @(negedge CLK);

        // ---------------- part 1: directed values ----------------
        // team example job
        one( 32'd16665,  32'd256, 5'd7, 8'd132);
        one(-32'd7428,   32'd100, 5'd2, 8'd0);
        one( 32'd343,   -32'd50,  5'd2, 8'd73);
        one( 32'd2239,   32'd100, 5'd4, 8'd146);
        one( 32'd19675,  32'd256, 5'd7, 8'd155);
        one(-32'd759,    32'd100, 5'd2, 8'd0);
        one(-32'd951,   -32'd50,  5'd2, 8'd0);
        one( 32'd6490,   32'd100, 5'd4, 8'd255);
        // zero, sign and bias crossing zero
        one( 32'd0,      32'd0,   5'd0, 8'd0);
        one( 32'd1,      32'd0,   5'd0, 8'd1);
        one(-32'd1,      32'd0,   5'd0, 8'd0);
        one(-32'd1,      32'd1,   5'd0, 8'd0);
        one(-32'd1,      32'd2,   5'd0, 8'd1);
        one( 32'd10,    -32'd10,  5'd0, 8'd0);
        one( 32'd10,    -32'd11,  5'd0, 8'd0);
        one( 32'd10,    -32'd9,   5'd0, 8'd1);
        one(-32'd100,    32'd355, 5'd0, 8'd255);
        // clip boundary and truncation
        one( 32'd255,    32'd0,   5'd0, 8'd255);
        one( 32'd256,    32'd0,   5'd0, 8'd255);
        one( 32'd254,    32'd0,   5'd0, 8'd254);
        one( 32'd511,    32'd0,   5'd1, 8'd255);
        one( 32'd509,    32'd0,   5'd1, 8'd254);          // 254.5 truncates to 254
        one( 32'h0001_0000, 32'd0, 5'd0, 8'd255);         // large values clip, they do not wrap
        one( 32'h0100_0000, 32'd0, 5'd0, 8'd255);
        one( 32'h4000_0000, 32'd0, 5'd8, 8'd255);
        one( 32'd127,    32'd0,   5'd7, 8'd0);            // 0.99 truncates to 0
        one( 32'd128,    32'd0,   5'd7, 8'd1);
        // shift 31 and the 33-bit extremes
        one( 32'h7FFF_FFFF, 32'd0,         5'd31, 8'd0);
        one( 32'h7FFF_FFFF, 32'd1,         5'd31, 8'd1);  // 2^31 >> 31
        one( 32'h7FFF_FFFF, 32'h7FFF_FFFF, 5'd31, 8'd1);  // (2^32 - 2) >> 31
        one( 32'h7FFF_FFFF, 32'h7FFF_FFFF, 5'd24, 8'd255);// 255.99 -> 255, not a wrapped value
        one( 32'h7FFF_FFFF, 32'h7FFF_FFFF, 5'd25, 8'd127);
        one( 32'h7FFF_FFFF, 32'h7FFF_FFFF, 5'd0,  8'd255);
        one( 32'h8000_0000, 32'h8000_0000, 5'd0,  8'd0);  // -2^32: negative, not wrapped to 0 by luck
        one( 32'h8000_0000, 32'h8000_0000, 5'd31, 8'd0);
        one( 32'h8000_0000, 32'h7FFF_FFFF, 5'd0,  8'd0);  // -1
        one( 32'h7FFF_FFFF, 32'h8000_0000, 5'd0,  8'd0);  // -1
        one( 32'h8000_0000, 32'h0000_0000, 5'd31, 8'd0);
        // dot-product extremes of the chip: 16 x 255 x 127 and 16 x 255 x -128
        one( 32'd518160,   32'd0,       5'd12, 8'd126);
        one(-32'd522240,   32'd522240,  5'd0,  8'd0);
        one(-32'd522240,   32'd522300,  5'd0,  8'd60);
        $display("directed values .................... done, errors so far: %0d", errors);

        // ---------------- part 1: handshake ----------------
        // response held during backpressure; no second request while it is pending
        raw_data = 32'd77; bias = 32'd0; shift = 5'd0; raw_valid = 1'b1; out_wready = 1'b1;
        post_req_valid = 1'b1; post_rsp_ready = 1'b0;
        @(negedge CLK);
        for (i = 0; i < 10; i = i + 1) begin
            #1; chk(post_rsp_valid === 1'b1 && post_req_ready === 1'b0 && out_we === 1'b0, "pending response");
            @(negedge CLK);
        end
        post_req_valid = 1'b0; post_rsp_ready = 1'b1; @(negedge CLK); post_rsp_ready = 1'b0;
        // errors: raw not valid, bank not writable
        raw_valid = 1'b0; post_req_valid = 1'b1; #1;
        chk(out_we === 1'b0, "write without raw_valid");
        @(negedge CLK); post_req_valid = 1'b0; #1;
        chk(post_rsp_valid === 1'b1 && post_rsp_error === 1'b1, "error response (raw_valid = 0)");
        post_rsp_ready = 1'b1; @(negedge CLK); post_rsp_ready = 1'b0;
        raw_valid = 1'b1; out_wready = 1'b0; post_req_valid = 1'b1; #1;
        chk(out_we === 1'b0, "write while the bank is not writable");
        @(negedge CLK); post_req_valid = 1'b0; #1;
        chk(post_rsp_valid === 1'b1 && post_rsp_error === 1'b1, "error response (out_wready = 0)");
        post_rsp_ready = 1'b1; @(negedge CLK); post_rsp_ready = 1'b0; #1;
        chk(post_rsp_valid === 1'b0 && post_rsp_error === 1'b0, "error not cleared");
        out_wready = 1'b1;
        // job_init, invalidate_job and reset drop a pending response
        post_req_valid = 1'b1; @(negedge CLK); post_req_valid = 1'b0;
        job_init = 1'b1; #1; chk(post_req_ready === 1'b0, "ready during job_init");
        @(negedge CLK); job_init = 1'b0; #1;
        chk(post_rsp_valid === 1'b0 && post_req_ready === 1'b1, "pending response after job_init");
        post_req_valid = 1'b1; @(negedge CLK); post_req_valid = 1'b0;
        invalidate_job = 1'b1; @(negedge CLK); invalidate_job = 1'b0; #1;
        chk(post_rsp_valid === 1'b0, "pending response after invalidate_job");
        post_req_valid = 1'b1; @(negedge CLK); post_req_valid = 1'b0;
        RST_N = 1'b0; @(negedge CLK); RST_N = 1'b1; #1;
        chk(post_rsp_valid === 1'b0, "pending response after reset");
        // TEST_SCAN: nothing accepted, nothing written, pending response hidden and kept
        post_req_valid = 1'b1; @(negedge CLK); post_req_valid = 1'b0;
        TEST_SCAN = 1'b1; post_req_valid = 1'b1; post_rsp_ready = 1'b1; #1;
        chk(post_req_ready === 1'b0 && post_rsp_valid === 1'b0 && out_we === 1'b0, "outputs in TEST_SCAN");
        repeat (2) @(negedge CLK);
        TEST_SCAN = 1'b0; post_req_valid = 1'b0; post_rsp_ready = 1'b0; #1;
        chk(post_rsp_valid === 1'b1, "pending response lost in TEST_SCAN");
        post_rsp_ready = 1'b1; @(negedge CLK); post_rsp_ready = 1'b0;
        $display("directed handshake ................. done, errors so far: %0d", errors);

        // ---------------- part 2: random ----------------
        for (n = 0; n < N_RANDOM; n = n + 1) begin
            case ({$random(seed)} % 6)
                0:       raw_data = $random(seed);
                1:       raw_data = {$random(seed)} % 1100000;                  // chip range, positive
                2:       raw_data = -({$random(seed)} % 1100000);               // chip range, negative
                3:       raw_data = ({$random(seed)} % 2000) - 1000;
                4:       raw_data = (({$random(seed)} % 2) ? 32'h7FFF_FFFF : 32'h8000_0000) ^ ({$random(seed)} % 4);
                default: raw_data = 32'd1 << ({$random(seed)} % 32);
            endcase
            case ({$random(seed)} % 5)
                0:       bias = $random(seed);
                1:       bias = ({$random(seed)} % 4000) - 2000;
                2:       bias = -raw_data + ({$random(seed)} % 600) - 300;      // around zero after the add
                3:       bias = 32'd0;
                default: bias = (({$random(seed)} % 2) ? 32'h7FFF_FFFF : 32'h8000_0000) ^ ({$random(seed)} % 4);
            endcase
            shift = ({$random(seed)} % 4 == 0) ? (({$random(seed)} % 2) ? 5'd31 : 5'd0) : $random(seed);
            raw_valid      = ({$random(seed)} % 12 != 0);
            out_wready     = ({$random(seed)} % 12 != 0);
            post_req_valid = ({$random(seed)} % 3 != 0);
            post_rsp_ready = ({$random(seed)} % 3 != 0);
            job_init       = ({$random(seed)} % 400 == 0);
            invalidate_job = ({$random(seed)} % 700 == 0);
            RST_N          = ({$random(seed)} % 3000 != 0);
            if ({$random(seed)} % 1100 == 0) TEST_SCAN = ~TEST_SCAN;
            @(negedge CLK);
        end
        post_req_valid = 1'b0; job_init = 1'b0; invalidate_job = 1'b0; RST_N = 1'b1; TEST_SCAN = 1'b0;
        post_rsp_ready = 1'b1;
        repeat (2) @(negedge CLK);
        $display("random ............................. done, errors so far: %0d", errors);

        if (errors == 0)
            $display("PASS: tb_postproc, %0d requests, %0d bytes written, %0d responses (%0d errors injected), %0d checks, 0 errors",
                     n_req, n_wr, n_rsp, n_err, checks);
        else
            $display("FAIL: tb_postproc, %0d errors in %0d checks", errors, checks);
        $finish;
    end

endmodule
