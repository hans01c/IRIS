// mem_arrays.v - ideal (digital) stand-in for everything periph_ctrl drives:
// Weight SRAM (09) with its PUF behaviour, DAMEM (10) + Group MUX, DOMEM (12), and their periphery.
// This file becomes the verilog view of cell mem_arrays; the schematic view of the same cell is
// the transistor-level arrays, so the AMS config picks one or the other.
// Use it to bring up the AMS flow (connect rules, config, stimulus) before any transistor runs,
// and as the reference when a transistor-level run fails.
// Behaviour copied from tb/periph_ctrl/tb_periph_ctrl.v: outputs are X outside their enable windows.
`timescale 1ns/1ps

module mem_arrays (
  input  wire         CLK,
  input  wire [15:0]  m_wdata,          // write data from 07, to every write driver
  // Weight SRAM
  input  wire [31:0]  ws_wl,
  input  wire         ws_pre,
  input  wire         ws_sae,
  input  wire         ws_wdrv_en,
  input  wire [31:0]  ws_fbcut,         // per-row feedback cut (CUTB<i> = NOT ws_fbcut[i])
  input  wire         puf_eval,
  output wire [15:0]  ws_sensed,
  // DAMEM + Group MUX
  input  wire [15:0]  da_wwl,
  input  wire         da_wdrv_en,
  input  wire         da_pre,
  input  wire         da_eval,
  input  wire [15:0]  weight_lines,
  input  wire         grp_sel,
  output wire [127:0] ccu_in,
  // DOMEM
  input  wire [15:0]  dm_wwl,
  input  wire [15:0]  dm_rwl,
  input  wire         dm_pre,
  input  wire         dm_sae,
  input  wire         dm_wdrv_en,
  output wire [15:0]  dm_sensed
);
  reg [15:0] WS_MEM [0:31];
  reg [15:0] DA_MEM [0:15];
  reg [15:0] DM_MEM [0:15];
  reg [15:0] PUF_MEM [0:31];             // what each row resolves to after PUF_EVAL

  // PUF value of every row = what the nominal transistor-level run gave (reports/tb_mem_ams/
  // mem_ams.log, 11/19-11/22): no mismatch, so all 16 cells of a row agree. With the same values
  // the ideal run prints the same PUF rows and results as the transistor run, in tb_mem_ams and in
  // the whole-chip test (tb/full_chip_ams/ams, which enrolls the PUF itself and works with any values).
  // If a transistor run gives another pattern, copy it here (row 0 = the lowest 16 bits).
  localparam [511:0] PUF_ROWS = 512'h0000000000000000000000000000000000000000000000000000000000000000000000000000ffffffffffff0000ffff0000ffffffffffffffffffffffffffff; // PUF_ROWS (row 0 = bits 15:0)

  integer i;
  initial begin
    for (i = 0; i < 32; i = i + 1) begin PUF_MEM[i] = PUF_ROWS[16*i +: 16]; WS_MEM[i] = 16'h5a5a; end
  end

  function integer idx32(input [31:0] v); integer n; begin idx32 = 0; for (n = 0; n < 32; n = n + 1) if (v[n]) idx32 = n; end endfunction
  function integer idx16(input [15:0] v); integer n; begin idx16 = 0; for (n = 0; n < 16; n = n + 1) if (v[n]) idx16 = n; end endfunction
  function integer ones(input [31:0] v); integer n; begin ones = 0; for (n = 0; n < 32; n = n + 1) ones = ones + v[n]; end endfunction

  // PUF: puf_eval with the WL on wipes the row; when that row's feedback rejoins (its ws_fbcut bit
  // falls) it resolves to PUF_MEM.
  reg [31:0] prev_fbcut = 32'd0;
  reg        pf_armed = 1'b0;
  integer    pf_row = 0;
  always @(posedge CLK) begin
    prev_fbcut <= ws_fbcut;
    if (puf_eval && |ws_wl) begin WS_MEM[idx32(ws_wl)] <= 16'hxxxx; pf_row <= idx32(ws_wl); pf_armed <= 1'b1; end
    if (pf_armed && prev_fbcut[pf_row] && !ws_fbcut[pf_row]) begin WS_MEM[pf_row] <= PUF_MEM[pf_row]; pf_armed <= 1'b0; end
  end

  always @(posedge CLK) begin
    if (ws_wdrv_en && |ws_wl)  WS_MEM[idx32(ws_wl)]  <= m_wdata;
    if (da_wdrv_en && |da_wwl) DA_MEM[idx16(da_wwl)] <= m_wdata;
    if (dm_wdrv_en && |dm_wwl) DM_MEM[idx16(dm_wwl)] <= m_wdata;
  end

  assign ws_sensed = (ws_sae && ones(ws_wl) == 1) ? WS_MEM[idx32(ws_wl)] : 16'hxxxx;
  assign dm_sensed = (dm_sae && ones({16'd0, dm_rwl}) == 1) ? DM_MEM[idx16(dm_rwl)] : 16'hxxxx;

  // DAMEM cells give A AND w (dout[16k + c] = DA_MEM[k][c] & weight_lines[k]); the inverting
  // Group MUX picks columns 8g..8g+7 of every row: ccu_in[8k + p] = ~dout[16k + 8g + p].
  reg [127:0] gm;
  integer gk, gp;
  always @* begin
    for (gk = 0; gk < 16; gk = gk + 1)
      for (gp = 0; gp < 8; gp = gp + 1)
        gm[8*gk + gp] = ~(DA_MEM[gk][8*grp_sel + gp] & weight_lines[gk]);
  end
  assign ccu_in = da_eval ? gm : {128{1'bx}};
endmodule
