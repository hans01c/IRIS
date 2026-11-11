// periph_ctrl.v - B08 WL drivers, pulse sequencing and memory periphery (RTL control part)
//
// Owner: Hans (B08 shared with Irene). Spec: docs/cim-chip-guide/blocks/wl-driver.js,
// drawing docs/architecture/08-wl-driver/, phase table CIMModel.PH / CIMModel.CTRL in site/model.js.
//
// Status (2026-11-10): behavioural RTL + self-checking testbench (tb/periph_ctrl/tb_periph_ctrl.v)
// pass in Questa FSE. Block synthesis scripts: scripts/periph_ctrl/ (not run yet;
// APR happens with the whole digital top).
// Phase durations are placeholders (all 1 clock) until the custom
// WL / precharge / sense circuits are characterized; the custom drivers themselves are not here.
//
// One CI transaction at a time:
//   IDLE --accept--> PREP -> GAP -> ACCESS -> [SENSE -> CAPTURE] -> RELEASE -> RECOVER -> RESP -> IDLE
//   READ / COMPUTE use all seven phases, WRITE skips SENSE and CAPTURE.
//   An illegal command (or COMPUTE before a weight row was captured) goes straight to RESP with
//   m_rsp_error = 1 and touches no array; once the CI accepts that response the block sits in HALT
//   until RST_N.
//
// Legal commands (target / op encodings shared with cim_if.v):
//   target 00 WS (Weight SRAM 32x16)   op 00 READ, 01 WRITE        addr[4:0] = row 0..31
//   target 01 DA (DAMEM 16x16)         op 01 WRITE                 addr[4:0] = {0, row[3:0]}
//                                      op 10 COMPUTE               addr[4:0] = {0000, g}
//   target 10 DM (DOMEM 16x16)         op 00 READ, 01 WRITE        addr[4:0] = {0, row[3:0]}
//
// Array controls are registered phase qualifiers (CTRL_Q) ANDed with the target and the
// address decode; the CI holds target/op/addr/wdata stable from ISSUE until the next request,
// so a wordline never comes from a changing raw decode.
//
// Write data does not pass through this block: the top level wires cim_if.m_wdata[15:0] straight
// to the Weight SRAM, DAMEM ({A1[k], A0[k]}) and DOMEM write drivers; this block only enables
// them (ws/da/dm_wdrv_en) during the write phases. (Keeps 64 feed-through pins off the block.) Everything that reaches an array is
// forced low while TEST_SCAN = 1 so scan shifting cannot fire a wordline or a write driver.
//
// Stored bits: PH_STATE 4 + PH_COUNT CW + CTRL_Q 7 + W_HOLD 16 + RET_HOLD 128 + W_VALID + ERROR_Q
//            = 157 + CW (matches the wl-driver.js budget).
`timescale 1ns/1ps
`default_nettype none   // a typo in a net name becomes a compile error

module periph_ctrl #(
  parameter integer CW = 4,                     // phase counter width; every duration must be 1..2^CW
  // Phase durations in clocks, one nibble per phase: {RECOVER, RELEASE, SENSE, ACCESS, GAP, PREP}.
  // CAPTURE is always 1 clock. SENSE is ignored for writes. Placeholders until characterization.
  parameter [23:0] T_WS_RD = 24'h111111,
  parameter [23:0] T_WS_WR = 24'h111111,
  parameter [23:0] T_DA_WR = 24'h111111,
  parameter [23:0] T_DA_CP = 24'h111111,
  parameter [23:0] T_DM_RD = 24'h111111,
  parameter [23:0] T_DM_WR = 24'h111111
)(
  input  wire         CLK,
  input  wire         RST_N,                    // synchronous, active-low (top-level synchronizer)
  input  wire         TEST_SCAN,                // enter only while idle or in reset

  // ---- CI side (cim_if.v) ----
  input  wire         m_req_valid,              // ISSUE: one-clock offer
  input  wire [1:0]   m_target,                 // held for the whole transaction
  input  wire [1:0]   m_op,
  input  wire [4:0]   m_addr,
  output wire         m_req_ready,
  output wire         m_idle,
  output wire         m_rsp_valid,              // held in RESP until m_rsp_ready
  output wire         m_rsp_error,
  output wire         m_quiescent,              // recovery done, every qualifier off
  output wire [127:0] m_rdata,                  // {112'b0, W_HOLD} | RET_HOLD | 0
  input  wire         m_rsp_ready,

  // ---- Weight SRAM local periphery (B09) ----
  output wire [31:0]  ws_wl,                    // one-hot0 row wordline (read or write)
  output wire         ws_pre,                   // bitline precharge / equalize
  output wire         ws_sae,                   // sense enable
  output wire         ws_wdrv_en,               // BL/BLB write drivers
  input  wire [15:0]  ws_sensed,                // sense-amp outputs, valid while ws_sae

  // ---- DAMEM local periphery (B10) ----
  output wire [15:0]  da_wwl,                   // one-hot0 write wordline
  output wire         da_wdrv_en,
  output wire         da_pre,                   // only if the 3T NAND path needs a precharge
  output wire         da_eval,                  // compute window (da_compute); never writes storage
  output wire [15:0]  weight_lines,             // W_HOLD through 16 buffers, masked if !W_VALID
  output wire         grp_sel,                  // Group MUX select = held m_addr[0]
  input  wire [127:0] ccu_in,                   // Group MUX output, valid while da_eval

  // ---- DOMEM local periphery (B12) ----
  output wire [15:0]  dm_wwl,                   // port-A write wordline
  output wire [15:0]  dm_rwl,                   // port-B read wordline
  output wire         dm_pre,                   // port-B precharge
  output wire         dm_sae,
  output wire         dm_wdrv_en,
  input  wire [15:0]  dm_sensed
);

  // ---------------- encodings ----------------
  localparam [1:0] TGT_WS = 2'b00, TGT_DA = 2'b01, TGT_DM = 2'b10;
  localparam [1:0] OP_RD  = 2'b00, OP_WR  = 2'b01, OP_CP  = 2'b10;

  localparam [3:0] BOOT = 4'd0, IDLE = 4'd1, PREP = 4'd2, GAP = 4'd3, ACCESS = 4'd4, SENSE = 4'd5,
                   CAPTURE = 4'd6, RELEASE = 4'd7, RECOVER = 4'd8, RESP = 4'd9, HALT = 4'd10;

  // CTRL_Q bit positions: {CAP, EVAL, SAE, RWL, WWL, WDRV, PRE}
  localparam integer B_PRE = 0, B_WDRV = 1, B_WWL = 2, B_RWL = 3, B_SAE = 4, B_EVAL = 5, B_CAP = 6;

  // ---------------- state ----------------
  reg [3:0]    PH_STATE;
  reg [CW-1:0] PH_COUNT;
  reg [6:0]    CTRL_Q;
  reg [15:0]   W_HOLD;
  reg [127:0]  RET_HOLD;
  reg          W_VALID;
  reg          ERROR_Q;

  wire run = RST_N && !TEST_SCAN;

  // ---------------- command decode (fields are held by the CI) ----------------
  wire is_ws = (m_target == TGT_WS);
  wire is_da = (m_target == TGT_DA);
  wire is_dm = (m_target == TGT_DM);
  wire is_rd = (m_op == OP_RD);
  wire is_wr = (m_op == OP_WR);
  wire is_cp = (m_op == OP_CP);

  wire cmd_ok = (is_ws && (is_rd || is_wr))
             || (is_da && is_wr && !m_addr[4])
             || (is_da && is_cp && (m_addr[4:1] == 4'd0))
             || (is_dm && (is_rd || is_wr) && !m_addr[4]);
  wire cmd_err = !cmd_ok || (is_da && is_cp && !W_VALID);   // no evaluation before a weight capture

  // Duration of the current phase for the held command
  wire [23:0] t_sel = is_ws ? (is_wr ? T_WS_WR : T_WS_RD)
                    : is_da ? (is_cp ? T_DA_CP : T_DA_WR)
                    :         (is_wr ? T_DM_WR : T_DM_RD);

  function [3:0] dur;                            // clocks for phase ph, from the selected table
    input [3:0]  ph;
    input [23:0] t;
    begin
      case (ph)
        PREP:    dur = t[3:0];
        GAP:     dur = t[7:4];
        ACCESS:  dur = t[11:8];
        SENSE:   dur = t[15:12];
        RELEASE: dur = t[19:16];
        RECOVER: dur = t[23:20];
        default: dur = 4'd1;                     // CAPTURE and anything else
      endcase
    end
  endfunction

  wire [3:0] n_cur  = dur(PH_STATE, t_sel);
  wire       last   = (PH_COUNT == n_cur[CW-1:0] - 1'b1);

  wire req_fire = m_req_valid && m_req_ready;
  wire rsp_fire = m_rsp_valid && m_rsp_ready;

  // ---------------- next state ----------------
  reg [3:0] st_d;
  always @* begin
    st_d = PH_STATE;
    case (PH_STATE)
      BOOT:    st_d = IDLE;
      IDLE:    if (req_fire) st_d = cmd_err ? RESP : PREP;
      PREP:    if (last) st_d = GAP;
      GAP:     if (last) st_d = ACCESS;
      ACCESS:  if (last) st_d = is_wr ? RELEASE : SENSE;
      SENSE:   if (last) st_d = CAPTURE;
      CAPTURE:           st_d = RELEASE;
      RELEASE: if (last) st_d = RECOVER;
      RECOVER: if (last) st_d = RESP;
      RESP:    if (rsp_fire) st_d = ERROR_Q ? HALT : IDLE;
      HALT:              st_d = HALT;            // only RST_N leaves
      default:           st_d = HALT;            // illegal encoding: park safely
    endcase
  end

  // Qualifiers for the phase being entered (CIMModel.CTRL); registered so they line up with PH_STATE
  reg [6:0] ctrl_d;
  always @* begin
    ctrl_d = 7'd0;
    if (is_wr) begin                              // WRITE: data driven before, during and after WL
      case (st_d)
        PREP, GAP, RELEASE: ctrl_d[B_WDRV] = 1'b1;
        ACCESS:             begin ctrl_d[B_WDRV] = 1'b1; ctrl_d[B_WWL] = 1'b1; end
        default: ;
      endcase
    end else if (is_cp) begin                     // DAMEM COMPUTE
      case (st_d)
        PREP:          ctrl_d[B_PRE]  = 1'b1;
        ACCESS, SENSE: ctrl_d[B_EVAL] = 1'b1;
        CAPTURE:       begin ctrl_d[B_EVAL] = 1'b1; ctrl_d[B_CAP] = 1'b1; end
        default: ;
      endcase
    end else begin                                // READ (Weight SRAM or DOMEM)
      case (st_d)
        PREP:    ctrl_d[B_PRE] = 1'b1;
        ACCESS:  ctrl_d[B_RWL] = 1'b1;
        SENSE:   begin ctrl_d[B_RWL] = 1'b1; ctrl_d[B_SAE] = 1'b1; end
        CAPTURE: begin ctrl_d[B_RWL] = 1'b1; ctrl_d[B_SAE] = 1'b1; ctrl_d[B_CAP] = 1'b1; end
        default: ;
      endcase
    end
    if (st_d == BOOT || st_d == IDLE || st_d == RESP || st_d == HALT) ctrl_d = 7'd0;
  end

  // ---------------- registers ----------------
  always @(posedge CLK) begin
    if (!RST_N) begin
      PH_STATE <= BOOT;
      PH_COUNT <= {CW{1'b0}};
      CTRL_Q   <= 7'd0;
      W_HOLD   <= 16'd0;
      RET_HOLD <= 128'd0;
      W_VALID  <= 1'b0;
      ERROR_Q  <= 1'b0;
    end else begin
      PH_STATE <= st_d;
      CTRL_Q   <= ctrl_d;
      if (st_d != PH_STATE)                                           // clear on phase entry
        PH_COUNT <= {CW{1'b0}};
      else if (PH_STATE >= PREP && PH_STATE <= RECOVER)              // count only in timed phases
        PH_COUNT <= PH_COUNT + 1'b1;

      if (PH_STATE == IDLE && req_fire) begin
        ERROR_Q <= cmd_err;
        if (cmd_err || (is_ws && is_wr)) W_VALID <= 1'b0;             // a weight write may change the row
      end

      // CAPTURE: sample while SAE / EVAL are still on; exactly once per transaction
      if (PH_STATE == CAPTURE) begin
        if (is_ws) begin
          W_HOLD  <= ws_sensed;
          W_VALID <= 1'b1;
        end else if (is_dm)
          RET_HOLD <= {112'd0, dm_sensed};
        else
          RET_HOLD <= ccu_in;                                         // sixteen raw NAND bytes
      end
    end
  end

  // ---------------- CI handshake outputs ----------------
  assign m_idle      = (PH_STATE == IDLE);
  assign m_req_ready = m_idle && run;
  assign m_rsp_valid = run && (PH_STATE == RESP);
  assign m_rsp_error = m_rsp_valid && ERROR_Q;
  assign m_quiescent = ((PH_STATE == IDLE) || (PH_STATE == RESP) || (PH_STATE == HALT)) && (CTRL_Q == 7'd0);
  assign m_rdata     = (!m_rsp_valid || ERROR_Q || is_wr) ? 128'd0
                     : is_ws ? {112'd0, W_HOLD}
                     :         RET_HOLD;

  // ---------------- array controls ----------------
  wire pre  = run && CTRL_Q[B_PRE];
  wire wdrv = run && CTRL_Q[B_WDRV];
  wire wwl  = run && CTRL_Q[B_WWL];
  wire rwl  = run && CTRL_Q[B_RWL];
  wire sae  = run && CTRL_Q[B_SAE];
  wire eval = run && CTRL_Q[B_EVAL];

  wire [31:0] row32 = 32'd1 << m_addr;           // decode of the held address
  wire [15:0] row16 = 16'd1 << m_addr[3:0];

  assign ws_wl      = (is_ws && (wwl || rwl)) ? row32 : 32'd0;   // 8T FBC cell in normal SRAM mode
  assign ws_pre     = is_ws && pre;
  assign ws_sae     = is_ws && sae;
  assign ws_wdrv_en = is_ws && wdrv;

  assign da_wwl     = (is_da && wwl) ? row16 : 16'd0;
  assign da_wdrv_en = is_da && wdrv;
  assign da_pre     = is_da && pre;
  assign da_eval    = is_da && eval;
  assign weight_lines = (run && W_VALID) ? W_HOLD : 16'd0;
  assign grp_sel    = m_addr[0];

  assign dm_wwl     = (is_dm && wwl) ? row16 : 16'd0;
  assign dm_rwl     = (is_dm && rwl) ? row16 : 16'd0;
  assign dm_pre     = is_dm && pre;
  assign dm_sae     = is_dm && sae;
  assign dm_wdrv_en = is_dm && wdrv;

endmodule

`default_nettype wire
