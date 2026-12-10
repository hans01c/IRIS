// ============================================================================
// tb_chip_core.v -- tb_chip_v2.v (sec_flow v4) on the chip core for the
// digital-top APR, cim_chip_core.v version 6 (three hard macros). Same host
// scenario (S1-S11), vectors (chip_vec_v2.hex) and monitors as top_flow v5.
// Changes from the top_flow v5 test: the weight-SRAM memory path is
// u_ws.ws_mem; the end check sums model_errors of the three macro models;
// no MEM_VIEW mode (the verilog view of mem_arrays is one cell, the macros
// are three). asc_ct_last is read at u_dc's port (an open pin at the top).
//   default       every block as RTL, macros = sim/macro_models.v
//   +define+GATE  the digital-top netlist (one file, block hierarchy kept),
//                 macros = sim/macro_models.v; S7-S9 (they force the core
//                 key) and the controller-state read are left out
// Original header of tb_chip_v2.v:
// tb_chip_v2.v -- the whole digital chip from the host's side (serial frames
// only), self-checking. DUT = dtop_sim (v2 digital_ctrl, 07 v2, CCU,
// PUF + ASCON top, 08 with array models). Vectors from gen_chip_vec_v2.py
// (chip_vec_v2.hex): v2 host byte order (big-endian byte string).
//
// The testbench is the host: it drives CS_N / MOSI and samples MISO on
// falling edges, 96 clocks per command, and retries a command that gets
// BUSY. It never looks inside the chip, except to check the weight-SRAM
// model contents (rows written / erased).
//
// Scenario
//   S1 power-up: STATUS state = PUF_EVAL (25), no key; LOAD_W and START get
//      BUSY; LOAD_H with a wrong address gets ERROR; LOAD_H words 0..63
//      (retry on BUSY) -> KEY_VALID; after that LOAD_H gets ERROR
//   S2 weights A: NONCE, TAG, LOAD_W 32 words (an out-of-order word gets
//      ERROR) -> WEIGHTS_READY (tag check passed); the weight SRAM holds the
//      32 bit-plane rows; NONCE writes during a weight load get BUSY
//   S3 job 0 and job 1 with weights A: LOAD_X 32 bytes, BIAS / SHIFT,
//      START, poll DONE, DONE_IRQ, READ_OUT 0..7 = expected bytes,
//      MAC_COUNT = 128; START is refused until all 8 bytes are read;
//      READ_OUT during a job gets BUSY
//   S4 weights B (new nonce, restart at address 0) and jobs 2 (extreme
//      values: -522240 and 518160) and 3
//   S5 wrong tag: reload weights B with a bad TAG -> AUTH_ERROR, ERROR,
//      state FAULT (24), the whole weight SRAM is 0 (ZEROIZE), DONE_IRQ
//   S6 reset -> power-up again -> weights A -> job 0 again gives the same
//      bytes (the PUF gives the same key)
//   S7 official key and nonce (KAT): reset, boot, then the core key is forced
//      to 00..0F (the real key comes from the PUF); NONCE = 10..1F, the
//      ciphertext and tag of PT = 20..5F with the chip AD go in as serial
//      frames -> WEIGHTS_READY, weight SRAM rows = the plaintext words
//   S8 the same with one tag bit flipped -> AUTH_ERROR, rows erased
//   S9 the same with one ciphertext bit flipped -> AUTH_ERROR, rows erased
//   S10 enrollment (11/18, v4 controller): TEST_SCAN held high through reset
//       -> ENROLL_MODE, state 30, no key; LOAD_H, LOAD_W, START -> ERROR;
//       every row read twice with RD_PUF + poll STATUS bit 19 + RD_CSR 0x07,
//       each must be {row, the row's PUF value}; a row address >= 32 -> ERROR;
//       still no key afterwards
//   S11 reset with TEST_SCAN = 0 after enrollment -> normal boot, key made with
//       the helper data; RD_PUF -> ERROR; TEST_SCAN raised after reset does
//       not open enrollment
// Every clock, monitors check the ASCON handshake on the real nets:
//   M1 a ciphertext word is taken only with asc_ct_ready = 1
//   M2 asc_w_valid and asc_w_data hold until asc_w_accept
//   M3 asc_done and tag_ok hold until the next asc_start
//   M4 each batch: 32 ciphertext words, 32 plaintext words, then asc_done
// Post-synthesis (+define+GATE): inside each block the netlist is flat, so S7-S9 (which force
// the core key) and the plaintext-block log are left out; S1-S6 and M1-M4
// run on the netlist.
// Expected last line: "PASS: ... 0 errors".
// ============================================================================
`timescale 1ns/1ps

module tb_chip_core;

    parameter MAX_RETRY = 400;

    reg  CLK, RST_N, TEST_SCAN, CS_N, MOSI;
    wire MISO, DONE_IRQ;

    cim_chip_core U_DTOP (
        .CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN),
        .CS_N(CS_N), .MOSI(MOSI), .MISO(MISO), .DONE_IRQ(DONE_IRQ)
    );

`define WS_MEM U_DTOP.u_ws.ws_mem

    initial CLK = 1'b0;
    always #5 CLK = ~CLK;

    reg [31:0] vec [0:1023];
    integer    errors, checks, frames, busy_retries, i, n, seed;
    reg [7:0]  st;
    reg [31:0] rd;
    reg [31:0] status;

    localparam [7:0] WR_CSR = 8'h01, RD_CSR = 8'h02, LOAD_W = 8'h03, LOAD_X = 8'h04,
                     READ_OUT = 8'h05, LOAD_H = 8'h06, RD_PUF = 8'h07;
    localparam [7:0] OK = 8'h00, BUSY = 8'h01, ERR = 8'h02;

    function [15:0] puf_pat;              // the 08 model's made-up PUF value of row r (periph_real.v)
        input [4:0] r;
        reg   [31:0] t2;
        begin
            t2      = (32'd40503 * ({27'd0, r} + 32'd1)) ^ (32'h0000_3F0F >> r[3:0]);
            puf_pat = t2[15:0] ^ {t2[7:0], t2[15:8]};
        end
    endfunction

    task chk;
        input            cond;
        input [8*72-1:0] msg;
        begin
            checks = checks + 1;
            if (cond !== 1'b1) begin
                errors = errors + 1;
                if (errors <= 40) $display("FAIL t=%0t %0s", $time, msg);
            end
        end
    endtask

    // ---------------- one serial frame ----------------
    task frame;
        input  [7:0]  op;
        input  [7:0]  addr;
        input  [31:0] data;
        reg    [47:0] req;
        reg    [39:0] rep;
        integer b;
        begin
            req = {op, addr, data};
            rep = 40'd0;
            CS_N = 0; MOSI = req[47];
            for (b = 1; b <= 96; b = b + 1) begin
                @(posedge CLK);
                @(negedge CLK);
                MOSI = (b < 48) ? req[47 - b] : 1'b0;
                if (b >= 57) rep = {rep[38:0], MISO};
            end
            CS_N = 1;
            @(posedge CLK); @(negedge CLK);
            st = rep[39:32];
            rd = rep[31:0];
            frames = frames + 1;
        end
    endtask

    // retry while BUSY; returns the final status in st
    task cmd;
        input [7:0]  op;
        input [7:0]  addr;
        input [31:0] data;
        integer r;
        begin
            frame(op, addr, data);
            r = 0;
            while (st == BUSY && r < MAX_RETRY) begin
                frame(op, addr, data);
                r = r + 1;
                busy_retries = busy_retries + 1;
            end
        end
    endtask

    task cmd_ok;
        input [7:0]  op;
        input [7:0]  addr;
        input [31:0] data;
        input [8*40-1:0] what;
        begin
            cmd(op, addr, data);
            if (st !== OK) $display("  (%0s: status %0d)", what, st);
            chk(st === OK, "command not OK");
        end
    endtask

    task read_status;
        begin
            frame(RD_CSR, 8'h01, 0);
            chk(st === OK, "RD_CSR STATUS not OK");
            status = rd;
        end
    endtask

    // poll STATUS until (status & mask) != 0, or the error bit
    task wait_bit;
        input integer bitn;
        input integer max_polls;
        integer p;
        begin
            read_status;
            p = 0;
            while (status[bitn] !== 1'b1 && status[2] !== 1'b1 && p < max_polls) begin
                read_status;
                p = p + 1;
            end
        end
    endtask

    task boot;
        integer w;
        begin
            RST_N = 0; CS_N = 1; MOSI = 0;
            repeat (3) @(negedge CLK);
            RST_N = 1;
            repeat (2) @(negedge CLK);
            read_status;
            chk((status[15:8] == 25 || status[15:8] == 26) && status[16] == 0, "after reset: PUF_EVAL or KEY_RECON, no key");
            frame(LOAD_W, 0, 32'h1234);  chk(st === BUSY, "LOAD_W during power-up not BUSY");
            frame(WR_CSR, 0, 1);         chk(st === BUSY, "START during power-up not BUSY");
            frame(LOAD_H, 5, 0);         chk(st === ERR,  "LOAD_H out of order not ERROR");
            for (w = 0; w < 64; w = w + 1) cmd_ok(LOAD_H, w, vec[w], "LOAD_H");
            wait_bit(16, 200);
            chk(status[16] === 1 && status[15:8] == 0 && status[2] === 0, "key not ready / not IDLE");
            frame(LOAD_H, 0, 0);         chk(st === ERR, "LOAD_H after the key not ERROR");
        end
    endtask

    // weights: batch at vector base nb (nonce / tag), wb (LOAD_W words), tag base tb
    task load_weights;
        input integer nb;
        input integer tbase;
        input integer wb;
        input         expect_ok;
        integer w;
        begin
            for (w = 0; w < 4; w = w + 1) cmd_ok(WR_CSR, 8'h20 + w, vec[nb + w], "NONCE");
            for (w = 0; w < 4; w = w + 1) cmd_ok(WR_CSR, 8'h24 + w, vec[tbase + w], "TAG");
            frame(LOAD_W, 3, vec[wb + 3]);
            chk(st === ERR, "LOAD_W out of order not ERROR");
            for (w = 0; w < 32; w = w + 1) begin
                cmd_ok(LOAD_W, w, vec[wb + w], "LOAD_W");
                if (w == 4) begin
                    frame(WR_CSR, 8'h20, 32'hFFFFFFFF);
                    chk(st === BUSY, "NONCE write during a weight load not BUSY");
                end
            end
            if (expect_ok) begin
                wait_bit(4, 50);
                chk(status[4] === 1 && status[17] === 0 && status[2] === 0, "weights not ready");
            end
        end
    endtask

    task check_rows;
        input integer rb;
        integer r;
        begin
            for (r = 0; r < 32; r = r + 1)
                chk(`WS_MEM[r] === vec[rb + r][15:0], "weight SRAM row wrong");
        end
    endtask

    task run_job;
        input integer n;
        integer base, b, p;
        begin
            base = 256 + 48 * n;
            for (b = 0; b < 32; b = b + 1) cmd_ok(LOAD_X, b, vec[base + b], "LOAD_X");
            for (b = 0; b < 4; b = b + 1) begin
                cmd_ok(WR_CSR, 8'h10 + 2 * b, vec[base + 32 + b], "BIAS");
                cmd_ok(WR_CSR, 8'h11 + 2 * b, vec[base + 36 + b], "SHIFT");
            end
            read_status;
            chk(status[3] === 1, "INPUT_READY not set");
            frame(WR_CSR, 8'h00, 1);
            chk(st === OK, "START not accepted");
            frame(READ_OUT, 0, 0);
            chk(st === BUSY, "READ_OUT during the job not BUSY");
            wait_bit(1, 400);
            chk(status[1] === 1 && status[2] === 0 && status[5] === 1 && status[0] === 0,
                "job did not finish with DONE and OUTPUT_READY");
            chk(DONE_IRQ === 1, "DONE_IRQ not set");
            frame(RD_CSR, 8'h04, 0);
            chk(rd === 128, "MAC_COUNT != 128");
            frame(RD_CSR, 8'h03, 0);
            chk(rd > 1000, "CYCLE_COUNT too small");
            for (b = 0; b < 8; b = b + 1) begin
                frame(READ_OUT, b, 0);
                chk(st === OK, "READ_OUT not OK");
                if (rd !== vec[base + 40 + b]) $display("  job %0d byte %0d: got %0d, expected %0d",
                                                        n, b, rd, vec[base + 40 + b]);
                chk(rd === vec[base + 40 + b], "READ_OUT byte wrong");
                if (b == 3) begin
                    frame(WR_CSR, 8'h00, 1);
                    chk(st === BUSY, "START before all outputs were read not BUSY");
                end
            end
            frame(READ_OUT, 8, 0);
            chk(st === ERR, "READ_OUT 8 not ERROR");
            $display("  job %0d: 8 bytes checked", n);
        end
    endtask


    // ---------------- ASCON handshake monitors ----------------
    localparam [127:0] KAT_KEY = 128'h0F0E0D0C0B0A09080706050403020100;   // bytes 00..0F, core order
    integer cyc, m_ct, m_w, m_done, m_batches, m_err, t_ct_last, t_auth, t_done, n_wlog, t_prev, t_pt;
    reg     p_wv, p_wa, p_start, p_done, p_tag, p_rst, kat_log;
    reg [15:0] p_wd;
    // [dtop] read at u_dc's ports (and asc_w_data at u_ci's): block ports stay
    // in the netlist (hierarchy kept), top-level net names may not
    wire    a_start = U_DTOP.u_dc.asc_start,    a_ctv = U_DTOP.u_dc.asc_ct_valid, a_ctl = U_DTOP.u_dc.asc_ct_last;
    wire    a_ctr   = U_DTOP.u_dc.asc_ct_ready, a_wv  = U_DTOP.u_dc.asc_w_valid,  a_wa  = U_DTOP.u_dc.asc_w_accept;
    wire    a_done  = U_DTOP.u_dc.asc_done,     a_tag = U_DTOP.u_dc.tag_ok;
    wire [15:0] a_wd = U_DTOP.u_ci.asc_w_data;
`ifdef GATE
    wire    a_ptv   = 1'b0;
`else
    wire    a_ptv   = U_DTOP.u_sec.asc_pt_valid;
`endif
`ifdef GATE
    wire [4:0] cstate = 5'd0;                  // flat inside u_dc (only used in S7)
`else
    wire [4:0] cstate = U_DTOP.u_dc.u_ctrl.STATE_REG;
`endif

    task mfail;
        input [8*72-1:0] msg;
        begin
            m_err = m_err + 1; errors = errors + 1;
            if (m_err <= 20) $display("FAIL t=%0t monitor: %0s", $time, msg);
        end
    endtask

    initial begin
        cyc = 0; m_ct = 0; m_w = 0; m_done = 0; m_batches = 0; m_err = 0; kat_log = 0;
        p_wv = 0; p_wa = 0; p_start = 0; p_done = 0; p_tag = 0; p_rst = 0; p_wd = 0;
        t_ct_last = -1; t_auth = -1; t_done = -1; n_wlog = 0; t_prev = 0; t_pt = 0;
    end

    always @(posedge CLK) begin
        cyc = cyc + 1;
        if (RST_N && p_rst && !TEST_SCAN) begin
            // M1
            if (a_ctv && !a_ctr) mfail("M1 ciphertext word taken while asc_ct_ready = 0");
            // M2
            if (p_wv && !p_wa && !p_start) begin
                if (!a_wv)       mfail("M2 asc_w_valid dropped before asc_w_accept");
                if (a_wd !== p_wd) mfail("M2 asc_w_data changed before asc_w_accept");
            end
            if (a_wa && !a_wv) mfail("M2 asc_w_accept without asc_w_valid");
            // M3
            if (p_done && !p_start) begin
                if (!a_done)        mfail("M3 asc_done dropped before the next asc_start");
                if (a_tag !== p_tag) mfail("M3 tag_ok changed while asc_done = 1");
            end
            // M4 counts (asc_start comes with word 0 of a batch)
            if (a_start) begin
                m_batches = m_batches + 1; m_ct = 0; m_w = 0; m_done = 0;
            end
            if (a_ctv) m_ct = m_ct + 1;
            if (a_wa)  m_w  = m_w + 1;
            if (a_done && !p_done) begin
                m_done = m_done + 1;
                if (m_ct != 32) mfail("M4 asc_done before 32 ciphertext words");
            end
            // timing log for the KAT batch
            if (kat_log) begin
                if (a_ctv && a_ctl) begin t_ct_last = cyc; $display("    cycle %0d: ciphertext word 31 taken (asc_ct_last)", cyc); end
                if (a_ptv) begin
                    $display("    cycle %0d: plaintext block ready in the core (8 words for 07)", cyc);
                    t_pt = cyc;
                end
                if (a_wa) begin
                    n_wlog = n_wlog + 1;
                    if (n_wlog > 24) $display("    cycle %0d: plaintext word %0d taken (asc_w_accept), %0d clocks after the previous event",
                                               cyc, n_wlog - 1, cyc - t_prev);
                    t_prev = cyc;
                end
                if (a_ptv) t_prev = cyc;
                if (a_done && !p_done) begin t_done = cyc; $display("    cycle %0d: asc_done = 1, tag_ok = %0d", cyc, a_tag); end
                if (cstate == 5'd27 && t_auth < 0) begin t_auth = cyc; $display("    cycle %0d: controller enters AUTH", cyc); end
            end
        end
        p_rst = RST_N; p_wv = a_wv; p_wa = a_wa; p_start = a_start; p_done = a_done; p_tag = a_tag; p_wd = a_wd;
    end

`ifndef GATE
    task kat_batch;
        input integer tagbase;
        input integer wbase;
        input         expect_ok;
        begin
            boot;
            force U_DTOP.u_sec.u_core.key = KAT_KEY;
            load_weights(512, tagbase, wbase, expect_ok);
        end
    endtask
`endif

    initial begin
        #900000000; $display("FAIL watchdog"); $finish;
    end

    initial begin
        $readmemh("chip_vec_v2.hex", vec);
        errors = 0; checks = 0; frames = 0; busy_retries = 0; seed = 7;
        TEST_SCAN = 0; RST_N = 0; CS_N = 1; MOSI = 0;
        @(negedge CLK);

        boot;
        $display("S1 power-up ................. done, errors so far: %0d", errors);

        load_weights(64, 68, 72, 1);
        check_rows(148);
        $display("S2 weights A ................ done, errors so far: %0d", errors);

        run_job(0);
        run_job(1);
        $display("S3 jobs 0 and 1 ............. done, errors so far: %0d", errors);

        load_weights(104, 108, 112, 1);
        check_rows(180);
        run_job(2);
        run_job(3);
        $display("S4 weights B, jobs 2 and 3 .. done, errors so far: %0d", errors);

        load_weights(104, 144, 112, 0);
        wait_bit(17, 100);
        n = 0;
        while (status[15:8] != 24 && n < 50) begin read_status; n = n + 1; end   // ZEROIZE, then FAULT
        chk(status[17] === 1 && status[2] === 1 && status[15:8] == 24 && status[4] === 0,
            "bad tag: no AUTH_ERROR / ERROR / FAULT");
        for (i = 0; i < 32; i = i + 1) chk(`WS_MEM[i] === 16'd0, "row not erased");
        chk(DONE_IRQ === 1, "DONE_IRQ not set on the fault");
        frame(WR_CSR, 8'h00, 1);
        chk(st === BUSY, "START accepted in FAULT");
        $display("S5 wrong tag -> ZEROIZE ..... done, errors so far: %0d", errors);

        boot;
        load_weights(64, 68, 72, 1);
        run_job(0);
        $display("S6 reset and again .......... done, errors so far: %0d", errors);

`ifndef GATE
        // S7 official key and nonce
        kat_log = 1; n_wlog = 0; t_auth = -1; t_done = -1;
        kat_batch(516, 520, 1);
        kat_log = 0;
        check_rows(552);
        read_status;
        chk(status[17] === 0 && status[4] === 1, "KAT batch: AUTH_ERROR set or WEIGHTS_READY missing");
        for (i = 0; i < 4; i = i + 1)
            $display("    row %0d = %04h (expected %04h)", i, `WS_MEM[i], vec[552 + i][15:0]);
        $display("S7 KAT key/nonce, tag OK .... done, errors so far: %0d", errors);
        release U_DTOP.u_sec.u_core.key;

        // S8 wrong tag, S9 one ciphertext bit flipped
        kat_batch(584, 520, 0);
        wait_bit(17, 100);
        n = 0;
        while (status[15:8] != 24 && n < 50) begin read_status; n = n + 1; end
        chk(status[17] === 1 && status[15:8] == 24, "KAT wrong tag: no AUTH_ERROR / FAULT");
        for (i = 0; i < 32; i = i + 1) chk(`WS_MEM[i] === 16'd0, "KAT wrong tag: row not erased");
        release U_DTOP.u_sec.u_core.key;
        $display("S8 KAT, wrong tag ........... done, errors so far: %0d", errors);
        kat_batch(516, 588, 0);
        wait_bit(17, 100);
        n = 0;
        while (status[15:8] != 24 && n < 50) begin read_status; n = n + 1; end
        chk(status[17] === 1 && status[15:8] == 24, "KAT flipped ciphertext: no AUTH_ERROR / FAULT");
        for (i = 0; i < 32; i = i + 1) chk(`WS_MEM[i] === 16'd0, "KAT flipped ciphertext: row not erased");
        release U_DTOP.u_sec.u_core.key;
        $display("S9 KAT, 1 ciphertext bit .... done, errors so far: %0d", errors);
`endif

        // ---------------- S10 enrollment ----------------
        TEST_SCAN = 1; RST_N = 0; CS_N = 1; MOSI = 0;   // strap: TEST_SCAN high through the reset pulse
        repeat (3) @(negedge CLK);
        RST_N = 1;
        repeat (4) @(negedge CLK);                   // [dtop] padframe spec: hold >= 4 CLK after release (was 2)
        TEST_SCAN = 0;
        repeat (2) @(negedge CLK);
        read_status;
        chk(status[20] === 1 && status[15:8] == 30 && status[16] === 0 && status[2] === 0,
            "enroll: no ENROLL_MODE / state 30, or a key");
        frame(LOAD_H, 0, 0);         chk(st === ERR, "enroll: LOAD_H not ERROR");
        frame(LOAD_W, 0, 32'h1234);  chk(st === ERR, "enroll: LOAD_W not ERROR");
        frame(WR_CSR, 0, 1);         chk(st === ERR, "enroll: START not ERROR");
        frame(RD_PUF, 8'h20, 0);     chk(st === ERR, "enroll: RD_PUF row 32 not ERROR");
        for (n = 0; n < 2; n = n + 1)
            for (i = 0; i < 32; i = i + 1) begin
                cmd_ok(RD_PUF, i, 0, "RD_PUF");
                wait_bit(19, 100);
                chk(status[19] === 1 && status[2] === 0, "enroll: PUF_RAW_VALID not set");
                frame(RD_CSR, 8'h07, 0);
                chk(st === OK && rd === {11'd0, i[4:0], puf_pat(i[4:0])}, "enroll: raw row wrong");
            end
        read_status;
        chk(status[20] === 1 && status[16] === 0 && status[18] === 0 && status[15:8] == 30,
            "enroll: left state 30, a key, or PUF_ERROR after the reads");
`ifndef GATE
        chk(U_DTOP.u_sec.u_core.key === 128'd0, "enroll: key register not 0");
`endif
        $display("S10 enrollment, 64 raw reads  done, errors so far: %0d", errors);

        // ---------------- S11 normal boot after enrollment ----------------
        boot;                                        // TEST_SCAN = 0 during reset
        read_status;
        chk(status[20] === 0, "after enrollment: ENROLL_MODE still set");
        frame(RD_PUF, 0, 0);         chk(st === ERR, "normal mode: RD_PUF not ERROR");
        TEST_SCAN = 1; repeat (4) @(negedge CLK); TEST_SCAN = 0; repeat (2) @(negedge CLK);
        read_status;
        chk(status[20] === 0 && status[16] === 1, "TEST_SCAN after reset changed the mode or lost the key");
        $display("S11 normal boot after enroll  done, errors so far: %0d", errors);

        chk(U_DTOP.u_ws.model_errors + U_DTOP.u_dagm.model_errors + U_DTOP.u_dm.model_errors == 0,
            "a macro model saw a bad control order");   // tb_chip_core only
        $display("ASCON batches %0d, handshake monitor errors %0d", m_batches, m_err);
        $display("frames %0d, BUSY retries %0d", frames, busy_retries);
        if (errors == 0) $display("PASS: %0d frames, %0d checks, 0 errors", frames, checks);
        else             $display("FAIL: %0d errors", errors);
        $finish;
    end

endmodule
