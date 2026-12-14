# ws_macro PEX 后的 sense amp 读出验证 + FF/85 °C 数据残留 (remanence)

Alex，2026-12-13/14。对象：Ana 流程生成的 `ws_macro`（`AL_periph` 外围 + post-stub 32×16 `fbc8t` 阵列），R + C + CC PEX 的 calibre view，tb `ws_macro_tb`（macro 实例 `IARR`）。前一步的 PEX + PUF 均匀性结果见 `results_ws_macro_pex.md`。

## 1. 要验证什么

前面的 tb 把 `ws_sae` 接地，只看 BL 差分，没有经过真实的 sense amp。这一步把 SA 接上，确认三件事：
1. 普通读：读 0、读 1 都能从 `ws_sensed<c>` 正确输出。
2. PUF 读出：PUF 评估后，SA 读出的位等于 cell 里的 `Q`。
3. 裕度：SA 点火时 BL 差分有多大，在 corner 和失配 (mismatch) 下是否仍然判对。

## 2. 电路和 tb 设置

**SA（Ana `plan.py` 的 `sense_amp`）是 StrongARM 型锁存 (latch)：**
- SAE = 0 时，4 颗 PMOS 把 SL/SR/NL/NR 预充到 VDD，所以 `DOUT = NOT SL = 0`，输出不保持。
- SAE = 1 时，尾管导通，BL、BLB 分别接两颗输入 NMOS 的栅极。BL 较高的一侧放电 SL 更快，交叉耦合把这点差放大，锁住后 `DOUT = 1`。
- 结论是 `ws_sensed<c> = Q`。因为复位值本身就是 0，只读到 0 证明不了 SA 在工作，所以第 0 行要写成 0/1 交替。

**tb 改动（在 `results_ws_macro_pex.md` 那个 tb 的基础上）：**
- 新增 vdc 源 `V_D1`（net `D1`，= `vdd`）。
- `m_wdata<15:0>` 的 label 改成 `<*8>(D1,WDLB)`：奇数列写 1，偶数列写 0（第 2 个写窗口里 `WDLB` = 0）。
- 新增 `V_SAE` vpwl `0 0, 7.4n 0, 7.43n vdd, 7.85n vdd, 7.88n 0, 32.3n 0, 32.33n vdd, 32.8n vdd, 32.83n 0`，`ws_sae` 改接 `SAE`。第 1 个脉冲落在 WL0 读窗口里，WL 打开约 270 ps 后点火；第 2 个脉冲用于 PUF 之后的那次读。
- Definition Files：`setup/ic_macro_resolved.scs`，以及 `setup/save_macro.scs`（多存 `SAE`、`SENSED<15:0>`、`bl/blb<1>`）。
- Outputs：`setup/ws_macro_outputs_all.csv`（142 行，含时序、能量、PUF 和 SA 的全部输出）。用法是全删后 Import 即可跑。和 SAE 相关的取样时刻都取自 `cross(SAE, vdd/2)`（第一个脉冲须在 7–8 ns 内），所以改 SAE 只需改 `V_SAE`，不需要 design variable。
- APS（errpreset conservative），不开 `++aps`。

**判据：**
- `n_rd_err`（16 列偏差和）< 0.5
- `n_pufrd_err` < 0.5，并且逐位 `pufrd_c` = `Qpuf_c`
- `sa_rst`（SAE 前的输出）约等于 0

统计用 `scripts/weight_sram/analyze_ws_macro_sa.py`。原始 CSV 不进 repo。

## 3. 标称和 corner（单点，SAE 7.4 ns）

| 角 | 读 0 / 读 1 输出 | 点火时 BL 差分（读 0 / 读 1） | `t_sa` | PUF 读出 | E 读 / 写 / PUF 每行 |
|---|---|---|---|---|---|
| TT/1.0 V/27 °C (REF) | 2.4 / 998 mV | 579 / 628 mV | 130 ps | 16/16 | 859 / 781 / 1435 fJ |
| TT/0.85 V/27 °C | 3.0 / 848 mV | 373 / 433 mV | 176 ps | 16/16 | 607 / 556 / 944 fJ |
| TT/0.85 V/85 °C | 3.5 / 847 mV | 382 / 423 mV | 171 ps | 16/16 | 660 / 633 / 1505 fJ |
| SS/0.85 V/27 °C | 4.5 / 846 mV | **181** / 269 mV | 243 ps | 16/16 | 544 / 533 / 806 fJ |
| SS/0.85 V/85 °C | 4.5 / 846 mV | 219 / 271 mV | 232 ps | 16/16 | 575 / 554 / 901 fJ |
| FF/1.0 V/85 °C | 7.1 / 994 mV | 705 / 779 mV | 105 ps | 16/16（含 9 个 1） | 1520 / 1755 / 11270 fJ* |

- `t_sa`：SAE 上升沿到 `SENSED<1>` 过 VDD/2 的时间。BL 差分在 SAE 过 VDD/2 之后约 15 ps 取样。
- \* FF/85 °C 的能量以漏电为主（`P_leak` 约 423 µW）；扣除漏电后的动态部分是读 759、写 572、PUF 1976 fJ。
- 6 个角全部通过。最小差分出现在 SS/0.85 V/27 °C。读 0（BL 放电）的差分一直比读 1 小，所以裕度以读 0 为准。
- **读能量要更新**：这次 SA 真正点火，REF 下 `E_read` 从 537 fJ 升到 859 fJ/行，16 个 SA 每个约 20 fJ。之前 `results_ws_macro_pex.md` 里的 537 fJ 没有包含 SA。
- FF/85 °C 下 `t_pre_w`/`t_pre_r`/`t_pf_eval` 显示 eval err 或 4.8 ns，原因是漏电让 BL 充不到 vdd − 10 mV、QX + QBX 降不到 1 mV。这是判据阈值的问题，不是功能失败（`results_corner_timing.md` §9.4 里也是这样）。

**提前点火（SS/0.85 V/27 °C，SAE 7.2 ns，也就是 WL 打开后约 70 ps）：** BL 差分只有 34 / 43 mV，16 列仍然全部判对，`t_sa` 253 ps。

## 4. 失配 MC（SS/0.85 V/27 °C，SAE 7.2 ns，stat_mis 20 点）

这是最紧的条件：读电流最弱的角，再加上提前点火。

| 检查 | 结果 |
|---|---|
| 普通读，20 点 × 16 列 = 320 次 SA 判决 | **0 错**（`n_rd_err` 最大 0.037） |
| PUF 读出，320 位（其中 154 个 1） | **0 错** |
| 点火时 BL 差分（第 0 列读 0 / 第 1 列读 1） | 最小 28.5 / 37.9 mV |
| `t_sa` | 251–254 ps |
| U | 154/320 = 48.1 %（TT 宏 MC 是 48.9 %） |

- 标称点的 PUF 全是 0，区分不了「SA 判了 0」和「SA 没动」。MC 里 154 个 1 全部读成 1，PUF 读出链路由此验证完毕。
- 统计限度：0/320 按 rule of three 估算，95 % 置信下单次读错误率上界约为 $3/320\approx1\,\%$。这说明不存在系统性失败，但不能证明 $10^{-6}$ 级的可靠度。实际 SAE 是 7.4 ns，同一个角的差分约 181 mV，比这里大 5 倍以上。

## 5. FF/1.0 V/85 °C 的数据残留 (remanence)

**现象：** FF/85 °C 标称点（无失配）第 0 行的 PUF 结果，c1–c15 等于之前写进去的数据。把写入数据反相（`<*8>(WDLB,D1)`）后，c1–c15 也跟着反相；c0 两次都是 1（边缘列固定偏置）。其他角的标称 PUF 全是 0。

**机理（推测，和波形一致）：** FF/85 °C 漏电大，pre-discharge 后 QX/QBX 只能降到约 100 mV（`QXhold` 约 105–109 mV），原来存 1 的那一侧残留得稍多。CUTB 重新连接时，这几 mV 的残余差就成为交叉耦合放大的初始偏置。第 0 列 `dXhold`：写 0 时 3.0 mV，写 1 时 12.6 mV。

**定量（MC 对比，stat_mis 20 点，同一个 seed，A 原数据，B 反相数据）：**

| | A | B |
|---|---|---|
| U | 167/320 = 52.2 % | 164/320 = 51.2 % |
| 普通读 / PUF 读出错误 | 0 / 0 | 0 / 0 |
| A 与 B 不同的 PUF 位 | **13/320 = 4.1 %**，13 位全部朝写入数据的方向 | |

- 两次是同一个 seed：大部分点的 16 位完全一样，`P_leak`、`sa_rst` 逐点相同。
- 每点翻 0–2 位，7 个点不翻；翻的都是失配小的弱位。第 0 列不翻，它的 `dXhold` 逐点比较，B 比 A 高约 10 mV。
- 只看 B 时，和写入数据相同的位是 168/320 = 52.5 %，与 50 % 相差 $0.9\sigma$。也就是说，残留不会让 PUF 变成「复制旧数据」，但会让弱位依赖旧数据。
- 4.1 % 大于噪声原始 BER（约 1–1.5 %，`../puf/results_stage_PEX.md`）。enrollment 的多次读取 mask 抓不到这些位，因为 enrollment 那几次读的旧数据相同。
- 11/19 的「不需要 Write Reset」结论（`results_mc_remanence.md`）是在 SS/0.85 V、原理图下做的。这里在 FF/85 °C、PEX macro 下，对弱位不成立。

**处理（2026-12-14，Alex 决定）：**
1. **当前方案：使用约束。** PUF 只在上电后、写入任何权重之前评估，enrollment 和使用都这样。上电时 cell 的内容由它自身的失配决定，不是外部数据，所以没有残留问题。不断电的 reset 之后不能重新生成 key。
2. **未来工作：Write Reset。** 每次 PUF 评估前先把整行写成固定值（Ashok 论文 Fig. 7b），让 enrollment 和使用时的「旧数据」永远相同。代价估算：32 行 × 1 clk = 160 ns，能量约 $32\times0.5\,\text{pJ}\approx17$ pJ。需要改 periph_ctrl / puf_ctrl 的时序，本项目不实施。

## 6. 文件

- 设置：`setup/ws_macro_outputs_all.csv`、`setup/save_macro.scs`、`setup/ic_macro_resolved.scs`；tb 改动见 §2。
- 脚本：`scripts/weight_sram/analyze_ws_macro_sa.py`
  - 单个 MC：`python3 analyze_ws_macro_sa.py MC.csv --vdd 0.85`
  - A/B 对比：`python3 analyze_ws_macro_sa.py A.csv B.csv --vdd 1.0`
- 原始 CSV（不进 repo）：项目文件 `layout_merge/ws_macro_SA_*.csv`。
