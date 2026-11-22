// ============================================================================
// tb_csr.v -- self-checking testbench for csr.v (block 02)
//
// The testbench plays serial_route (csr_valid ...) and the controller.
// Part 1, directed (block 02 task list):
//   all 24 map entries (incl. PUF_RAW) (reset value, write, read back, 5-bit SHIFT mask);
//   all 256 addresses: unlisted -> error; writes to 01..06 -> error and no
//   change; bias / shift per channel_sel; NONCE / TAG words and their bit
//   order; reads while busy; writes BUSY while busy; START rejected without
//   start_ready and nothing queued; START clears counters exactly once and
//   clears the flags; CLEAR_STATUS; hardware set wins over clear; reads never
//   clear; 8 commits = 128 MACs; counters only count inside the job and hold
//   after it; NONCE / TAG locked by nt_lock; STATUS bit positions; reset;
//   TEST_SCAN.
// Part 2, random: random requests and controller events every clock, every
//   output compared every clock with a reference model.
// Only top-level ports are used. Expected last line: "PASS: tb_csr ...".
// ============================================================================
`timescale 1ns/1ps

module tb_csr;

    parameter SEED     = 202;
    parameter N_RANDOM = 100000;

    reg          CLK, RST_N, TEST_SCAN;
    reg          csr_valid, csr_write;
    reg  [7:0]   csr_addr;
    reg  [31:0]  csr_wdata;
    wire         csr_ready, csr_error;
    wire [31:0]  csr_rdata;
    reg          job_active, service_busy, start_ready, input_ready, weights_ready, output_ready;
    reg          job_done, error_event, dot_commit, wait_tick, nt_lock, auth_error, key_valid, puf_error;
    reg  [7:0]   state_code;
    reg  [1:0]   channel_sel;
    reg          enroll_mode, puf_raw_req, puf_raw_valid;
    reg  [4:0]   puf_raw_row;
    reg  [15:0]  puf_raw_data;
    wire         start_fire, done_flag, error_flag;
    wire [31:0]  bias;
    wire [4:0]   shift;
    wire [127:0] asc_nonce, asc_tag_in;

    csr DUT (
        .CLK           (CLK),
        .RST_N         (RST_N),
        .TEST_SCAN     (TEST_SCAN),
        .csr_valid     (csr_valid),
        .csr_write     (csr_write),
        .csr_addr      (csr_addr),
        .csr_wdata     (csr_wdata),
        .csr_ready     (csr_ready),
        .csr_error     (csr_error),
        .csr_rdata     (csr_rdata),
        .job_active    (job_active),
        .service_busy  (service_busy),
        .start_ready   (start_ready),
        .input_ready   (input_ready),
        .weights_ready (weights_ready),
        .output_ready  (output_ready),
        .job_done      (job_done),
        .error_event   (error_event),
        .dot_commit    (dot_commit),
        .wait_tick     (wait_tick),
        .state_code    (state_code),
        .nt_lock       (nt_lock),
        .auth_error    (auth_error),
        .key_valid     (key_valid),
        .puf_error     (puf_error),
        .enroll_mode   (enroll_mode),
        .puf_raw_req   (puf_raw_req),
        .puf_raw_row   (puf_raw_row),
        .puf_raw_valid (puf_raw_valid),
        .puf_raw_data  (puf_raw_data),
        .channel_sel   (channel_sel),
        .start_fire    (start_fire),
        .done_flag     (done_flag),
        .error_flag    (error_flag),
        .bias          (bias),
        .shift         (shift),
        .asc_nonce     (asc_nonce),
        .asc_tag_in    (asc_tag_in)
    );

    initial CLK = 1'b0;
    always #5 CLK = ~CLK;

    `include "cim_regs.vh"

    integer seed, errors, checks, i, n, n_start, n_start_e;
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

    // ---------------- reference model ----------------
    reg [31:0] m_reg [0:255];           // only the RW words are used
    reg        m_done, m_err;
    reg [31:0] m_cyc, m_mac, m_stall;
    reg        mon_en;

    function m_listed;
        input [7:0] a;
        begin
            m_listed = (a <= 8'h07) || (a >= 8'h10 && a <= 8'h17) || (a >= 8'h20 && a <= 8'h27);
        end
    endfunction
    function m_rw;
        input [7:0] a;
        begin
            m_rw = (a >= 8'h10 && a <= 8'h17) || (a >= 8'h20 && a <= 8'h27);
        end
    endfunction

    wire        m_busy   = job_active | service_busy;
    wire        m_error  = !m_listed(csr_addr) || (csr_write && csr_addr >= 8'h01 && csr_addr <= 8'h07) ||
                           (csr_write && csr_addr == 8'h00 && csr_wdata[0] && enroll_mode);
    wire        m_ready  = !csr_write ||
                           (!m_busy && !(csr_addr == 8'h00 && csr_wdata[0] && !start_ready)
                                    && !(csr_addr >= 8'h20 && csr_addr <= 8'h27 && nt_lock));
    wire        m_fire   = csr_valid && m_ready && !m_error && RST_N && !TEST_SCAN;
    wire        m_start  = m_fire && csr_write && csr_addr == 8'h00 && csr_wdata[0];
    wire        m_clear  = m_start || (m_fire && csr_write && csr_addr == 8'h00 && csr_wdata[1]);
    reg  [15:0] m_raw;
    reg  [4:0]  m_rrow;
    reg         m_rvalid;
    wire [31:0] m_status = {11'd0, enroll_mode, m_rvalid, puf_error, auth_error, key_valid, state_code, service_busy, job_active,
                            output_ready, weights_ready, input_ready, m_err, m_done, m_busy};
    wire [31:0] m_rdata  = (csr_addr == 8'h01) ? m_status :
                           (csr_addr == 8'h02) ? 32'h0020_0808 :
                           (csr_addr == 8'h03) ? m_cyc :
                           (csr_addr == 8'h04) ? m_mac :
                           (csr_addr == 8'h05) ? m_stall :
                           (csr_addr == 8'h06) ? 32'h0804_0210 :
                           (csr_addr == 8'h07) ? {11'd0, m_rrow, m_raw} :
                           m_rw(csr_addr)      ? m_reg[csr_addr] : 32'd0;

    always @(posedge CLK) begin
        if (mon_en) begin
            chk(csr_ready  === m_ready,  "csr_ready");
            chk(csr_error  === m_error,  "csr_error");
            chk(csr_rdata  === m_rdata,  "csr_rdata");
            chk(start_fire === m_start,  "start_fire");
            chk(done_flag  === m_done,   "done_flag");
            chk(error_flag === m_err,    "error_flag");
            chk(bias  === m_reg[8'h10 + 2*channel_sel],      "bias");
            chk(shift === m_reg[8'h11 + 2*channel_sel][4:0], "shift");
            chk(asc_nonce  === {m_reg[8'h20], m_reg[8'h21], m_reg[8'h22], m_reg[8'h23]}, "asc_nonce");
            chk(asc_tag_in === {m_reg[8'h24], m_reg[8'h25], m_reg[8'h26], m_reg[8'h27]}, "asc_tag_in");
            if (start_fire === 1'b1) n_start = n_start + 1;
        end
        if (!RST_N) begin
            for (i = 8'h10; i <= 8'h27; i = i + 1) m_reg[i] = 32'd0;
            m_done = 1'b0; m_err = 1'b0; m_cyc = 0; m_mac = 0; m_stall = 0;
            m_raw = 16'd0; m_rrow = 5'd0; m_rvalid = 1'b0;
        end else if (!TEST_SCAN) begin
            if (puf_raw_req)        begin m_rrow = puf_raw_row; m_raw = 16'd0; m_rvalid = 1'b0; end
            else if (puf_raw_valid) begin m_raw = puf_raw_data; m_rvalid = 1'b1; end
            m_done = job_done    | (m_done & ~m_clear);
            m_err  = error_event | (m_err  & ~m_clear);
            if (m_start) begin
                m_cyc = 0; m_mac = 0; m_stall = 0;
            end else if (job_active) begin
                m_cyc = m_cyc + 1;
                if (dot_commit) m_mac   = m_mac + 16;
                if (wait_tick)  m_stall = m_stall + 1;
            end
            if (m_fire && csr_write && m_rw(csr_addr))
                m_reg[csr_addr] = (csr_addr < 8'h20 && csr_addr[0]) ? {27'd0, csr_wdata[4:0]} : csr_wdata;
        end
    end

    // ---------------- host tasks ----------------
    task ctl_idle;
        begin
            job_done = 1'b0; error_event = 1'b0; dot_commit = 1'b0; wait_tick = 1'b0;
        end
    endtask

    task wr;                    // one write attempt; expected answer given by the caller
        input [7:0]  a;
        input [31:0] d;
        input        exp_ready;
        input        exp_error;
        begin
            csr_valid = 1'b1; csr_write = 1'b1; csr_addr = a; csr_wdata = d;
            #1;
            chk(csr_ready === exp_ready && csr_error === exp_error, "write: ready / error");
            @(negedge CLK);
            csr_valid = 1'b0; csr_write = 1'b0;
        end
    endtask

    task rd;                    // one read; value compared with exp
        input [7:0]  a;
        input [31:0] exp;
        begin
            csr_valid = 1'b1; csr_write = 1'b0; csr_addr = a; csr_wdata = 32'hFFFF_FFFF;
            #1;
            chk(csr_ready === 1'b1, "read not ready");
            chk(csr_rdata === exp, "read value");
            if (csr_rdata !== exp && errors <= 10)
                $display("      addr %h: got %h, expected %h", a, csr_rdata, exp);
            @(negedge CLK);
            csr_valid = 1'b0;
        end
    endtask

    initial begin
        #900000000;
        $display("FAIL watchdog: simulation did not finish");
        $finish;
    end

    integer   a, r;
    reg [7:0] ra;
    initial begin
        seed = SEED; errors = 0; checks = 0; n_start = 0; mon_en = 1'b0;
        RST_N = 1'b0; TEST_SCAN = 1'b0;
        csr_valid = 1'b0; csr_write = 1'b0; csr_addr = 8'd0; csr_wdata = 32'd0;
        job_active = 1'b0; service_busy = 1'b0; start_ready = 1'b0;
        input_ready = 1'b0; weights_ready = 1'b0; output_ready = 1'b0;
        nt_lock = 1'b0; auth_error = 1'b0; key_valid = 1'b0; puf_error = 1'b0; state_code = 8'd0; channel_sel = 2'd0;
        enroll_mode = 1'b0; puf_raw_req = 1'b0; puf_raw_valid = 1'b0; puf_raw_row = 5'd0; puf_raw_data = 16'd0;
        ctl_idle;
        repeat (3) @(negedge CLK);
        RST_N = 1'b1; mon_en = 1'b1;
        @(negedge CLK);

        // ---------------- part 1: directed ----------------
        // reset values of all 23 entries
        rd(REG_CONTROL, 32'd0);  rd(REG_STATUS, 32'd0);  rd(REG_FORMAT, FORMAT_VALUE);
        rd(REG_CYCLE, 32'd0);    rd(REG_MAC, 32'd0);     rd(REG_STALL, 32'd0);  rd(REG_SHAPE, SHAPE_VALUE);
        rd(REG_PUF_RAW, 32'd0);
        for (a = 8'h10; a <= 8'h17; a = a + 1) rd(a[7:0], 32'd0);
        for (a = 8'h20; a <= 8'h27; a = a + 1) rd(a[7:0], 32'd0);
        // write and read back every RW entry
        for (a = 0; a < 4; a = a + 1) begin
            wr(REG_BIAS0  + 2*a, 32'hB1A5_0000 + a, 1'b1, 1'b0);
            wr(REG_SHIFT0 + 2*a, 32'hFFFF_FFE0 + 7*a + 3, 1'b1, 1'b0);     // upper bits must be dropped
            wr(REG_NONCE0 + a,   32'h1000_0001 * (a + 1), 1'b1, 1'b0);
            wr(REG_TAG0   + a,   32'hA000_000A + (a << 8), 1'b1, 1'b0);
        end
        for (a = 0; a < 4; a = a + 1) begin
            rd(REG_BIAS0  + 2*a, 32'hB1A5_0000 + a);
            rd(REG_SHIFT0 + 2*a, (7*a + 3) & 5'h1F);
            rd(REG_NONCE0 + a,   32'h1000_0001 * (a + 1));
            rd(REG_TAG0   + a,   32'hA000_000A + (a << 8));
            channel_sel = a[1:0]; #1;
            chk(bias === (32'hB1A5_0000 + a) && shift === ((7*a + 3) & 5'h1F), "bias / shift of channel_sel");
        end
        chk(asc_nonce  === 128'h10000001_20000002_30000003_40000004, "NONCE0 must be bits 127:96");
        chk(asc_tag_in === 128'hA000000A_A000010A_A000020A_A000030A, "TAG0 must be bits 127:96");
        // all 256 addresses: listed or error; writes to read-only words change nothing
        for (a = 0; a < 256; a = a + 1) begin
            csr_valid = 1'b0; csr_write = 1'b0; csr_addr = a[7:0]; #1;
            chk(csr_error === !m_listed(a[7:0]), "listed / unlisted address");
            if (!m_listed(a[7:0])) chk(csr_rdata === 32'd0, "unlisted address must read 0");
            @(negedge CLK);
        end
        for (a = 1; a <= 7; a = a + 1) wr(a[7:0], 32'hFFFF_FFFF, 1'b1, 1'b1);
        wr(8'h08, 32'hFFFF_FFFF, 1'b1, 1'b1);
        wr(8'h18, 32'hFFFF_FFFF, 1'b1, 1'b1);
        wr(8'h28, 32'hFFFF_FFFF, 1'b1, 1'b1);
        rd(REG_FORMAT, FORMAT_VALUE); rd(REG_SHAPE, SHAPE_VALUE); rd(REG_CYCLE, 32'd0); rd(REG_STATUS, 32'd0);
        $display("register map ....................... done, errors so far: %0d", errors);

        // START without start_ready: BUSY, nothing queued
        wr(REG_CONTROL, CTRL_START, 1'b0, 1'b0);
        start_ready = 1'b1; repeat (3) @(negedge CLK);
        chk(n_start == 0, "a rejected START was queued");
        // START accepted: exactly one pulse
        wr(REG_CONTROL, CTRL_START, 1'b1, 1'b0);
        chk(n_start == 1, "START pulse count");
        start_ready = 1'b0;
        // a job: 100 clocks, 8 commits, 13 waits; writes are BUSY, reads work
        job_active = 1'b1; state_code = 8'd8;
        for (i = 0; i < 100; i = i + 1) begin
            dot_commit = (i % 12 == 5);                 // 8 commits (i = 5, 17, ..., 89)
            wait_tick  = (i % 8 == 1);                  // 13 wait clocks
            if (i == 50) begin
                wr(REG_BIAS0, 32'hDEAD_DEAD, 1'b0, 1'b0);       // BUSY while busy
            end else if (i == 60) begin
                rd(REG_STATUS, 32'h0000_0841);                  // state 8, JOB_ACTIVE, BUSY
            end else if (i == 61) begin
                wr(REG_CONTROL, CTRL_CLEAR, 1'b0, 1'b0);        // also BUSY
            end else begin
                @(negedge CLK);
            end
        end
        ctl_idle;
        job_done = 1'b1; @(negedge CLK); job_done = 1'b0;       // FINISH: the last counted clock
        job_active = 1'b0; state_code = 8'd0;
        repeat (5) @(negedge CLK);                              // counters must hold after the job
        dot_commit = 1'b1; wait_tick = 1'b1; repeat (3) @(negedge CLK); ctl_idle;   // ignored outside a job
        rd(REG_CYCLE, 32'd101); rd(REG_MAC, 32'd128); rd(REG_STALL, 32'd13);
        rd(REG_STATUS, 32'h0000_0002);                          // DONE; reading does not clear
        rd(REG_STATUS, 32'h0000_0002);
        rd(REG_BIAS0, 32'hB1A5_0000);                           // the BUSY write changed nothing
        chk(done_flag === 1'b1 && error_flag === 1'b0, "flags after the job");
        // CLEAR_STATUS
        wr(REG_CONTROL, CTRL_CLEAR, 1'b1, 1'b0);
        rd(REG_STATUS, 32'h0000_0000);
        rd(REG_CYCLE, 32'd101);                                 // counters are not cleared by CLEAR_STATUS
        // error flag, then hardware set on the same edge as a clear: set wins
        error_event = 1'b1; @(negedge CLK); error_event = 1'b0;
        rd(REG_STATUS, 32'h0000_0004);
        job_done = 1'b1; error_event = 1'b1;
        wr(REG_CONTROL, CTRL_CLEAR, 1'b1, 1'b0);
        ctl_idle;
        rd(REG_STATUS, 32'h0000_0006);
        // START + CLEAR in one write: one START, flags and counters cleared
        start_ready = 1'b1;
        wr(REG_CONTROL, CTRL_START | CTRL_CLEAR, 1'b1, 1'b0);
        start_ready = 1'b0;
        chk(n_start == 2, "START + CLEAR: pulse count");
        rd(REG_STATUS, 32'd0); rd(REG_CYCLE, 32'd0); rd(REG_MAC, 32'd0); rd(REG_STALL, 32'd0);
        // writing 0 to CONTROL does nothing; CONTROL reads 0
        wr(REG_CONTROL, 32'd0, 1'b1, 1'b0);
        rd(REG_CONTROL, 32'd0);
        // weight write service: writes BUSY, STATUS shows it
        service_busy = 1'b1; state_code = 8'd1;
        wr(REG_SHIFT0, 32'd9, 1'b0, 1'b0);
        rd(REG_STATUS, 32'h0000_0181);
        service_busy = 1'b0; state_code = 8'd0;
        // NONCE / TAG lock
        nt_lock = 1'b1;
        wr(REG_NONCE0 + 2, 32'h7777_7777, 1'b0, 1'b0);
        wr(REG_TAG0 + 1,   32'h7777_7777, 1'b0, 1'b0);
        wr(REG_BIAS0 + 2,  32'h0000_0100, 1'b1, 1'b0);          // bias is not locked by a weight load
        nt_lock = 1'b0;
        rd(REG_NONCE0 + 2, 32'h3000_0003); rd(REG_TAG0 + 1, 32'hA000_010A); rd(REG_BIAS0 + 2, 32'h0000_0100);
        // STATUS bit positions, one at a time
        input_ready = 1'b1;   rd(REG_STATUS, 32'h0000_0008); input_ready = 1'b0;
        weights_ready = 1'b1; rd(REG_STATUS, 32'h0000_0010); weights_ready = 1'b0;
        output_ready = 1'b1;  rd(REG_STATUS, 32'h0000_0020); output_ready = 1'b0;
        state_code = 8'hA5;   rd(REG_STATUS, 32'h0000_A500); state_code = 8'd0;
        key_valid = 1'b1;     rd(REG_STATUS, 32'h0001_0000); key_valid = 1'b0;
        auth_error = 1'b1;    rd(REG_STATUS, 32'h0002_0000); auth_error = 1'b0;
        puf_error = 1'b1;     rd(REG_STATUS, 32'h0004_0000); puf_error = 1'b0;
        n_start_e = n_start;
        enroll_mode = 1'b1;   rd(REG_STATUS, 32'h0010_0000);
        start_ready = 1'b1;
        wr(REG_CONTROL, CTRL_START, 1'b1, 1'b1);         // START in enrollment mode: ERROR
        wr(REG_CONTROL, CTRL_START | CTRL_CLEAR, 1'b1, 1'b1);
        wr(REG_CONTROL, CTRL_CLEAR, 1'b1, 1'b0);         // CLEAR_STATUS is fine
        wr(REG_BIAS0 + 2, 32'h0000_0123, 1'b1, 1'b0);    // other writes are fine
        rd(REG_BIAS0 + 2, 32'h0000_0123);
        start_ready = 1'b0;
        chk(n_start == n_start_e, "START pulse in enrollment mode");
        // PUF_RAW: request clears, response fills, PUF_RAW_VALID follows, reads do not clear
        puf_raw_row = 5'd17; puf_raw_req = 1'b1; @(negedge CLK); puf_raw_req = 1'b0;
        rd(REG_PUF_RAW, 32'h0011_0000); rd(REG_STATUS, 32'h0010_0000);
        puf_raw_row = 5'd3;                             // the row latched at the request must stay
        puf_raw_data = 16'hBEEF; puf_raw_valid = 1'b1; @(negedge CLK); puf_raw_valid = 1'b0;
        rd(REG_PUF_RAW, 32'h0011_BEEF); rd(REG_STATUS, 32'h0018_0000); rd(REG_PUF_RAW, 32'h0011_BEEF);
        wr(REG_PUF_RAW, 32'd0, 1'b1, 1'b1);             // read-only
        puf_raw_row = 5'd31; puf_raw_req = 1'b1; @(negedge CLK); puf_raw_req = 1'b0;
        rd(REG_PUF_RAW, 32'h001F_0000); rd(REG_STATUS, 32'h0010_0000);
        enroll_mode = 1'b0;
        // TEST_SCAN: no write, no START, no counting, flags held
        TEST_SCAN = 1'b1; start_ready = 1'b1;
        csr_valid = 1'b1; csr_write = 1'b1; csr_addr = REG_BIAS0; csr_wdata = 32'h5555_5555; @(negedge CLK);
        csr_addr = REG_CONTROL; csr_wdata = CTRL_START; @(negedge CLK);
        csr_valid = 1'b0; csr_write = 1'b0;
        job_active = 1'b1; job_done = 1'b1; error_event = 1'b1; repeat (3) @(negedge CLK);
        job_active = 1'b0; ctl_idle; start_ready = 1'b0;
        TEST_SCAN = 1'b0;
        chk(n_start == 2, "START in TEST_SCAN");
        rd(REG_BIAS0, 32'hB1A5_0000); rd(REG_CYCLE, 32'd0); rd(REG_STATUS, 32'd0);
        // reset clears settings, flags and counters
        job_done = 1'b1; @(negedge CLK); ctl_idle;
        RST_N = 1'b0; @(negedge CLK); RST_N = 1'b1;
        rd(REG_BIAS0, 32'd0); rd(REG_SHIFT0 + 6, 32'd0); rd(REG_NONCE0, 32'd0); rd(REG_TAG0 + 3, 32'd0);
        rd(REG_STATUS, 32'd0);
        $display("directed behaviour ................. done, errors so far: %0d", errors);

        // ---------------- part 2: random against the model ----------------
        for (n = 0; n < N_RANDOM; n = n + 1) begin
            csr_valid = ({$random(seed)} % 3 != 0);
            csr_write = $random(seed);
            r = {$random(seed)} % 20;
            if (r < 4)       ra = 8'h00;
            else if (r < 7)  ra = 8'h01 + ({$random(seed)} % 6);
            else if (r < 12) ra = 8'h10 + ({$random(seed)} % 8);
            else if (r < 17) ra = 8'h20 + ({$random(seed)} % 8);
            else             ra = $random(seed);
            csr_addr  = ra;
            csr_wdata = ({$random(seed)} % 4 == 0) ? ({$random(seed)} % 4) : $random(seed);
            if ({$random(seed)} % 40 == 0)  job_active   = ~job_active;
            if ({$random(seed)} % 60 == 0)  service_busy = ~service_busy;
            if ({$random(seed)} % 5 == 0)   start_ready  = ~start_ready;
            if ({$random(seed)} % 50 == 0)  nt_lock      = ~nt_lock;
            job_done    = ({$random(seed)} % 30 == 0);
            error_event = ({$random(seed)} % 45 == 0);
            dot_commit  = ({$random(seed)} % 4 == 0);
            wait_tick   = ({$random(seed)} % 3 == 0);
            input_ready = $random(seed); weights_ready = $random(seed); output_ready = $random(seed);
            auth_error  = $random(seed); key_valid = $random(seed); puf_error = $random(seed);
            enroll_mode = $random(seed); puf_raw_row = $random(seed); puf_raw_data = $random(seed);
            puf_raw_req = ({$random(seed)} % 9 == 0); puf_raw_valid = ({$random(seed)} % 7 == 0);
            state_code  = $random(seed); channel_sel = $random(seed);
            RST_N       = ({$random(seed)} % 5000 != 0);
            if ({$random(seed)} % 900 == 0) TEST_SCAN = ~TEST_SCAN;
            @(negedge CLK);
        end
        csr_valid = 1'b0; RST_N = 1'b1; TEST_SCAN = 1'b0; ctl_idle;
        @(negedge CLK);
        $display("random against the model ........... done, errors so far: %0d", errors);

        if (errors == 0)
            $display("PASS: tb_csr, %0d START pulses, %0d checks, 0 errors", n_start, checks);
        else
            $display("FAIL: tb_csr, %0d errors in %0d checks", errors, checks);
        $finish;
    end

endmodule
