# reports/puf/

[← 返回 IRIS 总览](../../README.md) · [全部报告](../README.md)

Weight SRAM 兼作 SRAM-PUF 的单 cell 验证结果（Shenghao Jin）。电路是 Ashok JSSC 2025 Fig. 7 的 8T 反馈切断 (feedback-cut, FBC) cell，用在 32×16 weight SRAM 上，提供 512 个 PUF 位。

这里只放精选结果。原始 CSV（约 15 MB）不进 repo，脚本说明见 `scripts/puf/README.md`。

## 电路和尺寸

`fbc8t`：两个交叉耦合反相器，中间多两颗 NMOS FBC 管把反馈切断。

| 晶体管 | 连接 | 尺寸 (W/L) |
|---|---|---|
| M2 (P) / M3 (N) | 输入 QX，输出 QB | PU 120n、PD 300n / 60n |
| M1 (P) / M0 (N) | 输入 QBX，输出 Q | PU 120n、PD 300n / 60n |
| M4 / M5 (N, FBC) | Q–QX、QB–QBX，栅极 CUTB | 400n / 60n |
| M7 / M6 (N, 访问管 access) | BL–QX、BLB–QBX，栅极 WL | 120n / 60n |

PUF 评估：CUTB 拉低切断反馈 → WL 打开、BL = BLB = 0 把 QX、QBX 预放电 (pre-discharge) → WL 关 → CUTB 回高重新接通，cell 由失配 (mismatch) 决定落到 0 还是 1。一般 SRAM 模式下 CUTB 一直为高。

尺寸 400n / 120n 是 11-01 定案的（旧尺寸 200n / 150n 的 read SNM 不够）。

## 结果一览（TT，27 °C，1.0 V，除非另注）

所有 MC 都是只开失配、1000 点、LDS 采样、seed 12345，所以不同阶段可以逐个 cell 对比（C 和 PEX 的 FF 补充是 200 点；calibre view 下 MC 随机序列不同，PEX 结果只比统计量）。

| 阶段 | 测什么 | 结果 | 结论 | 文件 |
|---|---|---|---|---|
| A | 标称瞬态，时序 | 时序正确；预放电约 1.25 ns 完成 | 通过 | — |
| B | 失配 MC：均匀性 $U$、片间 HD | $U$ = 48.8%，HD 50.9%，$t_{res}$ 2.478 ns ± 12.7 ps | 通过 | `results_stage_B_resize.md` |
| C | Q 侧负载不对称容差 | $\Delta C$ = 0.05 / 0.1 / 0.2 fF → $U$ = 53.5 / 59.5 / 74% | 容差 $\lesssim 0.05$ fF，版图两半几何要相同（11-24 版图用 180° 旋转对称；PEX 后 Q/QB 差 0.008 fF、QX/QBX 差 0.010 fF，见 `../weight_sram/results_layout_pex.md`） | `results_stage_C.md`（旧尺寸，原理性） |
| D | 瞬态噪声下重复评估 | 9 个噪声 seed，原始 BER 1.4% | 通过 | `results_stage_D.md`、`results_stage_B_resize.md`、`results_stage_G.md`（seed 3–9） |
| E | 电压 / 温度角（0.9–1.1 V，−20–85 °C） | 每角 $U$ 48.5–49.2%，翻转 0.6–1.8% | 通过 | `results_stage_E.md`、`results_stage_B_resize.md` |
| F | 一般模式读写裕度 | hold SNM 333 mV，read SNM 161.9 mV（6T 161.8），写入裕度 446 mV（6T 361） | 通过 | `results_stage_F.md` |
| G | 注册 (enrollment) 时挑弱位 | 1.0 V 读 3 次 + 0.85 / 1.15 V 各 1 次，不一致就屏蔽：屏蔽 6.4%，剩约 479 位，留出测试出错率 $1.8\times10^{-4}$ | 通过 | `results_stage_G.md` |
| T | PF_HOLD 保持时间 0.2 / 5 / 10 ns（27、85 °C） | 5 ns 和 10 ns 相对 0.2 ns 只改变 1–2% 的弱位；27↔85 °C 翻转数 14 / 13 / 17 位，不随保持时间增加 | 通过：PF_HOLD 1 或 2 拍都可以，注册和使用要用同样长度 | `results_stage_T.md` |
| PEX | 用 calibre view 重跑 B、D、E、G（12-04 至 12-06） | 配平 stub 之后：$U$ = 51.6%；噪声原始 BER 1.08%；V/T 角 $U$ 50.9–51.8%；注册后出错率 $1.7\times10^{-4}$；FF/85 °C/1.0 V（200 点）$U$ = 49.5%，无系统偏置，FF 芯片 27→85 °C 只翻转 2/200（12-09） | 通过 | `results_stage_PEX.md` |
| P | 工艺角（TT/SS/FF/FS/SF） | PUF：SS $U$ = 49.0%，FF 48.6%（剔除 13 个模型假象点）；read SNM 最差 FS 110.2 mV，FS / 0.9 V / 85 °C 100.2 mV（6T 100.6）；hold SNM 最差 FF 289.5 mV；写入裕度最差 SS 390.8 mV | 通过，8T 每个角都和 6T 相当 | `results_stage_P.md` |

D、E 的报告文件主体是旧尺寸的数据，新尺寸的 D、E 结果写在 `results_stage_B_resize.md` 里。

## 密钥可靠性

128-bit 密钥用 3 倍重复码，需要 $128\times3=384$ 位。设屏蔽后每位出错率为 $p$：

$$p_{bit}=3p^2(1-p)+p^3,\qquad P_{fail}=1-(1-p_{bit})^{128}$$

$p=1.8\times10^{-4}$ 时 $P_{fail}\approx10^{-5}$。PEX 后（stage B、D、E、G 重跑，测试集含 6 个 V/T 角）$p=1.7\times10^{-4}$（和上面的 $1.8\times10^{-4}$ 测试集不同），$P_{fail}\approx1.1\times10^{-5}$，屏蔽约 7%，剩约 476 位。只靠重复码不屏蔽（$p\approx1\%$）时 $P_{fail}\approx4\%$，所以屏蔽是必需的。

注册需要在 0.85 V 和 1.15 V 读取，所以注册时 VDD 必须可调：片外调 `VDD_CIM`（padframe 不放 regulator，片内 LDO 已排除），具体怎么调、要不要 level shifter（08 open item 10）待定。只在标称电压读 7 次仍有 $1.1\times10^{-3}$，不够。

## 还没做的

- ~~`thold` 扫描~~：已完成，见 stage T。
- ~~数据残留测试~~：TT/SS 下写 0 / 写 1 后 PUF 位 0/50 不同（`../weight_sram/results_mc_remanence.md`）；但 12-14 在 FF/1.0 V/85 °C PEX 下 13/320（4.1%）偏向旧数据（`../weight_sram/results_ws_macro_sa.md` §5），所以 PUF 只在上电后、写任何权重之前评估，Write Reset 留作 future work。
- ~~带列负载的阵列仿真~~：已完成，见 `../weight_sram/`。
- ~~用 calibre view 重跑 B~~：已完成，B、D、E、G 都重跑并通过（`results_stage_PEX.md`）。
- ~~阵列边缘 cell~~：12-10 `ws_macro` PEX MC（800 cell）$U$ = 48.9%，无行、列、边缘偏差，不加 dummy 环；阵列上方的禁止走线由 macro LEF 的 M1–M7 OBS 负责（`../weight_sram/results_ws_macro_pex.md`）。

## 和论文的差别

- 论文是 14 nm 实测，原始 BER 13.5%；我们是 65 nm 原理图仿真，只有元件噪声，没有电源噪声、老化，所以 1.4% 不能直接说比论文好。
- 论文用多数表决 TMV-7 加片外 BCH；我们用注册屏蔽加 3 倍重复码，全部在片内。
- 论文的评估有 Write Reset、Eval、Read 三个周期，我们只有后两个。TT/SS 下预放电已经把旧数据擦到 10 µV 以下，写 0 和写 1 后 PUF 位相同；但 FF/85 °C 下 13/320（4.1%）偏向旧数据，所以我们规定 PUF 只在上电后、写任何权重之前评估，Write Reset 留作 future work。

## 文件

| 文件 | 内容 |
|---|---|
| `results_stage_B_resize.md` | 新尺寸 B 重跑，以及新尺寸 D、E 的汇总 |
| `results_stage_C.md` | 负载不对称 |
| `results_stage_D.md` | 瞬态噪声（旧尺寸 5 个 seed 的方法和数据） |
| `results_stage_E.md` | 电压 / 温度角（旧尺寸） |
| `results_stage_F.md` | 读写裕度和尺寸扫描 |
| `results_stage_G.md` | 注册规则 |
| `results_stage_T.md` | PF_HOLD 保持时间扫描 |
| `results_stage_PEX.md` | PEX 后 B、D、E、G 重跑，WL 耦合配平 stub，FF/85 °C 补充 |
| `results_stage_P.md` | 工艺角：PUF（SS、FF）、SNM 和写入裕度（5 个角），FF 模型假象的诊断 |
| `setup/testbench_setup.md` | 共用测试平台 `fbc8t_tb`、MC 设置、各阶段的改动和常见坑 |
| `setup/stage_F_setup.md` | F 的测试平台搭法（断环 SNM、写入裕度） |
| `setup/stage_G_enrollment_setup.md` | G 的仿真设置 |
| `setup/stage_T_thold_setup.md` | T 的仿真设置 |
