# 阵列 tb（ws_array_tb）标称结果

条件：TT，27 °C，VDD 1.0 V，`cbl` = 8 fF，`wpf` = 480n，无 MC。时序见`setup/array_tb_and_layout_guide.md` §3.2（PUF 各相位 5 ns）。目标 cell = `/IARR/I0<0>/I0<0>`，其余 31 行存 Q=1。

## Run 1（2026-11-19）：③ 写 Q=0

| 量 | 结果 | 说明 |
|---|---|---|
| `t_write` | 19.1 ps | WL0 上升 50% → Q 下降 50%。WDL 比 WL0 早 0.1 ns 打开，BL 已经在 0，所以这只是 cell 自己翻转的时间 |
| `VBL_flip` | 20.2 mV | 翻转时 BL 已经接近 0，在这个时序下不是写裕度的度量（写裕度见 stage F） |
| `t_50mV` / `t_100mV` / `t_200mV` | 16.5 / 28.6 / 53.4 ps | 从 WL0 第 2 次上升 50% 起算 |
| `t_pre_w` | 93.4 ps | 写后 BL 从 0 V 预充回 VDD−10 mV（从 PREB 开始下降起算） |
| `t_pf_eval` | 273 ps | PFEV 上升起，QBX 从约 0.75 V 降到 1 mV（WL0 晚 0.2 ns 打开） |
| `QBXpre` | 27.9 µV | WL0 关闭前，预放电很干净（单 cell stage B ≤ 30 µV） |
| `QXhold` / `QBXhold` | 4.15 / 4.04 mV | 5 ns PF_HOLD 后被 M4/M5 漏电抬高（stage T 27 °C 约 3.5 mV，一致） |
| `dXhold` | 116 µV | 重连前两侧的差 |
| `dVpuf` | 70.8 µV | 重连后 50 ps 的 Q−QB |
| `Qpuf` | 1.0 V | PUF 位 = 1 |

解读：
- 无失配时阵列的系统性不对称只有约 0.1 mV，比 stage B 里 dV 的 σ（73 mV）小约 3 个数量级，对均匀性没有影响。标称仿真里 PUF 位落在 1，只是被这 0.1 mV 决定的。
- 所有时间都远小于 5 ns 的时钟，余量很大。读：100 mV 只要约 29 ps。估算读电流（不是直接量的）：50→200 mV 用了约 37 ps，$I\approx C_{BL}\,\Delta V/\Delta t$，若 $C_{BL}\approx10\sim12$ fF，则约 40–50 µA。
- 待确认：BL 电容 `C0<15:0>`/`C1<15:0>` 是否已经真正接上（扫 `cbl` 看 `t_100mV` 是否跟着变）。

## Run 2（2026-11-19）：③ 改写 Q=1（数据残留对照），并扫 `cbl` = 5 / 8 / 15 fF

| 量 | 5 fF | 8 fF | 15 fF | Run 1 (8 fF, 写 Q=0) |
|---|---|---|---|---|
| `dXhold` | 141 µV | 116 µV | 78 µV | 116 µV |
| `QXhold` / `QBXhold` | 4.11 / 3.97 mV | 4.17 / 4.05 mV | 4.25 / 4.17 mV | 4.15 / 4.04 mV |
| `QBXpre` | 27.9 µV | 27.9 µV | 27.9 µV | 27.9 µV |
| `dVpuf` | 86.9 µV | 69.8 µV | 48.3 µV | 70.8 µV |
| `Qpuf` | 1.0 V | 1.0 V | 1.0 V | 1.0 V |
| `t_pre_w` | 78.4 ps | 92.1 ps | 124.1 ps | 93.4 ps |
| `t_pf_eval` | 269 ps | 274 ps | 286 ps | 273 ps |

`t_write`、`VBL_flip` 显示 eval err 是正常的：写 Q=1 时 Q 不会下降。`t_50/100/200mV` 显示 eval err，原因是读 Q=1 时放电的是 BLB，`BLB−BL` 变成负值。读 Q=1 应该改用 `BL−BLB`。

解读：
- **数据残留 (data remanence)**：同样 8 fF 下，写 Q=0 和写 Q=1 的 `dXhold` 分别是 115.9 µV 和 115.8 µV，`dVpuf` 分别是 70.8 µV 和 69.8 µV，差约 1 µV，远小于 σ = 73 mV。所以在标称（无失配）条件下，预放电已经把旧数据完全擦掉，看不到残留。是否需要 Write Reset，还要用 MC 确认（同一组 seed，分别写 0/写 1，比较 PUF 位）。
- **负载电容确认已接上**：`t_pre_w` 随 `cbl` 线性增加，两段斜率都是 $4.57$ ps/fF。线性拟合 $t_{pre}=a+b\,C_{bl}$ 得截距 $a\approx55.5$ ps，相当于 BL 自身还有约 $a/b\approx12$ fF 的器件电容（32 个 M7 的 drain、3 个 1 µ PMOS、2 个 1 µ NMOS、2 个 480n NMOS 的结电容）。这是拟合估算，假设预充路径的等效电阻不变。所以 $C_{BL,tot}\approx C_{bl}+12$ fF。
- 据此修正 Run 1 的读电流估算：$C_{BL,tot}\approx20$ fF，$I\approx C\,\Delta V/\Delta t=20\,\text{fF}\times150\,\text{mV}/37\,\text{ps}\approx80\,\mu$A（估算，待用 `IS()` 直接量）。
- `dXhold`/`dVpuf` 随 `cbl` 增大而减小：BL 负载越大，左右两侧越对称，残余偏置越小。都在 µV 量级，无影响。

### Run 2 补充（re-evaluate，读 Q=1 用 `BL−BLB`）

| 量 | 5 fF | 8 fF | 15 fF | 斜率 |
|---|---|---|---|---|
| `t_50mV_Q1` | 13.87 ps | 16.27 ps | 21.96 ps | 0.81 ps/fF |
| `t_100mV_Q1` | 23.11 ps | 28.12 ps | 39.84 ps | 1.67 ps/fF |
| `t_200mV_Q1` | 42.37 ps | 52.53 ps | 76.28 ps | 3.39 ps/fF |
| `QXpre` | 43.8 µV | 43.8 µV | 43.8 µV | |

- **读电流 (read current)，由斜率反推**：$t\approx t_0+(C_{int}+C_{bl})\,\Delta V/I_{read}$，所以 $I_{read}\approx\Delta V/(\mathrm{d}t/\mathrm{d}C_{bl})$。三个阈值分别给出 62 / 60 / 59 µA，即 **$I_{read}\approx60\,\mu$A**（TT/27 °C/1.0 V，BL 从 VDD 掉到 200 mV 期间的平均值）。这个方法不依赖 $C_{int}$ 的估计，比上面 80 µA 的估算可靠，以它为准。
- **读 0 / 读 1 对称**：8 fF 下 $t_{100\text{mV}}$ 读 Q=0 是 28.55 ps，读 Q=1 是 28.12 ps，差 1.5%。
- `QXpre` = 43.8 µV：写 Q=1 后预放电也很干净，比 dV 的 σ（73 mV）小三个数量级。
- 给 Hans 的读时间可以按 $t_{\Delta V}\approx\Delta V\,C_{BL,tot}/I_{read}$ 换算到 PEX 后的真实 BL 电容。
