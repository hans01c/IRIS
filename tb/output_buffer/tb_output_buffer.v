// ============================================================================
// tb_output_buffer.v -- self-checking testbench for output_buffer.v (block 14)
//
// Two instances run side by side on the same stimulus: REQUIRE_CONSUME = 1
// (the default: the next START waits until all 8 bytes were read) and
// REQUIRE_CONSUME = 0 (pure ping-pong).
// Part 1, directed (block 14 task list):
//   * nothing readable and out_valid = 0 before the first publish
//   * no partial publication: with 0..7 bytes stored out_publish_ready = 0 and
//     the host still sees the previous job
//   * a slot is written once; a second write to it is refused (out_wready = 0)
//   * publish switches all 8 bytes in one clock
//   * out_can_start: 0 while a job fills the bank; with REQUIRE_CONSUME = 1 it
//     returns only after all 8 bytes were read (any order, repeats allowed)
//   * job 2 goes to the other bank while job 1 stays readable; job 3 reuses
//     the first bank
//   * fault (out_invalidate): the unfinished job is dropped, the published
//     one stays; reset; TEST_SCAN
// Part 2, random: random events every clock, all outputs of both instances
//   compared every clock with a reference model.
// Only top-level ports are used. Expected last line: "PASS: tb_output_buffer".
// ============================================================================
`timescale 1ns/1ps

module tb_output_buffer;

    parameter SEED     = 1414;
    parameter N_RANDOM = 100000;

    reg        CLK, RST_N, TEST_SCAN;
    reg  [2:0] out_addr;
    reg  [7:0] out_wdata;
    reg        out_we, out_begin_job, out_publish_valid, out_invalidate, out_rd_fire;
    wire       out_wready, out_can_start, out_publish_ready, out_valid;
    wire [7:0] out_rdata;
    wire       b_wready, b_can_start, b_publish_ready, b_valid;
    wire [7:0] b_rdata;

`ifdef POST_SYNTH
    output_buffer DUT (                 // netlist: no parameters (default REQUIRE_CONSUME = 1)
`else
    output_buffer #(.REQUIRE_CONSUME(1)) DUT (
`endif
        .CLK               (CLK),
        .RST_N             (RST_N),
        .TEST_SCAN         (TEST_SCAN),
        .out_addr          (out_addr),
        .out_wdata         (out_wdata),
        .out_we            (out_we),
        .out_wready        (out_wready),
        .out_begin_job     (out_begin_job),
        .out_publish_valid (out_publish_valid),
        .out_invalidate    (out_invalidate),
        .out_can_start     (out_can_start),
        .out_publish_ready (out_publish_ready),
        .out_valid         (out_valid),
        .out_rd_fire       (out_rd_fire),
        .out_rdata         (out_rdata)
    );

`ifdef POST_SYNTH
    // the netlist exists only for the default setting: compare against the model only
    assign b_wready = out_wready; assign b_publish_ready = out_publish_ready; assign b_valid = out_valid;
    assign b_rdata = out_rdata;   assign b_can_start = 1'b0;
`else
    output_buffer #(.REQUIRE_CONSUME(0)) DUT_NC (
        .CLK               (CLK),
        .RST_N             (RST_N),
        .TEST_SCAN         (TEST_SCAN),
        .out_addr          (out_addr),
        .out_wdata         (out_wdata),
        .out_we            (out_we),
        .out_wready        (b_wready),
        .out_begin_job     (out_begin_job),
        .out_publish_valid (out_publish_valid),
        .out_invalidate    (out_invalidate),
        .out_can_start     (b_can_start),
        .out_publish_ready (b_publish_ready),
        .out_valid         (b_valid),
        .out_rd_fire       (out_rd_fire),
        .out_rdata         (b_rdata)
    );
`endif

    initial CLK = 1'b0;
    always #5 CLK = ~CLK;

    integer seed, errors, checks, i, n, n_pub, n_wr;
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
    reg [7:0] m_pub  [0:7];             // published job
    reg [7:0] m_fill [0:7];             // job being filled
    reg [7:0] m_wmask, m_rmask;
    reg       m_pubv, m_busy, mon_en;

    wire m_run     = RST_N & ~TEST_SCAN;
    wire m_wready  = m_run & m_busy & ~out_invalidate & ~m_wmask[out_addr];
    wire m_pready  = m_run & m_busy & ~out_invalidate & (m_wmask == 8'hFF);
    wire m_free    = m_run & ~m_busy & ~out_invalidate;
    wire [7:0] m_rdata = (m_run & m_pubv) ? m_pub[out_addr] : 8'd0;

    always @(posedge CLK) begin
        if (mon_en) begin
            chk(out_wready        === m_wready,                              "out_wready");
            chk(out_publish_ready === m_pready,                              "out_publish_ready");
            chk(out_valid         === (m_run & m_pubv),                      "out_valid");
            chk(out_rdata         === m_rdata,                               "out_rdata");
            chk(out_can_start     === (m_free & (~m_pubv | (m_rmask == 8'hFF))), "out_can_start (consume)");
`ifndef POST_SYNTH
            chk(b_can_start       === m_free,                                "out_can_start (no consume)");
`endif
            chk(b_wready === out_wready && b_publish_ready === out_publish_ready &&
                b_valid === out_valid && b_rdata === out_rdata,              "the two instances differ");
        end
        if (!RST_N) begin
            m_pubv = 1'b0; m_busy = 1'b0; m_wmask = 8'd0; m_rmask = 8'd0;
        end else if (!TEST_SCAN) begin
            if (out_rd_fire && m_pubv && !(out_publish_valid && m_pready && !out_invalidate))
                m_rmask[out_addr] = 1'b1;
            if (out_invalidate) begin
                m_busy = 1'b0; m_wmask = 8'd0;
            end else if (out_publish_valid && m_pready) begin
                for (i = 0; i < 8; i = i + 1) m_pub[i] = m_fill[i];
                m_pubv = 1'b1; m_busy = 1'b0; m_wmask = 8'd0; m_rmask = 8'd0;
                n_pub = n_pub + 1;
            end else if (out_begin_job) begin
                m_busy = 1'b1; m_wmask = 8'd0;
            end else if (out_we && m_wready) begin
                m_fill[out_addr] = out_wdata; m_wmask[out_addr] = 1'b1;
                n_wr = n_wr + 1;
            end
        end
    end

    task idle;
        begin
            out_we = 1'b0; out_begin_job = 1'b0; out_publish_valid = 1'b0; out_invalidate = 1'b0;
            out_rd_fire = 1'b0;
        end
    endtask

    task tick;                  // one rising edge with the events set now, then clear them
        begin
            @(posedge CLK);
            @(negedge CLK);
            idle;
            #1;
        end
    endtask

    task write_slot;
        input [2:0] a;
        input [7:0] d;
        begin
            out_addr = a; out_wdata = d; out_we = 1'b1; tick;
        end
    endtask

    task read_check;            // READ_OUT of byte a: value must be exp
        input [2:0] a;
        input [7:0] exp;
        begin
            out_addr = a; #1;
            chk(out_valid === 1'b1 && out_rdata === exp, "directed read value");
            out_rd_fire = 1'b1; tick;
        end
    endtask

    initial begin
        #900000000;
        $display("FAIL watchdog: simulation did not finish");
        $finish;
    end

    integer r;
    initial begin
        seed = SEED; errors = 0; checks = 0; n_pub = 0; n_wr = 0; mon_en = 1'b0;
        m_pubv = 1'b0; m_busy = 1'b0; m_wmask = 8'd0; m_rmask = 8'd0;
        RST_N = 1'b0; TEST_SCAN = 1'b0; idle; out_addr = 3'd0; out_wdata = 8'd0;
        repeat (3) @(negedge CLK);
        RST_N = 1'b1; mon_en = 1'b1;
        tick;

        // ---------------- part 1: directed ----------------
        chk(out_valid === 1'b0 && out_rdata === 8'd0 && out_can_start === 1'b1 &&
            out_publish_ready === 1'b0 && out_wready === 1'b0, "state after reset");
        out_publish_valid = 1'b1; tick;                         // publish with nothing reserved: ignored
        chk(out_valid === 1'b0, "publish without a job");
        write_slot(3'd0, 8'hEE);                                // write with nothing reserved: ignored
        // job 1: bytes 0x10 + slot
        out_begin_job = 1'b1; tick;
        chk(out_can_start === 1'b0, "can_start while a job fills the bank");
        for (i = 0; i < 8; i = i + 1) begin
            chk(out_publish_ready === 1'b0 && out_valid === 1'b0, "partial bank visible or publishable");
            out_publish_valid = 1'b1; tick;                     // early publish: ignored
            write_slot(i[2:0], 8'h10 + i);
            out_addr = i[2:0]; #1; chk(out_wready === 1'b0, "slot writable twice");
            write_slot(i[2:0], 8'hEE);                          // second write to the same slot: refused
        end
        chk(out_publish_ready === 1'b1 && out_valid === 1'b0, "full bank not publishable");
        out_publish_valid = 1'b1; tick;
        chk(out_valid === 1'b1 && out_publish_ready === 1'b0, "publish");
        chk(out_can_start === 1'b0, "can_start right after publish (consume rule)");
`ifndef POST_SYNTH
        chk(b_can_start === 1'b1, "can_start right after publish (no consume rule)");
`endif
        // read 7 of 8 (with repeats): still not consumed
        for (i = 7; i >= 1; i = i - 1) read_check(i[2:0], 8'h10 + i);
        read_check(3'd3, 8'h13); read_check(3'd7, 8'h17);
        chk(out_can_start === 1'b0, "consumed with byte 0 unread");
        read_check(3'd0, 8'h10);
        chk(out_can_start === 1'b1, "not consumed after all 8 bytes were read");
        read_check(3'd5, 8'h15);                                // still readable after it is consumed
        // job 2 into the other bank, written in reverse order; job 1 stays visible until publish
        out_begin_job = 1'b1; tick;
        for (i = 7; i >= 0; i = i - 1) begin
            write_slot(i[2:0], 8'hA0 + i);
            out_addr = 3'd2; #1; chk(out_rdata === 8'h12, "job 1 not visible while job 2 fills");
        end
        out_publish_valid = 1'b1; tick;
        for (i = 0; i < 8; i = i + 1) read_check(i[2:0], 8'hA0 + i);
        chk(out_can_start === 1'b1, "job 2 consumed");
        // job 3 reuses the first bank; a fault in the middle drops it and keeps job 2
        out_begin_job = 1'b1; tick;
        for (i = 0; i < 5; i = i + 1) write_slot(i[2:0], 8'h30 + i);
        out_invalidate = 1'b1; #1;
        chk(out_can_start === 1'b0 && out_wready === 1'b0 && out_publish_ready === 1'b0, "outputs during a fault");
        tick;
        chk(out_can_start === 1'b1 && out_valid === 1'b1, "after the fault");
        out_addr = 3'd4; #1; chk(out_rdata === 8'hA4, "published job lost in a fault");
        out_publish_valid = 1'b1; tick;
        chk(out_rdata === 8'hA4, "dropped job was published");
        // job 4: complete, published, replaces job 2
        out_begin_job = 1'b1; tick;
        for (i = 0; i < 8; i = i + 1) write_slot(i[2:0], 8'h40 + i);
        out_publish_valid = 1'b1; tick;
        for (i = 0; i < 8; i = i + 1) read_check(i[2:0], 8'h40 + i);
        // TEST_SCAN: hidden and held
        TEST_SCAN = 1'b1; #1;
        chk(out_valid === 1'b0 && out_rdata === 8'd0 && out_can_start === 1'b0, "outputs in TEST_SCAN");
        out_begin_job = 1'b1; tick; out_invalidate = 1'b1; tick;
        TEST_SCAN = 1'b0; #1;
        chk(out_valid === 1'b1 && out_can_start === 1'b1, "state changed in TEST_SCAN");
        out_addr = 3'd6; #1; chk(out_rdata === 8'h46, "data after TEST_SCAN");
        // reset: nothing published
        RST_N = 1'b0; tick; RST_N = 1'b1; #1;
        chk(out_valid === 1'b0 && out_rdata === 8'd0 && out_can_start === 1'b1, "state after second reset");
        $display("directed ........................... done, errors so far: %0d", errors);

        // ---------------- part 2: random against the model ----------------
        for (n = 0; n < N_RANDOM; n = n + 1) begin
            idle;
            out_addr  = $random(seed);
            out_wdata = $random(seed);
            r = {$random(seed)} % 100;
            if (r < 45)       out_we = 1'b1;
            else if (r < 55)  out_begin_job = (!m_busy || ({$random(seed)} % 10 == 0));
            else if (r < 70)  out_publish_valid = 1'b1;
            else if (r < 71)  out_invalidate = ({$random(seed)} % 4 == 0);
            if ({$random(seed)} % 3 == 0) out_rd_fire = 1'b1;
            if (m_busy && m_wmask != 8'hFF && ({$random(seed)} % 2 == 0)) begin   // help jobs complete
                out_we = 1'b1; out_begin_job = 1'b0;
                while (m_wmask[out_addr]) out_addr = out_addr + 3'd1;
            end
            RST_N = ({$random(seed)} % 6000 != 0);
            if ({$random(seed)} % 1300 == 0) TEST_SCAN = ~TEST_SCAN;
            @(negedge CLK);
        end
        idle; RST_N = 1'b1; TEST_SCAN = 1'b0;
        @(negedge CLK);
        $display("random against the model ........... done, errors so far: %0d", errors);

        if (errors == 0)
            $display("PASS: tb_output_buffer, %0d bytes stored, %0d banks published, %0d checks, 0 errors",
                     n_wr, n_pub, checks);
        else
            $display("FAIL: tb_output_buffer, %0d errors in %0d checks", errors, checks);
        $finish;
    end

endmodule
