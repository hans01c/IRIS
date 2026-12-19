# ws_macro 边界时序预算 (boundary timing budget)

Alex，2026-12-19。问题：全芯片 STA 只把 `ws_macro` 当成黑盒 (black box)，它看不到 BL 摆幅、预充、PUF 预放电这些模拟过程。这些过程在 1 个时钟的相位 (phase) 里能不能做完，要用 STA 的思路手算：

$$\text{slack}=T_{\text{required}}-T_{\text{arrival}}$$

本文把最终芯片的约束（`cim_chip_core`，Ana 的 APR 流程）和 macro 的 PEX 仿真结果放在一起，逐条算余量。**结论：10 条检查全部为正，最小余量是 PF_EVAL，在 macro 实测最差角 (SS/0.85 V/85 °C) 下为 +2.65 ns。macro 不会限制时钟频率，限制频率的是数字逻辑。**

## 1. 约束从哪里来

| 项 | 值 | 来源 |
|---|---|---|
| 时钟周期 $T$ | 5 ns | `scripts/full_chip_flow/4_synthesis/synth/sdc/constraints.sdc` |
| setup 不确定度 $t_{unc}$ | 0.10 ns | 同上 |
| 控制 pin 最晚到达 $D_{max}$ | 1.5 ns（从 core CLK pin 算起，含时钟树插入延迟） | `scripts/full_chip_flow/5_apr/macro_paths.sdc`：`set_max_delay` 到 `u_ws/ws_wl*`、`ws_pre`、`ws_wdrv_en`、`ws_fbcut*`、`puf_eval`、`m_wdata*` |
| 控制 pin 最早到达 $D_{min}$ | 取 0（保守；实际至少有时钟树和 clk-to-q） | — |
| `ws_sae → ws_sensed` | STA 直接用 macro `.lib` 计时（Ana `3_macro_timing`，schematic 特征化） | `macro_paths.sdc` 注释 |
| 每个相位长度 | 1 clk（`T_WS_RD` / `T_WS_WR` / `T_WS_PF` 全是 1） | `rtl/periph_ctrl.v` 参数，`cim_chip_core` 没有覆盖 |
| 签核 (signoff) 结果 | setup WNS +0.024 ns，hold WNS +0.002 ns（3 个 corner，含 OCV） | `reports/full_chip/3_timing/apr_summary.txt` |

`periph_ctrl` 的每个控制位都来自寄存器 `CTRL_Q`，所以控制 pin 只在时钟沿之后变化，并且最晚在 $D_{max}$ 之内变好。

## 2. 一个相位在 macro pin 上最短有多长

相位 $k$ 的控制最晚在 $D_{max}$ 到达；下一相位的控制最早在 $T+D_{min}$ 到达。所以 macro 看到的最短相位窗口是：

$$W_{min}=T-D_{max}+D_{min}-t_{unc}=5-1.5+0-0.1=3.4\ \text{ns}$$

**直观理解：** 假设时钟沿在 0 ns。WL 的上升可能拖到 1.5 ns 才到 macro；而在下一个沿（5 ns）之后，"关 WL"的信号最快可以立刻到达。所以 WL 在 macro 上最短只开 3.4–3.5 ns，而不是 5 ns。下面每条检查都拿 3.4 ns 去比。

两个相邻控制之间的先后关系（例如"预充关了 WL 才开"）也用同一个式子：前一个信号最晚在 $D_{max}$ 加上它的驱动延迟后变好，后一个信号最早在一个相位之后到达，所以先后余量也是 $W_{min}$ 减去前一个信号的驱动延迟。

## 3. 用到的 macro 延迟

全部是 `ws_macro` 整体 PEX（calibre view，R + C + CC）的实测值，来自 12-13/14 的 SA 验证仿真（`results_ws_macro_sa.md` 那一批；原始 CSV 在项目文件 `layout_merge/ws_macro_SA_*.csv`，不进 repo）。这些数值都从 macro 输入 pin 算起，已经包含 macro 内部的输入 driver（`ws_pre → preb` 三级 driver、`peval`/WL driver、WE buffer），只有 `t_100mV`/`t_200mV` 是从内部 `wl<0>` 量的。

| 量 | TT/27 °C/1.0 V | TT/27 °C/0.85 V | TT/85 °C/0.85 V | SS/27 °C/0.85 V | SS/85 °C/0.85 V | **最差** |
|---|---|---|---|---|---|---|
| `t_pre_r`（`ws_pre` 到 BL 回到 VDD − 10 mV） | 408 ps | 441 ps | 455 ps | 472 ps | 483 ps | **483 ps** |
| `t_200mV`（`wl<0>` 打开到 BL 差 200 mV） | 89 ps | 143 ps | 140 ps | 279 ps | 233 ps | **279 ps** |
| `t_write` | 134 ps | 183 ps | 181 ps | 258 ps | 252 ps | **258 ps** |
| `t_pf_eval`（PUF 预放电完成） | 700 ps | 693 ps | 4.84 ns\* | 710 ps | 750 ps | **750 ps** |
| `t_sa`（SAE 到 `ws_sensed` 过 VDD/2） | 130 ps | 176 ps | 171 ps | 243 ps | 232 ps | **254 ps**（SS/0.85 V/27 °C，提前点火 MC） |
| WL / CUTB 输入 driver | 约 70 ps（`cutb<0>` 比 macro 输入晚 70 ps，TT） | | | | | 上界取 0.14 ns |

\* TT/0.85 V/85 °C 的 4.84 ns 和 FF/1.0 V/85 °C 的 4.84 ns 是同一个现象：漏电大时 QX + QBX 降不到 1 mV 的判据，测量量到了窗口末尾，不是预放电没完成（同一点 16 位 PUF 都干净落定，`results_ws_macro_sa.md` §3 对 FF/85 °C 有同样说明）。Alex 12-19 确认当时看过，原因是漏电。所以 `t_pf_eval` 最差取有效值 750 ps。FF/1.0 V/85 °C 的 `t_pre_*` 也是 eval err，原因相同。

## 4. 逐条检查（全部用 §3 的最差角）

| # | 检查 | 类型 | 需要 | 可用 | slack |
|---|---|---|---|---|---|
| C1 | PREP：预充把 BL 拉回 VDD | 脉宽 | `t_pre_r` 0.48 ns | $W_{min}$ 3.4 ns | **+2.92 ns** |
| C2 | GAP：预充先关、WL 后开 | 先后顺序 | `preb` 关断 driver ≤ 0.48 ns（取整个 `t_pre_r` 作上界） | 中间隔整个 GAP 相位：$W_{min}$ 3.4 ns | **+2.92 ns** |
| C3 | ACCESS：SAE 之前 BL 差分已经建立 | 先后顺序 | WL driver 0.14 + `t_200mV` 0.28 = 0.42 ns | WL 最晚开 → SAE 最早到：$W_{min}$ 3.4 ns | **+2.98 ns** |
| C4 | SENSE/CAPTURE：`ws_sae → ws_sensed → W_HOLD/RET_HOLD` | setup（STA 计时） | SAE 到达约 1.5（`ws_sae` 没有 max_delay，这里假设和其它控制一样）+ `t_sa` 0.254 + 走线约 0.2 + setup 约 0.05 ≈ 2.0 ns | STA 按 1 个周期算：$T-t_{unc}$ = 4.9 ns；实际 SAE 在 SENSE 开始时打开，到 CAPTURE 结束时采样，有 2 个周期 | STA 视角约 **+2.9 ns**；实际约 +7.9 ns |
| C5 | CAPTURE 之后：SAE 关断，SA 输出复位到 0 | hold（STA 计时） | 输出不能在采样沿之后的 hold 时间内变化 | clk-to-q + SAE 路径 + SA 复位，都在采样沿之后 | STA 签核 hold WNS ≥ +0.002 ns（所有路径），**通过** |
| C6 | WRITE：WL 打开期间 cell 翻转 | 脉宽 | `t_write` 0.26 ns | $W_{min}$ 3.4 ns | **+3.14 ns** |
| C7 | WRITE：数据先上 BL、WL 后开；WL 先关、数据后撤 | 先后顺序 | `ws_wdrv_en` 在 PREP–RELEASE 一直为 1，WL 只在 ACCESS | 前后各隔一个整相位：$W_{min}$ 3.4 ns，减去 WL driver 0.14 | **+3.26 ns** |
| C8 | PF_CUT → PF_EVAL：CUTB 先拉低，WL/`puf_eval` 后开 | 先后顺序 | CUTB driver + 摆动 ≤ 0.14 ns | $W_{min}$ 3.4 ns | **+3.26 ns** |
| C9 | PF_EVAL：BL = BLB = 0 把 QX/QBX 放到约 0 V | 脉宽 | `t_pf_eval` 0.75 ns | $W_{min}$ 3.4 ns | **+2.65 ns（最小）** |
| C10 | PF_HOLD → PF_JOIN：WL 先关，CUTB 后回到 1 | 先后顺序 | WL 关断 driver ≤ 0.14 ns | $W_{min}$ 3.4 ns | **+3.26 ns** |

补充两点：
- **PF_JOIN 之后：** cell 平均在接回后约 80 ps 判决（单 cell schematic，`t_res` 均值）。下一次 WL 打开要等 PF_JOIN、PREP、GAP 三个相位之后，可用时间至少 $3T-D_{max}=13.5$ ns。判决特别慢的 cell 在注册 (enrollment) 时已经被 mask 掉。
- **PF_HOLD 的长度：** stage T 证明 PF_HOLD 只有 0.2 ns 也能工作，所以 C10 的余量很充足。但注册和使用时必须用同样的 PF_HOLD 长度（`../puf/results_stage_T.md`）。

## 5. 时钟能不能更快

如果把 $D_{max}$ 按同样的 30 % 规则缩放（$D_{max}=0.3T$），最紧的 C9 要求：

$$0.7\,T-t_{unc}\ \ge\ t_{pf\_eval}\quad\Rightarrow\quad T\ \ge\ \frac{0.75+0.10}{0.7}\approx 1.2\ \text{ns}$$

而数字部分在 SS 下的最小周期是 4.917 ns（`reports/full_chip/3_timing/critical_path.csv`，`rst_sync → u_ccu/acc_q`）。**所以芯片频率由数字逻辑决定，macro 的模拟相位还有 2 倍以上的空间。**

## 6. 局限和后续

1. **角的覆盖：** macro 级时序覆盖了 REF 和 0.85 V × {TT, SS} × {27, 85 °C}，再加 FF/1.0 V/85 °C。0.85 V 是最慢电压。不同 corner 下这些延迟都远小于 3.4 ns，所以结论对角的选择不敏感。
2. **C4 的 STA 数字没有亲眼看到。** 全芯片关键路径在 3 个 corner 都不经过 macro（`critical_path.csv`），所以经过 `ws_sensed` 的路径 slack 至少等于 WNS。要看确切值，需要在 Ana 的 signoff 里跑 `report_timing -through u_ws/ws_sensed*`。
3. **`.lib` 里的 `t_sa` 来自 schematic**，PEX 后 TT 是 130 ps、SS/0.85 V 最慢约 254 ps。只要 C4 的 slack 远大于两者之差（约 0.15 ns），影响就可以忽略。
4. **`.lib` 不检查脉宽和先后顺序。** C1–C3、C6–C10 都不在 STA 里，只靠本文的手算和 AMS 仿真。可以在 `.lib` 里加 `min_pulse_width`，在 SDC 里加 `set_data_check`，让工具来检查（之前讨论的选项 C）。
5. **控制 pin 是寄存器输出再和地址译码做 AND。** 在相邻两个相位都为 1 的控制（例如 SENSE → CAPTURE 期间的 WL、PF_CUT → PF_EVAL → PF_HOLD 期间的 `ws_fbcut`）来自同一个 `CTRL_Q` 位，不会在相位边界上出现毛刺 (glitch)。地址在整个命令期间由 07 保持不变（`periph_ctrl.v` 注释）。
