# Weight SRAM：阵列原理图 (schematic)、slice 仿真和单 cell 版图 (layout) 指南（2026-11-14，11-18 按和 Hans 对齐的结果全文更新）

本周要交两样东西：
1. **阵列原理图 + 仿真**：用 32 × 16 个 `fbc8t`（400n/120n）在列负载 (column load) 下跑读 (read)、写 (write)、PUF 评估 (PUF evaluation)。
2. **单 cell 版图**：画完做 DRC、LVS、PEX，并估算面积。

周边电路 (periphery)，也就是 WL driver、write driver、precharge 和 sense amp，归 block 08（Irene + Hans）。所以本周的仿真里都用**简单替身 (stand-in)**。替身的目的只是给阵列一个真实的负载和驱动环境，不代表最终电路。

> 文中所有电容、电流和时间数字，凡是标了「估计」的，都是手算的数量级，不是仿真结果，要以你的仿真和 PEX 为准。

---

## 0. 计划可行吗？（直接回答）

**可行，而且可以比原计划再省一步。** 整个阵列只有 $512\times8=4096$ 个晶体管，Spectre 跑一次瞬态 (transient) 很快。所以不用分别搭「1 列 32 个」和「1 行 16 个」两个 slice，直接这样做：

1. 先搭 `weight_sram_row16`（1 行 16 个 cell）。这本身就是「1 行」的 slice。
2. 再用 iterated instance 叠成 `weight_sram_array`（32 行）。
3. 在完整阵列上仿真，**只观察第 0 列和第 0 行**。第 0 列就是「1 列 32 个」的 slice，而且其他 15 列也带着真实负载。

本周最大的风险在版图：第一次在 65 nm 画 cell，DRC 可能要改好几轮。建议先花约 1 天把原理图和仿真跑通，剩下的时间都给版图。

---

## 1. 原理图层次 (hierarchy)

### 1.1 先检查 `fbc8t` 的符号 (symbol)

符号上的 pin 应该只有：`BL`、`BLB`、`WL`、`CUTB`、`VDD`、`VSS`。

- Q、QB、QX、QBX **不要**做成 pin。网页上权重是经 BL 读出、再经 sense 送到 W_HOLD 的，没有从 Q 直接接出去的 CIM 端口。不引出来，左右两边的负载自然对称（stage C：Q/QB 两侧电容差要 $\lesssim0.05$ fF）。
- 仿真时照样可以用层次路径（例如 `/IARR/I0<0>/I0<0>/Q`）探测内部节点，不需要 pin。
- **尺寸写死（2026-11-18）：** `fbc8t` 里的 FBC 管 (M4/M5) 直接写 400n、访问管 (M6/M7) 直接写 120n，不再用 `wfbc`/`wpg` 变量，这样 Hans 的 AMS 和任何 tb 都能直接用。改之前先把带变量的版本复制成 `fbc8t_param` 留着。

### 1.2 `weight_sram_row16`（✅ 已完成，11-15 netlist 核对）

- 放一个 iterated instance：`I0<15:0>`，master 是 `fbc8t`。
- 连线：

| `fbc8t` pin | 接到 `weight_sram_row16` 的 net | 含义 |
|---|---|---|
| `BL` | `BL<15:0>` | 每个 cell 接一根，pin 宽度 × 16 = net 宽度 |
| `BLB` | `BLB<15:0>` | 同上 |
| `WL` | `WL` | 一根 net 接给 16 个 cell（广播 (broadcast)） |
| `CUTB` | `CUTB` | 同上（一行内 16 个 cell 共用，和 WL 一样） |
| `VDD`/`VSS` | `VDD`/`VSS` | 同上 |

- `weight_sram_row16` 的 pin：`BL<15:0>`、`BLB<15:0>`、`WL`、`CUTB`、`VDD`、`VSS`。
- **CUTB 改成按行以后，这个 cell 不用改**：CUTB 在一行之内本来就是共用的。

### 1.3 `weight_sram_array`（11-18 更新：CUTB 按行）

- 放一个 iterated instance：`I0<31:0>`，master 是 `weight_sram_row16`。（测试平台里再把整个 `weight_sram_array` 放成 `IARR`，所以第 0 行第 0 列的 cell 路径是 `/IARR/I0<0>/I0<0>`。）
- 连线：

| `weight_sram_row16` pin | 接到 `weight_sram_array` 的 net | 含义 |
|---|---|---|
| `WL` | `WL<31:0>` | 每行一根 |
| `BL<15:0>` | `BL<15:0>` | **net 宽度 = pin 宽度**，所以 32 行共享同一组位线 |
| `BLB<15:0>` | `BLB<15:0>` | 同上 |
| `CUTB` | **`CUTB<31:0>`** | **每行一根（和 WL 完全一样）**。11-16 以前是全局的 `CUTB` |
| `VDD`/`VSS` | `VDD`/`VSS` | 全局 |

- `weight_sram_array` 的 pin：`WL<31:0>`、**`CUTB<31:0>`**、`BL<15:0>`、`BLB<15:0>`、`VDD`、`VSS`。
- **具体改法：** 把原来的 pin `CUTB` 改名为 `CUTB<31:0>`（Edit → Properties，或者删掉重放一个 input pin），并把接到 `I0<31:0>` 的 CUTB 那根线的 label 改成 `CUTB<31:0>`。然后 Check and Save，**symbol 也要重新生成**（Create → Cellview → From Cellview，选择覆盖），否则 tb 里的 symbol 还是旧的 1 位 pin。
- **对应关系：** `CUTB<i>` 接第 i 行，对应 Hans 的 `ws_fbcut[i]` 经过反相驱动器后的输出。
- **netlist 检查：** `I0\<31\>` 那一行的末尾应该是 `... CUTB\<31\> VDD VSS WL\<31\>`，`I0\<0\>` 是 `CUTB\<0\> ... WL\<0\>`，即每个 row 实例的 CUTB 和 WL 编号相同。
- Virtuoso 的规则是：iterated instance 的 net 宽度要么等于 pin 宽度（所有 instance 共享），要么等于 pin 宽度 × 次数（每个 instance 各一份）。这里 BL 用的是前者，WL 和 CUTB 用的是后者。Check and Save 时如果报宽度不匹配，就是这里写错了。

### 1.4 布线寄生 (wire parasitics)：PEX 之前先用估计值

在 PEX 之前，原理图里没有导线电容，位线电容会被低估。建议在测试平台 (testbench) 的每根 BL、BLB 上各挂一个对地电容，值用变量 `cbl`。

**估计（不是仿真结果）：** 每个 cell 对位线贡献两部分电容，一是访问管 (access transistor) M7/M6 漏极的结电容 (junction capacitance)，二是一个 cell 高度的那段导线。

$$C_{BL}\approx N_{row}\,(C_{j,\text{M7}}+C_{\text{wire,cell}})\approx 32\times(0.1\sim0.2\ \text{fF}+0.2\sim0.3\ \text{fF})\approx 10\sim16\ \text{fF}$$

原理图里 Spectre 已经算了 M7 的结电容（前提是 instance 上有 AD/AS/PD/PS，或者模型会按宽度自动给），所以 `cbl` 只要补导线那部分：先设 `cbl` = 8 fF，再扫 5 / 8 / 15 fF 看看结果敏不敏感。PEX 以后，用实际提取出的每 cell 位线电容 × 32 替换掉这个值。

---

## 2. 周边替身 (stand-in)：`ws_colio`（11-18 更新：加 PUF 下拉）

每列一个，在测试平台里用 iterated instance `P0<15:0>` 接到 `BL<15:0>`/`BLB<15:0>`。pin：`BL`、`BLB`、`PREB`、`WDL`、`WDLB`、**`PFEV`**、`VDD`、`VSS`。

| 部分 | 电路 | 控制 | 说明 |
|---|---|---|---|
| 预充 (precharge) | 3 个 PMOS：BL–VDD、BLB–VDD、BL–BLB（均衡 (equalizer)），W = 1µ | `PREB`（低有效） | 最常见的做法，比理想开关更接近真实 |
| 写驱动 (write driver) | 2 个 NMOS：BL–VSS（栅 `WDL`）、BLB–VSS（栅 `WDLB`），W = 1µ | `WDL`、`WDLB` | `WDL`=1 写 Q=0；`WDLB`=1 写 Q=1。只管正常写 |
| **PUF 下拉 (pull-down)** | **2 个一样大的 NMOS：N2 BL–VSS、N3 BLB–VSS，栅极都接 `PFEV`，W = 变量 `wpf`（480n）** | `PFEV` | **`PFEV`=1 = PUF 预放电（BL=BLB=0）**。对应 Hans 每列加的那对下拉（栅接 `puf_eval`） |
| 读出 (sense) | 不搭 | — | 直接量 $\Delta V_{BL}=V_{BLB}-V_{BL}$ |

- `WDL`、`WDLB`、`PREB`、`PFEV` 都是全局 net，所以 16 列写入的数据相同。
- **为什么 PUF 下拉单独做：** Hans 的真电路是这样做的，替身和它一样，量到的预放电时间才能直接交给他。N2、N3 必须完全一样大，否则会变成 BL/BLB 两侧的系统性偏差。可以扫 `wpf` = 240n / 480n / 1µ，看预放电时间对宽度的敏感度。分析列的最坏情况时这已经够用。
- 写驱动只用 NMOS 往下拉，没有用反相器去把高电平那一侧拉上来。高电平那一侧靠 precharge 留下的电荷维持，这和很多实际 SRAM 一样。
- **和 Hans 真电路的差别（11-19 核对）：** Hans 的 `write_driver` 是 CMOS 推挽，会把高电平那一侧也主动拉到 VDD；预充和 `ws_colio` 完全一样。所以用这个替身量到的 `t_write` 偏保守（只靠下拉）。如果能拿到 Hans 的 `final_project_lib`，也可以直接把 `write_driver`、`bl_precharge` 放进 tb 代替 `ws_colio`，量到的数字更接近真实。
- **Sense 的通过标准（设计目标，不是已验证的数字）：** 在 sense enable 的时刻 $\Delta V_{BL}\ge100$ mV。理由是 65 nm 的锁存型灵敏放大器 (latch-type sense amp) 失调 (offset) 的 $\sigma$ 一般在 10–20 mV，要留 5σ 以上的余量。具体数字等 Hans/Irene 定了 sense amp 以后再改。

---

## 3. 测试平台 `ws_array_tb`

### 3.1 字线分组：目标行 + 其余 31 行

把 `weight_sram_array` 的 `WL<31:0>` 和 `CUTB<31:0>` 分别接到 net：

```
WL<31:0>   →  <*31>WLR,WL0
CUTB<31:0> →  <*31>CUTBR,CUTB0
```

意思是 bit 31…1 都接 `WLR`/`CUTBR`（其余 31 行），bit 0 接 `WL0`/`CUTB0`（目标行）。`CUTBR` **一直接 VDD**（其余行的反馈从不切断），`CUTB0` 接 vpwl。这样只需要两个 vpulse/vpwl 源，就能先给 31 行写一种数据、再给目标行写相反的数据。不用给 32 × 16 个 cell 一个个设初始条件 (initial condition)。

WL 源的上升/下降时间设 20–50 ps。如果想看驱动能力，可以在源和 net 之间放一个反相器替身（例如 NMOS 0.6µ / PMOS 1.2µ），看 16 个 cell 负载下第 15 列那端的 WL 斜率。

### 3.2 时序（数字只是示例，按需要调）

PUF 的四个相位按 Hans 定下的 `T_WS_PF = 16'h1111`，每段 1 拍 = 5 ns（200 MHz）。读写阶段 ①–⑥ 的时间只是示例，之后按 08 的 T_WS_RD/T_WS_WR 调整。

| 阶段 | 时间 | `WLR` | `WL0` | `PREB` | `WDL` | `WDLB` | `PFEV` | `CUTB0` | 目的 |
|---|---|---|---|---|---|---|---|---|---|
| ⓪ 初始预充 | 0–0.9 ns | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 先把 BL/BLB 充到 VDD（否则 BL 在 t=0 是浮空的） |
| ① 初始化其余行 | 1–3 ns | 1（1.1–2.8） | 0 | 1 | 0 | 1（1.0–2.9） | 0 | 1 | 31 行写 Q=1 |
| ② 预充 | 3–4 ns | 0 | 0 | 0 | 0 | 0 | 0 | 1 | |
| ③ 写目标行 | 4–6 ns | 0 | 1 | 1 | 1 | 0 | 0 | 1 | 第 0 行写 Q=0（**写入测试**） |
| ④ 预充 | 6–7 ns | 0 | 0 | 0 | 0 | 0 | 0 | 1 | |
| ⑤ 读目标行 | 7–8 ns | 0 | 1 | 1 | 0 | 0 | 0 | 1 | **读取测试**，最坏的漏电情况 |
| ⑥ 预充后关掉 | 8–9 ns | 0 | 0 | 0→1 | 0 | 0 | 0 | 1 | PUF 前 BL 处于 VDD |
| ⑦ PF_CUT | 9–14 ns | 0 | 0 | 1 | 0 | 0 | 0 | 1→0（9 ns） | 切断第 0 行的反馈 |
| ⑧ PF_EVAL | 14–19 ns | 0 | 1 | 1 | 0 | 0 | **1** | 0 | BL=BLB=0，预放电 QX/QBX |
| ⑨ PF_HOLD | 19–24 ns | 0 | 0 | 1 | 0 | 0 | 0 | 0 | WL 关，下拉关，位线浮空在 0 V 附近 |
| ⑩ PF_JOIN | 24–29 ns | 0 | 0 | 1 | 0 | 0 | 0 | 0→1（24 ns） | 重连，cell 决定 PUF 位 |
| ⑪ 预充 + 读 PUF 位 | 29–33 ns | 0 | 1（31–33） | 0（29–31） | 0 | 0 | 0 | 1 | 读出结果，检查能否正常读 |

**vpwl 的具体时间点（11-19，边沿都是 30 ps，高电平写 `vdd`）：** 原则是 PREB 先关、再开 WL 和驱动；WL 先关、再关驱动，避免预充和下拉同时导通，也避免 WL 关的时候位线还在动。

| 源 | 时间-电压对 (time, voltage) |
|---|---|
| `PREB` | 0 0, 0.9n 0, 0.93n vdd, 3n vdd, 3.03n 0, 4n 0, 4.03n vdd, 6n vdd, 6.03n 0, 7n 0, 7.03n vdd, 8n vdd, 8.03n 0, 8.9n 0, 8.93n vdd, 29n vdd, 29.03n 0, 31n 0, 31.03n vdd |
| `WLR` | 0 0, 1.1n 0, 1.13n vdd, 2.8n vdd, 2.83n 0 |
| `WDLB` | 0 0, 1n 0, 1.03n vdd, 2.9n vdd, 2.93n 0 |
| `WDL` | 0 0, 4.1n 0, 4.13n vdd, 5.9n vdd, 5.93n 0 |
| `WL0` | 0 0, 4.2n 0, 4.23n vdd, 5.8n vdd, 5.83n 0, 7.1n 0, 7.13n vdd, 7.9n vdd, 7.93n 0, 14.2n 0, 14.23n vdd, 18.8n vdd, 18.83n 0, 31.1n 0, 31.13n vdd, 32.9n vdd, 32.93n 0 |
| `PFEV` | 0 0, 14n 0, 14.03n vdd, 19n vdd, 19.03n 0 |
| `CUTB0` | 0 vdd, 9n vdd, 9.03n 0, 24n 0, 24.03n vdd |

点多的源（`PREB` 19 对、`WL0` 17 对）在 vpwl 的表格里一个个填很容易错，可以改用 `vpwlf`：把上面的点写成一个文本文件（每行一对 `时间 电压`，电压写数字 1.0 或 0.85，不能写变量），在 vpwlf 的 File name 里填路径。缺点是换 `vdd` 时要换文件。

- `tran` 跑 35 ns，conservative。`CUTBR` 全程接 VDD，表里不列。
- `PREB` 从 ⑥ 结束一直到 ⑩ 结束都保持 1（不预充），这和 Hans `periph_ctrl.v` 里 `ws_pre` 的行为一致。
- **PF_EVAL 不再扫脉宽**（相位已固定 5 ns）。改成报告：预放电实际用了多久（QX/QBX 降到 1 mV 的时间）、离 5 ns 还剩多少余量。
- 如果 08 在相位内部有 GAP（例如 WL 比 `puf_eval` 晚一点打开），以 Hans 的 RTL 为准调整 ⑧ 里的边沿。

### 3.3 这样设计数据的原因：读的最坏情况

目标行存 Q=0，其余 31 行存 Q=1。读的时候：

- **目标 cell 放电 BL：** BL(1 V) → M7 → QX → M4 → Q(0) → M0 → VSS。
- **其余 31 个 cell 漏电 BLB：** 它们 QB=0、QBX≈0，WL 虽然关着，M6 仍然有亚阈值漏电 (subthreshold leakage)，把 BLB 往下拉。
- 本来应该一直停在 1 V 的 BLB 也在掉，所以 $\Delta V_{BL}$ 变小。这就是 32 行列负载下读取的最坏数据组合。

---

## 4. 要量什么

下面路径里 `<tgt>` 代表目标 cell，阈值凡是「VDD 的一半」都写成 `VAR("vdd")/2`，这样 0.85 V 和 1.0 V 用同一套表达式。例如 `/IARR/I0<0>/I0<0>`（第 0 行第 0 列）。具体路径在 ADE 里用 Results Browser 点一下确认。iterated instance 的名字里有尖括号，表达式里照原样写就行。

### 4.1 写入 (write, 阶段 ③)

| 名称 | 表达式 | 看什么 |
|---|---|---|
| `t_write` | `cross(clip(VT("<tgt>/Q") 4e-9 6e-9) VAR("vdd")/2 1 "falling") - cross(VT("/WL0") VAR("vdd")/2 1 "rising")` | 从 WL 上升到 Q 翻转的时间 |
| `Qwr` | `value(VT("<tgt>/Q") 5.9e-9)` | WL 关之前是否写到底 |
| `Qrest` | `value(VT("/IARR/I0<31>/I0<0>/Q") 5.9e-9)` | 其余行（例如第 31 行）没被干扰 |

**物理过程：** `WDL` 打开后，写驱动把 BL 从 1 V 往下拉。BL 经 M7 拉 QX，和它对抗的是 Q=1 经 M1(PMOS) → M4 灌进 QX 的电流。QX 降到 M2/M3 反相器的翻转点 (trip point，约 0.45 V，估计) 以下 → QB 上升 → 经 M5 把 QBX 拉高 → M0 导通 → Q 下降 → M3 关得更死，正反馈 (positive feedback) 完成翻转。Stage F 的写裕度 (WM) 有 446 mV，说明这一侧很好写。列负载的影响主要是**写驱动要先把约 10–16 fF 的 BL 放掉**，所以 `t_write` 里会多出一段 BL 的 RC 时间。

**全行写入 (full-row write) 的一个好处：** 网页规定一次写 16 bit 整行，没有列选择 (column mux)。所以不存在「同一行里没被选中的列也开着 WL」的半选 (half-select) 干扰，这个情况不用测。

### 4.2 读取 (read, 阶段 ⑤)

| 名称 | 表达式 | 看什么 |
|---|---|---|
| `dV_500p` | `value(VT("/BLB<0>") - VT("/BL<0>") 7.6e-9)` | WL 打开 500 ps 后的差分电压 |
| `t_100mV` | `cross(clip(VT("/BLB<0>") - VT("/BL<0>") 7e-9 8e-9) 0.1 1 "rising") - cross(VT("/WL0") VAR("vdd")/2 2 "rising")`（必须 clip 到 7–8 ns，并取 WL0 的**第 2 次**上升：写入阶段 BLB−BL 也会越过 0.1 V） | $\Delta V_{BL}$ 达到 100 mV 所需时间，**这个数要交给 08** |
| `BLB_droop` | `value(VT("/BLB<0>") 7.0e-9) - value(VT("/BLB<0>") 8.0e-9)` | 31 个 cell 漏电让 BLB 掉了多少 |
| `QX_bump` | `ymax(clip(VT("<tgt>/QX") 7e-9 8e-9))` | 读扰动 (read disturb)：QX 被 BL 抬高了多少，要远小于翻转点 |
| `Qrd` | `value(VT("<tgt>/Q") 8.5e-9)` | 读完数据没被破坏 |

**读电流为什么偏小（物理原因）：** 放电路径上有三个 NMOS 串联：M7(120n) → M4(400n) → M0(300n)。而且 M0 的栅极是 QBX，QBX 的高电平是经 NMOS M5 传过来的，只有 $V_{DD}-V_{th}$（stage B 里看到约 0.75 V）。所以 M0 的过驱动电压 (overdrive) 比 6T 的下拉管小。读电流 $I_{read}$ 会比同尺寸 6T 小不少，这正是为什么必须在 32 行负载下实际量 `t_100mV`。

**数量级估计（不是仿真结果）：** 位线压降速度

$$\frac{dV_{BL}}{dt}\approx\frac{I_{read}}{C_{BL}}$$

如果 $I_{read}\approx15\ \mu\text{A}$、$C_{BL}\approx15\ \text{fF}$，那就是 1 mV/ps，100 mV 大约要 100 ps，再加上 WL 上升的时间。漏电那一侧：

$$\Delta V_{leak}\approx\frac{31\,I_{off}\,t}{C_{BL}}$$

如果 $I_{off}\approx1$ nA、$t=1$ ns，只有约 2 mV。所以在 TT/27 °C 下漏电应该可以忽略；它真正要紧的是 **ff + 85 °C + 1.1 V** 这个角，$I_{off}$ 可能大一个数量级以上。标称跑通以后，补一个这个角。

> 注意：所有 cell 的器件都完全一样（没开 MC），所以 BL/BLB 的漏电在 TT 下非常对称。要看最坏情况，最后要在 MC（mismatch）下跑几十个点，看 `t_100mV` 的最大值。

### 4.3 PUF 评估 (PUF evaluation, 阶段 ⑦–⑪)

相位按 `T_WS_PF = 16'h1111` 固定，每段 5 ns（见 §3.2）。

| 名称 | 表达式 | 看什么 |
|---|---|---|
| `t_pf_eval` | `cross(clip(VT("<tgt>/QBX") 14e-9 19e-9) 1e-3 1 "falling") - 14e-9`（目标行原来存 Q=0 时 QBX 在高电平，要放的是 QBX；数据反过来时改量 QX） | 预放电实际用了多久，和 5 ns 比留了多少余量 |
| `QXpre` / `QBXpre` | `value(VT("<tgt>/QX") 18.9e-9)` 等 | WL 关之前是否放干净（单 cell 时 ≤ 30 µV） |
| `Qpre` / `QBpre` | `value(VT("<tgt>/Q") 18.9e-9)` 等 | 预放电结束时 Q、QB 应该都被充到约 1 V |
| `BLpre` | `value(VT("/BL<0>") 18.9e-9)` | PUF 下拉是否真把 BL 拉到 0 |
| `Qrest_puf` | `value(VT("/IARR/I0<31>/I0<0>/Q") 28.9e-9)` | 其余行在第 0 行 PUF 评估期间是否保住数据（共享 BL 被拉到 0、CUTB0/WL0 的耦合） |
| `dVpuf` | `value(VT("<tgt>/Q") - VT("<tgt>/QB") 24.05e-9)` | 重连后 50 ps 的差分（同 stage B 的 `dV`） |
| `Qpuf_rd` | `value(VT("<tgt>/Q") 33e-9)` | 读 PUF 位之后是否保持 |

**物理过程（单 cell 已经看过，这里重点是阵列带来的不同）：**

1. ⑦ `CUTB0` 1→0：**只有第 0 行**的 M4、M5 关断，Q 和 QX、QB 和 QBX 断开。其余 31 行的 CUTB 一直是 1，反馈照常接通（CUTB 按行，§1.3）。
2. ⑧ `WL0`=1、`PFEV`=1：每列的两颗 PUF 下拉把 BL、BLB 拉到 0。目标 cell 的 QX、QBX 经 M7、M6 放到 0 → 两个反相器的输入都是 0 → M1、M2 两个 PMOS 都导通 → Q、QB 都被充到 1 V。这一步**清除了目标 cell 原来存的数据**。
3. 和单 cell 的区别：单 cell 时 BL 是理想 0 V 源；现在下拉要先把 BL 从 1 V（⑥ 预充留下的）放下来，再经 M7 去放 QX。所以预放电时间 = BL 放电 + QX 放电。BL 放电部分的估计：$t\approx C_{BL}V_{DD}/I_{pd}\approx15\ \text{fF}\times1\ \text{V}/200\ \mu\text{A}\approx75$ ps（估计，480n 下拉），主要时间还是 QX 经 120n 访问管的放电（单 cell 约 1.25 ns）。
4. ⑨ `WL0`=0、`PFEV`=0：位线浮空在 0 V 附近，`PREB` 保持 1。QX、QBX 浮空，被 M4/M5 的漏电慢慢抬高（stage T 已经验证 5 ns 没问题，见 §7.4）。
5. ⑩ `CUTB0` 0→1：M4、M5 导通，Q(1 V) 和 QX(≈0 V)、QB(1 V) 和 QBX(≈0 V) 发生电荷分享 (charge sharing)，两边同时往中间掉。哪边的器件稍强，哪边就先往下掉，再经交叉耦合 (cross-coupling) 放大成 0/1。这一步只和 cell 内部有关，因为 WL 已经关了，位线影响不到（这就是 stage C 结论只要求 cell 内对称、不要求 BL/BLB 对称的原因）。

**必须特别检查的两点：**

- **其余 31 行不被干扰（`Qrest_puf`）：** CUTB 按行以后，其余行的反馈一直接通，不再需要靠动态保持 (dynamic hold)。但它们和目标行共用 BL/BLB：⑧ 时 BL、BLB 都在 0 V，存 Q=1 的 cell 的 QX 一侧会经关着的 M7 往 BL 漏一点电；另外 `CUTB0`、`WL0` 的边沿会耦合到相邻行。这些都应该很小（估计），用 `Qrest_puf` 确认即可。
- **旧数据残留 (data remanence) → 决定要不要加 Write Reset：** 目标行在 ③ 写的是 Q=0。如果 ⑧ 预放电没放干净，旧数据会让 PUF 结果偏向某一边。验证方法：把 ③ 改成写 Q=1（交换 `WDL`/`WDLB`），在 MC 下跑同样的点，比较两次的 PUF 位是否完全一样。**全部一样 → 不需要 Write Reset；有不一样的 → 告诉 Hans 在 PUF_EVAL 前加一次写（Ashok Fig. 7(b) 的 Write Reset）。**

**交给 08 的 T_WS_PF：** Hans 已经把四个相位固定为各 5 ns（`16'h1111`），不再扫脉宽。下表报告「实际需要多久 / 5 ns 里的余量」：

| 参数 | 含义 | 怎么量 | 固定值 | 实测 |
|---|---|---|---|---|
| PF_CUT | `CUTB0` 下降到 WL 上升 | `CUTB0` 降到 10% VDD 的时间（反映一行 CUTB 的负载） | 5 ns | 待测 |
| PF_EVAL | 预放电 | `t_pf_eval` | 5 ns | 待测（单 cell 约 1.25 ns） |
| PF_HOLD | WL 下降到 CUTB 上升 | stage T：5、10 ns 都可以 | 5 ns | ✅ |
| PF_JOIN | CUTB 上升到可以读 | `t_res`：stage B 约 80 ps，最慢约 185 ps | 5 ns | ✅（余量很大） |

（`t_res`：stage B 的 `tres` 是从 2.4 ns 开始计的，均值 2.478 ns，所以从 CUTB 上升起约 80 ps，最慢 2.585 ns，约 185 ps。）

一般读写的时间表（`t_read`、`t_pre`、`t_write`）见 §7.1。

### 4.4 建议的仿真顺序

1. **标称**（TT, 27 °C, 1.0 V），`cbl` = 8 fF，`wpf` = 480n，跑一次，看 11 个阶段的波形对不对。
2. `cbl` 扫 5 / 8 / 15 fF，看 `t_100mV`、`t_write`、`t_pf_eval` 各变多少。
3. `wpf` 扫 240n / 480n / 1µ，看 `t_pf_eval`；写驱动宽度 `wwd` 扫 0.3 / 0.6 / 1µ，看 `t_write`。
4. **给 Hans 的时间表**：0.85 V × {TT, SS} × {27, 85 °C}，再加 1.0 V/TT/27 °C 作参考（§7.1）。
5. MC mismatch 30–50 点（全阵列 512 个 cell 一起有失配），0.85 V：看 `t_100mV` 的最大值，并做 §4.3 的数据残留测试。
6. 漏电角：ff，85 °C，1.1 V，只跑读（看 `BLB_droop`）。
7. Hans 加好 PUF 下拉以后，在他的 AMS 全芯片仿真上开失配 MC 几十点，确认各列 PUF 位随机（$U$ ≈ 50%）、QX/QBX 预放电 < 1 mV。

---

## 5. 单 cell 版图

### 5.1 目标

- DRC、LVS 通过，PEX 能把 `calibre` 视图代回 stage A/B 仿真。
- 量出 cell 的宽 × 高，估算阵列面积，并把**列间距 (column pitch)** 告诉 Hans，因为 08 的写驱动、PUF 下拉和 sense amp 要按这个宽度排。

### 5.2 版图怎么排（建议，不是唯一做法）

**参照标准 6T 的"薄 cell"(thin cell)**：OD（扩散区）竖着走、和 BL 平行；poly 横着走、和 WL 平行。左右两条 NMOS 条夹着中间的 PMOS（一块 N-well）。

每半边 cell 的 NMOS 正好是一条竖直的链，共用一条 OD：

```
BL ● ─[M7, gate=WL]─ QX ● ─[M4, gate=CUTB]─ Q ● ─[M0, gate=QBX]─ VSS ●
```

- 4 个扩散节点**都要打接触孔**：BL、VSS 接金属线；**QX** 要接到对面反相器 M2/M3 的栅（交叉耦合）；**Q** 要接到 PMOS M1 的漏极。（11-24 更正：之前写"QX、Q 不用打孔"是错的。）
- 宽度不同（M7 120n / M4 400n / M0 300n）：OD 在不同栅之间变宽变窄（OD jog），注意 jog 到栅的最小距离规则。
- M0（NMOS）和 M1（PMOS）的栅是同一条 poly（输入 QBX），从左 NMOS 条横穿到 PMOS 区，和 6T 一样。

**用 180° 旋转对称 (point symmetry)，不要用左右镜像。** 标准 6T 就是这样：右半边 = 左半边转 180°。

```
          左 NMOS            PMOS               右 NMOS
 行1      BL ●            M2: VDD ●            VSS ●
 行2      ══ WL (M7)        ══ QX (M2)  ←─── ══ QX (M3)
 行3      QX ● ─────────────────────────┘     QB ●   ← M2 漏极也是 QB
 行4      ══ CUTB (M4)                         ══ CUTB (M5)
 行5      Q ●   ← M1 漏极也是 Q              ┌─ QBX ●
 行6      ══ QBX (M0) ──── ══ QBX (M1) ───────┘  ══ WL (M6)
 行7      VSS ●            M1: VDD ●            BLB ●
```

（示意，不是比例图；QX、QBX 的交叉耦合线各自在接近的高度横跨，互不交叉。）

- 为什么不用左右镜像：镜像后两个反相器的输入 poly 在同一高度，QX→右边栅、QBX→左边栅两条交叉耦合线必须在中间**交叉**，只能一条走 M1、一条走 M2，两侧电容就不一样了。旋转对称时两条线一上一下，不交叉，两半的几何完全相同。Stage C 的容差只有约 0.05 fF，这一点很关键。
- 旋转后 CUTB（行 4）左右在同一高度；WL 左边在行 2、右边在行 6，两段 poly 用一条横向金属 WL 线连起来（6T 也是这样）。
- **横向信号：** WL、CUTB 用金属（例如 M3）横穿整个 cell，接到各自的 poly 段。CUTB 按行，和 WL 平行走，两者对左右两半的耦合才相同。VSS 也可以横走。
- **纵向信号：** BL、BLB（例如 M2）竖着走，左右对称；VDD 可以在中间竖走。
- **拼阵列时上下镜像：** 相邻两行上下翻转，让行 1 / 行 7 的 BL、BLB、VSS 接触孔由两行共用。这样每个 cell 对 BL 的结电容大约减半，cell 高度也省一点。上下翻转以后，每行的 WL、CUTB 仍然各自独立。

> **实际做法（11-24，已 DRC/LVS clean）**：按上面的 R180 摆放，但阵列没有上下镜像，而是直接平移拼接（VSS rail 放在上下边界上，相邻两行贴在一起）；WL 是 M3 横线 + 右侧一段 M2 竖线，绕开 CUTB；中间加一条 M4 竖线连接上下 VSS rail。尺寸和 PEX 结果见 `../results_layout_pex.md`。

### 5.3 衬底/阱接触 (substrate / well tap)

项目规则是「每 5 个晶体管 1 个 tap」，请先确认这条规则来自课程还是 TSMC 的闩锁效应规则 (latch-up rule)。两种做法：

- 每个 cell 里都放 P-sub tap 和 N-well tap：最简单，DRC 一定过，但面积大。
- 只放在 tap 行（例如每 4 行或 8 行一行 tap，或者在阵列两边）：这是 SRAM 常用的做法，cell 更小，但要确认满足 tap 到最远晶体管的距离规则。

本周只画一个 cell 的话，建议先在 cell 里放 tap，面积数字同时报「含 tap」和「不含 tap」两个。

### 5.4 DRC → LVS → PEX 流程

1. **DRC**（Calibre nmDRC）：TSMC 65 nm 有很多密度规则 (density rules)，单个 cell 会报 metal/poly/OD 密度不够，这些在 cell 级可以忽略，只要修几何规则。
2. **LVS**（Calibre nmLVS）：版图对 `fbc8t` 原理图（尺寸已写死 400n/120n，§1.1）。pin 名称要和原理图完全一致：`BL`、`BLB`、`WL`、`CUTB`、`VDD`、`VSS`。内部节点不要放 pin，但可以放 label（Q、QB、QX、QBX），LVS 报告里会直接对上名字，方便调试。
3. **PEX**（Calibre xACT 或 xRC）：提取类型选 **R + C + CC**（有耦合电容），输出成 `calibre` 视图。
4. **代回仿真**：给 `fbc8t_tb` 建一个 config 视图，用 Hierarchy Editor 把 `fbc8t` 的视图从 `schematic` 换成 `calibre`。阵列 tb 也可以用同样的方法换，`weight_sram_row16`/`weight_sram_array` 不用改。

### 5.5 PEX 以后要读出的数字

| 量 | 用途 |
|---|---|
| BL、BLB 每个 cell 的电容 | × 32 → 替换 §1.4 的 `cbl` 估计 |
| WL、CUTB 每个 cell 的电容和电阻 | × 16 → 一行的 WL 和 CUTB 负载，给 08 设计每行的 WL driver 和 CUTB driver |
| Q 和 QB 的总电容差、QX 和 QBX 的总电容差 | **和 stage C 的 0.05 fF 容差对比**：最重要的一项 |
| Q–QB 之间的耦合电容 | 了解即可 |

然后用 `calibre` 视图重跑：
- stage A 标称一次（看时序、预放电）；
- **stage B 200 点**（seed 12345、LDS、只开失配，和原来完全一样），和原理图的同 200 点逐点比较 $U$ 和翻转的位。如果 $U$ 明显偏离 50%（例如超出 45–55%），说明版图不对称，回头查 §5.2。

### 5.6 面积估算

- **单 cell：** 量 bounding box 的宽 $W_{cell}$ × 高 $H_{cell}$（不含 tap 和含 tap 各一个）。
- **阵列：** $A_{array}\approx16W_{cell}\times32H_{cell}$，加上 tap 行。
- **数量级估计（不是版图结果）：** 用逻辑规则 (logic rules) 画的 8T cell，在 65 nm 大概 2–3 µm²（foundry 的 6T 用了 SRAM 专用规则，约 0.5 µm²，我们拿不到这些规则）。按 2.5 µm² 算，阵列约 $512\times2.5\approx1300\ \mu\text{m}^2$，约占核心 (core) 面积 0.0959 mm² 的 1.3%。所以 weight SRAM 本身不是面积风险，真正的风险还是周边电路和 Ascon。

---

## 6. 和 Hans（08）的接口：已确认 / 仍待定（11-18）

**已确认：**

| 项 | 结论 |
|---|---|
| cell 尺寸 | 400n/120n 是最终值，写死进 `fbc8t` |
| CUTB | 按行。08 输出 `ws_fbcut[31:0]`（和 WL 同一个译码），每行一个反相驱动给 `CUTB<i>` |
| PUF 预放电 | 每列两颗一样大的 NMOS 下拉，栅极接 `puf_eval`，建议 ≥ 480n，版图镜像对称；PF_HOLD 时关掉 |
| PUF 相位 | `T_WS_PF = 16'h1111`，每段 5 ns，定下来不再改（注册和使用必须一样） |
| precharge | PF_CUT 到 PF_JOIN 期间 `ws_pre` 一直关（`periph_ctrl.v` 已核对） |
| 读写辅助 | 不需要，WL 用满 VDD、标准写驱动（stage P：各工艺角下 8T 和 6T 相当） |

**Alex 欠 Hans 的：**

1. 0.85 V 带位线负载的读写时间表（§7.1），用来定 `T_WS_RD`/`T_WS_WR`。
2. 列间距 $W_{cell}$（画完 cell 以后）。
3. ✅ 数据残留测试的结论（11-19，MC 50 点，`reports/weight_sram/results_mc_remanence.md`）：写 0/写 1 后 PUF 位 0/50 不同，**不需要 Write Reset**（SS/0.85 V；12-14 FF/85 °C 下不成立，见 `results_ws_macro_sa.md` §5，改为 PUF 只在上电后、写权重前评估）。

**11-19 从 `origin/hans`（0bd990e）核对到的：**

- **周边电路由 Hans 画，每列一套**：`mem_arrays` 里 Weight SRAM 每列有 `bl_precharge`（3 个 1µ PMOS，和 `ws_colio` 的预充完全一样）、`write_driver`（CMOS 推挽，NMOS 1µ / PMOS 2µ 串联使能管，BL = DIN、BLB = DIN 反相）、`sense_amp`（锁存型，输入管 500n，tail 接 SAE）。每行一个 `wl_buffer`（末级 2µ/4µ）和一个 `cutb_driver`（3 级反相，末级 4 finger × 2µ/4µ）。所以电路归属已经清楚，Alex 只负责阵列本身。
- **相位（目前都是 1 拍占位）**：READ 40 ns（PREP 预充 → GAP → WL 3 拍、SAE 2 拍 → CAPTURE）；WRITE 30 ns（WL 1 拍，数据前后各多 1 拍）；PUF_EVAL 60 ns（PREP 预充，CUTB 低 3 拍，中间包 1 拍 WL + `puf_eval`，然后一次正常读）。§3.2 的 tb 时序和这个一致。
- **Hans 那边的 AMS 还在用他自己排的 32 行 `SJ_1388/fbc8t`**，打算换成 Alex 的 `weight_sram_array`。注意他的 `cds.lib` 把你的库定义成 `SJ_1388`，但你的库叫 `SJ_1388_final_project`，`weight_sram_array` 内部是按 `SJ_1388_final_project` 去找 `weight_sram_row16` 和 `fbc8t` 的。他要再加一行 `DEFINE SJ_1388_final_project <路径>`，否则会报找不到 cell（他的除错表里 `DB-270337` 就是这个）。
- **`puf_pulldown` Hans 会画**：两颗 480n NMOS，栅极经 `wl_buffer` 接 `puf_eval`，只加在 Weight SRAM。和 `ws_colio` 的 N2/N3 一样。

**仍待定：**

- **闲置时要不要一直开 precharge（Hans 的待办第 4 项）**：现在指令之间位线浮空，0.64 µs 后漂到约 0.4–0.6 V，靠下一条指令 PREP 的 5 ns 拉回来。从 cell 这边看，建议闲置时一直预充：WL 全关时预充只多一点访问管漏电；读之前位线已经在 VDD，PREP 不必从 0 V（写之后）拉回来；PUF 的 PF_EVAL 本来就要从 VDD 往下拉，不受影响。最终由 Hans 决定，§7.2 的 `t_pre`（写后从 0 V 拉回）是他需要的最坏数字。
- 版图上周边电路放在阵列的哪一边、列间距怎么对齐，等 cell 版图出来后和 Hans 一起定。

---

## 7. 交给 08 的数字怎么在 `ws_array_tb` 里量

下面这些都在同一个 `ws_array_tb` 里量，不需要另搭测试平台。大部分已经包含在 §3–§4 的 11 个阶段里，只需要再加几个输出 (output) 和参数扫描 (parametric sweep)。

08 的做法（wl-driver.js）：先拿到每个阶段的最短/最长时间窗口 (min/max window)，再选一个 Tclk，每个阶段占整数个时钟。所以每一项都要给出**带负载时的 min/max，单位 ns**。200 MHz 时一个时钟是 5 ns。

### 7.1 总表

**条件：** 0.85 V × {TT, SS} × {27, 85 °C}，再加 1.0 V/TT/27 °C 作参考。0.85 V 是最坏情况，因为注册要在这个电压读。数据用最坏组合（其余 31 行存相反值，§3.3）。

| # | 交给 08 的数字 | 在 tb 里怎么得到 | 对应章节 | 给 min 还是 max |
|---|---|---|---|---|
| R1 | 读电流 $I_{read}$ | 阶段 ⑤，输出 `IT("/IARR/I0<0>/I0<0>/BL")`（见 §7.2） | §4.2 | 典型值 + MC 最小值 |
| R2 | $\Delta V_{BL}$ 到 50/100/200 mV 的时间 → sense 最早开启时间 | `t_50mV`、`t_100mV`、`t_200mV` | §4.2、§7.2 | **min**（sense 不能早于它）；各角和 MC 下取最大值 |
| R3 | precharge 时长 | `t_pre`（见 §7.2） | §7.2 | **min**；读后、写后各量一次取较大者 |
| W1 | 写入：BL 要拉到多低才翻 | `VBL_flip`（见 §7.3） | §4.1 | 列负载下的写裕度 |
| W2 | 写入：WL 要开多久 | `t_write`，并扫写驱动宽度 `wwd` | §4.1 | **min** WL 脉宽 |
| P1–P4 | PUF 四个相位 | 已固定各 5 ns，只报实测和余量 | §4.3 | 见 §4.3 的表 |
| L1 | WL0、BL、CUTB0 的负载电容 | 见 §7.5 | §7.5 | 给 08 设计驱动器 |

PEX 完成以后，这张表的每一项都用 `calibre` 视图重测一遍。

### 7.2 读取：$I_{read}$ 和 precharge 时长

- **$I_{read}$：** 要在 ADE 里把这个 pin 的电流存下来。方法是在 Outputs → To Be Saved → Select On Design 里，点进 `IARR/I0<0>` 再点 cell 的 BL pin；或者直接在 Outputs 里加 `IT("/IARR/I0<0>/I0<0>/BL")`，并勾选 Save。
  - **峰值** `ymax(abs(clip(IT("/IARR/I0<0>/I0<0>/BL") 7e-9 8e-9)))`：WL 刚打开、BL 还在 VDD 时的电流。
  - **可以和 $C_{BL}$ 互相核对：** $I_{read}\approx C_{BL}\,\dfrac{dV_{BL}}{dt}$。
- **$\Delta V_{BL}$ 对时间的曲线：** 在 `t_100mV` 之外，再加 50 mV 和 200 mV 两个点，08 才能按自己的 sense amp 失调 (offset) 来选：
  `cross(clip(VT("/BLB<0>") - VT("/BL<0>") 7e-9 8e-9) 0.05 1 "rising") - cross(VT("/WL0") VAR("vdd")/2 2 "rising")`
- **precharge 时长 `t_pre`：** 量从 `PREB` 下降到 BL、BLB 都回到 $V_{DD}-10$ mV 的时间：
  写后：`cross(clip(VT("/BL<0>") 6e-9 7e-9) VAR("vdd")-0.01 1 "rising") - 6e-9`；读后：`cross(clip(VT("/BL<0>") 8e-9 8.9e-9) VAR("vdd")-0.01 1 "rising") - 8e-9`
  - 读后（阶段 ⑥）BL 只掉了几百 mV；写后（阶段 ④）BL 已经被拉到 0 V，是最坏情况。两次都量，取较大的那个。
  - 0.85 V 时阈值要跟着 `vdd` 变，所以表达式里用 `VAR("vdd")`，不要写死 0.99。

### 7.3 写入：列负载下 BL 要拉多低

单 cell 的写裕度 (write margin) 446 mV 是用理想电压源慢慢扫 BL 得到的。阵列里 BL 是由写驱动经过约 10–16 fF 的负载拉下来的。两个都要量：

- **`VBL_flip`**：Q 翻转那一刻 BL 的电压。
  `value(VT("/BL<0>") cross(clip(VT("/IARR/I0<0>/I0<0>/Q") 4e-9 6e-9) VAR("vdd")/2 1 "falling"))`
  这个值越高越好写。如果它接近单 cell 的写裕度（1.0 V/TT 446 mV，SS 角最差 390.8 mV），说明列负载没有让写入变难，只是变慢了。
- **最短 WL 脉宽：** 扫写驱动宽度 `wwd`（0.3 / 0.6 / 1 µm），每个宽度记下 `t_write`。08 可以根据这张表决定写驱动画多大。
- **物理上为什么会变慢：** 写驱动必须先把整根 BL 上的电荷放掉，BL 才能把 QX 拉过翻转点 (trip point)。所以

$$t_{write}\approx t_{BL\,discharge}+t_{cell\,flip},\qquad t_{BL\,discharge}\approx\frac{C_{BL}\,\Delta V}{I_{driver}}$$

### 7.4 PF_HOLD：已由 stage T 完成

设置和结果见 `reports/puf/setup/stage_T_thold_setup.md` 和 `reports/puf/results_stage_T.md`（单 cell，1000 点 MC，thold 0.2 / 5 / 10 ns，27 °C 和 85 °C）。

- **结论：** PF_HOLD 用 1 拍（5 ns）或 2 拍（10 ns）都可以。Hans 已定为 1 拍。
- 和 0.2 ns 相比，有 1.2–2.1% 的弱位改变，全部落在 $t_{res}$ 最慢的约 13% 以内；`dXhold` 的 σ 为 10–15 mV，远小于 dV 的 σ（73 mV）；27 °C 和 85 °C 之间翻转的位数是 14 / 13 / 17，没有因为 hold 变长而增加。
- **条件：注册 (enrollment) 和使用时的 PF_HOLD 必须一样长**，因为换保持时间会让 1–2% 的弱位改变。
- **物理原因：** PF_HOLD 期间 QX、QBX 浮空在 0 V 附近，被 M4/M5 的亚阈值漏电从 Q、QB(1 V) 一侧慢慢抬高。两边一起抬，差值只由 M4/M5 的漏电失配决定，在 5 ns 内只有十几 mV。$\Delta V_{QX}\approx I_{leak}\,t_{hold}/C_{QX}$。
- **为什么单 cell 就够：** PF_HOLD 时 WL 已关，cell 和位线断开，抬高多少只取决于 cell 自己。阵列里唯一的差别是 BL 浮空在 0 V 附近（单 cell 是理想 0 V），M7/M6 两端都接近 0 V，几乎没有漏电。阵列 tb 用 5 ns 跑一次 §4.3 顺便确认即可。

### 7.5 负载电容实测：WL0、BL、CUTB0

做法是用驱动源吸进/放出的电荷来算电容：

$$C=\frac{Q}{\Delta V}=\frac{\int i\,dt}{V_{DD}}$$

| 负载 | 怎么量 | 粗估（不是仿真） |
|---|---|---|
| WL0（一行 16 个 cell，32 个 120n 访问管的栅极） | `integ(IT("/V_WL0/PLUS") t1 t2) / VAR("vdd")`，t1–t2 包住 WL0 的一个上升沿 | 4–6 fF |
| BL<0>（一列 32 个 cell） | 把 §1.4 的 `cbl` 设为 0，在 precharge 期间对 `P0<0>` 的 BL pin 电流积分 | 5–10 fF（不含导线） |
| CUTB0（一行 16 个 cell，32 个 400n FBC 管的栅极） | `integ(IT("/V_CUTB0/PLUS") t1 t2) / VAR("vdd")`，包住 `CUTB0` 的一个下降沿 | 15–20 fF |

源的名字按你实际的实例名改。也可以在 Outputs 里加 `IT` 以后，在 Calculator 里用 integ。积分的符号取决于电流方向，取绝对值即可。

CUTB0 比 WL0 大约 3–4 倍，因为 FBC 管 (400n) 比访问管 (120n) 宽。Hans 每行的 CUTB 驱动器可以比 WL 驱动器大一些。（如果还是全局 CUTB，负载会是 32 倍，约 0.5 pF，这是改成按行的主要原因之一。）

### 7.6 本周工作顺序

1. ✅ `weight_sram_row16`、`weight_sram_array`（netlist 已核对：512 个 `fbc8t`）。
2. ✅ `ws_colio` 前 5 个管子（precharge + 写驱动）已画好并核对。
3. 改原理图：`fbc8t` 写死尺寸（先留 `fbc8t_param`）、`weight_sram_array` 的 CUTB 改成 `CUTB<31:0>` 并重生成 symbol、`ws_colio` 加 PUF 下拉 N2/N3（`PFEV`，`wpf`）。
4. 搭 `ws_array_tb`，标称跑通 11 个阶段（§3.2）。
5. 读、写、预放电、负载电容：R1–R3、W1–W2、P1/P2、L1（§4、§7）。
6. 0.85 V 各角的时间表 → 交给 Hans。
7. ✅ 数据残留测试 → 不需要 Write Reset（11-19，SS/0.85 V；12-14 FF/85 °C 下不成立 → PUF 只在上电后、写权重前评估）。
8. 单 cell 版图 → DRC/LVS/PEX → 面积和列间距（§5）。
9. PEX 以后，用 `calibre` 视图重测各项，并重跑 stage B 200 点（可以顺延到下周）。

### 7.7 变更记录

- **11-15：** 加入交给 08 的测量表、PF_HOLD 扫描计划、负载电容实测。
- **11-16：** CUTB 按行列为待定。
- **11-17：** PF_HOLD 由 stage T 在单 cell 上完成。
- **11-18：** 和 Hans 对齐：CUTB 按行（`ws_fbcut[31:0]`）；`fbc8t` 写死 400n/120n；每列加两颗 PUF 下拉（`puf_eval`，≥ 480n）；`T_WS_PF = 16'h1111`；时间表在 0.85 V 下给。全文按这些更新，§1.3、§2、§3、§4.3、§4.4、§5、§6、§7 都已改。
