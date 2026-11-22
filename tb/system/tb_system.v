// ============================================================================
// tb_system.v -- system testbench for blocks 01-06, 13, 14 (digital_ctrl)
// together with the team's cim_if v2 (07), ccu (11) and block 08, as in main.
//
//   host (this testbench, tb/common/host_bfm.vh)
//     -> digital_ctrl / digital_ctrl_plain          (Jiawei: 01-06, 13, 14)
//     -> cim_if (v2) + ccu                           (Ana:    07, 11)
//     -> periph_stub                                 (Ana's model of 08 + arrays:
//                                                     random waits, error injection)
//        or, with +define+REAL_PERIPH, periph_real   (Hans's periph_ctrl.v + Ana's array models)
//     with SECURE = 1 also puf_stub / ascon_stub     (stand-ins, tb/system/sec_stub.v)
//
// Everything goes through the three serial pins, as on the chip. Two tops:
//   tb_system      SECURE = 0  (DUT = digital_ctrl_plain; plaintext LOAD_W)
//   tb_system_sec  SECURE = 1  (DUT = digital_ctrl; PUF boot, ASCON, tag check)
// Only ports of the DUT and signals of the testbench models are used, so the
// same file runs on the synthesized netlist of the DUT.
//
// Tests (the numbers appear in the log):
//   1  reset / power-up: STATUS, constants, commands refused before data
//   2  the team's example job (content/diagram.js): 8 raw sums and 8 output
//      bytes, counters, commands refused while the job runs
//   3  the next START waits until all 8 bytes were read; weights are reused
//   4  extreme sums (16 x 255 x -128 and 16 x 255 x 127)
//   5  rejected host commands: order, range, abort before edge 49
//   6  random jobs with random waits in block 08 and random host gaps
//   7  TEST_SCAN masks requests and DONE_IRQ
//   8  an error response at every one of the 176 memory transactions of a
//      job and at a weight write: FAULT, no further request, right
//      MAC_COUNT, CLEAR_STATUS does not recover, reset + reload does
//      (periph_stub only: periph_ctrl has no error injection)
//   9  SECURE = 1 only: wrong tag -> 32 rows written to 0 -> FAULT with
//      AUTH_ERROR; NONCE / TAG frozen during a batch; key failure at power-up
//      -> FAULT with PUF_ERROR. Every boot sends the 64 LOAD_H words; LOAD_H
//      addresses above 63 never reach the PUF; scan data blocked after the key
//  10  SECURE = 1 only: enrollment. TEST_SCAN strap high during reset; only
//      RD_CSR, WR_CSR (not START) and RD_PUF work; 160 RD_PUF (5 reads x 32 rows) read back through PUF_RAW;
//      BUSY while an evaluation runs; no memory request; off-chip masking;
//      a 07 error -> FAULT with PUF_ERROR; normal boot with the helper words
// Expected last line: "PASS: tb_system ...". Any problem prints a line that
// starts with FAIL, PERR or ERROR.
// ============================================================================
`timescale 1ns/1ps

module tb_system_core;

    parameter SECURE     = 0;
    parameter SEED       = 2026;
    parameter N_JOBS     = 20;      // random jobs in test 6
    parameter FAULT_STEP = 1;       // test 8: inject at every FAULT_STEP-th transaction

    localparam integer N_TXN   = 176;   // memory transactions of one job: 16 + 8 x 18 + 16
    localparam integer N_FIXED = 395;   // job clocks that are not waiting (CYCLE - STALL)

    // ---------------- pads ----------------
    reg          CLK, RST_N, TEST_SCAN, CS_N, MOSI;
    wire         MISO, DONE_IRQ, scan_in;
    reg          scan_out;

    // ---------------- DUT <-> cim_if / ccu ----------------
    wire         job_init, invalidate_job;
    wire         ci_req_valid, ci_req_ready, ci_idle, ci_rsp_valid, ci_rsp_error, ci_rsp_ready;
    wire [1:0]   ci_target, ci_op;
    wire         mac_en, acc_clear, ccu_first, ccu_sub, ccu_prod_ready, mac_fire;
    wire [4:0]   ws_addr;
    wire [3:0]   da_row, dm_addr;
    wire         g;
    wire [15:0]  host_w_data, fmt_row_data;
    wire [31:0]  raw_data;
    wire         raw_valid;

    // ---------------- DUT <-> PUF / ASCON stand-ins ----------------
    wire         puf_start, key_valid, ecc_fail;
    wire         helper_valid, helper_ready, helper_error;
    wire [5:0]   helper_addr;
    wire [15:0]  helper_data;
    wire         asc_start, asc_ct_valid, asc_ct_last, asc_ct_ready;
    wire         asc_w_valid, asc_w_accept, asc_done, tag_ok, zeroize;
    wire [15:0]  asc_w_data;
    wire [127:0] asc_nonce, asc_tag_in;
    reg          puf_fail;
    // enrollment
    reg          raw_fail;
    wire         enroll_mode, puf_raw_req, puf_raw_ready, puf_raw_valid;
    wire [4:0]   puf_raw_row;
    wire [15:0]  puf_raw_data;

    // ---------------- cim_if <-> block 08 ----------------
    wire         m_req_valid, m_req_ready, m_idle, m_rsp_valid, m_rsp_error, m_quiescent, m_rsp_ready;
    wire [1:0]   m_target, m_op;
    wire [4:0]   m_addr;
    wire [15:0]  m_wdata;
    wire [127:0] m_rdata;
    wire         grp_sel;
    reg          stall_en;
    wire         inject_err;

    // weight data into the CI: plaintext from serial, or the ASCON word (0 during ZEROIZE)
    // weight data into cim_if v2 (its zeroize input does the 0 itself)
    wire [15:0]  ci_w_data    = SECURE ? asc_w_data : host_w_data;
    wire         ci_zeroize   = SECURE ? zeroize    : 1'b0;
    wire         ci_key_valid = SECURE ? key_valid  : 1'b1;

    generate
        if (SECURE != 0) begin : g_sec
            digital_ctrl DUT (
                .CLK            (CLK),
                .RST_N          (RST_N),
                .TEST_SCAN      (TEST_SCAN),
                .CS_N           (CS_N),
                .MOSI           (MOSI),
                .MISO           (MISO),
                .DONE_IRQ       (DONE_IRQ),
                .scan_in        (scan_in),
                .scan_out       (scan_out),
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
                .puf_start      (puf_start),
                .key_valid      (key_valid),
                .ecc_fail       (ecc_fail),
                .helper_valid   (helper_valid),
                .helper_addr    (helper_addr),
                .helper_data    (helper_data),
                .helper_ready   (helper_ready),
                .helper_error   (helper_error),
                .asc_start      (asc_start),
                .asc_ct_valid   (asc_ct_valid),
                .asc_ct_last    (asc_ct_last),
                .asc_ct_ready   (asc_ct_ready),
                .asc_w_valid    (asc_w_valid),
                .asc_w_accept   (asc_w_accept),
                .asc_done       (asc_done),
                .tag_ok         (tag_ok),
                .zeroize        (zeroize),
                .asc_nonce      (asc_nonce),
                .asc_tag_in     (asc_tag_in),
                .enroll_mode    (enroll_mode),
                .puf_raw_req    (puf_raw_req),
                .puf_raw_row    (puf_raw_row),
                .puf_raw_ready  (puf_raw_ready),
                .puf_raw_valid  (puf_raw_valid),
                .puf_raw_data   (puf_raw_data)
            );
        end else begin : g_plain
            digital_ctrl_plain DUT (
                .CLK            (CLK),
                .RST_N          (RST_N),
                .TEST_SCAN      (TEST_SCAN),
                .CS_N           (CS_N),
                .MOSI           (MOSI),
                .MISO           (MISO),
                .DONE_IRQ       (DONE_IRQ),
                .scan_in        (scan_in),
                .scan_out       (scan_out),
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
                .raw_valid      (raw_valid)
            );
            assign puf_start = 1'b0;    assign helper_valid = 1'b0;
            assign helper_addr = 6'd0;  assign helper_data = 16'd0;
            assign asc_start = 1'b0;    assign asc_ct_valid = 1'b0;  assign asc_ct_last = 1'b0;
            assign asc_w_accept = 1'b0; assign zeroize = 1'b0;
            assign asc_nonce = 128'd0;  assign asc_tag_in = 128'd0;
            assign enroll_mode = 1'b0;  assign puf_raw_req = 1'b0;   assign puf_raw_row = 5'd0;
        end
    endgenerate

    // block 07 (Ana's cim_if v2) and block 11 (ccu), as in main since 11/15.
    // cim_if v2 has no host_w_data: its weight data is asc_w_data (zeroize is
    // applied inside). SECURE = 0: the testbench feeds the host's plaintext word
    // there and holds key_valid = 1 (07 serves only the controller). SECURE = 1:
    // the ASCON / PUF stand-ins drive it. The PUF stand-in reads no rows through
    // 07, so puf_req_valid = 0.
    wire [127:0] ci_prod_data;
    wire         ci_prod_valid;
    wire [31:0]  ccu_acc;
    wire         puf_req_ready_unused, puf_rsp_valid_unused, puf_rsp_error_unused;
    wire [15:0]  puf_rsp_data_unused;

    cim_if U_CI (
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
        .asc_w_data     (ci_w_data),
        .zeroize        (ci_zeroize),
        .fmt_row_data   (fmt_row_data),
        .ccu_acc        (ccu_acc),
        .key_valid      (ci_key_valid),
        .puf_req_valid  (1'b0),
        .puf_req_row    (5'd0),
        .puf_req_ready  (puf_req_ready_unused),
        .puf_rsp_valid  (puf_rsp_valid_unused),
        .puf_rsp_error  (puf_rsp_error_unused),
        .puf_rsp_data   (puf_rsp_data_unused),
        .puf_rsp_ready  (1'b1),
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

    ccu #(.ACC_W(32)) U_CCU (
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

`ifdef REAL_PERIPH
    periph_real U_PERIPH (                         // Hans's periph_ctrl.v + Ana's array models (main)
`else
    periph_stub #(.SEED(SEED + 1)) U_PERIPH (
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

    puf_stub #(.BOOT_CLOCKS(600)) U_PUF (
        .CLK          (CLK),
        .RST_N        (RST_N),
        .fail         (puf_fail),
        .puf_start    (puf_start),
        .key_valid    (key_valid),
        .ecc_fail     (ecc_fail),
        .helper_valid (helper_valid),
        .helper_addr  (helper_addr),
        .helper_data  (helper_data),
        .helper_ready (helper_ready),
        .helper_error (helper_error),
        .enroll_mode   (enroll_mode),
        .raw_fail      (raw_fail),
        .puf_raw_req   (puf_raw_req),
        .puf_raw_row   (puf_raw_row),
        .puf_raw_ready (puf_raw_ready),
        .puf_raw_valid (puf_raw_valid),
        .puf_raw_data  (puf_raw_data)
    );

    ascon_stub U_ASCON (
        .CLK          (CLK),
        .RST_N        (RST_N),
        .asc_start    (asc_start),
        .asc_ct_valid (asc_ct_valid),
        .asc_ct_last  (asc_ct_last),
        .asc_ct_data  (host_w_data),
        .asc_nonce    (asc_nonce),
        .asc_tag_in   (asc_tag_in),
        .asc_ct_ready (asc_ct_ready),
        .asc_w_valid  (asc_w_valid),
        .asc_w_data   (asc_w_data),
        .asc_w_accept (asc_w_accept),
        .asc_done     (asc_done),
        .tag_ok       (tag_ok)
    );

    initial CLK = 1'b0;
    always #5 CLK = ~CLK;

    `include "host_bfm.vh"
    `include "cim_regs.vh"

    // ---------------- bookkeeping ----------------
    integer seed, errors, checks, i, n;
    task chk;
        input            cond;
        input [8*80-1:0] msg;
        begin
            checks = checks + 1;
            if (cond !== 1'b1) begin
                errors = errors + 1;
                if (errors <= 40) $display("FAIL t=%0t %0s", $time, msg);
            end
        end
    endtask

    // ---------------- job data and golden model ----------------
    reg  [7:0]        act   [0:31];     // act[16g + k] = A_g[k]  (U8)
    reg  [7:0]        wgt   [0:63];     // wgt[16j + k] = W_j[k]  (S8)
    reg  [31:0]       bias_v  [0:3];
    reg  [4:0]        shift_v [0:3];
    reg  signed [31:0] gold_raw [0:7];  // slot s = 4g + j
    reg  [7:0]        gold_u8  [0:7];
    reg  [127:0]      nonce_v;

    task make_gold;
        integer s, kk, sum, ai, wi;
        reg signed [63:0] t;
        begin
            for (s = 0; s < 8; s = s + 1) begin
                sum = 0;
                for (kk = 0; kk < 16; kk = kk + 1) begin
                    ai  = act[16*(s/4) + kk];
                    wi  = $signed(wgt[16*(s%4) + kk]);
                    sum = sum + ai * wi;
                end
                gold_raw[s] = sum;
                t = sum + $signed(bias_v[s%4]);
                if (t < 0) t = 0;
                t = t >>> shift_v[s%4];
                gold_u8[s] = (t > 255) ? 8'd255 : t[7:0];
            end
        end
    endtask

    // weight row r = 8j + q holds bit q of the 16 weights of channel j
    function [15:0] weight_row;
        input integer r;
        integer kk;
        begin
            for (kk = 0; kk < 16; kk = kk + 1) weight_row[kk] = wgt[16*(r/8) + kk][r%8];
        end
    endfunction

    // the two formulas of tb/system/sec_stub.v
    function [15:0] ks;
        input integer n_w;
        input [127:0] nonce;
        begin
            ks = nonce[15:0] ^ nonce[127:112] ^ (n_w[15:0] * 16'h1F3D) ^ 16'hA5C3;
        end
    endfunction
    function [127:0] make_tag;
        input integer dummy;
        integer r;
        reg [31:0] sum;
        begin
            sum = 32'd0;
            for (r = 0; r < 32; r = r + 1) sum = sum + weight_row(r) * (r + 1);
            make_tag = {4{32'h1388_0000 ^ sum}};
        end
    endfunction

    // ---------------- monitors on the DUT's ports ----------------
    integer job_cyc;            // clocks from START to DONE_IRQ
    integer job_mac;            // mac_fire in this job
    integer job_raw;            // raw sums handed to post-processing in this job
    integer job_req;            // block 08 requests since the last arm point
    integer n_jobs_started;
    reg     in_job, raw_q;
    reg     mon_en;
    // error injection: answer block 08 request number inj_target with an error
    reg     inj_arm;
    integer inj_target;
    assign  inject_err = inj_arm && (job_req == inj_target);

    always @(posedge CLK) begin
        if (RST_N !== 1'b1) begin
            in_job = 1'b0; raw_q = 1'b0;
        end else begin
            if (m_req_valid === 1'b1 && m_req_ready === 1'b1) job_req = job_req + 1;
            if (job_init === 1'b1) begin
                in_job = 1'b1; job_cyc = 0; job_mac = 0; job_raw = 0; job_req = 0;
                n_jobs_started = n_jobs_started + 1;
            end else if (in_job) begin
                if (DONE_IRQ === 1'b1) in_job = 1'b0;
                else                   job_cyc = job_cyc + 1;
            end
            if (mac_fire === 1'b1) job_mac = job_mac + 1;
            // each raw sum: raw_valid rises once per slot, inside a job. (Outside a job the
            // last held sum may reappear after a TEST_SCAN period, which masks raw_valid.)
            if (raw_valid === 1'b1 && !raw_q && in_job) begin
                if (mon_en) begin
                    chk(job_raw < 8 && raw_data === gold_raw[job_raw], "raw sum from DOMEM != golden dot product");
                    if (job_raw < 8 && raw_data !== gold_raw[job_raw] && errors <= 12)
                        $display("      slot %0d: got %0d, expected %0d", job_raw, $signed(raw_data), gold_raw[job_raw]);
                end
                job_raw = job_raw + 1;
            end
            raw_q = (raw_valid === 1'b1);
            if (^{MISO, DONE_IRQ, ci_req_valid, ci_rsp_ready, job_init, invalidate_job} === 1'bx) begin
                errors = errors + 1;
                if (errors <= 40) $display("FAIL t=%0t X on a DUT output", $time);
            end
        end
    end

    // ---------------- host commands ----------------
    reg [7:0]  st;
    reg [31:0] rd;

    task cmd;                   // one frame; the reply status must be exp
        input [7:0]      op;
        input [7:0]      addr;
        input [31:0]     data;
        input [7:0]      exp;
        input [8*80-1:0] msg;
        begin
            host_frame(op, addr, data, st, rd);
            chk(st === exp, msg);
            if (st !== exp && errors <= 12) $display("      op %h addr %h: status %h, expected %h", op, addr, st, exp);
        end
    endtask

    task rd_csr;
        input  [7:0]  addr;
        output [31:0] val;
        begin
            cmd(OP_RD_CSR, addr, 32'd0, HOST_OK, "RD_CSR must always be accepted");
            val = rd;
        end
    endtask

    reg [31:0] status;
    task wait_status;           // poll STATUS until (STATUS & mask) == want
        input [31:0]     mask;
        input [31:0]     want;
        input integer    max_polls;
        input [8*80-1:0] msg;
        integer p;
        begin
            p = 0;
            rd_csr(REG_STATUS, status);
            while ((status & mask) !== want && p < max_polls) begin
                rd_csr(REG_STATUS, status);
                p = p + 1;
            end
            chk((status & mask) === want, msg);
        end
    endtask

    task wait_irq;
        input integer max_clocks;
        integer c;
        begin
            c = 0;
            while (DONE_IRQ !== 1'b1 && c < max_clocks) begin
                @(negedge CLK);
                c = c + 1;
            end
            chk(DONE_IRQ === 1'b1, "DONE_IRQ did not rise");
        end
    endtask

    task do_reset;              // RST_N low over three rising edges, released on a falling edge
        begin
            CS_N = 1'b1; MOSI = 1'b0;
            RST_N = 1'b0;
            repeat (3) @(negedge CLK);
            RST_N = 1'b1;
            @(negedge CLK);
        end
    endtask

    task send_helpers;          // SECURE: LOAD_H words from U_PUF.n_helper up to 63
        integer hw;
        begin
            for (hw = U_PUF.n_helper; hw < 64; hw = hw + 1)
                cmd(OP_LOAD_H, hw[7:0], {16'd0, 16'h4800 ^ hw[15:0]}, HOST_OK, "LOAD_H not accepted");
        end
    endtask

    task boot;                  // SECURE: helper data, then wait for the key; plain: nothing
        begin
            if (SECURE != 0) begin
                send_helpers;
                wait_status(32'h0001_0001, 32'h0001_0000, 40, "power-up: KEY_VALID = 1 and BUSY = 0");
            end
        end
    endtask

    integer w_retries;
    task load_w;                // LOAD_W with retry while BUSY (ASCON decrypting / row being written)
        input [7:0]  addr;
        input [15:0] data;
        integer t;
        begin
            t = 0;
            host_frame(OP_LOAD_W, addr, {16'd0, data}, st, rd);
            while (st === HOST_BUSY && t < 60) begin
                w_retries = w_retries + 1;
                t = t + 1;
                host_frame(OP_LOAD_W, addr, {16'd0, data}, st, rd);
            end
            chk(st === HOST_OK, "LOAD_W not accepted");
        end
    endtask

    task load_weights;          // 32 rows in order; SECURE: nonce + tag first, ciphertext, wait for the tag check
        input bad_tag;
        integer    r;
        reg [127:0] tag;
        begin
            if (SECURE != 0) begin
                nonce_v = {$random(seed), $random(seed), $random(seed), $random(seed)};
                tag = make_tag(0);
                if (bad_tag) tag = tag ^ 128'd1;
                for (r = 0; r < 4; r = r + 1) begin
                    cmd(OP_WR_CSR, REG_NONCE0 + r, nonce_v[127 - 32*r -: 32], HOST_OK, "write NONCE");
                    cmd(OP_WR_CSR, REG_TAG0 + r,   tag[127 - 32*r -: 32],     HOST_OK, "write TAG");
                end
            end
            for (r = 0; r < 32; r = r + 1)
                load_w(r[7:0], (SECURE != 0) ? (weight_row(r) ^ ks(r, nonce_v)) : weight_row(r));
            if (!bad_tag)
                wait_status(32'h0000_0015, 32'h0000_0010, 60, "WEIGHTS_READY after 32 rows (and the tag check)");
        end
    endtask

    task load_inputs;
        integer b;
        begin
            for (b = 0; b < 32; b = b + 1)
                cmd(OP_LOAD_X, b[7:0], {24'd0, act[b]}, HOST_OK, "LOAD_X not accepted");
        end
    endtask

    task load_config;
        integer c;
        begin
            for (c = 0; c < 4; c = c + 1) begin
                cmd(OP_WR_CSR, REG_BIAS0  + 2*c, bias_v[c],            HOST_OK, "write BIAS");
                cmd(OP_WR_CSR, REG_SHIFT0 + 2*c, {27'd0, shift_v[c]}, HOST_OK, "write SHIFT");
            end
        end
    endtask

    reg [31:0] c_cyc, c_mac, c_stall;
    task finish_job;            // wait for DONE, check flags and counters, read and check the 8 bytes
        integer b;
        begin
            wait_irq(200000);
            rd_csr(REG_STATUS, status);
            chk(status[ST_DONE] === 1'b1 && status[ST_ERROR] === 1'b0 && status[ST_BUSY] === 1'b0 &&
                status[ST_OUTPUT_READY] === 1'b1 && status[15:8] === 8'd0, "STATUS after a good job");
            rd_csr(REG_CYCLE, c_cyc); rd_csr(REG_MAC, c_mac); rd_csr(REG_STALL, c_stall);
            chk(c_mac === 32'd128, "MAC_COUNT != 128");
            chk(c_cyc === job_cyc, "CYCLE_COUNT != clocks from START to DONE");
            chk(c_cyc - c_stall === N_FIXED, "CYCLE_COUNT - STALL_COUNT != 395");
            chk(job_mac == 64 && job_raw == 8, "64 CCU updates and 8 raw sums per job");
            if ((c_cyc !== job_cyc || c_cyc - c_stall !== N_FIXED) && errors <= 12)
                $display("      CYCLE %0d (testbench %0d) STALL %0d MAC %0d", c_cyc, job_cyc, c_stall, c_mac);
            for (b = 7; b >= 0; b = b - 1) begin          // any order is allowed; use 7..0
                cmd(OP_READ_OUT, b[7:0], 32'd0, HOST_OK, "READ_OUT not accepted");
                chk(rd === {24'd0, gold_u8[b]}, "output byte != golden");
                if (rd !== {24'd0, gold_u8[b]} && errors <= 12)
                    $display("      byte %0d: got %0d, expected %0d (raw %0d)", b, rd, gold_u8[b], gold_raw[b]);
            end
            cmd(OP_WR_CSR, REG_CONTROL, CTRL_CLEAR, HOST_OK, "CLEAR_STATUS");
            chk(DONE_IRQ === 1'b0, "DONE_IRQ still high after CLEAR_STATUS");
        end
    endtask

    task run_job;               // inputs + config + START + check (weights already loaded)
        begin
            make_gold;
            load_inputs;
            load_config;
            cmd(OP_WR_CSR, REG_CONTROL, CTRL_START, HOST_OK, "START not accepted");
            finish_job;
        end
    endtask

    task random_data;
        integer b;
        begin
            for (b = 0; b < 32; b = b + 1) act[b] = $random(seed);
            for (b = 0; b < 4;  b = b + 1) begin
                bias_v[b]  = ({$random(seed)} % 3 == 0) ? $random(seed) : (({$random(seed)} % 40001) - 20000);
                shift_v[b] = ({$random(seed)} % 4 == 0) ? $random(seed) : ({$random(seed)} % 12);
            end
        end
    endtask

    initial begin
        #2000000000;
        $display("FAIL watchdog: simulation did not finish");
        $finish;
    end

    // ---------------- main sequence ----------------
    integer jb, fault_n, exp_mac, req_before, j0, n_fault, n_recover;
    reg [15:0] zrow;
    reg [15:0] raw_rd [0:159];
    reg [15:0] ref_m  [0:31];
    integer    r, rr, b, n_masked;
    reg [15:0] wk, bs;
    reg        pub_since_reset;
    initial begin
        pub_since_reset = 1'b0;
        seed = SEED; errors = 0; checks = 0; w_retries = 0; mon_en = 1'b1;
        job_cyc = 0; job_mac = 0; job_raw = 0; job_req = 0; n_jobs_started = 0; in_job = 1'b0; raw_q = 1'b0;
        inj_arm = 1'b0; inj_target = 0; n_fault = 0; n_recover = 0;
        RST_N = 1'b0; TEST_SCAN = 1'b0; CS_N = 1'b1; MOSI = 1'b0; scan_out = 1'b0;
        stall_en = 1'b0; puf_fail = 1'b0; raw_fail = 1'b0;
        nonce_v = 128'd0;
        $display("tb_system: SECURE = %0d, block 08 = %0s", SECURE,
`ifdef REAL_PERIPH
                 "periph_real (periph_ctrl.v + array models)");
`else
                 "periph_stub (random waits, error injection)");
`endif

        // ============ 1: reset / power-up ============
        do_reset;
        if (SECURE != 0) begin
            rd_csr(REG_STATUS, status);
            chk(status[ST_BUSY] === 1'b1 && status[ST_KEY_VALID] === 1'b0 && status[15:8] === 8'd26,
                "STATUS during power-up: BUSY, no key, state KEY_RECON");
            cmd(OP_LOAD_W, 8'd0, 32'h0000_1234, HOST_BUSY, "LOAD_W before the key is ready");
            cmd(OP_WR_CSR, REG_BIAS0, 32'd5,    HOST_BUSY, "WR_CSR before the key is ready");
            cmd(OP_LOAD_H, 8'd0, 32'h0000_00AA, HOST_OK,   "LOAD_H word 0 at power-up");
            cmd(OP_LOAD_H, 8'd1, 32'h0000_0055, HOST_OK,   "LOAD_H word 1 at power-up");
            cmd(OP_LOAD_H, 8'd5, 32'h0000_0001, HOST_ERR,  "LOAD_H out of order");
            // addresses above 63 while the PUF is ready: ERROR, and nothing reaches the PUF.
            // 0x42 cut to 6 bits is 2 (the next legal word); 0x80 / 0xC1 cut are 0 / 1.
            chk(helper_ready === 1'b1, "PUF not ready for helper words");
            cmd(OP_LOAD_H, 8'h42, 32'h0000_BAD1, HOST_ERR, "LOAD_H address 0x42");
            cmd(OP_LOAD_H, 8'h80, 32'h0000_BAD2, HOST_ERR, "LOAD_H address 0x80");
            cmd(OP_LOAD_H, 8'hC1, 32'h0000_BAD3, HOST_ERR, "LOAD_H address 0xC1");
            chk(U_PUF.n_helper == 2 && U_PUF.h_log[0] === 16'h00AA && U_PUF.h_log[1] === 16'h0055,
                "an invalid LOAD_H address reached the PUF");
            rd_csr(REG_STATUS, status);
            chk(status[ST_KEY_VALID] === 1'b0 && status[ST_BUSY] === 1'b1, "key made before all 64 helper words");
            boot;
            chk(U_PUF.n_start == 1 && U_PUF.n_helper == 64, "puf_start once, 64 helper words");
            host_frame(OP_LOAD_H, 8'd2, 32'h0000_0001, st, rd);   // BUSY or ERROR; never accepted
            chk(st !== HOST_OK && U_PUF.n_helper == 64, "LOAD_H accepted after the key is ready");
        end else begin
            cmd(OP_LOAD_H, 8'd0, 32'h0000_00AA, HOST_ERR, "LOAD_H without a PUF");
            cmd(OP_RD_PUF, 8'd0, 32'd0,         HOST_ERR, "RD_PUF in the plaintext build");
        end
        rd_csr(REG_STATUS, status);
        chk(status === ((SECURE != 0) ? 32'h0001_0000 : 32'h0000_0000), "STATUS after reset");
        rd_csr(REG_FORMAT, rd); chk(rd === FORMAT_VALUE, "FORMAT");
        rd_csr(REG_SHAPE, rd);  chk(rd === SHAPE_VALUE,  "SHAPE");
        cmd(OP_READ_OUT, 8'd0, 32'd0, HOST_BUSY, "READ_OUT before any job");
        cmd(OP_READ_OUT, 8'd8, 32'd0, HOST_ERR,  "READ_OUT address 8");
        cmd(OP_WR_CSR, REG_CONTROL, CTRL_START, HOST_BUSY, "START without weights and inputs");
        cmd(OP_WR_CSR, REG_STATUS, 32'd1, HOST_ERR, "write to a read-only register");
        cmd(OP_RD_CSR, 8'h30, 32'd0, HOST_ERR, "read of an unlisted register");
        cmd(8'h09, 8'h00, 32'd0, HOST_ERR, "unknown opcode");
        chk(n_jobs_started == 0, "a job started without START");
        $display("1 reset / power-up .................. done, errors so far: %0d", errors);

        // ============ 2: the team's example job ============
        begin : example_job
            reg [8*16-1:0] dummy;
            integer A0 [0:15]; integer A1 [0:15];
            integer W0 [0:15]; integer W1 [0:15]; integer W2 [0:15]; integer W3 [0:15];
            // docs/cim-chip-guide/content/diagram.js, "example"
            A0[0]=12; A0[1]=0; A0[2]=255; A0[3]=7; A0[4]=100; A0[5]=3; A0[6]=64; A0[7]=9;
            A0[8]=200; A0[9]=1; A0[10]=50; A0[11]=18; A0[12]=53; A0[13]=6; A0[14]=99; A0[15]=30;
            A1[0]=40; A1[1]=8; A1[2]=16; A1[3]=120; A1[4]=5; A1[5]=77; A1[6]=2; A1[7]=33;
            A1[8]=0; A1[9]=90; A1[10]=11; A1[11]=250; A1[12]=162; A1[13]=4; A1[14]=60; A1[15]=21;
            W0[0]=37; W0[1]=-90; W0[2]=12; W0[3]=64; W0[4]=-5; W0[5]=100; W0[6]=-128; W0[7]=7;
            W0[8]=55; W0[9]=-33; W0[10]=20; W0[11]=1; W0[12]=3; W0[13]=-77; W0[14]=90; W0[15]=15;
            W1[0]=-20; W1[1]=5; W1[2]=0; W1[3]=1; W1[4]=2; W1[5]=-3; W1[6]=4; W1[7]=0;
            W1[8]=-40; W1[9]=1; W1[10]=6; W1[11]=-2; W1[12]=3; W1[13]=9; W1[14]=0; W1[15]=-4;
            W2[0]=10; W2[1]=10; W2[2]=0; W2[3]=-10; W2[4]=5; W2[5]=5; W2[6]=0; W2[7]=1;
            W2[8]=-1; W2[9]=2; W2[10]=3; W2[11]=0; W2[12]=-6; W2[13]=1; W2[14]=1; W2[15]=1;
            W3[0]=127; W3[1]=-1; W3[2]=2; W3[3]=3; W3[4]=0; W3[5]=1; W3[6]=-7; W3[7]=8;
            W3[8]=0; W3[9]=2; W3[10]=2; W3[11]=2; W3[12]=-2; W3[13]=0; W3[14]=5; W3[15]=1;
            for (i = 0; i < 16; i = i + 1) begin
                act[i] = A0[i]; act[16 + i] = A1[i];
                wgt[i] = W0[i]; wgt[16 + i] = W1[i]; wgt[32 + i] = W2[i]; wgt[48 + i] = W3[i];
            end
            bias_v[0] = 32'd256; bias_v[1] = 32'd100; bias_v[2] = -32'd50; bias_v[3] = 32'd100;
            shift_v[0] = 5'd7; shift_v[1] = 5'd2; shift_v[2] = 5'd2; shift_v[3] = 5'd4;
        end
        make_gold;
        chk(weight_row(7) === 16'h2252 && weight_row(0) === 16'hBB91, "weight packing: rows 7 and 0 of channel 0 (guide: 2252, BB91)");
        chk(gold_raw[0] == 16665 && gold_raw[1] == -7428 && gold_raw[2] == 343 && gold_raw[3] == 2239 &&
            gold_raw[4] == 19675 && gold_raw[5] == -759 && gold_raw[6] == -951 && gold_raw[7] == 6490,
            "golden model: raw sums of the example job");
        chk(gold_u8[0] == 132 && gold_u8[1] == 0 && gold_u8[2] == 73 && gold_u8[3] == 146 &&
            gold_u8[4] == 155 && gold_u8[5] == 0 && gold_u8[6] == 0 && gold_u8[7] == 255,
            "golden model: output bytes of the example job");
        load_weights(1'b0);
        load_inputs;
        load_config;
        rd_csr(REG_STATUS, status);
        chk(status[ST_INPUT_READY] === 1'b1 && status[ST_WEIGHTS_READY] === 1'b1 && status[ST_BUSY] === 1'b0,
            "STATUS before START: inputs and weights ready");
        cmd(OP_WR_CSR, REG_CONTROL, CTRL_START, HOST_OK, "START");
        // while the job runs: status readable, everything else BUSY
        rd_csr(REG_STATUS, status);
        chk(status[ST_BUSY] === 1'b1 && status[ST_JOB_ACTIVE] === 1'b1 && status[ST_DONE] === 1'b0 &&
            status[15:8] >= 8'd2 && status[15:8] <= 8'd23, "STATUS while the job runs");
        if (DONE_IRQ !== 1'b1) begin
            cmd(OP_LOAD_X,  8'd0, 32'h55,  HOST_BUSY, "LOAD_X while a job runs");
            cmd(OP_WR_CSR,  REG_BIAS0, 32'h7FFF, HOST_BUSY, "WR_CSR while a job runs");
            cmd(OP_WR_CSR,  REG_CONTROL, CTRL_START, HOST_BUSY, "START while a job runs");
            cmd(OP_LOAD_W,  8'd0, 32'h1,   HOST_BUSY, "LOAD_W while a job runs");
            cmd(OP_READ_OUT, 8'd0, 32'd0,  HOST_BUSY, "READ_OUT while a job runs");
        end
        finish_job;
        chk(n_jobs_started == 1, "exactly one job");
        $display("2 example job (132 0 73 146 155 0 0 255), %0d clocks ... done, errors so far: %0d", c_cyc, errors);

        // ============ 3: consume rule, weights reused ============
        random_data;
        make_gold;
        load_inputs;                                    // the other input bank
        load_config;
        cmd(OP_WR_CSR, REG_CONTROL, CTRL_START, HOST_OK, "START with reused weights");
        wait_irq(200000);
        // results are published but not read: the next START must wait
        random_data;
        load_inputs;
        cmd(OP_WR_CSR, REG_CONTROL, CTRL_START, HOST_BUSY, "START before the previous results were read");
        for (i = 0; i < 7; i = i + 1) cmd(OP_READ_OUT, i[7:0], 32'd0, HOST_OK, "READ_OUT");
        cmd(OP_WR_CSR, REG_CONTROL, CTRL_START, HOST_BUSY, "START with one byte still unread");
        cmd(OP_READ_OUT, 8'd7, 32'd0, HOST_OK, "READ_OUT of the last byte");
        chk(rd === {24'd0, gold_u8[7]}, "byte 7 of the unread job");
        make_gold;
        load_config;
        cmd(OP_WR_CSR, REG_CONTROL, CTRL_START | CTRL_CLEAR, HOST_OK, "START after all bytes were read");
        finish_job;
        chk(n_jobs_started == 3, "three jobs so far");
        $display("3 consume rule, weights reused ...... done, errors so far: %0d", errors);

        // ============ 4: extreme sums ============
        for (i = 0; i < 16; i = i + 1) begin
            act[i]      = 8'd255;
            act[16 + i] = 17 * i;
            wgt[i]      = 8'h80;                        // -128
            wgt[16 + i] = 8'h7F;                        //  127
            wgt[32 + i] = i[0] ? 8'h80 : 8'h7F;
            wgt[48 + i] = i - 8;
        end
        bias_v[0] = 32'd522240; bias_v[1] = 32'd0; bias_v[2] = -32'd1; bias_v[3] = 32'h7FFF_FFFF;
        shift_v[0] = 5'd0; shift_v[1] = 5'd12; shift_v[2] = 5'd0; shift_v[3] = 5'd31;
        make_gold;
        chk(gold_raw[0] == -522240 && gold_raw[1] == 518160, "golden model: the two extreme sums");
        load_weights(1'b0);                             // address 0 restarts the weight batch
        run_job;
        $display("4 extreme sums ...................... done, errors so far: %0d", errors);

        // ============ 5: rejected host commands ============
        cmd(OP_LOAD_X, 8'd1,  32'h11, HOST_ERR, "LOAD_X must start at address 0");
        cmd(OP_LOAD_X, 8'd0,  32'h11, HOST_OK,  "LOAD_X 0");
        cmd(OP_LOAD_X, 8'd0,  32'h11, HOST_OK,  "LOAD_X 0 again (restart)");
        cmd(OP_LOAD_X, 8'd2,  32'h11, HOST_ERR, "LOAD_X skipping address 1");
        cmd(OP_LOAD_X, 8'h21, 32'h11, HOST_ERR, "LOAD_X address 33");
        host_abort(OP_LOAD_X, 8'd1, 32'hEE, 30);        // given up before edge 49: no effect
        host_abort(OP_LOAD_X, 8'd1, 32'hEE, 48);
        cmd(OP_LOAD_X, 8'd1,  32'h22, HOST_OK,  "LOAD_X 1 after two aborted frames");
        cmd(OP_LOAD_X, 8'd1,  32'h22, HOST_ERR, "LOAD_X 1 twice");
        cmd(OP_WR_CSR, REG_CONTROL, CTRL_START, HOST_BUSY, "START with 2 of 32 input bytes");
        if (SECURE == 0) begin
            cmd(OP_LOAD_W, 8'd5,  32'h1, HOST_ERR, "LOAD_W out of order");
            cmd(OP_LOAD_W, 8'h20, 32'h1, HOST_ERR, "LOAD_W address 32");
            cmd(OP_LOAD_W, 8'd0,  32'h1, HOST_OK,  "LOAD_W 0 restarts the batch");
            rd_csr(REG_STATUS, status);
            chk(status[ST_WEIGHTS_READY] === 1'b0, "WEIGHTS_READY must drop when a batch restarts");
            cmd(OP_LOAD_W, 8'd2,  32'h1, HOST_ERR, "LOAD_W skipping row 1");
            random_data; make_gold; load_inputs;
            cmd(OP_WR_CSR, REG_CONTROL, CTRL_START, HOST_BUSY, "START with 1 of 32 weight rows");
        end
        load_weights(1'b0);
        random_data;
        run_job;
        $display("5 rejected host commands ............ done, errors so far: %0d", errors);

        // ============ 6: random jobs, random waits ============
        stall_en = 1'b1;
        for (jb = 0; jb < N_JOBS; jb = jb + 1) begin
            host_gap = {$random(seed)} % 4;
            if (jb % 3 == 0) begin
                for (i = 0; i < 64; i = i + 1) wgt[i] = $random(seed);
                load_weights(1'b0);
            end
            random_data;
            run_job;
        end
        stall_en = 1'b0; host_gap = 0;
        $display("6 random jobs (%0d) with waits ....... done, errors so far: %0d", N_JOBS, errors);

        // ============ 7: TEST_SCAN ============
        random_data; make_gold; load_inputs; load_config;
        cmd(OP_WR_CSR, REG_CONTROL, CTRL_START, HOST_OK, "START");
        wait_irq(200000);
        j0 = n_jobs_started;
        TEST_SCAN = 1'b1; scan_out = 1'b1; #1;
        chk(DONE_IRQ === 1'b0, "DONE_IRQ not masked by TEST_SCAN");
        if (SECURE != 0) chk(MISO === 1'b0, "scan data on MISO after the key exists (scan_lock)");
        else             chk(MISO === 1'b1, "MISO != scan_out in TEST_SCAN");
        host_frame(OP_WR_CSR, REG_CONTROL, CTRL_START | CTRL_CLEAR, st, rd);   // ignored
        TEST_SCAN = 1'b0; scan_out = 1'b0; #1;
        chk(DONE_IRQ === 1'b1 && n_jobs_started == j0, "state changed during TEST_SCAN");
        do_reset; boot;                                 // rule: reset after scan mode
        pub_since_reset = 1'b0;
        $display("7 TEST_SCAN ......................... done, errors so far: %0d", errors);

`ifndef REAL_PERIPH
        // ============ 8: an error response at every memory transaction ============
        for (i = 0; i < 64; i = i + 1) wgt[i] = $random(seed);
        for (fault_n = 0; fault_n < N_TXN; fault_n = fault_n + FAULT_STEP) begin
            stall_en = (fault_n % 2 == 1);
            load_weights(1'b0);
            random_data; make_gold; load_inputs; load_config;
            inj_target = fault_n; inj_arm = 1'b1;       // job_req restarts at 0 on START
            mon_en = 1'b0;                              // raw sums of a broken job are not checked
            cmd(OP_WR_CSR, REG_CONTROL, CTRL_START, HOST_OK, "START (fault test)");
            wait_irq(200000);
            inj_arm = 1'b0;
            req_before = U_PERIPH.n_req;
            rd_csr(REG_STATUS, status);
            chk(status[ST_ERROR] === 1'b1 && status[ST_DONE] === 1'b0 && status[ST_BUSY] === 1'b0 &&
                status[15:8] === 8'd24 && status[ST_INPUT_READY] === 1'b0 &&
                status[ST_WEIGHTS_READY] === 1'b0, "STATUS after a fault");
            // a bank published by an earlier good job (since the last reset) stays published
            chk(status[ST_OUTPUT_READY] === pub_since_reset, "OUTPUT_READY after a fault");
            exp_mac = (fault_n < 16) ? 0 : (fault_n >= 160) ? 128 : 16 * ((fault_n - 16) / 18);
            rd_csr(REG_MAC, c_mac);   chk(c_mac === exp_mac, "MAC_COUNT after a fault");
            rd_csr(REG_CYCLE, c_cyc); chk(c_cyc === job_cyc, "CYCLE_COUNT after a fault");
            chk(job_req == fault_n + 1, "block 08 requests issued up to the failing one");
            cmd(OP_READ_OUT, 8'd0, 32'd0,            HOST_BUSY, "READ_OUT in FAULT");
            cmd(OP_LOAD_X,   8'd0, 32'd1,            HOST_BUSY, "LOAD_X in FAULT");
            cmd(OP_LOAD_W,   8'd0, 32'd1,            HOST_BUSY, "LOAD_W in FAULT");
            cmd(OP_WR_CSR, REG_CONTROL, CTRL_START,  HOST_BUSY, "START in FAULT");
            cmd(OP_WR_CSR, REG_CONTROL, CTRL_CLEAR,  HOST_OK,   "CLEAR_STATUS in FAULT");
            rd_csr(REG_STATUS, status);
            chk(status[ST_ERROR] === 1'b0 && status[15:8] === 8'd24 && DONE_IRQ === 1'b0,
                "CLEAR_STATUS clears the flag but not the FAULT state");
            chk(U_PERIPH.n_req == req_before, "a memory request was issued in FAULT");
            n_fault = n_fault + 1;
            mon_en = 1'b1;
            do_reset; boot;
            pub_since_reset = 1'b0;
            if (fault_n % 16 == 5) begin                // recovery: reset, reload, good job
                stall_en = 1'b0;
                load_weights(1'b0);
                random_data;
                run_job;
                n_recover = n_recover + 1;
                pub_since_reset = 1'b1;
            end
        end
        stall_en = 1'b0;
        // an error on a weight-row write (outside a job)
        job_req = 0; inj_target = 9; inj_arm = 1'b1;
        if (SECURE != 0) begin
            nonce_v = 128'd7;
            for (i = 0; i < 4; i = i + 1) cmd(OP_WR_CSR, REG_NONCE0 + i, nonce_v[127 - 32*i -: 32], HOST_OK, "write NONCE");
        end
        for (i = 0; i < 16 && DONE_IRQ !== 1'b1; i = i + 1) begin
            host_frame(OP_LOAD_W, i[7:0], 32'h0000_0F0F, st, rd);
            while (st === HOST_BUSY && DONE_IRQ !== 1'b1) host_frame(OP_LOAD_W, i[7:0], 32'h0000_0F0F, st, rd);
        end
        wait_irq(20000);
        inj_arm = 1'b0;
        rd_csr(REG_STATUS, status);
        chk(status[ST_ERROR] === 1'b1 && status[15:8] === 8'd24 && status[ST_WEIGHTS_READY] === 1'b0,
            "FAULT after a failed weight-row write");
        cmd(OP_LOAD_W, 8'd0, 32'd1, HOST_BUSY, "LOAD_W in FAULT");
        do_reset; boot;
        for (i = 0; i < 64; i = i + 1) wgt[i] = $random(seed);
        load_weights(1'b0);
        random_data;
        run_job;
        $display("8 faults: %0d injected, %0d recoveries . done, errors so far: %0d", n_fault + 1, n_recover + 1, errors);
`endif

        // ============ 9: security only ============
        if (SECURE != 0) begin
            // NONCE / TAG are frozen while a batch is being loaded
            for (i = 0; i < 64; i = i + 1) wgt[i] = $random(seed);
            nonce_v = 128'h0123_4567_89AB_CDEF_0011_2233_4455_6677;
            for (i = 0; i < 4; i = i + 1) cmd(OP_WR_CSR, REG_NONCE0 + i, nonce_v[127 - 32*i -: 32], HOST_OK, "write NONCE");
            rd_csr(REG_NONCE0, rd); chk(rd === 32'h0123_4567, "NONCE0 reads back bits 127:96");
            rd_csr(REG_NONCE0 + 3, rd); chk(rd === 32'h4455_6677, "NONCE3 reads back bits 31:0");
            load_w(8'd0, weight_row(0) ^ ks(0, nonce_v));
            cmd(OP_WR_CSR, REG_NONCE0, 32'hFFFF_FFFF, HOST_BUSY, "NONCE write during a weight batch");
            cmd(OP_WR_CSR, REG_TAG0,   32'hFFFF_FFFF, HOST_BUSY, "TAG write during a weight batch");
            cmd(OP_WR_CSR, REG_BIAS0,  32'd3,         HOST_OK,   "BIAS write during a weight batch");
            rd_csr(REG_STATUS, status);
            chk(status[ST_WEIGHTS_READY] === 1'b0, "WEIGHTS_READY during a batch");
            // a wrong tag: all 32 rows are written to 0, then FAULT with AUTH_ERROR
            do_reset; boot;
            for (i = 0; i < 64; i = i + 1) wgt[i] = 8'hFF;
            load_weights(1'b1);
            wait_irq(60000);
            rd_csr(REG_STATUS, status);
            chk(status[ST_ERROR] === 1'b1 && status[ST_AUTH_ERROR] === 1'b1 && status[ST_PUF_ERROR] === 1'b0 && status[15:8] === 8'd24 &&
                status[ST_WEIGHTS_READY] === 1'b0, "STATUS after a wrong tag");
            for (i = 0; i < 32; i = i + 1) begin
                zrow = U_PERIPH.ws_mem[i];
                chk(zrow === 16'd0, "weight row not erased after a wrong tag");
            end
            cmd(OP_LOAD_X, 8'd0, 32'd1, HOST_BUSY, "LOAD_X after a wrong tag (FAULT)");
            cmd(OP_WR_CSR, REG_CONTROL, CTRL_START, HOST_BUSY, "START after a wrong tag");
            chk(U_ASCON.n_last >= 1, "asc_ct_last never seen");
            // the same weights with the right tag work after a reset
            do_reset; boot;
            for (i = 0; i < 64; i = i + 1) wgt[i] = $random(seed);
            load_weights(1'b0);
            random_data;
            run_job;
            // START is refused between the last row and the end of the tag check
            // (covered by WEIGHTS_READY in load_weights); a key failure at power-up:
            puf_fail = 1'b1;
            do_reset;
            send_helpers;
            wait_irq(20000);
            rd_csr(REG_STATUS, status);
            chk(status[ST_ERROR] === 1'b1 && status[ST_KEY_VALID] === 1'b0 && status[15:8] === 8'd24 &&
                status[ST_PUF_ERROR] === 1'b1 && status[ST_AUTH_ERROR] === 1'b0,
                "FAULT with PUF_ERROR (not AUTH_ERROR) when the key cannot be made");
            TEST_SCAN = 1'b1; scan_out = 1'b1; #1;
            chk(MISO === 1'b1, "scan must still work when there is no key");
            TEST_SCAN = 1'b0; scan_out = 1'b0;
            cmd(OP_LOAD_W, 8'd0, 32'd1, HOST_BUSY, "LOAD_W without a key");
            puf_fail = 1'b0;
            do_reset; boot;
            for (i = 0; i < 64; i = i + 1) wgt[i] = $random(seed);
            load_weights(1'b0);
            random_data;
            run_job;
            $display("9 security: tag, zeroize, key ....... done, errors so far: %0d", errors);

            // ============ 10: enrollment (Alex's procedure, 2026-11-17) ============
            cmd(OP_RD_PUF, 8'd0, 32'd0, HOST_ERR, "RD_PUF in normal mode");
            req_before = U_PERIPH.n_req;
            // the serial port alone cannot open enrollment: TEST_SCAN pulsed after reset does nothing
            TEST_SCAN = 1'b1; repeat (5) @(negedge CLK); TEST_SCAN = 1'b0; @(negedge CLK);
            rd_csr(REG_STATUS, status);
            chk(status[ST_ENROLL_MODE] === 1'b0, "TEST_SCAN after reset opened enrollment");
            // the strap: TEST_SCAN held high through the reset pulse, dropped after RST_N rises
            CS_N = 1'b1; MOSI = 1'b0;
            TEST_SCAN = 1'b1;
            RST_N = 1'b0;
            repeat (3) @(negedge CLK);
            RST_N = 1'b1;
            repeat (3) @(negedge CLK);
            TEST_SCAN = 1'b0;
            @(negedge CLK);
            rd_csr(REG_STATUS, status);
            chk(status[ST_ENROLL_MODE] === 1'b1 && status[15:8] === 8'd30 && status[ST_KEY_VALID] === 1'b0 &&
                status[ST_BUSY] === 1'b0 && status[ST_PUF_RAW_VALID] === 1'b0, "STATUS in enrollment mode");
            // WR_CSR works (except START); everything else but RD_CSR and RD_PUF is ERROR
            cmd(OP_WR_CSR,   REG_BIAS0, 32'd77,      HOST_OK,  "WR_CSR in enrollment mode");
            rd_csr(REG_BIAS0, rd); chk(rd === 32'd77, "WR_CSR value in enrollment mode");
            cmd(OP_WR_CSR,   REG_CONTROL, CTRL_CLEAR, HOST_OK, "CLEAR_STATUS in enrollment mode");
            cmd(OP_WR_CSR,   REG_CONTROL, CTRL_START, HOST_ERR, "START in enrollment mode");
            cmd(OP_WR_CSR,   REG_STATUS, 32'd1,      HOST_ERR, "write to a read-only register in enrollment mode");
            cmd(OP_LOAD_W,   8'd0, 32'd1,            HOST_ERR, "LOAD_W in enrollment mode");
            cmd(OP_LOAD_X,   8'd0, 32'd1,            HOST_ERR, "LOAD_X in enrollment mode");
            cmd(OP_READ_OUT, 8'd0, 32'd0,            HOST_ERR, "READ_OUT in enrollment mode");
            cmd(OP_LOAD_H,   8'd0, 32'd1,            HOST_ERR, "LOAD_H in enrollment mode");
            chk(U_PUF.n_helper == 0, "a helper word reached the PUF in enrollment mode");
            cmd(OP_RD_PUF,   8'd32, 32'd0,           HOST_ERR, "RD_PUF row 32");
            cmd(OP_RD_PUF,   8'hE3, 32'd0,           HOST_ERR, "RD_PUF row 0xE3");
            // 3 reads + 2 more (the 0.85 V / 1.15 V reads on silicon) of every row = 160 RD_PUF
            for (rr = 0; rr < 5; rr = rr + 1)
                for (r = 0; r < 32; r = r + 1) begin
                    cmd(OP_RD_PUF, r[7:0], 32'd0, HOST_OK, "RD_PUF not accepted");
                    if (r == 0 && rr == 0)              // a second one while the first runs: BUSY
                        cmd(OP_RD_PUF, 8'd1, 32'd0, HOST_BUSY, "RD_PUF while an evaluation runs");
                    wait_status(32'h0008_0000, 32'h0008_0000, 10, "PUF_RAW_VALID after RD_PUF");
                    rd_csr(REG_PUF_RAW, rd);
                    chk(rd[31:21] === 11'd0 && rd[20:16] === r[4:0], "PUF_RAW row field");
                    chk((rd[15:0] & ~U_PUF.raw_weak(r)) === (U_PUF.raw_base(r) & ~U_PUF.raw_weak(r)),
                        "PUF_RAW stable bits != the row's value");
                    raw_rd[32*rr + r] = rd[15:0];
                end
            chk(U_PUF.raw_reads == 160, "160 raw evaluations");
            chk(U_PERIPH.n_req == req_before, "a memory request in enrollment mode (would set 08's PF_LOCK)");
            // off-chip enrollment program: mask every bit that ever disagreed, majority = reference
            n_masked = 0;
            for (r = 0; r < 32; r = r + 1) begin
                ref_m[r] = 16'hFFFF;
                for (rr = 1; rr < 5; rr = rr + 1) ref_m[r] = ref_m[r] & ~(raw_rd[32*rr + r] ^ raw_rd[r]);
                wk = U_PUF.raw_weak(r);
                bs = U_PUF.raw_base(r);
                for (b = 0; b < 16; b = b + 1) begin
                    if (!ref_m[r][b]) n_masked = n_masked + 1;
                    if (ref_m[r][b] && !wk[b]) chk(raw_rd[r][b] === bs[b], "reference value of a stable bit");
                end
                chk((ref_m[r] | wk) === 16'hFFFF, "a stable bit was masked");
            end
            // a 07 error during a raw read -> FAULT with PUF_ERROR, RD_PUF refused
            raw_fail = 1'b1;
            cmd(OP_RD_PUF, 8'd5, 32'd0, HOST_OK, "RD_PUF before the failing evaluation");
            wait_irq(2000);
            raw_fail = 1'b0;
            rd_csr(REG_STATUS, status);
            chk(status[ST_ERROR] === 1'b1 && status[ST_PUF_ERROR] === 1'b1 && status[15:8] === 8'd24 &&
                status[ST_PUF_RAW_VALID] === 1'b0, "FAULT after a failed raw read");
            cmd(OP_RD_PUF, 8'd5, 32'd0, HOST_ERR, "RD_PUF in FAULT");
            // the board ties TEST_SCAN to ground: next reset is a normal boot; the helper words go in
            do_reset;
            rd_csr(REG_STATUS, status);
            chk(status[ST_ENROLL_MODE] === 1'b0 && status[15:8] === 8'd26, "normal boot after enrollment");
            cmd(OP_RD_PUF, 8'd0, 32'd0, HOST_ERR, "RD_PUF after enrollment");
            for (r = 0; r < 32; r = r + 1) begin
                cmd(OP_LOAD_H, 2*r,     {16'd0, ref_m[r]},                HOST_OK, "LOAD_H mask word");
                cmd(OP_LOAD_H, 2*r + 1, {16'd0, raw_rd[r] & ref_m[r]},    HOST_OK, "LOAD_H offset word");
            end
            chk(U_PUF.h_log[0] === ref_m[0] && U_PUF.h_log[63] === (raw_rd[31] & ref_m[31]), "helper words stored in order");
            wait_status(32'h0001_0001, 32'h0001_0000, 40, "key after enrollment helper data");
            for (i = 0; i < 64; i = i + 1) wgt[i] = $random(seed);
            load_weights(1'b0);
            random_data;
            run_job;
            $display("10 enrollment: 160 raw reads, %0d bits masked ... done, errors so far: %0d", n_masked, errors);
        end

        // ---------------- summary ----------------
        repeat (5) @(negedge CLK);
        if (errors == 0 && U_PERIPH.perr == 0)
            $display("PASS: tb_system (SECURE = %0d), %0d jobs started, %0d frames, %0d LOAD_W retries, %0d checks, 0 errors",
                     SECURE, n_jobs_started, host_frames, w_retries, checks);
        else
            $display("FAIL: tb_system (SECURE = %0d), %0d errors, %0d block 08 protocol errors",
                     SECURE, errors, U_PERIPH.perr);
        $finish;
    end

endmodule

// plaintext bring-up configuration
module tb_system;
    tb_system_core #(.SECURE(0)) T ();
endmodule

// security configuration (PUF and ASCON stand-ins)
module tb_system_sec;
    tb_system_core #(.SECURE(1)) T ();
endmodule
