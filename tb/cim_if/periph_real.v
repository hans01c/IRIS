// ============================================================================
// periph_real.v -- block 08 as built (Hans's periph_ctrl.v) plus behavioural
// models of the three arrays and the Group MUX, with the same ports as
// periph_stub.v. Compile tb_cim_if.v with +define+REAL_PERIPH to test
// cim_if.v against the real block 08 control. Simulation only.
//
// Array models (logical; outputs are X outside their enable windows, so a
// capture at the wrong clock shows up as a data error in the testbench):
//   WS    32 x 16 : write when ws_wdrv_en and one ws_wl row are on;
//                   ws_sensed = selected row while ws_sae, else X.
//   DAMEM 16 x 16 : row k = {A1[k], A0[k]}; write when da_wdrv_en and da_wwl.
//   Group MUX     : ccu_in[8k+p] = ~(Ag[k][p] & weight_lines[k]), g = grp_sel,
//                   while da_eval, else X (DAMEM AND + inverting Group MUX).
//   DOMEM 16 x 16 : write when dm_wdrv_en and dm_wwl; dm_sensed = selected
//                   row while dm_sae, else X.
// Checks (perr counts them, each prints a PERR line): every wordline bus is
// one-hot0; array controls off while m_quiescent or while a response is
// held; CI side as in periph_stub.v (command held until the response is
// accepted, no request while busy, no m_rsp_ready while m_quiescent = 0).
// stall_en and inject_err are not used: periph_ctrl has fixed phase lengths
// and no error injection. +define+SLOW uses non-unit phase lengths (the same
// values as tb_periph_ctrl.v).
// ============================================================================
`timescale 1ns/1ps

module periph_real (
    input  wire         CLK,
    input  wire         RST_N,
    input  wire         TEST_SCAN,
    // CI side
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
    // test controls of periph_stub.v (not used here)
    input  wire         stall_en,
    input  wire         inject_err
);

`ifdef SLOW
    localparam [23:0] T_WS_RD = 24'h213231, T_WS_WR = 24'h121312, T_DA_WR = 24'h311221,
                      T_DA_CP = 24'h122132, T_DM_RD = 24'h132213, T_DM_WR = 24'h212131;
`else
    localparam [23:0] T_WS_RD = 24'h111111, T_WS_WR = 24'h111111, T_DA_WR = 24'h111111,
                      T_DA_CP = 24'h111111, T_DM_RD = 24'h111111, T_DM_WR = 24'h111111;
`endif

    // ---------------- block 08 control (Hans) ----------------
    wire [31:0]  ws_wl;
    wire         ws_pre, ws_sae, ws_wdrv_en;
    wire [15:0]  ws_wdata;
    reg  [15:0]  ws_sensed;
    wire [15:0]  da_wwl;
    wire         da_wdrv_en, da_pre, da_eval;
    wire [15:0]  da_wdata;
    wire [15:0]  weight_lines;
    reg  [127:0] ccu_in;
    wire [15:0]  dm_wwl, dm_rwl;
    wire         dm_pre, dm_sae, dm_wdrv_en;
    wire [15:0]  dm_wdata;
    reg  [15:0]  dm_sensed;

    periph_ctrl #(
        .CW      (4),
        .T_WS_RD (T_WS_RD),
        .T_WS_WR (T_WS_WR),
        .T_DA_WR (T_DA_WR),
        .T_DA_CP (T_DA_CP),
        .T_DM_RD (T_DM_RD),
        .T_DM_WR (T_DM_WR)
    ) U_CTRL (
        .CLK          (CLK),
        .RST_N        (RST_N),
        .TEST_SCAN    (TEST_SCAN),
        .m_req_valid  (m_req_valid),
        .m_target     (m_target),
        .m_op         (m_op),
        .m_addr       (m_addr),
        .m_wdata      (m_wdata),
        .m_req_ready  (m_req_ready),
        .m_idle       (m_idle),
        .m_rsp_valid  (m_rsp_valid),
        .m_rsp_error  (m_rsp_error),
        .m_quiescent  (m_quiescent),
        .m_rdata      (m_rdata),
        .m_rsp_ready  (m_rsp_ready),
        .ws_wl        (ws_wl),
        .ws_pre       (ws_pre),
        .ws_sae       (ws_sae),
        .ws_wdrv_en   (ws_wdrv_en),
        .ws_wdata     (ws_wdata),
        .ws_sensed    (ws_sensed),
        .da_wwl       (da_wwl),
        .da_wdrv_en   (da_wdrv_en),
        .da_wdata     (da_wdata),
        .da_pre       (da_pre),
        .da_eval      (da_eval),
        .weight_lines (weight_lines),
        .grp_sel      (grp_sel),
        .ccu_in       (ccu_in),
        .dm_wwl       (dm_wwl),
        .dm_rwl       (dm_rwl),
        .dm_pre       (dm_pre),
        .dm_sae       (dm_sae),
        .dm_wdrv_en   (dm_wdrv_en),
        .dm_wdata     (dm_wdata),
        .dm_sensed    (dm_sensed)
    );

    // ---------------- array models ----------------
    reg [15:0] ws_mem [0:31];
    reg [15:0] da_mem [0:15];
    reg [15:0] dm_mem [0:15];

    function integer idx32;              // index of the set bit (0 if none)
        input [31:0] v;
        integer j;
        begin
            idx32 = 0;
            for (j = 0; j < 32; j = j + 1) if (v[j]) idx32 = j;
        end
    endfunction

    function integer idx16;
        input [15:0] v;
        integer j;
        begin
            idx16 = 0;
            for (j = 0; j < 16; j = j + 1) if (v[j]) idx16 = j;
        end
    endfunction

    function onehot0;                    // at most one bit set
        input [31:0] v;
        begin
            onehot0 = ((v & (v - 32'd1)) == 32'd0);
        end
    endfunction

    integer k;
    initial begin
        for (k = 0; k < 32; k = k + 1) ws_mem[k] = 16'd0;
        for (k = 0; k < 16; k = k + 1) begin
            da_mem[k] = 16'd0;
            dm_mem[k] = 16'd0;
        end
    end

    always @(posedge CLK) begin
        if (ws_wdrv_en && (ws_wl != 32'd0)) ws_mem[idx32(ws_wl)]  <= ws_wdata;
        if (da_wdrv_en && (da_wwl != 16'd0)) da_mem[idx16(da_wwl)] <= da_wdata;
        if (dm_wdrv_en && (dm_wwl != 16'd0)) dm_mem[idx16(dm_wwl)] <= dm_wdata;
    end

    always @* begin
        ws_sensed = (ws_sae && (ws_wl != 32'd0)) ? ws_mem[idx32(ws_wl)] : 16'hxxxx;
    end

    always @* begin
        dm_sensed = (dm_sae && (dm_rwl != 16'd0)) ? dm_mem[idx16(dm_rwl)] : 16'hxxxx;
    end

    always @* begin : b_group_mux
        integer kk;
        for (kk = 0; kk < 16; kk = kk + 1)
            ccu_in[8*kk +: 8] = da_eval
                ? ~((grp_sel ? da_mem[kk][15:8] : da_mem[kk][7:0]) & {8{weight_lines[kk]}})
                : 8'hxx;
    end

    // ---------------- checks and counters ----------------
    integer     perr;                    // protocol errors seen
    integer     n_req;                   // accepted requests
    reg         busy;
    reg [1:0]   c_t, c_op;
    reg [4:0]   c_addr;
    reg [15:0]  c_wdata;

    wire any_ctrl = (ws_wl != 32'd0) | ws_pre | ws_sae | ws_wdrv_en |
                    (da_wwl != 16'd0) | da_wdrv_en | da_pre | da_eval |
                    (dm_wwl != 16'd0) | (dm_rwl != 16'd0) | dm_pre | dm_sae | dm_wdrv_en;

    initial begin
        perr  = 0;
        n_req = 0;
        busy  = 1'b0;
    end

    always @(posedge CLK) begin
        if (!RST_N) begin
            busy <= 1'b0;
        end else if (!TEST_SCAN) begin
            if (!onehot0(ws_wl) || !onehot0({16'd0, da_wwl}) ||
                !onehot0({16'd0, dm_wwl}) || !onehot0({16'd0, dm_rwl})) begin
                perr = perr + 1;
                $display("PERR t=%0t wordline not one-hot0", $time);
            end
            if ((m_quiescent === 1'b1 || m_rsp_valid === 1'b1) && any_ctrl) begin
                perr = perr + 1;
                $display("PERR t=%0t array control on while quiescent or responding", $time);
            end
            if (busy && !(m_target === c_t && m_op === c_op && m_addr === c_addr && m_wdata === c_wdata)) begin
                perr = perr + 1;
                $display("PERR t=%0t command not held until the response was accepted", $time);
            end
            if (busy && m_req_valid === 1'b1) begin
                perr = perr + 1;
                $display("PERR t=%0t new request while the periphery is busy", $time);
            end
            if (m_rsp_ready === 1'b1 && m_quiescent !== 1'b1) begin
                perr = perr + 1;
                $display("PERR t=%0t m_rsp_ready while m_quiescent = 0", $time);
            end
            if (m_req_valid === 1'b1 && m_req_ready === 1'b1) begin
                n_req = n_req + 1;
                busy    <= 1'b1;
                c_t     <= m_target;
                c_op    <= m_op;
                c_addr  <= m_addr;
                c_wdata <= m_wdata;
            end else if (m_rsp_valid === 1'b1 && m_rsp_ready === 1'b1) begin
                busy <= 1'b0;
            end
        end
    end

endmodule
