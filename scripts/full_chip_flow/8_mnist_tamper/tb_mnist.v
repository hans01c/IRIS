// ============================================================================
// tb_mnist.v -- MNIST layers on the chip core (cim_chip_core), RTL, host side
// only (serial frames, DONE_IRQ pin). Self-checking against a Python model.
//
// Vectors: mnist_vec.hex (one 32-bit word per line, up to 1048576 lines)
//   [0] 0x4D4E4931  [1] NL loads  [2] NJ jobs per load  [3] images  [4..7] 0
//   [8..71]  helper words for the PUF key (same as chip_vec_v2.hex)
//   then NL load blocks of 48 + 40*NJ words:
//     NONCE0..3, TAG0..3, LOAD_W words 0..31, BIAS0..3, SHIFT0..3,
//     NJ jobs x (32 activation bytes, 8 expected output bytes)
// Host sequence per load (lean, no test-only frames):
//   NONCE, TAG, LOAD_W 0..31 (retry on BUSY), poll STATUS until
//   WEIGHTS_READY, BIAS0..3 / SHIFT0..3 once for the load, then per job:
//   LOAD_X 0..31, START, wait for DONE_IRQ, READ_OUT 0..7 (checked).
// Prints "PROGRESS <done> <total>" after each load, a cycle count per part
// and "PASS: ..." / "FAIL: ..." at the end.
// Options
//   +define+WITH_PADS  the DUT is chip_top (the 7 signal I/O pads + the core,
//                      instance U_CHIP.u_core); default: the core alone (U_DTOP)
//   +NJOBS=n           run only the first n jobs of every load (2 images each)
//   +HALF_NS=x         half clock period in ns (default 5, i.e. 100 MHz)
//   +SAIFMARKS         $stop at fixed points so the simulator script can write a
//                      cumulative SAIF there; mark_id says which point:
//                      1 boot done, 2 weights of load 0 done, 3 jobs of load 0
//                      done, 4 start of load nl/2, 5 its weights done, 6 its jobs
//                      done, 99 end (98: stopped early)
//   +TAMPER_LOAD=L +TAMPER_BIT=b   tamper test instead of the MNIST run: after
//                      boot, load L is sent with ciphertext bit b flipped
//                      (b = 0..511, MSB of ciphertext byte 0 first, the same
//                      numbering as the Python sweep). Checked: AUTH_ERROR and
//                      ERROR set, WEIGHTS_READY clear, state FAULT, all 32
//                      weight-SRAM rows read 0 (behavioural macro), START not
//                      accepted, DONE and OUTPUT_READY stay 0, READ_OUT gives
//                      no data (DONE_IRQ goes high: it is DONE or ERROR). Then RST_N, boot again,
//                      the same load untouched and its jobs: every byte checked.
// ============================================================================
`timescale 1ns/1ps

`ifdef WITH_PADS
    `define WS_MEM U_CHIP.u_core.u_ws.ws_mem
`else
    `define WS_MEM U_DTOP.u_ws.ws_mem
`endif

module tb_mnist;

    parameter MAX_RETRY = 400;
    parameter SIZE      = 1048576;

    reg  CLK, RST_N, TEST_SCAN, CS_N, MOSI;
    wire MISO, DONE_IRQ;

`ifdef WITH_PADS
    chip_top U_CHIP (
        .CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN),
        .CS_N(CS_N), .MOSI(MOSI), .MISO(MISO), .DONE_IRQ(DONE_IRQ)
    );
`else
    cim_chip_core U_DTOP (
        .CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN),
        .CS_N(CS_N), .MOSI(MOSI), .MISO(MISO), .DONE_IRQ(DONE_IRQ)
    );
`endif

    real half_ns;
    initial begin
        CLK = 1'b0;
        if (!$value$plusargs("HALF_NS=%f", half_ns)) half_ns = 5.0;
    end
    always #(half_ns) CLK = ~CLK;

    reg [31:0] vec [0:SIZE-1];
    integer    errors, checks, frames, busy_retries, nl, nj, nimg, blk, L, J, b, base, jb, w, p;
    integer    cyc, c0, cyc_boot, cyc_load, cyc_job, polls, nbytes, njr, mark_on, mark_id, lmid;
    reg [7:0]  st;
    reg [31:0] rd, status, wdat;
    integer    tamper, tl, tbit, tw, nz, start_tries, st_start, st_out, st_x, irq_seen, watch, maxnz, nzc, ri;
    initial begin watch = 0; maxnz = 0; end
    always @(posedge CLK) if (watch) begin                  // rows the decrypted (bad) words reached
        nzc = 0;
        for (ri = 0; ri < 32; ri = ri + 1) if (`WS_MEM[ri] !== 16'h0000) nzc = nzc + 1;
        if (nzc > maxnz) maxnz = nzc;
    end

    localparam [7:0] WR_CSR = 8'h01, RD_CSR = 8'h02, LOAD_W = 8'h03, LOAD_X = 8'h04,
                     READ_OUT = 8'h05, LOAD_H = 8'h06;
    localparam [7:0] OK = 8'h00, BUSY = 8'h01, ERR = 8'h02;

    always @(posedge CLK) cyc = cyc + 1;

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

    // one serial frame: 48 bits out, reply sampled from clock 57 on (96 clocks)
    task frame;
        input  [7:0]  op;
        input  [7:0]  addr;
        input  [31:0] data;
        reg    [47:0] req;
        reg    [39:0] rep;
        integer k;
        begin
            req = {op, addr, data};
            rep = 40'd0;
            CS_N = 0; MOSI = req[47];
            for (k = 1; k <= 96; k = k + 1) begin
                @(posedge CLK);
                @(negedge CLK);
                MOSI = (k < 48) ? req[47 - k] : 1'b0;
                if (k >= 57) rep = {rep[38:0], MISO};
            end
            CS_N = 1;
            @(posedge CLK); @(negedge CLK);
            st = rep[39:32];
            rd = rep[31:0];
            frames = frames + 1;
        end
    endtask

    task cmd_ok;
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
            chk(st === OK, "command not OK");
        end
    endtask

    task mark;                            // a stop for the simulator script (+SAIFMARKS)
        input integer id;
        begin
            mark_id = id;
            if (mark_on) begin
                $display("MARK %0d cycle %0d", id, cyc);
                $fflush;
                $stop;
            end
        end
    endtask

    task read_status;
        begin
            frame(RD_CSR, 8'h01, 0);
            chk(st === OK, "RD_CSR STATUS not OK");
            status = rd;
        end
    endtask


    task boot;
        begin
            for (w = 0; w < 64; w = w + 1) cmd_ok(LOAD_H, w, vec[8 + w]);
            read_status;
            p = 0;
            while (status[16] !== 1'b1 && p < 400) begin read_status; p = p + 1; end
            chk(status[16] === 1 && status[2] === 0, "no key after boot");
        end
    endtask

    // weights of load L; flip = 1 flips ciphertext bit tbit
    task send_weights;
        input integer L;
        input         flipit;
        begin
            base = 72 + L * blk;
            for (w = 0; w < 4; w = w + 1) cmd_ok(WR_CSR, 8'h20 + w, vec[base + w]);
            for (w = 0; w < 4; w = w + 1) cmd_ok(WR_CSR, 8'h24 + w, vec[base + 4 + w]);
            for (w = 0; w < 32; w = w + 1) begin
                wdat = vec[base + 8 + w];
                if (flipit && w == tbit / 16) wdat = wdat ^ (32'd1 << (15 - (tbit % 16)));
                cmd_ok(LOAD_W, w, wdat);
            end
            read_status;
            p = 0;
            while (status[4] !== 1'b1 && status[2] !== 1'b1 && p < 100) begin read_status; p = p + 1; polls = polls + 1; end
        end
    endtask

    task tamper_test;
        begin
            tw = tbit / 16;
            $display("TAMPER load %0d, ciphertext bit %0d (LOAD_W word %0d, bit %0d of 16)", tl, tbit, tw, 15 - (tbit % 16));
            $display("PROGRESS 1 4");
            // 1. the tampered load
            nz = 0;
            for (w = 0; w < 32; w = w + 1) if (`WS_MEM[w] !== 16'h0000) nz = nz + 1;
            $display("TAMPER weight SRAM rows not zero before the load: %0d of 32", nz);
            watch = 1;
            send_weights(tl, 1);
            p = 0;                                    // wait for the zeroize writes to finish (state FAULT)
            while (status[15:8] !== 8'd24 && p < 400) begin read_status; p = p + 1; end
            $display("TAMPER status 0x%08h: AUTH_ERROR %0d, ERROR %0d, WEIGHTS_READY %0d, state %0d (24 = FAULT)",
                     status, status[17], status[2], status[4], status[15:8]);
            chk(status[17] === 1'b1, "AUTH_ERROR not set after the tampered load");
            chk(status[2]  === 1'b1, "ERROR not set after the tampered load");
            chk(status[4]  === 1'b0, "WEIGHTS_READY set after the tampered load");
            chk(status[15:8] === 8'd24, "not in FAULT after the tampered load");
            watch = 0;
            nz = 0;
            for (w = 0; w < 32; w = w + 1) if (`WS_MEM[w] !== 16'h0000) nz = nz + 1;
            $display("TAMPER weight SRAM rows not zero: %0d of 32 while the load ran (decrypted words), %0d of 32 after the tag check", maxnz, nz);
            chk(maxnz > 0, "no decrypted word reached the weight SRAM (zeroize not exercised)");
            chk(nz == 0, "weight SRAM not cleared after the tampered load");
            $display("PROGRESS 2 4");
            // 2. try to compute anyway: inputs, BIAS/SHIFT, START, then wait for DONE_IRQ
            jb = base + 48;
            st_x = OK;
            for (b = 0; b < 32; b = b + 1) begin frame(LOAD_X, b, vec[jb + b]); if (st !== OK) st_x = st; end
            st_start = OK; start_tries = 0;
            frame(WR_CSR, 8'h00, 1); st_start = st; start_tries = 1;
            while (st === BUSY && start_tries < 20) begin frame(WR_CSR, 8'h00, 1); st_start = st; start_tries = start_tries + 1; end
            irq_seen = 0;
            for (p = 0; p < 20000; p = p + 1) begin @(negedge CLK); if (DONE_IRQ === 1'b1) irq_seen = 1; end
            frame(READ_OUT, 0, 0); st_out = st;
            read_status;
            $display("TAMPER LOAD_X status %0d, START status %0d after %0d tries, READ_OUT status %0d (0 OK, 1 BUSY, 2 ERROR)",
                     st_x, st_start, start_tries, st_out);
            $display("TAMPER after the tries: DONE %0d, OUTPUT_READY %0d, ERROR %0d; DONE_IRQ pin %0d (DONE_IRQ = DONE or ERROR)",
                     status[1], status[5], status[2], DONE_IRQ);
            chk(st_start !== OK, "START accepted after the tampered load");
            chk(status[1] === 1'b0, "DONE set after the tampered load");
            chk(status[5] === 1'b0, "OUTPUT_READY set after the tampered load");
            chk(st_out !== OK, "READ_OUT gave data after the tampered load");
            $display("PROGRESS 3 4");
            // 3. recovery: reset, boot, the same load untouched, its jobs
            RST_N = 0; repeat (3) @(negedge CLK); RST_N = 1; repeat (2) @(negedge CLK);
            boot;
            send_weights(tl, 0);
            chk(status[4] === 1 && status[17] === 0 && status[2] === 0, "untouched load not accepted after reset");
            for (w = 0; w < 4; w = w + 1) begin
                cmd_ok(WR_CSR, 8'h10 + 2 * w, vec[base + 40 + w]);
                cmd_ok(WR_CSR, 8'h11 + 2 * w, vec[base + 44 + w]);
            end
            for (J = 0; J < njr; J = J + 1) begin
                jb = base + 48 + 40 * J;
                for (b = 0; b < 32; b = b + 1) cmd_ok(LOAD_X, b, vec[jb + b]);
                cmd_ok(WR_CSR, 8'h00, 1);
                p = 0;
                while (DONE_IRQ !== 1'b1 && p < 20000) begin @(negedge CLK); p = p + 1; end
                chk(DONE_IRQ === 1'b1, "no DONE_IRQ after recovery");
                for (b = 0; b < 8; b = b + 1) begin
                    frame(READ_OUT, b, 0);
                    chk(st === OK && rd === vec[jb + 32 + b], "output byte wrong after recovery");
                    nbytes = nbytes + 1;
                end
            end
            $display("PROGRESS 4 4");
            if (errors == 0) $display("TAMPER PASS: tampered load refused (weights cleared, no output); after reset the untouched load gave %0d of %0d bytes right; %0d checks, 0 errors", nbytes, njr * 8, checks);
            else             $display("TAMPER FAIL: %0d errors in %0d checks", errors, checks);
            $fflush;
            mark_id = 99;
        end
    endtask

    initial begin
        #2000000000; $display("FAIL watchdog"); mark_id = 98; $finish;
    end

    initial begin
        $readmemh("mnist_vec.hex", vec);
        errors = 0; checks = 0; frames = 0; busy_retries = 0; cyc = 0; polls = 0; nbytes = 0;
        cyc_load = 0; cyc_job = 0; mark_id = 0;
        mark_on = $test$plusargs("SAIFMARKS");
        if (vec[0] !== 32'h4D4E4931) begin
            $display("FAIL: mnist_vec.hex missing or wrong format"); mark_id = 98; $finish;
        end
        nl = vec[1]; nj = vec[2]; nimg = vec[3]; blk = 48 + 40 * nj;
        if (!$value$plusargs("NJOBS=%d", njr)) njr = nj;
        if (njr < 1 || njr > nj) njr = nj;
        lmid = nl / 2;
`ifdef WITH_PADS
        $display("MNIST run on chip_top (pads + core): %0d loads, %0d of %0d jobs per load, %0d images", nl, njr, nj, 2 * njr);
`else
        $display("MNIST run on the core: %0d loads, %0d of %0d jobs per load, %0d images", nl, njr, nj, 2 * njr);
`endif
        $display("CLOCK period %0.3f ns", 2.0 * half_ns);
        TEST_SCAN = 0; RST_N = 0; CS_N = 1; MOSI = 0;
        repeat (3) @(negedge CLK);
        RST_N = 1;
        repeat (2) @(negedge CLK);

        // boot: helper data -> PUF key
        c0 = cyc;
        boot;
        cyc_boot = cyc - c0;
        $display("BOOT cycles %0d", cyc_boot);
        tamper = $value$plusargs("TAMPER_LOAD=%d", tl);
        if (tamper) begin
            if (!$value$plusargs("TAMPER_BIT=%d", tbit)) tbit = 0;
            tamper_test;
            $finish;
        end
        $display("PROGRESS 0 %0d", nl);
        $fflush;
        mark(1);

        for (L = 0; L < nl; L = L + 1) begin
            base = 72 + L * blk;
            if (L == lmid) mark(4);
            // weights for this load
            c0 = cyc;
            for (w = 0; w < 4; w = w + 1) cmd_ok(WR_CSR, 8'h20 + w, vec[base + w]);
            for (w = 0; w < 4; w = w + 1) cmd_ok(WR_CSR, 8'h24 + w, vec[base + 4 + w]);
            for (w = 0; w < 32; w = w + 1) cmd_ok(LOAD_W, w, vec[base + 8 + w]);
            read_status;
            p = 0;
            while (status[4] !== 1'b1 && status[2] !== 1'b1 && p < 100) begin read_status; p = p + 1; polls = polls + 1; end
            chk(status[4] === 1 && status[17] === 0 && status[2] === 0, "weights not ready (tag check)");
            for (w = 0; w < 4; w = w + 1) begin
                cmd_ok(WR_CSR, 8'h10 + 2 * w, vec[base + 40 + w]);
                cmd_ok(WR_CSR, 8'h11 + 2 * w, vec[base + 44 + w]);
            end
            cyc_load = cyc_load + (cyc - c0);
            if (L == 0) mark(2);
            if (L == lmid) mark(5);
            // jobs
            for (J = 0; J < njr; J = J + 1) begin
                jb = base + 48 + 40 * J;
                c0 = cyc;
                for (b = 0; b < 32; b = b + 1) cmd_ok(LOAD_X, b, vec[jb + b]);
                cmd_ok(WR_CSR, 8'h00, 1);
                p = 0;
                while (DONE_IRQ !== 1'b1 && p < 20000) begin @(negedge CLK); p = p + 1; end
                chk(DONE_IRQ === 1'b1, "no DONE_IRQ");
                for (b = 0; b < 8; b = b + 1) begin
                    frame(READ_OUT, b, 0);
                    chk(st === OK, "READ_OUT not OK");
                    if (rd !== vec[jb + 32 + b] && errors < 40)
                        $display("  load %0d job %0d byte %0d: got %0d, expected %0d", L, J, b, rd, vec[jb + 32 + b]);
                    chk(rd === vec[jb + 32 + b], "output byte wrong");
                    nbytes = nbytes + 1;
                end
                cyc_job = cyc_job + (cyc - c0);
            end
            if (L == 0) mark(3);
            if (L == lmid) mark(6);
            $display("PROGRESS %0d %0d", L + 1, nl);
            $fflush;
        end

        read_status;
        chk(status[2] === 0 && status[17] === 0, "ERROR or AUTH_ERROR set at the end");
        $display("CYCLES boot %0d  loads %0d (%0d per load)  jobs %0d (%0d per job)",
                 cyc_boot, cyc_load, cyc_load / nl, cyc_job, cyc_job / (nl * njr));
        $display("frames %0d, BUSY retries %0d, WEIGHTS_READY polls %0d", frames, busy_retries, polls);
        if (errors == 0) $display("PASS: %0d loads, %0d jobs, %0d output bytes, %0d checks, 0 errors", nl, nl * njr, nbytes, checks);
        else             $display("FAIL: %0d errors in %0d checks", errors, checks);
        $fflush;
        mark(99);
        $finish;
    end

endmodule
