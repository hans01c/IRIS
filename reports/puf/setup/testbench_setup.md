# PUF 单 cell 测试平台设置（A–E、G、P、T、PEX 共用）

F 的断环 SNM / 写入裕度平台另见 `stage_F_setup.md`，G 的注册仿真计划见 `stage_G_enrollment_setup.md`，T 的保持时间扫描见 `stage_T_thold_setup.md`。各阶段结果见上一层的 `README.md`。

## 1. 单元 `fbc8t`

| 晶体管 | 连接 | 宽度变量 |
|---|---|---|
| M2 (P) / M3 (N) | 输入 QX，输出 QB | PU 120n / PD 300n |
| M1 (P) / M0 (N) | 输入 QBX，输出 Q | PU 120n / PD 300n |
| M4 / M5 (N, FBC) | Q–QX、QB–QBX，栅极 CUTB | `wfbc` = 400n |
| M7 / M6 (N, 访问管 access) | BL–QX、BLB–QBX，栅极 WL | `wpg` = 120n |

L 全部 60n。

## 2. 测试平台 `fbc8t_tb`（ADE Explorer maestro）

| 源 | 设置 | 作用 |
|---|---|---|
| VDD | 变量 `vdd` = 1.0 | |
| CUTB | vpulse 1→0：delay 1n，脉宽 1.4n，rise/fall 20p，period 10n，幅度 `vdd` | 1.0–2.4 ns 切断反馈 |
| WL | vpulse 0→1：delay 1.2n，脉宽 1n，period 10n（T 用 100n），幅度 `vdd` | 1.2–2.2 ns 预放电 (pre-discharge) |
| BL、BLB | DC 0 V | 预放电时把 QX、QBX 拉到 0 |

- 分析：`tran` 5 ns，errpreset = conservative。
- 模型：`crn65gplus_2d5_lk_v1d0.scs`，section `tt`。跑 MC 要再加一行 section `stat_mis`，否则报 SPECTRE-16011。
- 输出：

| 名称 | 表达式 | 含义 |
|---|---|---|
| `Qfinal` | `value(VT("/I0/Q") 4e-09)` | PUF 位：> VDD/2 记为 1 |
| `dV` | `value((VT("/I0/Q") - VT("/I0/QB")) 2.45e-09)` | 重连后 50 ps 的差分电压 |
| `tres` | `cross(clip(abs((VT("/I0/Q") - VT("/I0/QB"))) 2.4e-09 5e-09) 0.5 1 "rising")` | $\lvert Q-QB\rvert$ 到 0.5 V 的时间，越慢越弱 |
| `QXpre`、`QBXpre` | `value(VT("/I0/QX") 2.2e-09)`、`value(VT("/I0/QBX") 2.2e-09)` | 预放电是否放干净 |

完全对称（不开 MC）的 cell 重连后会停在亚稳态（约 0.43 V），这时 `tres` 显示 eval err 是正常的。

## 3. Monte Carlo 设置

- Statistical Variation = **Mismatch**（只开失配）
- Sampling = **Low-Discrepancy Sequence (LDS)**，Seed = **12345**，First Point = 1，1000 点
- Corners 不勾

同一个 seed 下每个点的失配完全一样，所以不同阶段可以一个 cell 一个 cell 地对比。要单独重跑第 $k$ 点，设 First Point = $k$、点数 = 1，结果和原来那次相同。LDS 会让游程检验 (runs test) 偏高，要做随机性检验时另外用 Random 跑。

**导出**：Results 选逐点的 Detail 视图 → 导出 CSV。不要导出 Yield / Mean 汇总表，那样没有逐点数据。

## 4. 各阶段在共用设置上改什么

| 阶段 | 改动 | CSV 文件名 |
|---|---|---|
| A 标称瞬态 | 不开 MC（Single Run），看 CUTB、WL、QX/QBX、Q/QB 波形 | — |
| B 失配 MC | 第 3 节的 MC，1000 点 | `stage_B_1000runs_w400_pg120.csv` |
| C 负载不对称 | 在 `fbc8t` 里 Q 到 VSS 加电容 `dCq` = 0.05 / 0.1 / 0.2 fF，MC 200 点；跑完删掉 | `stage_C_{0p05,0p1,0p2}fF_200runs.csv` |
| D 瞬态噪声 | B + tran 勾 Transient Noise：Fmax `200G`，Fmin 空，Scale `1`，Noise Seed 填整数（不能用变量），每个 seed 单独跑 | `stage_D_w400_nseed{1..9}.csv` |
| E 电压 / 温度角 | B（不开噪声），改 `vdd` 和温度：0.9/27、0.9/85、1.0/85、1.0/−20、1.1/27、1.1/−20 | `stage_E_w400_vdd*_temp*.csv` |
| G 注册电压 | B（不开噪声），`vdd` = 0.85、1.15 | `stage_G_vdd0p85.csv`、`stage_G_vdd1p15.csv` |
| P 工艺角（PUF） | B，Model Library 里 `tt` 换成 `ss` / `ff`（保留 `stat_mis`） | `stage_P_ss.csv`、`stage_P_ff.csv` |
| P 工艺角（裕度） | `fbc8t_snm_tb` / `fbc8t_wm_tb` 用 Corners 一次跑 TT/SS/FF/FS/SF；再在最差角补 0.9 V / 85 °C、0.9 V / −20 °C | `stage_P_snm*.csv`；WM 直接读结果表 |
| T 保持时间 | B（不开噪声），CUTB 脉宽改成 `1.2n+thold`，扫描 `thold` = 200p / 5n / 10n；**WL 和 CUTB 的 vpulse period 都要改成 100n**（否则 thold = 10n 那组无效，11-17 踩过）；取样时间跟着 `thold` 走，详见 `stage_T_thold_setup.md` | `stage_T_thold_T27.csv`、`stage_T_thold_T85.csv` |
| PEX | B / D / E / G 的设置不变，用 config view 把 `fbc8t` 换成 calibre view；器件名会变（例如 M7 → MM7），MC 和噪声的随机序列也跟着变，只能比统计量；PEX 必须是 R + C + CC | `stage_B_1000runs_PEX_fix.csv`、`stage_D_PEX_nseed{1..4}.csv`、`stage_E_PEX_*.csv`、`stage_G_PEX_{0p85,1p15}.csv` |

噪声注意：同一个 noise seed 对所有 MC 点用的是同一组噪声波形，所以一个 seed 里的翻转几乎都朝同一方向，翻转数在 seed 之间波动很大。

## 5. 常见坑

- **复制来的 maestro 会继续绑着旧的 schematic**：Setup → Design 重新选，并看一眼窗口底部状态栏。重新绑定后初始条件 (initial condition) 可能会丢，要重设。
- **跑完 D 记得关掉 Transient Noise**，不然后面 E / G 会混进噪声。
- **Corners 的 Model Files 会替换全局 Model Library 里同一个模型文件的第一行**。如果第一行是 `stat_mis`，`tt` 会被保留下来，和角的 section 同时 include。实测角的 section 会覆盖 `tt`（取消 `stat_mis` 后重跑数值完全一致），但最好在不跑 MC 时先取消 `stat_mis`，让 corner 直接替换 `tt`。
- **`ff` + `stat_mis` 在个别抽样点上会给出坏的模型参数**（FF 第 86 点：M2 栅极电流约 120 µA，正常应为 nA 级），Spectre 不报 warning。看到预放电失败或接回前就分开的点，先单点重跑查电流，再决定是不是剔除。
- Model Library 里 PDK 默认勾了一堆 `tt_*`（`tt_bip`、`tt_33`、`tt_hvt` 等），都是别的器件，不影响 `nch_mac` / `pch_mac`。
- SNM 导出时，要把所有角、所有 `vwl` 的 QX/QBX/Q/QB 曲线都 plot 到同一个 graph 再导出，漏选的曲线不会出现在 CSV 里。
- 学校服务器 home 目录配额小（3 GB），超了会报 EXPLORER-2237，还可能把 maestro 设置写坏（12-05 发生过）：
  - 仿真数据不要放 home。实验室工作站按 CMC 规定在 `~/.cdsenv` 里用 `asimenv.startup saveDir` / `saveResDir` 指到 `/nobackup/<user>`（改完重启 Virtuoso，并检查每个 maestro 的 Project Directory）；ug 机器没有 `/nobackup`，用 `/tmp/<user>_sim`。
  - MC 表单里的 **Save Waveforms (Simulation Data)** 要取消勾选，它会盖过 Save Simulation Data 的设置，把波形全存下来。
  - maestro 设置丢了（`active.state` 被写成空的）：先关 Virtuoso，再用 `test_states/ExplorerRun.N.state` 覆盖 `active.state`，打开后重新检查 design view 和 Project Directory（12-05 实测有效）。
- 输出 label 的 floating net 警告不影响仿真。
