# PEX 后重跑 PUF：stage B、D、E、G（2026-12-04 至 12-06）

原始 CSV 和 PEX netinfo 不进 repo（放在组里的共享文件夹），文中的文件名只作记录。脚本见 `scripts/puf/`。

**结论**：PEX 后第一次跑 B 时 $U$ = 45.8%，偏向 Q = 0，原因是 WL 对 QX、QBX 的耦合不对称（差 16 aF）。在 QBX 一侧加一段配平 M1 stub 后，$U$ = 51.6%（CI 48.5–54.7）。再用最终版 cell 重跑 D、E、G：噪声原始 BER 1.08%（原理图 1.4%），6 个 V/T 角 $U$ 50.9–51.8%，按推荐的注册规则屏蔽约 7% 后出错率 $1.7\times10^{-4}$（原理图 $3.3\times10^{-4}$），128-bit 密钥 3 倍重复码 $P_{fail}\approx1.1\times10^{-5}$。**PEX 后 B、D、E、G 全部通过。** C、F、T 不需要重跑（见最后一节），P 没有重跑。

## Stage B（12-04）

设置和 `results_stage_B_resize.md` 相同：TT，27 °C，VDD 1.0 V，只开失配 (mismatch only)，1000 点，LDS，seed 12345，thold 200p。唯一的区别是 tb 通过 config view 把 `fbc8t` 换成了 calibre view（Calibre xRC，R + C + CC）。
数据：`stage_B_1000runs_PEX.csv`；脚本：`analyze_stage_B.py`。

| 指标 | 原理图 400n/120n | PEX 后 |
|---|---|---|
| 均匀性 $U$ | 48.8%（CI 45.7–51.9） | **45.8%（CI 42.7–48.9）** |
| 未分开 (unresolved) | 0 | 0 |
| $\Delta V$@2.45 ns 均值 | −0.20 mV（不显著） | **−8.97 mV（显著，6.2 个标准误）** |
| $\Delta V$@2.45 ns 的 $\sigma$ | 72.7 mV | 45.7 mV |
| $t_{res}$ 均值 / $\sigma$ / 最大 | 2.478 ns / 12.7 ps / 2.585 ns | 2.505 ns / 20.2 ps / 2.622 ns |
| 预放电 QX/QBX@2.2 ns 最大 | 29.8 µV | 25 µV |
| dXhold $\sigma$ / 最大 | — | 2.9 mV / 9.5 mV |
| 估计原始 BER（$\sigma_n$ = 3 mV） | 1.22% | 1.81% |

注意：calibre view 里的器件名变了（M4 → MM4 …），Spectre 给每个器件分配的随机数也跟着变了。新旧两次逐点 $\Delta V$ 的相关系数只有 −0.22，所以只能比较统计量，不能逐位对比。

## 解读

- **PEX 引入了偏向 Q = 0 的系统性偏置。** 单点无失配时 $\Delta V=-9.3$ mV，MC 均值 −9.0 mV，两者一致。$U$ 从 48.8% 降到 45.8%，95% CI 不再包含 50%。
- **原因：WL 对 QX、QBX 的耦合不对称。** 按 PEX 的耦合电容统计：$C_{QX\text{-}WL}=60.9$ aF，$C_{QBX\text{-}WL}=44.5$ aF，差 16 aF。PF_EVAL 结束时 WL 下降，QX 被往下拉得比 QBX 多。QX 是右边反相器（输出 QB）的输入，QX 越低，QB 越容易变高，所以 cell 偏向 Q = 0。其他节点对 CUTB、VDD 的耦合基本对称（差 < 3 aF）。QB–WL 19.7 aF 对 Q–WL 0 aF 方向相反，部分抵消。
- **$\sigma_{\Delta V}$ 变小、$t_{res}$ 变慢**：寄生电容让再生 (regeneration) 变慢了约 27 ps，固定在 2.45 ns 量到的 $\Delta V$ 就小了。这本身不减少熵，但同样的噪声下弱位会多一点，估计 BER 从 1.2% 升到 1.8%。注册时的遮罩 (masking) 本来就是为了处理弱位的，所以应该仍然有效。
- **能不能用**：每位最小熵 $H_\infty=-\log_2(0.542)\approx0.88$（论文实测 0.91–0.93）。约 479 个保留位里有效熵约 420 bit，128-bit 金钥加 3 倍重复码所需的 384 位仍然够。可以接受，但不理想。

## 可选修正

把 WL 的 M3 横线挪离 QX 的走线，或者在 QBX 一侧加一小段同样靠近 WL 的走线，让 $C_{QX\text{-}WL}$ 和 $C_{QBX\text{-}WL}$ 的差距从 16 aF 缩到几 aF。修完后重跑 DRC、LVS、PEX 和单点（看 $\Delta V$ 是否接近 0），再跑一次 B。

## 12-05 尝试修正

把 WL 的 M3 挪开，离 QX 的 M1 水平间距 0.115 µm，然后重新 PEX（R + C + CC）：$C_{QX\text{-}WL}$ 从 60.9 降到 59.4 aF，$C_{QBX\text{-}WL}$ 仍是 44.5 aF，差从 16.4 aF 只降到 14.9 aF，基本没有效果。数据：`../weight_sram/fbc8t_pex_rve_netinfo_1205.txt`。

决定（建议）：接受 $U$ = 45.8%，偏置原因写进报告，不再继续修版图。要真正修好，需要把 WL 挪开一个 track 以上，或者在 QBX 一侧加约 15 aF 的配平金属。

## 12-05 配平后的结果（最终版）

修正：WL 的 M3 挪离 QX 的 M1（0.115 µm），并在 QBX 一侧加一段与 WL 平行的 M1 stub（长 0.15 µm，与 WL 间距 0.145 µm）。PEX：WL 耦合差从 +16.4 降到 −0.7 aF；CUTB 耦合差 −6.1 aF（stub 带进来的）；QBX 总电容 0.387 fF，QX 0.371 fF。每一步的单点 $\Delta V$（无失配）：未修 −9.3 mV → 长 stub +10.6 → 0.15 stub +7.1 → 拉大间距 +4.5 mV。
数据：`stage_B_1000runs_PEX_fix.csv`，`../weight_sram/fbc8t_pex_rve_netinfo_1205_stub015_gap145.txt`。

| 指标 | 原理图 | PEX（未修） | **PEX（配平后）** |
|---|---|---|---|
| 均匀性 $U$ | 48.8%（45.7–51.9） | 45.8%（42.7–48.9） | **51.6%（48.5–54.7）** |
| $\Delta V$ 均值 | −0.2 mV | −9.0 mV | +4.6 mV |
| $\sigma_{\Delta V}$ | 72.7 mV | 45.7 mV | 45.2 mV |
| $t_{res}$ 均值 / $\sigma$ | 2.478 ns / 12.7 ps | 2.505 ns / 20.2 ps | 2.508 ns / 20.8 ps |
| 未分开 | 0 | 0 | 0 |
| 预放电残余最大 | 30 µV | 25 µV | 25 µV |
| dXhold $\sigma$ | — | 2.9 mV | 2.9 mV |
| 估计 BER（$\sigma_n$ = 3 mV） | 1.22% | 1.81% | 1.57% |

结论：配平后 $U$ = 51.6%，95% CI 包含 50%，每位最小熵 $-\log_2(0.516)\approx0.95$（论文 0.91–0.93）。均值仍有 +4.6 mV 的小偏移（统计上显著，3.2 个标准误），但对均匀性的影响已经在统计误差范围内。**PEX 后 stage B 通过。**

## 12-05/06 PEX 后重跑 D、E、G（calibre view，最终版 cell）

不重跑的项：C（本身就是 PEX 判据）、F（DC 裕度不受寄生 C 影响）、T（保持时间，与寄生关系小）、P（可选）。数据都以 `stage_B_1000runs_PEX_fix.csv`（无噪声、1.0 V、27 °C）为参考。calibre view 下 MC 和噪声的随机序列都与原理图不同，只比统计量。

**Stage D（噪声，1.0 V/27 °C）**：`stage_D_PEX_nseed{1..4}.csv`

| seed | 1 | 2 | 3 | 4 | 平均 |
|---|---|---|---|---|---|
| 翻转（PEX） | 24 | 5 | 7 | 7 | 1.08% |
| 噪声造成的 $\Delta V$ 偏移 | −4.5 | −0.5 | −1.35 | −0.16 mV | |

原理图 9 个 seed 为 3–41 个，平均 1.4%。所有翻转都是弱 bit（tres 在最慢的 6% 以内）。

**Stage G 补跑（0.85/1.15 V，27 °C，无噪声）**：`stage_G_PEX_0p85.csv`、`stage_G_PEX_1p15.csv`。相对 B 翻转 30 / 33 个（原理图 25 / 28），$U$ 52.4% / 50.9%。

**Stage E（6 个 V/T 角）**：`stage_E_PEX_vdd*_temp*.csv`

| 角 | 0.9 V/27 | 1.1 V/27 | 0.9 V/85 | 1.0 V/85 | 1.0 V/−20 | 1.1 V/−20 |
|---|---|---|---|---|---|---|
| 翻转（PEX） | 18 | 24 | 8 | 19 | 15 | 2 |
| 翻转（原理图） | 18 | 16 | 6 | 14 | 15 | 7 |
| $U$（PEX） | 51.8% | 51.0% | 51.8% | 50.9% | 51.7% | 51.8% |

**Enrollment（推荐规则）**：3 次 1.0 V 带噪声读 + 0.85 V + 1.15 V，任何不一致都 mask，key 取多数。4 个 noise seed 轮流当测试集（其余 3 个用于 enrollment），测试集还包括 B 和 E 的 6 个角，共 8 次读/cell。脚本 `analyze_enrollment.py`。

| | mask 比例 | 失败 / 观测 | 失败率 $p$ | 128 bit, rep-3：$P_{fail}\approx128\cdot3p^2$ |
|---|---|---|---|---|
| 原理图 | 5.5–5.7% | 10 / 30192 | $3.3\times10^{-4}$ | $4\times10^{-5}$ |
| **PEX** | 6.5–7.0% | 5 / 29800 | $1.7\times10^{-4}$ | $1.1\times10^{-5}$ |

PEX 的 5 次失败全部来自 noise seed 1（那条噪声波形整体偏移 −4.5 mV），E 的 6 个角在 enrollment 后 0 失败。原理图在同一测试集上的失败主要出现在 E 角。

**结论：PEX 后 stage B、D、E、G 全部通过**，enrollment 后的可靠性与原理图同一量级。mask 约 7%，512 个 cell 约留下 476 个，够 rep-3 的 384 bit。
