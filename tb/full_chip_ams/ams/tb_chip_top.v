// ============================================================================
// tb_chip_top.v -- whole-chip test in ModelSim / Xcelium (no Virtuoso)
// Owner : Jiawei
//
// The same three parts as the Virtuoso AMS testbench `tb_chip_ams`, all digital:
//   chip_host_driver  (tb/full_chip_ams/ams/chip_host_driver.v)  -- the host on the 7 pins
//   digital_top       (rtl/digital_top.v, or its synthesized / APR netlist)
//   mem_arrays        (tb/periph_ctrl/ams/mem_arrays.v, Hans's ideal model of the
//                      transistor-level mem_arrays schematic, same pins)
// Pass = the driver's last line is "AMS PASS". Use it before every Virtuoso run:
// if this fails, the AMS run will fail for a digital reason.
// ============================================================================
`timescale 1ns/1ps
module tb_chip_top;
    wire CLK, RST_N, TEST_SCAN, CS_N, MOSI, MISO, DONE_IRQ;
    wire [15:0]  m_wdata, ws_sensed, da_wwl, weight_lines, dm_wwl, dm_rwl, dm_sensed;
    wire [31:0]  ws_wl, ws_fbcut;
    wire [127:0] ccu_in;
    wire ws_pre, ws_sae, ws_wdrv_en, puf_eval, da_wdrv_en, da_pre, da_eval, grp_sel,
         dm_pre, dm_sae, dm_wdrv_en;

    chip_host_driver I_HOST (
        .CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN), .CS_N(CS_N), .MOSI(MOSI),
        .MISO(MISO), .DONE_IRQ(DONE_IRQ));

    digital_top I_DIG (
        .CLK(CLK), .RST_N(RST_N), .TEST_SCAN(TEST_SCAN), .CS_N(CS_N), .MOSI(MOSI),
        .MISO(MISO), .DONE_IRQ(DONE_IRQ),
        .m_wdata(m_wdata),
        .ws_wl(ws_wl), .ws_pre(ws_pre), .ws_sae(ws_sae), .ws_wdrv_en(ws_wdrv_en),
        .ws_fbcut(ws_fbcut), .puf_eval(puf_eval), .ws_sensed(ws_sensed),
        .da_wwl(da_wwl), .da_wdrv_en(da_wdrv_en), .da_pre(da_pre), .da_eval(da_eval),
        .weight_lines(weight_lines), .grp_sel(grp_sel), .ccu_in(ccu_in),
        .dm_wwl(dm_wwl), .dm_rwl(dm_rwl), .dm_pre(dm_pre), .dm_sae(dm_sae),
        .dm_wdrv_en(dm_wdrv_en), .dm_sensed(dm_sensed));

    mem_arrays I_ARR (
        .CLK(CLK), .m_wdata(m_wdata),
        .ws_wl(ws_wl), .ws_pre(ws_pre), .ws_sae(ws_sae), .ws_wdrv_en(ws_wdrv_en),
        .ws_fbcut(ws_fbcut), .puf_eval(puf_eval), .ws_sensed(ws_sensed),
        .da_wwl(da_wwl), .da_wdrv_en(da_wdrv_en), .da_pre(da_pre), .da_eval(da_eval),
        .weight_lines(weight_lines), .grp_sel(grp_sel), .ccu_in(ccu_in),
        .dm_wwl(dm_wwl), .dm_rwl(dm_rwl), .dm_pre(dm_pre), .dm_sae(dm_sae),
        .dm_wdrv_en(dm_wdrv_en), .dm_sensed(dm_sensed));

    initial begin #3000000; $display("FAIL watchdog: 3 ms without AMS PASS / FAIL"); $finish; end
endmodule
