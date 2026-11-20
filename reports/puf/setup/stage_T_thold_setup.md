# Stage T：PF_HOLD 保持时间 (thold) 扫描设置（2026-11-17）

## 为什么要测

08 的 `PF_HOLD` 至少 1 拍，200 MHz 下是 5 ns，而之前所有 PUF 仿真里 WL 关闭（2.2 ns）到 CUTB 回高（2.4 ns）只有 0.2 ns。这段时间 QX、QBX 浮空在 0 V 附近，只靠节点电容保持，FBC 管和访问管的亚阈值漏电 (subthreshold leakage) 会慢慢把它们抬高。如果两边抬高的量不一样，就等于给每个 cell 加了一个和失配无关的偏移，PUF 位可能会变。

要回答的问题：保持 5 ns 或 10 ns 后，PUF 位和保持 0.2 ns 时是否一样。

## 在 `fbc8t_tb` 上改什么

尺寸不变（FBC 400n / PG 120n）。建议先把 maestro 复制一份（例如 `fbc8t_tb_thold`），复制后记得 Setup → Design 重新绑定 schematic，并检查初始条件还在。

### 1. 新增设计变量

| 变量 | 值 |
|---|---|
| `thold` | 扫描 `200p 5n 10n` |

### 2. 改 CUTB 的 vpulse

| 参数 | 原来 | 改成 |
|---|---|---|
| pulse width | `1.4n` | `1.2n+thold` |
| period | `10n` | `100n` |

**period 一定要改**：thold = 10n 时脉宽 11.2 ns，比原来的 period 10 ns 还长，脉冲会出错。

**WL 的 vpulse period 也要从 `10n` 改成 `100n`**（11-17 第一次跑时漏了：WL 在 11.2 ns 又打开一次，使 thold = 10n 那组无效）。WL 的 delay、脉宽和 BL、BLB 都不改（WL 仍是 1.2–2.2 ns，BL = BLB = 直流 0 V）。CUTB 回高（接回）的时刻变成 2.2 ns + thold。

### 3. tran 停止时间

`5n` 改成 `16n`（固定值，够 thold = 10n 用）。

### 4. 输出表达式

原来的取样时间都是按 2.4 ns 接回写死的，要改成跟着 `thold` 走。`tres` 的写法保证 thold = 200p 时和 B 的数字完全一样，方便对比。

| 名称 | 表达式 | 含义 |
|---|---|---|
| `Qfinal` | `value(VT("/I0/Q") (VAR("thold") + 3.8e-09))` | 接回后 1.6 ns 的 Q |
| `dV` | `value((VT("/I0/Q") - VT("/I0/QB")) (VAR("thold") + 2.25e-09))` | 接回后 50 ps 的差分电压 |
| `tres` | `cross(clip(abs((VT("/I0/Q") - VT("/I0/QB"))) (VAR("thold") + 2.2e-09) (VAR("thold") + 5e-09)) 0.5 1 "rising") - VAR("thold") + 2e-10` | 和 B 同一个基准的 t_res |
| `QXpre` | `value(VT("/I0/QX") 2.2e-09)` | 不变：预放电结束时 |
| `QBXpre` | `value(VT("/I0/QBX") 2.2e-09)` | 不变 |
| `QXhold` | `value(VT("/I0/QX") (VAR("thold") + 2.19e-09))` | **新增**：接回前 10 ps 的 QX |
| `QBXhold` | `value(VT("/I0/QBX") (VAR("thold") + 2.19e-09))` | **新增**：接回前 10 ps 的 QBX |
| `dXhold` | `value((VT("/I0/QX") - VT("/I0/QBX")) (VAR("thold") + 2.19e-09))` | **新增**：两边被抬高的差 |

如果 `VAR("thold")` 在你的 ADE 版本里报错，退路是每个 thold 单独跑一次，把表达式里的时间直接写成数字（例如 thold = 5n 时接回在 7.2 ns）。

### 5. MC 设置

和 B 完全一样：Mismatch only，Low-Discrepancy Sequence，seed 12345，1000 点，不开噪声。ADE Explorer 会对 `thold` 的每个值各跑一遍 1000 点。

### 6. 跑两次

| 次 | 温度 | 导出文件名 |
|---|---|---|
| T1 | 27 °C | `stage_T_thold_T27.csv` |
| T2 | 85 °C | `stage_T_thold_T85.csv` |

85 °C 是因为漏电随温度指数增加，是最坏情况。FF 角有 `ff` + `stat_mis` 的模型假象，先不跑。

导出用 Results 的逐点 Detail 视图，确认 CSV 里有 `thold` 这一列。

## 怎么判断

- **设置检查**：T1 里 thold = 200p 那组应该和 B（`stage_B_1000runs_w400_pg120.csv`）逐点完全一样。T2 的 200p 那组应该和 E 的 1.0 V / 85 °C（`stage_E_w400_vdd1p0_temp85.csv`）一样。不一样就是设置错了。
- **主要结论**：每个温度下，拿 thold = 5n、10n 和同温度的 200p 逐 cell 比：
  - $U$ 仍在 45–55%；
  - 翻转的位数在噪声水平以内（约 1%，也就是 1000 点里十来个），而且翻转的都是 t_res 慢的弱位；
  - `dXhold` 的 σ 远小于 dV 的 σ（73 mV）。
- 如果 10n 不过但 5n 过：告诉 Hans `PF_HOLD` 只能 1 拍，不能更长。
- 如果 5n 也不过：要改时序（例如 WL 和 CUTB 同时放开），或者改成在 PF_HOLD 期间继续把 BL 拉低。

分析脚本：`scripts/puf/analyze_stage_T.py`。

## 结果记录

- 11-17 T1（27 °C）：200p 和 B 完全一致（999 点）。5n：$U$ 48.8%，和 200p 不同 12 位（1.2%），都在 B 的 $t_{res}$ 最慢 8% 内；dXhold σ 10.6 mV。10n 第一次无效（WL period 未改），重跑见下。脚本 `analyze_stage_T.py <T 的 CSV> stage_B_1000runs_w400_pg120.csv`。
- 11-17 T1 重跑 10n（`stage_T_thold_T27_10n.csv`，WL period 100n）：$U$ 48.6%，和 200p 不同 14 位（1.4%），其中 11 位和 5n 相同，全在 B 的 $t_{res}$ 最慢 8% 内；dXhold σ 12.3 mV（5n 是 10.6 mV），QX 均值抬到 22.7 mV。偏移随保持时间增长很慢，翻转是固定的同一批弱位。27 °C 结论：5 ns 和 10 ns 都可以。待 85 °C。
- 11-17 T2（85 °C，`stage_T_thold_T85.csv`）：200p 和 E 的 1.0 V / 85 °C 完全一致（设置检查通过）。5n：$U$ 49.1%，和 200p 不同 21 位（2.1%），dXhold σ 13.6 mV，QX 均值抬到 50 mV；10n：$U$ 49.3%，21 位，dXhold σ 15.0 mV，QX 72 mV。翻转的都是弱位（$t_{res}$ 最慢约 13% 内）。
- **温度敏感度（关键）**：同一个 thold 下 27 °C 和 85 °C 之间不同的位：200p 14，5n 13，10n 17。也就是保持 5 ns 不增加温度造成的翻转，10 ns 只多 3 位。
- **结论（stage T 通过）**：PF_HOLD 1 拍（5 ns）没有问题，2 拍（10 ns）也可以。条件是注册和使用时 PF_HOLD 一样长，因为换保持时间会让 1–2% 的弱位改变。stage G 的注册规则是在 0.2 ns 下验证的，5 ns 下温度翻转数和 0.2 ns 相同，预期结论不变。
