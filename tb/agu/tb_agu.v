// ============================================================================
// tb_agu.v -- self-checking testbench for agu.v (block 04)
//
// Part 1, directed (block 04 task list):
//   * LOAD_W order: address 0 always legal, otherwise only the next word;
//     out-of-range addresses (bits 7:5) rejected; 32 words, a 33rd rejected
//   * 8 ciphertext words accepted before the first row is written
//     (CT_COUNT ahead of W_COUNT); write address = W_COUNT; 32 successful
//     writes set weights_complete; the count stays at 32
//   * START (job_init) keeps the weights
//   * one whole job: 16 DAMEM rows, 8 slots x 8 planes (q 7 -> 0) = 64
//     updates, ws_addr = {j, q} = 8j + q, dm_addr = {slot, half},
//     in_addr = {fmt_group, k}, read-back pass with post_init
//   * no event = no change (stalls), READ_OUT address mux and range flag,
//     restart on the same edge as a write (address 0), fault, reset, scan
// Part 2, random: random events every clock, all outputs compared every
//   clock with a reference model.
// Only top-level ports are used. Expected last line: "PASS: tb_agu ...".
// ============================================================================
`timescale 1ns/1ps

module tb_agu;

    parameter SEED     = 404;
    parameter N_RANDOM = 80000;

    reg        CLK, RST_N, TEST_SCAN;
    reg        job_init, row_step, plane_init, q_step, slot_step, post_init;
    reg        w_load_restart, w_load_step, ct_step, invalidate_job;
    reg        half_sel, w_wr_sel, host_out_sel, fmt_group;
    reg  [7:0] host_w_addr, host_out_addr;
    wire [4:0] ws_addr, in_addr;
    wire [3:0] da_row, dm_addr;
    wire [2:0] out_addr, q, slot;
    wire [1:0] j;
    wire       g, last_row, first_q, last_q, last_slot, w_last;
    wire       weights_complete, w_load_addr_ok, host_out_addr_ok;

    agu DUT (
        .CLK              (CLK),
        .RST_N            (RST_N),
        .TEST_SCAN        (TEST_SCAN),
        .job_init         (job_init),
        .row_step         (row_step),
        .plane_init       (plane_init),
        .q_step           (q_step),
        .slot_step        (slot_step),
        .post_init        (post_init),
        .w_load_restart   (w_load_restart),
        .w_load_step      (w_load_step),
        .ct_step          (ct_step),
        .invalidate_job   (invalidate_job),
        .half_sel         (half_sel),
        .w_wr_sel         (w_wr_sel),
        .host_out_sel     (host_out_sel),
        .host_w_addr      (host_w_addr),
        .host_out_addr    (host_out_addr),
        .fmt_group        (fmt_group),
        .ws_addr          (ws_addr),
        .da_row           (da_row),
        .dm_addr          (dm_addr),
        .in_addr          (in_addr),
        .out_addr         (out_addr),
        .q                (q),
        .slot             (slot),
        .j                (j),
        .g                (g),
        .last_row         (last_row),
        .first_q          (first_q),
        .last_q           (last_q),
        .last_slot        (last_slot),
        .w_last           (w_last),
        .weights_complete (weights_complete),
        .w_load_addr_ok   (w_load_addr_ok),
        .host_out_addr_ok (host_out_addr_ok)
    );

    initial CLK = 1'b0;
    always #5 CLK = ~CLK;

    integer seed, errors, checks, i, n, s, qq;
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

    // ---------------- reference model (plain integers) ----------------
    integer m_w, m_ct, m_k, m_q, m_slot;
    reg     mon_en;

    wire [4:0] m_ws   = w_wr_sel ? (w_load_restart ? 5'd0 : m_w % 32) : (8 * (m_slot % 4) + m_q);
    wire       m_w_ok = (host_w_addr < 8'd32) && ((host_w_addr == 8'd0) || (m_ct < 32 && host_w_addr == m_ct));

    always @(posedge CLK) begin
        if (mon_en) begin
            chk(ws_addr  === m_ws,                                   "ws_addr");
            chk(da_row   === m_k,                                    "da_row");
            chk(dm_addr  === (2 * m_slot + half_sel),                "dm_addr");
            chk(in_addr  === (16 * fmt_group + m_k),                 "in_addr");
            chk(out_addr === (host_out_sel ? host_out_addr[2:0] : m_slot), "out_addr");
            chk(q === m_q && slot === m_slot,                        "q / slot");
            chk(j === (m_slot % 4) && g === (m_slot / 4),            "j / g");
            chk(last_row  === (m_k == 15),                           "last_row");
            chk(first_q   === (m_q == 7),                            "first_q");
            chk(last_q    === (m_q == 0),                            "last_q");
            chk(last_slot === (m_slot == 7),                         "last_slot");
            chk(w_last    === (m_w == 31),                           "w_last");
            chk(weights_complete === (m_w == 32),                    "weights_complete");
            chk(w_load_addr_ok   === m_w_ok,                         "w_load_addr_ok");
            chk(host_out_addr_ok === (host_out_addr < 8'd8),         "host_out_addr_ok");
        end
        if (!RST_N) begin
            m_w = 0; m_ct = 0; m_k = 0; m_q = 7; m_slot = 0;
        end else if (!TEST_SCAN) begin
            if (invalidate_job) begin
                m_w = 0; m_ct = 0; m_k = 0; m_q = 7; m_slot = 0;
            end else begin
                if (job_init) m_k = 0;                 else if (row_step)  m_k = (m_k + 1) % 16;
                if (job_init || plane_init) m_q = 7;   else if (q_step)    m_q = (m_q + 7) % 8;
                if (job_init || post_init) m_slot = 0; else if (slot_step) m_slot = (m_slot + 1) % 8;
                if (w_load_restart) m_w = 0;           else if (w_load_step && m_w < 32) m_w = m_w + 1;
                if (w_load_restart) m_ct = ct_step ? 1 : 0;
                else if (ct_step && m_ct < 32) m_ct = m_ct + 1;
            end
        end
    end

    task no_events;
        begin
            job_init = 1'b0; row_step = 1'b0; plane_init = 1'b0; q_step = 1'b0; slot_step = 1'b0;
            post_init = 1'b0; w_load_restart = 1'b0; w_load_step = 1'b0; ct_step = 1'b0;
            invalidate_job = 1'b0;
        end
    endtask

    task tick;      // one rising edge with the events that are set now, then clear them
        begin
            @(posedge CLK);
            @(negedge CLK);
            no_events;
            #1;
        end
    endtask

    initial begin
        #900000000;
        $display("FAIL watchdog: simulation did not finish");
        $finish;
    end

    integer n_upd, n_rows;
    initial begin
        seed = SEED; errors = 0; checks = 0; mon_en = 1'b0;
        m_w = 0; m_ct = 0; m_k = 0; m_q = 7; m_slot = 0;
        RST_N = 1'b0; TEST_SCAN = 1'b0; no_events;
        half_sel = 1'b0; w_wr_sel = 1'b0; host_out_sel = 1'b0; fmt_group = 1'b0;
        host_w_addr = 8'd0; host_out_addr = 8'd0;
        repeat (3) @(negedge CLK);
        RST_N = 1'b1; mon_en = 1'b1;
        tick;
        chk(weights_complete === 1'b0 && q === 3'd7 && slot === 3'd0 && da_row === 4'd0, "state after reset");

        // ---------------- part 1: directed ----------------
        // LOAD_W order before anything is accepted
        host_w_addr = 8'd0;  tick; chk(w_load_addr_ok === 1'b1, "address 0 must be legal");
        host_w_addr = 8'd1;  tick; chk(w_load_addr_ok === 1'b0, "address 1 before address 0");
        host_w_addr = 8'h20; tick; chk(w_load_addr_ok === 1'b0, "address 32");
        host_w_addr = 8'h80; tick; chk(w_load_addr_ok === 1'b0, "address 128");
        host_w_addr = 8'hE0; tick; chk(w_load_addr_ok === 1'b0, "address 224");

        // 8 ciphertext words first (address 0 restarts), then 8 row writes: CT ahead of W
        w_wr_sel = 1'b1;
        for (i = 0; i < 8; i = i + 1) begin
            host_w_addr = i[7:0]; #1;
            chk(w_load_addr_ok === 1'b1, "next ciphertext word rejected");
            ct_step = 1'b1; w_load_restart = (i == 0);
            tick;
        end
        host_w_addr = 8'd7; #1; chk(w_load_addr_ok === 1'b0, "duplicate word 7 accepted");
        host_w_addr = 8'd9; #1; chk(w_load_addr_ok === 1'b0, "word 9 before word 8");
        host_w_addr = 8'd8; #1; chk(w_load_addr_ok === 1'b1, "word 8 rejected");
        for (i = 0; i < 8; i = i + 1) begin
            chk(ws_addr === i[4:0] && weights_complete === 1'b0, "write address != W_COUNT");
            repeat (2) tick;                                  // waiting for the write: no change
            w_load_step = 1'b1; tick;
        end
        // the other 24 words and rows, word by word
        for (i = 8; i < 32; i = i + 1) begin
            host_w_addr = i[7:0]; #1;
            chk(w_load_addr_ok === 1'b1, "word rejected");
            ct_step = 1'b1; tick;
            chk(ws_addr === i[4:0], "write address");
            chk(w_last === (i == 31), "w_last");
            w_load_step = 1'b1; tick;
        end
        chk(weights_complete === 1'b1, "weights_complete after 32 rows");
        host_w_addr = 8'd31; #1; chk(w_load_addr_ok === 1'b0, "a 33rd word accepted");
        host_w_addr = 8'd0;  #1; chk(w_load_addr_ok === 1'b1, "restart after a full batch");
        w_load_step = 1'b1; ct_step = 1'b1; tick;             // extra steps: counts stay at 32
        chk(weights_complete === 1'b1, "count moved past 32");
        w_wr_sel = 1'b0;

        // one whole job
        n_upd = 0; n_rows = 0;
        job_init = 1'b1; tick;
        chk(weights_complete === 1'b1, "START cleared the weights");
        for (i = 0; i < 16; i = i + 1) begin
            tick;
            fmt_group = 1'b0; #1; chk(in_addr === i[4:0],          "in_addr for A0[k]");
            fmt_group = 1'b1; #1; chk(in_addr === (5'd16 + i[4:0]), "in_addr for A1[k]");
            chk(da_row === i[3:0] && last_row === (i == 15), "da_row / last_row");
            repeat (2) tick;                                  // DA_WAIT stall: k must not move
            chk(da_row === i[3:0], "k moved during a stall");
            row_step = 1'b1; tick;
            n_rows = n_rows + 1;
        end
        for (s = 0; s < 8; s = s + 1) begin
            plane_init = 1'b1; tick;
            for (qq = 7; qq >= 0; qq = qq - 1) begin
                chk(q === qq[2:0] && ws_addr === (8 * (s % 4) + qq), "ws_addr = 8j + q");
                chk(g === (s / 4) && j === (s % 4), "g / j of the slot");
                chk(first_q === (qq == 7) && last_q === (qq == 0), "first_q / last_q");
                repeat (2) tick;                              // W_WAIT / MAC_WAIT stalls
                chk(q === qq[2:0], "q moved during a stall");
                if (qq != 0) begin q_step = 1'b1; tick; end
                n_upd = n_upd + 1;
            end
            half_sel = 1'b0; #1; chk(dm_addr === (2 * s),     "DOMEM low row = 2s");
            tick;
            half_sel = 1'b1; #1; chk(dm_addr === (2 * s + 1), "DOMEM high row = 2s + 1");
            tick;
            half_sel = 1'b0;
            chk(slot === s[2:0] && last_slot === (s == 7), "slot held through the write-back");
            if (s != 7) begin slot_step = 1'b1; tick; end
        end
        chk(n_rows == 16 && n_upd == 64, "16 rows and 64 updates");
        post_init = 1'b1; tick;
        for (s = 0; s < 8; s = s + 1) begin
            chk(slot === s[2:0] && out_addr === s[2:0] && j === (s % 4), "read-back slot / out_addr / j");
            repeat (3) tick;
            chk(slot === s[2:0], "slot moved during post-processing");
            if (s != 7) begin slot_step = 1'b1; tick; end
        end
        chk(weights_complete === 1'b1, "the job changed the weight count");

        // READ_OUT address mux and range
        host_out_sel = 1'b1;
        for (i = 0; i < 8; i = i + 1) begin
            host_out_addr = i[7:0]; tick;
            chk(out_addr === i[2:0] && host_out_addr_ok === 1'b1, "READ_OUT address");
        end
        host_out_addr = 8'd8;   tick; chk(host_out_addr_ok === 1'b0, "READ_OUT address 8");
        host_out_addr = 8'hF7;  tick; chk(host_out_addr_ok === 1'b0, "READ_OUT address 247");
        host_out_sel = 1'b0;
        tick;

        // a restart that is also the first write (plaintext path): row 0 on that edge, count 1 after
        w_wr_sel = 1'b1;
        w_load_restart = 1'b1; ct_step = 1'b1; #1;
        chk(ws_addr === 5'd0, "restart: write address must be row 0 on the same edge");
        tick;
        chk(weights_complete === 1'b0 && ws_addr === 5'd0, "restart removes weights_complete at once");
        host_w_addr = 8'd1; #1; chk(w_load_addr_ok === 1'b1, "word 1 after a restart");
        w_load_step = 1'b1; tick;
        chk(ws_addr === 5'd1, "row 1 after the first write");
        w_wr_sel = 1'b0;

        // fault, TEST_SCAN, reset
        job_init = 1'b1; tick;
        slot_step = 1'b1; tick; q_step = 1'b1; tick; row_step = 1'b1; tick;
        TEST_SCAN = 1'b1;
        job_init = 1'b1; tick; w_load_restart = 1'b1; tick; invalidate_job = 1'b1; tick;
        TEST_SCAN = 1'b0; #1;
        chk(slot === 3'd1 && q === 3'd6 && da_row === 4'd1, "registers moved in TEST_SCAN");
        invalidate_job = 1'b1; tick;
        chk(slot === 3'd0 && q === 3'd7 && da_row === 4'd0 && weights_complete === 1'b0, "state after a fault");
        host_w_addr = 8'd1; #1; chk(w_load_addr_ok === 1'b0, "CT_COUNT not cleared by a fault");
        $display("directed ........................... done, errors so far: %0d", errors);

        // ---------------- part 2: random against the model ----------------
        for (n = 0; n < N_RANDOM; n = n + 1) begin
            no_events;
            job_init       = ({$random(seed)} % 300 == 0);
            row_step       = ({$random(seed)} % 4 == 0);
            plane_init     = ({$random(seed)} % 20 == 0);
            q_step         = ({$random(seed)} % 3 == 0);
            slot_step      = ({$random(seed)} % 9 == 0);
            post_init      = ({$random(seed)} % 150 == 0);
            w_load_restart = ({$random(seed)} % 200 == 0);
            w_load_step    = ({$random(seed)} % 3 == 0);
            ct_step        = ({$random(seed)} % 3 == 0);
            invalidate_job = ({$random(seed)} % 1500 == 0);
            RST_N          = ({$random(seed)} % 4000 != 0);
            if ({$random(seed)} % 700 == 0) TEST_SCAN = ~TEST_SCAN;
            half_sel = $random(seed); w_wr_sel = $random(seed); host_out_sel = $random(seed);
            fmt_group = $random(seed);
            host_out_addr = ({$random(seed)} % 4 == 0) ? $random(seed) : ({$random(seed)} % 10);
            case ({$random(seed)} % 8)
                0:       host_w_addr = 8'd0;
                1:       host_w_addr = $random(seed);
                2:       host_w_addr = m_ct + 32;
                default: host_w_addr = m_ct + ({$random(seed)} % 3) - 1;
            endcase
            @(negedge CLK);
        end
        no_events; RST_N = 1'b1; TEST_SCAN = 1'b0;
        @(negedge CLK);
        $display("random against the model ........... done, errors so far: %0d", errors);

        if (errors == 0)
            $display("PASS: tb_agu, %0d checks, 0 errors", checks);
        else
            $display("FAIL: tb_agu, %0d errors in %0d checks", errors, checks);
        $finish;
    end

endmodule
