// tb_mem_ams_digital.v - the AMS testbench in pure Verilog: stimulus + periph_ctrl + ideal arrays.
// Same connections as the tb_mem_ams schematic. Run it in Questa or Xcelium to check the stimulus
// before using Cadence AMS:
//   vlog rtl/periph_ctrl.v tb/periph_ctrl/ams/mem_ams_driver.v tb/periph_ctrl/ams/mem_arrays.v \
//        tb/periph_ctrl/ams/tb_mem_ams_digital.v
//   vsim -c tb_mem_ams_digital -do "run -all; quit"        (expect "AMS PASS")
`timescale 1ns/1ps

module tb_mem_ams_digital;
  wire CLK, RST_N, TEST_SCAN, m_req_valid, m_rsp_ready;
  wire [1:0] m_target, m_op;  wire [4:0] m_addr;  wire [15:0] m_wdata;
  wire m_req_ready, m_idle, m_rsp_valid, m_rsp_error, m_quiescent;  wire [127:0] m_rdata;
  wire [31:0] ws_wl, ws_fbcut;  wire ws_pre, ws_sae, ws_wdrv_en, puf_eval;  wire [15:0] ws_sensed;
  wire [15:0] da_wwl;  wire da_wdrv_en, da_pre, da_eval, grp_sel;  wire [15:0] weight_lines;  wire [127:0] ccu_in;
  wire [15:0] dm_wwl, dm_rwl;  wire dm_pre, dm_sae, dm_wdrv_en;  wire [15:0] dm_sensed;

  mem_ams_driver stim (.CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN), .m_req_valid(m_req_valid),
    .m_target(m_target), .m_op(m_op), .m_addr(m_addr), .m_rsp_ready(m_rsp_ready), .m_wdata(m_wdata),
    .m_req_ready(m_req_ready), .m_idle(m_idle), .m_rsp_valid(m_rsp_valid), .m_rsp_error(m_rsp_error),
    .m_quiescent(m_quiescent), .m_rdata(m_rdata));

  periph_ctrl ctrl (.CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN),
    .m_req_valid(m_req_valid), .m_target(m_target), .m_op(m_op), .m_addr(m_addr),
    .m_req_ready(m_req_ready), .m_idle(m_idle), .m_rsp_valid(m_rsp_valid), .m_rsp_error(m_rsp_error),
    .m_quiescent(m_quiescent), .m_rdata(m_rdata), .m_rsp_ready(m_rsp_ready),
    .ws_wl(ws_wl), .ws_pre(ws_pre), .ws_sae(ws_sae), .ws_wdrv_en(ws_wdrv_en),
    .ws_fbcut(ws_fbcut), .puf_eval(puf_eval), .ws_sensed(ws_sensed),
    .da_wwl(da_wwl), .da_wdrv_en(da_wdrv_en), .da_pre(da_pre), .da_eval(da_eval),
    .weight_lines(weight_lines), .grp_sel(grp_sel), .ccu_in(ccu_in),
    .dm_wwl(dm_wwl), .dm_rwl(dm_rwl), .dm_pre(dm_pre), .dm_sae(dm_sae), .dm_wdrv_en(dm_wdrv_en),
    .dm_sensed(dm_sensed));

  mem_arrays arrays (.CLK(CLK), .m_wdata(m_wdata),
    .ws_wl(ws_wl), .ws_pre(ws_pre), .ws_sae(ws_sae), .ws_wdrv_en(ws_wdrv_en),
    .ws_fbcut(ws_fbcut), .puf_eval(puf_eval), .ws_sensed(ws_sensed),
    .da_wwl(da_wwl), .da_wdrv_en(da_wdrv_en), .da_pre(da_pre), .da_eval(da_eval),
    .weight_lines(weight_lines), .grp_sel(grp_sel), .ccu_in(ccu_in),
    .dm_wwl(dm_wwl), .dm_rwl(dm_rwl), .dm_pre(dm_pre), .dm_sae(dm_sae), .dm_wdrv_en(dm_wdrv_en),
    .dm_sensed(dm_sensed));

  initial #20000 $finish;
endmodule
