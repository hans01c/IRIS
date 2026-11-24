// periph_ctrl.v - B08 WL drivers, pulse sequencing and memory periphery (RTL control part)
//
// Owner: Hans (B08 shared with Irene). Spec: docs/cim-chip-guide/blocks/wl-driver.js,
// drawing docs/architecture/08-wl-driver/, phase table CIMModel.PH / CIMModel.CTRL in site/model.js,
// PUF cell sequence in docs/cim-chip-guide/blocks/weight-sram.js.
//
// Status (2026-11-16): behavioural RTL + self-checking testbench (tb/periph_ctrl/tb_periph_ctrl.v)
// pass in Questa FSE, including PUF_EVAL (wl-driver.js tasks 1-2, added 11/11) and the per-row
// feedback cut ws_fbcut[31:0] (11/16, replaces the single puf_fbcut; to be agreed with Alex).
// Block synthesis scripts: scripts/periph_ctrl/ (not run yet; APR happens with the whole digital top).
// Phase durations are placeholders (all 1 clock) until the custom WL / precharge / sense circuits
// are characterized; the custom drivers themselves are not here.
//
// One CI transaction at a time:
//   IDLE --accept--> PREP -> GAP -> ACCESS -> [SENSE -> CAPTURE] -> RELEASE -> RECOVER -> RESP -> IDLE
//   READ / COMPUTE use all seven phases, WRITE skips SENSE and CAPTURE.
//   PUF_EVAL runs four PUF phases first, then the same seven phases as a READ:
//     PF_CUT -> PF_EVAL -> PF_HOLD -> PF_JOIN -> PREP -> ... -> CAPTURE -> RELEASE -> RECOVER
//   An illegal command (or COMPUTE before a weight row was captured, or PUF_EVAL after the PUF
//   lock) goes straight to RESP with m_rsp_error = 1 and touches no array; once the CI accepts that
//   response the block sits in HALT until RST_N.
//
// Legal commands (target / op encodings shared with cim_if.v):
//   target 00 WS (Weight SRAM 32x16)   op 00 READ, 01 WRITE        addr[4:0] = row 0..31
//                                      op 11 PUF_EVAL              addr[4:0] = row 0..31
//   target 01 DA (DAMEM 16x16)         op 01 WRITE                 addr[4:0] = {0, row[3:0]}
//                                      op 10 COMPUTE               addr[4:0] = {0000, g}
//   target 10 DM (DOMEM 16x16)         op 00 READ, 01 WRITE        addr[4:0] = {0, row[3:0]}
//
// PUF_EVAL (power-up key generation, one weight-SRAM row per command):
//   PF_CUT   ws_fbcut[row] = 1                cut that row's cell feedback (its CUTB = 0)
//   PF_EVAL  ws_fbcut[row] = 1, puf_eval = 1  row WL on; the write drivers pull BL and BLB low
//                                             (ws_wdrv_en stays off), wiping the stored data
//   PF_HOLD  ws_fbcut[row] = 1                WL off first
//   PF_JOIN  all off                          reconnect; each cell falls to its mismatch value
//   CUTB is per row (11/16): only the row under evaluation is cut, so the other 31 rows keep their
//   feedback and never hold data dynamically, and each CUTB line carries one row (16 cells) instead
//   of all 512. ws_fbcut uses the same decode as ws_wl; one inverting custom driver per row makes
//   CUTB<i> = NOT ws_fbcut[i], so CUTB is 1 for every row in reset, scan and normal operation.
//   then a normal read of the same row. The 16 bits go to RET_HOLD[15:0] (never W_HOLD), and
//   accepting PUF_EVAL clears W_VALID because the row's weights are gone.
//   PF_LOCK: once any non-PUF command has been accepted, PUF_EVAL errors until reset
//   (07 blocks it as well, so there are two locks).
//
// Array controls are registered phase qualifiers (CTRL_Q) ANDed with the target and the
// address decode; the CI holds target/op/addr/wdata stable from ISSUE until the next request,
// so a wordline never comes from a changing raw decode. Everything that reaches an array is
// forced low while TEST_SCAN = 1 so scan shifting cannot fire a wordline or a write driver.
//
// Write data does not pass through this block: the top level wires cim_if.m_wdata[15:0] straight
// to the Weight SRAM, DAMEM ({A1[k], A0[k]}) and DOMEM write drivers; this block only enables
// them (ws/da/dm_wdrv_en) during the write phases. (Keeps 64 feed-through pins off the block.)
//
// Stored bits: PH_STATE 4 + PH_COUNT CW + CTRL_Q 9 + W_HOLD 16 + RET_HOLD 128 + W_VALID + ERROR_Q
//            + PF_LOCK = 160 + CW (wl-driver.js budget 157 + CW, plus 2 PUF qualifiers and PF_LOCK).
`timescale 1ns/1ps
`default_nettype none   // a typo in a net name becomes a compile error

module periph_ctrl #(
  parameter integer CW = 4,                     // phase counter width; every duration must be 1..2^CW
  // Phase durations in clocks, one nibble per phase: {RECOVER, RELEASE, SENSE, ACCESS, GAP, PREP}.
  // CAPTURE is always 1 clock. SENSE is ignored for writes. Placeholders until characterization.
  parameter [23:0] T_WS_RD = 24'h111111,        // also the read part of PUF_EVAL
  parameter [23:0] T_WS_WR = 24'h111111,
  parameter [23:0] T_DA_WR = 24'h111111,
  parameter [23:0] T_DA_CP = 24'h111111,
  parameter [23:0] T_DM_RD = 24'h111111,
  parameter [23:0] T_DM_WR = 24'h111111,
  // PUF phases, one nibble each: {PF_JOIN, PF_HOLD, PF_EVAL, PF_CUT}. Placeholders; Alex's cell
  // simulation needs CUTB low for about 1.4 ns and WL on for about 1.0 ns.
  parameter [15:0] T_WS_PF = 16'h1111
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
  output wire [31:0]  ws_wl,                    // one-hot0 row wordline (read, write or PUF eval)
  output wire         ws_pre,                   // bitline precharge / equalize
  output wire         ws_sae,                   // sense enable
  output wire         ws_wdrv_en,               // BL/BLB write drivers
  output wire [31:0]  ws_fbcut,                 // one-hot0; 1 = cut row i's feedback (CUTB<i> = 0); PUF_EVAL only
  output wire         puf_eval,                 // 1 = write drivers pull BL and BLB low; only with ws_fbcut on that row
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
  localparam [1:0] OP_RD  = 2'b00, OP_WR  = 2'b01, OP_CP  = 2'b10, OP_PF = 2'b11;

  localparam [3:0] BOOT = 4'd0, IDLE = 4'd1, PREP = 4'd2, GAP = 4'd3, ACCESS = 4'd4, SENSE = 4'd5,
                   CAPTURE = 4'd6, RELEASE = 4'd7, RECOVER = 4'd8, RESP = 4'd9, HALT = 4'd10,
                   PF_CUT = 4'd11, PF_EVAL = 4'd12, PF_HOLD = 4'd13, PF_JOIN = 4'd14;

  // CTRL_Q bit positions: {PEVAL, FBCUT, CAP, EVAL, SAE, RWL, WWL, WDRV, PRE}
  localparam integer B_PRE = 0, B_WDRV = 1, B_WWL = 2, B_RWL = 3, B_SAE = 4, B_EVAL = 5, B_CAP = 6,
                     B_FBCUT = 7, B_PEVAL = 8;

  // ---------------- state ----------------
  reg [3:0]    PH_STATE;
  reg [CW-1:0] PH_COUNT;
  reg [8:0]    CTRL_Q;
  reg [15:0]   W_HOLD;
  reg [127:0]  RET_HOLD;
  reg          W_VALID;
  reg          ERROR_Q;
  reg          PF_LOCK;                          // set by the first non-PUF command after reset

  wire run = RST_N && !TEST_SCAN;

  // ---------------- command decode (fields are held by the CI) ----------------
  wire is_ws = (m_target == TGT_WS);
  wire is_da = (m_target == TGT_DA);
  wire is_dm = (m_target == TGT_DM);
  wire is_rd = (m_op == OP_RD);
  wire is_wr = (m_op == OP_WR);
  wire is_cp = (m_op == OP_CP);
  wire is_pf = (m_op == OP_PF);

  wire cmd_ok = (is_ws && (is_rd || is_wr || is_pf))
             || (is_da && is_wr && !m_addr[4])
             || (is_da && is_cp && (m_addr[4:1] == 4'd0))
             || (is_dm && (is_rd || is_wr) && !m_addr[4]);
  wire cmd_err = !cmd_ok
              || (is_da && is_cp && !W_VALID)                       // no evaluation before a weight capture
              || (is_ws && is_pf && PF_LOCK);                       // PUF only before any other command

  // Duration of the current phase for the held command
  wire [23:0] t_sel = is_ws ? (is_wr ? T_WS_WR : T_WS_RD)          // PUF_EVAL reads with T_WS_RD
                    : is_da ? (is_cp ? T_DA_CP : T_DA_WR)
                    :         (is_wr ? T_DM_WR : T_DM_RD);

  function [3:0] dur;                            // clocks for phase ph, from the selected tables
    input [3:0]  ph;
    input [23:0] t;
    input [15:0] tp;
    begin
      case (ph)
        PREP:    dur = t[3:0];
        GAP:     dur = t[7:4];
        ACCESS:  dur = t[11:8];
        SENSE:   dur = t[15:12];
        RELEASE: dur = t[19:16];
        RECOVER: dur = t[23:20];
        PF_CUT:  dur = tp[3:0];
        PF_EVAL: dur = tp[7:4];
        PF_HOLD: dur = tp[11:8];
        PF_JOIN: dur = tp[15:12];
        default: dur = 4'd1;                     // CAPTURE and anything else
      endcase
    end
  endfunction

  wire [3:0] n_cur  = dur(PH_STATE, t_sel, T_WS_PF);
  wire       last   = (PH_COUNT == n_cur[CW-1:0] - 1'b1);
  wire       timed  = (PH_STATE >= PREP && PH_STATE <= RECOVER) || (PH_STATE >= PF_CUT);

  wire req_fire = m_req_valid && m_req_ready;
  wire rsp_fire = m_rsp_valid && m_rsp_ready;

  // ---------------- next state ----------------
  reg [3:0] st_d;
  always @* begin
    st_d = PH_STATE;
    case (PH_STATE)
      BOOT:    st_d = IDLE;
      IDLE:    if (req_fire) st_d = cmd_err ? RESP : (is_pf ? PF_CUT : PREP);
      PF_CUT:  if (last) st_d = PF_EVAL;
      PF_EVAL: if (last) st_d = PF_HOLD;
      PF_HOLD: if (last) st_d = PF_JOIN;
      PF_JOIN: if (last) st_d = PREP;            // then an ordinary read of the same row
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
  reg [8:0] ctrl_d;
  always @* begin
    ctrl_d = 9'd0;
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
    end else begin                                // READ (Weight SRAM or DOMEM), and PUF_EVAL
      case (st_d)
        PF_CUT, PF_HOLD: ctrl_d[B_FBCUT] = 1'b1;  // WL falls (PF_HOLD) before the feedback rejoins
        PF_EVAL:  begin ctrl_d[B_FBCUT] = 1'b1; ctrl_d[B_PEVAL] = 1'b1; end
        PREP:     ctrl_d[B_PRE] = 1'b1;
        ACCESS:   ctrl_d[B_RWL] = 1'b1;
        SENSE:    begin ctrl_d[B_RWL] = 1'b1; ctrl_d[B_SAE] = 1'b1; end
        CAPTURE:  begin ctrl_d[B_RWL] = 1'b1; ctrl_d[B_SAE] = 1'b1; ctrl_d[B_CAP] = 1'b1; end
        default: ;                                // PF_JOIN: everything off while the cell resolves
      endcase
    end
    if (st_d == BOOT || st_d == IDLE || st_d == RESP || st_d == HALT) ctrl_d = 9'd0;
  end

  // ---------------- registers ----------------
  // The pragma tells Design Compiler that RST_N is the reset (every other team RTL file has it).
  // Without it DC merged the reset into the PH_COUNT increment logic (D = NOT(PH_COUNT[1] OR
  // NOT PH_COUNT[1]) during reset): correct in silicon, but in a gate-level simulation the
  // power-up X never clears (11/24 post-synthesis failure). With it, DC (tcbn65gplus) maps RST_N
  // onto the clear pin CN of every flip-flop, so in the netlist the reset asserts without a clock;
  // RST_N comes from the top-level synchronizer, so it still releases on a clock edge.
  // synopsys sync_set_reset "RST_N"
  always @(posedge CLK) begin
    if (!RST_N) begin
      PH_STATE <= BOOT;
      PH_COUNT <= {CW{1'b0}};
      CTRL_Q   <= 9'd0;
      W_HOLD   <= 16'd0;
      RET_HOLD <= 128'd0;
      W_VALID  <= 1'b0;
      ERROR_Q  <= 1'b0;
      PF_LOCK  <= 1'b0;
    end else begin
      PH_STATE <= st_d;
      CTRL_Q   <= ctrl_d;
      if (st_d != PH_STATE)                                           // clear on phase entry
        PH_COUNT <= {CW{1'b0}};
      else if (timed)                                                 // count only in timed phases
        PH_COUNT <= PH_COUNT + 1'b1;

      if (PH_STATE == IDLE && req_fire) begin
        ERROR_Q <= cmd_err;
        if (cmd_err || (is_ws && (is_wr || is_pf))) W_VALID <= 1'b0; // a weight write or PUF wipes the row
        if (!(is_ws && is_pf)) PF_LOCK <= 1'b1;                       // normal operation has begun
      end

      // CAPTURE: sample while SAE / EVAL are still on; exactly once per transaction
      if (PH_STATE == CAPTURE) begin
        if (is_ws && is_pf)
          RET_HOLD <= {112'd0, ws_sensed};                            // PUF bits never reach W_HOLD
        else if (is_ws) begin
          W_HOLD  <= ws_sensed;
          W_VALID <= 1'b1;
        end else if (is_dm)
          RET_HOLD <= {112'd0, dm_sensed};
        else
          RET_HOLD <= ccu_in;                                         // sixteen NAND bytes
      end
    end
  end

  // ---------------- CI handshake outputs ----------------
  assign m_idle      = (PH_STATE == IDLE);
  assign m_req_ready = m_idle && run;
  assign m_rsp_valid = run && (PH_STATE == RESP);
  assign m_rsp_error = m_rsp_valid && ERROR_Q;
  assign m_quiescent = ((PH_STATE == IDLE) || (PH_STATE == RESP) || (PH_STATE == HALT)) && (CTRL_Q == 9'd0);
  assign m_rdata     = (!m_rsp_valid || ERROR_Q || is_wr) ? 128'd0
                     : (is_ws && !is_pf) ? {112'd0, W_HOLD}
                     :                     RET_HOLD;

  // ---------------- array controls ----------------
  wire pre   = run && CTRL_Q[B_PRE];
  wire wdrv  = run && CTRL_Q[B_WDRV];
  wire wwl   = run && CTRL_Q[B_WWL];
  wire rwl   = run && CTRL_Q[B_RWL];
  wire sae   = run && CTRL_Q[B_SAE];
  wire eval  = run && CTRL_Q[B_EVAL];
  wire fbcut = run && CTRL_Q[B_FBCUT];
  wire peval = run && CTRL_Q[B_PEVAL];

  wire [31:0] row32 = 32'd1 << m_addr;           // decode of the held address
  wire [15:0] row16 = 16'd1 << m_addr[3:0];

  assign ws_wl      = (is_ws && (wwl || rwl || peval)) ? row32 : 32'd0;   // one WL per 8T FBC row
  assign ws_pre     = is_ws && pre;
  assign ws_sae     = is_ws && sae;
  assign ws_wdrv_en = is_ws && wdrv;
  assign ws_fbcut   = (is_ws && fbcut) ? row32 : 32'd0;                   // only the row being evaluated
  assign puf_eval   = is_ws && peval;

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
