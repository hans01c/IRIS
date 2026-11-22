// ============================================================================
// tb_input_buffer.v -- self-checking testbench for input_buffer.v (block 05)
//
// Part 1, directed: load 32 bytes in order, lock, read every byte, release,
//   bank switch (the old bank still holds the old job), every kind of
//   rejected write (missing, duplicate, out of order, out of range, while
//   locked), restart with address 0, fault (invalidate_job), reset, TEST_SCAN.
// Part 2, random: random events every clock; all five outputs are compared
//   every clock with a small reference model written from the block 05
//   ownership table.
// Only top-level ports are used, so the file also runs on the netlist.
// Expected last line: "PASS: tb_input_buffer ...".
// ============================================================================
`timescale 1ns/1ps

module tb_input_buffer;

    parameter SEED     = 505;
    parameter N_RANDOM = 60000;

    reg        CLK, RST_N, TEST_SCAN;
    reg        in_write_valid;
    reg  [7:0] host_x_addr, host_x_data;
    wire       in_write_ready, in_write_error, input_bank_ready;
    reg        input_lock, input_release, invalidate_job;
    reg  [4:0] in_addr;
    reg        fmt_rd_en;
    wire [7:0] fmt_rdata;
    wire       fmt_rvalid;

    input_buffer DUT (
        .CLK              (CLK),
        .RST_N            (RST_N),
        .TEST_SCAN        (TEST_SCAN),
        .in_write_valid   (in_write_valid),
        .host_x_addr      (host_x_addr),
        .host_x_data      (host_x_data),
        .in_write_ready   (in_write_ready),
        .in_write_error   (in_write_error),
        .input_bank_ready (input_bank_ready),
        .input_lock       (input_lock),
        .input_release    (input_release),
        .invalidate_job   (invalidate_job),
        .in_addr          (in_addr),
        .fmt_rd_en        (fmt_rd_en),
        .fmt_rdata        (fmt_rdata),
        .fmt_rvalid       (fmt_rvalid)
    );

    initial CLK = 1'b0;
    always #5 CLK = ~CLK;

    integer seed, errors, checks, i, n, n_wr, n_rd;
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
    reg [7:0] m_bank0 [0:31];
    reg [7:0] m_bank1 [0:31];
    reg       m_known0 [0:31];          // byte has been written at least once
    reg       m_known1 [0:31];
    integer   m_count;
    reg       m_sel, m_locked;
    reg       mon_en;

    wire      m_normal  = RST_N & ~TEST_SCAN & ~invalidate_job;
    wire      m_addr_ok = (host_x_addr < 8'd32) &&
                          ((host_x_addr == 8'd0) || (m_count < 32 && host_x_addr == m_count));
    wire      m_ready   = m_normal & ~m_locked;
    wire      m_rvalid  = m_normal & m_locked & fmt_rd_en;
    wire      m_known   = m_sel ? m_known1[in_addr] : m_known0[in_addr];
    wire [7:0] m_rdata  = m_rvalid ? (m_sel ? m_bank1[in_addr] : m_bank0[in_addr]) : 8'd0;

    // compare just before every rising edge, then update the model
    always @(posedge CLK) begin
        if (mon_en) begin
            chk(in_write_ready   === m_ready,                         "in_write_ready");
            chk(in_write_error   === ~m_addr_ok,                      "in_write_error");
            chk(input_bank_ready === (m_normal & ~m_locked & (m_count == 32)), "input_bank_ready");
            chk(fmt_rvalid       === m_rvalid,                        "fmt_rvalid");
            if (!m_rvalid || m_known) begin
                chk(fmt_rdata === m_rdata, "fmt_rdata");
                if (m_rvalid) n_rd = n_rd + 1;
            end
        end
        if (!RST_N) begin
            m_count = 0; m_sel = 1'b0; m_locked = 1'b0;
        end else if (!TEST_SCAN) begin
            if (invalidate_job) begin
                m_count = 0; m_sel = 1'b0; m_locked = 1'b0;
            end else if (input_release) begin
                m_count = 0; m_sel = ~m_sel; m_locked = 1'b0;
            end else if (input_lock) begin
                m_locked = 1'b1;
            end else if (in_write_valid && m_ready && m_addr_ok) begin
                if (m_sel) begin m_bank1[host_x_addr[4:0]] = host_x_data; m_known1[host_x_addr[4:0]] = 1'b1; end
                else       begin m_bank0[host_x_addr[4:0]] = host_x_data; m_known0[host_x_addr[4:0]] = 1'b1; end
                m_count = (host_x_addr == 8'd0) ? 1 : m_count + 1;
                n_wr = n_wr + 1;
            end
        end
    end

    // ---------------- stimulus helpers (all change inputs at a falling edge) ----------------
    task idle_inputs;
        begin
            in_write_valid = 1'b0; input_lock = 1'b0; input_release = 1'b0; invalidate_job = 1'b0;
            fmt_rd_en = 1'b0;
        end
    endtask

    task wr;                    // one LOAD_X attempt; the answer is checked by the monitor
        input [7:0] a;
        input [7:0] d;
        begin
            in_write_valid = 1'b1; host_x_addr = a; host_x_data = d;
            @(negedge CLK);
            in_write_valid = 1'b0;
            #1;
        end
    endtask

    task pulse_lock;      begin input_lock     = 1'b1; @(negedge CLK); input_lock     = 1'b0; #1; end endtask
    task pulse_release;   begin input_release  = 1'b1; @(negedge CLK); input_release  = 1'b0; #1; end endtask
    task pulse_fault;     begin invalidate_job = 1'b1; @(negedge CLK); invalidate_job = 1'b0; #1; end endtask

    task load32;                // 32 legal writes, byte n = base + 3n
        input [7:0] base;
        integer     b;
        begin
            for (b = 0; b < 32; b = b + 1) wr(b[7:0], base + 3*b);
        end
    endtask

    task read32;                // read every byte of the locked bank and compare with base + 3n
        input [7:0] base;
        integer     b;
        begin
            for (b = 0; b < 32; b = b + 1) begin
                in_addr = b[4:0]; fmt_rd_en = 1'b1;
                #1;
                chk(fmt_rvalid === 1'b1 && fmt_rdata === ((base + 3*b) & 8'hFF), "directed read value");
                @(negedge CLK);
            end
            fmt_rd_en = 1'b0;
        end
    endtask

    initial begin
        #400000000;
        $display("FAIL watchdog: simulation did not finish");
        $finish;
    end

    integer op;
    initial begin
        seed = SEED; errors = 0; checks = 0; n_wr = 0; n_rd = 0; mon_en = 1'b0;
        for (i = 0; i < 32; i = i + 1) begin m_known0[i] = 1'b0; m_known1[i] = 1'b0; end
        m_count = 0; m_sel = 1'b0; m_locked = 1'b0;
        RST_N = 1'b0; TEST_SCAN = 1'b0; idle_inputs;
        host_x_addr = 8'd0; host_x_data = 8'd0; in_addr = 5'd0;
        repeat (3) @(negedge CLK);
        RST_N = 1'b1; mon_en = 1'b1;
        @(negedge CLK);
        chk(in_write_ready === 1'b1 && input_bank_ready === 1'b0 && fmt_rvalid === 1'b0, "state after reset");

        // ---------------- part 1: directed ----------------
        // rejected writes before anything is loaded
        wr(8'd1,  8'hEE);                       // must start at 0
        wr(8'd32, 8'hEE);                       // out of range
        wr(8'h80, 8'hEE);                       // out of range (bit 7; low 5 bits are 0)
        wr(8'h20, 8'hEE);
        // 31 bytes, then errors, then the last byte
        for (i = 0; i < 31; i = i + 1) wr(i[7:0], 8'h10 + 3*i);
        chk(input_bank_ready === 1'b0, "ready with 31 bytes");
        wr(8'd30, 8'hEE);                       // duplicate
        wr(8'd29, 8'hEE);                       // out of order
        wr(8'h3F, 8'hEE);                       // 63: out of range, low bits = 31
        wr(8'd31, 8'h10 + 3*31);
        chk(input_bank_ready === 1'b1, "not ready with 32 bytes");
        wr(8'd31, 8'hEE);                       // a 33rd byte
        wr(8'd5,  8'hEE);
        chk(input_bank_ready === 1'b1, "ready lost after rejected writes");
        // no read before the lock
        in_addr = 5'd3; fmt_rd_en = 1'b1; #1;
        chk(fmt_rvalid === 1'b0 && fmt_rdata === 8'd0, "read valid before lock");
        @(negedge CLK); fmt_rd_en = 1'b0;
        // START
        pulse_lock;
        chk(in_write_ready === 1'b0 && input_bank_ready === 1'b0, "outputs after lock");
        wr(8'd0, 8'hEE);                        // writes while locked: nothing may change
        wr(8'd7, 8'hEE);
        read32(8'h10);
        in_addr = 5'd9; fmt_rd_en = 1'b0; #1;
        chk(fmt_rvalid === 1'b0 && fmt_rdata === 8'd0, "data without fmt_rd_en");
        repeat (5) @(negedge CLK);              // stall: payload must stay
        read32(8'h10);
        // FINISH: release, bank 1 is now selected and empty
        pulse_release;
        chk(in_write_ready === 1'b1 && input_bank_ready === 1'b0, "outputs after release");
        load32(8'h77);
        chk(input_bank_ready === 1'b1, "second bank not ready");
        pulse_lock;
        read32(8'h77);
        pulse_release;
        // bank 0 is selected again and must still hold job 1 (lock without loading, then read)
        pulse_lock;
        read32(8'h10);
        pulse_release;
        pulse_lock;
        read32(8'h77);                          // and bank 1 still holds job 2
        pulse_release;
        // restart a batch with address 0
        for (i = 0; i < 10; i = i + 1) wr(i[7:0], 8'hC0 + i);
        wr(8'd0, 8'h55);
        wr(8'd1, 8'h56);
        wr(8'd10, 8'hEE);                       // 10 is no longer next
        wr(8'd2, 8'h57);
        // fault: back to bank 0, empty, unlocked
        load32(8'h31);
        pulse_lock;
        pulse_fault;
        chk(in_write_ready === 1'b1 && input_bank_ready === 1'b0 && fmt_rvalid === 1'b0, "outputs after fault");
        invalidate_job = 1'b1; #1;              // while the fault is held: nothing accepted
        chk(in_write_ready === 1'b0 && input_bank_ready === 1'b0, "ready during invalidate_job");
        wr(8'd0, 8'hEE);
        invalidate_job = 1'b0;
        // TEST_SCAN: writes disabled, state held
        load32(8'h44);
        TEST_SCAN = 1'b1; #1;
        chk(in_write_ready === 1'b0 && input_bank_ready === 1'b0, "ready in TEST_SCAN");
        wr(8'd0, 8'hEE);
        pulse_lock; pulse_release;
        TEST_SCAN = 1'b0; #1;
        chk(input_bank_ready === 1'b1, "state changed during TEST_SCAN");
        pulse_lock;
        read32(8'h44);
        // reset while locked
        RST_N = 1'b0; @(negedge CLK); RST_N = 1'b1; #1;
        chk(in_write_ready === 1'b1 && input_bank_ready === 1'b0 && fmt_rvalid === 1'b0, "state after second reset");
        $display("directed ........................... done, errors so far: %0d", errors);

        // ---------------- part 2: random against the model ----------------
        for (n = 0; n < N_RANDOM; n = n + 1) begin
            idle_inputs;
            op = {$random(seed)} % 100;
            in_addr   = $random(seed);
            fmt_rd_en = ({$random(seed)} % 3 != 0);
            host_x_data = $random(seed);
            if (op < 70) begin                              // write, mostly the next legal address
                in_write_valid = 1'b1;
                case ({$random(seed)} % 16)
                    0:       host_x_addr = 8'd0;
                    1:       host_x_addr = $random(seed);
                    2:       host_x_addr = m_count + 1;
                    3:       host_x_addr = m_count + 32;
                    default: host_x_addr = (m_count < 32) ? m_count : 8'd0;
                endcase
            end else if (op < 76) begin
                if (m_count == 32 || ({$random(seed)} % 8 == 0)) input_lock = 1'b1;
            end else if (op < 82) begin
                if (m_locked || ({$random(seed)} % 8 == 0)) input_release = 1'b1;
            end else if (op == 82) begin
                if ({$random(seed)} % 6 == 0) invalidate_job = 1'b1;
            end else if (op == 83) begin
                if ({$random(seed)} % 20 == 0) begin RST_N = 1'b0; end
            end else if (op == 84) begin
                if ({$random(seed)} % 4 == 0) TEST_SCAN = ~TEST_SCAN;
            end
            @(negedge CLK);
            RST_N = 1'b1;
        end
        idle_inputs; TEST_SCAN = 1'b0;
        @(negedge CLK);
        $display("random against the model ........... done, errors so far: %0d", errors);

        if (errors == 0)
            $display("PASS: tb_input_buffer, %0d accepted writes, %0d checked reads, %0d checks, 0 errors",
                     n_wr, n_rd, checks);
        else
            $display("FAIL: tb_input_buffer, %0d errors in %0d checks", errors, checks);
        $finish;
    end

endmodule
