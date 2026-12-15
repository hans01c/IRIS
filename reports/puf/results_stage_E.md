# Stage E 结果：电压/温度 (voltage/temperature) 稳定性（2026-10-30）

> 旧尺寸（200n / 150n）、2026-10-30 的结果，保留作方法参考。新尺寸的结果见 `results_stage_B_resize.md`，最终注册规则（5 次读、屏蔽约 6.4%、3 倍重复码）见 `results_stage_G.md`。

设置：同一批 1000 个失配 MC 样本 (mismatch MC samples)（seed 12345，LDS），TT 工艺，无噪声；参考 (reference) = Stage B（1.0 V / 27 °C）。脚本：`analyze_stage_E.py`。

## 1. 各条件结果

| 条件 | 均匀性 $U$ | 相对 B 翻转 (flips) | 未稳定 (unresolved) |
|---|---|---|---|
| 0.9 V / 27 °C | 50.0% | 21 (2.1%) | 0 |
| 0.9 V / 85 °C | 49.7% | 6 (0.6%) | 0 |
| 1.0 V / 85 °C | 49.3% | 18 (1.8%) | 0 |
| 1.0 V / −20 °C | 50.2% | 15 (1.5%) | 0 |
| 1.1 V / 27 °C | 49.5% | 22 (2.2%) | 0 |
| 1.1 V / −20 °C | 49.7% | 8 (0.8%) | 0 |

- $U$ 在所有角 (corner) 都在 49%–50%，没有系统性偏置 (systematic bias)。
- 和 Stage D（噪声）不同，V/T 翻转是**双向**的（0→1 和 1→0 都有），说明是各单元偏移 (offset) 随 V/T 变化跨过零点，不是共模 (common-mode) 效应。

## 2. 不稳定单元 (unstable cells) 和弱位屏蔽 (weak-bit masking)

把 D 的噪声翻转和 E 六个条件的翻转合并：**53 个单元（5.3%）至少翻过一次**，全部满足 $t_{res,B}\ge 2.487$ ns，也就是都在 B 里稳定时间 (resolution time) 最慢的尾部。

| 屏蔽规则 | 保留位数 | 保留下来的不稳定单元 |
|---|---|---|
| 屏蔽 $t_{res}$ 最慢 10%（> p90） | 903 | 1（$t_{res}$ = 2.487 ns，只在 1.1 V / 27 °C 翻） |
| 屏蔽 $t_{res}$ 最慢 15%（> p85 = 2.484 ns） | 861 | **0** |
| 屏蔽 $t_{res}$ 最慢 20%（> p80） | 817 | 0 |
| 按 $\lvert\Delta V\rvert$ 最小屏蔽 20% | 800 | 3 |

- $t_{res}$ 比 $\lvert\Delta V\rvert$ 更能预测不稳定（$\Delta V$ 在 2.45 ns 采样，对最慢的单元来说还没完全分开）。
- 物理上一致：$t_{res}\approx\tau\ln\!\left(V_{DD}/\lvert\delta_0\rvert\right)$，$t_{res}$ 越大说明初始偏移 $\lvert\delta_0\rvert$ 越小。

## 3. 位预算 (bit budget)

512 个单元的阵列屏蔽 15% 后剩约 $0.861\times512\approx441$ 位，128 bit 密钥加 $n_r=3$ 重复码 (repetition code) 需要 384 位，够用。

## 4. 结论

**TT 原理图级 (schematic-level)：PUF 可行 (go)。** 在噪声和 ±10% VDD、−20/27/85 °C 下，所有不稳定单元都落在 $t_{res}$ 最慢的约 15% 里，屏蔽后在这组样本上 0 翻转。

注意：
- 芯片上量不到 $t_{res}$，实际的弱位检测 (weak-bit detection) 要在注册 (enrollment) 时重复评估多次（最好跨 V/T），把翻过的位标掉。
- 这只是 1000 个样本、TT 工艺；0/861 的 95% 上界约为 $3/861\approx3.5\times10^{-3}$ 每位，要得到 $P_{key}<10^{-6}$ 还要靠 TMV + 重复码。
- 剩下：~~可选 ss/ff 工艺角；测试 F~~ → F、P 已完成（`results_stage_F.md`、`results_stage_P.md`）。
