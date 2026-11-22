// ============================================================================
// tb_controller.v -- self-checking testbench for controller.v (block 03)
//
// The controller is tested alone. Small behavioural models stand in for its
// neighbours, all with random waits:
//   AGU      counters moved only by the controller's events -> terminal flags
//   CI       one transaction at a time; random ci_req_ready, random response
//            delay; can answer any chosen transaction with an error
//   CCU      mac_fire = good COMPUTE response accepted; random backpressure
//   06 / 13 / 14   fmt_row_valid, post handshake, publish handshake
// Two tops:  tb_controller      SECURE = 0   (default netlist of controller.v
//            tb_controller_sec  SECURE = 1    is SECURE = 1: use this one on it)
//
// Checks (block 03 task list):
//   A  host side: START guard term by term; LOAD_X routing; READ_OUT; LOAD_W
//      accepted / rejected / BUSY, HOST_W_WAIT, service_busy, w_load_step
//      only on success
//   B  whole jobs with random waits everywhere. Every accepted CI request is
//      compared with the expected sequence of 176 (target, op, address);
//      events are counted (16 row_step, 8 acc_clear, 64 mac_fire, 56 q_step,
//      8 dot_commit, 8 post requests, 1 publish, 1 job_done ...); a request
//      is never dropped or changed while it waits; no request in a WAIT
//      state; the low-word write is accepted after the last CCU update;
//      job clocks - wait_tick clocks = 395
//   C  an error at each of the 176 CI responses, at each of the 8 post
//      responses, and a COMPUTE response without mac_fire: one error_event,
//      FAULT, no commit for that dot, nothing issued afterwards
//   D  TEST_SCAN masking; reset from FAULT
//   E  SECURE = 1: power-up (one puf_start, key_valid / ecc_fail), ciphertext
//      LOAD_W (no CI request, ct_step, asc_start, asc_ct_last), one WS WRITE
//      per ASCON word, AUTH pass / fail, ZEROIZE (32 writes with zeroize),
//      nt_lock, START only with authenticated weights
// Only top-level ports of the controller are used. On a netlist (+define+POST_SYNTH,
// added by sim_post_synth.f) run tb_controller_sec: the netlist is SECURE = 1.
// Expected last line: "PASS: tb_controller ...".
// ============================================================================
`timescale 1ns/1ps

module tb_controller_core;

    parameter SECURE = 0;
    parameter SEED   = 303;
    parameter N_JOBS = 30;

    localparam [1:0] T_WS = 2'b00, T_DA = 2'b01, T_DM = 2'b10;
    localparam [1:0] OP_RD = 2'b00, OP_WR = 2'b01, OP_CMP = 2'b10;

    reg         CLK, RST_N, TEST_SCAN;
    // CSR side
    reg         start_fire, done_flag, error_flag;
    wire        start_ready, job_active, service_busy, job_done, error_event, dot_commit, wait_tick;
    wire [7:0]  state_code;
    wire        input_ready, weights_ready, output_ready, nt_lock, auth_error;
    // host
    reg         host_w_valid, host_x_valid;
    reg  [7:0]  host_w_addr;
    wire        host_w_ready, host_w_error, host_x_ready, host_x_error, in_write_valid;
    wire        host_out_ready, host_out_error;
    // AGU
    wire        weights_complete, w_load_addr_ok, w_last, last_row, first_q, last_q, last_slot;
    reg         host_out_addr_ok;
    wire        job_init, row_step, plane_init, q_step, slot_step, post_init;
    wire        w_load_restart, w_load_step, ct_step, invalidate_job, half_sel, w_wr_sel, host_out_sel;
    // 05 / 06
    reg         input_bank_ready, in_write_ready, in_write_error;
    reg         fmt_row_valid;
    wire        input_lock, input_release, format_en, row_accept;
    // CI
    wire        ci_req_ready, ci_rsp_valid, ci_rsp_error, ci_idle;
    reg         raw_valid;
    wire        ci_req_valid, ci_rsp_ready;
    wire [1:0]  ci_target, ci_op;
    // CCU
    wire        ccu_prod_ready, mac_fire;
    wire        acc_clear, mac_en, ccu_first, ccu_sub;
    // 13 / 14
    reg         post_req_ready, post_rsp_valid, post_rsp_error, out_can_start, out_publish_ready, out_valid;
    wire        post_req_valid, post_rsp_ready, out_begin_job, out_publish_valid, out_invalidate;
    wire        DONE_IRQ;
    // security
    reg         key_valid, ecc_fail, asc_ct_ready, asc_w_valid, asc_done, tag_ok;
    wire        puf_start, asc_start, asc_ct_valid, asc_ct_last, asc_w_accept, zeroize;
    // enrollment
    reg         host_p_valid, puf_raw_ready;
    reg  [4:0]  host_p_row;
    wire        enroll_mode, host_p_ready, host_p_error, puf_raw_req;
    wire [4:0]  puf_raw_row;
    integer     n_raw;                  // puf_raw_req pulses seen

`ifdef POST_SYNTH
    controller DUT (                    // netlist: no parameters (synthesized with SECURE = 1)
`else
    controller #(.SECURE(SECURE)) DUT (
`endif
        .CLK               (CLK),
        .RST_N             (RST_N),
        .TEST_SCAN         (TEST_SCAN),
        .start_fire        (start_fire),
        .done_flag         (done_flag),
        .error_flag        (error_flag),
        .start_ready       (start_ready),
        .job_active        (job_active),
        .service_busy      (service_busy),
        .job_done          (job_done),
        .error_event       (error_event),
        .dot_commit        (dot_commit),
        .wait_tick         (wait_tick),
        .state_code        (state_code),
        .input_ready       (input_ready),
        .weights_ready     (weights_ready),
        .output_ready      (output_ready),
        .nt_lock           (nt_lock),
        .auth_error        (auth_error),
        .host_w_valid      (host_w_valid),
        .host_w_addr       (host_w_addr),
        .host_w_ready      (host_w_ready),
        .host_w_error      (host_w_error),
        .host_x_valid      (host_x_valid),
        .host_x_ready      (host_x_ready),
        .host_x_error      (host_x_error),
        .in_write_valid    (in_write_valid),
        .host_out_ready    (host_out_ready),
        .host_out_error    (host_out_error),
        .weights_complete  (weights_complete),
        .w_load_addr_ok    (w_load_addr_ok),
        .w_last            (w_last),
        .host_out_addr_ok  (host_out_addr_ok),
        .last_row          (last_row),
        .first_q           (first_q),
        .last_q            (last_q),
        .last_slot         (last_slot),
        .job_init          (job_init),
        .row_step          (row_step),
        .plane_init        (plane_init),
        .q_step            (q_step),
        .slot_step         (slot_step),
        .post_init         (post_init),
        .w_load_restart    (w_load_restart),
        .w_load_step       (w_load_step),
        .ct_step           (ct_step),
        .invalidate_job    (invalidate_job),
        .half_sel          (half_sel),
        .w_wr_sel          (w_wr_sel),
        .host_out_sel      (host_out_sel),
        .input_bank_ready  (input_bank_ready),
        .in_write_ready    (in_write_ready),
        .in_write_error    (in_write_error),
        .fmt_row_valid     (fmt_row_valid),
        .input_lock        (input_lock),
        .input_release     (input_release),
        .format_en         (format_en),
        .row_accept        (row_accept),
        .ci_req_ready      (ci_req_ready),
        .ci_rsp_valid      (ci_rsp_valid),
        .ci_rsp_error      (ci_rsp_error),
        .ci_idle           (ci_idle),
        .raw_valid         (raw_valid),
        .ci_req_valid      (ci_req_valid),
        .ci_rsp_ready      (ci_rsp_ready),
        .ci_target         (ci_target),
        .ci_op             (ci_op),
        .ccu_prod_ready    (ccu_prod_ready),
        .mac_fire          (mac_fire),
        .acc_clear         (acc_clear),
        .mac_en            (mac_en),
        .ccu_first         (ccu_first),
        .ccu_sub           (ccu_sub),
        .post_req_ready    (post_req_ready),
        .post_rsp_valid    (post_rsp_valid),
        .post_rsp_error    (post_rsp_error),
        .out_can_start     (out_can_start),
        .out_publish_ready (out_publish_ready),
        .out_valid         (out_valid),
        .post_req_valid    (post_req_valid),
        .post_rsp_ready    (post_rsp_ready),
        .out_begin_job     (out_begin_job),
        .out_publish_valid (out_publish_valid),
        .out_invalidate    (out_invalidate),
        .DONE_IRQ          (DONE_IRQ),
        .key_valid         (key_valid),
        .ecc_fail          (ecc_fail),
        .asc_ct_ready      (asc_ct_ready),
        .asc_w_valid       (asc_w_valid),
        .asc_done          (asc_done),
        .tag_ok            (tag_ok),
        .puf_start         (puf_start),
        .asc_start         (asc_start),
        .asc_ct_valid      (asc_ct_valid),
        .asc_ct_last       (asc_ct_last),
        .asc_w_accept      (asc_w_accept),
        .zeroize           (zeroize),
        .enroll_mode       (enroll_mode),
        .host_p_valid      (host_p_valid),
        .host_p_row        (host_p_row),
        .host_p_ready      (host_p_ready),
        .host_p_error      (host_p_error),
        .puf_raw_req       (puf_raw_req),
        .puf_raw_row       (puf_raw_row),
        .puf_raw_ready     (puf_raw_ready)
    );

    initial CLK = 1'b0;
    always #5 CLK = ~CLK;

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

    reg stall_en;                       // 1 = random waits in every model

    // ------------------------------------------------------------------
    // AGU model: counters moved by the controller's events
    // ------------------------------------------------------------------
    integer a_k, a_q, a_slot, a_w, a_ct;
    assign last_row         = (a_k == 15);
    assign first_q          = (a_q == 7);
    assign last_q           = (a_q == 0);
    assign last_slot        = (a_slot == 7);
    assign w_last           = (a_w == 31);
    assign weights_complete = (a_w == 32);
    assign w_load_addr_ok   = (host_w_addr < 8'd32) && ((host_w_addr == 8'd0) || (a_ct < 32 && host_w_addr == a_ct));

    always @(posedge CLK) begin
        if (!RST_N) begin
            a_k <= 0; a_q <= 7; a_slot <= 0; a_w <= 0; a_ct <= 0;
        end else if (!TEST_SCAN) begin
            if (invalidate_job) begin
                a_k <= 0; a_q <= 7; a_slot <= 0; a_w <= 0; a_ct <= 0;
            end else begin
                if (job_init) a_k <= 0;                   else if (row_step)  a_k <= (a_k + 1) % 16;
                if (job_init || plane_init) a_q <= 7;     else if (q_step)    a_q <= (a_q + 7) % 8;
                if (job_init || post_init) a_slot <= 0;   else if (slot_step) a_slot <= (a_slot + 1) % 8;
                if (w_load_restart) a_w <= 0;             else if (w_load_step && a_w < 32) a_w <= a_w + 1;
                if (w_load_restart) a_ct <= ct_step ? 1 : 0;
                else if (ct_step && a_ct < 32) a_ct <= a_ct + 1;
            end
        end
    end

    // ------------------------------------------------------------------
    // CI model
    // ------------------------------------------------------------------
    localparam C_IDLE = 0, C_BUSY = 1, C_RESP = 2, C_GAP = 3, C_HALT = 4;
    integer    ci_st, ci_cnt;
    reg        ci_stall, ci_err;
    reg [1:0]  cur_t, cur_op;
    reg        cur_half;
    integer    txn_job;                 // CI requests accepted since job_init
    integer    txn_all;                 // CI requests accepted since reset
    integer    inj_ci;                  // answer this job transaction with an error (-1 = none)
    integer    inj_all;                 // same, counted since reset (-1 = none)

    assign ci_req_ready = RST_N & ~TEST_SCAN & (ci_st == C_IDLE) & ~ci_stall;
    assign ci_idle      = ci_req_ready;
    assign ci_rsp_valid = RST_N & ~TEST_SCAN & (ci_st == C_RESP);
    assign ci_rsp_error = ci_rsp_valid & ci_err;

    always @(posedge CLK) begin
        if (!RST_N) begin
            ci_st <= C_IDLE; ci_cnt <= 0; ci_stall <= 1'b0; ci_err <= 1'b0; raw_valid <= 1'b0;
            cur_t <= 2'd0; cur_op <= 2'd0; cur_half <= 1'b0;
        end else if (!TEST_SCAN) begin
            ci_stall <= stall_en ? (({$random(seed)} % 4) == 0) : 1'b0;
            if (invalidate_job) begin
                ci_st <= C_HALT; raw_valid <= 1'b0;
            end else begin
                case (ci_st)
                    C_IDLE: if (ci_req_valid && ci_req_ready) begin
                                // scoreboard for this request, then count it
                                if (sb_en && job_active) expect_txn(txn_job);
                                if (ci_target == T_DA && ci_op == OP_WR)
                                    chk(fmt_row_valid === 1'b1, "DAMEM WRITE issued without a valid formatter row");
                                if (zeroize) begin
                                    n_zero_wr = n_zero_wr + 1;
                                    chk(ci_target === T_WS && ci_op === OP_WR && w_wr_sel === 1'b1,
                                        "ZEROIZE request must be a WS WRITE at W_COUNT");
                                end
                                ci_err <= (job_active && txn_job == inj_ci) || (txn_all == inj_all);
                                txn_job = txn_job + 1;
                                txn_all = txn_all + 1;
                                cur_t <= ci_target; cur_op <= ci_op; cur_half <= half_sel;
                                ci_cnt <= stall_en ? ({$random(seed)} % 5) : 0;
                                raw_valid <= 1'b0;
                                ci_st <= C_BUSY;
                            end else if (job_init) begin
                                raw_valid <= 1'b0;
                                txn_job = 0;
                            end
                    C_BUSY: if (ci_cnt != 0) ci_cnt <= ci_cnt - 1; else ci_st <= C_RESP;
                    C_RESP: if (ci_rsp_ready) begin
                                if (!ci_err && cur_t == T_DM && cur_op == OP_RD && cur_half) raw_valid <= 1'b1;
                                ci_cnt <= stall_en ? ({$random(seed)} % 3) : 0;
                                ci_st  <= ci_err ? C_HALT : C_GAP;
                            end
                    C_GAP:  if (ci_cnt != 0) ci_cnt <= ci_cnt - 1; else ci_st <= C_IDLE;
                    default: ci_st <= C_HALT;
                endcase
            end
        end
    end

    // ------------------------------------------------------------------
    // CCU model
    // ------------------------------------------------------------------
    reg  ccu_hold;                      // random backpressure (the real CCU never does this in MAC_WAIT)
    reg  mac_drop;                      // 1 = swallow the next mac_fire (protocol-error test)
    assign ccu_prod_ready = RST_N & ~TEST_SCAN & mac_en & ~acc_clear & ~ccu_hold;
    assign mac_fire       = ci_rsp_valid & ~ci_rsp_error & (cur_t == T_DA) & (cur_op == OP_CMP) &
                            ccu_prod_ready & ~mac_drop;

    // ------------------------------------------------------------------
    // formatter, post-processing and output-bank models
    // ------------------------------------------------------------------
    integer fmt_cnt, post_cnt, post_n;
    integer inj_post;                   // answer this post request with an error (-1 = none)
    reg     post_pend, pub_stall;

    always @(posedge CLK) begin
        if (!RST_N) begin
            fmt_row_valid <= 1'b0; fmt_cnt <= 0;
            post_req_ready <= 1'b0; post_rsp_valid <= 1'b0; post_rsp_error <= 1'b0; post_pend <= 1'b0; post_cnt <= 0;
            out_publish_ready <= 1'b0; ccu_hold <= 1'b0;
        end else if (!TEST_SCAN) begin
            ccu_hold <= stall_en ? (({$random(seed)} % 5) == 0) : 1'b0;
            // formatter: a row becomes valid 2 or more clocks after format_en, drops when accepted
            if (job_init || invalidate_job) begin
                fmt_row_valid <= 1'b0; fmt_cnt <= 2;
            end else if (row_accept) begin
                fmt_row_valid <= 1'b0; fmt_cnt <= 2 + (stall_en ? ({$random(seed)} % 3) : 0);
            end else if (format_en && !fmt_row_valid) begin
                if (fmt_cnt != 0) fmt_cnt <= fmt_cnt - 1; else fmt_row_valid <= 1'b1;
            end
            // post-processing: accept, then respond after a random time
            post_req_ready <= ~post_pend & ~post_rsp_valid & (stall_en ? (({$random(seed)} % 3) != 0) : 1'b1);
            if (invalidate_job || job_init) begin
                post_pend <= 1'b0; post_rsp_valid <= 1'b0; post_rsp_error <= 1'b0;
            end else if (post_req_valid && post_req_ready) begin
                post_pend <= 1'b1; post_req_ready <= 1'b0;
                post_cnt  <= stall_en ? ({$random(seed)} % 4) : 0;
            end else if (post_pend) begin
                if (post_cnt != 0) post_cnt <= post_cnt - 1;
                else begin
                    post_pend <= 1'b0; post_rsp_valid <= 1'b1; post_rsp_error <= (post_n - 1 == inj_post);
                end
            end else if (post_rsp_valid && post_rsp_ready) begin
                post_rsp_valid <= 1'b0; post_rsp_error <= 1'b0;
            end
            out_publish_ready <= stall_en ? (({$random(seed)} % 3) == 0) : 1'b1;
        end
    end

    // ------------------------------------------------------------------
    // Scoreboard: values just before each rising edge
    // ------------------------------------------------------------------
    integer n_job_init, n_row_step, n_plane_init, n_q_step, n_slot_step, n_post_init, n_commit, n_done;
    integer n_lock, n_release, n_begin, n_publish, n_acc_clear, n_mac, n_err_ev, n_puf, n_post_req;
    integer n_w_step, n_ct_step, n_restart, n_asc_start, n_asc_last, n_asc_acc, n_zero_wr;
    integer job_clk, job_wait, last_mac_clk, clk_no;
    reg     in_job_q, sb_en, exp_fault;
    reg     p_valid, p_ready;           // previous clock: request pending and not accepted
    reg [1:0] p_t, p_op;
    reg     p_job;

    task clear_counts;
        begin
            n_job_init = 0; n_row_step = 0; n_plane_init = 0; n_q_step = 0; n_slot_step = 0; n_post_init = 0;
            n_commit = 0; n_done = 0; n_lock = 0; n_release = 0; n_begin = 0; n_publish = 0; n_acc_clear = 0;
            n_mac = 0; n_err_ev = 0; n_post_req = 0; n_w_step = 0; n_ct_step = 0; n_restart = 0;
            n_asc_start = 0; n_asc_last = 0; n_asc_acc = 0; n_zero_wr = 0;
        end
    endtask

    // expected CI request number t of a job: {target, op} and the address fields
    task expect_txn;
        input integer t;
        integer s, r;
        begin
            if (t < 16) begin
                chk(ci_target === T_DA && ci_op === OP_WR, "job request: DAMEM WRITE expected");
                chk(a_k == t, "DAMEM row index");
            end else if (t < 160) begin
                s = (t - 16) / 18; r = (t - 16) % 18;
                chk(a_slot == s, "slot of this request");
                if (r < 16) begin
                    chk(a_q == 7 - r / 2, "weight plane q of this request");
                    if (r % 2 == 0) chk(ci_target === T_WS && ci_op === OP_RD, "job request: WS READ expected");
                    else begin
                        chk(ci_target === T_DA && ci_op === OP_CMP, "job request: DAMEM COMPUTE expected");
                        chk(ccu_first === (r == 1) && ccu_sub === (r != 1), "ccu_first / ccu_sub for this plane");
                    end
                    chk(w_wr_sel === 1'b0, "w_wr_sel must be 0 inside a job");
                end else begin
                    chk(ci_target === T_DM && ci_op === OP_WR && half_sel === (r == 17), "job request: DOMEM WRITE low / high");
                    if (r == 16) chk(clk_no > last_mac_clk, "low-word write accepted on the last CCU update edge");
                end
            end else begin
                s = (t - 160) / 2;
                chk(a_slot == s, "read-back slot");
                chk(ci_target === T_DM && ci_op === OP_RD && half_sel === ((t - 160) % 2 == 1), "job request: DOMEM READ low / high");
            end
        end
    endtask

    always @(posedge CLK) begin
        clk_no = clk_no + 1;
        if (RST_N === 1'b1 && TEST_SCAN === 1'b0) begin
            // event counters
            if (job_init)       n_job_init   = n_job_init + 1;
            if (row_step)       n_row_step   = n_row_step + 1;
            if (plane_init)     n_plane_init = n_plane_init + 1;
            if (q_step)         n_q_step     = n_q_step + 1;
            if (slot_step)      n_slot_step  = n_slot_step + 1;
            if (post_init)      n_post_init  = n_post_init + 1;
            if (dot_commit)     n_commit     = n_commit + 1;
            if (job_done)       n_done       = n_done + 1;
            if (input_lock)     n_lock       = n_lock + 1;
            if (input_release)  n_release    = n_release + 1;
            if (out_begin_job)  n_begin      = n_begin + 1;
            if (acc_clear)      n_acc_clear  = n_acc_clear + 1;
            if (error_event)    n_err_ev     = n_err_ev + 1;
            if (puf_start)      n_puf        = n_puf + 1;
            if (puf_raw_req)    n_raw        = n_raw + 1;
            chk(!(puf_raw_req === 1'b1 && state_code !== 8'd30), "puf_raw_req outside ENROLL");
            chk(!(state_code === 8'd30 && ci_req_valid === 1'b1), "CI request in ENROLL (would set 08's PF_LOCK)");
            if (w_load_step)    n_w_step     = n_w_step + 1;
            if (ct_step)        n_ct_step    = n_ct_step + 1;
            if (w_load_restart) n_restart    = n_restart + 1;
            if (asc_start)      n_asc_start  = n_asc_start + 1;
            if (asc_ct_last)    n_asc_last   = n_asc_last + 1;
            if (asc_w_accept)   n_asc_acc    = n_asc_acc + 1;
            if (out_publish_valid && out_publish_ready) n_publish = n_publish + 1;
            if (post_req_valid && post_req_ready) begin
                n_post_req = n_post_req + 1; post_n = post_n + 1;
                chk(raw_valid === 1'b1 && ci_idle === 1'b1, "post request without a held raw sum / idle CI");
                chk(a_slot == n_post_req - 1, "post request slot");
            end
            if (mac_fire) begin
                n_mac = n_mac + 1; last_mac_clk = clk_no;
                chk(ci_rsp_ready === 1'b1, "mac_fire without the response being accepted");
            end
            if (mac_drop && ci_rsp_valid && ci_rsp_ready && !ci_rsp_error && cur_op == OP_CMP) mac_drop <= 1'b0;
            if (job_init) post_n = 0;
            // job clocks and wait clocks
            if (job_active) begin
                job_clk = job_clk + 1;
                if (wait_tick) job_wait = job_wait + 1;
            end else if (job_init) begin
                job_clk = 0; job_wait = 0;
            end
            chk(!(wait_tick === 1'b1 && job_active !== 1'b1), "wait_tick outside a job");
            // protocol: a pending job request is not dropped or changed; no request while waiting
            if (p_valid && !p_ready && p_job && !exp_fault)
                chk(ci_req_valid === 1'b1 && ci_target === p_t && ci_op === p_op, "pending CI request dropped or changed");
            if (ci_rsp_valid === 1'b1 || ci_st == C_BUSY)
                chk(ci_req_valid === 1'b0, "CI request while a transaction is outstanding");
            chk(!(dot_commit === 1'b1 && !(cur_t == T_DM && cur_op == OP_WR && cur_half && ci_rsp_valid && !ci_rsp_error)),
                "dot_commit not on a good high-word write response");
            chk(!(mac_en === 1'b1 && acc_clear === 1'b1), "mac_en together with acc_clear");
            chk(state_code[7:5] === 3'b000, "state_code upper bits");
            chk(zeroize === (state_code == 8'd28 || state_code == 8'd29), "zeroize must be 1 exactly in ZERO_REQ / ZERO_WAIT");
            chk(job_active === (state_code >= 8'd2 && state_code <= 8'd23), "job_active != state codes 2..23");
            chk(DONE_IRQ === (done_flag | error_flag), "DONE_IRQ");
            if (invalidate_job === 1'b1) begin
                chk(state_code === 8'd24, "invalidate_job outside FAULT");
                chk(ci_req_valid === 1'b0 && post_req_valid === 1'b0 && out_publish_valid === 1'b0 &&
                    start_ready === 1'b0 && host_w_ready === 1'b0 && host_x_ready === 1'b0 &&
                    host_out_ready === 1'b0 && mac_en === 1'b0, "activity in FAULT");
            end
        end
        p_valid = (ci_req_valid === 1'b1); p_ready = (ci_req_ready === 1'b1);
        p_t = ci_target; p_op = ci_op; p_job = (job_active === 1'b1) || (zeroize === 1'b1);
    end

    // ------------------------------------------------------------------
    // Stimulus helpers (inputs change at falling edges)
    // ------------------------------------------------------------------
    task do_reset;
        begin
            start_fire = 1'b0; host_w_valid = 1'b0; host_x_valid = 1'b0; host_p_valid = 1'b0;
            RST_N = 1'b0;
            repeat (3) @(negedge CLK);
            RST_N = 1'b1;
            @(negedge CLK);
        end
    endtask

    task wait_state;            // wait until state_code == code
        input [7:0]   code;
        input integer max_clk;
        integer c;
        begin
            c = 0;
            while (state_code !== code && c < max_clk) begin @(negedge CLK); c = c + 1; end
            chk(state_code === code, "state not reached in time");
            if (state_code !== code && errors <= 12) $display("      waiting for state %0d, stuck in %0d", code, state_code);
        end
    endtask

    // one LOAD_W attempt (one clock of host_w_valid, like serial edge 49); returns what happened
    task load_w;
        input  [7:0] addr;
        output       acc;       // accepted
        begin
            host_w_addr = addr; host_w_valid = 1'b1; #1;
            acc = host_w_ready & ~host_w_error;
            @(negedge CLK);
            host_w_valid = 1'b0;
        end
    endtask

    // load 32 weight rows. SECURE = 0: each accepted LOAD_W is a CI write. SECURE = 1: the
    // testbench also plays ASCON: after every 8 accepted words it offers 8 plaintext words.
    task load_all_weights;
        input tag_good;
        integer r, w, guard;
        reg     acc;
        begin
            for (r = 0; r < 32; r = r + 1) begin
                acc = 1'b0; guard = 0;
                while (!acc && guard < 200) begin
                    load_w(r[7:0], acc);
                    guard = guard + 1;
                end
                chk(acc, "LOAD_W never accepted");
                if (SECURE == 0) begin
                    wait_state(8'd0, 200);              // HOST_W_WAIT -> IDLE
                end else if (r % 8 == 7) begin
                    asc_ct_ready = 1'b0;                // ASCON decrypts, then hands over 8 words
                    repeat (3) @(negedge CLK);
                    for (w = 0; w < 8; w = w + 1) begin
                        asc_w_valid = 1'b1; guard = 0; #1;
                        while (!asc_w_accept && guard < 200) begin @(negedge CLK); #1; guard = guard + 1; end
                        chk(asc_w_accept === 1'b1, "ASCON word never taken");
                        @(negedge CLK);                 // the edge on which 07 takes the word
                        asc_w_valid = 1'b0;
                        if (!(r == 31 && w == 7)) wait_state(8'd0, 200);
                    end
                    asc_ct_ready = 1'b1;
                end
            end
            if (SECURE != 0) begin
                wait_state(8'd27, 200);                 // AUTH
                chk(weights_ready === 1'b0 && start_ready === 1'b0 && service_busy === 1'b1, "weights usable before the tag check");
                repeat (4) @(negedge CLK);
                tag_ok = tag_good; asc_done = 1'b1;
                if (tag_good) wait_state(8'd0, 50);
            end
            chk(!tag_good || weights_complete === 1'b1, "32 rows not complete");
        end
    endtask

    // start one job and wait until it ends (FINISH -> IDLE, or FAULT)
    task run_job;
        input integer e_ci;     // job transaction to fail (-1 = none)
        input integer e_post;   // post request to fail (-1 = none)
        input         e_mac;    // 1 = swallow one mac_fire
        integer c, exp_commit;
        begin
            inj_ci = e_ci; inj_post = e_post;
            exp_fault = (e_ci >= 0) || (e_post >= 0) || e_mac;
            clear_counts;
            input_bank_ready = 1'b1; out_can_start = 1'b1;
            c = 0;
            while (start_ready !== 1'b1 && c < 100) begin @(negedge CLK); c = c + 1; end
            chk(start_ready === 1'b1, "start_ready with everything in place");
            start_fire = 1'b1;
            @(negedge CLK);
            start_fire = 1'b0; input_bank_ready = 1'b0; out_can_start = 1'b0;
            chk(state_code === 8'd2 && job_active === 1'b1, "DA_REQ right after START");
            if (e_mac) begin
                wait_state(8'd8, 20000);                // first MAC_WAIT
                mac_drop = 1'b1;
            end
            c = 0;
            while ((state_code !== 8'd0) && (state_code !== 8'd24) && c < 60000) begin @(negedge CLK); c = c + 1; end
            inj_ci = -1; inj_post = -1;
            if (!exp_fault) begin
                chk(state_code === 8'd0, "job did not return to IDLE");
                chk(n_job_init == 1 && n_lock == 1 && n_begin == 1, "one job_init / input_lock / out_begin_job");
                chk(n_row_step == 16, "16 row_step");
                chk(n_acc_clear == 8 && n_plane_init == 8, "8 acc_clear / plane_init");
                chk(n_mac == 64 && n_q_step == 56, "64 mac_fire, 56 q_step");
                chk(n_commit == 8, "8 dot_commit");
                chk(n_slot_step == 14 && n_post_init == 1, "14 slot_step, 1 post_init");
                chk(n_post_req == 8 && n_publish == 1, "8 post requests, 1 publish");
                chk(n_done == 1 && n_release == 1 && n_err_ev == 0, "one job_done / input_release, no error");
                chk(txn_job == 176, "176 CI transactions in a job");
                chk(job_clk - job_wait == 395, "job clocks - wait clocks != 395");
                if (job_clk - job_wait != 395 && errors <= 12) $display("      job_clk %0d job_wait %0d", job_clk, job_wait);
            end else begin
                chk(state_code === 8'd24, "FAULT not entered");
                chk(n_err_ev == 1, "exactly one error_event");
                chk(n_done == 0 && n_publish == 0 && n_release == 0, "job_done / publish / release after an error");
                if (e_ci >= 0) begin
                    exp_commit = (e_ci < 16) ? 0 : (e_ci >= 160) ? 8 : (e_ci - 16) / 18;
                    chk(n_commit == exp_commit, "dot_commit count before the fault");
                    chk(txn_job == e_ci + 1, "requests issued up to the failing one");
                end
                if (e_post >= 0) chk(n_post_req == e_post + 1 && n_commit == 8, "post requests up to the failing one");
                if (e_mac) chk(n_mac == 0 && n_q_step == 0, "q advanced without mac_fire");
                c = txn_all;
                repeat (20) @(negedge CLK);             // nothing more may happen
                chk(txn_all == c && state_code === 8'd24 && invalidate_job === 1'b1 && n_err_ev == 1, "activity after FAULT");
            end
        end
    endtask

    task bring_up;              // reset, (power-up), load weights: ready for jobs
        begin
            do_reset;
            if (SECURE != 0) begin
                chk(state_code === 8'd26, "KEY_RECON after reset");
                repeat (5) @(negedge CLK);
                key_valid = 1'b1;
                wait_state(8'd0, 10);
                asc_ct_ready = 1'b1; asc_done = 1'b0; tag_ok = 1'b0;
            end
            load_all_weights(1'b1);
        end
    endtask

    initial begin
        #2000000000;
        $display("FAIL watchdog: simulation did not finish");
        $finish;
    end

    // ------------------------------------------------------------------
    // Main sequence
    // ------------------------------------------------------------------
    reg     acc;
    integer c0, jb, f;
    initial begin
        seed = SEED; errors = 0; checks = 0; stall_en = 1'b0; sb_en = 1'b1; exp_fault = 1'b0;
        clk_no = 0; last_mac_clk = 0; txn_job = 0; txn_all = 0; inj_ci = -1; inj_all = -1; inj_post = -1;
        post_n = 0; n_puf = 0; job_clk = 0; job_wait = 0; mac_drop = 1'b0; in_job_q = 1'b0;
        p_valid = 1'b0; p_ready = 1'b0; p_job = 1'b0; p_t = 2'd0; p_op = 2'd0;
        clear_counts;
        RST_N = 1'b0; TEST_SCAN = 1'b0; start_fire = 1'b0; done_flag = 1'b0; error_flag = 1'b0;
        host_w_valid = 1'b0; host_x_valid = 1'b0; host_w_addr = 8'd0; host_out_addr_ok = 1'b1;
        input_bank_ready = 1'b0; in_write_ready = 1'b1; in_write_error = 1'b0;
        out_can_start = 1'b0; out_valid = 1'b0;
        key_valid = 1'b0; ecc_fail = 1'b0; asc_ct_ready = 1'b0; asc_w_valid = 1'b0; asc_done = 1'b0; tag_ok = 1'b0;
        host_p_valid = 1'b0; host_p_row = 5'd0; puf_raw_ready = 1'b0; n_raw = 0;
        $display("tb_controller: SECURE = %0d", SECURE);

        // ================= E1 (SECURE): power-up =================
        do_reset;
        if (SECURE != 0) begin
            chk(n_puf == 1, "one puf_start pulse after reset");
            chk(state_code === 8'd26 && service_busy === 1'b1 && job_active === 1'b0, "KEY_RECON: busy, no job");
            // nothing is accepted and no CI request is made before the key is ready
            c0 = txn_all;
            host_w_addr = 8'd0; host_w_valid = 1'b1; host_x_valid = 1'b1; asc_ct_ready = 1'b1; #1;
            chk(host_w_ready === 1'b0 && host_x_ready === 1'b0 && in_write_valid === 1'b0 &&
                host_out_ready === 1'b0 && start_ready === 1'b0, "host command accepted before the key");
            repeat (10) @(negedge CLK);
            host_w_valid = 1'b0; host_x_valid = 1'b0;
            chk(txn_all == c0 && state_code === 8'd26, "CI request during power-up");
            // key failure -> FAULT
            ecc_fail = 1'b1;
            wait_state(8'd24, 5);
            chk(n_err_ev == 1, "error_event on a key failure");
            ecc_fail = 1'b0;
            do_reset;
            chk(n_puf == 2, "puf_start after the second reset");
            repeat (7) @(negedge CLK);
            key_valid = 1'b1;
            wait_state(8'd0, 5);
            chk(service_busy === 1'b0, "service_busy in IDLE");
        end
        chk(state_code === 8'd0 && job_active === 1'b0 && start_ready === 1'b0, "IDLE after reset, START not possible yet");

        // ================= A: host side =================
        // LOAD_X: straight to the input buffer, only in IDLE
        host_x_valid = 1'b1; in_write_ready = 1'b1; in_write_error = 1'b0; #1;
        chk(host_x_ready === 1'b1 && host_x_error === 1'b0 && in_write_valid === 1'b1, "LOAD_X in IDLE");
        in_write_ready = 1'b0; #1; chk(host_x_ready === 1'b0, "LOAD_X ready while the bank is locked");
        in_write_error = 1'b1; #1; chk(host_x_error === 1'b1, "LOAD_X error from the input buffer");
        in_write_ready = 1'b1; in_write_error = 1'b0;
        @(negedge CLK); host_x_valid = 1'b0; #1;
        chk(in_write_valid === 1'b0, "in_write_valid without LOAD_X");
        // READ_OUT
        out_valid = 1'b0; host_out_addr_ok = 1'b1; #1;
        chk(host_out_ready === 1'b0 && host_out_error === 1'b0 && output_ready === 1'b0, "READ_OUT with nothing published");
        out_valid = 1'b1; #1;
        chk(host_out_ready === 1'b1 && host_out_sel === 1'b1 && output_ready === 1'b1, "READ_OUT in IDLE");
        host_out_addr_ok = 1'b0; #1; chk(host_out_error === 1'b1, "READ_OUT address error");
        host_out_addr_ok = 1'b1; out_valid = 1'b0;
        @(negedge CLK);

        if (SECURE == 0) begin
            // LOAD_W: rejected address, CI not ready, accepted
            clear_counts;
            host_w_addr = 8'd3; host_w_valid = 1'b1; #1;
            chk(host_w_error === 1'b1 && ci_req_valid === 1'b0, "LOAD_W with a wrong address");
            @(negedge CLK);
            chk(state_code === 8'd0 && n_ct_step == 0, "rejected LOAD_W had an effect");
            host_w_valid = 1'b0;
            load_w(8'd0, acc);
            chk(acc === 1'b1, "LOAD_W 0 accepted");
            chk(state_code === 8'd1 && service_busy === 1'b1 && job_active === 1'b0, "HOST_W_WAIT");
            chk(n_ct_step == 1 && n_restart == 1 && n_w_step == 0, "ct_step and restart at acceptance, no w_load_step yet");
            host_w_addr = 8'd1; host_w_valid = 1'b1; host_x_valid = 1'b1; #1;
            chk(host_w_ready === 1'b0 && host_x_ready === 1'b0 && start_ready === 1'b0, "host command accepted in HOST_W_WAIT");
            host_w_valid = 1'b0; host_x_valid = 1'b0;
            wait_state(8'd0, 50);
            chk(n_w_step == 1 && a_w == 1, "w_load_step on the good response");
            // CI not ready at the moment of the command: BUSY, nothing happens
            stall_en = 1'b1;
            c0 = 0;
            for (i = 0; i < 60; i = i + 1) begin
                host_w_addr = 8'd1; host_w_valid = 1'b1; #1;
                if (ci_req_ready === 1'b0) begin
                    c0 = c0 + 1;
                    chk(host_w_ready === 1'b0, "LOAD_W ready while the CI is not");
                    @(negedge CLK);
                    chk(state_code === 8'd0 && a_ct == 1, "LOAD_W took effect while the CI was not ready");
                end else begin
                    host_w_valid = 1'b0;
                    @(negedge CLK);
                end
                host_w_valid = 1'b0;
            end
            chk(c0 > 3, "the CI-not-ready case was not exercised");
            stall_en = 1'b0;
            @(negedge CLK);
            // an error on a weight write: FAULT, no w_load_step
            clear_counts;
            inj_all = txn_all;
            load_w(8'd1, acc);
            wait_state(8'd24, 50);
            chk(n_w_step == 0 && n_err_ev == 1, "failed weight write: no step, one error_event");
            inj_all = -1;
            do_reset;
        end

        // START guard, one term at a time
        do_reset;
        if (SECURE != 0) begin repeat (3) @(negedge CLK); key_valid = 1'b1; wait_state(8'd0, 10); end
        input_bank_ready = 1'b1; out_can_start = 1'b1; repeat (4) @(negedge CLK); #1;
        chk(start_ready === 1'b0 && weights_ready === 1'b0, "start_ready without weights");
        input_bank_ready = 1'b0; out_can_start = 1'b0;
        bring_up;
        repeat (4) @(negedge CLK);                      // the CI model returns to idle
        input_bank_ready = 1'b1; out_can_start = 1'b1; #1;
        chk(start_ready === 1'b1 && weights_ready === 1'b1 && input_ready === 1'b1, "start_ready with everything in place");
        input_bank_ready = 1'b0; #1; chk(start_ready === 1'b0, "start_ready without inputs");
        input_bank_ready = 1'b1; out_can_start = 1'b0; #1; chk(start_ready === 1'b0, "start_ready without a free output bank");
        out_can_start = 1'b1; TEST_SCAN = 1'b1; #1; chk(start_ready === 1'b0, "start_ready in TEST_SCAN");
        TEST_SCAN = 1'b0; stall_en = 1'b1;
        c0 = 0;
        for (i = 0; i < 40; i = i + 1) begin
            @(negedge CLK); #1;
            chk(start_ready === ci_idle, "start_ready must follow ci_idle");
            if (!ci_idle) c0 = c0 + 1;
        end
        chk(c0 > 2, "the CI-busy case was not exercised");
        stall_en = 1'b0; input_bank_ready = 1'b0; out_can_start = 1'b0;
        @(negedge CLK);
        $display("A host side and START guard ......... done, errors so far: %0d", errors);

        // ================= B: whole jobs =================
        run_job(-1, -1, 1'b0);                          // no waits: the shortest job
        $display("B shortest job: %0d clocks, %0d of them waiting", job_clk, job_wait);
        stall_en = 1'b1;
        for (jb = 0; jb < N_JOBS; jb = jb + 1) run_job(-1, -1, 1'b0);
        $display("B jobs with random waits (%0d) ...... done, errors so far: %0d", N_JOBS, errors);

        // ================= C: faults =================
        for (f = 0; f < 176; f = f + 1) begin
            stall_en = f[0];
            run_job(f, -1, 1'b0);
            bring_up;
        end
        $display("C error at each of 176 CI responses . done, errors so far: %0d", errors);
        for (f = 0; f < 8; f = f + 1) begin
            stall_en = f[0];
            run_job(-1, f, 1'b0);
            bring_up;
        end
        stall_en = 1'b0;
        run_job(-1, -1, 1'b1);                          // COMPUTE response without mac_fire
        // D: FAULT is left only by reset; flags do not matter
        done_flag = 1'b1; error_flag = 1'b1; #1; chk(DONE_IRQ === 1'b1, "DONE_IRQ with flags");
        TEST_SCAN = 1'b1; #1; chk(DONE_IRQ === 1'b0 && invalidate_job === 1'b0, "DONE_IRQ / invalidate masked by TEST_SCAN");
        TEST_SCAN = 1'b0; done_flag = 1'b0; error_flag = 1'b0;
        repeat (5) @(negedge CLK);
        chk(state_code === 8'd24, "FAULT left without reset");
        bring_up;
        run_job(-1, -1, 1'b0);                          // works again after reset + reload
        $display("C post / CCU faults, recovery ....... done, errors so far: %0d", errors);

        // ================= D: TEST_SCAN in the middle of a job =================
        clear_counts; exp_fault = 1'b0;
        input_bank_ready = 1'b1; out_can_start = 1'b1;
        @(negedge CLK);
        start_fire = 1'b1; @(negedge CLK); start_fire = 1'b0; input_bank_ready = 1'b0; out_can_start = 1'b0;
        wait_state(8'd7, 5000);                         // P_REQ
        sb_en = 1'b0;
        TEST_SCAN = 1'b1; #1;
        chk(ci_req_valid === 1'b0 && ci_rsp_ready === 1'b0 && mac_en === 1'b0 && format_en === 1'b0 &&
            start_ready === 1'b0 && host_x_ready === 1'b0 && wait_tick === 1'b0, "outputs not masked by TEST_SCAN");
        repeat (10) @(negedge CLK);
        chk(state_code === 8'd7, "state moved in TEST_SCAN");
        TEST_SCAN = 1'b0;
        do_reset;                                       // rule: reset after scan mode
        sb_en = 1'b1;
        $display("D TEST_SCAN ......................... done, errors so far: %0d", errors);

        // ================= E2 (SECURE): ciphertext, AUTH, ZEROIZE =================
        if (SECURE != 0) begin
            do_reset;
            repeat (3) @(negedge CLK);
            key_valid = 1'b1; wait_state(8'd0, 5);
            asc_ct_ready = 1'b1; asc_done = 1'b0; tag_ok = 1'b0;
            clear_counts; c0 = txn_all;
            // a ciphertext word: accepted without any CI request
            asc_ct_ready = 1'b0; host_w_addr = 8'd0; host_w_valid = 1'b1; #1;
            chk(host_w_ready === 1'b0, "LOAD_W ready while ASCON is not");
            asc_ct_ready = 1'b1; #1;
            chk(host_w_ready === 1'b1 && asc_ct_valid === 1'b1 && asc_start === 1'b1 && asc_ct_last === 1'b0 &&
                ci_req_valid === 1'b0, "first ciphertext word");
            @(negedge CLK); host_w_valid = 1'b0; #1;
            chk(state_code === 8'd0 && txn_all == c0 && n_ct_step == 1 && n_restart == 1 && nt_lock === 1'b1,
                "ciphertext word: no memory request, ct_step, restart, NONCE / TAG locked");
            host_w_addr = 8'd2; host_w_valid = 1'b1; #1;
            chk(host_w_error === 1'b1 && asc_ct_valid === 1'b0, "ciphertext word out of order");
            host_w_valid = 1'b0;
            @(negedge CLK);
            // a full batch with a good tag (load_all_weights restarts at address 0)
            clear_counts;
            load_all_weights(1'b1);
            chk(n_asc_start == 1 && n_asc_last == 1 && n_ct_step == 32 && n_asc_acc == 32 && n_w_step == 32,
                "one batch: 1 asc_start, 1 asc_ct_last, 32 words in, 32 words written");
            chk(weights_ready === 1'b1 && nt_lock === 1'b0 && auth_error === 1'b0, "after a good tag");
            run_job(-1, -1, 1'b0);
            // a new LOAD_W makes the weights unusable at once
            asc_done = 1'b0; tag_ok = 1'b0;
            load_w(8'd0, acc);
            chk(acc === 1'b1 && weights_ready === 1'b0 && nt_lock === 1'b1, "a new batch cancels the old authentication");
            input_bank_ready = 1'b1; out_can_start = 1'b1; #1;
            chk(start_ready === 1'b0, "START during a weight batch");
            input_bank_ready = 1'b0; out_can_start = 1'b0;
            // a bad tag: ZEROIZE, then FAULT with auth_error
            clear_counts;
            load_all_weights(1'b0);
            wait_state(8'd24, 2000);
            chk(n_zero_wr == 32, "32 zero writes in ZEROIZE");
            chk(auth_error === 1'b1 && n_err_ev == 1 && weights_ready === 1'b0, "after a bad tag");
            chk(zeroize === 1'b0, "zeroize still on in FAULT");
            // an error on a decrypted-word write: FAULT, no w_load_step
            do_reset;
            repeat (3) @(negedge CLK);
            key_valid = 1'b1; wait_state(8'd0, 5);
            asc_ct_ready = 1'b1; asc_done = 1'b0; tag_ok = 1'b0;
            for (i = 0; i < 8; i = i + 1) begin load_w(i[7:0], acc); chk(acc === 1'b1, "ciphertext word"); end
            clear_counts;
            inj_all = txn_all;
            asc_ct_ready = 1'b0; asc_w_valid = 1'b1;
            wait_state(8'd24, 200);
            asc_w_valid = 1'b0; inj_all = -1;
            chk(n_w_step == 0 && n_err_ev == 1 && n_asc_acc == 1, "failed decrypted-word write");
            // an error response in the middle of ZEROIZE also ends in FAULT
            do_reset;
            repeat (3) @(negedge CLK);
            key_valid = 1'b1; wait_state(8'd0, 5);
            asc_ct_ready = 1'b1; asc_done = 1'b0; tag_ok = 1'b0;
            clear_counts;
            inj_all = txn_all + 32 + 10;                // the 11th zero write
            load_all_weights(1'b0);
            wait_state(8'd24, 2000);
            chk(n_zero_wr == 11 && n_err_ev == 1, "error during ZEROIZE");
            inj_all = -1;
            $display("E security states ................... done, errors so far: %0d", errors);

            // ================= F (SECURE): enrollment =================
            // normal mode: RD_PUF is refused, enroll_mode = 0
            ecc_fail = 1'b0; key_valid = 1'b0;
            do_reset;
            chk(enroll_mode === 1'b0 && n_puf > 0, "normal mode after reset with TEST_SCAN = 0");
            repeat (3) @(negedge CLK); key_valid = 1'b1; wait_state(8'd0, 5);
            host_p_valid = 1'b1; host_p_row = 5'd4; puf_raw_ready = 1'b1; #1;
            chk(host_p_error === 1'b1 && host_p_ready === 1'b0 && puf_raw_req === 1'b0, "RD_PUF in normal mode");
            @(negedge CLK); host_p_valid = 1'b0;
            // TEST_SCAN pulsed high only AFTER reset: not a strap, mode stays normal
            TEST_SCAN = 1'b1; repeat (3) @(negedge CLK); TEST_SCAN = 1'b0; #1;
            chk(enroll_mode === 1'b0, "TEST_SCAN after reset changed the mode");
            // enrollment: the TEST_SCAN strap, held high through the reset pulse
            key_valid = 1'b0; c0 = n_puf;
            start_fire = 1'b0; host_w_valid = 1'b0; host_x_valid = 1'b0; host_p_valid = 1'b0;
            TEST_SCAN = 1'b1;
            RST_N = 1'b0;
            repeat (3) @(negedge CLK);
            RST_N = 1'b1;
            repeat (4) @(negedge CLK);                  // TEST_SCAN still high: everything held
            #1;
            chk(enroll_mode === 1'b1 && state_code === 8'd25 && n_puf == c0 && puf_raw_req === 1'b0,
                "strap: mode set, state held in PUF_EVAL while TEST_SCAN is still high");
            TEST_SCAN = 1'b0;                           // host drops TEST_SCAN and uses the serial port
            @(negedge CLK); #1;
            chk(enroll_mode === 1'b1 && state_code === 8'd30 && n_puf == c0, "ENROLL state, no puf_start");
            chk(service_busy === 1'b0 && job_active === 1'b0 && start_ready === 1'b0, "ENROLL: CSR writable, no job, no START");
            host_w_valid = 1'b1; host_w_addr = 8'd0; host_x_valid = 1'b1; asc_ct_ready = 1'b1; #1;
            chk(host_w_ready === 1'b0 && host_x_ready === 1'b0 && in_write_valid === 1'b0 &&
                host_out_ready === 1'b0, "load / read-out accepted in ENROLL");
            host_w_valid = 1'b0; host_x_valid = 1'b0;
            // raw reads: ready only when puf_ctrl is ready; one pulse per accepted command
            clear_counts; n_raw = 0; c0 = txn_all;
            for (i = 0; i < 64; i = i + 1) begin
                puf_raw_ready = (i % 3 != 2);
                host_p_valid = 1'b1; host_p_row = i[4:0]; #1;
                chk(host_p_error === 1'b0 && host_p_ready === puf_raw_ready, "RD_PUF ready in ENROLL");
                chk(puf_raw_req === puf_raw_ready && puf_raw_row === i[4:0], "puf_raw_req / row");
                @(negedge CLK);
                host_p_valid = 1'b0; puf_raw_ready = 1'b0;
                repeat (2) @(negedge CLK);              // no request without a command
            end
            chk(n_raw == 43 && txn_all == c0 && state_code === 8'd30, "raw requests counted, no CI request, still ENROLL");
            // TEST_SCAN masks it, and raising / dropping it again does not change the mode
            TEST_SCAN = 1'b1; host_p_valid = 1'b1; puf_raw_ready = 1'b1; #1;
            chk(puf_raw_req === 1'b0 && host_p_ready === 1'b0, "RD_PUF in TEST_SCAN");
            repeat (2) @(negedge CLK);
            TEST_SCAN = 1'b0; host_p_valid = 1'b0; #1;
            chk(enroll_mode === 1'b1 && state_code === 8'd30, "mode / state changed by TEST_SCAN after reset");
            // a 07 error (puf_ctrl reports ecc_fail) -> FAULT, RD_PUF refused
            ecc_fail = 1'b1;
            wait_state(8'd24, 5);
            chk(n_err_ev == 1 && enroll_mode === 1'b1, "FAULT from ENROLL on ecc_fail");
            host_p_valid = 1'b1; #1;
            chk(host_p_error === 1'b1 && puf_raw_req === 1'b0, "RD_PUF in FAULT");
            host_p_valid = 1'b0; ecc_fail = 1'b0; puf_raw_ready = 1'b0;
            // the next reset with TEST_SCAN = 0 is a normal boot again
            do_reset;
            chk(enroll_mode === 1'b0 && state_code === 8'd26, "normal boot after enrollment");
            $display("F enrollment ........................ done, errors so far: %0d", errors);
        end

        repeat (3) @(negedge CLK);
        if (errors == 0)
            $display("PASS: tb_controller (SECURE = %0d), %0d CI transactions, %0d checks, 0 errors", SECURE, txn_all, checks);
        else
            $display("FAIL: tb_controller (SECURE = %0d), %0d errors in %0d checks", SECURE, errors, checks);
        $finish;
    end

endmodule

module tb_controller;
    tb_controller_core #(.SECURE(0)) T ();
endmodule

module tb_controller_sec;
    tb_controller_core #(.SECURE(1)) T ();
endmodule
