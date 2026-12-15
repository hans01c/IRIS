# 阵列 MC：失配下的时序与数据残留 (data remanence)

条件：SS + `stat_mis`，Mismatch only，Random，50 点，seed 12345，0.85 V，27 °C，`cbl` 8 fF，`wwd` 1u，WDL 与 WL0 同时打开（setup 见 `setup/corner_mc_setup.md` §8）。全阵列 512 个 cell 都有失配，统计的是目标 cell `/IARR/I0<0>/I0<0>`。

## MC-A（③ 写 Q=0），2026-11-19，原始 CSV 不在 repo 里（组里共享文件夹 `weight_sram/mc_a_write0.csv`），分析脚本 `scripts/weight_sram/analyze_mc_remanence.py`

| 量 | 最小 | 平均 | σ | 最大 | 标称 SS/0.85 V/27 °C（无失配） |
|---|---|---|---|---|---|
| `t_50mV` | 34.2 ps | 40.8 ps | 4.0 ps | 56.9 ps | 40.3 ps |
| `t_100mV` | 66.6 ps | 81.7 ps | 9.3 ps | **123.1 ps** | 80.3 ps |
| `t_200mV` | 130.9 ps | 164.8 ps | 20.5 ps | **256.9 ps** | 161.3 ps |
| `t_write`（49 点） | 59.8 ps | 66.5 ps | 2.9 ps | 74.0 ps | 66.3 ps |
| `t_BL10` | 44.4 ps | 47.5 ps | 1.4 ps | 52.5 ps | 47.6 ps |
| `t_pre_w` | 126.5 ps | 130.6 ps | 2.3 ps | 138.0 ps | 130.8 ps |
| `t_pre_r` | 109.8 ps | 122.6 ps | 3.3 ps | 128.7 ps | 122.7 ps |
| `t_pf_eval` | 298.5 ps | 303.3 ps | 2.3 ps | 308.4 ps | 302.5 ps |
| `QXpre` / `QBXpre` | | 8.2 / 6.8 µV | | 10.4 / 9.0 µV | |
| `dXhold` | −5.2 mV | 0.1 mV | 2.7 mV | 9.4 mV | 0.9 µV |
| `dVpuf`（重连后 50 ps） | −63.2 mV | 2.2 mV | 29.4 mV | 78.5 mV | |
| `Qpuf` = 1 的比例 | 27/50 = 54% | | | | |

- **读时间**：失配下 `t_100mV` 最坏 123 ps，`t_200mV` 最坏 257 ps，仍然远小于 1 clk（5 ns）。读时间的分散（σ/均值约 11–12%）来自读路径 M7/M4/M0 的失配，比写和预充的分散（2–4%）大，这符合预期：读电流只靠 cell 自己的小管子。
- **PUF**：50 个点的 `Qpuf` 全部干净地落到 0 或 VDD，没有亚稳态 (metastability)；1 的比例 54%，在 50 点的统计误差内（约 ±7%）。预放电残余 ≤ 10 µV。
- **第 23 点 `t_write` 是 eval err，不是写失败**：这个点的读时间正常（读出 Q=0）。原因是目标 cell 上电后由失配决定的初始状态本来就是 Q=0，③ 写 0 时 Q 不翻转，所以找不到 Q 的下降沿。
- `dXhold` 的 σ 只有 2.7 mV，远小于 `dVpuf` 的 σ（29 mV），说明 PF_HOLD 期间的漏电不会主导 PUF 结果。

## MC-B（③ 写 Q=1），2026-11-19，原始 CSV：`weight_sram/mc_b_write1.csv`

同一 seed、同样 50 点，所以第 $k$ 个点的失配与 MC-A 完全相同，只有 PUF 之前存的数据不同。

**逐点对比（B − A）**

| 量 | 结果 |
|---|---|
| `Qpuf` 不同的点数 | **0 / 50** |
| `dXhold` 的差 | 均值 −0.9 µV，σ 11 µV，最大 47 µV |
| `dVpuf` 的差 | 均值 3.3 µV，σ 60 µV，最大 0.19 mV |
| 最弱的一位 | 第 8 点，$|dV_{puf}|$ = 0.77 mV（A、B 都是），仍比残留造成的最大偏移大约 4 倍 |

**读 Q=1 的时序**：`t_100mV_Q1` 最大 97 ps，`t_200mV_Q1` 最大 196 ps，比读 Q=0（123 / 257 ps）还快一点，最坏值以 MC-A 为准。

## 结论

- **不需要 Write Reset（SS/0.85 V schematic）。** ⚠️ 12-14 补充：FF/1.0 V/85 °C PEX 下不成立，13/320（4.1%）PUF 位偏向旧数据，见 `results_ws_macro_sa.md` §5；决定：PUF 只在上电后、写权重前评估，Write Reset 留作 future work。 原结论：在失配下，PUF 之前写 0 还是写 1，对 PUF 位没有影响（0/50 不同）。残留造成的偏移最大约 0.2 mV，而 PUF 的 $dV$ 分布 σ 约 29 mV（重连后 50 ps），两者相差两个数量级以上。预放电 (pre-discharge) 已经把 QX/QBX 拉到 10 µV 以下，旧数据基本被擦干净。
- 在 512 个 cell 里，可能会有极少数 $|dV|$ < 0.2 mV 的位受残留影响。但这样的位比噪声 (noise) 和 V/T 引起的翻转弱得多，本来就会在注册 (enrollment) 时被 mask 掉（stage G），所以不需要额外处理。
- **失配下的最坏读时间**（SS/0.85 V/27 °C）：$t_{100\text{mV}}$ = 123 ps，$t_{200\text{mV}}$ = 257 ps。交给 Hans 的读时间用这两个值，仍远小于 1 clk。
- 局限：50 点只能说明残留效应很小，不能给出精确的翻转概率；这是 schematic 级结果，PEX 后如果 Q/QB 两侧电容不对称，需要按 stage C 重新检查。
