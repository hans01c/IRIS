# 阵列 PEX 后的时序和能量（2026-12-09）

§1–§3 是 REF（TT / 27 °C / 1.0 V）的详细分析，§4 是 5 个 corner 的汇总。

tb：`weight_sram_array_tb` 的 config view，`weight_sram_array` → calibre（R + C + CC，BL/BLB 已延伸到 prBoundary），`cbl` = 0，conservative，写 Q = 0。初始条件 `setup/ic_array_resolved.scs`（512 个 cell 从 Q = 1 起步，避免亚稳态 DC 起点）。一次 REF 约 52 分钟。

## 1. 时序（和原理图 11-19 对比）

| 量 | 原理图 | PEX | 变化 |
|---|---|---|---|
| `t_write` | 19.1 ps | 50.9 ps | ×2.7（cell 内部节点的寄生 C） |
| `t_50mV` / `t_100mV` / `t_200mV` | 16.5 / 28.6 / 53.4 ps | 18.3 / 32.9 / 63.1 ps | +10–18% |
| `t_pre_w` / `t_pre_r` | 93.4 / 91.7 ps | 110.7 / 106.2 ps | +16–19% |
| `t_pf_eval` | 274.9 ps | 301.1 ps | +10% |
| `QXpre` / `QBXpre` | 43.8 / 27.9 µV | 46.5 / 26.4 µV | 不变 |
| `Qpuf` | 1 | 1 | |
| `C_WL0` / `C_CUTB0`（含导线） | 3.2 / 8.1 fF（只算器件） | 17.9 / 20.0 fF | |
| 有效读电流（斜率法，估算） | 60 µA | 约 74 µA | |

## 2. 漏电

| 窗口 | 状态 | 平均功耗 |
|---|---|---|
| 33.5–35 ns | 空闲（预充关、WL = 0、CUTB = 1） | **5.6 µW**（每 cell 约 11 nW） |
| 20–23.5 ns | PF_HOLD（BL = 0、CUTB0 = 0） | 5.5 µW |
| 10.5–13.5 ns | PF_CUT（CUTB0 刚拉低） | 34.2 µW |

空闲漏电取 5.6 µW。PF_CUT 期间多出约 29 µW，是目标行 16 个 cell 反馈切断后输入浮空、被 CUTB 下降耦合偏离满摆幅，引起的小贯通电流，真实芯片上也会有，算进 PUF 能量。

不加初始条件时（亚稳态 DC 起点），三个窗口分别是 73.7 / 54.9 / 23.1 µW，一直在衰减，不能当漏电用。

## 3. 每次操作的能量（一行 16 bit）

$E_{dyn}=E_{window}-P_{leak}\,T_{window}$，$P_{leak}$ = 5.6 µW；WL、CUTB 驱动按 $CV_{DD}^2$ 计算。

| 操作 | VDD 窗口积分 | 扣漏电 | + WL/CUTB | 合计 | 每 bit |
|---|---|---|---|---|---|
| 读 | 328 fJ | 318 fJ | +18 fJ | **336 fJ** | 21 fJ |
| 写 | 423 fJ | 407 fJ | +18 fJ | **425 fJ** | 27 fJ |
| PUF（PF_CUT 到预充完） | 971 fJ | 848 fJ | +38 fJ | **886 fJ** | 55 fJ |

核对（估算）：读 ≈ 16 条 BL × 22 fF × 1 V² = 352 fJ；PUF ≈ 32 条 BL/BLB × 22 fF = 704 fJ + PF_CUT 贯通约 0.14 pJ ≈ 0.85 pJ。都对得上。

200 MHz 下每拍都读时，阵列平均功耗约 $336\,\text{fJ}\times200\,\text{MHz}\approx67\,\mu$W，加漏电 5.6 µW。不含 Hans 的外围（sense amp、WL 译码、写驱动逻辑）。

## 4. 5 个 corner 汇总（REF + 0.85 V × {TT, SS} × {27, 85 °C}）

完整表格（时序、驱动负载、漏电、每次操作能量）放在 `T_WS_timing_table.md` §9，这里只列结论：

- **时序**：最差 `t_pf_eval` 359.4 ps（SS/85 °C）、`t_200mV` 191.7 ps（SS/27 °C）、`t_pre_w` 158.2 ps、`t_write` 92.1 ps。所有相位 1 clk（5 ns）都够，最小余量约 14 倍（PF_EVAL）。
- **PUF**：5 个 corner 的 `Qpuf` 都干净地落到 1，预放电残余 ≤ 255 µV，`dXhold` ≤ 1.6 mV。PEX stage B 的 dV σ 是 45.7 mV，比这两个数大约 30 倍，不影响均匀性。
- **漏电**：0.47 µW（SS/27 °C）到 14.3 µW（TT/85 °C/0.85 V）。
- **能量 / 行**：读 204–336 fJ，写 291–425 fJ，PUF 529–886 fJ。最大值都在 REF（1.0 V）。

## 5. FF / 85 °C / 1.0 V（2026-12-09）

详细数字在 `T_WS_timing_table.md` §9.4。

- **最坏空闲漏电 172.8 µW**（约 340 nW/cell），比 200 MHz 下每拍都读的动态功耗（约 67 µW）还大。
- PF_CUT/PF_HOLD 窗口达到 306 / 405 µW。12-10 把外围单独供电后，外围只占 9 µW，阵列本身占 396 µW。推测是 BL 被拉到 0 时访问管 (access transistor) 的漏电；tb 空闲时预充关、BL 浮空，所以 `P_leak` 没有包含这一项。如果真实设计待机时预充常开，FF/85 °C 的待机漏电约 0.4 mW。这个角的 PUF 能量以漏电为主，动态能量以 TT 为准。
- `t_pf_eval` 门限（1 mV）在这个角失效：QX 被漏电撑在 1.8 mV。预放电残余仍远小于 dV σ。
- `dXhold` = 6.4 mV（其他角 ≤ 1.6 mV），约 0.14σ，是 PUF 在高温 FF 下的潜在偏置。可选：单 cell PEX stage B 在 FF/85 °C 跑一次 MC 确认。
