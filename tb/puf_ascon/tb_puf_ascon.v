// ============================================================================
// tb_puf_ascon.v -- testbench for puf_ascon (PUF control + ASCON core)
//
// The testbench plays the controller, the serial block (helper data) and the
// host. puf_array_model.v plays B08 + the weight SRAM in PUF mode with a
// noisy cell model. Every "power-up" is: reset, puf_start, wait for key_valid
// (or ecc_fail), then decrypt one weight batch that the host encrypted with
// the enrolled key K (16-byte AD + 64-byte weights, chip format).
// All files come from puf_golden.py (run it in this folder first).
//
// Tests
//   T1 reset values
//   T2 chip A, nominal noise (about 1% raw flips), 10 power-ups: right key,
//      224 evaluations (32 rows x E), weights right, tag_ok = 1
//   T3 chip A, hot (about 3% flips), 10 power-ups: same
//   T4 chip A, nominal, TEST_SCAN pulses during boot, 3 power-ups: same
//   T5 puf_start again after key_valid: no new evaluation, key unchanged
//   T6 chip A, stress (about 13.5% flips, the paper's raw rate), 10 power-ups:
//      counted only (the Python model predicts about half succeed)
//   T7 chip B with chip A's helper data, 3 power-ups: tag_ok = 0
//      (helper data is useless on another chip)
//   T8 chip A with tampered helper data (2 offset bits of one triple): tag_ok = 0
//   T9 helper data with too few stable bits: ecc_fail = 1, no key, and the
//      ASCON core does not accept a decryption
// Checks every cycle: before key_valid all ASCON outputs are 0; after it,
// asc_pt stays 0 until the first plaintext of a controller run (the KDF output
// K is never visible); no PUF request or helper read after the key is made
// or after ecc_fail; the model checks the request handshake.
// RTL only (not with +define+GATE): the internal key is compared with K.
// Only the first MAXP (20) failures are printed; all of them are counted.
// Expected last line: "PASS: ... power-ups ..., 0 errors".
// ============================================================================
`timescale 1ns/1ps

module tb_puf_ascon;

    parameter E       = 7;
    parameter SEED    = 1388;
    parameter TIMEOUT = 40000;     // cycles for one boot
    parameter MAXP    = 20;        // print only the first MAXP failures (keeps the log small)

    // ---------------- DUT signals ----------------
    reg          CLK, RST_N, TEST_SCAN, puf_start;
    wire         key_valid, ecc_fail, puf_busy;
    wire         puf_req_valid, puf_req_ready, puf_rsp_valid, puf_rsp_ready;
    wire [4:0]   puf_req_row;
    wire [15:0]  puf_rsp_data;
    wire         helper_valid, helper_ready;
    wire [15:0]  helper_data;
    reg          asc_start, asc_ad_valid, asc_ad_last, asc_ct_valid, asc_ct_last;
    reg  [127:0] asc_nonce, asc_tag_in, asc_din;
    reg  [4:0]   asc_din_bytes;
    wire         asc_ready, asc_pt_valid, asc_done, tag_ok;
    wire [127:0] asc_pt;

`ifdef GATE
    puf_ascon DUT (                 // the netlist has E fixed at synthesis (7)
`else
    puf_ascon #(.E(E)) DUT (
`endif
        .CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN),
        .puf_start(puf_start), .key_valid(key_valid), .ecc_fail(ecc_fail), .puf_busy(puf_busy),
        .puf_req_valid(puf_req_valid), .puf_req_row(puf_req_row), .puf_req_ready(puf_req_ready),
        .puf_rsp_valid(puf_rsp_valid), .puf_rsp_data(puf_rsp_data), .puf_rsp_ready(puf_rsp_ready),
        .helper_valid(helper_valid), .helper_data(helper_data), .helper_ready(helper_ready),
        .asc_start(asc_start), .asc_nonce(asc_nonce), .asc_tag_in(asc_tag_in),
        .asc_ad_valid(asc_ad_valid), .asc_ad_last(asc_ad_last),
        .asc_ct_valid(asc_ct_valid), .asc_ct_last(asc_ct_last),
        .asc_din(asc_din), .asc_din_bytes(asc_din_bytes),
        .asc_ready(asc_ready), .asc_pt_valid(asc_pt_valid), .asc_pt(asc_pt),
        .asc_done(asc_done), .tag_ok(tag_ok)
    );

    puf_array_model #(.SEED(SEED + 7)) PUF (
        .CLK(CLK), .RST_N(RST_N),
        .req_valid(puf_req_valid), .req_row(puf_req_row), .req_ready(puf_req_ready),
        .rsp_valid(puf_rsp_valid), .rsp_data(puf_rsp_data), .rsp_ready(puf_rsp_ready)
    );

    initial CLK = 1'b0;
    always #5 CLK = ~CLK;

    integer seed, errors, checks;

    // ---------------- helper data feeder (serial) ----------------
    reg  [15:0] hlp [0:63];
    reg  [6:0]  hidx;
    reg         hv, s_hfire, s_hrst;
    integer     hseed;
    assign helper_valid = hv;
    assign helper_data  = hlp[hidx[5:0]];
    initial begin hidx = 0; hv = 1'b0; hseed = SEED + 3; end
    always @(negedge CLK) begin
        s_hfire = hv && (helper_ready === 1'b1);
        s_hrst  = (RST_N !== 1'b1);
    end
    always @(posedge CLK) begin
        #1;
        if (s_hrst) begin
            hidx = 0; hv = 1'b0;
        end else begin
            if (s_hfire) begin hidx = hidx + 1; hv = 1'b0; end
            if (!hv && hidx < 64 && ((($random(hseed) & 32'h7FFFFFFF) % 100) >= 25)) hv = 1'b1;
        end
    end

    // ---------------- expected values ----------------
    reg  [127:0] ex [0:12];        // K, S, nonce, AD, CT0..3, tag, PT0..3
    reg  [127:0] pts [0:3];
    integer      npt;

    // ---------------- per-cycle monitor ----------------
    reg ext_pt_seen, mon_on;
    always @(negedge CLK) begin
        if (mon_on && RST_N === 1'b1) begin
            checks = checks + 1;
            if ((^{key_valid, ecc_fail, puf_busy}) === 1'bx) begin
                if (errors < MAXP) $display("FAIL @%0t: X on key_valid / ecc_fail / puf_busy = %b %b %b (asc_ready %b, asc_done %b, puf_req_valid %b, helper_ready %b)",
                                             $time, key_valid, ecc_fail, puf_busy, asc_ready, asc_done, puf_req_valid, helper_ready);
                errors = errors + 1;
            end
            if (key_valid !== 1'b1) begin
                if (asc_ready !== 1'b0 || asc_pt_valid !== 1'b0 || asc_done !== 1'b0 || tag_ok !== 1'b0 || asc_pt !== 128'd0) begin
                    if (errors < MAXP) $display("FAIL @%0t: ASCON output active before key_valid", $time); errors = errors + 1;
                end
            end else begin
                if (asc_pt_valid === 1'b1) ext_pt_seen = 1'b1;
                else if (!ext_pt_seen && asc_pt !== 128'd0) begin
                    if (errors < MAXP) $display("FAIL @%0t: asc_pt not 0 before the first plaintext (key material visible)", $time); errors = errors + 1;
                end
            end
            if ((key_valid === 1'b1 || ecc_fail === 1'b1) && (puf_req_valid === 1'b1 || helper_ready === 1'b1)) begin
                if (errors < MAXP) $display("FAIL @%0t: PUF request or helper read after the key was made", $time); errors = errors + 1;
            end
            if (asc_pt_valid === 1'b1 && key_valid === 1'b1) begin
                if (npt < 4) pts[npt] = asc_pt;
                npt = npt + 1;
            end
        end
    end

    // ---------------- tasks ----------------
    integer boot_cycles, evals;
    integer t, got, ptok, n_good, n_stress_ok, max_boot;

    task power_up;
        input [8*40-1:0] cells;
        input [8*40-1:0] hfile;
        input integer    scan_pct;
        integer n0;
        begin
            PUF.load_cells(cells);
            $readmemh(hfile, hlp);
            RST_N = 1'b0; puf_start = 1'b0; TEST_SCAN = 1'b0;
            asc_start = 1'b0; asc_ad_valid = 1'b0; asc_ct_valid = 1'b0;
            @(posedge CLK); #1;
            @(posedge CLK); #1;
            RST_N = 1'b1; ext_pt_seen = 1'b0;
            n0 = PUF.n_eval;
            @(posedge CLK); #1;
            puf_start = 1'b1;
            @(posedge CLK); #1;
            puf_start = 1'b0;
            boot_cycles = 0;
            while (key_valid !== 1'b1 && ecc_fail !== 1'b1 && boot_cycles < TIMEOUT) begin
                TEST_SCAN = ((($random(seed) & 32'h7FFFFFFF) % 100) < scan_pct);
                @(posedge CLK); #1;
                boot_cycles = boot_cycles + 1;
            end
            TEST_SCAN = 1'b0;
            if (boot_cycles >= TIMEOUT) begin
                if (errors < MAXP) $display("FAIL: boot timeout (%s)", cells); errors = errors + 1;
            end
            evals = PUF.n_eval - n0;
        end
    endtask

    // decrypt the weight batch; got = tag_ok, ptok = all 4 plaintext blocks right
    task run_batch;
        output integer got;
        output integer ptok;
        integer qi, n, present, k;
        begin
            npt = 0;
            asc_nonce = ex[2]; asc_tag_in = ex[8];
            asc_start = 1'b1;
            @(posedge CLK); #1;
            asc_start = 1'b0;
            qi = 0; n = 0; got = -1;
            while (got < 0 && n < 400) begin
                present = (qi < 5) && ((($random(seed) & 32'h7FFFFFFF) % 100) >= 20);
                asc_ad_valid = present && (qi == 0);
                asc_ct_valid = present && (qi > 0);
                asc_ad_last  = 1'b1;
                asc_ct_last  = (qi == 4);
                asc_din      = present ? ex[qi == 0 ? 3 : 3 + qi] : {$random(seed), $random(seed), $random(seed), $random(seed)};
                asc_din_bytes = 5'd16;
                #1;
                if (asc_done === 1'b1) got = tag_ok;
                if (present && asc_ready === 1'b1) qi = qi + 1;
                @(posedge CLK); #1;
                n = n + 1;
            end
            asc_ad_valid = 1'b0; asc_ct_valid = 1'b0;
            if (got < 0) begin
                if (errors < MAXP) $display("FAIL: decryption did not finish"); errors = errors + 1; got = 0;
            end
            ptok = (npt == 4);
            for (k = 0; k < 4; k = k + 1)
                if (k < npt && pts[k] !== ex[9 + k]) ptok = 0;
        end
    endtask

    // one normal power-up: right key expected
    task good_boot;
        input [8*40-1:0] cells;
        input integer    scan_pct;
        input [8*16-1:0] name;
        integer bgot, bptok;
        begin
            power_up(cells, "puf_helper_A.hex", scan_pct);
            checks = checks + 4;
            if (key_valid !== 1'b1 || ecc_fail !== 1'b0) begin
                if (errors < MAXP) $display("FAIL %s: key_valid = %b, ecc_fail = %b", name, key_valid, ecc_fail); errors = errors + 1;
            end
            if (evals != 32 * E) begin
                if (errors < MAXP) $display("FAIL %s: %0d PUF evaluations, expected %0d", name, evals, 32 * E); errors = errors + 1;
            end
`ifndef GATE
            if (DUT.u_puf.key !== ex[0]) begin
                if (errors < MAXP) $display("FAIL %s: internal key wrong\n  got  %h\n  want %h", name, DUT.u_puf.key, ex[0]); errors = errors + 1;
            end
`endif
            run_batch(bgot, bptok);
            if (bgot !== 1 || !bptok) begin
                if (errors < MAXP) $display("FAIL %s: tag_ok = %0d, weights %s", name, bgot, bptok ? "right" : "wrong"); errors = errors + 1;
            end
            n_good = n_good + 1;
        end
    endtask

    // ---------------- main ----------------

    initial begin
        seed = SEED; errors = 0; checks = 0; n_good = 0; n_stress_ok = 0; max_boot = 0;
        mon_on = 1'b0; npt = 0; ext_pt_seen = 1'b0;
        RST_N = 1'b0; TEST_SCAN = 1'b0; puf_start = 1'b0;
        asc_start = 1'b0; asc_ad_valid = 1'b0; asc_ad_last = 1'b0; asc_ct_valid = 1'b0; asc_ct_last = 1'b0;
        asc_nonce = 128'd0; asc_tag_in = 128'd0; asc_din = 128'd0; asc_din_bytes = 5'd0;
        $readmemh("puf_expect.hex", ex);

        // ---------------- T1 ----------------
        @(posedge CLK); #1; @(posedge CLK); #1;
        RST_N = 1'b1; #1;
        checks = checks + 1;
        if (key_valid !== 1'b0 || ecc_fail !== 1'b0 || puf_busy !== 1'b0 || asc_ready !== 1'b0 || asc_done !== 1'b0) begin
            if (errors < MAXP) $display("FAIL T1: outputs after reset: key_valid %b, ecc_fail %b, puf_busy %b, asc_ready %b, asc_done %b",
                                         key_valid, ecc_fail, puf_busy, asc_ready, asc_done);
            errors = errors + 1;
        end
        mon_on = 1'b1;
        $display("T1 reset: done (%0d errors so far)", errors);

        // ---------------- T2 ----------------
        for (t = 0; t < 10; t = t + 1) begin
            good_boot("puf_cells_A_nom.hex", 0, "T2 nominal");
            if (boot_cycles > max_boot) max_boot = boot_cycles;
        end
        $display("T2 nominal: 10 power-ups, boot up to %0d cycles (%0d errors so far)", max_boot, errors);

        // ---------------- T3 ----------------
        for (t = 0; t < 10; t = t + 1) good_boot("puf_cells_A_hot.hex", 0, "T3 hot");
        $display("T3 hot: 10 power-ups (%0d errors so far)", errors);

        // ---------------- T4 ----------------
        for (t = 0; t < 3; t = t + 1) good_boot("puf_cells_A_nom.hex", 5, "T4 TEST_SCAN");
        $display("T4 TEST_SCAN during boot: 3 power-ups (%0d errors so far)", errors);

        // ---------------- T5 ----------------
        t = PUF.n_eval;
        puf_start = 1'b1; @(posedge CLK); #1; puf_start = 1'b0;
        repeat (50) begin @(posedge CLK); #1; end
        checks = checks + 2;
        if (PUF.n_eval != t || key_valid !== 1'b1) begin
            if (errors < MAXP) $display("FAIL T5: puf_start after the key started the PUF again"); errors = errors + 1;
        end
        run_batch(got, ptok);
        if (got !== 1 || !ptok) begin if (errors < MAXP) $display("FAIL T5: key changed"); errors = errors + 1; end
        $display("T5 no re-entry: done (%0d errors so far)", errors);

        // ---------------- T6 ----------------
        for (t = 0; t < 10; t = t + 1) begin
            power_up("puf_cells_A_stress.hex", "puf_helper_A.hex", 0);
            if (key_valid === 1'b1) begin
                run_batch(got, ptok);
                if (got === 1 && ptok) n_stress_ok = n_stress_ok + 1;
                else if (got === 1) begin if (errors < MAXP) $display("FAIL T6: tag_ok = 1 with wrong weights"); errors = errors + 1; end
            end
        end
        $display("T6 stress (13.5%% raw flips): %0d / 10 power-ups made the right key (Python model: about 50%%) (%0d errors so far)", n_stress_ok, errors);

        // ---------------- T7 ----------------
        for (t = 0; t < 3; t = t + 1) begin
            power_up("puf_cells_B_nom.hex", "puf_helper_A.hex", 0);
            run_batch(got, ptok);
            checks = checks + 1;
            if (got !== 0) begin if (errors < MAXP) $display("FAIL T7: chip B decrypted chip A's weights"); errors = errors + 1; end
        end
        $display("T7 other chip: 3 power-ups, all rejected (%0d errors so far)", errors);

        // ---------------- T8 ----------------
        for (t = 0; t < 2; t = t + 1) begin
            power_up("puf_cells_A_nom.hex", "puf_helper_A_bad.hex", 0);
            run_batch(got, ptok);
            checks = checks + 1;
            if (got !== 0) begin if (errors < MAXP) $display("FAIL T8: tampered helper data still gave the key"); errors = errors + 1; end
        end
        $display("T8 tampered helper data: 2 power-ups, all rejected (%0d errors so far)", errors);

        // ---------------- T9 ----------------
        power_up("puf_cells_A_nom.hex", "puf_helper_A_short.hex", 0);
        checks = checks + 2;
        if (ecc_fail !== 1'b1 || key_valid !== 1'b0) begin
            if (errors < MAXP) $display("FAIL T9: ecc_fail = %b, key_valid = %b", ecc_fail, key_valid); errors = errors + 1;
        end
        asc_start = 1'b1; @(posedge CLK); #1; asc_start = 1'b0;
        asc_ct_valid = 1'b1; asc_din = ex[4]; asc_din_bytes = 5'd16; asc_ct_last = 1'b1;
        repeat (100) begin
            @(posedge CLK); #1;
            if (asc_ready !== 1'b0 || asc_done !== 1'b0) begin
                if (errors < MAXP) $display("FAIL T9: ASCON answered without a key"); errors = errors + 1;
            end
        end
        asc_ct_valid = 1'b0;
        $display("T9 too few bits: ecc_fail, ASCON locked (%0d errors so far)", errors);

        errors = errors + PUF.errors;
        if (errors == 0)
            $display("PASS: %0d power-ups with the right key, stress %0d/10, %0d evaluations, %0d checks, 0 errors",
                     n_good, n_stress_ok, PUF.n_eval, checks);
        else begin
            if (errors > MAXP)
                $display("(only the first %0d failures were printed)", MAXP);
            $display("FAIL: %0d errors (%0d checks, %0d model protocol errors)", errors, checks, PUF.errors);
        end
        $finish;
    end

endmodule
