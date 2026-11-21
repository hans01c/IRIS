# Stage T：PF_HOLD 保持时间 (thold) 扫描结果

**为什么测**：08 的相位按时钟量化，200 MHz 下 PF_HOLD 至少 1 拍（5 ns），而单 cell 仿真原来只用 0.2 ns。PF_HOLD 期间 QX/QBX 浮空，会经 FBC 管 M4/M5 漏电，可能让 PUF 偏向某一边。

**设置**：`fbc8t_tb`，同 stage B 的 MC（Mismatch only，LDS，1000 点，seed 12345），thold = 200p / 5n / 10n，27 °C 和 85 °C。详细步骤见 `setup/stage_T_thold_setup.md`，分析脚本 `scripts/puf/analyze_stage_T.py <T 的 CSV> <B 或 E 的 CSV>`。

## 结果（2026-11-17）

- 11-17 T1（27 °C）：200p 和 B 完全一致（999 点）。5n：$U$ 48.8%，和 200p 不同 12 位（1.2%），都在 B 的 $t_{res}$ 最慢 8% 内；dXhold σ 10.6 mV。10n 第一次无效（WL period 未改），重跑见下。脚本 `analyze_stage_T.py <T 的 CSV> stage_B_1000runs_w400_pg120.csv`。
- 11-17 T1 重跑 10n（`stage_T_thold_T27_10n.csv`，WL period 100n）：$U$ 48.6%，和 200p 不同 14 位（1.4%），其中 11 位和 5n 相同，全在 B 的 $t_{res}$ 最慢 8% 内；dXhold σ 12.3 mV（5n 是 10.6 mV），QX 均值抬到 22.7 mV。偏移随保持时间增长很慢，翻转是固定的同一批弱位。27 °C 结论：5 ns 和 10 ns 都可以。待 85 °C。
- 11-17 T2（85 °C，`stage_T_thold_T85.csv`）：200p 和 E 的 1.0 V / 85 °C 完全一致（设置检查通过）。5n：$U$ 49.1%，和 200p 不同 21 位（2.1%），dXhold σ 13.6 mV，QX 均值抬到 50 mV；10n：$U$ 49.3%，21 位，dXhold σ 15.0 mV，QX 72 mV。翻转的都是弱位（$t_{res}$ 最慢约 13% 内）。
- **温度敏感度（关键）**：同一个 thold 下 27 °C 和 85 °C 之间不同的位：200p 14，5n 13，10n 17。也就是保持 5 ns 不增加温度造成的翻转，10 ns 只多 3 位。
- **结论（stage T 通过）**：PF_HOLD 1 拍（5 ns）没有问题，2 拍（10 ns）也可以。条件是注册和使用时 PF_HOLD 一样长，因为换保持时间会让 1–2% 的弱位改变。stage G 的注册规则是在 0.2 ns 下验证的，5 ns 下温度翻转数和 0.2 ns 相同，预期结论不变。
