// ============================================================================
// ccu_ci.v -- one physical block = CIM interface (block 07) + CCU (block 11)
// Owner : Ana
//
// cim_if.v and ccu.v stay separate modules with their own testbenches; this
// wrapper only joins them so synthesis and APR see one block. The two widest
// links between them become internal nets:
//   ci_prod_data[127:0], ci_prod_valid : cim_if -> ccu (16 NAND bytes)
//   ccu_acc[31:0]                      : ccu -> cim_if (DOMEM write data)
// Every other port of the two modules is a port of this block
// (194 inputs + 66 outputs = 260 signal ports).
// ============================================================================

`default_nettype none   // a typo in a net name becomes a compile error

module ccu_ci (
    input  wire         CLK,
    input  wire         RST_N,          // synchronous, active-low (team spec)
    input  wire         TEST_SCAN,
    input  wire         job_init,
    input  wire         invalidate_job,
    // controller <-> CIM interface
    input  wire         ci_req_valid,
    input  wire [1:0]   ci_target,      // 00 WS / 01 DAMEM / 10 DOMEM
    input  wire [1:0]   ci_op,          // 00 READ / 01 WRITE / 10 COMPUTE
    output wire         ci_req_ready,
    output wire         ci_idle,
    output wire         ci_rsp_valid,
    output wire         ci_rsp_error,
    input  wire         ci_rsp_ready,
    // controller <-> CCU
    input  wire         mac_en,
    input  wire         acc_clear,
    input  wire         ccu_first,
    input  wire         ccu_sub,
    output wire         ccu_prod_ready,
    output wire         mac_fire,
    // AGU addresses and data sources
    input  wire [4:0]   ws_addr,
    input  wire [3:0]   da_row,
    input  wire [3:0]   dm_addr,
    input  wire         g,
    input  wire [15:0]  host_w_data,
    input  wire [15:0]  fmt_row_data,
    // post-processing
    output wire [31:0]  raw_data,
    output wire         raw_valid,
    // memory periphery (block 08)
    output wire         m_req_valid,
    input  wire         m_req_ready,
    input  wire         m_idle,
    output wire [1:0]   m_target,
    output wire [1:0]   m_op,
    output wire [4:0]   m_addr,
    output wire [15:0]  m_wdata,
    input  wire         m_rsp_valid,
    input  wire         m_rsp_error,
    input  wire         m_quiescent,
    input  wire [127:0] m_rdata,
    output wire         m_rsp_ready
);

    wire [127:0]       ci_prod_data;
    wire               ci_prod_valid;
    wire signed [31:0] ccu_acc;

    cim_if u_ci (
        .CLK            (CLK),
        .RST_N          (RST_N),
        .TEST_SCAN      (TEST_SCAN),
        .job_init       (job_init),
        .invalidate_job (invalidate_job),
        .ci_req_valid   (ci_req_valid),
        .ci_target      (ci_target),
        .ci_op          (ci_op),
        .ci_req_ready   (ci_req_ready),
        .ci_idle        (ci_idle),
        .ci_rsp_valid   (ci_rsp_valid),
        .ci_rsp_error   (ci_rsp_error),
        .ci_rsp_ready   (ci_rsp_ready),
        .ws_addr        (ws_addr),
        .da_row         (da_row),
        .dm_addr        (dm_addr),
        .g              (g),
        .host_w_data    (host_w_data),
        .fmt_row_data   (fmt_row_data),
        .ccu_acc        (ccu_acc),
        .ci_prod_data   (ci_prod_data),
        .ci_prod_valid  (ci_prod_valid),
        .raw_data       (raw_data),
        .raw_valid      (raw_valid),
        .m_req_valid    (m_req_valid),
        .m_req_ready    (m_req_ready),
        .m_idle         (m_idle),
        .m_target       (m_target),
        .m_op           (m_op),
        .m_addr         (m_addr),
        .m_wdata        (m_wdata),
        .m_rsp_valid    (m_rsp_valid),
        .m_rsp_error    (m_rsp_error),
        .m_quiescent    (m_quiescent),
        .m_rdata        (m_rdata),
        .m_rsp_ready    (m_rsp_ready)
    );

    ccu #(.ACC_W(32)) u_ccu (
        .CLK            (CLK),
        .RST_N          (RST_N),
        .TEST_SCAN      (TEST_SCAN),
        .ci_prod_data   (ci_prod_data),
        .ci_prod_valid  (ci_prod_valid),
        .mac_en         (mac_en),
        .acc_clear      (acc_clear),
        .ccu_first      (ccu_first),
        .ccu_sub        (ccu_sub),
        .ccu_acc        (ccu_acc),
        .ccu_prod_ready (ccu_prod_ready),
        .mac_fire       (mac_fire)
    );

endmodule

`default_nettype wire
