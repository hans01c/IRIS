# 阵列 tb：0.85 V corner 时序表的设置步骤

目的：给 Hans（08）的读/写/PUF 时间表（`setup/array_tb_and_layout_guide.md` §7.1）。条件为 0.85 V × {TT, SS} × {27, 85 °C}，再加 1.0 V/TT/27 °C 作参考，共 5 个点。数据用写 Q=0（即 run 1 的设置），其余 31 行存 Q=1。

## 1. 激励改回写 Q=0（run 1）

只改 ③ 那一段，其余 vpwl 不动：

| 源 | 值 |
|---|---|
| `WDL` | `0 0, 4.1n 0, 4.13n vdd, 5.9n vdd, 5.93n 0` |
| `WDLB` | `0 0, 1n 0, 1.03n vdd, 2.9n vdd, 2.93n 0` |

确认所有 vpwl 和 `VDD` 源的高电平都写的是变量 `vdd`，不是数字 1。否则 0.85 V 时控制信号仍然是 1 V，结果不对。`CUTBR` 的 vdc 也应该是 `vdd`。

## 2. 变量

- `cbl` 固定为 `8f`，把 5/8/15 的扫描删掉，否则 5 个 corner 会变成 15 次仿真。
- `vdd` 的值由 corner 来设，Design Variables 里的默认值保持 1.0。

## 3. 模型文件

- 这次不跑 MC，所以如果 Model Library 里还挂着 `stat_mis`，先把它取消勾选，只保留 `crn65gplus_2d5_lk_v1d0.scs` 的 `tt` 那一行。
- 原因见 stage P：corner 的 section 会替换这个文件里的第一个条目。如果第一行是 `stat_mis`，被替换掉的就会是 `stat_mis`，而不是 `tt`。

## 4. Corners

在 ADE Explorer 里打开 Setup → Corners（或者点工具栏上的 Corners 按钮），新建 3 个 corner。一个 corner 里的温度可以填多个值，ADE 会自动展开成多次仿真：

| corner 名 | Model section | Temperature | `vdd` | 展开后的仿真次数 |
|---|---|---|---|---|
| `REF` | `tt` | `27` | `1.0` | 1 |
| `TT085` | `tt` | `27 85` | `0.85` | 2 |
| `SS085` | `ss` | `27 85` | `0.85` | 2 |

- Model 一列：点 Model Files 的格子，选 `crn65gplus_2d5_lk_v1d0.scs`，section 选 `tt` 或 `ss`。
- `vdd`：在 Corners 窗口里加一个 Design Variable `vdd`。
- 回到主窗口，Run Mode 选 Single Run, Sweeps and Corners，只勾 3 个 corner，Nominal 不勾（`REF` 已经包括它）。

## 5. 表达式

在现有表达式的基础上补 2 个，再改 1 个。阈值凡是跟 VDD 有关的都已经写成 `VAR("vdd")`，0.85 V 时会自动跟着变。

1. **`t_pf_eval`（改）**：两侧相加，写 0 或写 1 都能用
   `cross(clip(VT("/IARR/I0<0>/I0<0>/QX")+VT("/IARR/I0<0>/I0<0>/QBX") 1.4e-08 1.9e-08) 0.001 1 "falling") - 1.4e-08`
2. **`t_pre_r`（新）**：读后的预充时间
   `cross(clip(VT("/BL<0>") 8e-9 8.9e-9) VAR("vdd")-0.01 1 "rising") - 8e-9`
   读 Q=0 时放电的是 BL（QX=0 经 M7 拉 BL），所以看 BL。如果 BL 读完之后已经在 $V_{DD}-10$ mV 以上，这一项会报 eval err，说明读后预充不需要时间，记成 0 即可。
3. **`I_read_pk`（新）**：读电流峰值
   - 先存电流：Outputs → To Be Saved → Select On Design，进到 `IARR` → `I0<0>` → `I0<0>`，点 cell 的 BL pin。
   - 表达式：`ymax(abs(clip(IT("/IARR/I0<0>/I0<0>/M7/D") 7.1e-9 7.9e-9)))`
   - 不用平均电流：BL 在 WL 打开的 0.8 ns 里会一路放到接近 0，后半段电流很小，平均值没有意义。各 corner 的有效读电流可以用 $I\approx C_{BL}\,\Delta V/\Delta t$ 从 `t_50mV`→`t_200mV` 换算（$C_{BL}$ 取 8 fF 加约 12 fF 自身电容，是估算）。

`t_xxmV_Q1` 这一组在写 Q=0 时会报 eval err，属于正常，可以先在 Outputs 里取消勾选。

## 6. 跑完先看什么

1. **每个 corner 的波形都正常**：Q 在 ③ 翻到 0，⑤ 读时 BL 往下掉，PUF 之后 `Qpuf` 是一个干净的 0 或 vdd。SS/0.85 V/27 °C 是最慢的一个点，先看它。
2. **没有 eval err**：如果 SS 下 `t_200mV` 报 err，通常是 WL 关掉之前 BL 和 BLB 的差还没到 200 mV，这本身就是一个结果，需要记下来。
3. 整理成给 Hans 的表（结果见 `../results_corner_timing.md`）：读（$t_{50/100/200\text{mV}}$、$I_{read}$）、写（`t_write`）、预充（`t_pre_w`、`t_pre_r`）、PUF（`t_pf_eval`、`QBXpre`、`dXhold`），每项取 5 个点里的最差值，并给出相对 5 ns 时钟的余量。

## 7. 补测（不需要版图）：一次跑完 L1、I_read_pk、写驱动宽度

下面三项可以放进**同一次仿真**里：5 个 corner × `wwd` 3 个值 = 15 次。如果觉得太多，可以只保留 `REF` 和 `SS085`（SS 两个温度），共 9 次。

### 7.1 改原理图和激励

1. **`ws_colio` 的两颗写下拉 NMOS（栅极接 WDL、WDLB 的那两颗）**：宽度从 `1u` 改成变量 `wwd`，Check and Save。回到 ADE 后 Copy From Cellview，`wwd` 会出现在 Design Variables 里，默认值填 `1u`，然后设成扫描 `0.3u 0.6u 1u`。
2. **`WDL` 改成和 WL0 同时打开**：
   `0 0, 4.2n 0, 4.23n vdd, 5.9n vdd, 5.93n 0`
   原来 WDL 比 WL0 早 0.1 ns 打开，WL 打开时 BL 已经是 0，所以 `t_write` 只量到 cell 自己翻转的时间。改成同时打开以后，写驱动必须一边把约 20 fF 的 BL 从 VDD 放下来，一边和 cell 的上拉管 (pull-up) 抢 QX。这时 `t_write` 和 `VBL_flip` 才真正反映写驱动的大小，而且是比较坏的情况。
   其他源不动。原来的表达式也都不用改。

### 7.2 存电流

不要用 currents = all：4096 个管子的端点电流全部存下来，15 次仿真的结果会非常大。只存 3 个：

- Outputs → To Be Saved → Select On Design：
  - 在 tb 顶层点 `WL0` 那个 vpwl 的上端（+ 端）。
  - 点 `CUTB0` 那个 vpwl 的上端（+ 端）。
  - 双击进入 `IARR` → `I0<0>` → `I0<0>`（第 0 个 cell 内部），点 **M7 接 BL 的那一端**（通常是 D，先看连线确认）。cell 的 BL pin 只接 M7，所以这个电流就是 cell 的 BL 电流。直接点 pin 本身没有反应。
- 点完后 Outputs 里会多出 3 行，确认它们的 Save 已勾选。各自的完整名字记下来，下面的表达式要用。

### 7.3 新加的表达式

把 `V_WL0`、`V_CUTB0` 换成 7.2 里看到的实际名字（例如 `/V5/PLUS`）。

| 名字 | 表达式 | 量的是什么 |
|---|---|---|
| `C_WL0` | `abs(integ(IT("/V_WL0/PLUS") 7.05e-9 7.6e-9)) / VAR("vdd")` | WL0 读阶段上升沿送出的电荷除以 VDD，就是 WL 的负载电容 |
| `C_CUTB0` | `abs(integ(IT("/V_CUTB0/PLUS") 8.95e-9 9.5e-9)) / VAR("vdd")` | 同理，CUTB0 的下降沿（9 ns） |
| `I_read_pk` | `ymax(abs(clip(IT("/IARR/I0<0>/I0<0>/M7/D") 7.1e-9 7.9e-9)))` | 读阶段 cell 从 BL 拉走的峰值电流（路径照 7.2 实际的名字改） |
| `t_BL10` | `cross(clip(VT("/BL<0>") 4.1e-9 6e-9) 0.1*VAR("vdd") 1 "falling") - cross(VT("/WDL") VAR("vdd")/2 1 "rising")` | 写驱动把 BL 从 VDD 拉到 10% VDD 用的时间 |

原理：$C=\dfrac{Q}{\Delta V}=\dfrac{\left|\int i\,dt\right|}{V_{DD}}$。预期（粗估，不是仿真）：$C_{WL0}\approx4\sim6$ fF，$C_{CUTB0}\approx15\sim20$ fF。

### 7.4 看什么

- **`t_write` 对 `wwd`**：给 Hans 一张小表，看写驱动最小可以多大。如果某个 `wwd` 的 `t_write` 报 eval err，说明在 WL 开着的 1.7 ns 内没写进去，这本身就是结论（写失败）。
- **`VBL_flip`**：现在有意义了。它是 Q 翻转那一刻 BL 的电压，越高说明写得越轻松。可以和单 cell 的写裕度 (write margin) 对照：SS 最差 390.8 mV。
- `C_WL0`、`C_CUTB0`、`I_read_pk`：每个 corner 一个值。取最大的电容和最小的电流交给 Hans。

## 8. MC：失配下的读时间和数据残留 (data remanence)

目的有两个：
- 一是 512 个 cell 都有失配时，`t_100mV` 的最坏值；
- 二是写 0 和写 1 之后做 PUF，结果是否相同。如果不同，就说明旧数据残留会影响 PUF 位，需要 Write Reset。

### 8.1 设置

1. 先把第 7 节的 `wwd` 扫描去掉，固定为 `1u`；Corners 全部取消勾选。WDL 用 7.1 的新时序即可。
2. 把 7.2 里存的三个电流取消保存，以免 MC 结果太大。
3. **Model Library**：重新勾上 `stat_mis`，保留 `ss` 那一行。直接在 Model Library 里把 `tt` 改成 `ss`，不要用 corner 来换 section：stage P 说明过，corner 换的是这个文件里的第一个条目。
4. Design Variables：`vdd` = 0.85，温度 27 °C。这是时序最差的点（SS/0.85 V/27 °C）。
5. Run Mode 选 Monte Carlo Sampling：
   - Variation = **Mismatch only**；
   - Sampling = **Random**（不要用 LDS，两次要逐点对比）；
   - Points = **50**；
   - Seed = **12345**（两次必须用同一个 seed，且点数相同，这样第 $k$ 个点的失配完全一样）。
   - 勾选 Save data for each point 或 Save all，以便之后单独画某一个点的波形。

### 8.2 跑两次

| 次 | ③ 写入 | `WDL` | `WDLB` |
|---|---|---|---|
| MC-A | Q=0 | `0 0, 4.2n 0, 4.23n vdd, 5.9n vdd, 5.93n 0` | `0 0, 1n 0, 1.03n vdd, 2.9n vdd, 2.93n 0` |
| MC-B | Q=1 | `0 0` | `0 0, 1n 0, 1.03n vdd, 2.9n vdd, 2.93n 0, 4.2n 0, 4.23n vdd, 5.9n vdd, 5.93n 0` |

MC-B 里读出来的是 Q=1，读时间要看 `t_xxmV_Q1` 那一组。

每次大概要跑 50 个点。单点在标称时只要几十秒，所以每次大约 30–60 分钟（估计）。

### 8.3 导出和看什么

- 每次跑完，在结果表上右键 → Export → CSV，导出全部 50 个点的所有输出（至少要有 `Qpuf`、`dXhold`、`dVpuf`、`t_100mV` 或 `t_100mV_Q1`、`QXpre`、`QBXpre`）。两个 CSV 放进组里共享文件夹的 `weight_sram/`，用 `scripts/weight_sram/analyze_mc_remanence.py` 对比。
- 逐点对比 MC-A 和 MC-B 的 `Qpuf`：
  - 50 个点全部相同 → 预放电足以擦掉旧数据，**不需要 Write Reset**。
  - 有少数点不同，且都是 `|dVpuf|` 很小的弱位 (weak bit) → 影响在注册的 masking 范围内，可以接受。
  - 很多点不同，且偏向写入的值 → 有残留，需要 Write Reset。
- `t_100mV` 的最大值，再加约 3σ 的余量，就是交给 Hans 的读时间最坏值。
- 另外看一眼 `Qpuf` 的 1 的比例。50 个点只是粗看，应该在 50% 左右（大致 35%–65%）。
