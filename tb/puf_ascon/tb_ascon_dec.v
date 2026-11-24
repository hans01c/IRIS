// ============================================================================
// tb_ascon_dec.v -- self-checking testbench for ascon_dec
//
// The testbench plays the controller: it loads a case from ascon_vectors.hex
// (written by ascon_golden.py), pulses asc_start, sends the AD and ciphertext
// blocks with the valid/ready handshake, and checks every plaintext block and
// tag_ok against the golden model.
//
// Cases in the vector file
//   1089 official-KAT inputs (AD 0..32 bytes x PT 0..32 bytes, the full grid of
//   LWC_AEAD_KAT_128_128.txt), chip-format cases (16-byte AD, 64-byte weight
//   image), and negative cases (one bit changed in the ciphertext, AD, tag,
//   nonce or key; every one must give tag_ok = 0).
//
// Tests
//   T1 reset values
//   T2 one chip-format case with no stalls: asc_done = 1 exactly 75 clock
//      edges after the edge that takes asc_start
//   T3 all cases: random stalls on the handshake, random padding style when a
//      stream ends on a full block (last flag on the full block, or an extra
//      0-byte block), random junk in unused bytes and on the inputs that must
//      be ignored, TEST_SCAN pulses on every third case
//   T4 TEST_SCAN = 1 after a case: asc_done / tag_ok hold, asc_start is ignored
//   T5 restart: asc_start in the middle of a case, then a full case
//   T6 reset in the middle of a case, then a full case
// Checks every cycle (exactly once per cycle; the testbench checks that
// too): no ready / valid while TEST_SCAN = 1, exactly one
// asc_pt_valid pulse per accepted non-empty ciphertext block, asc_pt changes
// only with that pulse, asc_done stays 0 until all blocks are accepted, no X
// on the control outputs after reset.
//
// Only top-level ports of ascon_dec are used, so the same file runs on the
// synthesized and APR netlists.
// Run in this folder after "python3 ascon_golden.py".
// Expected last line: "PASS: ... cases, ... checks, 0 errors".
// Any problem prints a line that starts with FAIL.
// ============================================================================
`timescale 1ns/1ps

module tb_ascon_dec;

    parameter SEED      = 1388;
    parameter VEC_DEPTH = 16384;    // must match ascon_golden.py --depth
    parameter TIMEOUT   = 3000;     // cycles per case

    // ---------------- DUT signals ----------------
    reg          CLK, RST_N, TEST_SCAN;
    reg          asc_start;
    reg  [127:0] key, asc_nonce, asc_tag_in;
    reg          asc_ad_valid, asc_ad_last, asc_ct_valid, asc_ct_last;
    reg  [127:0] asc_din;
    reg  [4:0]   asc_din_bytes;
    wire         asc_ready, asc_pt_valid, asc_done, tag_ok;
    wire [127:0] asc_pt;

    ascon_dec DUT (
        .CLK           (CLK),
        .RST_N         (RST_N),
        .TEST_SCAN     (TEST_SCAN),
        .asc_start     (asc_start),
        .key           (key),
        .asc_nonce     (asc_nonce),
        .asc_tag_in    (asc_tag_in),
        .asc_ad_valid  (asc_ad_valid),
        .asc_ad_last   (asc_ad_last),
        .asc_ct_valid  (asc_ct_valid),
        .asc_ct_last   (asc_ct_last),
        .asc_din       (asc_din),
        .asc_din_bytes (asc_din_bytes),
        .asc_ready     (asc_ready),
        .asc_pt_valid  (asc_pt_valid),
        .asc_pt        (asc_pt),
        .asc_done      (asc_done),
        .tag_ok        (tag_ok)
    );

    initial CLK = 1'b0;
    always #5 CLK = ~CLK;           // 10 ns in simulation (RTL / zero-delay netlist)

    // ---------------- vectors ----------------
    reg  [127:0] vec [0:VEC_DEPTH-1];
    integer      off [0:4095];      // start word of each case
    integer      ncases;

    // ---------------- bookkeeping ----------------
    integer seed;
    integer errors, checks, n_cases_run, n_bad_cases, n_blocks, n_pulses;
    integer cyc;

    // current case
    reg  [127:0] c_key, c_nonce, c_tag;
    integer      c_adlen, c_ctlen, c_ok;
    // block queue: what the testbench sends, in order
    reg  [127:0] q_data  [0:15];
    integer      q_bytes [0:15];
    reg          q_ct    [0:15];
    reg          q_last  [0:15];
    integer      qn, qi;
    // expected plaintext pulses
    reg  [127:0] e_pt    [0:15];
    integer      en, ei;

    // state carried across cycles for the monitors
    reg          pend;              // a pulse is owed (a CT block was accepted)
    reg          ct_fired_prev;     // a CT block was accepted in the previous cycle
    reg  [127:0] prev_pt;
    reg          running;           // inside a case (after asc_start)
    integer      clk_count;         // clock edges so far
    integer      last_mon;          // clk_count when monitor last ran

    initial clk_count = 0;
    always @(posedge CLK) clk_count = clk_count + 1;

    function [127:0] rand128;
        input dummy;
        begin
            rand128 = {$random(seed), $random(seed), $random(seed), $random(seed)};
        end
    endfunction

    function [127:0] byte_mask;     // bytes 0..n-1 = FF
        input integer n;
        integer b;
        begin
            byte_mask = 128'd0;
            for (b = 0; b < 16; b = b + 1)
                if (b < n) byte_mask[8*b +: 8] = 8'hFF;
        end
    endfunction

    // ------------------------------------------------------------------
    // Load case ci into c_* and build the block queue
    // style_b = 1: a stream that ends on a full block gets an extra 0-byte
    //              final block (CT always; AD only after at least one block)
    // style_b = 0: the full block itself carries the last flag
    // ------------------------------------------------------------------
    task load_case;
        input integer ci;
        input integer style_b;
        integer p, nad, nct, b, rem, n;
        reg [127:0] hdr;
        begin
            p   = off[ci];
            hdr = vec[p];
            c_adlen = hdr[15:0];
            c_ctlen = hdr[31:16];
            c_ok    = hdr[32];
            if (hdr[127:96] != ci) begin
                $display("FAIL: vector file out of step at case %0d", ci);
                errors = errors + 1;
            end
            c_key   = vec[p + 1];
            c_nonce = vec[p + 2];
            c_tag   = vec[p + 3];
            nad = c_adlen / 16 + 1;
            nct = c_ctlen / 16 + 1;
            qn = 0;
            en = 0;
            // AD
            if (c_adlen > 0) begin
                for (b = 0; b < c_adlen / 16; b = b + 1) begin
                    q_data[qn] = vec[p + 4 + b]; q_bytes[qn] = 16; q_ct[qn] = 0; q_last[qn] = 0; qn = qn + 1;
                end
                rem = c_adlen % 16;
                if (rem != 0) begin
                    q_data[qn] = vec[p + 4 + c_adlen / 16]; q_bytes[qn] = rem; q_ct[qn] = 0; q_last[qn] = 1; qn = qn + 1;
                end else if (style_b) begin
                    q_data[qn] = 128'd0; q_bytes[qn] = 0; q_ct[qn] = 0; q_last[qn] = 1; qn = qn + 1;
                end else begin
                    q_last[qn - 1] = 1;
                end
            end
            // CT, and the expected plaintext of every non-empty block
            for (b = 0; b < c_ctlen / 16; b = b + 1) begin
                q_data[qn] = vec[p + 4 + nad + b]; q_bytes[qn] = 16; q_ct[qn] = 1; q_last[qn] = 0; qn = qn + 1;
                e_pt[en] = vec[p + 4 + nad + nct + b]; en = en + 1;
            end
            rem = c_ctlen % 16;
            if (rem != 0 || c_ctlen == 0 || style_b) begin
                q_data[qn] = vec[p + 4 + nad + c_ctlen / 16]; q_bytes[qn] = rem; q_ct[qn] = 1; q_last[qn] = 1; qn = qn + 1;
                if (rem != 0) begin
                    e_pt[en] = vec[p + 4 + nad + nct + c_ctlen / 16]; en = en + 1;
                end
            end else begin
                q_last[qn - 1] = 1;
            end
            n = 0;
        end
    endtask

    // ------------------------------------------------------------------
    // Per-cycle monitors (called after the inputs of the cycle are set)
    // ------------------------------------------------------------------
    task monitor;
        begin
            if (clk_count == last_mon) begin
                $display("FAIL @%0t: testbench checked the same cycle twice", $time); errors = errors + 1;
            end
            last_mon = clk_count;
            checks = checks + 4;
            if ((^{asc_ready, asc_pt_valid, asc_done, tag_ok}) === 1'bx) begin
                $display("FAIL @%0t: X on a control output", $time); errors = errors + 1;
            end
            if (TEST_SCAN && (asc_ready || asc_pt_valid)) begin
                $display("FAIL @%0t: ready/valid while TEST_SCAN = 1", $time); errors = errors + 1;
            end
            if (!TEST_SCAN) begin
                if (asc_pt_valid !== pend) begin
                    $display("FAIL @%0t: asc_pt_valid = %b, expected %b", $time, asc_pt_valid, pend);
                    errors = errors + 1;
                end
                if (asc_pt_valid === 1'b1) begin
                    if (running) begin
                        if (ei >= en) begin
                            $display("FAIL @%0t: extra plaintext pulse", $time); errors = errors + 1;
                        end else if (asc_pt !== e_pt[ei]) begin
                            $display("FAIL @%0t: plaintext block %0d wrong\n  got  %h\n  want %h", $time, ei, asc_pt, e_pt[ei]);
                            errors = errors + 1;
                        end
                        ei = ei + 1;
                        checks = checks + 1;
                    end
                    n_pulses = n_pulses + 1;
                end
                pend = 1'b0;
            end
            if (asc_pt !== prev_pt && !ct_fired_prev && prev_pt !== 128'bx) begin
                $display("FAIL @%0t: asc_pt changed without an accepted block", $time); errors = errors + 1;
            end
            prev_pt = asc_pt;
        end
    endtask

    // ------------------------------------------------------------------
    // Run one case. abort_after > 0: stop after that many cycles (the next
    // run_case restarts the block with asc_start).
    // ------------------------------------------------------------------
    task run_case;
        input integer ci;
        input integer style_b;
        input integer stall_pct;
        input integer scan_pct;
        input integer abort_after;
        integer n, present, fire, finished;
        begin
            load_case(ci, style_b);
            qi = 0;
            ei = 0;
            n = 0;
            finished = 0;
            // The caller has already checked the current cycle (monitor runs
            // exactly once per cycle), so the start cycle is the next one.
            @(posedge CLK); #1;
            // start cycle: no block, inputs of this case
            key        = c_key;
            asc_tag_in = c_tag;
            asc_nonce  = c_nonce;
            asc_start  = 1'b1;
            TEST_SCAN  = 1'b0;
            asc_ad_valid = 1'b0; asc_ct_valid = 1'b0;
            asc_din = rand128(0); asc_din_bytes = $random(seed);
            #1;
            running = 1'b0;             // a pulse seen now belongs to the old case
            monitor;
            ct_fired_prev = 1'b0;
            @(posedge CLK); #1;
            running   = 1'b1;
            asc_start = 1'b0;
            while (!finished) begin
                n = n + 1;
                // ---- inputs of this cycle
                TEST_SCAN = (($random(seed) & 32'h7FFFFFFF) % 100) < scan_pct;
                asc_nonce = rand128(0);                      // must be ignored now
                present = (qi < qn) && ((($random(seed) & 32'h7FFFFFFF) % 100) >= stall_pct);
                if (present) begin
                    asc_din = q_data[qi];
                    if (q_bytes[qi] < 16)
                        asc_din = asc_din | (rand128(0) & ~byte_mask(q_bytes[qi]));   // junk in unused bytes
                    asc_din_bytes = q_bytes[qi];
                    asc_ad_valid  = !q_ct[qi];
                    asc_ct_valid  =  q_ct[qi];
                    asc_ad_last   = q_last[qi];
                    asc_ct_last   = q_last[qi];
                end else begin
                    asc_ad_valid  = 1'b0;
                    asc_ct_valid  = 1'b0;
                    asc_din       = rand128(0);
                    asc_din_bytes = $random(seed);
                    asc_ad_last   = $random(seed);
                    asc_ct_last   = $random(seed);
                end
                #1;
                // ---- checks of this cycle
                monitor;
                if (asc_done === 1'b1) begin
                    checks = checks + 1;
                    if (qi < qn) begin
                        $display("FAIL @%0t: case %0d done before all blocks were accepted", $time, ci);
                        errors = errors + 1;
                    end
                    finished = 1;
                end
                fire = present && (asc_ready === 1'b1);
                ct_fired_prev = fire && q_ct[qi];
                if (fire) begin
                    if (q_ct[qi] && q_bytes[qi] > 0) pend = 1'b1;
                    qi = qi + 1;
                    n_blocks = n_blocks + 1;
                end
                if (finished == 0 && abort_after > 0 && n >= abort_after) finished = 2;
                if (n > TIMEOUT) begin
                    $display("FAIL: case %0d timeout (qi=%0d of %0d)", ci, qi, qn);
                    errors = errors + 1;
                    finished = 3;
                end
                if (finished == 0) begin
                    @(posedge CLK); #1;
                end
            end
            // The inputs of the last cycle stay as they are until its clock
            // edge: on an abort, a block whose fire was just counted must
            // really reach the DUT.
            if (finished == 1) begin
                // the result
                checks = checks + 2;
                if (tag_ok !== c_ok[0]) begin
                    $display("FAIL: case %0d tag_ok = %b, expected %0d", ci, tag_ok, c_ok);
                    errors = errors + 1;
                end
                if (ei != en) begin
                    $display("FAIL: case %0d got %0d plaintext blocks, expected %0d", ci, ei, en);
                    errors = errors + 1;
                end
                n_cases_run = n_cases_run + 1;
                if (!c_ok) n_bad_cases = n_bad_cases + 1;
            end
            cyc = n;
            @(posedge CLK); #1;
            asc_ad_valid = 1'b0;
            asc_ct_valid = 1'b0;
            running = 1'b0;
            monitor;
            ct_fired_prev = 1'b0;
        end
    endtask

    task idle_cycles;
        input integer n;
        integer i;
        begin
            for (i = 0; i < n; i = i + 1) begin
                @(posedge CLK); #1;
                monitor;
                ct_fired_prev = 1'b0;
            end
        end
    endtask

    // ------------------------------------------------------------------
    // Main
    // ------------------------------------------------------------------
    integer ci, i, p, t, held_done, held_ok, lat;
    reg [127:0] hdr;

    initial begin
        seed = SEED;
        errors = 0; checks = 0; n_cases_run = 0; n_bad_cases = 0; n_blocks = 0; n_pulses = 0;
        pend = 1'b0; ct_fired_prev = 1'b0; running = 1'b0; prev_pt = 128'bx; last_mon = -1;
        RST_N = 1'b0; TEST_SCAN = 1'b0; asc_start = 1'b0;
        key = 128'd0; asc_nonce = 128'd0; asc_tag_in = 128'd0;
        asc_ad_valid = 1'b0; asc_ad_last = 1'b0; asc_ct_valid = 1'b0; asc_ct_last = 1'b0;
        asc_din = 128'd0; asc_din_bytes = 5'd0;

        $readmemh("ascon_vectors.hex", vec);
        ncases = vec[0][31:0];
        p = 1;
        for (ci = 0; ci < ncases; ci = ci + 1) begin
            off[ci] = p;
            hdr = vec[p];
            p = p + 4 + (hdr[15:0] / 16 + 1) + 2 * (hdr[31:16] / 16 + 1);
        end
        $display("loaded %0d cases (%0d words)", ncases, p);

        // ---------------- T1: reset ----------------
        @(posedge CLK); #1;
        @(posedge CLK); #1;
        RST_N = 1'b1;
        #1;
        checks = checks + 1;
        if (asc_ready !== 1'b0 || asc_pt_valid !== 1'b0 || asc_done !== 1'b0 || tag_ok !== 1'b0) begin
            $display("FAIL T1: outputs after reset ready=%b pt_valid=%b done=%b tag_ok=%b",
                     asc_ready, asc_pt_valid, asc_done, tag_ok);
            errors = errors + 1;
        end
        idle_cycles(3);
        $display("T1 reset: done (%0d errors so far)", errors);

        // ---------------- T2: chip format, no stalls, latency ----------------
        run_case(1089, 0, 0, 0, 0);
        lat = cyc;      // clock edges from the one that takes asc_start to the one that sets asc_done
        checks = checks + 1;
        if (lat != 75) begin
            $display("FAIL T2: latency asc_start -> asc_done = %0d cycles, expected 75", lat);
            errors = errors + 1;
        end
        $display("T2 chip format: latency %0d cycles (%0d errors so far)", lat, errors);

        // ---------------- T3: all cases ----------------
        for (ci = 0; ci < ncases; ci = ci + 1)
            run_case(ci, $random(seed) & 1, 30, (ci % 3 == 0) ? 5 : 0, 0);
        $display("T3 all %0d cases: done (%0d errors so far)", ncases, errors);

        // ---------------- T4: TEST_SCAN after a case ----------------
        run_case(1090, 0, 0, 0, 0);
        held_done = asc_done; held_ok = tag_ok;
        TEST_SCAN = 1'b1;
        asc_start = 1'b1;               // must be ignored
        for (t = 0; t < 5; t = t + 1) begin
            @(posedge CLK); #1;
            monitor;
            checks = checks + 1;
            if (asc_done !== held_done[0] || tag_ok !== held_ok[0] || asc_ready !== 1'b0) begin
                $display("FAIL T4: state changed under TEST_SCAN"); errors = errors + 1;
            end
        end
        asc_start = 1'b0;
        TEST_SCAN = 1'b0;
        idle_cycles(2);
        checks = checks + 1;
        if (asc_done !== held_done[0] || tag_ok !== held_ok[0]) begin
            $display("FAIL T4: asc_done / tag_ok lost after TEST_SCAN"); errors = errors + 1;
        end
        $display("T4 TEST_SCAN: done (%0d errors so far)", errors);

        // ---------------- T5: restart in the middle ----------------
        for (i = 0; i < 40; i = i + 1) begin
            ci = (($random(seed) & 32'h7FFFFFFF) % ncases);
            run_case(ci, $random(seed) & 1, 20, 0, 3 + (($random(seed) & 32'h7FFFFFFF) % 60));
            ci = (($random(seed) & 32'h7FFFFFFF) % ncases);
            run_case(ci, $random(seed) & 1, 20, 0, 0);
        end
        $display("T5 restart: done (%0d errors so far)", errors);

        // ---------------- T6: reset in the middle ----------------
        for (i = 0; i < 10; i = i + 1) begin
            ci = (($random(seed) & 32'h7FFFFFFF) % ncases);
            run_case(ci, 0, 20, 0, 3 + (($random(seed) & 32'h7FFFFFFF) % 60));
            RST_N = 1'b0;
            @(posedge CLK); #1;
            pend = 1'b0;                // reset also clears a pulse that was owed
            RST_N = 1'b1;
            #1;
            checks = checks + 1;
            if (asc_ready !== 1'b0 || asc_pt_valid !== 1'b0 || asc_done !== 1'b0 || tag_ok !== 1'b0) begin
                $display("FAIL T6: outputs after reset"); errors = errors + 1;
            end
            ct_fired_prev = 1'b1;       // asc_pt may hold anything now
            idle_cycles(2);
            ci = (($random(seed) & 32'h7FFFFFFF) % ncases);
            run_case(ci, 1, 20, 0, 0);
        end
        $display("T6 reset: done (%0d errors so far)", errors);

        if (errors == 0)
            $display("PASS: %0d cases (%0d with a bad tag), %0d blocks, %0d plaintext blocks, %0d checks, 0 errors",
                     n_cases_run, n_bad_cases, n_blocks, n_pulses, checks);
        else
            $display("FAIL: %0d errors (%0d checks)", errors, checks);
        $finish;
    end

endmodule
