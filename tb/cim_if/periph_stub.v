// ============================================================================
// periph_stub.v -- behavioural model of the memory periphery (block 08) and
// the three memory arrays, for testing cim_if.v. Simulation only.
//
// Same CI-side ports as periph_ctrl.v. One request at a time:
//   IDLE --m_req_fire--> BUSY (1..6 clocks) --> RESP (m_rsp_valid = 1)
//   RESP --m_rsp_fire--> CLEAN (1..3 clocks, m_idle = 0) --> IDLE
// In RESP, m_quiescent can stay low for 0..2 clocks after m_rsp_valid rises,
// so the CI must wait for it. m_req_ready drops at random (about 1 clock in 4).
// With stall_en = 0 every wait is the shortest and m_req_ready never drops.
//
// Array models (logical, no timing):
//   WS    32 x 16 : WRITE stores m_wdata and clears W_VALID; READ loads
//                   W_HOLD (the 16 weight lines) and sets W_VALID.
//                   PUF_EVAL (op 11, version 2): the row resolves to its
//                   PUF value puf_pat(row) (the old data is gone), the
//                   reply is that value, and W_VALID is cleared.
//                   PF_LOCK: after any non-PUF command, PUF_EVAL errors
//                   until reset (same rule as periph_ctrl.v).
//   DAMEM 16 x 16 : row k = {A1[k], A0[k]}; WRITE stores m_wdata.
//                   COMPUTE (g = m_addr[0]) returns 16 NAND bytes,
//                   byte k = ~(Ag[k] & {8{W_HOLD[k]}}); needs W_VALID.
//   DOMEM 16 x 16 : WRITE stores m_wdata; READ returns it in m_rdata[15:0].
// Errors: inject_err = 1 when a request is accepted, COMPUTE without W_VALID,
// PUF_EVAL after PF_LOCK, or an illegal command. An error changes no array
// and clears W_VALID.
// Protocol checks (perr counts them, each prints a PERR line):
//   m_req_valid dropped or command changed before acceptance; command not
//   held until the response is accepted; a new request while busy;
//   m_rsp_ready while m_quiescent = 0; an illegal command at the periphery.
// ============================================================================
`timescale 1ns/1ps

module periph_stub #(
    parameter integer SEED = 8
)(
    input  wire         CLK,
    input  wire         RST_N,
    input  wire         TEST_SCAN,
    // CI side (same names as periph_ctrl.v)
    input  wire         m_req_valid,
    input  wire [1:0]   m_target,
    input  wire [1:0]   m_op,
    input  wire [4:0]   m_addr,
    input  wire [15:0]  m_wdata,
    output wire         m_req_ready,
    output wire         m_idle,
    input  wire         m_rsp_ready,
    output wire         m_rsp_valid,
    output wire         m_rsp_error,
    output wire         m_quiescent,
    output wire [127:0] m_rdata,
    output wire         grp_sel,
    // test controls
    input  wire         stall_en,       // 1 = random waits
    input  wire         inject_err      // 1 = answer this request with an error
);

    localparam [1:0] S_IDLE = 2'd0, S_BUSY = 2'd1, S_RESP = 2'd2, S_CLEAN = 2'd3;
    localparam [1:0] T_WS = 2'b00, T_DA = 2'b01, T_DM = 2'b10;
    localparam [1:0] OP_RD = 2'b00, OP_WR = 2'b01, OP_CMP = 2'b10, OP_PF = 2'b11;

    // power-up value of each weight-SRAM row (a fixed, made-up PUF)
    function [15:0] puf_pat;
        input [4:0] r;
        reg   [31:0] t;
        begin
            t       = (32'd40503 * ({27'd0, r} + 32'd1)) ^ (32'h0000_3F0F >> r[3:0]);
            puf_pat = t[15:0] ^ {t[7:0], t[15:8]};
        end
    endfunction

    reg [15:0]  ws_mem [0:31];
    reg [15:0]  da_mem [0:15];
    reg [15:0]  dm_mem [0:15];
    reg [15:0]  W_HOLD;
    reg         W_VALID;
    reg         PF_LOCK;

    reg [1:0]   st;
    reg [2:0]   cnt;
    reg         req_stall;
    reg [1:0]   c_t, c_op;          // command latched at m_req_fire
    reg [4:0]   c_addr;
    reg [15:0]  c_wdata;
    reg         c_err;
    reg         rsp_err;
    reg [127:0] rdata;

    // previous-edge values for the "hold until accepted" check
    reg         p_pend;
    reg [1:0]   p_t, p_op;
    reg [4:0]   p_addr;
    reg [15:0]  p_wdata;

    integer     seed;
    integer     perr;               // protocol errors seen
    integer     n_req;              // accepted requests
    integer     n_rsp;              // accepted responses
    integer     n_puf;              // accepted PUF_EVAL requests
    integer     k;
    reg [127:0] word;

    wire run = RST_N & ~TEST_SCAN;
    assign m_idle      = (st == S_IDLE);
    assign m_req_ready = run & m_idle & ~req_stall;
    assign m_rsp_valid = run & (st == S_RESP);
    assign m_rsp_error = m_rsp_valid & rsp_err;
    assign m_quiescent = (st == S_IDLE) | (st == S_CLEAN) | ((st == S_RESP) & (cnt == 3'd0));
    assign m_rdata     = m_rsp_valid ? rdata : 128'd0;
    assign grp_sel     = m_addr[0];

    wire req_fire = m_req_valid & m_req_ready;
    wire rsp_fire = m_rsp_valid & m_rsp_ready;
    wire legal = ((m_target == T_WS) & ((m_op == OP_RD) | (m_op == OP_WR) | (m_op == OP_PF))) |
                 ((m_target == T_DA) & ((m_op == OP_WR) | (m_op == OP_CMP))) |
                 ((m_target == T_DM) & ((m_op == OP_RD) | (m_op == OP_WR)));

    initial begin
        seed  = SEED;
        perr  = 0;
        n_req = 0;
        n_rsp = 0;
        n_puf = 0;
        for (k = 0; k < 32; k = k + 1) ws_mem[k] = 16'd0;
        for (k = 0; k < 16; k = k + 1) begin
            da_mem[k] = 16'd0;
            dm_mem[k] = 16'd0;
        end
    end

    always @(posedge CLK) begin
        if (!RST_N) begin
            st        <= S_IDLE;
            cnt       <= 3'd0;
            req_stall <= 1'b0;
            W_HOLD    <= 16'd0;
            W_VALID   <= 1'b0;
            PF_LOCK   <= 1'b0;
            rsp_err   <= 1'b0;
            rdata     <= 128'd0;
            p_pend    <= 1'b0;
        end else if (!TEST_SCAN) begin
            // ---- protocol checks on the values seen just before this edge
            if (p_pend && !(m_req_valid === 1'b1 && m_target === p_t && m_op === p_op &&
                            m_addr === p_addr && m_wdata === p_wdata)) begin
                perr = perr + 1;
                $display("PERR t=%0t m_req_valid dropped or command changed before acceptance", $time);
            end
            if ((st == S_BUSY || st == S_RESP) &&
                !(m_target === c_t && m_op === c_op && m_addr === c_addr && m_wdata === c_wdata)) begin
                perr = perr + 1;
                $display("PERR t=%0t command not held until the response was accepted", $time);
            end
            if (st != S_IDLE && m_req_valid === 1'b1) begin
                perr = perr + 1;
                $display("PERR t=%0t new request while the periphery is busy", $time);
            end
            if (m_rsp_ready === 1'b1 && !m_quiescent) begin
                perr = perr + 1;
                $display("PERR t=%0t m_rsp_ready while m_quiescent = 0", $time);
            end
            p_pend  <= m_req_valid & ~m_req_ready;
            p_t     <= m_target;
            p_op    <= m_op;
            p_addr  <= m_addr;
            p_wdata <= m_wdata;

            req_stall <= stall_en ? (({$random(seed)} % 4) == 0) : 1'b0;

            case (st)
                S_IDLE: begin
                    if (req_fire) begin
                        n_req = n_req + 1;
                        c_t     <= m_target;
                        c_op    <= m_op;
                        c_addr  <= m_addr;
                        c_wdata <= m_wdata;
                        c_err   <= inject_err | ~legal |
                                   ((m_target == T_DA) & (m_op == OP_CMP) & ~W_VALID) |
                                   ((m_target == T_WS) & (m_op == OP_PF) & PF_LOCK);
                        if (m_op == OP_PF) n_puf = n_puf + 1;
                        else               PF_LOCK <= 1'b1;
                        if (!legal) begin
                            perr = perr + 1;
                            $display("PERR t=%0t illegal command reached the periphery", $time);
                        end
                        cnt <= stall_en ? ({$random(seed)} % 6) : 3'd0;
                        st  <= S_BUSY;
                    end
                end
                S_BUSY: begin
                    if (cnt != 3'd0) begin
                        cnt <= cnt - 3'd1;
                    end else begin
                        // ---- do the operation
                        word = 128'd0;
                        if (c_err) begin
                            W_VALID <= 1'b0;
                        end else begin
                            case ({c_t, c_op})
                                {T_WS, OP_WR}: begin
                                    ws_mem[c_addr] <= c_wdata;
                                    W_VALID        <= 1'b0;
                                end
                                {T_WS, OP_RD}: begin
                                    W_HOLD  <= ws_mem[c_addr];
                                    W_VALID <= 1'b1;
                                    word    = {112'd0, ws_mem[c_addr]};
                                end
                                {T_WS, OP_PF}: begin
                                    ws_mem[c_addr] <= puf_pat(c_addr);
                                    W_VALID        <= 1'b0;
                                    word           = {112'd0, puf_pat(c_addr)};
                                end
                                {T_DA, OP_WR}: begin
                                    da_mem[c_addr[3:0]] <= c_wdata;
                                end
                                {T_DA, OP_CMP}: begin
                                    for (k = 0; k < 16; k = k + 1)
                                        word[8*k +: 8] = ~((c_addr[0] ? da_mem[k][15:8] : da_mem[k][7:0])
                                                           & {8{W_HOLD[k]}});
                                end
                                {T_DM, OP_WR}: begin
                                    dm_mem[c_addr[3:0]] <= c_wdata;
                                end
                                {T_DM, OP_RD}: begin
                                    word = {112'd0, dm_mem[c_addr[3:0]]};
                                end
                                default: begin
                                    word = 128'd0;
                                end
                            endcase
                        end
                        rsp_err <= c_err;
                        rdata   <= word;
                        cnt     <= stall_en ? ({$random(seed)} % 3) : 3'd0;   // m_quiescent delay
                        st      <= S_RESP;
                    end
                end
                S_RESP: begin
                    if (rsp_fire) begin
                        n_rsp = n_rsp + 1;
                        cnt <= stall_en ? ({$random(seed)} % 3) : 3'd0;
                        st  <= S_CLEAN;
                    end else if (cnt != 3'd0) begin
                        cnt <= cnt - 3'd1;
                    end
                end
                S_CLEAN: begin
                    if (cnt != 3'd0) cnt <= cnt - 3'd1;
                    else             st  <= S_IDLE;
                end
            endcase
        end
    end

endmodule
