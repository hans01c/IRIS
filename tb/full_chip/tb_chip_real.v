// ============================================================================
// tb_chip_real.v -- whole digital chip with the REAL PUF + ASCON block
// Owner : Jiawei. Simulation only (2026-11-23). Run from the repo root (sim_all.sh does).
//
// DUT = digital_ctrl (SECURE=1, Jiawei v4) + cim_if (07) + ccu (11)
//       + puf_ascon_top / puf_ascon / puf_ctrl / ascon_dec (Ana/Alex)
//       + periph_real (Hans's periph_ctrl + behavioural arrays, PUF = puf_pat(row))
// Enrollment nets (enroll_mode, puf_raw_*) are connected (dtop_sim_jw.v had them tied off).
// Everything goes through the 3 serial pins. Expected data come from gen.py
// (official Ascon-AEAD128 model + Ana's puf_golden helper construction); the .hex
// files are in tb/full_chip/data. To remake them: python3 tb/full_chip/gen_chip_real.py .
//
// E1  enrollment boot (TEST_SCAN strap): 32 raw PUF reads == periph_real rows,
//     LOAD_H / LOAD_W refused, START -> ERROR
// N1  normal boot: 64 real helper words -> KEY_VALID
// N2  3 real ASCON weight images; 2 jobs each, outputs == golden
// N3  wrong tag -> 32 rows zeroized, FAULT with AUTH_ERROR; reset + boot recovers
// N4  boot with bad helper data (one key bit wrong) -> key made, but every batch fails the tag
// Optional plusargs (12/15): +ENROLL_DUMP=<file> writes E1's 32 raw rows for
// scripts/puf/enroll_host.py; +HELPER=<file> uses that script's helper words instead of data/helper.hex.
// ============================================================================
`timescale 1ns/1ps
module tb_chip_real;
    reg CLK = 1'b0, RST_N = 1'b0, TEST_SCAN = 1'b0, CS_N = 1'b1, MOSI = 1'b0;
    wire MISO, DONE_IRQ;
    always #2.5 CLK = ~CLK;                       // 5 ns, 200 MHz

    `include "host_bfm.vh"
    `include "cim_regs.vh"

    // ---------------- chip core ----------------
    wire job_init, invalidate_job, ci_req_valid, ci_req_ready, ci_idle, ci_rsp_valid, ci_rsp_error, ci_rsp_ready;
    wire [1:0] ci_target, ci_op;
    wire mac_en, acc_clear, ccu_first, ccu_sub, ccu_prod_ready, mac_fire;
    wire [4:0] ws_addr; wire [3:0] da_row, dm_addr; wire g;
    wire [15:0] host_w_data, fmt_row_data; wire [31:0] raw_data; wire raw_valid;
    wire puf_start, key_valid, ecc_fail, puf_kdf;
    wire helper_valid, helper_ready, helper_error; wire [5:0] helper_addr; wire [15:0] helper_data;
    wire asc_start, asc_ct_valid, asc_ct_last, asc_ct_ready, asc_w_valid, asc_w_accept, asc_done, tag_ok, zeroize;
    wire [15:0] asc_w_data; wire [127:0] asc_nonce, asc_tag_in;
    wire enroll_mode, puf_raw_req, puf_raw_ready, puf_raw_valid; wire [4:0] puf_raw_row; wire [15:0] puf_raw_data;
    wire puf_req_valid, puf_req_ready, puf_rsp_valid, puf_rsp_error, puf_rsp_ready; wire [4:0] puf_req_row; wire [15:0] puf_rsp_data;
    wire [127:0] ci_prod_data; wire ci_prod_valid; wire [31:0] ccu_acc;
    wire m_req_valid, m_req_ready, m_idle, m_rsp_valid, m_rsp_error, m_quiescent, m_rsp_ready;
    wire [1:0] m_target, m_op; wire [4:0] m_addr; wire [15:0] m_wdata; wire [127:0] m_rdata; wire grp_sel;
    wire scan_in;

    digital_ctrl #(.SECURE(1)) U_DC (
        .CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN), .CS_N(CS_N), .MOSI(MOSI), .MISO(MISO),
        .DONE_IRQ(DONE_IRQ), .scan_in(scan_in), .scan_out(1'b0),
        .job_init(job_init), .invalidate_job(invalidate_job),
        .ci_req_valid(ci_req_valid), .ci_target(ci_target), .ci_op(ci_op), .ci_req_ready(ci_req_ready),
        .ci_idle(ci_idle), .ci_rsp_valid(ci_rsp_valid), .ci_rsp_error(ci_rsp_error), .ci_rsp_ready(ci_rsp_ready),
        .mac_en(mac_en), .acc_clear(acc_clear), .ccu_first(ccu_first), .ccu_sub(ccu_sub),
        .ccu_prod_ready(ccu_prod_ready), .mac_fire(mac_fire),
        .ws_addr(ws_addr), .da_row(da_row), .dm_addr(dm_addr), .g(g),
        .host_w_data(host_w_data), .fmt_row_data(fmt_row_data), .raw_data(raw_data), .raw_valid(raw_valid),
        .puf_start(puf_start), .key_valid(key_valid), .ecc_fail(ecc_fail),
        .helper_valid(helper_valid), .helper_addr(helper_addr), .helper_data(helper_data),
        .helper_ready(helper_ready), .helper_error(helper_error),
        .asc_start(asc_start), .asc_ct_valid(asc_ct_valid), .asc_ct_last(asc_ct_last), .asc_ct_ready(asc_ct_ready),
        .asc_w_valid(asc_w_valid), .asc_w_accept(asc_w_accept), .asc_done(asc_done), .tag_ok(tag_ok),
        .zeroize(zeroize), .asc_nonce(asc_nonce), .asc_tag_in(asc_tag_in),
        .enroll_mode(enroll_mode), .puf_raw_req(puf_raw_req), .puf_raw_row(puf_raw_row),
        .puf_raw_ready(puf_raw_ready), .puf_raw_valid(puf_raw_valid), .puf_raw_data(puf_raw_data)
    );
    cim_if U_CI (
        .CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN), .job_init(job_init), .invalidate_job(invalidate_job),
        .ci_req_valid(ci_req_valid), .ci_target(ci_target), .ci_op(ci_op), .ci_req_ready(ci_req_ready),
        .ci_idle(ci_idle), .ci_rsp_valid(ci_rsp_valid), .ci_rsp_error(ci_rsp_error), .ci_rsp_ready(ci_rsp_ready),
        .ws_addr(ws_addr), .da_row(da_row), .dm_addr(dm_addr), .g(g),
        .asc_w_data(asc_w_data), .zeroize(zeroize), .fmt_row_data(fmt_row_data), .ccu_acc(ccu_acc),
        .key_valid(key_valid), .puf_req_valid(puf_req_valid), .puf_req_row(puf_req_row),
        .puf_req_ready(puf_req_ready), .puf_rsp_valid(puf_rsp_valid), .puf_rsp_error(puf_rsp_error),
        .puf_rsp_data(puf_rsp_data), .puf_rsp_ready(puf_rsp_ready),
        .ci_prod_data(ci_prod_data), .ci_prod_valid(ci_prod_valid), .raw_data(raw_data), .raw_valid(raw_valid),
        .m_req_valid(m_req_valid), .m_req_ready(m_req_ready), .m_idle(m_idle), .m_target(m_target), .m_op(m_op),
        .m_addr(m_addr), .m_wdata(m_wdata), .m_rsp_valid(m_rsp_valid), .m_rsp_error(m_rsp_error),
        .m_quiescent(m_quiescent), .m_rdata(m_rdata), .m_rsp_ready(m_rsp_ready)
    );
    periph_real U_PERIPH (
        .CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN),
        .m_req_valid(m_req_valid), .m_target(m_target), .m_op(m_op), .m_addr(m_addr),
        .m_wdata(m_wdata), .m_req_ready(m_req_ready), .m_idle(m_idle), .m_rsp_ready(m_rsp_ready),
        .m_rsp_valid(m_rsp_valid), .m_rsp_error(m_rsp_error), .m_quiescent(m_quiescent),
        .m_rdata(m_rdata), .grp_sel(grp_sel), .stall_en(1'b0), .inject_err(1'b0)
    );
    ccu #(.ACC_W(32)) U_CCU (
        .CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN),
        .ci_prod_data(ci_prod_data), .ci_prod_valid(ci_prod_valid), .mac_en(mac_en),
        .acc_clear(acc_clear), .ccu_first(ccu_first), .ccu_sub(ccu_sub),
        .ccu_acc(ccu_acc), .ccu_prod_ready(ccu_prod_ready), .mac_fire(mac_fire)
    );
    puf_ascon_top U_SEC (
        .CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN),
        .puf_start(puf_start), .key_valid(key_valid), .ecc_fail(ecc_fail), .puf_kdf(puf_kdf),
        .puf_req_valid(puf_req_valid), .puf_req_row(puf_req_row), .puf_req_ready(puf_req_ready),
        .puf_rsp_valid(puf_rsp_valid), .puf_rsp_error(puf_rsp_error), .puf_rsp_data(puf_rsp_data),
        .puf_rsp_ready(puf_rsp_ready),
        .host_h_valid(helper_valid), .host_h_addr({2'b00, helper_addr}), .host_h_data(helper_data),
        .host_h_ready(helper_ready), .host_h_error(helper_error),
        .host_w_data(host_w_data), .ct_step(asc_ct_valid), .asc_restart(asc_start),
        .asc_in_ready(asc_ct_ready), .asc_nonce(asc_nonce), .asc_tag_in(asc_tag_in),
        .asc_w_valid(asc_w_valid), .asc_w_data(asc_w_data), .asc_w_accept(asc_w_accept),
        .asc_done(asc_done), .tag_ok(tag_ok),
        .enroll_mode(enroll_mode), .puf_raw_req(puf_raw_req), .puf_raw_row(puf_raw_row),
        .puf_raw_ready(puf_raw_ready), .puf_raw_valid(puf_raw_valid), .puf_raw_data(puf_raw_data)
    );

    // ---------------- checks ----------------
    integer errors = 0, checks = 0, w_retries = 0, h_retries = 0, jobs = 0;
    task chk; input cond; input [8*80-1:0] msg;
        begin checks = checks + 1;
            if (cond !== 1'b1) begin errors = errors + 1; if (errors <= 30) $display("FAIL t=%0t %0s", $time, msg); end
        end endtask
    always @(posedge CLK) if (RST_N === 1'b1 && ^{MISO, DONE_IRQ, key_valid, ecc_fail} === 1'bx) begin
        errors = errors + 1; if (errors <= 30) $display("FAIL t=%0t X on an output", $time); end

    reg [7:0] st; reg [31:0] rd, status;
    task cmd; input [7:0] op, addr; input [31:0] data; input [7:0] exp; input [8*80-1:0] msg;
        begin host_frame(op, addr, data, st, rd); chk(st === exp, msg);
            if (st !== exp && errors <= 30) $display("      op %h addr %h: status %h, expected %h", op, addr, st, exp);
        end endtask
    task rd_csr; input [7:0] a; output [31:0] v; begin cmd(OP_RD_CSR, a, 0, HOST_OK, "RD_CSR"); v = rd; end endtask
    task wait_status; input [31:0] mask, want; input integer maxp; input [8*80-1:0] msg; integer p;
        begin p = 0; rd_csr(REG_STATUS, status);
            while ((status & mask) !== want && p < maxp) begin rd_csr(REG_STATUS, status); p = p + 1; end
            chk((status & mask) === want, msg);
            if ((status & mask) !== want) $display("      STATUS = %h", status);
        end endtask
    task do_reset; input strap;
        begin CS_N = 1; MOSI = 0; RST_N = 0; TEST_SCAN = strap;
            repeat (3) @(negedge CLK); RST_N = 1; @(negedge CLK); TEST_SCAN = 0; @(negedge CLK);
        end endtask

    // ---------------- data from gen.py ----------------
    reg [15:0]  puf_rows [0:31];
    reg [15:0]  helper [0:63], helper_bad [0:63];
    reg [7:0]   wgt_all [0:191];
    reg [15:0]  ct_all [0:95];
    reg [127:0] nt_all [0:5];
    reg [8*256-1:0] helper_file, raw_file; integer raw_fd;   // optional plusargs, see E1 / initial below
    initial begin
        // +HELPER=<file>: helper words from scripts/puf/enroll_host.py instead of gen_chip_real.py
        if ($value$plusargs("HELPER=%s", helper_file)) $display("helper data from %0s", helper_file);
        else helper_file = "tb/full_chip/data/helper.hex";
        $readmemh("tb/full_chip/data/puf_rows.hex", puf_rows); $readmemh(helper_file, helper);
        $readmemh("tb/full_chip/data/helper_bad.hex", helper_bad); $readmemh("tb/full_chip/data/wgt.hex", wgt_all);
        $readmemh("tb/full_chip/data/ct.hex", ct_all); $readmemh("tb/full_chip/data/nt.hex", nt_all);
    end

    // golden model (same as tb_system.v)
    reg [7:0] act [0:31], wgt [0:63]; reg [31:0] bias_v [0:3]; reg [4:0] shift_v [0:3];
    reg signed [31:0] gold_raw [0:7]; reg [7:0] gold_u8 [0:7];
    integer seed = 23;
    task make_gold; integer s, kk, sum, ai, wi; reg signed [63:0] t;
        begin for (s = 0; s < 8; s = s + 1) begin sum = 0;
                for (kk = 0; kk < 16; kk = kk + 1) begin ai = act[16*(s/4)+kk]; wi = $signed(wgt[16*(s%4)+kk]); sum = sum + ai * wi; end
                gold_raw[s] = sum; t = sum + $signed(bias_v[s%4]); if (t < 0) t = 0; t = t >>> shift_v[s%4];
                gold_u8[s] = (t > 255) ? 8'd255 : t[7:0];
            end end endtask

    // raw sums seen by post-processing
    integer job_raw; reg in_job, raw_q;
    always @(posedge CLK) begin
        if (job_init === 1'b1) begin in_job = 1; job_raw = 0; end
        else if (DONE_IRQ === 1'b1) in_job = 0;
        if (raw_valid === 1'b1 && !raw_q && in_job) begin
            chk(job_raw < 8 && raw_data === gold_raw[job_raw], "raw dot product != golden");
            job_raw = job_raw + 1; end
        raw_q = (raw_valid === 1'b1);
    end

    task load_batch; input integer b; input bad_tag; integer r, t; reg [127:0] n, tg;
        begin n = nt_all[2*b]; tg = nt_all[2*b+1] ^ (bad_tag ? 128'd1 : 128'd0);
            for (r = 0; r < 4; r = r + 1) begin
                cmd(OP_WR_CSR, REG_NONCE0 + r, n[127-32*r -: 32], HOST_OK, "write NONCE");
                cmd(OP_WR_CSR, REG_TAG0 + r,  tg[127-32*r -: 32], HOST_OK, "write TAG");
            end
            for (r = 0; r < 32; r = r + 1) begin
                t = 0; host_frame(OP_LOAD_W, r[7:0], {16'd0, ct_all[32*b + r]}, st, rd);
                while (st === HOST_BUSY && t < 100) begin w_retries = w_retries + 1; t = t + 1;
                    host_frame(OP_LOAD_W, r[7:0], {16'd0, ct_all[32*b + r]}, st, rd); end
                chk(st === HOST_OK, "LOAD_W not accepted");
            end
            for (r = 0; r < 64; r = r + 1) wgt[r] = wgt_all[64*b + r];
        end endtask

    task run_job; integer b;
        begin
            for (b = 0; b < 32; b = b + 1) act[b] = $random(seed);
            for (b = 0; b < 4; b = b + 1) begin bias_v[b] = ({$random(seed)} % 40001) - 20000; shift_v[b] = {$random(seed)} % 12; end
            make_gold;
            for (b = 0; b < 32; b = b + 1) cmd(OP_LOAD_X, b[7:0], {24'd0, act[b]}, HOST_OK, "LOAD_X");
            for (b = 0; b < 4; b = b + 1) begin
                cmd(OP_WR_CSR, REG_BIAS0 + 2*b, bias_v[b], HOST_OK, "BIAS");
                cmd(OP_WR_CSR, REG_SHIFT0 + 2*b, {27'd0, shift_v[b]}, HOST_OK, "SHIFT");
            end
            cmd(OP_WR_CSR, REG_CONTROL, CTRL_START, HOST_OK, "START");
            b = 0; while (DONE_IRQ !== 1'b1 && b < 100000) begin @(negedge CLK); b = b + 1; end
            chk(DONE_IRQ === 1'b1, "DONE_IRQ");
            rd_csr(REG_STATUS, status);
            chk(status[ST_DONE] === 1 && status[ST_ERROR] === 0 && status[ST_OUTPUT_READY] === 1, "STATUS after job");
            rd_csr(REG_MAC, rd); chk(rd === 32'd128, "MAC_COUNT 128");
            for (b = 0; b < 8; b = b + 1) begin
                cmd(OP_READ_OUT, b[7:0], 0, HOST_OK, "READ_OUT");
                chk(rd === {24'd0, gold_u8[b]}, "output byte != golden");
                if (rd !== {24'd0, gold_u8[b]}) $display("      byte %0d got %0d exp %0d", b, rd, gold_u8[b]);
            end
            cmd(OP_WR_CSR, REG_CONTROL, CTRL_CLEAR, HOST_OK, "CLEAR");
            jobs = jobs + 1;
        end endtask

    task boot; input use_bad; integer h, t;
        begin
            for (h = 0; h < 64; h = h + 1) begin
                t = 0; host_frame(OP_LOAD_H, h[7:0], {16'd0, use_bad ? helper_bad[h] : helper[h]}, st, rd);
                while (st === HOST_BUSY && t < 100) begin h_retries = h_retries + 1; t = t + 1;
                    host_frame(OP_LOAD_H, h[7:0], {16'd0, use_bad ? helper_bad[h] : helper[h]}, st, rd); end
                chk(st === HOST_OK, "LOAD_H not accepted");
            end
            wait_status(32'h0005_0001, 32'h0001_0000, 200, "KEY_VALID = 1, PUF_ERROR = 0, BUSY = 0");
        end endtask

    integer r, b, j;
    initial begin
        // ---- E1 enrollment ----
        do_reset(1'b1);
        rd_csr(REG_STATUS, status); chk(status[ST_ENROLL_MODE] === 1'b1, "E1: ENROLL_MODE");
        cmd(OP_LOAD_H, 0, 32'h1234, HOST_ERR, "E1: LOAD_H refused in enrollment");
        cmd(OP_LOAD_W, 0, 32'h1234, HOST_ERR, "E1: LOAD_W refused in enrollment");
        cmd(OP_WR_CSR, REG_CONTROL, CTRL_START, HOST_ERR, "E1: START -> ERROR");
        // +ENROLL_DUMP=<file>: write the 32 raw rows (16-bit hex, row 0 first) for scripts/puf/enroll_host.py
        raw_fd = 0;
        if ($value$plusargs("ENROLL_DUMP=%s", raw_file)) raw_fd = $fopen(raw_file, "w");
        for (r = 0; r < 32; r = r + 1) begin
            cmd(OP_RD_PUF, r[7:0], 0, HOST_OK, "E1: RD_PUF");
            wait_status(32'h0008_0000, 32'h0008_0000, 50, "E1: PUF_RAW_VALID");
            rd_csr(REG_PUF_RAW, rd);
            if (raw_fd != 0) $fdisplay(raw_fd, "%h", rd[15:0]);
            chk(rd === {11'd0, r[4:0], puf_rows[r]}, "E1: raw PUF row != periph_real row");
            if (rd !== {11'd0, r[4:0], puf_rows[r]}) $display("      row %0d got %h exp %h", r, rd, puf_rows[r]);
        end
        if (raw_fd != 0) begin $fclose(raw_fd); $display("E1 raw rows written to %0s", raw_file); end
        rd_csr(REG_STATUS, status); chk(status[ST_KEY_VALID] === 0, "E1: no key in enrollment");
        $display("E1 enrollment done at %0t ns, %0d errors", $time, errors);

        // ---- N1/N2 normal boot, 3 images, 2 jobs each ----
        do_reset(1'b0);
        boot(0);
        $display("N1 key valid at %0t ns", $time);
        for (b = 0; b < 3; b = b + 1) begin
            load_batch(b, 0);
            wait_status(32'h0002_0015, 32'h0000_0010, 100, "N2: WEIGHTS_READY, no AUTH_ERROR");
            for (j = 0; j < 2; j = j + 1) run_job;
        end
        $display("N2 %0d jobs done at %0t ns, %0d errors", jobs, $time, errors);

        // ---- N3 wrong tag: zeroize all rows, FAULT; reset + boot recovers ----
        load_batch(1, 1);
        j = 0; while (DONE_IRQ !== 1'b1 && j < 60000) begin @(negedge CLK); j = j + 1; end
        rd_csr(REG_STATUS, status);
        chk(status[ST_ERROR] === 1 && status[ST_AUTH_ERROR] === 1 && status[ST_PUF_ERROR] === 0 &&
            status[15:8] === 8'd24 && status[ST_WEIGHTS_READY] === 0, "N3: FAULT with AUTH_ERROR");
        for (r = 0; r < 32; r = r + 1) chk(U_PERIPH.ws_mem[r] === 16'd0, "N3: weight row not erased");
        cmd(OP_LOAD_X, 0, 32'd1, HOST_BUSY, "N3: LOAD_X refused in FAULT");
        cmd(OP_WR_CSR, REG_CONTROL, CTRL_START, HOST_BUSY, "N3: START refused in FAULT");
        do_reset(1'b0); boot(0);
        load_batch(2, 0);
        wait_status(32'h0002_0015, 32'h0000_0010, 100, "N3: after reset, WEIGHTS_READY");
        run_job;

        // ---- N4 wrong helper data -> wrong key ----
        do_reset(1'b0);
        boot(1);
        load_batch(0, 0);
        j = 0; while (DONE_IRQ !== 1'b1 && j < 60000) begin @(negedge CLK); j = j + 1; end
        rd_csr(REG_STATUS, status);
        chk(status[ST_KEY_VALID] === 1 && status[ST_AUTH_ERROR] === 1 && status[15:8] === 8'd24,
            "N4: wrong helper -> key made, but the tag fails (AUTH_ERROR, FAULT)");

        $display("%0s: tb_chip_real (real PUF + ASCON), %0d jobs, %0d frames, %0d LOAD_W retries, %0d LOAD_H retries, %0d checks, %0d errors",
                 (errors == 0) ? "PASS" : "FAIL", jobs, host_frames, w_retries, h_retries, checks, errors);
        $finish;
    end
    initial begin #50000000; $display("FAIL watchdog"); $finish; end
endmodule
