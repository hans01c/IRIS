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
| 失配 MC + 数据残留 | SS/0.85 V/27 °C，50 点，写 0 与写 1 各一次 | 最坏 $t_{100\text{mV}}$ 123 ps；PUF 位 0/50 不同 → **不需要 Write Reset** | `results_mc_remanence.md`（FF/85 °C 下不成立，见 `results_ws_macro_sa.md` §5） |
| 单 cell 版图 | DRC、LVS、2×2 拼接 DRC | 全部 clean；cell $3.325\times2.68\,\mu$m（8.91 µm²），列间距 3.325 µm；32×16 阵列约 0.0046 mm² | `results_layout_pex.md` |
| 最终版 cell 和阵列版图（12-05） | QBX 配平 stub；WL/CUTB M3 拉到边界 | 32×16 阵列 DRC、LVS clean；PEX 后 PUF stage B/D/E/G 全部通过（`../puf/results_stage_PEX.md`）；每 cell WL 0.640 fF、CUTB 0.627 fF | `results_layout_pex.md` §6 |
| 整阵列 PEX（12-08/09） | Calibre xRC，R + C + CC，32×16 | 导线 $C_{BL}$ 约 10.2 fF（$C_{BL,tot}$ 约 22 fF），WL 10.4–11.0 fF/行，CUTB 9.4–10.3 fF/行；同列 BL–BLB 约 0，相邻列 68 aF；同行 WL–CUTB 2.7 fF（PUF 时 WL 驱动必须保持 0） | `results_array_pex.md` |
| PEX 后时序表（给 08，12-09） | calibre view，`cbl` = 0，REF + 0.85 V × {TT, SS} × {27, 85 °C} | 最差 `t_pf_eval` 359 ps、$t_{200\text{mV}}$ 192 ps、`t_pre_w` 158 ps、`t_write` 92 ps，每个阶段 1 clk 都够（余量约 14 倍以上）；$C_{WL0}$ 约 18 fF、$C_{CUTB0}$ 约 20 fF（含导线） | `results_corner_timing.md` §9 |
| PEX 后能量和漏电（12-09/10） | 同上 + FF/85 °C/1.0 V | 每行（16 bit）读 204–336 fJ、写 291–425 fJ、PUF 529–886 fJ（REF 最大）；空闲漏电 0.47–14.3 µW（0.85 V 角）、FF/85 °C 173 µW；FF/85 °C 下 BL 拉 0 时阵列漏电 396 µW，若待机预充常开，最坏待机约 0.4 mW（估算） | `results_array_pex_timing_power.md`、`results_corner_timing.md` §9.3–9.4 |
| ws_macro（阵列 + 外围）PEX（12-10） | Ana 流程生成 macro（`AL_periph`），DRC/LVS clean；PEX + calibre view；TT/27 °C/1.0 V 标称 + MC 50 点 × 16 cell | U = 48.9 %（CI 45.4–52.3 %，单 cell PEX 51.6 %），无行内相关、无边缘效应 → **macro 不影响 PUF 均匀性**；`t_pf_eval` 707 ps，最小余量约 7 倍 | `results_ws_macro_pex.md` |
| ws_macro SA 读出 + 残留（12-13/14） | 真实 SA 接入；6 个角（SAE 7.4 ns）；SS/0.85 V SAE 7.2 ns 的 MC 20 点；FF/85 °C 的 A/B 数据 MC 对比 | 6 个角读 0/1 和 PUF 读出全对，最小点火差分 181 mV；SAE 7.2 ns 的 MC：BL 只有 28.5 mV，320 次读和 320 位 PUF 读出 0 错；**FF/85 °C 数据残留：旧数据反相时 13/320（4.1 %）PUF 弱位翻转** → 约束：PUF 只在上电后、写权重前评估；Write Reset 列为未来工作。REF 读能量含 SA 为 859 fJ/行 | `results_ws_macro_sa.md` |
| ws_macro 交付（12-14） | LEF（M7 OBS）+ GDS + C+CC PEX netlist 交给 Ana；确认 tb、PEX、GDS 是同一个 layout | SIZE 87.8 × 123 µm 不变，102 pin；PEX 6512 器件、26,516 电容、约 2.66 pF；最终芯片用 Ana 的版本 | `ws_macro_handoff.md` |
| 单 cell PEX | Calibre xRC，R + C + CC | 每 cell BL 导线 0.31 fF → 整列约 9.8 fF（tb 假设 8 fF），$C_{BL,tot}$ 约 22 fF；Q/QB 差 0.008 fF、QX/QBX 差 0.010 fF，在 PUF 容差 0.05 fF 以内 | `results_layout_pex.md` |

**结论**：原理图级和整阵列 PEX 后，读、写、预充、PUF 每个阶段 1 个时钟（5 ns）都够；PEX 后最小余量约 14 倍（PUF 预放电，SS/0.85 V/85 °C）。

## 设置文件

- `setup/array_tb_and_layout_guide.md`：阵列原理图、`ws_colio`、tb 激励时序 (vpwl 表)、输出表达式、和 08 的接口约定、单 cell 版图计划。
- `setup/corner_mc_setup.md`：corner、写驱动扫描、负载电容和 MC 的 ADE 设置步骤。
- `setup/array_pex_timing_power_setup.md`：整阵列 PEX、calibre view 时序重跑和能量/漏电测量的步骤。
- `setup/ic_array_resolved.scs`：512 个 cell 的初始条件（ADE Definition File），避免 calibre view tb 从亚稳态 DC 起点开始。
- `setup/ws_macro_flow_and_tb.md`：用 Ana 的 macro builder 只生成 WS macro 的步骤、PEX 判据、和 Ana 其余部分合并的步骤；§7 是 macro tb 和旧 array tb 的区别（极性表）。
- `setup/pex_case.rules`：Calibre PEX 区分大小写的规则包装（否则 calibre view 的控制 pin 悬空）。
- `setup/ic_macro_resolved.scs`、`setup/save_macro.scs`：macro tb 的初始条件和 Spectre 原生 save（ADE 在 calibre view 里勾不上 Save）。
- `setup/ws_macro_ade_outputs.csv`、`setup/ws_macro_mc_add.csv`：macro tb 的 ADE Outputs（Import Outputs 直接导入）。
- `setup/ws_macro_outputs_all.csv`：macro tb 的完整 Outputs（142 行，含 SA 读出），用法是全删后 Import 即可跑；取代上面两份。

## 还没做

- ~~用 calibre view 重跑单 cell PUF~~：已完成（B、D、E、G 都通过）。
- ~~拼 32×16 阵列版图~~：已完成，DRC/LVS clean（12-05）。
- ~~整个阵列 PEX 和时序表重跑~~：已完成（`results_array_pex.md`、`results_corner_timing.md` §9）。
- ~~阵列 + 外围拼成 macro 后的 PEX 验证~~：已完成（`results_ws_macro_pex.md`）。
- ~~SA 读出验证（corner + MC）~~：已完成（`results_ws_macro_sa.md`）。
- Write Reset（每次 PUF 前写固定值）：未来工作；当前靠使用约束（PUF 只在上电后、写权重前评估）。
- ~~LEF 加 M7 OBS、C+CC PEX、GDS~~：已完成并在 12-14 交给 Ana（`ws_macro_handoff.md`）。
- 等 Ana 用新 LEF/GDS 重跑 APR、全芯片 DRC/LVS 和 ppa_v8（用 PEX 版 ws_macro）。
- 和 Hans 对齐金属层：fbc8t 的 VSS 用了竖向 M4 strap，和"cell 只用 M1–M3"的提议冲突，待定。
- 告诉 Hans 阵列的 pitch、pin 位置和编号方向；最终 layout 里阵列边缘的 dummy cell 和走线禁区还没定。
- 在 Hans 的 AMS 全芯片仿真里，用真实外围电路做失配 MC。
