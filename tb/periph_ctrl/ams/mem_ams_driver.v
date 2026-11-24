// mem_ams_driver.v - digital stimulus and checker for the memory mixed-signal (AMS) testbench tb_mem_ams.
//
// Plays 07 (cim_if) towards periph_ctrl: makes CLK / RST_N, issues one command at a time, takes the
// responses and checks them. It also drives m_wdata, which the top level wires straight to the
// three memories' write drivers (DIN). It never looks inside the arrays: every expected value comes
// from what it wrote itself, so the arrays can be transistor level (Spectre) or ideal.
//
// Sequence (the tb_periph_ctrl.v sequence without the RTL-only invariants and latency checks):
//   1. PUF_EVAL on all 32 Weight SRAM rows (must come first: PF_LOCK); the bits are recorded and
//      must not be X; a later read of row 7 must return the same bits (the cell keeps them).
//   2. PF_LOCK and COMPUTE-before-weight errors (digital only, cheap).
//   3. 32 weight rows written as bit planes (bit k of row 8j+q = bit q of W[j][k]) and read back.
//   4. 16 DAMEM rows written: row k = {A1[k], A0[k]}.
//   5. Eight U8 x S8 dot products, slot s = 4g + j: for each bit plane q, WS READ row 8j+q then
//      DA COMPUTE group g; the 16 NAND bytes are checked, summed and run through the CCU recurrence
//      (ACC = S7, ACC = 2*ACC - Sq, Y = ACC - 4080), and Y must equal the direct sum.
//   6. The eight results written to DOMEM (rows 2s low, 2s+1 high) and read back; DO_DOMEM = 0
//      skips this step (for a mem_arrays schematic without DOMEM).
// Log lines start with "AMS"; the last one is "AMS PASS" or "AMS FAIL". With every phase 1 clock
// and TCLK = 5 ns the sequence ends at 13.77 us (12.33 us with DO_DOMEM = 0); set the transient
// stop time to 14 us.
//
// Every AMS line also goes to the file LOG_FILE (default mem_ams.log), in the folder the simulator
// runs in; +MEMLOG=<path> on the simulator command line overrides it. The file is flushed every 1 us,
// so a run stopped early (tran 6u) still keeps its lines. After the PUF step it lists all 32 PUF
// rows and how many distinct values and 1 bits they have.
`timescale 1ns/1ps

module mem_ams_driver #(
  parameter real    TCLK     = 5.0,    // ns, same as constraints/periph_ctrl.sdc
  parameter integer DO_DOMEM = 1,      // 0 = skip the DOMEM step
  parameter         LOG_FILE = "mem_ams.log"   // copy of every AMS line; +MEMLOG=<path> overrides
)(
  output reg          CLK,
  output reg          RST_N,
  output reg          TEST_SCAN,
  output reg          m_req_valid,
  output reg  [1:0]   m_target,
  output reg  [1:0]   m_op,
  output reg  [4:0]   m_addr,
  output reg          m_rsp_ready,
  output reg  [15:0]  m_wdata,         // -> DIN of all three memories' write drivers
  input  wire         m_req_ready,
  input  wire         m_idle,
  input  wire         m_rsp_valid,
  input  wire         m_rsp_error,
  input  wire         m_quiescent,
  input  wire [127:0] m_rdata
);
  localparam [1:0] WS = 2'b00, DA = 2'b01, DM = 2'b10;
  localparam [1:0] RD = 2'b00, WR = 2'b01, CP = 2'b10, PF = 2'b11;

  integer errors;
  reg [127:0] rd;

  // ---- log file: `out` = stdout + LOG_FILE (multichannel), or stdout only if the file fails ----
  integer logf = 0;
  integer out  = 1;
  reg [8*256-1:0] logname;
  initial begin
    if (!$value$plusargs("MEMLOG=%s", logname)) logname = LOG_FILE;
    logf = $fopen(logname);
    out  = logf | 1;
    if (logf == 0) $display("AMS WARNING: cannot open log file %0s; lines go to the simulator log only", logname);
    else $fdisplay(out, "AMS log file %0s (TCLK = %0.2f ns, DO_DOMEM = %0d)", logname, TCLK, DO_DOMEM);
  end
  always #1000 if (logf != 0) $fflush(logf);

  initial CLK = 1'b0;
  always #(TCLK/2.0) CLK = ~CLK;

  task fail(input [8*80-1:0] msg);
    begin errors = errors + 1; $fdisplay(out, "%0t AMS ERROR: %0s", $time, msg); end
  endtask

  // One command: offer at a falling edge, accepted on the next rising edge; the response is taken
  // once m_rsp_valid and m_quiescent are both high.
  task op(input [1:0] tgt, input [1:0] opc, input [4:0] addr, input [15:0] wd, input exp_err);
    integer n;
    begin
      @(negedge CLK);
      n = 0;
      while (!m_req_ready && n < 50) begin @(negedge CLK); n = n + 1; end
      if (n >= 50) fail("periph_ctrl never ready");
      m_target = tgt; m_op = opc; m_addr = addr; m_wdata = wd; m_req_valid = 1'b1;
      @(posedge CLK);
      @(negedge CLK); m_req_valid = 1'b0;
      n = 0;
      while (!(m_rsp_valid && m_quiescent) && n < 400) begin @(negedge CLK); n = n + 1; end
      if (n >= 400) begin
        $fdisplay(out, "%0t AMS ERROR: no response (tgt %0d op %0d addr %0d)", $time, tgt, opc, addr);
        errors = errors + 1;
      end
      if (m_rsp_error !== exp_err) begin
        $fdisplay(out, "%0t AMS ERROR: m_rsp_error = %b, expected %b (tgt %0d op %0d addr %0d)",
                 $time, m_rsp_error, exp_err, tgt, opc, addr);
        errors = errors + 1;
      end
      rd = m_rdata;
      m_rsp_ready = 1'b1;
      @(posedge CLK);
      @(negedge CLK); m_rsp_ready = 1'b0;
    end
  endtask

  task reset;
    begin
      RST_N = 1'b0; repeat (3) @(posedge CLK); #1 RST_N = 1'b1;
      repeat (2) @(negedge CLK);
      if (!m_idle || !m_req_ready) fail("not IDLE after reset");
    end
  endtask

  task error_then_reset(input [1:0] tgt, input [1:0] opc, input [4:0] addr);
    begin
      op(tgt, opc, addr, 16'd0, 1'b1);
      repeat (2) @(negedge CLK);
      if (m_req_ready || m_idle) fail("left HALT without reset");
      reset;
    end
  endtask

  // ---------------- test data and shadow copies ----------------
  reg  [7:0]        A   [0:1][0:15];      // U8 activations, two groups
  reg  signed [7:0] W   [0:3][0:15];      // S8 weights, four channels
  reg  [15:0]       WSH [0:31];           // what the Weight SRAM should hold
  reg  [15:0]       PUFB[0:31];           // PUF bits read at power-up
  reg  [15:0]       row, lo;
  reg  [127:0]      exp_bytes;
  integer g, j, k, q, s, i, S, acc, y, ref_y, dup, n_dist, n_ones;

  initial begin
    errors = 0;
    RST_N = 1'b0; TEST_SCAN = 1'b0;
    m_req_valid = 1'b0; m_target = WS; m_op = RD; m_addr = 5'd0; m_rsp_ready = 1'b0;
    m_wdata = 16'h0000;
    repeat (2) @(posedge CLK);
    reset;

    // 1. power-up PUF on every weight row, before any other command
    for (i = 0; i < 32; i = i + 1) begin
      op(WS, PF, i, 16'd0, 1'b0);
      PUFB[i] = rd[15:0];
      WSH[i]  = rd[15:0];
      if (^rd[15:0] === 1'bx) begin
        $fdisplay(out, "%0t AMS ERROR: PUF_EVAL row %0d returned X bits %b", $time, i, rd[15:0]);
        errors = errors + 1;
      end
      if (rd[127:16] !== 112'd0) fail("PUF_EVAL upper bits not zero");
    end
    $fdisplay(out, "%0t AMS PUF rows 0-3: %h %h %h %h", $time, PUFB[0], PUFB[1], PUFB[2], PUFB[3]);
    n_dist = 0; n_ones = 0;
    for (i = 0; i < 32; i = i + 1) begin
      $fdisplay(out, "%0t AMS PUF row %0d: %h", $time, i, PUFB[i]);
      dup = 0;
      for (k = 0; k < i; k = k + 1) if (PUFB[k] === PUFB[i]) dup = 1;
      if (dup == 0) n_dist = n_dist + 1;
      for (k = 0; k < 16; k = k + 1) if (PUFB[i][k] === 1'b1) n_ones = n_ones + 1;
    end
    $fdisplay(out, "%0t AMS PUF summary: %0d distinct row values of 32, %0d of 512 bits are 1", $time, n_dist, n_ones);
    op(WS, RD, 5'd7, 16'd0, 1'b0);
    if (rd[15:0] !== PUFB[7]) begin
      $fdisplay(out, "%0t AMS ERROR: row 7 read %h after PUF, PUF_EVAL gave %h", $time, rd[15:0], PUFB[7]);
      errors = errors + 1;
    end

    // 2. digital error paths
    error_then_reset(WS, PF, 5'd0);        // PF_LOCK
    error_then_reset(DA, CP, 5'd0);        // COMPUTE before any weight read

    // 3. weights as bit planes
    for (g = 0; g < 2; g = g + 1) for (k = 0; k < 16; k = k + 1) A[g][k] = $random;
    for (j = 0; j < 4; j = j + 1) for (k = 0; k < 16; k = k + 1) W[j][k] = $random;
    A[0][0] = 8'd255; W[0][0] = -8'sd128;  // corners
    A[1][1] = 8'd255; W[1][1] = 8'sd127;
    for (j = 0; j < 4; j = j + 1) for (q = 0; q < 8; q = q + 1) begin
      for (k = 0; k < 16; k = k + 1) row[k] = W[j][k][q];
      op(WS, WR, 8*j + q, row, 1'b0);
      WSH[8*j + q] = row;
    end
    for (i = 0; i < 32; i = i + 1) begin
      op(WS, RD, i, 16'd0, 1'b0);
      if (rd !== {112'd0, WSH[i]}) begin
        $fdisplay(out, "%0t AMS ERROR: WS row %0d read %h, wrote %h", $time, i, rd[15:0], WSH[i]);
        errors = errors + 1;
      end
    end
    $fdisplay(out, "%0t AMS Weight SRAM: 32 rows written and read back", $time);

    // 4. activations
    for (k = 0; k < 16; k = k + 1) op(DA, WR, k, {A[1][k], A[0][k]}, 1'b0);

    // 5. eight dot products through DAMEM and the Group MUX
    for (s = 0; s < 8; s = s + 1) begin
      g = s >> 2; j = s & 3; acc = 0;
      for (q = 7; q >= 0; q = q - 1) begin
        op(WS, RD, 8*j + q, 16'd0, 1'b0);
        op(DA, CP, g, 16'd0, 1'b0);
        for (k = 0; k < 16; k = k + 1) exp_bytes[8*k +: 8] = ~(A[g][k] & {8{W[j][k][q]}});
        if (rd !== exp_bytes) begin
          $fdisplay(out, "%0t AMS ERROR: slot %0d plane %0d NAND bytes %h, expected %h", $time, s, q, rd, exp_bytes);
          errors = errors + 1;
        end
        S = 0;
        for (k = 0; k < 16; k = k + 1) S = S + rd[8*k +: 8];
        acc = (q == 7) ? S : 2*acc - S;
      end
      y = acc - 4080;
      ref_y = 0;
      for (k = 0; k < 16; k = k + 1) ref_y = ref_y + $signed({1'b0, A[g][k]}) * W[j][k];
      if (y !== ref_y) begin
        $fdisplay(out, "%0t AMS ERROR: slot %0d Y = %0d, direct sum %0d", $time, s, y, ref_y);
        errors = errors + 1;
      end else
        $fdisplay(out, "%0t AMS slot %0d: Y = %0d (matches direct sum)", $time, s, y);

      // 6. store the result in DOMEM, low half then high half
      if (DO_DOMEM != 0) begin
        op(DM, WR, 2*s,     y[15:0],  1'b0);
        op(DM, WR, 2*s + 1, y[31:16], 1'b0);
      end
    end
    if (DO_DOMEM != 0) begin
      for (s = 0; s < 8; s = s + 1) begin
        op(DM, RD, 2*s, 16'd0, 1'b0);      lo = rd[15:0];
        if (rd[127:16] !== 112'd0) fail("DOMEM upper bits not zero");
        op(DM, RD, 2*s + 1, 16'd0, 1'b0);
        ref_y = 0;
        for (k = 0; k < 16; k = k + 1) ref_y = ref_y + $signed({1'b0, A[s >> 2][k]}) * W[s & 3][k];
        if ({rd[15:0], lo} !== ref_y) begin
          $fdisplay(out, "%0t AMS ERROR: DOMEM slot %0d read %h, expected %h", $time, s, {rd[15:0], lo}, ref_y);
          errors = errors + 1;
        end
      end
      $fdisplay(out, "%0t AMS DOMEM: 16 rows written and read back", $time);
    end else
      $fdisplay(out, "%0t AMS DOMEM skipped (DO_DOMEM = 0)", $time);

    if (errors == 0) $fdisplay(out, "%0t AMS PASS: periph_ctrl with Weight SRAM, DAMEM, Group MUX%0s", $time,
                              (DO_DOMEM != 0) ? ", DOMEM" : " (no DOMEM)");
    else             $fdisplay(out, "%0t AMS FAIL: %0d error(s)", $time, errors);
    if (logf != 0) $fclose(logf);
  end
endmodule
