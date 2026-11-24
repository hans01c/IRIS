// tb_periph_ctrl.v - self-checking testbench for rtl/periph_ctrl.v (B08)
//
// The testbench plays the CIM interface (one transaction at a time, fields held after ISSUE)
// and replaces the three arrays with behavioural stubs whose sense / product outputs are X
// outside their enable windows, so a capture at the wrong clock shows up as an X mismatch.
//
// Checks:
//   - every legal command: data, error flag and latency (fire-to-response clocks)
//   - all 32 weight rows, 16 DAMEM rows, 16 DOMEM rows written and read back
//   - eight full U8 x S8 dot products through the real NAND / Group MUX path, using the CCU
//     recurrence (ACC = S7, ACC = 2*ACC - Sq, Y = ACC - 4080) against the direct sum
//   - illegal commands and COMPUTE before a weight capture: error, no array activity, HALT
//   - response backpressure, TEST_SCAN gating, weight write clears the weight lines
//   - PUF_EVAL on all 32 rows at power-up: the Weight SRAM stub wipes the row while puf_eval and
//     the WL are on, and resolves it to a fixed per-chip fingerprint only when the feedback rejoins,
//     so a wrong PUF phase order reads X or the old weights; the bits come back in m_rdata[15:0],
//     the weight lines stay masked, and PUF_EVAL errors after any other command (PF_LOCK)
//   - per-clock invariants: one-hot0 wordlines, one target at a time, no precharge with an
//     open wordline or write driver, controls off while quiescent / responding / in scan,
//     write data still driven after the write wordline falls, weight lines stable during compute,
//     per-row feedback cut ws_fbcut one-hot0 and only on the addressed row (the other 31 rows keep
//     their feedback), puf_eval only while its wordline row is cut, never with a write driver,
//     precharge or sense enable, and the wordline off before the feedback rejoins
//
// Run (Questa):  vlib work; vlog rtl/periph_ctrl.v tb/periph_ctrl/tb_periph_ctrl.v; vsim -c tb_periph_ctrl -do "run -all"
//   add +define+SLOW to vlog to run with non-unit phase durations.
`timescale 1ns/1ps
`default_nettype none

module tb_periph_ctrl;

`ifdef SLOW
  localparam [23:0] T_WS_RD = 24'h213231, T_WS_WR = 24'h121312, T_DA_WR = 24'h311221,
                    T_DA_CP = 24'h122132, T_DM_RD = 24'h132213, T_DM_WR = 24'h212131;
  localparam [15:0] T_WS_PF = 16'h2131;
`else
  localparam [23:0] T_WS_RD = 24'h111111, T_WS_WR = 24'h111111, T_DA_WR = 24'h111111,
                    T_DA_CP = 24'h111111, T_DM_RD = 24'h111111, T_DM_WR = 24'h111111;
  localparam [15:0] T_WS_PF = 16'h1111;
`endif

  localparam [1:0] WS = 2'b00, DA = 2'b01, DM = 2'b10;
  localparam [1:0] RD = 2'b00, WR = 2'b01, CP = 2'b10, PF = 2'b11;

  reg CLK = 1'b0, RST_N = 1'b0, TEST_SCAN = 1'b0;
  always #5 CLK = ~CLK;

  reg         m_req_valid = 1'b0, m_rsp_ready = 1'b0;
  reg [1:0]   m_target = 2'b00, m_op = 2'b00;
  reg [4:0]   m_addr = 5'd0;
  reg [15:0]  m_wdata = 16'd0;
  wire        m_req_ready, m_idle, m_rsp_valid, m_rsp_error, m_quiescent;
  wire [127:0] m_rdata;

  wire [31:0] ws_wl;   wire ws_pre, ws_sae, ws_wdrv_en;   wire [15:0] ws_sensed;   wire [31:0] ws_fbcut;   wire puf_eval;
  wire [15:0] da_wwl;  wire da_wdrv_en, da_pre, da_eval;  wire [15:0] weight_lines;
  wire        grp_sel; wire [127:0] ccu_in;
  wire [15:0] dm_wwl, dm_rwl; wire dm_pre, dm_sae, dm_wdrv_en; wire [15:0] dm_sensed;

  // Parameters are overridden only for +define+SLOW: a synthesized netlist has none.
`ifdef SLOW
  periph_ctrl #(.CW(4), .T_WS_RD(T_WS_RD), .T_WS_WR(T_WS_WR), .T_DA_WR(T_DA_WR),
                .T_DA_CP(T_DA_CP), .T_DM_RD(T_DM_RD), .T_DM_WR(T_DM_WR), .T_WS_PF(T_WS_PF)) dut (
`else
  periph_ctrl dut (
`endif
    .CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN),
    .m_req_valid(m_req_valid), .m_target(m_target), .m_op(m_op), .m_addr(m_addr),
    .m_req_ready(m_req_ready), .m_idle(m_idle), .m_rsp_valid(m_rsp_valid), .m_rsp_error(m_rsp_error),
    .m_quiescent(m_quiescent), .m_rdata(m_rdata), .m_rsp_ready(m_rsp_ready),
    .ws_wl(ws_wl), .ws_pre(ws_pre), .ws_sae(ws_sae), .ws_wdrv_en(ws_wdrv_en), .ws_sensed(ws_sensed),
    .ws_fbcut(ws_fbcut), .puf_eval(puf_eval),
    .da_wwl(da_wwl), .da_wdrv_en(da_wdrv_en), .da_pre(da_pre), .da_eval(da_eval),
    .weight_lines(weight_lines), .grp_sel(grp_sel), .ccu_in(ccu_in),
    .dm_wwl(dm_wwl), .dm_rwl(dm_rwl), .dm_pre(dm_pre), .dm_sae(dm_sae), .dm_wdrv_en(dm_wdrv_en),
    .dm_sensed(dm_sensed)
  );

  integer errors = 0;
  task fail(input [8*96-1:0] msg); begin errors = errors + 1; $display("%0t ERROR: %0s", $time, msg); end endtask

  // ---------------- array stubs ----------------
  // Write data comes straight from the CI's m_wdata, as at the top level (not through the DUT).
  reg [15:0] WS_MEM [0:31];
  reg [15:0] DA_MEM [0:15];
  reg [15:0] DM_MEM [0:15];

  function integer idx32(input [31:0] v); integer i; begin idx32 = 0; for (i = 0; i < 32; i = i + 1) if (v[i]) idx32 = i; end endfunction
  function integer idx16(input [15:0] v); integer i; begin idx16 = 0; for (i = 0; i < 16; i = i + 1) if (v[i]) idx16 = i; end endfunction
  function integer ones(input [31:0] v); integer i; begin ones = 0; for (i = 0; i < 32; i = i + 1) ones = ones + v[i]; end endfunction

  // PUF model of the 8T FBC cell: puf_eval with the WL on wipes the row (QX/QBX pulled to 0);
  // when that row's feedback rejoins (its ws_fbcut bit falls), every cell in it falls to its
  // mismatch value PUF_MEM (fixed per chip). A wrong row or order reads X or the old weights.
  reg [15:0] PUF_MEM [0:31];
  reg [31:0] prev_fbcut = 32'd0;
  reg        pf_armed = 1'b0;
  integer    pf_row = 0;
  always @(posedge CLK) begin
    prev_fbcut <= ws_fbcut;
    if (puf_eval && |ws_wl) begin WS_MEM[idx32(ws_wl)] <= 16'hxxxx; pf_row <= idx32(ws_wl); pf_armed <= 1'b1; end
    if (pf_armed && prev_fbcut[pf_row] && !ws_fbcut[pf_row]) begin WS_MEM[pf_row] <= PUF_MEM[pf_row]; pf_armed <= 1'b0; end
  end

  always @(posedge CLK) begin
    if (ws_wdrv_en && |ws_wl) WS_MEM[idx32(ws_wl)] <= m_wdata;
    if (da_wdrv_en && |da_wwl) DA_MEM[idx16(da_wwl)] <= m_wdata;
    if (dm_wdrv_en && |dm_wwl) DM_MEM[idx16(dm_wwl)] <= m_wdata;
  end

  assign ws_sensed = (ws_sae && ones(ws_wl) == 1) ? WS_MEM[idx32(ws_wl)] : 16'hxxxx;
  assign dm_sensed = (dm_sae && ones({16'd0, dm_rwl}) == 1) ? DM_MEM[idx16(dm_rwl)] : 16'hxxxx;

  // DAMEM 9T NAND outputs, then Group MUX: dout[16k + 8g + p] = ~(A_g[k]_p & w_k)
  reg [127:0] gm;
  integer gk, gp;                              // own loop variables: this block re-runs at any time
  always @* begin
    for (gk = 0; gk < 16; gk = gk + 1)
      for (gp = 0; gp < 8; gp = gp + 1)
        gm[8*gk + gp] = ~(DA_MEM[gk][8*grp_sel + gp] & weight_lines[gk]);
  end
  assign ccu_in = da_eval ? gm : {128{1'bx}};

  // ---------------- per-clock invariants (sampled mid-cycle) ----------------
  wire ws_any = |ws_wl || ws_pre || ws_sae || ws_wdrv_en || |ws_fbcut || puf_eval;
  wire da_any = |da_wwl || da_wdrv_en || da_pre || da_eval;
  wire dm_any = |dm_wwl || |dm_rwl || dm_pre || dm_sae || dm_wdrv_en;
  wire any_ctrl = ws_any || da_any || dm_any;

  reg        expect_quiet = 1'b0;           // set while an illegal command is in flight
  reg        prev_wwl = 1'b0;
  reg        prev_eval = 1'b0;
  reg [15:0] eval_lines = 16'd0;
  reg        prev_fb_n = 1'b0, prev_pe_n = 1'b0;   // PUF qualifiers one clock earlier

  always @(negedge CLK) if (RST_N) begin
    if (ones(ws_wl) > 1 || ones({16'd0, da_wwl}) > 1 || ones({16'd0, dm_wwl}) > 1 || ones({16'd0, dm_rwl}) > 1)
      fail("wordline not one-hot0");
    if (ws_any + da_any + dm_any > 1) fail("more than one array active");
    if (ws_pre && (|ws_wl || ws_wdrv_en)) fail("WS precharge overlaps wordline/write driver");
    if (dm_pre && (|dm_rwl || |dm_wwl || dm_wdrv_en)) fail("DM precharge overlaps wordline/write driver");
    if (da_pre && (|da_wwl || da_eval || da_wdrv_en)) fail("DA precharge overlaps write/eval");
    if (m_quiescent && any_ctrl) fail("controls active while quiescent");
    if (m_rsp_valid && any_ctrl) fail("controls active while a response is held");
    if (TEST_SCAN && (any_ctrl || m_req_ready || m_rsp_valid)) fail("activity during TEST_SCAN");
    if (expect_quiet && any_ctrl) fail("array touched by an illegal command");
    // write data must still be driven in the clock after the write wordline falls
    if (prev_wwl && !(|ws_wl || |da_wwl || |dm_wwl) && !(ws_wdrv_en || da_wdrv_en || dm_wdrv_en))
      fail("write driver released with the wordline");
    if (da_eval && prev_eval && weight_lines !== eval_lines) fail("weight lines changed during compute");
    if (ones(ws_fbcut) > 1) fail("feedback cut on more than one row");
    if (|ws_fbcut && ws_fbcut !== (32'd1 << m_addr)) fail("feedback cut on a row other than the addressed one");
    if (puf_eval && !(|(ws_fbcut & ws_wl))) fail("puf_eval without the feedback cut on its wordline row");
    if (puf_eval && (ws_wdrv_en || ws_pre || ws_sae)) fail("puf_eval with a write driver, precharge or sense");
    if (puf_eval && ones(ws_wl) != 1) fail("puf_eval without exactly one wordline");
    if (prev_fb_n && !(|ws_fbcut) && (prev_pe_n || |ws_wl)) fail("feedback rejoined before the wordline fell");
    prev_fb_n  <= |ws_fbcut;
    prev_pe_n  <= puf_eval;
    prev_wwl   <= (|ws_wl && ws_wdrv_en) || |da_wwl || |dm_wwl;
    prev_eval  <= da_eval;
    eval_lines <= weight_lines;
  end

  // ---------------- CI driver ----------------
  function integer dsum(input [23:0] t, input wr);    // phase clocks + 1 RESP clock
    begin
      dsum = t[3:0] + t[7:4] + t[11:8] + t[19:16] + t[23:20] + 1;
      if (!wr) dsum = dsum + t[15:12] + 1;              // SENSE + CAPTURE
    end
  endfunction
  function integer pfsum(input [15:0] t);            // the four PUF phases before the read
    pfsum = t[3:0] + t[7:4] + t[11:8] + t[15:12];
  endfunction
  function [23:0] tsel(input [1:0] tgt, input [1:0] opc);
    tsel = (tgt == WS) ? ((opc == WR) ? T_WS_WR : T_WS_RD)
         : (tgt == DA) ? ((opc == CP) ? T_DA_CP : T_DA_WR)
         :               ((opc == WR) ? T_DM_WR : T_DM_RD);
  endfunction

  reg [127:0] rd;
  integer lat;

  // One transaction. hold = clocks the CI keeps m_rsp_ready low after the response appears.
  task op(input [1:0] tgt, input [1:0] opc, input [4:0] addr, input [15:0] wd, input exp_err, input integer hold);
    integer n, h, exp_lat;
    reg [127:0] first;
    begin
      @(negedge CLK);
      while (!m_req_ready) @(negedge CLK);
      m_target = tgt; m_op = opc; m_addr = addr; m_wdata = wd; m_req_valid = 1'b1;
      expect_quiet = exp_err;
      @(posedge CLK);                                    // ISSUE: accepted on this edge
      @(negedge CLK); m_req_valid = 1'b0;
      n = 1;
      while (!m_rsp_valid) begin @(negedge CLK); n = n + 1; if (n > 200) begin fail("no response"); disable op; end end
      first = m_rdata;
      for (h = 0; h < hold; h = h + 1) begin
        @(negedge CLK); n = n + 1;
        if (!m_rsp_valid || m_rdata !== first) fail("response not held under backpressure");
      end
      m_rsp_ready = m_quiescent;
      if (!m_quiescent) fail("RESP without quiescent");
      if (m_rsp_error !== exp_err) fail("unexpected m_rsp_error");
      rd = m_rdata;
      @(posedge CLK);                                    // response accepted
      @(negedge CLK); m_rsp_ready = 1'b0; expect_quiet = 1'b0;
      lat = n;
      exp_lat = exp_err ? 1 + hold : dsum(tsel(tgt, opc), opc == WR) + hold + ((opc == PF) ? pfsum(T_WS_PF) : 0);
      if (lat != exp_lat) begin
        $display("%0t ERROR: latency %0d, expected %0d (tgt %0d op %0d)", $time, lat, exp_lat, tgt, opc);
        errors = errors + 1;
      end
    end
  endtask

  task reset; begin
    RST_N = 1'b0; repeat (3) @(posedge CLK); #1 RST_N = 1'b1;
    @(negedge CLK); if (m_idle) fail("IDLE without BOOT");
    @(negedge CLK); if (!m_idle || !m_req_ready) fail("not IDLE after BOOT");
  end endtask

  task expect_halt; integer i; begin
    for (i = 0; i < 4; i = i + 1) begin @(negedge CLK); if (m_req_ready || m_idle) fail("left HALT without reset"); end
  end endtask

  // ---------------- test data ----------------
  reg  [7:0]  A [0:1][0:15];                 // U8 activations, two groups
  reg  signed [7:0] W [0:3][0:15];           // S8 weights, four channels
  reg  [15:0] row;
  integer g, j, k, q, s, i, S, acc, y, ref_y;
  reg [127:0] exp_bytes;

  initial begin
    reset;

    // TEST_SCAN in IDLE: nothing accepted, nothing driven
    @(negedge CLK); TEST_SCAN = 1'b1; repeat (3) @(negedge CLK); TEST_SCAN = 1'b0;
    // After scan the state is undefined: once scan is inserted, TEST_SCAN shifts the scan chain into
    // every flip-flop (the RTL only gates the outputs; the 11/24 block netlist has no scan yet).
    // A real chip resets after scan as well, so reset here too.
    reset;

    // ---- power-up PUF: PUF_EVAL on every weight row, before any other command ----
    for (i = 0; i < 32; i = i + 1) begin PUF_MEM[i] = $random; WS_MEM[i] = 16'h5a5a; end
    for (i = 0; i < 32; i = i + 1) begin
      op(WS, PF, i, 16'd0, 1'b0, (i == 3) ? 2 : 0);   // one under backpressure
      if (rd !== {112'd0, PUF_MEM[i]}) fail("PUF_EVAL bits mismatch");
      @(negedge CLK); if (weight_lines !== 16'd0) fail("weight lines driven after PUF_EVAL");
    end
    op(WS, RD, 5'd7, 16'd0, 1'b0, 0);                  // the row now holds its PUF value
    if (rd !== {112'd0, PUF_MEM[7]}) fail("row does not keep its PUF value");
    op(WS, PF, 5'd0, 16'd0, 1'b1, 0); expect_halt; reset;   // PF_LOCK: PUF after any other command
    op(DA, PF, 5'd0, 16'd0, 1'b1, 0); expect_halt; reset;   // op 11 is legal only for the Weight SRAM
    op(DM, PF, 5'd0, 16'd0, 1'b1, 0); expect_halt; reset;
    op(2'b11, PF, 5'd0, 16'd0, 1'b1, 0); expect_halt; reset;

    // COMPUTE straight after reset: no weight captured yet
    op(DA, CP, 5'd0, 16'd0, 1'b1, 0); expect_halt; reset;

    // ---- random operands; weight rows as bit planes: bit k of row 8j+q = bit q of W[j][k] ----
    for (g = 0; g < 2; g = g + 1) for (k = 0; k < 16; k = k + 1) A[g][k] = $random;
    for (j = 0; j < 4; j = j + 1) for (k = 0; k < 16; k = k + 1) W[j][k] = $random;
    A[0][0] = 8'd255; W[0][0] = -8'sd128;    // corners
    A[1][1] = 8'd255; W[1][1] = 8'sd127;

    for (j = 0; j < 4; j = j + 1) for (q = 0; q < 8; q = q + 1) begin
      for (k = 0; k < 16; k = k + 1) row[k] = W[j][k][q];
      op(WS, WR, 8*j + q, row, 1'b0, 0);
    end
    for (i = 0; i < 32; i = i + 1) begin
      op(WS, RD, i, 16'd0, 1'b0, (i == 5) ? 4 : 0);   // one read under backpressure
      if (rd !== {112'd0, WS_MEM[i]}) fail("weight readback mismatch");
    end
    for (k = 0; k < 16; k = k + 1) op(DA, WR, k, {A[1][k], A[0][k]}, 1'b0, 0);
    for (k = 0; k < 16; k = k + 1) if (DA_MEM[k] !== {A[1][k], A[0][k]}) fail("DAMEM row mismatch");

    // ---- eight dot products, slot s = 4g + j, through the NAND / Group MUX path ----
    for (s = 0; s < 8; s = s + 1) begin
      g = s >> 2; j = s & 3; acc = 0;
      for (q = 7; q >= 0; q = q - 1) begin
        op(WS, RD, 8*j + q, 16'd0, 1'b0, 0);
        op(DA, CP, g, 16'd0, 1'b0, (s == 3 && q == 2) ? 3 : 0);
        for (k = 0; k < 16; k = k + 1) exp_bytes[8*k +: 8] = ~(A[g][k] & {8{W[j][k][q]}});
        if (rd !== exp_bytes) fail("NAND bytes mismatch");
        S = 0;
        for (k = 0; k < 16; k = k + 1) S = S + rd[8*k +: 8];
        if (S < 0 || S > 4080) fail("plane sum outside 0..4080");
        acc = (q == 7) ? S : 2*acc - S;
      end
      y = acc - 4080;
      ref_y = 0;
      for (k = 0; k < 16; k = k + 1) ref_y = ref_y + $signed({1'b0, A[g][k]}) * W[j][k];
      if (y !== ref_y) begin $display("%0t ERROR: slot %0d Y=%0d ref=%0d", $time, s, y, ref_y); errors = errors + 1; end
      else $display("slot %0d: Y = %0d (matches direct sum)", s, y);
      op(DM, WR, 2*s,     y[15:0],  1'b0, 0);   // low half, then high half
      op(DM, WR, 2*s + 1, y[31:16], 1'b0, 0);
    end
    for (s = 0; s < 8; s = s + 1) begin
      op(DM, RD, 2*s, 16'd0, 1'b0, 0);     row = rd[15:0]; if (rd[127:16] !== 112'd0) fail("DOMEM upper bits not zero");
      op(DM, RD, 2*s + 1, 16'd0, 1'b0, 0);
      ref_y = 0; for (k = 0; k < 16; k = k + 1) ref_y = ref_y + $signed({1'b0, A[s >> 2][k]}) * W[s & 3][k];
      if ({rd[15:0], row} !== ref_y) fail("DOMEM readback of a result mismatch");
    end

    // ---- a weight write drops the weight lines until the next weight read ----
    op(WS, RD, 0, 16'd0, 1'b0, 0);
    @(negedge CLK); if (weight_lines !== WS_MEM[0]) fail("weight lines do not follow W_HOLD");
    op(WS, WR, 0, WS_MEM[0], 1'b0, 0);
    @(negedge CLK); if (weight_lines !== 16'd0) fail("weight lines not masked after a weight write");
    op(DA, CP, 0, 16'd0, 1'b1, 0); expect_halt; reset;   // COMPUTE after a weight write: error

    // ---- illegal commands: each errors, touches nothing, then HALT ----
    op(WS, CP, 5'd0, 16'd0, 1'b1, 0); expect_halt; reset;
    op(DA, RD, 5'd0, 16'd0, 1'b1, 0); expect_halt; reset;
    op(DM, CP, 5'd0, 16'd0, 1'b1, 0); expect_halt; reset;
    op(2'b11, RD, 5'd0, 16'd0, 1'b1, 2); expect_halt; reset;   // error response under backpressure
    op(DA, WR, 5'h10, 16'd0, 1'b1, 0); expect_halt; reset;
    op(DM, RD, 5'h10, 16'd0, 1'b1, 0); expect_halt; reset;
    op(WS, RD, 5'd1, 16'd0, 1'b0, 0);                          // valid weight, then a bad group address
    op(DA, CP, 5'h02, 16'd0, 1'b1, 0); expect_halt; reset;

    repeat (3) @(negedge CLK);
    if (errors == 0) $display("PASS: tb_periph_ctrl (%0s phase durations)", `ifdef SLOW "non-unit" `else "unit" `endif);
    else             $display("FAIL: tb_periph_ctrl, %0d errors", errors);
    $finish;
  end

endmodule

`default_nettype wire
