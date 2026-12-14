// ============================================================================
// chip_host_driver.v -- the "host" for the whole-chip test (simulation only)
// Owner : Jiawei
//
// Plays the board: makes CLK, RST_N and TEST_SCAN and talks to the chip only
// through the serial pins (CS_N, MOSI -> MISO, DONE_IRQ). It never looks inside
// the chip, so the same file works
//   * in ModelSim / Xcelium with tb_chip_top.v (digital_top RTL or netlist +
//     Hans's ideal mem_arrays.v), and
//   * in Virtuoso AMS as the verilog view of cell `chip_host_driver`, next to
//     `digital_top` and the transistor-level `mem_arrays` schematic.
// No file is read, so the verilog view can be pasted into Virtuoso as is.
//
// Sequence (one real secure power-up and one job, about 150 us at 5 ns):
//   E  enrollment boot (DO_ENROLL = 1): TEST_SCAN held high through reset; read
//      the 32 PUF rows with RD_PUF / PUF_RAW. They come from the arrays in this
//      very run (ideal model: fixed random values; transistor level: whatever
//      the cells resolve to). DO_ENROLL = 0 skips this and uses PUF_ROWS.
//   H  helper data made here, like the off-chip enrollment software
//      (tb/puf_ascon/puf_golden.py make_helper): the first 384 cells (rows 0-23)
//      are the reference, offset = reference XOR (each SECRET bit 3 times).
//      SECRET is fixed, so the chip's key K = KDF(SECRET) is known in advance
//      and the weights below were encrypted with it by gen_chip_data.py.
//   B  normal boot: 64 LOAD_H words (BUSY is retried), wait for KEY_VALID.
//   W  NONCE / TAG, 32 LOAD_W ciphertext words, wait for WEIGHTS_READY
//      (the chip decrypts with ASCON and checks the tag).
//   J  one job: 32 LOAD_X bytes, 4 BIAS / SHIFT, START, DONE_IRQ, MAC_COUNT,
//      8 READ_OUT bytes checked against the golden model computed here.
// Every check prints one "AMS ..." line (time in ns); the last is "AMS PASS" or
// "AMS FAIL". The lines also go to LOG_FILE (default chip_ams.log, in the
// folder the simulator runs in; +CHIPLOG=<path> overrides), flushed after each
// line, so a run stopped early keeps what it did.
//
// Serial protocol (block 01): the host changes CS_N / MOSI on falling CLK
// edges and samples MISO on falling edges; one transaction = 96 clocks.
// ============================================================================
`timescale 1ns/1ps

module chip_host_driver #(
    parameter real    TCLK      = 5.0,          // ns (constraints: 5 ns, 200 MHz)
    parameter integer DO_ENROLL = 1,            // 1 = read the PUF rows from the chip first
    parameter [511:0] PUF_ROWS  = 512'd0,       // used when DO_ENROLL = 0: row r = [16r+15:16r]
    parameter         LOG_FILE  = "chip_ams.log"
)(
    output reg  CLK,
    output reg  RST_N,
    output reg  TEST_SCAN,
    output reg  CS_N,
    output reg  MOSI,
    input  wire MISO,
    input  wire DONE_IRQ
);

    // ---------------- commands and registers (sw/cim_regs.vh) ----------------
    localparam [7:0] OK = 8'h00, BUSY = 8'h01, ERR = 8'h02;
    localparam [7:0] OP_WR_CSR = 8'h01, OP_RD_CSR = 8'h02, OP_LOAD_W = 8'h03, OP_LOAD_X = 8'h04,
                     OP_READ_OUT = 8'h05, OP_LOAD_H = 8'h06, OP_RD_PUF = 8'h07;
    localparam [7:0] REG_CONTROL = 8'h00, REG_STATUS = 8'h01, REG_MAC = 8'h04, REG_PUF_RAW = 8'h07,
                     REG_BIAS0 = 8'h10, REG_SHIFT0 = 8'h11, REG_NONCE0 = 8'h20, REG_TAG0 = 8'h24;
    localparam integer ST_BUSY = 0, ST_DONE = 1, ST_ERROR = 2, ST_WREADY = 4, ST_OREADY = 5,
                       ST_KEY = 16, ST_AUTH = 17, ST_PUFERR = 18, ST_RAWV = 19, ST_ENROLL = 20;

    // ---------------- test data: written by tb/full_chip_ams/ams/gen_chip_data.py ----------------
    // BEGIN GENERATED DATA (do not edit by hand; rerun gen_chip_data.py)
    localparam [127:0] SECRET = 128'h02722f0e74cd7f99e8db345009a85c61;   // bit j = key bit j (KDF input S)
    localparam [127:0] NONCE  = 128'h2271e71977e40b263494a1949301ca98;   // N0 = [127:120]
    localparam [127:0] TAG    = 128'hca726568f52f4121aa0736221e2c6a81;
    localparam [511:0] CT     = 512'hf96cc1be2d739d204b1173feb41359a5f44f659b5a404e14d1da8e9942a235f4687b70c1379548836495b336d7652403e2b3f02c324151a6351a771ea272f958;
    // LOAD_W word r = CT[16r+15:16r]
    localparam [511:0] WGT    = 512'hd74c599c3d7d3561ab78e8fd834bb8485149ea83b0c753fdbfe6d2d53315997f93b9042448060493636a6b57c7453ca80492a8b25cd71761a98b5b591848c961;
    // W_j[k] (S8) = WGT[8(16j+k)+7 : 8(16j+k)]
    localparam [255:0] ACT    = 256'h31215bbb911fa0cfe287877b2fbdd047eacf5cbefd5513ffb28496db829823ed;
    // A_g[k] (U8) = ACT[8(16g+k)+7 : 8(16g+k)]
    localparam [127:0] BIAS   = 128'h000008e8ffffc5c6000032e4fffffc44;   // BIAS_j = [32j+31:32j]
    localparam [19:0]  SHIFT  = 20'h3a946;   // SHIFT_j = [5j+4:5j]
    // seed 1388; chip key K = KDF(S) = 232ea3c417b235cb6fd538c128907335
    // END GENERATED DATA

    // ---------------- clock ----------------
    initial CLK = 1'b0;
    always #(TCLK / 2.0) CLK = ~CLK;

    // ---------------- log ----------------
    integer logf, out, errors, frames;
    reg [8*256-1:0] logname;
    initial begin
        errors = 0; frames = 0; out = 1;
        if (!$value$plusargs("CHIPLOG=%s", logname)) logname = LOG_FILE;
        logf = $fopen(logname);
        if (logf != 0) out = 1 | logf;
    end
    task fail;
        input [8*96-1:0] msg;
        begin
            errors = errors + 1;
            $fdisplay(out, "%0d AMS ERROR %0s", $time, msg);
            if (logf != 0) $fflush(logf);
        end
    endtask
    task note;
        input [8*96-1:0] msg;
        begin
            $fdisplay(out, "%0d AMS %0s", $time, msg);
            if (logf != 0) $fflush(logf);
        end
    endtask

    // ---------------- one 96-clock serial transaction ----------------
    reg [7:0]  st;
    reg [31:0] rd;
    task frame;
        input [7:0] op, addr;
        input [31:0] wdata;
        reg [47:0] tx;
        reg [39:0] rx;
        integer i;
        begin
            tx = {op, addr, wdata};
            for (i = 47; i >= 0; i = i - 1) begin CS_N = 1'b0; MOSI = tx[i]; @(negedge CLK); end
            MOSI = 1'b0;
            repeat (8) @(negedge CLK);
            for (i = 39; i >= 0; i = i - 1) begin @(negedge CLK); rx[i] = MISO; end
            st = rx[39:32]; rd = rx[31:0];
            CS_N = 1'b1;
            @(negedge CLK);
            frames = frames + 1;
        end
    endtask
    task cmd;                                   // one frame, BUSY retried up to 200 times
        input [7:0] op, addr;
        input [31:0] wdata;
        input [7:0] exp;
        input [8*64-1:0] what;
        integer t;
        begin
            frame(op, addr, wdata);
            t = 0;
            while (st === BUSY && exp !== BUSY && t < 200) begin frame(op, addr, wdata); t = t + 1; end
            if (st !== exp) begin
                $fdisplay(out, "%0d AMS ERROR %0s: op %h addr %h status %h, expected %h",
                          $time, what, op, addr, st, exp);
                errors = errors + 1;
                if (logf != 0) $fflush(logf);
            end
        end
    endtask
    reg [31:0] status;
    task rd_status; begin cmd(OP_RD_CSR, REG_STATUS, 32'd0, OK, "RD_CSR STATUS"); status = rd; end endtask
    task wait_status;                           // poll until (STATUS & mask) == want, or a stop bit
        input [31:0] mask, want, stop_bits;     // stop_bits: give up as soon as one of them is 1
        input integer max_polls;
        input [8*64-1:0] what;
        integer p;
        begin
            p = 0; rd_status;
            while ((status & mask) !== want && (status & stop_bits) === 32'd0 && p < max_polls) begin
                rd_status; p = p + 1;
            end
            if ((status & mask) !== want) begin
                $fdisplay(out, "%0d AMS ERROR %0s: STATUS %h", $time, what, status);
                errors = errors + 1;
                if (logf != 0) $fflush(logf);
            end
        end
    endtask
    task chip_reset;                            // RST_N low 6 clocks; strap = TEST_SCAN level
        input strap;
        begin
            CS_N = 1'b1; MOSI = 1'b0; TEST_SCAN = strap; RST_N = 1'b0;
            repeat (6) @(negedge CLK);
            RST_N = 1'b1;
            repeat (6) @(negedge CLK);          // strap held >= 4 clocks after the release
            TEST_SCAN = 1'b0;
            repeat (4) @(negedge CLK);          // internal TEST_SCAN / reset settle (2-FF sync)
        end
    endtask

    task finish_run;                            // last line, close the log, stop
        begin
            if (errors == 0)
                $fdisplay(out, "%0d AMS PASS: whole chip, PUF key, ASCON weights, one job, %0d frames", $time, frames);
            else
                $fdisplay(out, "%0d AMS FAIL: %0d errors, %0d frames", $time, errors, frames);
            if (logf != 0) begin $fflush(logf); $fclose(logf); end
            $finish;
        end
    endtask
    task stop_if_failed;                        // no point in going on (saves transistor-run time)
        input [8*64-1:0] stage;
        begin
            if (errors != 0) begin
                $fdisplay(out, "%0d AMS stopping after %0s", $time, stage);
                finish_run;
            end
        end
    endtask

    // ---------------- golden model of one job ----------------
    reg [7:0] gold [0:7];
    integer   raw  [0:7];
    task make_gold;
        integer s, k, a, w, sum;
        reg signed [63:0] t;
        begin
            for (s = 0; s < 8; s = s + 1) begin
                sum = 0;
                for (k = 0; k < 16; k = k + 1) begin
                    a = ACT[8*(16*(s/4) + k) +: 8];
                    w = $signed(WGT[8*(16*(s%4) + k) +: 8]);
                    sum = sum + a * w;
                end
                raw[s] = sum;
                t = sum + $signed(BIAS[32*(s%4) +: 32]);
                if (t < 0) t = 0;
                t = t >>> SHIFT[5*(s%4) +: 5];
                gold[s] = (t > 255) ? 8'd255 : t[7:0];
            end
        end
    endtask

    // ---------------- the test ----------------
    reg [15:0] row [0:31];
    reg [15:0] mask_w, off_w;
    integer r, i, k, n1, nd, j;
    reg [8*96-1:0] line;
    initial begin
        RST_N = 1'b0; TEST_SCAN = 1'b0; CS_N = 1'b1; MOSI = 1'b0;
        $fdisplay(out, "%0d AMS whole-chip test start: TCLK = %0.2f ns, DO_ENROLL = %0d (times in ns)", $time, TCLK, DO_ENROLL);

        // ---- E: enrollment boot, read the PUF ----
        if (DO_ENROLL != 0) begin
            chip_reset(1'b1);
            rd_status;
            if (status[ST_ENROLL] !== 1'b1) fail("E: ENROLL_MODE not set after the TEST_SCAN strap");
            for (r = 0; r < 32; r = r + 1) begin
                cmd(OP_RD_PUF, r[7:0], 32'd0, OK, "E: RD_PUF");
                wait_status(32'h0008_0000, 32'h0008_0000, 32'h0004_0004, 50, "E: PUF_RAW_VALID");
                cmd(OP_RD_CSR, REG_PUF_RAW, 32'd0, OK, "E: RD_CSR PUF_RAW");
                if (rd[20:16] !== r[4:0] || ^rd[15:0] === 1'bx) fail("E: PUF_RAW has the wrong row or X bits");
                row[r] = rd[15:0];
            end
            stop_if_failed("E (enrollment)");
            note("E: enrollment, 32 PUF rows read");
        end else begin
            for (r = 0; r < 32; r = r + 1) row[r] = PUF_ROWS[16*r +: 16];
            note("E: skipped, PUF rows from the PUF_ROWS parameter");
        end
        n1 = 0; nd = 0;
        for (r = 0; r < 32; r = r + 1) begin
            for (i = 0; i < 16; i = i + 1) n1 = n1 + row[r][i];
            k = 1;
            for (j = 0; j < r; j = j + 1) if (row[j] === row[r]) k = 0;
            nd = nd + k;
            $fdisplay(out, "%0d AMS PUF row %0d: %h", $time, r, row[r]);
        end
        $fdisplay(out, "%0d AMS PUF summary: %0d distinct row values of 32, %0d of 512 bits are 1",
                  $time, nd, n1);

        // ---- B: normal boot with the helper data ----
        chip_reset(1'b0);
        for (r = 0; r < 32; r = r + 1) begin
            mask_w = (r < 24) ? 16'hFFFF : 16'h0000;
            for (i = 0; i < 16; i = i + 1) off_w[i] = (r < 24) ? (row[r][i] ^ SECRET[(16*r + i) / 3]) : 1'b0;
            cmd(OP_LOAD_H, 2*r,     {16'd0, mask_w}, OK, "B: LOAD_H mask");
            cmd(OP_LOAD_H, 2*r + 1, {16'd0, off_w},  OK, "B: LOAD_H offset");
        end
        wait_status(32'h0005_0001, 32'h0001_0000, 32'h0004_0004, 200, "B: KEY_VALID (PUF key not made)");
        stop_if_failed("B (no key)");
        note("B: key made from the PUF");

        // ---- W: encrypted weights ----
        for (i = 0; i < 4; i = i + 1) begin
            cmd(OP_WR_CSR, REG_NONCE0 + i, NONCE[127 - 32*i -: 32], OK, "W: NONCE");
            cmd(OP_WR_CSR, REG_TAG0 + i,   TAG[127 - 32*i -: 32],   OK, "W: TAG");
        end
        for (r = 0; r < 32; r = r + 1) cmd(OP_LOAD_W, r[7:0], {16'd0, CT[16*r +: 16]}, OK, "W: LOAD_W");
        wait_status(32'h0002_0015, 32'h0000_0010, 32'h0002_0004, 200, "W: WEIGHTS_READY (tag check failed?)");
        if (status[ST_AUTH] === 1'b1) fail("W: AUTH_ERROR, decryption or tag check failed");
        else note("W: 32 weight rows decrypted, tag OK");
        stop_if_failed("W (weights not loaded)");

        // ---- J: one job ----
        make_gold;
        for (i = 0; i < 32; i = i + 1) cmd(OP_LOAD_X, i[7:0], {24'd0, ACT[8*i +: 8]}, OK, "J: LOAD_X");
        for (j = 0; j < 4; j = j + 1) begin
            cmd(OP_WR_CSR, REG_BIAS0 + 2*j,  BIAS[32*j +: 32],         OK, "J: BIAS");
            cmd(OP_WR_CSR, REG_SHIFT0 + 2*j, {27'd0, SHIFT[5*j +: 5]}, OK, "J: SHIFT");
        end
        cmd(OP_WR_CSR, REG_CONTROL, 32'h1, OK, "J: START");
        i = 0;
        while (DONE_IRQ !== 1'b1 && i < 20000) begin @(negedge CLK); i = i + 1; end
        if (DONE_IRQ !== 1'b1) fail("J: DONE_IRQ did not rise");
        rd_status;
        if (status[ST_DONE] !== 1'b1 || status[ST_ERROR] !== 1'b0 || status[ST_OREADY] !== 1'b1)
            fail("J: STATUS after the job is not DONE / OUTPUT_READY");
        cmd(OP_RD_CSR, REG_MAC, 32'd0, OK, "J: RD_CSR MAC_COUNT");
        if (rd !== 32'd128) fail("J: MAC_COUNT != 128");
        for (i = 0; i < 8; i = i + 1) begin
            cmd(OP_READ_OUT, i[7:0], 32'd0, OK, "J: READ_OUT");
            if (rd !== {24'd0, gold[i]}) begin
                $fdisplay(out, "%0d AMS ERROR J: slot %0d: got %0d, expected %0d (dot product %0d)",
                          $time, i, rd, gold[i], raw[i]);
                errors = errors + 1;
            end else
                $fdisplay(out, "%0d AMS slot %0d: Y = %0d -> %0d (matches)", $time, i, raw[i], gold[i]);
        end
        cmd(OP_WR_CSR, REG_CONTROL, 32'h2, OK, "J: CLEAR_STATUS");

        finish_run;
    end
endmodule
