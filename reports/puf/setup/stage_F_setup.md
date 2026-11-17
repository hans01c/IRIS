# Stage F 设置：一般模式读写裕度 (normal-mode read/write margin)（2026-10-31）

目的：普通 SRAM 模式下（CUTB = 1，反馈一直接通），FBC 管 (feedback-cut transistor) 串在反馈路径里，会不会让保持/读取 (hold/read) 静态噪声容限 (SNM) 和写裕度 (write margin) 变差。基准是同尺寸、没有 FBC 管的 6T。

重点担心：NMOS FBC 只能把高电平传到 $V_{DD}-V_{th}$（B 里看到 QX/QBX 高电平只有约 0.75 V）。反相器输入的高电平不够，PMOS 关不严，增益和裕度都会下降。

---

## F1 / F2：保持和读取 SNM（蝴蝶曲线 (butterfly curve)）

SNM 必须**断开反馈环 (open the loop)** 才能画。原单元不要动，做两个副本。

### 1. 做开环单元

1. Library Manager：把 `fbc8t` 复制成 `fbc8t_open`。
2. 在 `fbc8t_open` 里，**在反相器的栅极 (gate) 处断环**。栅极不吃直流电流，断开后各节点的电流和闭环时一样：
   - M4（Q–QX）、M5（QB–QBX）、M7（BL–QX）、M6（BLB–QBX）的接法都**和原单元一样**。
   - 把 M2/M3 的栅极从 QX 上断开，改接输入 pin **`QIN`**；把 M1/M0 的栅极从 QBX 上断开，改接输入 pin **`QBIN`**。
   - QX、QBX 各加一个输出 pin。
   - 这样一来，半边 A：`QIN` → 反相器 (M2/M3) → QB → M5 → **QBX**；半边 B：`QBIN` → 反相器 (M1/M0) → Q → M4 → **QX**。FBC 造成的 $V_{DD}-V_{th}$ 高电平损失，和读取时 BL 经访问管 (access transistor) 往上拉的扰动 (read disturb)，都会体现在 QX/QBX 上。
3. 6T 基准 `sram6t_open`（同尺寸，没有 FBC）：M2/M3 栅极接 `QIN`、输出 QB；M1/M0 栅极接 `QBIN`、输出 Q；M7 接 BL–**Q**，M6 接 BLB–**QB**（访问管接在反相器的**输出**上，即普通 6T 的存储节点 (storage node)）。Q、QB 是输出 pin。没有 CUTB pin。
   - 注意：访问管不能接在被理想源驱动的输入 pin 上，不然理想源会把读取扰动吸收掉，read SNM 就会和 hold 一样。
4. 两个都 Check and Save，再各自生成符号 (Create Cellview from Cellview → symbol)。

### 2. 测试平台 `fbc8t_snm_tb`

- 放一个 `fbc8t_open`（I0）和一个 `sram6t_open`（I1），共用电源。
- VDD = 变量 `vdd`（1.0），VSS = 0。
- I0 和 I1 的 `QIN`、`QBIN` 都接**同一个** vdc，电压 = 变量 `vin`。
- I0 的 CUTB 接 VDD（反馈接通）。
- 每个实例的 WL 接一个 vdc，电压 = 变量 `vwl`；BL、BLB 接 VDD。
  - **保持 (hold, F1)**：`vwl` = 0
  - **读取 (read, F2)**：`vwl` = `vdd`（位线预充到 VDD、字线打开，就是读的最坏情况）
- 分析 (analysis)：dc，Sweep Variable → Design Variable `vin`，0 到 1，步长 (step) 5 mV。
- 输出 (outputs)：`/I0/QBX`、`/I0/QX`（FBC 单元）和 `/I1/QB`、`/I1/Q`（6T），记得勾 Save。

每次 DC 扫描，每个单元同时得到两条传输曲线 (VTC)：FBC 单元是 QBX 对 vin（半边 A）和 QX 对 vin（半边 B）；6T 是 QB 对 vin 和 Q 对 vin。

### 3. 导出

`vwl` = 0 跑一次，`vwl` = 1 再跑一次（或者对 `vwl` 做 0/1 的参数扫描 (parametric sweep)）。把四条曲线导出成 CSV 发我。在波形窗口选中这几条曲线，用 File → Save/Export 选 CSV；如果没有这个选项，就右键曲线 → Send To → Export。

最大正方形 (largest square) 和 SNM 我用 Python 来算，你不用在 Cadence 里画对角线。

---

## F3：写裕度 (write margin)

用原来的 `fbc8t`（闭环 (closed loop)），另做一个测试平台 `fbc8t_wm_tb`：

- CUTB = VDD，WL = VDD，BLB = VDD。
- BL 接一个 vpwl：0 ns 时 1.0 V，10 ns 时 0 V（慢斜坡 (slow ramp)，近似 DC）。
- 初始状态存 Q = 1：Simulation → Convergence Aids → Initial Condition，设 `/I0/Q` = 1、`/I0/QB` = 0、`/I0/QX` = 0.7、`/I0/QBX` = 0。
- 分析：tran 10 ns。
- 输出：
  - `WM = value(VT("/BL") cross(VT("/I0/Q") 0.5 1 "falling"))`，也就是 Q 翻过去时 BL 的电压。
- 写裕度定义成翻转时的 BL 电压。这个值**越高越好写**，必须大于 0（否则 BL 拉到 0 都写不进去）。
- 写入路径：BL 把 QX 拉低 → QB 变高 → 经 M5 让 QBX 变高 → Q 变低。和 6T 不同，BL 直接接在**反相器输入**上，写入时的对抗方是经 M4 从 Q 过来的电流。
- 6T 基准：同样的测试平台换成一个 `sram6t`（`fbc8t` 删掉 M4/M5，Q 直接接 QX，QB 直接接 QBX）。

---

## 通过标准 (pass criteria)

先跑标称 (nominal)（TT，27 °C，1.0 V）。如果标称结果比较接近边界，再做 200 点失配 MC，看 $\mu-3\sigma$。

| 项目 | 参考 |
|---|---|
| Hold SNM | 不低于 6T 的约 80%，且 $\mu-3\sigma>0$ |
| Read SNM | $\mu-3\sigma>0$；65 nm 6T 一般在 100–200 mV |
| Write margin | $\mu-3\sigma>0$ |

如果 hold/read SNM 掉得太多（高电平只有 $V_{DD}-V_{th}$ 造成的），办法是把 FBC 换成传输门 (transmission gate)（再加一个 PMOS，栅极接 CUT），代价是每个单元多 2 个管子。
