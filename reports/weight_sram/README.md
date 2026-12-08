# reports/weight_sram/

32×16 weight SRAM 阵列（`fbc8t` cell）的原理图级仿真结果，以及单 cell 版图和 PEX（Alex）。外围电路 (periphery) 由 Hans（block 08）负责；这里的数字是交给 08 定相位长度和驱动尺寸用的。单 cell 的 PUF 验证见 `../puf/`。

## 阵列和 testbench

- 层次：`fbc8t`（FBC 400n、PG 120n，写死）→ `weight_sram_row16`（`I0<15:0>`）→ `weight_sram_array`（`I0<31:0>`，`WL<31:0>`、`CUTB<31:0>` 按行，`BL/BLB<15:0>`）→ tb 里的 `IARR`。
- 每列一个外围替身 (stand-in) `ws_colio`：3 颗 1 µm PMOS 预充（`PREB`），2 颗写下拉 NMOS（`WDL`/`WDLB`，宽度 `wwd`），2 颗 PUF 下拉 NMOS（`PFEV`，`wpf` = 480n）。
- 目标 cell `/IARR/I0<0>/I0<0>`，其余 31 行存相反数据（最坏情况）。每根 BL 外加 `cbl`（默认 8 fF），代替还没有的导线电容。
- PUF 四个相位各 5 ns（`T_WS_PF = 16'h1111`，200 MHz）。

## 结果一览

| 测什么 | 条件 | 结果 | 文件 |
|---|---|---|---|
| 标称读、写、PUF | TT/27 °C/1.0 V | $t_{100\text{mV}}$ 28.6 ps，写后预充 93 ps，PUF 预放电 273 ps，PUF 落点干净 | `results_array_nominal.md` |
| BL 负载扫描 | `cbl` 5/8/15 fF | 时间随 `cbl` 线性；由斜率得 $I_{read}\approx60\,\mu$A；BL 自身器件电容约 12 fF（拟合） | `results_array_nominal.md` |
| 时序表（给 08） | 0.85 V × {TT, SS} × {27, 85 °C} + 1.0 V | 最差点 SS/0.85 V/27 °C（温度反转）：$t_{100\text{mV}}$ 80 ps，$t_{200\text{mV}}$ 161 ps，预充 133 ps，PUF 预放电 313 ps，读电流峰值 27.4 µA | `results_corner_timing.md` |
| 写驱动宽度 | `wwd` 0.3/0.6/1 µm，WDL 与 WL 同时开 | 全部写成功；最差 `t_write` 147 / 91 / 68 ps；建议 600n 左右（给 PEX 留余量） | `results_corner_timing.md` §6 |
| 负载电容 | 同上 5 个角 | WL0 3.2 fF，CUTB0 8.1 fF（只算器件，不含导线） | `results_corner_timing.md` §7 |
| 失配 MC + 数据残留 | SS/0.85 V/27 °C，50 点，写 0 与写 1 各一次 | 最坏 $t_{100\text{mV}}$ 123 ps；PUF 位 0/50 不同 → **不需要 Write Reset** | `results_mc_remanence.md` |
| 单 cell 版图 | DRC、LVS、2×2 拼接 DRC | 全部 clean；cell $3.325\times2.68\,\mu$m（8.91 µm²），列间距 3.325 µm；32×16 阵列约 0.0046 mm² | `results_layout_pex.md` |
| 最终版 cell 和阵列版图（12-05） | QBX 配平 stub；WL/CUTB M3 拉到边界 | 32×16 阵列 DRC、LVS clean；PEX 后 PUF stage B/D/E/G 全部通过（`../puf/results_stage_PEX.md`）；每 cell WL 0.640 fF、CUTB 0.627 fF | `results_layout_pex.md` §6 |
| 单 cell PEX | Calibre xRC，R + C + CC | 每 cell BL 导线 0.31 fF → 整列约 9.8 fF（tb 假设 8 fF），$C_{BL,tot}$ 约 22 fF；Q/QB 差 0.008 fF、QX/QBX 差 0.010 fF，在 PUF 容差 0.05 fF 以内 | `results_layout_pex.md` |

**结论**：在原理图级，读、写、预充、PUF 每个阶段 1 个时钟（5 ns）都够，余量 15 倍以上。单 cell PEX 之后，BL 电容估计只多约 10%，这个结论不变。

## 设置文件

- `setup/array_tb_and_layout_guide.md`：阵列原理图、`ws_colio`、tb 激励时序 (vpwl 表)、输出表达式、和 08 的接口约定、单 cell 版图计划。
- `setup/corner_mc_setup.md`：corner、写驱动扫描、负载电容和 MC 的 ADE 设置步骤。

## 还没做

- ~~用 calibre view 重跑单 cell PUF~~：已完成（B、D、E、G 都通过）。
- ~~拼 32×16 阵列版图~~：已完成，DRC/LVS clean（12-05）。
- 整个阵列 PEX：真实 $C_{BL}$ 和相邻列耦合；然后用阵列 calibre view 重跑时序表。
- 告诉 Hans 阵列的 pitch、pin 位置和编号方向；最终 layout 里阵列边缘的 dummy cell 和走线禁区还没定。
- 在 Hans 的 AMS 全芯片仿真里，用真实外围电路做失配 MC。
