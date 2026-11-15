// ============================================================================
// cim_if.v -- CIM interface (block 07), ECE1388 65-nm secure CIM chip
// Version 1 (11/08). Kept only for the ccu_ci comparison (scripts/ccu_ci);
// the chip uses cim_if.v (version 2).
//
// What it does (team architecture, block 07 page of the guide):
//   * Holds exactly one memory transaction between the controller and the
//     memory periphery (block 08, periph_ctrl).
//   * Captures the command and the write data once, when the controller's
//     request is accepted, and holds them on m_* for the whole transaction.
//   * Captures the periphery response once and holds it until the controller
//     accepts it:
//       DAMEM COMPUTE : 128-bit Group MUX word -> ci_prod_data (to the CCU)
//       DOMEM READ    : low half -> LO_REG, high half -> raw_data (to post)
//
// FSM:  IDLE --A--> ISSUE --B--> WAIT --C--> RESP --D--> IDLE
//         A = ci_req_fire, B = m_req_fire, C = m_rsp_fire, D = ci_rsp_fire
//       An error response, once accepted (D), goes to HALT instead of IDLE.
//       invalidate_job goes to HALT from any state. Only RST_N leaves HALT.
//       Illegal commands, and a DOMEM high-half read without a low-half read
//       just before it, are rejected locally: IDLE --A--> RESP with
//       ci_rsp_error = 1, and nothing is sent to the periphery.
//
// Legal commands (target / op):
//   WS READ, WS WRITE, DAMEM WRITE, DAMEM COMPUTE, DOMEM READ, DOMEM WRITE
//   m_addr : WS = ws_addr, DAMEM WRITE = {0, da_row}, COMPUTE = {0000, g},
//            DOMEM = {0, dm_addr}; dm_addr = {slot, half}, half 0 = low 16
//   m_wdata: WS = host_w_data, DAMEM = fmt_row_data,
//            DOMEM = ccu_acc[15:0] (half 0) or ccu_acc[31:16] (half 1)
//
// Storage: CMD_REG 9 + DATA_REG 128 + LO_REG 16 + STATE_REG 3
//          + ERROR_REG + LOW_PENDING + RAW_VALID_REG = 159 bits.
// Reset: synchronous, active-low RST_N (team spec). TEST_SCAN = 1 holds every
// register and forces every valid / ready output low.
// ============================================================================

`default_nettype none   // a typo in a net name becomes a compile error

module cim_if (
    input  wire         CLK,
    input  wire         RST_N,          // synchronous, active-low (team spec)
    input  wire         TEST_SCAN,      // 1 = test mode: hold all registers
    input  wire         job_init,       // new job: clear RAW_VALID_REG, LOW_PENDING
    input  wire         invalidate_job, // controller fault: go to HALT
    // controller
    input  wire         ci_req_valid,
    input  wire [1:0]   ci_target,      // 00 WS / 01 DAMEM / 10 DOMEM
    input  wire [1:0]   ci_op,          // 00 READ / 01 WRITE / 10 COMPUTE
    output wire         ci_req_ready,
    output wire         ci_idle,
    output wire         ci_rsp_valid,
    output wire         ci_rsp_error,
    input  wire         ci_rsp_ready,
    // AGU addresses and data sources (sampled only at A)
    input  wire [4:0]   ws_addr,
    input  wire [3:0]   da_row,
    input  wire [3:0]   dm_addr,        // {slot[2:0], half}
    input  wire         g,              // COMPUTE group: m_addr = {4'b0000, g}
    input  wire [15:0]  host_w_data,
    input  wire [15:0]  fmt_row_data,
    input  wire [31:0]  ccu_acc,
    // CCU / post-processing
    output wire [127:0] ci_prod_data,   // 16 raw NAND bytes, held until accepted
    output wire         ci_prod_valid,
    output wire [31:0]  raw_data,       // {high half, low half} of a DOMEM read
    output wire         raw_valid,
    // memory periphery (block 08)
    output wire         m_req_valid,
    input  wire         m_req_ready,
    input  wire         m_idle,
    output wire [1:0]   m_target,
    output wire [1:0]   m_op,
    output wire [4:0]   m_addr,         // held for the whole transaction (grp_sel = m_addr[0])
    output wire [15:0]  m_wdata,
    input  wire         m_rsp_valid,
    input  wire         m_rsp_error,
    input  wire         m_quiescent,
    input  wire [127:0] m_rdata,
    output wire         m_rsp_ready
);

    localparam [2:0] IDLE = 3'd0, ISSUE = 3'd1, WAIT = 3'd2, RESP = 3'd3, HALT = 3'd4;
    localparam [1:0] T_WS = 2'b00, T_DA = 2'b01, T_DM = 2'b10;
    localparam [1:0] OP_RD = 2'b00, OP_WR = 2'b01, OP_CMP = 2'b10;

    reg [2:0]   STATE_REG;
    reg [8:0]   CMD_REG;        // {target[1:0], op[1:0], addr[4:0]}
    reg [127:0] DATA_REG;
    reg [15:0]  LO_REG;
    reg         ERROR_REG;
    reg         LOW_PENDING;    // a good DOMEM low-half read was the last command
    reg         RAW_VALID_REG;  // raw_data holds a complete 32-bit result (not "RAW_VALID": Calibre LVS ignores case, so it would be the same name as port raw_valid)

    wire run = RST_N & ~TEST_SCAN;

    // ------------------------------------------------------------------
    // 1. Handshake events
    // ------------------------------------------------------------------
    wire ci_req_fire = ci_req_valid & ci_req_ready;   // A
    wire m_req_fire  = m_req_valid  & m_req_ready;    // B
    wire m_rsp_fire  = m_rsp_valid  & m_rsp_ready;    // C
    wire ci_rsp_fire = ci_rsp_valid & ci_rsp_ready;   // D

    // ------------------------------------------------------------------
    // 2. Decode of the incoming command (used only at A)
    // ------------------------------------------------------------------
    wire in_ws    = (ci_target == T_WS);
    wire in_da    = (ci_target == T_DA);
    wire in_dm    = (ci_target == T_DM);
    wire in_legal = (in_ws & ((ci_op == OP_RD) | (ci_op == OP_WR)))  |
                    (in_da & ((ci_op == OP_WR) | (ci_op == OP_CMP))) |
                    (in_dm & ((ci_op == OP_RD) | (ci_op == OP_WR)));
    wire in_hi_read = in_dm & (ci_op == OP_RD) & dm_addr[0];
    wire in_reject  = ~in_legal | (in_hi_read & ~LOW_PENDING);

    wire [4:0]  in_addr  = in_ws ? ws_addr :
                           in_dm ? {1'b0, dm_addr} :
                           (ci_op == OP_CMP) ? {4'b0000, g} : {1'b0, da_row};
    wire [15:0] in_wdata = in_ws ? host_w_data :
                           in_da ? fmt_row_data :
                           (dm_addr[0] ? ccu_acc[31:16] : ccu_acc[15:0]);

    // ------------------------------------------------------------------
    // 3. Decode of the held command
    // ------------------------------------------------------------------
    wire [1:0] cmd_target  = CMD_REG[8:7];
    wire [1:0] cmd_op      = CMD_REG[6:5];
    wire       cmd_half    = CMD_REG[0];
    wire       cmd_compute = (cmd_target == T_DA) & (cmd_op == OP_CMP);
    wire       cmd_read    = (cmd_op == OP_RD);
    wire       cmd_dm_read = (cmd_target == T_DM) & cmd_read;

    // ------------------------------------------------------------------
    // 4. Outputs (all from registers, plus m_idle / m_quiescent)
    // ------------------------------------------------------------------
    assign ci_idle       = run & (STATE_REG == IDLE) & m_idle;
    assign ci_req_ready  = ci_idle;
    assign m_req_valid   = run & (STATE_REG == ISSUE);
    assign m_rsp_ready   = run & (STATE_REG == WAIT) & m_quiescent;
    assign ci_rsp_valid  = run & (STATE_REG == RESP);   // never masked by invalidate_job
    assign ci_rsp_error  = ci_rsp_valid & ERROR_REG;
    assign ci_prod_valid = ci_rsp_valid & ~ERROR_REG & cmd_compute;
    assign ci_prod_data  = ci_prod_valid ? DATA_REG : 128'd0;
    assign raw_valid     = run & RAW_VALID_REG & (STATE_REG != HALT);
    assign raw_data      = raw_valid ? {DATA_REG[15:0], LO_REG} : 32'd0;

    assign m_target = cmd_target;
    assign m_op     = cmd_op;
    assign m_addr   = CMD_REG[4:0];
    assign m_wdata  = DATA_REG[15:0];

    // ------------------------------------------------------------------
    // 5. State and data registers
    //    Each register changes only on its own accepted event (A or C),
    //    so WAIT never re-sends the command and RESP never re-captures.
    // ------------------------------------------------------------------
    // synopsys sync_set_reset "RST_N"
    always @(posedge CLK) begin
        if (!RST_N) begin
            STATE_REG   <= IDLE;
            CMD_REG     <= 9'd0;
            DATA_REG    <= 128'd0;
            LO_REG      <= 16'd0;
            ERROR_REG   <= 1'b0;
            LOW_PENDING <= 1'b0;
            RAW_VALID_REG   <= 1'b0;
        end else if (!TEST_SCAN) begin
            if (invalidate_job) begin
                STATE_REG   <= HALT;
                LOW_PENDING <= 1'b0;
                RAW_VALID_REG   <= 1'b0;
            end else begin
                case (STATE_REG)
                    IDLE: begin
                        if (ci_req_fire) begin                       // A
                            CMD_REG   <= {ci_target, ci_op, in_addr};
                            DATA_REG  <= (ci_op == OP_WR) ? {112'd0, in_wdata} : 128'd0;
                            RAW_VALID_REG <= 1'b0;                       // any new request
                            if (!in_hi_read) LOW_PENDING <= 1'b0;    // low and high must be back to back
                            ERROR_REG <= in_reject;
                            STATE_REG <= in_reject ? RESP : ISSUE;
                        end else if (job_init) begin
                            ERROR_REG   <= 1'b0;
                            LOW_PENDING <= 1'b0;
                            RAW_VALID_REG   <= 1'b0;
                        end
                    end
                    ISSUE: begin
                        if (m_req_fire) STATE_REG <= WAIT;           // B
                    end
                    WAIT: begin
                        if (m_rsp_fire) begin                        // C
                            STATE_REG <= RESP;
                            ERROR_REG <= m_rsp_error;
                            if (m_rsp_error) begin
                                LOW_PENDING <= 1'b0;
                            end else if (cmd_compute) begin
                                DATA_REG <= m_rdata;                 // all 128 bits
                            end else if (cmd_dm_read & ~cmd_half) begin
                                LO_REG      <= m_rdata[15:0];
                                LOW_PENDING <= 1'b1;
                            end else if (cmd_dm_read & cmd_half) begin
                                DATA_REG    <= {112'd0, m_rdata[15:0]};
                                RAW_VALID_REG   <= 1'b1;
                                LOW_PENDING <= 1'b0;
                            end else if (cmd_read) begin             // WS READ
                                DATA_REG <= {112'd0, m_rdata[15:0]};
                            end
                            // WRITE: DATA_REG keeps the write data
                        end
                    end
                    RESP: begin
                        if (ci_rsp_fire)                             // D
                            STATE_REG <= ERROR_REG ? HALT : IDLE;
                    end
                    HALT: begin
                        STATE_REG <= HALT;                           // only RST_N leaves
                    end
                    default: begin
                        STATE_REG <= HALT;
                    end
                endcase
            end
        end
    end

endmodule

`default_nettype wire
