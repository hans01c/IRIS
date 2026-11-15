// ============================================================================
// tb_ccu_ci.v -- end-to-end testbench for ccu_ci (CIM interface + CCU)
//
// The testbench plays the controller and runs whole jobs the way the team
// controller does (block 03 page):
//   job_init; load 32 weight rows (WS WRITE) and 16 activation rows
//   (DAMEM WRITE, row k = {A1[k], A0[k]}); then for each of the 8 slots
//   (j = slot[1:0], g = slot[2]):
//     acc_clear;
//     for q = 7..0: WS READ row {j, q}; DAMEM COMPUTE group g, accepted in
//                   MAC_WAIT together with the CCU (mac_en = 1,
//                   ci_rsp_ready = ccu_prod_ready, ccu_first at q7,
//                   ccu_sub at q6..q0);
//     DOMEM WRITE low half {slot, 0}, then high half {slot, 1};
//   finally the 8 results are read back (low, then high) and raw_data is
//   compared with the direct sum  sum_k A_g[k] (U8) * W_j[k] (S8).
// periph_stub.v plays block 08 and the arrays (DAMEM AND + inverting Group
// MUX); with +define+REAL_PERIPH it is block 08's periph_ctrl.v (periph_real.v).
//
// Job 0 is directed (no stalls): slot 0 = 16 x 255 x (-128) = -522240 and
// slot 1 = 16 x 255 x 127 = 518160 (the two extremes). Jobs 1..N_JOBS are
// random, with random waits on every handshake and in the periphery.
//
// Only top-level ports of ccu_ci are used, so the same file runs on the
// synthesized netlist (course flow: make compile_rtl / sim_rtl and
// make compile_post_synth / sim_post_synth, with TB_TOP=tb_ccu_ci).
// Expected last line: "PASS: 488 dot products, ... checks, 0 errors".
// Any problem prints a line that starts with FAIL, PERR or "ERROR ccu".
// ============================================================================
`timescale 1ns/1ps

module tb_ccu_ci;

    parameter SEED    = 2026;
    parameter N_JOBS  = 60;
    parameter TIMEOUT = 200;

    localparam [1:0] T_WS = 2'b00, T_DA = 2'b01, T_DM = 2'b10;
    localparam [1:0] OP_RD = 2'b00, OP_WR = 2'b01, OP_CMP = 2'b10;

    // ---------------- DUT signals ----------------
    reg          CLK, RST_N, TEST_SCAN, job_init, invalidate_job;
    reg          ci_req_valid, ci_rsp_ready;
    reg  [1:0]   ci_target, ci_op;
    reg          mac_en, acc_clear, ccu_first, ccu_sub;
    reg  [4:0]   ws_addr;
    reg  [3:0]   da_row, dm_addr;
    reg          g;
    reg  [15:0]  host_w_data, fmt_row_data;
    wire         ci_req_ready, ci_idle, ci_rsp_valid, ci_rsp_error;
    wire         ccu_prod_ready, mac_fire;
    wire [31:0]  raw_data;
    wire         raw_valid;
    wire         m_req_valid, m_req_ready, m_idle;
    wire [1:0]   m_target, m_op;
    wire [4:0]   m_addr;
    wire [15:0]  m_wdata;
    wire         m_rsp_valid, m_rsp_error, m_quiescent, m_rsp_ready;
    wire [127:0] m_rdata;
    wire         grp_sel;
    reg          stall_en, inject_err;

    ccu_ci DUT (
        .CLK            (CLK),
        .RST_N          (RST_N),
        .TEST_SCAN      (TEST_SCAN),
        .job_init       (job_init),
        .invalidate_job (invalidate_job),
        .ci_req_valid   (ci_req_valid),
        .ci_target      (ci_target),
        .ci_op          (ci_op),
        .ci_req_ready   (ci_req_ready),
        .ci_idle        (ci_idle),
        .ci_rsp_valid   (ci_rsp_valid),
        .ci_rsp_error   (ci_rsp_error),
        .ci_rsp_ready   (ci_rsp_ready),
        .mac_en         (mac_en),
        .acc_clear      (acc_clear),
        .ccu_first      (ccu_first),
        .ccu_sub        (ccu_sub),
        .ccu_prod_ready (ccu_prod_ready),
        .mac_fire       (mac_fire),
        .ws_addr        (ws_addr),
        .da_row         (da_row),
        .dm_addr        (dm_addr),
        .g              (g),
        .host_w_data    (host_w_data),
        .fmt_row_data   (fmt_row_data),
        .raw_data       (raw_data),
        .raw_valid      (raw_valid),
        .m_req_valid    (m_req_valid),
        .m_req_ready    (m_req_ready),
        .m_idle         (m_idle),
        .m_target       (m_target),
        .m_op           (m_op),
        .m_addr         (m_addr),
        .m_wdata        (m_wdata),
        .m_rsp_valid    (m_rsp_valid),
        .m_rsp_error    (m_rsp_error),
        .m_quiescent    (m_quiescent),
        .m_rdata        (m_rdata),
        .m_rsp_ready    (m_rsp_ready)
    );

`ifdef REAL_PERIPH
    periph_real U_PERIPH (                          // block 08 periph_ctrl.v + array models
`else
    periph_stub #(.SEED(SEED + 1)) U_PERIPH (       // behavioural block 08 with random waits
`endif
        .CLK         (CLK),
        .RST_N       (RST_N),
        .TEST_SCAN   (TEST_SCAN),
        .m_req_valid (m_req_valid),
        .m_target    (m_target),
        .m_op        (m_op),
        .m_addr      (m_addr),
        .m_wdata     (m_wdata),
        .m_req_ready (m_req_ready),
        .m_idle      (m_idle),
        .m_rsp_ready (m_rsp_ready),
        .m_rsp_valid (m_rsp_valid),
        .m_rsp_error (m_rsp_error),
        .m_quiescent (m_quiescent),
        .m_rdata     (m_rdata),
        .grp_sel     (grp_sel),
        .stall_en    (stall_en),
        .inject_err  (inject_err)
    );

    // ---------------- clock: 10 ns period ----------------
    initial CLK = 1'b0;
    always #5 CLK = ~CLK;

    // ---------------- job data and expected results ----------------
    reg [7:0]         act  [0:31];      // act[16*g + k]  = A_g[k]  (U8)
    reg [7:0]         wgt  [0:63];      // wgt[16*j + k]  = W_j[k]  (S8)
    reg signed [31:0] gold [0:7];       // expected result of each slot

    // ---------------- bookkeeping ----------------
    integer seed, errors, checks, ntxn, ndots, nmac_exp, nmac, i, jb;
    reg     mon_en;

    task chk;
        input            cond;
        input [8*64-1:0] msg;
        begin
            checks = checks + 1;
            if (cond !== 1'b1) begin
                errors = errors + 1;
                if (errors <= 30) $display("FAIL t=%0t %0s", $time, msg);
            end
        end
    endtask

    // ---- A: drive a request, wait until accepted, then change every source.
    //      Starts and ends at a negedge.
    task req;
        input [1:0]  t, op;
        input [4:0]  a;         // WS row; DAMEM row; COMPUTE g in a[0]; DOMEM {slot, half}
        input [15:0] wd;
        reg          fired;
        integer      w;
        begin
            if (stall_en) repeat ({$random(seed)} % 4) @(negedge CLK);
            ci_target    = t;
            ci_op        = op;
            ws_addr      = a;
            da_row       = a[3:0];
            dm_addr      = a[3:0];
            g            = a[0];
            host_w_data  = wd;
            fmt_row_data = wd;
            ci_req_valid = 1'b1;
            fired = 1'b0;
            w = 0;
            while (!fired && w < TIMEOUT) begin
                if (ci_req_ready === 1'b1) fired = 1'b1;   // A happens at the next posedge
                @(negedge CLK);
                w = w + 1;
            end
            chk(fired, "request not accepted");
            ci_req_valid = 1'b0;
            ci_target    = $random(seed);
            ci_op        = $random(seed);
            ws_addr      = $random(seed);
            da_row       = $random(seed);
            dm_addr      = $random(seed);
            g            = $random(seed);
            host_w_data  = $random(seed);
            fmt_row_data = $random(seed);
            ntxn = ntxn + 1;
        end
    endtask

    // ---- D for a non-COMPUTE command: wait, check, accept after 0..3 clocks
    task rsp;
        integer w;
        begin
            w = 0;
            while (ci_rsp_valid !== 1'b1 && w < TIMEOUT) begin
                @(negedge CLK);
                w = w + 1;
            end
            chk(ci_rsp_valid === 1'b1 && ci_rsp_error === 1'b0, "response missing or error");
            chk(mac_fire === 1'b0, "mac_fire outside a COMPUTE");
            if (stall_en) repeat ({$random(seed)} % 4) @(negedge CLK);
            ci_rsp_ready = 1'b1;
            @(negedge CLK);
            ci_rsp_ready = 1'b0;
        end
    endtask

    task txn;
        input [1:0]  t, op;
        input [4:0]  a;
        input [15:0] wd;
        begin
            req(t, op, a, wd);
            rsp;
        end
    endtask

    // ---- one weight plane: COMPUTE, accepted together with the CCU
    task compute;
        input gg;
        input first;
        integer w;
        begin
            ccu_first = first;
            ccu_sub   = !first;
            req(T_DA, OP_CMP, {4'b0000, gg}, 16'd0);
            // MAC_WAIT (controller rule): mac_en = 1 and
            // ci_rsp_ready = ci_rsp_error | ccu_prod_ready. The controller may
            // reach MAC_WAIT 0..3 clocks late.
            if (stall_en) repeat ({$random(seed)} % 4) @(negedge CLK);
            mac_en       = 1'b1;
            ci_rsp_ready = 1'b1;            // = ccu_prod_ready, since acc_clear = 0
            #1;                             // let ccu_prod_ready / mac_fire follow mac_en before checking
            w = 0;
            while (ci_rsp_valid !== 1'b1 && w < TIMEOUT) begin
                chk(mac_fire === 1'b0, "mac_fire before the COMPUTE response");
                @(negedge CLK);
                w = w + 1;
            end
            chk(ci_rsp_valid === 1'b1 && ci_rsp_error === 1'b0, "COMPUTE response missing or error");
            chk(ccu_prod_ready === 1'b1 && mac_fire === 1'b1, "no mac_fire with the COMPUTE response");
            @(negedge CLK);                 // response accepted, A updated at this posedge
            mac_en       = 1'b0;
            ci_rsp_ready = 1'b0;
            nmac_exp = nmac_exp + 1;
        end
    endtask

    // ---- one slot: 8 planes, then the two DOMEM writes
    task dot_slot;
        input [2:0] s;
        integer q;
        begin
            acc_clear = 1'b1;
            @(negedge CLK);
            acc_clear = 1'b0;
            for (q = 7; q >= 0; q = q - 1) begin
                txn(T_WS, OP_RD, {s[1:0], q[2:0]}, 16'd0);      // weight bits W_j[k][q] -> weight lines
                compute(s[2], q == 7);
            end
            txn(T_DM, OP_WR, {1'b0, s, 1'b0}, 16'd0);           // ccu_acc[15:0]
            txn(T_DM, OP_WR, {1'b0, s, 1'b1}, 16'd0);           // ccu_acc[31:16]
            ndots = ndots + 1;
        end
    endtask

    // ---- load the job data into the arrays
    task load_job;
        integer    jj, qq, kk;
        reg [15:0] row;
        begin
            for (jj = 0; jj < 4; jj = jj + 1)
                for (qq = 0; qq < 8; qq = qq + 1) begin
                    for (kk = 0; kk < 16; kk = kk + 1) row[kk] = wgt[16*jj + kk][qq];
                    txn(T_WS, OP_WR, {jj[1:0], qq[2:0]}, row);
                end
            for (kk = 0; kk < 16; kk = kk + 1)
                txn(T_DA, OP_WR, {1'b0, kk[3:0]}, {act[16 + kk], act[kk]});
        end
    endtask

    // ---- expected results: sum_k A_g[k] * W_j[k]
    task make_gold;
        integer s, kk, sum, ai, wi;
        begin
            for (s = 0; s < 8; s = s + 1) begin
                sum = 0;
                for (kk = 0; kk < 16; kk = kk + 1) begin
                    ai  = act[16*s[2] + kk];                 // U8, zero-extended
                    wi  = $signed(wgt[16*s[1:0] + kk]);      // S8, sign-extended
                    sum = sum + ai * wi;
                end
                gold[s] = sum;
            end
        end
    endtask

    // ---- read the 8 results back and compare
    task post_check;
        integer s;
        begin
            for (s = 0; s < 8; s = s + 1) begin
                txn(T_DM, OP_RD, {1'b0, s[2:0], 1'b0}, 16'd0);
                txn(T_DM, OP_RD, {1'b0, s[2:0], 1'b1}, 16'd0);
                chk(raw_valid === 1'b1 && raw_data === gold[s], "dot product wrong");
                if (raw_data !== gold[s] && errors <= 10)
                    $display("      slot %0d: got %0d, expected %0d", s, $signed(raw_data), gold[s]);
            end
        end
    endtask

    task run_job;
        integer s;
        begin
            make_gold;
            job_init = 1'b1;
            @(negedge CLK);
            job_init = 1'b0;
            load_job;
            for (s = 0; s < 8; s = s + 1) dot_slot(s);
            post_check;
        end
    endtask

    // ------------------------------------------------------------------
    // Continuous checks, sampled at every posedge (values before the edge)
    // ------------------------------------------------------------------
    always @(posedge CLK) begin
        if (mon_en && RST_N === 1'b1 && TEST_SCAN === 1'b0) begin
            chk(ci_req_ready === ci_idle, "ci_req_ready != ci_idle");
            chk(ccu_prod_ready === (mac_en & ~acc_clear), "ccu_prod_ready != mac_en & ~acc_clear");
            chk(mac_fire !== 1'b1 || (ci_rsp_valid === 1'b1 && ci_rsp_ready === 1'b1),
                "mac_fire without the COMPUTE response being accepted");
            if (mac_fire === 1'b1) nmac = nmac + 1;
        end
    end

    // watchdog
    initial begin
        #100000000;
        $display("FAIL watchdog: simulation did not finish");
        $finish;
    end

    // ------------------------------------------------------------------
    // Main sequence
    // ------------------------------------------------------------------
    initial begin
        seed = SEED; errors = 0; checks = 0; ntxn = 0; ndots = 0; nmac_exp = 0; nmac = 0;
        mon_en = 1'b0;
        RST_N = 1'b0; TEST_SCAN = 1'b0; job_init = 1'b0; invalidate_job = 1'b0;
        ci_req_valid = 1'b0; ci_rsp_ready = 1'b0; ci_target = 2'd0; ci_op = 2'd0;
        mac_en = 1'b0; acc_clear = 1'b0; ccu_first = 1'b0; ccu_sub = 1'b0;
        ws_addr = 5'd0; da_row = 4'd0; dm_addr = 4'd0; g = 1'b0;
        host_w_data = 16'd0; fmt_row_data = 16'd0;
        stall_en = 1'b0; inject_err = 1'b0;
`ifdef REAL_PERIPH
        $display("block 08: periph_real (periph_ctrl.v + array models)");
`else
        $display("block 08: periph_stub (behavioural, random waits)");
`endif

        // ---------------- reset ----------------
        repeat (3) @(negedge CLK);
        mon_en = 1'b1;
        repeat (2) @(negedge CLK);
        RST_N = 1'b1;
        @(negedge CLK);
        chk(ci_idle === 1'b1 && raw_valid === 1'b0 && mac_fire === 1'b0 && ci_rsp_valid === 1'b0,
            "state after reset");

        // ---------------- job 0: directed corners, no stalls ----------------
        for (i = 0; i < 16; i = i + 1) begin
            act[i]      = 8'd255;                       // group 0: all 255
            act[16 + i] = 17 * i;                       // group 1: 0, 17, ..., 255
            wgt[i]      = 8'h80;                        // j = 0: all -128
            wgt[16 + i] = 8'h7F;                        // j = 1: all 127
            wgt[32 + i] = i[0] ? 8'h80 : 8'h7F;         // j = 2: 127, -128, ...
            wgt[48 + i] = i - 8;                        // j = 3: -8 .. 7
        end
        make_gold;
        chk(gold[0] == -522240 && gold[1] == 518160, "golden model corner values");
        run_job;
        $display("job 0 (directed corners) .......... done, errors so far: %0d", errors);

        // ---------------- jobs 1..N_JOBS: random, random waits ----------------
        stall_en = 1'b1;
        for (jb = 1; jb <= N_JOBS; jb = jb + 1) begin
            for (i = 0; i < 32; i = i + 1) act[i] = $random(seed);
            for (i = 0; i < 64; i = i + 1) wgt[i] = $random(seed);
            run_job;
        end
        stall_en = 1'b0;
        $display("jobs 1..%0d (random, stalls) ...... done, errors so far: %0d", N_JOBS, errors);

        // ---------------- summary ----------------
        repeat (3) @(negedge CLK);
        chk(nmac == nmac_exp, "mac_fire count != COMPUTEs");
        $display("dot products %0d, COMPUTEs %0d, mac_fire %0d, transactions %0d",
                 ndots, nmac_exp, nmac, ntxn);
        if (errors == 0 && U_PERIPH.perr == 0)
            $display("PASS: %0d dot products, %0d checks, 0 errors", ndots, checks);
        else
            $display("FAIL: %0d errors, %0d periphery protocol errors", errors, U_PERIPH.perr);
        $finish;
    end

endmodule
