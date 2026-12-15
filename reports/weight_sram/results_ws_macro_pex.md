# ws_macro（weight SRAM 阵列 + 外围）post-PEX 验证（2026-12-10）

**结论：PASS。** 把 32×16 `weight_sram_array` 和外围电路 (periphery) 拼成一个 macro、整体做 PEX 之后，PUF 均匀性 (uniformity) 不受影响：MC 800 个 cell，U = 48.9 %（95% CI 45.4–52.3 %），和单 cell PEX stage B 的 51.6 % 一致。读、写、预充、PUF 每个阶段仍在 1 个时钟（5 ns）内，最小余量约 7 倍。

## 1. macro 是怎么来的

- 用 Ana 的流程（`scripts/full_chip_flow/` on `ana`，第 2 步 macro builder）只生成 WS macro，外围用 Ana 的 `AL_periph` 单元（Alex 自己环境里的一份拷贝）。WS-only 脚本在 `scripts/weight_sram/ws_macro/`，完整步骤见 `setup/ws_macro_flow_and_tb.md`。
- 阵列是 12-09 的最终版（带 prBoundary 和底部 VDD strip），所以放置时要下移：`ARR_DY = -0.35 µm`（阵列坐标里底部 VDD M3 在 y 0.05–0.15，row 0 的 VSS 在 0.35–0.45）。`gen_ws.py` 会自动量出这个偏移。
- 结果：`ws_macro` 88.191 × 123.000 µm（bbox；LEF prBoundary 宽 87.8 µm。12-14 查明多出的 0.39 µm 只是 pin 的 text label，所有金属都在 87.8 × 123 prBoundary 之内），133 个 instance，102 个 pin；**DRC、LVS clean**。

## 2. PEX（Calibre xRC，R + C + CC）和 calibre view 的两个坑

| 现象 | 原因 | 修法 |
|---|---|---|
| calibre view 生成时 4111 个 ERROR：`Net "XWCUTn_MMN0_k_g" shorted to net "..._(k+1)_b"` | Device Placement = Layout Location，多 finger 器件的 symbol 按版图坐标摆放时互相重叠，pin 重合 | Calibre View Setup 里 Device Placement 选 **Arrayed**（netlist 不变，不用重跑 PEX） |
| 436 个 WARNING：`Not creating terminal WS_PRE ...`、`Floating net "WS_WL<0>"` | Calibre 默认不区分大小写，把名字全写成大写；ws_macro 的 symbol 和 layout label 是小写，控制输入全部悬空 | `setup/pex_case.rules`（`LAYOUT CASE YES` / `SOURCE CASE YES` + INCLUDE foundry deck），重跑 PEX → 0 WARNING / 0 ERROR |

LVS 本身不区分大小写，所以 LVS clean 并不能发现第二个问题。

**寄生和 array PEX 的对比**（导线电容，netinfo 统计）：

| | array PEX（12-09） | ws_macro PEX |
|---|---|---|
| BL / BLB 每列 | 10.3 / 10.3 fF | 14.1–14.4 / 13.5–13.9 fF |
| WL 每行 | 10.4–11.0 fF | 13.3–13.9 fF |
| CUTB 每行 | 9.4–10.3 fF | 12.4–12.9 fF |
| 同行 WL–CUTB 耦合 | 2.69 fF | 2.93 fF |
| 相邻列 BLB–BL | 67 aF | 256 aF |
| 同列 BL–BLB | 0.8 aF | 672 aF |
| 边缘 cell 内部 QX/QBX/Q/QB | 370/387/280/283 aF | 371/387/280/283 aF（不变） |

QX/QBX 和外围网络之间没有直接耦合。BL 比 BLB 多约 0.5 fF（col 15 多 1.8 fF），PUF 时 WL 已关，不影响决定。

## 3. 标称 tb（TT / 27 °C / 1.0 V）

tb 和旧 array tb 的区别、极性表、节点名见 `setup/ws_macro_flow_and_tb.md` §7。macro instance 名 `IARR`，cell 节点 `/IARR/XARR_I0_<row>__I0_<col>__{Q,QB,QX,QBX}`，内部 `/IARR/wl<0>`、`cutb<0>`、`bl<c>`、`preb`、`peval`、`we`。

- ADE 在 calibre view 里解析不到这些节点名，Save 勾不上 → 用 `setup/save_macro.scs`（Spectre 原生 `save`）。初始条件用 `setup/ic_macro_resolved.scs`。Outputs 可直接 Import `setup/ws_macro_ade_outputs.csv` + `ws_macro_mc_add.csv`。
- APS、4 线程、errpreset conservative：一次约 6 分钟。不要开 `++aps` 和 post-layout optimization（会合并小寄生）。

| 量 | array PEX REF | ws_macro | 说明 |
|---|---|---|---|
| t_write | 50.9 ps | 136 ps | WE 也要经过 buffer |
| t_100mV / t_200mV | 32.8 / 62.8 ps | 47.3 / 90.6 ps | C_BL 更大 + SA/写驱动结电容 |
| t_pre_w / t_pre_r | 110 / 106 ps | 403 / 403 ps | 含 ws_pre→preb 三级 driver |
| t_pf_eval | 301 ps | 701 ps | 含 peval/WL driver |
| BLpre / Qrest_puf | — | 0.76 mV / 0.999 V | PUF 下拉干净，row 31 不受扰 |
| 能量 read / write / PUF（含 driver） | 336 / 425 / 886 fJ | 537 / 876 / 1514 fJ | macro 数字包含 driver，不能直接相减比较 |
| 空闲漏电 | 5.6 µW | 15.4 µW | 外围漏电 |

时序从内部 `wl<0>` 量（去掉输入 driver 延迟）；`cutb<0>` 比 macro 输入晚约 70 ps（24.07 ns）。标称（无失配）时 row 0 的 cell 都落在 Q = 0（array 时是 1），说明系统偏移 (systematic offset) 换了符号，大小要靠 MC 判断。

## 4. PUF 均匀性 MC

- `stat_mis` + tt，50 点，seed 12345；row 0 的 16 个 cell 同时做 PUF → 800 个样本。Max Jobs 4 × 3 线程。分析脚本 `scripts/weight_sram/analyze_ws_macro_mc.py`。

| 量 | ws_macro | 单 cell PEX stage B |
|---|---|---|
| U | **48.9 %**（391/800，CI 45.4–52.3 %） | 51.6 %（48.5–54.7 %） |
| min-entropy | 0.968 | 0.95 |
| 每点 16 列里 1 的个数，标准差 | 2.06（二项分布 2.0） | — |
| 各列 U | 38–58 %，χ² = 12.3（15 自由度，p ≈ 0.65） | — |
| 边缘列 c0 / c15 | 56 % / 54 % | — |

- 没有整体偏置（CI 重叠），没有行内相关（标准差 = 二项分布值），没有列/边缘效应。
- 按 $\Delta U\approx0.4\,\delta/\sigma$（σ = 45.7 mV）反推系统偏移 $|\delta|\approx1.3$ mV（估算），可以忽略。
- 50 点的功能指标稳定：t_pf_eval 702–711 ps，BLpre ≤ 0.81 mV，Qrest_puf ≥ 0.9993 V，dXhold 均值 0.05 mV（σ 10 mV，来自失配）。

## 5. 下一步（12-14 已全部处理，见 `ws_macro_handoff.md`）

- ~~LEF 里 ws_macro 只有 M1–M6 OBS，阵列上方加 M7 OBS~~ → 已做（12-14，`ws_macro_m7.lef`，M7 OBS 从 LEF y = 4.0 µm 起）。
- ~~和 Ana 的其余部分合并~~ → 12-14 已交给 Ana 做 APR、全芯片 DRC/LVS（结果待 Ana）。
- ~~团队二选一~~ → 12-14 定为 Ana 的 `AL_periph` 流程（Hans 的 `weight_sram_macro` 作为他自己的对比流程）。
