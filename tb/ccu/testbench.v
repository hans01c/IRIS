// ============================================================================
// testbench.v -- self-checking testbench for ccu.v (ECE1388 CIM chip)
//
// Plain Verilog-2001 on purpose: the course Makefile compiles this same file
// for RTL (vlog -sv) and for post-synthesis / post-APR netlists (vlog).
// It only touches top-level ports, so it works on the gate-level netlist too.
//
// Before simulating, generate the vectors inside sim/:
//     python3 ccu_golden.py
// Then (course flow):  make compile_rtl ; make sim_rtl
// Expected last lines: "PASS: 10025 dots, 80231 accepted planes, 0 errors" and
// "Test Completed without Errors! :)". Any problem prints a line starting
// with "FAIL" (search the log for ^# PASS or FAIL).
// Optional negative test of the CCU's own checks: add +ccu_bad_ctrl to vsim;
// then two "ERROR ccu" lines must appear at the very end.
// ============================================================================
`timescale 1ns/1ps

module testbench;

    // ---------------- parameters ----------------
    parameter MAX_DOTS = 20000;     // capacity of the vector memories
    parameter SEED     = 1388;
    parameter EXP_DOTS = 10025;     // dots in the vectors from ccu_golden.py (25 directed + 10000 random)
    // accepted planes: 8 per dot in T6, plus T1 (8), T4 (3 + 8) and T5 (4 + 8)
    localparam EXP_PLANES = 8*EXP_DOTS + 8 + (3 + 8) + (4 + 8);
    // Writeback hold after the last plane (edge E): with the shortest phases in
    // the team job model (site/model.js), the low-half write request is accepted
    // at E+1, the high-half request at E+10 and dot_commit happens at E+18.
    // ccu_acc must stay stable for that whole time.
    localparam WB_HOLD = 18;

    // dot indices fixed by ccu_golden.py directed_cases()
    localparam DOT_MIN    = 1;      // -522240
    localparam DOT_MAX    = 2;      //  518160
    localparam DOT_WORKED = 6;      //      -1  (worked example in the guide)

    // ---------------- DUT signals ----------------
    reg          CLK, RST_N, TEST_SCAN;
    reg  [127:0] ci_prod_data;
    reg          ci_prod_valid, mac_en, acc_clear, ccu_first, ccu_sub;
    wire signed [31:0] ccu_acc;
    wire         ccu_prod_ready, mac_fire;

    ccu DUT (
        .CLK            (CLK),
        .RST_N          (RST_N),
        .TEST_SCAN      (TEST_SCAN),
        .ci_prod_data   (ci_prod_data),
        .ci_prod_valid  (ci_prod_valid),
        .mac_en         (mac_en),
        .acc_clear      (acc_clear),
        .ccu_first      (ccu_first),
        .ccu_sub        (ccu_sub),
        .ccu_acc        (ccu_acc),
        .ccu_prod_ready (ccu_prod_ready),
        .mac_fire       (mac_fire)
    );

    // ---------------- clock: 10 ns period (same as the course example) ----------------
    initial CLK = 1'b0;
    always #5 CLK = ~CLK;

    // ---------------- vectors from ccu_golden.py ----------------
    reg [127:0] planes [0:8*MAX_DOTS-1];
    reg [31:0]  expd   [0:MAX_DOTS-1];

    // ---------------- bookkeeping ----------------
    integer seed;
    integer errors;
    integer fire_count;     // all accepted planes
    integer ndots;          // dots checked in the main loop
    integer d, p;
    reg     stall_mode;     // 1 = random bubbles and mac_en drops
    reg     chk_proto;      // enable ready / mac_fire equation checks
    reg     chk_hold;       // enable "A holds without mac_fire" check
    reg     upd_allowed;    // set at posedge: an update of A was allowed at this edge
    reg signed [31:0] acc_prev;
    reg     hold_armed;
    reg     vec_end;

    // ======================================================================
    // Monitor 1 (posedge): handshake equations, count accepted planes
    // ======================================================================
    reg exp_ready;
    always @(posedge CLK) begin
        exp_ready = RST_N & ~TEST_SCAN & mac_en & ~acc_clear;
        if (chk_proto) begin
            if (ccu_prod_ready !== exp_ready) begin
                errors = errors + 1;
                $display("ERROR %0t: ccu_prod_ready=%b expected %b", $time, ccu_prod_ready, exp_ready);
            end
            if (mac_fire !== (ci_prod_valid & exp_ready)) begin
                errors = errors + 1;
                $display("ERROR %0t: mac_fire=%b expected %b", $time, mac_fire, ci_prod_valid & exp_ready);
            end
        end
        if (mac_fire === 1'b1) fire_count = fire_count + 1;
        // acc_clear only counts when not in TEST_SCAN (A is frozen in test mode)
        upd_allowed = (mac_fire === 1'b1) | ((acc_clear === 1'b1) && (TEST_SCAN === 1'b0)) | (RST_N !== 1'b1);
    end

    // ======================================================================
    // Monitor 2 (negedge): ccu_acc must not change unless the last edge allowed it
    // ======================================================================
    always @(negedge CLK) begin
        if (chk_hold && hold_armed && !upd_allowed && (ccu_acc !== acc_prev)) begin
            errors = errors + 1;
            $display("ERROR %0t: ccu_acc changed %0d -> %0d without mac_fire/acc_clear/reset",
                     $time, acc_prev, ccu_acc);
        end
        acc_prev   = ccu_acc;
        hold_armed = chk_hold;
    end

    // ======================================================================
    // Tasks
    // ======================================================================
    task check_acc;
        input signed [31:0] expv;
        input [8*32-1:0]    tag;
        begin
            if (ccu_acc !== expv) begin
                errors = errors + 1;
                if (errors <= 30)
                    $display("ERROR %0t [%0s]: ccu_acc=%0d expected %0d", $time, tag, ccu_acc, expv);
            end
        end
    endtask

    // all controls idle, garbage on the data bus (the CCU must ignore it)
    task drive_idle;
        begin
            ci_prod_valid = 1'b0;
            ci_prod_data  = {$random(seed), $random(seed), $random(seed), $random(seed)};
            mac_en        = 1'b0;
            acc_clear     = 1'b0;
            ccu_first     = 1'b0;
            ccu_sub       = 1'b0;
        end
    endtask

    // Present one plane and hold it (valid + data + metadata) until accepted.
    // Returns just after the posedge where mac_fire was 1.
    task send_plane;
        input [127:0] data;
        input         first;
        integer       bub;
        reg           fired;
        begin
            // optional bubbles before valid: valid=0, random data/metadata/mac_en
            bub = stall_mode ? ({$random(seed)} % 3) : 0;
            while (bub > 0) begin
                @(negedge CLK);
                drive_idle;
                mac_en    = {$random(seed)} % 2;
                ccu_first = {$random(seed)} % 2;
                ccu_sub   = ~ccu_first;
                bub = bub - 1;
            end
            // valid stays 1 with the same data until mac_fire
            fired = 1'b0;
            while (!fired) begin
                @(negedge CLK);
                ci_prod_valid = 1'b1;
                ci_prod_data  = data;
                ccu_first     = first;
                ccu_sub       = ~first;
                acc_clear     = 1'b0;
                mac_en        = stall_mode ? (({$random(seed)} % 4) != 0) : 1'b1;
                @(posedge CLK);
                if (mac_fire === 1'b1) fired = 1'b1;
            end
        end
    endtask

    // Run one complete dot (planes q7..q0) and check the result,
    // then hold it for the two 16-bit DOMEM writebacks (low, high).
    task run_dot;
        input integer di;
        integer pi, f0;
        reg signed [31:0] e;
        begin
            e  = expd[di];
            f0 = fire_count;
            for (pi = 0; pi < 8; pi = pi + 1)
                send_plane(planes[8*di + pi], (pi == 0));
            @(negedge CLK);                   // edge E has updated A
            drive_idle;
            check_acc(e, "dot result");
            if (fire_count - f0 != 8) begin
                errors = errors + 1;
                $display("ERROR %0t: dot %0d had %0d accepted planes, expected 8", $time, di, fire_count - f0);
            end
            repeat (WB_HOLD) begin            // E+1 .. E+18: both DOMEM writes and dot_commit
                @(negedge CLK);
                drive_idle;
                check_acc(e, "writeback hold");
            end
        end
    endtask

    // ======================================================================
    // Main sequence
    // ======================================================================
    initial begin
        seed = SEED; errors = 0; fire_count = 0; ndots = 0;
        stall_mode = 1'b0; chk_proto = 1'b0; chk_hold = 1'b0;
        upd_allowed = 1'b1; hold_armed = 1'b0; acc_prev = 0; vec_end = 1'b0;

        $readmemh("ccu_planes.hex",   planes);
        $readmemh("ccu_expected.hex", expd);
        if ((^expd[0] === 1'bx) || (^planes[0] === 1'bx)) begin
            $display("FAIL: ccu_planes.hex or ccu_expected.hex not found or empty. Run: python3 ccu_golden.py");
            $finish;
        end

        // ---- reset ----
        RST_N = 1'b0; TEST_SCAN = 1'b0;
        drive_idle;
        repeat (2) @(posedge CLK);
        @(negedge CLK);
        RST_N = 1'b1;
        @(negedge CLK);
        check_acc(-32'sd4080, "after reset (A=0)");
        chk_proto = 1'b1;
        chk_hold  = 1'b1;

        // ---- T1: worked example, no stalls ----
        run_dot(DOT_WORKED);

        // ---- T2: TEST_SCAN=1 blocks ready; A frozen ----
        @(negedge CLK);
        TEST_SCAN = 1'b1; ci_prod_valid = 1'b1; mac_en = 1'b1; ccu_first = 1'b1; ccu_sub = 1'b0;
        @(posedge CLK);
        if (mac_fire !== 1'b0) begin errors = errors + 1; $display("ERROR: mac_fire during TEST_SCAN"); end
        @(negedge CLK);
        check_acc(-32'sd1, "TEST_SCAN freeze");

        // ---- T2b: TEST_SCAN=1 also blocks acc_clear; A still frozen ----
        acc_clear = 1'b1;
        @(posedge CLK);
        if (mac_fire !== 1'b0) begin errors = errors + 1; $display("ERROR: mac_fire during TEST_SCAN+acc_clear"); end
        @(negedge CLK);
        check_acc(-32'sd1, "TEST_SCAN blocks acc_clear");
        TEST_SCAN = 1'b0; drive_idle;

        // ---- T3: acc_clear blocks ready and clears A ----
        @(negedge CLK);
        ci_prod_valid = 1'b1; mac_en = 1'b1; acc_clear = 1'b1; ccu_first = 1'b1; ccu_sub = 1'b0;
        @(posedge CLK);
        if (mac_fire !== 1'b0) begin errors = errors + 1; $display("ERROR: mac_fire during acc_clear"); end
        @(negedge CLK);
        drive_idle;
        check_acc(-32'sd4080, "after acc_clear");

        // ---- T4: reset in the middle of a dot, then a full dot ----
        stall_mode = 1'b0;
        for (p = 0; p < 3; p = p + 1) send_plane(planes[8*DOT_MIN + p], (p == 0));
        chk_hold = 1'b0;                      // skip the hold monitor around the reset
        @(negedge CLK);
        drive_idle;
        RST_N = 1'b0;                         // synchronous: A clears at the next rising edge
        @(negedge CLK);                       // check one clock later (safe with SDF delays too)
        check_acc(-32'sd4080, "sync reset mid-dot");
        RST_N = 1'b1;
        @(negedge CLK);
        chk_hold = 1'b1;
        run_dot(DOT_MIN);

        // ---- T5: acc_clear in the middle of a dot, then a full dot ----
        for (p = 0; p < 4; p = p + 1) send_plane(planes[8*DOT_MAX + p], (p == 0));
        @(negedge CLK);
        drive_idle; acc_clear = 1'b1;
        @(negedge CLK);
        drive_idle;
        check_acc(-32'sd4080, "acc_clear mid-dot");
        run_dot(DOT_MAX);

        // ---- T6: every vector; first 200 back-to-back, then random stalls ----
        for (d = 0; d < MAX_DOTS; d = d + 1) begin
            if (!vec_end) begin
                if (^expd[d] === 1'bx) begin
                    vec_end = 1'b1;
                end else begin
                    stall_mode = (d >= 200);
                    run_dot(d);
                    ndots = ndots + 1;
                    if (stall_mode && ({$random(seed)} % 3 == 0)) begin   // optional clear between dots
                        @(negedge CLK);
                        drive_idle; acc_clear = 1'b1;
                        @(negedge CLK);
                        drive_idle;
                        check_acc(-32'sd4080, "acc_clear between dots");
                    end
                end
            end
        end

        // ---- summary: the run must cover every vector ----
        @(negedge CLK);
        if (ndots != EXP_DOTS) begin
            errors = errors + 1;
            $display("ERROR: ran %0d dots, expected %0d (vector file short or damaged?)", ndots, EXP_DOTS);
        end
        if (fire_count != EXP_PLANES) begin
            errors = errors + 1;
            $display("ERROR: %0d accepted planes, expected %0d", fire_count, EXP_PLANES);
        end
        if (errors == 0) begin
            $display("PASS: %0d dots, %0d accepted planes, 0 errors", ndots, fire_count);
            $display("Test Completed without Errors! :)");
        end else begin
            $display("FAIL: %0d errors (%0d dots run)", errors, ndots);
            $display("Test Completed WITH Errors! :(");
        end

        // ---- optional negative test (+ccu_bad_ctrl): break the controller
        //      contract on purpose; the CCU's checks must print two lines
        //      "ERROR ccu ...". Not part of PASS/FAIL above.
        if ($test$plusargs("ccu_bad_ctrl")) begin
            $display("NEGATIVE TEST: expect two 'ERROR ccu' lines below");
            chk_proto = 1'b0; chk_hold = 1'b0;
            @(negedge CLK);
            drive_idle; acc_clear = 1'b1;            // start a new dot
            @(negedge CLK);
            ci_prod_valid = 1'b1; ci_prod_data = planes[0]; acc_clear = 1'b0;
            mac_en = 1'b1; ccu_first = 1'b1; ccu_sub = 1'b1;   // both 1: not opposite
            @(negedge CLK);
            drive_idle; acc_clear = 1'b1;            // start a new dot again
            @(negedge CLK);
            ci_prod_valid = 1'b1; ci_prod_data = planes[1]; acc_clear = 1'b0;
            mac_en = 1'b1; ccu_first = 1'b0; ccu_sub = 1'b1;   // q6..q0 plane without q7
            @(negedge CLK);
            drive_idle;
            @(negedge CLK);
            $display("NEGATIVE TEST: done");
        end
        $finish;
    end

    // watchdog
    initial begin
        #50000000;
        $display("FAIL: TIMEOUT, simulation did not finish");
        $finish;
    end

endmodule
