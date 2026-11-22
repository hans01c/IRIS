// ============================================================================
// tb_formatter.v -- self-checking testbench for formatter.v (block 06)
//
// The testbench plays the input buffer (two 16-byte vectors A0, A1; a read is
// valid only when rd_ok = 1) and the controller / CI (format_en, row_accept).
// Part 1, directed: 16 rows in order with no stalls, guide example row 12 =
//   0xA235, no valid before the second capture, no capture on an invalid
//   read, a pause in the middle of a row (format_en low), CI backpressure of
//   many clocks with the row held, job_init / invalidate_job / reset / scan.
// Part 2, random: random stalls on the reads, on format_en and on the
//   acceptance, random job_init / invalidate / reset; every output is
//   compared every clock with a reference model of the three-state table,
//   and every accepted row is compared with {A1[k], A0[k]}.
// Only top-level ports are used. Expected last line: "PASS: tb_formatter ...".
// ============================================================================
`timescale 1ns/1ps

module tb_formatter;

    parameter SEED     = 606;
    parameter N_RANDOM = 60000;

    reg         CLK, RST_N, TEST_SCAN, job_init, invalidate_job, format_en, row_accept;
    wire [7:0]  fmt_rdata;
    wire        fmt_rvalid;
    wire        fmt_group, fmt_rd_en, fmt_row_valid;
    wire [15:0] fmt_row_data;

    formatter DUT (
        .CLK            (CLK),
        .RST_N          (RST_N),
        .TEST_SCAN      (TEST_SCAN),
        .job_init       (job_init),
        .invalidate_job (invalidate_job),
        .format_en      (format_en),
        .row_accept     (row_accept),
        .fmt_rdata      (fmt_rdata),
        .fmt_rvalid     (fmt_rvalid),
        .fmt_group      (fmt_group),
        .fmt_rd_en      (fmt_rd_en),
        .fmt_row_data   (fmt_row_data),
        .fmt_row_valid  (fmt_row_valid)
    );

    initial CLK = 1'b0;
    always #5 CLK = ~CLK;

    // ---------------- input-buffer side ----------------
    reg [7:0] a0 [0:15];
    reg [7:0] a1 [0:15];
    reg [3:0] k;                        // the AGU's row index
    reg       rd_ok;                    // 1 = the bank is locked and readable
    assign fmt_rvalid = rd_ok & fmt_rd_en;
    assign fmt_rdata  = fmt_rvalid ? (fmt_group ? a1[k] : a0[k]) : 8'd0;

    integer seed, errors, checks, i, n, n_rows;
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
    integer    m_st;                    // 0 READ_A0, 1 READ_A1, 2 ROW_HOLD
    reg [7:0]  m_a0, m_a1;
    reg        mon_en;
    wire       m_normal = RST_N & ~TEST_SCAN & ~invalidate_job & ~job_init;
    wire       m_rd_en  = m_normal & format_en & (m_st != 2);
    wire       m_valid  = m_normal & (m_st == 2);

    always @(posedge CLK) begin
        if (mon_en) begin
            chk(fmt_rd_en     === m_rd_en,                         "fmt_rd_en");
            chk(fmt_group     === (m_normal & (m_st == 1)),        "fmt_group");
            chk(fmt_row_valid === m_valid,                         "fmt_row_valid");
            chk(fmt_row_data  === (m_valid ? {m_a1, m_a0} : 16'd0), "fmt_row_data");
            if (fmt_row_valid === 1'b1 && row_accept === 1'b1) begin
                n_rows = n_rows + 1;
                chk(fmt_row_data === {a1[k], a0[k]}, "accepted row != {A1[k], A0[k]}");
            end
        end
        if (!RST_N) begin
            m_st = 0; m_a0 = 8'd0; m_a1 = 8'd0;
        end else if (!TEST_SCAN) begin
            if (invalidate_job || job_init) m_st = 0;
            else if (m_st == 0) begin if (m_rd_en && rd_ok) begin m_a0 = a0[k]; m_st = 1; end end
            else if (m_st == 1) begin if (m_rd_en && rd_ok) begin m_a1 = a1[k]; m_st = 2; end end
            else                begin if (row_accept) m_st = 0; end
        end
    end

    initial begin
        #400000000;
        $display("FAIL watchdog: simulation did not finish");
        $finish;
    end

    integer w;
    initial begin
        seed = SEED; errors = 0; checks = 0; n_rows = 0; mon_en = 1'b0; m_st = 0; m_a0 = 0; m_a1 = 0;
        RST_N = 1'b0; TEST_SCAN = 1'b0; job_init = 1'b0; invalidate_job = 1'b0;
        format_en = 1'b0; row_accept = 1'b0; rd_ok = 1'b1; k = 4'd0;
        for (i = 0; i < 16; i = i + 1) begin a0[i] = 8'h30 + i; a1[i] = 8'hA0 + i; end
        a0[12] = 8'h35; a1[12] = 8'hA2;                 // guide example: row 12 = 0xA235
        repeat (3) @(negedge CLK);
        RST_N = 1'b1; mon_en = 1'b1;
        @(negedge CLK);
        chk(fmt_row_valid === 1'b0 && fmt_rd_en === 1'b0, "state after reset");

        // ---------------- part 1: directed ----------------
        // 16 rows, no stalls: E1 capture A0, E2 capture A1, E3 accept
        job_init = 1'b1; @(negedge CLK); job_init = 1'b0;
        for (i = 0; i < 16; i = i + 1) begin
            k = i[3:0]; format_en = 1'b1; #1;
            chk(fmt_rd_en === 1'b1 && fmt_group === 1'b0 && fmt_row_valid === 1'b0, "E1 outputs");
            @(negedge CLK); #1;
            chk(fmt_rd_en === 1'b1 && fmt_group === 1'b1 && fmt_row_valid === 1'b0, "E2 outputs (valid too early?)");
            @(negedge CLK); #1;
            chk(fmt_rd_en === 1'b0 && fmt_row_valid === 1'b1 && fmt_row_data === {a1[i], a0[i]}, "row after two captures");
            if (i == 12) chk(fmt_row_data === 16'hA235, "guide example row 12");
            row_accept = 1'b1;
            @(negedge CLK);
            row_accept = 1'b0; format_en = 1'b0;        // DA_WAIT: no reads
            #1; chk(fmt_rd_en === 1'b0 && fmt_row_valid === 1'b0, "outputs in DA_WAIT");
            repeat (2) @(negedge CLK);
        end
        // invalid reads: nothing captured, nothing valid
        k = 4'd3; format_en = 1'b1; rd_ok = 1'b0;
        repeat (4) @(negedge CLK);
        #1; chk(fmt_row_valid === 1'b0 && fmt_group === 1'b0, "advanced on invalid reads");
        rd_ok = 1'b1; @(negedge CLK);                   // A0 captured
        format_en = 1'b0; repeat (3) @(negedge CLK);    // pause in the middle of the row
        #1; chk(fmt_row_valid === 1'b0 && fmt_rd_en === 1'b0, "pause in the middle of a row");
        format_en = 1'b1; @(negedge CLK);               // A1 captured
        for (w = 0; w < 12; w = w + 1) begin            // CI backpressure: row held, even if the bank data changes
            a0[3] = $random(seed); a1[3] = $random(seed);
            #1; chk(fmt_row_valid === 1'b1 && fmt_row_data === 16'hA333, "row not held during backpressure");
            @(negedge CLK);
        end
        a0[3] = 8'h33; a1[3] = 8'hA3;
        row_accept = 1'b1; @(negedge CLK); row_accept = 1'b0;
        // row_accept in a read state is ignored
        row_accept = 1'b1; rd_ok = 1'b0; repeat (2) @(negedge CLK); row_accept = 1'b0; rd_ok = 1'b1;
        // job_init, invalidate_job, reset and TEST_SCAN from ROW_HOLD
        repeat (2) @(negedge CLK);
        #1; chk(fmt_row_valid === 1'b1, "row not built");
        job_init = 1'b1; #1; chk(fmt_row_valid === 1'b0 && fmt_row_data === 16'd0, "valid during job_init");
        @(negedge CLK); job_init = 1'b0;
        repeat (2) @(negedge CLK);
        invalidate_job = 1'b1; #1; chk(fmt_row_valid === 1'b0 && fmt_rd_en === 1'b0, "valid during invalidate_job");
        @(negedge CLK); invalidate_job = 1'b0;
        repeat (2) @(negedge CLK);
        TEST_SCAN = 1'b1; #1; chk(fmt_row_valid === 1'b0 && fmt_rd_en === 1'b0, "valid in TEST_SCAN");
        row_accept = 1'b1; repeat (2) @(negedge CLK); row_accept = 1'b0;
        TEST_SCAN = 1'b0; #1; chk(fmt_row_valid === 1'b1, "state changed in TEST_SCAN");
        RST_N = 1'b0; @(negedge CLK); RST_N = 1'b1; #1;
        chk(fmt_row_valid === 1'b0, "valid after reset");
        format_en = 1'b0;
        $display("directed ........................... done, errors so far: %0d", errors);

        // ---------------- part 2: random against the model ----------------
        for (n = 0; n < N_RANDOM; n = n + 1) begin
            format_en  = ({$random(seed)} % 5 != 0);
            rd_ok      = ({$random(seed)} % 4 != 0);
            row_accept = ({$random(seed)} % 3 == 0);
            job_init       = ({$random(seed)} % 97 == 0);
            invalidate_job = ({$random(seed)} % 211 == 0);
            RST_N          = ({$random(seed)} % 499 != 0);
            if ({$random(seed)} % 301 == 0) TEST_SCAN = ~TEST_SCAN;
            if (m_st == 0 && ({$random(seed)} % 2 == 0)) begin     // new row index and new data between rows
                k = $random(seed);
                a0[k] = $random(seed);
                a1[k] = $random(seed);
            end
            @(negedge CLK);
        end
        job_init = 1'b0; invalidate_job = 1'b0; RST_N = 1'b1; TEST_SCAN = 1'b0;
        @(negedge CLK);
        $display("random against the model ........... done, errors so far: %0d", errors);

        if (errors == 0)
            $display("PASS: tb_formatter, %0d rows accepted, %0d checks, 0 errors", n_rows, checks);
        else
            $display("FAIL: tb_formatter, %0d errors in %0d checks", errors, checks);
        $finish;
    end

endmodule
