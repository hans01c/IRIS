// ============================================================================
// tb_cim_if.v -- self-checking testbench for cim_if.v (block 07), version 2
//
// The testbench plays the controller and the PUF; periph_stub.v plays block
// 08 and the three memory arrays. A reference model inside the testbench predicts every
// response. Plain Verilog-2001 that touches only the top-level ports of
// cim_if, so the same file can run on the post-synthesis netlist later.
//
// Run (ModelSim, in the folder that holds the three files):
//     vlib work_rtl
//     vlog -sv -work work_rtl cim_if.v periph_stub.v tb_cim_if.v
//     vsim -c work_rtl.tb_cim_if -do "run -all; quit -f"
// Expected last line: "PASS: ... 0 errors". Any problem prints a line that
// starts with FAIL (testbench) or PERR (periphery protocol check).
//
// Against the real block 08 control instead of the stub (periph_ctrl.v,
// the block 08 RTL, wrapped with array models in periph_real.v):
//     vlog -sv -work work_int +define+REAL_PERIPH cim_if.v periph_ctrl.v periph_real.v tb_cim_if.v
//     vsim -c work_int.tb_cim_if -do "run -all; quit -f"
// Add +define+SLOW (+define+REAL_PERIPH+SLOW) for non-unit phase lengths.
// The two injected-error cases of T5 are skipped there (no injection in
// periph_ctrl); COMPUTE without valid weights is still tested. T8 and T9
// run there too (periph_ctrl.v has PUF_EVAL and PF_LOCK since 11/12).
//
// Tests
//   T1 reset values
//   T2 directed, no stalls: the six legal commands with known data
//   T3 random legal commands with random stalls on all four handshakes;
//      every source changes right after A (the CI must use what it captured)
//   T4 local rejects: the ten illegal target/op codes, and two DOMEM
//      high-half reads with no low half just before; each one -> error,
//      nothing sent to the periphery, HALT holds, reset
//   T5 periphery errors: injected errors, COMPUTE with no valid weights
//   T6 invalidate_job -> HALT; job_init clears the raw result and LOW_PENDING
//   T7 TEST_SCAN masks every valid / ready output and holds all registers
//   (version 2, 11/11 architecture)
//   T8 power-up: while key_valid = 0 only the PUF is served (a waiting
//      controller request is not accepted); PUF_EVAL of all 32 rows, 3 times
//      each, then 40 random rows, with random stalls; each reply is the row's
//      PUF value and reaches 08 as WS / op 11 / row. After key_valid = 1 a
//      PUF request is never accepted and the controller works again (weights
//      read back after the PUF are the PUF values: the PUF wiped the rows)
//   T9 PUF error: PF_LOCK in 08 (a controller command came first) -> the
//      PUF gets puf_rsp_error = 1 and data 0, then HALT holds, reset
//   T10 ZEROIZE: with zeroize = 1 a WS WRITE stores 0 whatever asc_w_data
//      is; read back gives 0 weights, so COMPUTE gives all bytes FF; normal
//      writes work again with zeroize = 0. T3 also uses zeroize at random.
//   Controller op 11 (PUF_EVAL) is one of the illegal codes in T4: it is
//   rejected locally and never reaches 08.
// Continuous checks (every clock): ci_req_ready == ci_idle; ci_prod_valid
// only in a good response; data outputs are 0 when not valid; a response and
// its data hold until accepted (controller and PUF); one CCU acceptance per
// good COMPUTE; the PUF and the controller are never served at the same
// time (ready / valid never both high).
// ============================================================================
`timescale 1ns/1ps

module tb_cim_if;

    parameter SEED     = 1388;
    parameter N_RANDOM = 3000;      // random commands in T3 (a DOMEM pair counts once)
    parameter TIMEOUT  = 200;       // clocks to wait for any handshake

    localparam [1:0] T_WS = 2'b00, T_DA = 2'b01, T_DM = 2'b10;
    localparam [1:0] OP_RD = 2'b00, OP_WR = 2'b01, OP_CMP = 2'b10, OP_PF = 2'b11;

    // ---------------- DUT signals ----------------
    reg          CLK, RST_N, TEST_SCAN, job_init, invalidate_job;
    reg          ci_req_valid, ci_rsp_ready;
    reg  [1:0]   ci_target, ci_op;
    reg  [4:0]   ws_addr;
    reg  [3:0]   da_row, dm_addr;
    reg          g;
    reg  [15:0]  asc_w_data, fmt_row_data;
    reg          zeroize;
    reg  [31:0]  ccu_acc;
    reg          key_valid, puf_req_valid, puf_rsp_ready;
    reg  [4:0]   puf_req_row;
    wire         puf_req_ready, puf_rsp_valid, puf_rsp_error;
    wire [15:0]  puf_rsp_data;
    wire         ci_req_ready, ci_idle, ci_rsp_valid, ci_rsp_error;
    wire [127:0] ci_prod_data;
    wire         ci_prod_valid;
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

    cim_if DUT (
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
        .ws_addr        (ws_addr),
        .da_row         (da_row),
        .dm_addr        (dm_addr),
        .g              (g),
        .asc_w_data     (asc_w_data),
        .zeroize        (zeroize),
        .fmt_row_data   (fmt_row_data),
        .ccu_acc        (ccu_acc),
        .key_valid      (key_valid),
        .puf_req_valid  (puf_req_valid),
        .puf_req_row    (puf_req_row),
        .puf_req_ready  (puf_req_ready),
        .puf_rsp_valid  (puf_rsp_valid),
        .puf_rsp_error  (puf_rsp_error),
        .puf_rsp_data   (puf_rsp_data),
        .puf_rsp_ready  (puf_rsp_ready),
        .ci_prod_data   (ci_prod_data),
        .ci_prod_valid  (ci_prod_valid),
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

    // ---------------- reference model ----------------
    reg [15:0] ws_ref [0:31];
    reg [15:0] da_ref [0:15];
    reg [15:0] dm_ref [0:15];
    reg [15:0] whold_ref;           // weight lines after the last good WS READ
    reg [15:0] lo_ref;              // last good DOMEM low-half read
    reg [31:0] raw_ref;             // last complete raw result
    reg        wv_ref;              // W_VALID in the periphery
    reg        lowpend_ref;         // LOW_PENDING in the CI
    reg        rawv_ref;            // RAW_VALID in the CI
    reg        pflock_ref;          // PF_LOCK in the periphery
    reg        zz;                  // zeroize value the controller drives for the next request

    // the made-up PUF value of a weight-SRAM row (same function as in
    // periph_stub.v and periph_real.v)
    function [15:0] puf_pat;
        input [4:0] r;
        reg   [31:0] t;
        begin
            t       = (32'd40503 * ({27'd0, r} + 32'd1)) ^ (32'h0000_3F0F >> r[3:0]);
            puf_pat = t[15:0] ^ {t[7:0], t[15:8]};
        end
    endfunction

    // ---------------- bookkeeping ----------------
    integer    seed, errors, checks, ntxn, exp_nreq, n_cmp_ok, n_prod, i, j, n_pufok;
    reg        mon_en;
    reg [3:0]  code;
    reg [31:0] acc_tmp;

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

    // expected COMPUTE word: byte k = ~(Ag[k] & {8{W[k]}})
    function [127:0] exp_word;
        input gg;
        integer kk;
        begin
            exp_word = 128'd0;
            for (kk = 0; kk < 16; kk = kk + 1)
                exp_word[8*kk +: 8] = ~((gg ? da_ref[kk][15:8] : da_ref[kk][7:0]) & {8{whold_ref[kk]}});
        end
    endfunction

    // ------------------------------------------------------------------
    // One transaction: A (request), wait for the response, check it,
    // D (accept), update the reference model. Starts and ends at a negedge.
    //   a  : WS row; DAMEM WRITE row; COMPUTE g in a[0]; DOMEM {slot, half}
    //   wd : write data for WS / DAMEM;  acc : ccu_acc for a DOMEM write
    //   inj: the periphery answers this request with an error
    // ------------------------------------------------------------------
    task txn;
        input [1:0]  t;
        input [1:0]  op;
        input [4:0]  a;
        input [15:0] wd;
        input [31:0] acc;
        input        inj;
        reg          legal, hi, lo, rej, perr_exp, exp_err, fired;
        reg [127:0]  exp_prod;
        reg [15:0]   rd16;
        integer      w;
        begin
            // the raw result must still be there from the last transaction
            chk(raw_valid === rawv_ref && (rawv_ref == 1'b0 || raw_data === raw_ref),
                "raw result not held between transactions");

            // ---- expected result
            legal = ((t == T_WS) && ((op == OP_RD) || (op == OP_WR)))  ||
                    ((t == T_DA) && ((op == OP_WR) || (op == OP_CMP))) ||
                    ((t == T_DM) && ((op == OP_RD) || (op == OP_WR)));
            hi       = (t == T_DM) && (op == OP_RD) &&  a[0];
            lo       = (t == T_DM) && (op == OP_RD) && !a[0];
            rej      = !legal || (hi && !lowpend_ref);
            perr_exp = !rej && (inj || ((t == T_DA) && (op == OP_CMP) && !wv_ref));
            exp_err  = rej || perr_exp;
            exp_prod = exp_word(a[0]);
            rd16     = dm_ref[a[3:0]];
            if (!rej) exp_nreq = exp_nreq + 1;
            ntxn = ntxn + 1;
            chk(puf_rsp_valid === 1'b0, "PUF response outside a PUF transaction");

            // ---- A: request (inputs change only at negedges)
            if (stall_en) repeat ({$random(seed)} % 4) @(negedge CLK);
            ci_target    = t;
            ci_op        = op;
            ws_addr      = a;
            da_row       = a[3:0];
            dm_addr      = a[3:0];
            g            = a[0];
            asc_w_data   = wd;
            zeroize      = zz;
            fmt_row_data = wd;
            ccu_acc      = acc;
            inject_err   = inj;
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
            // change every source: the CI must use what it captured at A
            ci_target    = $random(seed);
            ci_op        = $random(seed);
            ws_addr      = $random(seed);
            da_row       = $random(seed);
            dm_addr      = $random(seed);
            g            = $random(seed);
            asc_w_data   = $random(seed);
            zeroize      = $random(seed);
            fmt_row_data = $random(seed);
            ccu_acc      = $random(seed);

            // ---- wait for the response (B and C happen in between)
            w = 0;
            while (ci_rsp_valid !== 1'b1 && w < TIMEOUT) begin
                @(negedge CLK);
                w = w + 1;
            end
            chk(ci_rsp_valid === 1'b1, "no response");
            chk(ci_rsp_error === exp_err, "ci_rsp_error wrong");
            if (!exp_err && (t == T_DA) && (op == OP_CMP))
                chk(ci_prod_valid === 1'b1 && ci_prod_data === exp_prod, "COMPUTE data wrong");
            else
                chk(ci_prod_valid === 1'b0, "ci_prod_valid outside a good COMPUTE");
            if (!exp_err && hi)
                chk(raw_valid === 1'b1 && raw_data === {rd16, lo_ref}, "raw_data wrong");
            else
                chk(raw_valid === 1'b0, "raw_valid not cleared by a new request");
            chk(U_PERIPH.n_req == exp_nreq, "periphery request count wrong");

            // ---- D: the controller accepts after 0..3 clocks
            if (stall_en) repeat ({$random(seed)} % 4) @(negedge CLK);
            ci_rsp_ready = 1'b1;
            @(negedge CLK);
            ci_rsp_ready = 1'b0;
            inject_err   = 1'b0;

            // ---- reference model update
            if (!exp_err) begin
                if (t == T_WS && op == OP_WR) begin ws_ref[a] = zz ? 16'd0 : wd; wv_ref = 1'b0; end
                if (t == T_WS && op == OP_RD) begin whold_ref = ws_ref[a]; wv_ref = 1'b1; end
                if (t == T_DA && op == OP_WR) da_ref[a[3:0]] = wd;
                if (t == T_DA && op == OP_CMP) n_cmp_ok = n_cmp_ok + 1;
                if (t == T_DM && op == OP_WR) dm_ref[a[3:0]] = a[0] ? acc[31:16] : acc[15:0];
                if (lo) lo_ref  = rd16;
                if (hi) raw_ref = {rd16, lo_ref};
            end
            if (perr_exp) wv_ref = 1'b0;     // the periphery clears W_VALID on an error
            if (!rej) pflock_ref = 1'b1;     // any command at the periphery locks PUF_EVAL
            lowpend_ref = lo && !exp_err;
            rawv_ref    = hi && !exp_err;
        end
    endtask

    // ------------------------------------------------------------------
    // One PUF_EVAL from the PUF port (version 2). Starts and ends at a
    // negedge. The periphery must see WS / op 11 / row; the reply is the
    // row's PUF value, or an error with data 0 when PF_LOCK is set.
    // ------------------------------------------------------------------
    task puf_txn;
        input [4:0] r;
        reg         exp_err, fired;
        integer     w;
        begin
            exp_err  = pflock_ref;
            exp_nreq = exp_nreq + 1;
            ntxn     = ntxn + 1;
            chk(ci_rsp_valid === 1'b0 && puf_rsp_valid === 1'b0, "response left over before a PUF request");

            // ---- A: request
            if (stall_en) repeat ({$random(seed)} % 4) @(negedge CLK);
            puf_req_row   = r;
            puf_req_valid = 1'b1;
            fired = 1'b0;
            w = 0;
            while (!fired && w < TIMEOUT) begin
                if (puf_req_ready === 1'b1) fired = 1'b1;
                @(negedge CLK);
                w = w + 1;
            end
            chk(fired, "PUF request not accepted");
            puf_req_valid = 1'b0;
            puf_req_row   = $random(seed);          // 07 must use the row it captured

            // ---- wait for the reply
            w = 0;
            while (puf_rsp_valid !== 1'b1 && w < TIMEOUT) begin
                chk(ci_rsp_valid === 1'b0, "ci_rsp_valid during a PUF transaction");
                @(negedge CLK);
                w = w + 1;
            end
            chk(puf_rsp_valid === 1'b1, "no PUF response");
            chk(last_cmd === {T_WS, OP_PF, r}, "PUF_EVAL not sent to 08 as WS / op 11 / row");
            chk(puf_rsp_error === exp_err, "puf_rsp_error wrong");
            if (!exp_err) chk(puf_rsp_data === puf_pat(r), "puf_rsp_data wrong");
            else          chk(puf_rsp_data === 16'd0, "puf_rsp_data not 0 on an error");
            chk(ci_rsp_valid === 1'b0 && ci_prod_valid === 1'b0 && raw_valid === 1'b0,
                "controller outputs active during a PUF response");
            chk(U_PERIPH.n_req == exp_nreq, "periphery request count wrong");

            // ---- D: the PUF accepts after 0..3 clocks
            if (stall_en) repeat ({$random(seed)} % 4) @(negedge CLK);
            puf_rsp_ready = 1'b1;
            @(negedge CLK);
            puf_rsp_ready = 1'b0;

            // ---- reference model update
            if (!exp_err) begin
                ws_ref[r] = puf_pat(r);              // the evaluation wiped the row
                n_pufok   = n_pufok + 1;
            end
            wv_ref      = 1'b0;
            lowpend_ref = 1'b0;
            rawv_ref    = 1'b0;
        end
    endtask

    // After an error response was accepted (or invalidate_job): HALT must
    // hold, even with a request waiting. Starts and ends at a negedge.
    task check_halt;
        integer h;
        begin
            ci_req_valid = 1'b1;
            ci_target    = T_WS;
            ci_op        = OP_RD;
            for (h = 0; h < 6; h = h + 1) begin
                chk(ci_req_ready === 1'b0 && ci_idle === 1'b0 && ci_rsp_valid === 1'b0 &&
                    raw_valid === 1'b0 && m_req_valid === 1'b0 &&
                    puf_req_ready === 1'b0 && puf_rsp_valid === 1'b0, "HALT not holding");
                @(negedge CLK);
            end
            ci_req_valid = 1'b0;
            chk(U_PERIPH.n_req == exp_nreq, "request sent from HALT");
        end
    endtask

    task do_reset;
        begin
            RST_N          = 1'b0;
            ci_req_valid   = 1'b0;
            ci_rsp_ready   = 1'b0;
            job_init       = 1'b0;
            invalidate_job = 1'b0;
            inject_err     = 1'b0;
            puf_req_valid  = 1'b0;
            puf_rsp_ready  = 1'b0;
            repeat (2) @(negedge CLK);
            RST_N = 1'b1;
            wv_ref      = 1'b0;
            lowpend_ref = 1'b0;
            rawv_ref    = 1'b0;
            pflock_ref  = 1'b0;
            @(negedge CLK);
            chk(ci_idle === key_valid && puf_req_ready === ~key_valid &&
                ci_rsp_valid === 1'b0 && puf_rsp_valid === 1'b0 && raw_valid === 1'b0 &&
                m_req_valid === 1'b0 && ci_prod_valid === 1'b0, "state after reset");
        end
    endtask

    // one random legal command (never an error)
    task rand_txn;
        integer r;
        reg [4:0] a;
        begin
            r = {$random(seed)} % 100;
            a = $random(seed);
            if (r < 13)
                txn(T_WS, OP_WR, a, $random(seed), 32'd0, 1'b0);
            else if (r < 15) begin                          // a ZEROIZE write
                zz = 1'b1;
                txn(T_WS, OP_WR, a, $random(seed), 32'd0, 1'b0);
                zz = 1'b0;
            end
            else if (r < 30)
                txn(T_WS, OP_RD, a, 16'd0, 32'd0, 1'b0);
            else if (r < 45)
                txn(T_DA, OP_WR, {1'b0, a[3:0]}, $random(seed), 32'd0, 1'b0);
            else if (r < 65) begin
                if (wv_ref) txn(T_DA, OP_CMP, {4'b0000, a[0]}, 16'd0, 32'd0, 1'b0);
                else        txn(T_WS, OP_RD, a, 16'd0, 32'd0, 1'b0);
            end else if (r < 80)
                txn(T_DM, OP_WR, {1'b0, a[3:0]}, 16'd0, $random(seed), 1'b0);
            else if (r < 92) begin                          // low half, then high half
                txn(T_DM, OP_RD, {1'b0, a[3:1], 1'b0}, 16'd0, 32'd0, 1'b0);
                txn(T_DM, OP_RD, {1'b0, a[3:1], 1'b1}, 16'd0, 32'd0, 1'b0);
            end else                                        // low half alone
                txn(T_DM, OP_RD, {1'b0, a[3:1], 1'b0}, 16'd0, 32'd0, 1'b0);
        end
    endtask

    // ------------------------------------------------------------------
    // Continuous checks, sampled at every posedge (values before the edge)
    // ------------------------------------------------------------------
    reg         hold_pend, p_err, p_pv, p_rv;
    reg [127:0] p_pd;
    reg [31:0]  p_raw;
    reg         puf_hold, p_perr;
    reg [15:0]  p_pdata;
    reg [8:0]   last_cmd;           // {target, op, addr} of the last request 08 accepted
    always @(posedge CLK) begin
        if (m_req_valid === 1'b1 && m_req_ready === 1'b1) last_cmd = {m_target, m_op, m_addr};
        if (mon_en && RST_N === 1'b1 && TEST_SCAN === 1'b0) begin
            chk(ci_req_ready === ci_idle, "ci_req_ready != ci_idle");
            chk(!(ci_req_ready === 1'b1 && puf_req_ready === 1'b1), "controller and PUF both ready");
            chk(!(ci_rsp_valid === 1'b1 && puf_rsp_valid === 1'b1), "controller and PUF responses at once");
            chk(puf_req_ready !== 1'b1 || key_valid === 1'b0, "PUF request ready after key_valid");
            chk(puf_rsp_error !== 1'b1 || puf_rsp_valid === 1'b1, "puf_rsp_error without puf_rsp_valid");
            chk((puf_rsp_valid === 1'b1 && puf_rsp_error === 1'b0) || puf_rsp_data === 16'd0,
                "puf_rsp_data not 0 when not a good response");
            if (puf_hold)
                chk(puf_rsp_valid === 1'b1 && puf_rsp_error === p_perr && puf_rsp_data === p_pdata,
                    "PUF response changed before it was accepted");
            puf_hold = (puf_rsp_valid === 1'b1) && (puf_rsp_ready !== 1'b1);
            p_perr   = puf_rsp_error;
            p_pdata  = puf_rsp_data;
            chk(ci_prod_valid !== 1'b1 || (ci_rsp_valid === 1'b1 && ci_rsp_error === 1'b0),
                "ci_prod_valid outside a good response");
            chk(ci_rsp_error !== 1'b1 || ci_rsp_valid === 1'b1, "ci_rsp_error without ci_rsp_valid");
            chk(ci_prod_valid === 1'b1 || ci_prod_data === 128'd0, "ci_prod_data not 0 when not valid");
            chk(raw_valid === 1'b1 || raw_data === 32'd0, "raw_data not 0 when not valid");
            if (hold_pend)
                chk(ci_rsp_valid === 1'b1 && ci_rsp_error === p_err && ci_prod_valid === p_pv &&
                    ci_prod_data === p_pd && raw_valid === p_rv && raw_data === p_raw,
                    "response changed before it was accepted");
            if (ci_prod_valid === 1'b1 && ci_rsp_ready === 1'b1) n_prod = n_prod + 1;
            hold_pend = (ci_rsp_valid === 1'b1) && (ci_rsp_ready !== 1'b1);
            p_err = ci_rsp_error;
            p_pv  = ci_prod_valid;
            p_pd  = ci_prod_data;
            p_rv  = raw_valid;
            p_raw = raw_data;
        end else if (mon_en && RST_N === 1'b1 && TEST_SCAN === 1'b1) begin
            chk(ci_req_ready === 1'b0 && ci_idle === 1'b0 && ci_rsp_valid === 1'b0 &&
                ci_prod_valid === 1'b0 && raw_valid === 1'b0 && m_req_valid === 1'b0 &&
                m_rsp_ready === 1'b0 && puf_req_ready === 1'b0 && puf_rsp_valid === 1'b0,
                "output active in TEST_SCAN");
            hold_pend = 1'b0;
            puf_hold  = 1'b0;
        end else begin
            hold_pend = 1'b0;
            puf_hold  = 1'b0;
        end
    end

    // watchdog
    initial begin
        #40000000;
        $display("FAIL watchdog: simulation did not finish");
        $finish;
    end

    // ------------------------------------------------------------------
    // Main sequence
    // ------------------------------------------------------------------
    initial begin
        seed = SEED; errors = 0; checks = 0; ntxn = 0;
        exp_nreq = 0; n_cmp_ok = 0; n_prod = 0; n_pufok = 0;
        mon_en = 1'b0; hold_pend = 1'b0; puf_hold = 1'b0; last_cmd = 9'd0;
        RST_N = 1'b0; TEST_SCAN = 1'b0; job_init = 1'b0; invalidate_job = 1'b0;
        ci_req_valid = 1'b0; ci_rsp_ready = 1'b0; ci_target = 2'd0; ci_op = 2'd0;
        ws_addr = 5'd0; da_row = 4'd0; dm_addr = 4'd0; g = 1'b0;
        asc_w_data = 16'd0; zeroize = 1'b0; zz = 1'b0; fmt_row_data = 16'd0; ccu_acc = 32'd0;
        key_valid = 1'b1; puf_req_valid = 1'b0; puf_req_row = 5'd0; puf_rsp_ready = 1'b0;
        stall_en = 1'b0; inject_err = 1'b0; pflock_ref = 1'b0;
        for (i = 0; i < 32; i = i + 1) ws_ref[i] = 16'd0;
        for (i = 0; i < 16; i = i + 1) begin da_ref[i] = 16'd0; dm_ref[i] = 16'd0; end
        whold_ref = 16'd0; lo_ref = 16'd0; raw_ref = 32'd0;
        wv_ref = 1'b0; lowpend_ref = 1'b0; rawv_ref = 1'b0;

`ifdef REAL_PERIPH
        $display("block 08: periph_real (periph_ctrl.v + array models)");
`else
        $display("block 08: periph_stub (behavioural, random waits)");
`endif
        // ---------------- T1 reset values ----------------
        repeat (3) @(negedge CLK);
        mon_en = 1'b1;
        do_reset;
        $display("T1 reset values ............. done, errors so far: %0d", errors);

        // ---------------- T2 directed, no stalls ----------------
        for (i = 0; i < 32; i = i + 1) txn(T_WS, OP_WR, i, $random(seed), 32'd0, 1'b0);
        for (i = 0; i < 16; i = i + 1) txn(T_DA, OP_WR, i, $random(seed), 32'd0, 1'b0);
        txn(T_WS, OP_RD,  5'd5, 16'd0, 32'd0, 1'b0);         // weights -> W_HOLD
        txn(T_DA, OP_CMP, 5'd0, 16'd0, 32'd0, 1'b0);         // group 0
        txn(T_DA, OP_CMP, 5'd1, 16'd0, 32'd0, 1'b0);         // group 1
        txn(T_WS, OP_WR,  5'd0, 16'hFFFF, 32'd0, 1'b0);      // all weights 1
        txn(T_WS, OP_RD,  5'd0, 16'd0, 32'd0, 1'b0);
        txn(T_DA, OP_CMP, 5'd0, 16'd0, 32'd0, 1'b0);
        txn(T_DA, OP_CMP, 5'd1, 16'd0, 32'd0, 1'b0);
        txn(T_WS, OP_WR,  5'd1, 16'h0000, 32'd0, 1'b0);      // all weights 0 -> all bytes FF
        txn(T_WS, OP_RD,  5'd1, 16'd0, 32'd0, 1'b0);
        txn(T_DA, OP_CMP, 5'd0, 16'd0, 32'd0, 1'b0);
        for (i = 0; i < 8; i = i + 1) begin                   // DOMEM: low then high write
            acc_tmp = $random(seed);
            txn(T_DM, OP_WR, 2*i,     16'd0, acc_tmp, 1'b0);
            txn(T_DM, OP_WR, 2*i + 1, 16'd0, acc_tmp, 1'b0);
        end
        for (i = 0; i < 8; i = i + 1) begin                   // read back as 32-bit results
            txn(T_DM, OP_RD, 2*i,     16'd0, 32'd0, 1'b0);
            txn(T_DM, OP_RD, 2*i + 1, 16'd0, 32'd0, 1'b0);
        end
        repeat (5) @(negedge CLK);                            // raw result held while idle
        chk(raw_valid === 1'b1 && raw_data === raw_ref, "raw result not held while idle");
        $display("T2 directed ................. done, errors so far: %0d", errors);

        // ---------------- T3 random, random stalls ----------------
        stall_en = 1'b1;
        for (i = 0; i < N_RANDOM; i = i + 1) rand_txn;
        stall_en = 1'b0;
        $display("T3 random with stalls ....... done, errors so far: %0d", errors);

        // ---------------- T4 local rejects ----------------
        for (i = 0; i < 16; i = i + 1) begin
            code = i;
            if (!(((code[3:2] == T_WS) && ((code[1:0] == OP_RD) || (code[1:0] == OP_WR)))  ||
                  ((code[3:2] == T_DA) && ((code[1:0] == OP_WR) || (code[1:0] == OP_CMP))) ||
                  ((code[3:2] == T_DM) && ((code[1:0] == OP_RD) || (code[1:0] == OP_WR))))) begin
                txn(code[3:2], code[1:0], 5'd3, 16'h1234, 32'h0000_5678, 1'b0);
                check_halt;
                do_reset;
            end
        end
        txn(T_DM, OP_RD, 5'd1, 16'd0, 32'd0, 1'b0);           // high half right after reset
        check_halt;
        do_reset;
        txn(T_DM, OP_RD, 5'd2, 16'd0, 32'd0, 1'b0);           // low half,
        txn(T_WS, OP_RD, 5'd0, 16'd0, 32'd0, 1'b0);           // another command,
        txn(T_DM, OP_RD, 5'd3, 16'd0, 32'd0, 1'b0);           // then high half -> reject
        check_halt;
        do_reset;
        $display("T4 local rejects ............ done, errors so far: %0d", errors);

        // ---------------- T5 periphery errors ----------------
`ifndef REAL_PERIPH
        txn(T_WS, OP_RD, 5'd7, 16'd0, 32'd0, 1'b1);           // injected on a read
        check_halt;
        do_reset;
        txn(T_DM, OP_WR, 5'd4, 16'd0, 32'hDEAD_BEEF, 1'b1);   // injected on a write
        check_halt;
        do_reset;
`endif
        txn(T_DM, OP_RD, 5'd4, 16'd0, 32'd0, 1'b0);           // DOMEM must be unchanged
        txn(T_DM, OP_RD, 5'd5, 16'd0, 32'd0, 1'b0);
        txn(T_DA, OP_CMP, 5'd0, 16'd0, 32'd0, 1'b0);          // no WS READ since reset
        check_halt;
        do_reset;
        txn(T_WS, OP_RD, 5'd2, 16'd0, 32'd0, 1'b0);           // weights valid,
        txn(T_WS, OP_WR, 5'd2, 16'hA5A5, 32'd0, 1'b0);        // a WS WRITE clears them,
        txn(T_DA, OP_CMP, 5'd1, 16'd0, 32'd0, 1'b0);          // so COMPUTE fails
        check_halt;
        do_reset;
        $display("T5 periphery errors ......... done, errors so far: %0d", errors);

        // ---------------- T6 invalidate_job and job_init ----------------
        txn(T_DM, OP_RD, 5'd6, 16'd0, 32'd0, 1'b0);           // raw result held
        txn(T_DM, OP_RD, 5'd7, 16'd0, 32'd0, 1'b0);
        invalidate_job = 1'b1;
        @(negedge CLK);
        invalidate_job = 1'b0;
        rawv_ref = 1'b0;
        check_halt;
        do_reset;
        txn(T_DM, OP_RD, 5'd6, 16'd0, 32'd0, 1'b0);
        txn(T_DM, OP_RD, 5'd7, 16'd0, 32'd0, 1'b0);
        job_init = 1'b1;
        @(negedge CLK);
        job_init = 1'b0;
        rawv_ref = 1'b0;
        lowpend_ref = 1'b0;
        chk(raw_valid === 1'b0, "job_init did not clear raw_valid");
        txn(T_DM, OP_RD, 5'd6, 16'd0, 32'd0, 1'b0);           // low half,
        job_init = 1'b1;                                      // job_init,
        @(negedge CLK);
        job_init = 1'b0;
        lowpend_ref = 1'b0;
        txn(T_DM, OP_RD, 5'd7, 16'd0, 32'd0, 1'b0);           // then high half -> reject
        check_halt;
        do_reset;
        $display("T6 invalidate / job_init .... done, errors so far: %0d", errors);

        // ---------------- T7 TEST_SCAN ----------------
        txn(T_DM, OP_RD, 5'd8, 16'd0, 32'd0, 1'b0);           // raw result held
        txn(T_DM, OP_RD, 5'd9, 16'd0, 32'd0, 1'b0);
        TEST_SCAN    = 1'b1;
        ci_req_valid = 1'b1;                                  // a request waits in test mode
        ci_target    = T_WS;
        ci_op        = OP_RD;
        repeat (5) @(negedge CLK);
        ci_req_valid = 1'b0;
        TEST_SCAN    = 1'b0;
        @(negedge CLK);
        chk(raw_valid === 1'b1 && raw_data === raw_ref, "registers not held through TEST_SCAN");
        chk(U_PERIPH.n_req == exp_nreq, "request sent during TEST_SCAN");
        txn(T_WS, OP_RD, 5'd3, 16'd0, 32'd0, 1'b0);           // normal again
        $display("T7 TEST_SCAN ................ done, errors so far: %0d", errors);

        // ---------------- T8 power-up: 07 serves the PUF ----------------
        key_valid = 1'b0;                                     // reset: no key yet
        do_reset;
        ci_req_valid = 1'b1;                                  // a controller request waits,
        ci_target    = T_WS;
        ci_op        = OP_RD;
        repeat (10) begin
            chk(ci_req_ready === 1'b0 && ci_idle === 1'b0 && puf_req_ready === 1'b1,
                "07 not reserved for the PUF while key_valid = 0");
            @(negedge CLK);
        end
        ci_req_valid = 1'b0;
        chk(U_PERIPH.n_req == exp_nreq, "controller request accepted during power-up");
        stall_en = 1'b1;
        for (j = 0; j < 3; j = j + 1)                         // TMV-style: each row 3 times
            for (i = 0; i < 32; i = i + 1) puf_txn(i);
        for (i = 0; i < 40; i = i + 1) puf_txn($random(seed)); // random rows
        stall_en = 1'b0;
        key_valid = 1'b1;                                     // the key is ready
        @(negedge CLK);
        puf_req_valid = 1'b1;                                 // a late PUF request is refused
        puf_req_row   = 5'd9;
        repeat (10) begin
            chk(puf_req_ready === 1'b0 && ci_req_ready === 1'b1, "PUF request ready after key_valid");
            @(negedge CLK);
        end
        puf_req_valid = 1'b0;
        chk(U_PERIPH.n_req == exp_nreq, "PUF request accepted after key_valid");
        for (i = 0; i < 32; i = i + 1)                        // rows hold the PUF values now
            txn(T_WS, OP_RD, i, 16'd0, 32'd0, 1'b0);
        txn(T_DA, OP_WR, 5'd0, 16'h1234, 32'd0, 1'b0);
        txn(T_DA, OP_CMP, 5'd0, 16'd0, 32'd0, 1'b0);
        stall_en = 1'b1;
        for (i = 0; i < 300; i = i + 1) rand_txn;
        stall_en = 1'b0;
        $display("T8 power-up PUF ............. done, errors so far: %0d", errors);

        // ---------------- T9 PUF error (PF_LOCK in 08) ----------------
        key_valid = 1'b1;
        do_reset;
        txn(T_WS, OP_RD, 5'd4, 16'd0, 32'd0, 1'b0);           // a normal command locks PUF_EVAL in 08
        key_valid = 1'b0;                                     // (forced, to reach 08's second lock)
        @(negedge CLK);
        puf_txn(5'd4);                                        // -> puf_rsp_error = 1
        check_halt;
        key_valid = 1'b1;
        do_reset;
        $display("T9 PUF error ................ done, errors so far: %0d", errors);

        // ---------------- T10 ZEROIZE ----------------
        for (i = 0; i < 32; i = i + 1)                        // normal weights first
            txn(T_WS, OP_WR, i, 16'h8000 | $random(seed), 32'd0, 1'b0);
        for (i = 0; i < 16; i = i + 1)
            txn(T_DA, OP_WR, i, $random(seed), 32'd0, 1'b0);
        zz = 1'b1;                                            // ZEROIZE: 32 writes of 0,
        stall_en = 1'b1;
        for (i = 0; i < 32; i = i + 1)                        // whatever asc_w_data is
            txn(T_WS, OP_WR, i, 16'h8000 | $random(seed), 32'd0, 1'b0);
        stall_en = 1'b0;
        zz = 1'b0;
        for (i = 0; i < 32; i = i + 1) begin                  // every row reads back 0
            txn(T_WS, OP_RD, i, 16'd0, 32'd0, 1'b0);
            chk(ws_ref[i] === 16'd0, "reference row not 0 after ZEROIZE");
        end
        txn(T_DA, OP_CMP, 5'd0, 16'd0, 32'd0, 1'b0);          // weights 0 -> all bytes FF
        txn(T_DA, OP_CMP, 5'd1, 16'd0, 32'd0, 1'b0);
        txn(T_WS, OP_WR, 5'd6, 16'hBEEF, 32'd0, 1'b0);        // normal writes work again
        txn(T_WS, OP_RD, 5'd6, 16'd0, 32'd0, 1'b0);
        chk(ws_ref[6] === 16'hBEEF, "normal write after ZEROIZE");
        $display("T10 ZEROIZE ................. done, errors so far: %0d", errors);

        // ---------------- summary ----------------
        repeat (3) @(negedge CLK);
        chk(n_prod == n_cmp_ok, "CCU acceptances != good COMPUTEs");
        chk(U_PERIPH.n_req == exp_nreq, "periphery request count wrong at the end");
        $display("good COMPUTEs %0d, CCU acceptances %0d, good PUF_EVALs %0d, periphery requests %0d",
                 n_cmp_ok, n_prod, n_pufok, U_PERIPH.n_req);
        if (errors == 0 && U_PERIPH.perr == 0)
            $display("PASS: %0d transactions, %0d checks, 0 errors", ntxn, checks);
        else
            $display("FAIL: %0d errors, %0d periphery protocol errors", errors, U_PERIPH.perr);
        $finish;
    end

endmodule
