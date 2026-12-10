# 阵列 PEX、PEX 后时序重跑和功耗测量：设置步骤（2026-12-07）

目标：用 32×16 阵列版图的寄生 (parasitics) 替换 tb 里假设的 `cbl` = 8 fF，重跑交给 Hans 的时序表 (`T_WS_timing_table.md`)，并量出每次读、写、PUF 操作的能量 (energy per operation) 和漏电功耗 (leakage power)。

前提：`weight_sram_array` 版图 DRC、LVS clean（12-05 完成）。tb 就是 11-19 用的 `ws_array_tb`（35 ns 剧本，见 `阵列tb剧本逐步讲解.md`）。

---

## 1. 阵列 PEX

### 1.1 设置

和单 cell PEX 一样，只是换成阵列这个 cell：

| 项 | 设置 |
|---|---|
| Layout / Source | `weight_sram_array` layout / schematic |
| Extraction Type | Transistor Level，**R + C + CC** |
| Output | CALIBREVIEW，cell 名 `weight_sram_array`，view `calibre` |
| 其他 | 和 `fbc8t` 那次相同 |

注意：
- 跑完一定要把 **Calibre View Setup** 表单点完（cellmap 用默认），否则会得到一个空壳 view，仿真时报 OSSHNL-380。
- 4096 个管子加 R+C+CC，网表会比单 cell 大很多（预计几万个 R/C），仿真也会慢几倍。如果太慢，可以先抽一个只有 **C + CC** 的版本跑时序，R 的影响在 §1.3 里单独估算。
- 再把 RVE 里的 netinfo（和以前一样）导出成文本发我，我用脚本算下面 §1.2 的数字。

### 1.2 从 PEX 结果读什么

| 量 | 在哪里看 | 预期（估算） |
|---|---|---|
| BL<0>、BLB<0>、BL<7>、BL<15> 的 $C_{tot}$（只含导线） | netinfo 里对应 net 的总电容 | 约 $32\times0.307\approx9.8$ fF |
| 相邻列耦合：BL<j>–BLB<j>，BLB<j>–BL<j+1> | netinfo 的 `cc_` 项 | 小于 1 fF；超过约 1 fF 要告诉 Hans（差分读出会受串扰影响） |
| 边缘列和中间列的差别 | BL<0>、BL<15> 对 BL<7> | 边缘列少一侧邻居，电容应略小 |
| WL<0>、CUTB<0> 的 $C_{tot}$ | 同上 | WL 约 10.2 fF，CUTB 约 10.0 fF（导线部分） |

### 1.3 R 的影响（手算）

每个 cell 的 BL 电阻约 49 Ω（单 cell PEX 的 $\sum R$，偏大估计），整列约 $32\times49\approx1.6$ kΩ。分布式 RC 的 Elmore 延迟约为

$$\tau\approx\tfrac12 R_{BL}C_{BL,wire}\approx\tfrac12\times1.6\,\text{k}\Omega\times10\,\text{fF}\approx8\,\text{ps}$$

和 $t_{100\text{mV}}$（80 ps，SS/0.85 V）相比不算小，所以正式结果要用 R + C + CC 的 view。

---

## 2. PEX 后的时序重跑

### 2.1 tb 改动

1. 在 `ws_array_tb` 旁边建一个 config view（或者沿用之前 stage B 用的方法）：Hierarchy Editor 里把 `weight_sram_array` 的 view 设成 `calibre`，其他保持 `schematic`。ADE 里打开这个 config view。
2. **`cbl` 改成 0**：它原来代表的是还没有的导线电容，现在导线已经在 calibre view 里了。如果想代表 Hans 外围电路（sense amp、写驱动）的输入电容，可以留 1–2 fF，表里写清楚。
3. 输出表达式里的节点路径要检查一下：calibre view 里内部节点名可能变了。目标 cell 的 QX/QBX 等内部节点可能变成 `/IARR/...` 下的扁平名字。在 Results Browser 里找到新名字后再改表达式。BL/BLB、WL0、CUTB0 这些 pin 名不变。

### 2.2 要跑的 corner

和 11-19 的时序表相同（设置见 `corner_timing_setup.md`）：

- REF：TT / 27 °C / 1.0 V
- 0.85 V × {TT, SS} × {27 °C, 85 °C}

表达式不变：`t_write`、`t_50mV`、`t_100mV`、`t_200mV`、`t_pre_w`、`t_pre_r`、`t_pf_eval`、`QXpre`/`QBXpre`、`dXhold`、`Qpuf`、`I_read_pk`。

### 2.3 额外用仿真量一次 $C_{BL}$（可选，用来核对 PEX）

`cbl` = 0 时，在写后预充（阶段 ④，6–7 ns）对 BL<0> 的预充电流积分：

$$C_{BL,tot}=\frac{\int i_{BL}\,dt}{\Delta V_{BL}}$$

ADE：`abs(integ(IT("/IARR/BL<0>") 6e-9 7e-9)) / (VAR("vdd") - ymin(clip(VT("/BL<0>") 5e-9 6e-9)))`。如果 `IT` 存不到 BL pin 的电流，就保存 `ws_colio` 里预充 PMOS 的 drain 电流。预期约 $12+9.8\approx22$ fF。

### 2.4 跑完对比

把新结果填进 `T_WS_timing_table.md` 的新一列（或新表），和 11-19 的 schematic 结果并排。预期所有时间大约是原来的 $22/20\approx1.1$ 倍，加上 R 带来的几 ps，结论（每个 phase 1 拍都够）不会变。

---

## 3. 功耗测量

### 3.1 思路

功耗 = 电源电流 × 电压。最有用的是**每次操作的能量**：

$$E_{op}=-\sum_k V_k\int_{t_1}^{t_2} I_k(t)\,dt$$

对每一个电源 $k$ 在操作的时间窗口 $[t_1,t_2]$ 里积分，再相加。负号是因为电源在供电时，流进它 PLUS 端的电流是负的。平均功率再乘上操作频率：$P=E_{op}\times f_{op}$。

### 3.2 要量哪些电源

tb 里的电源分成三类，分开积分，才能看出能量花在哪里：

| 电源 | 代表什么 | 说明 |
|---|---|---|
| VDD（阵列 cell + `ws_colio` 的预充 PMOS） | BL 充放电、cell 内部翻转、漏电 | 大部分动态能量在这里，主要是预充把 BL 充回 VDD |
| `WL0`、`WLR` | 驱动 WL 的能量（约 $C_{WL}V_{DD}^2$） | 真实芯片里由 Hans 的 WL 驱动器付这部分能量 |
| `CUTB0`、`CUTBR` | 驱动 CUTB 的能量 | 只在 PUF 时翻转 |
| `PREB`、`WDL`、`WDLB`、`PFEV` | 外围替身的栅极 | 是理想替身，不代表 Hans 的真实电路，**只记录不计入** |

如果预充 PMOS 和 cell 共用同一个 VDD 源，就分不开"阵列"和"预充"两部分。想分开的话，给 `ws_colio` 的预充 PMOS 单独接一个 `VPRE` 的 vdc（电压相同）。不分开也可以，报告里写"阵列 + 预充"。

保存电流：Outputs → To Be Saved → Select On Design，点每个源的正端（PLUS），例如 `/V_VDD/PLUS`、`/V_WL0/PLUS`、`/V_CUTB0/PLUS`（按 tb 里实际的实例名改，之前量负载电容用的是 `/V4/PLUS` = WL0、`/V2/PLUS` = CUTB0）。瞬态电流要用 `IT()`，不是 `IS()`。

### 3.3 时间窗口（按 35 ns 剧本）

每次操作的窗口要包括它之后的预充，因为那才是把 BL 充回去、真正花能量的时候。

| 操作 | 窗口 | 包括 |
|---|---|---|
| 写（1 行 16 bit） | 4.2–7.0 ns | ③ 写 + ④ 写后预充 |
| 读（1 行 16 bit） | 7.1–8.9 ns | ⑤ 读 + ⑥ 读后预充 |
| PUF 评估（1 行 16 bit） | 9–31 ns | ⑦ PF_CUT 到 ⑩ PF_JOIN，加 ⑪ 的预充（29–31 ns） |

注意：tb 里只有目标 cell 所在的第 0 列（以及整行）是"真实"操作；但 WL0 打开时整行 16 个 cell 都会放电自己的 BL，所以窗口内的能量已经是**一整行 16 bit** 的能量。

### 3.4 ADE 表达式

以 VDD 为例（每个电源各写一条，名字自取）：

```
E_wr_VDD   = -VAR("vdd")*integ(IT("/V_VDD/PLUS") 4.2e-9 7.0e-9)
E_rd_VDD   = -VAR("vdd")*integ(IT("/V_VDD/PLUS") 7.1e-9 8.9e-9)
E_puf_VDD  = -VAR("vdd")*integ(IT("/V_VDD/PLUS") 9e-9 31e-9)
```

WL0、CUTB0 是理想 pwl 源，驱动电容时不耗能（上升送出的能量下降时收回），所以不能直接积分它们的电流算能量。真实的反相器驱动器每个脉冲从 VDD 取 $E=CV_{DD}^2$，直接用 `C_WL0`、`C_CUTB0` 算：$E_{WL}\approx C_{WL0}V_{DD}^2$，$E_{CUTB}\approx C_{CUTB0}V_{DD}^2$。

总能量 = VDD 的积分 + 上面的 $CV_{DD}^2$ 项。

扣掉漏电：窗口里也包含漏电的能量，约 $P_{leak}\times(t_2-t_1)$。漏电如果只有几 µW、窗口 2 ns，就只有几 fJ，比动态能量小两个量级，可以不扣，但报告里注明。

### 3.5 漏电 (leakage)

漏电随温度指数上升，要单独量，最坏在 FF / 85 °C。

最简单的做法：另开一个 **DC** 分析（或在瞬态末尾加一段 3–5 ns 的保持窗口），条件是 WL = 0、CUTB = 1、PREB = 1（预充关闭）、WDL/WDLB/PFEV = 0：

```
P_leak = -VAR("vdd")*IDC("/V_VDD/PLUS")              ; DC 分析
P_leak = -VAR("vdd")*average(clip(IT("/V_VDD/PLUS") t1 t2))   ; 瞬态保持窗口
```

corner：TT/27 °C、FF/85 °C（最坏）、SS/27 °C。

### 3.6 结果表

| corner | $E_{wr}$ (pJ/行) | $E_{rd}$ (pJ/行) | $E_{puf}$ (pJ/行) | $P_{leak}$ (µW) |
|---|---|---|---|---|
| TT/27 °C/1.0 V | | | | |
| SS/27 °C/0.85 V | | | | |
| FF/85 °C/1.0 V | | | | |

手算的量级（估算，不是仿真）：$C_{BL}\approx22$ fF、1.0 V，

$$E_{rd}\approx16\times C_{BL}V_{DD}\,\Delta V_{BL}\;\text{到}\;16\times C_{BL}V_{DD}^2\approx0.1\text{–}0.35\,\text{pJ}$$

下限对应 BL 只放电一部分（读完马上关 WL），上限对应 BL 放到 0（现在 tb 里 WL 开 0.8 ns，BL 会放得很低，接近上限）。写约 0.35 pJ，PUF 约 0.7 pJ（BL 和 BLB 都要预放电再充回）。200 MHz 每拍都读时平均约 $0.35\,\text{pJ}\times200\,\text{MHz}=70\,\mu\text{W}$。

可以顺带看出：读的时候 WL 开得越久，BL 放得越低，预充花的能量越多。Hans 的 READ 里 WL 开 3 拍（15 ns），BL 会完全放到 0；如果 sense amp 只需要 100–200 mV，缩短 WL 能省能量。这一点可以写进报告的讨论。

---

## 4. 交付物

1. 阵列 netinfo 文本 → §1.2 的电容表（我来算）。
2. PEX 后时序表（5 个 corner）→ 更新 `T_WS_timing_table.md`，发给 Hans。
3. 能量 / 漏电表（§3.6）。
4. 全部做完后更新 repo：`reports/weight_sram/` 新增结果文件。
