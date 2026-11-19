# Weight SRAM 阵列时序表（给 Hans / 08）

**条件**：schematic 级（未做 PEX），`weight_sram_array` 32×16 全阵列，每根 BL 外加 `cbl` = 8 fF。BL 自身器件电容约 12 fF（由 cbl 扫描拟合，是估算），所以 $C_{BL,tot}\approx20$ fF。数据用最坏组合：目标 cell 写 Q=0，其余 31 行存 Q=1。外围是理想的 stand-in：`ws_colio` 的预充管 3×1 µm PMOS，写下拉 1 µm NMOS，PUF 下拉 480n NMOS。仿真日期 2026-11-19。

## 1. 各 corner 原始结果

| 量 | REF<br>TT/27 °C/1.0 V | TT/27 °C<br>0.85 V | TT/85 °C<br>0.85 V | SS/27 °C<br>0.85 V | SS/85 °C<br>0.85 V | 最差 |
|---|---|---|---|---|---|---|
| `t_write`（WL 50% → Q 翻转 50%） | 19.1 ps | 23.3 ps | 23.8 ps | 31.3 ps | 32.0 ps | **32.0 ps** |
| `t_50mV` | 16.5 ps | 23.8 ps | 23.6 ps | 40.3 ps | 36.0 ps | **40.3 ps** |
| `t_100mV` | 28.6 ps | 43.6 ps | 42.9 ps | 80.3 ps | 68.7 ps | **80.3 ps** |
| `t_200mV` | 53.4 ps | 84.1 ps | 82.3 ps | 161.3 ps | 135.0 ps | **161.3 ps** |
| `t_pre_w`（写后预充到 VDD−10 mV） | 93.4 ps | 110.8 ps | 115.8 ps | 129.5 ps | 133.4 ps | **133.4 ps** |
| `t_pre_r`（读后预充） | 91.7 ps | 108.7 ps | 113.3 ps | 123.2 ps | 129.1 ps | **129.1 ps** |
| `t_pf_eval`（PFEV ↑ → QX+QBX < 1 mV） | 274.9 ps | 285.6 ps | 299.9 ps | 302.6 ps | 312.6 ps | **312.6 ps** |
| `QXpre` / `QBXpre`（预放电残余） | 43.8 / 27.9 µV | 37.2 / 22.5 µV | 244.6 / 130.7 µV | 7.7 / 6.6 µV | 49.4 / 36.1 µV | 245 µV |
| `dXhold`（重连前 QX−QBX） | 115.9 µV | 91.4 µV | 1.26 mV | 0.9 µV | 67.5 µV | 1.26 mV |
| `Qpuf` | 1 | 1 | 1 | 1 | 1 | 全部干净地落到 1 |
| 有效读电流 $I_{read}$（估算，见 §3） | 60 µA | 37 µA | 38 µA | **18 µA** | 22 µA | **18 µA** |
| 读电流峰值 `I_read_pk`（实测，M7 drain） | 63.7 µA | 42.4 µA | 43.1 µA | **27.4 µA** | 29.2 µA | **27.4 µA** |

## 2. 和 Hans 现有相位长度的对比（200 MHz，1 clk = 5 ns）

| 08 的相位 | Hans 现在的设定 | 阵列最差需要 | 余量 |
|---|---|---|---|
| 读：WL 打开到 SAE（sense 至少要 100 mV） | WL 3 clk（15 ns） | $t_{100\text{mV}}$ = 80 ps；200 mV 也只要 161 ps | 1 clk 也有约 60 倍余量 |
| 写：WL 宽度 | WRITE 30 ns 内 WL 至少 1 clk | 32 ps | 很大 |
| 预充（读后和写后） | 1 clk | 133 ps | 约 37 倍 |
| PF_EVAL（预放电） | 5 ns | 313 ps | 约 16 倍 |
| PF_HOLD | 5 ns | stage T 已经验证，1 或 2 clk 都可以；注册和使用要用同样长度 | — |

**结论**：在 schematic 级，所有阶段 1 个时钟都够，而且余量很大。最慢的点是 **SS/0.85 V/27 °C**，不是 85 °C。这是低电压下的温度反转 (temperature inversion)：0.85 V 离阈值电压近，温度升高使 $V_{th}$ 下降，这个效应超过了迁移率下降。

PEX 之后 BL 电容会变大。读和预充的时间大约与 $C_{BL,tot}$ 成正比，就算 PEX 后 $C_{BL}$ 变成现在的 3 倍，$t_{200\text{mV}}$ 也只到约 0.5 ns，结论不变。但 08 的 sense amp 失调 (offset) 和 SAE 时序要用 PEX 后的数重新核对。

## 3. 读电流怎么估的

TT/27 °C/1.0 V 下，用 cbl 扫描的斜率得到 $I_{read}\approx60\,\mu$A（`results_array_nominal.md`）。其他 corner 的 $C_{BL}$ 不变，所以按 50→200 mV 用的时间成比例换算：
$$I_{corner}\approx 60\,\mu\text{A}\times\frac{(t_{200}-t_{50})_{REF}}{(t_{200}-t_{50})_{corner}}$$
REF 的这个时间差是 36.9 ps，SS/0.85 V/27 °C 是 121 ps，换算出约 18 µA。这一行是估算，不是直接量的。之后直接量了 M7 drain 的电流峰值 `I_read_pk`：REF 63.7 µA，和斜率法的 60 µA 一致；SS/0.85 V/27 °C 是 27.4 µA。峰值出现在 WL 刚打开、BL 还在 VDD 的时候，所以比 50→200 mV 的平均值（18 µA）大，两者不矛盾。

## 4. PUF 相关的观察

- 所有 corner 的预放电残余都 ≤ 0.25 mV，`dXhold` ≤ 1.3 mV。stage B 里 dV 的 σ 是 73 mV，这两个数比它小 50 倍以上，不会影响 PUF 的均匀性。
- 0.85 V 下 `QXhold`/`QBXhold` 有几个负值，例如 SS/27 °C 是 −25.8 mV。推测原因：浮空的 QX/QBX 在 WL0、PFEV 下降时被电容耦合 (capacitive coupling) 拉到地以下，27 °C 时漏电太小，拉不回来。这一点没有专门验证。两侧一起被拉下（共模 (common mode)），差值 `dXhold` 仍然只有 µV 级，所以不影响结果。
- 数据残留 (data remanence)：标称条件下写 0 和写 1 的差别只有约 1 µV。是否需要 Write Reset，还要用 MC 来定。

## 5. 还没做

- PEX 后整张表重跑。

## 6. 写驱动宽度扫描（2026-11-19）

**设置**：`ws_colio` 的写下拉 NMOS 宽度 = `wwd`，WDL 和 WL0 同时在 4.2 ns 打开。写驱动要一边把约 20 fF 的 BL 从 VDD 放下来，一边和 cell 抢 QX，这比原来"BL 先放到 0、再开 WL"的情况坏。`t_write` 从 WL0 上升 50% 量到 Q 下降 50%；`t_BL10` 从 WDL 上升 50% 量到 BL 降到 10% VDD。

| `wwd` | 量 | REF 1.0 V | TT/27 °C 0.85 V | TT/85 °C 0.85 V | SS/27 °C 0.85 V | SS/85 °C 0.85 V | 最差 |
|---|---|---|---|---|---|---|---|
| 300n | `t_write` | 77.8 ps | 100.9 ps | 102.7 ps | 145.8 ps | 146.7 ps | **146.7 ps** |
| 300n | `t_BL10` | 93.1 ps | 115.4 ps | 120.9 ps | 147.7 ps | 154.4 ps | 154.4 ps |
| 600n | `t_write` | 50.4 ps | 65.3 ps | 67.0 ps | 89.7 ps | 91.4 ps | **91.4 ps** |
| 600n | `t_BL10` | 48.7 ps | 60.3 ps | 63.4 ps | 74.5 ps | 77.1 ps | 77.1 ps |
| 1u | `t_write` | 38.2 ps | 48.9 ps | 50.1 ps | 66.3 ps | 67.6 ps | **67.6 ps** |
| 1u | `t_BL10` | 31.3 ps | 38.6 ps | 39.9 ps | 47.6 ps | 48.6 ps | 48.6 ps |

- 所有宽度、所有 corner 都写进去了。最坏的 300n/SS/85 °C 也只要约 0.15 ns，比 1 个 clk（5 ns）小 30 倍以上。
- `t_BL10` 大致与 $1/w_{wd}$ 成正比（300n→600n 快 1.9 倍，600n→1u 快 1.6 倍），符合 $t\approx C_{BL}\Delta V/I_{drv}$，$I_{drv}\propto w_{wd}$。
- `VBL_flip` 在这个时序下随 `wwd` 变大而变小（例如 SS/27 °C：300n 88 mV，1u 21 mV）。原因是驱动越强，Q 翻转的那一刻 BL 已经被拉得越低，所以它不是写裕度 (write margin)。写裕度仍然以单 cell stage F 为准（SS 最差 390.8 mV）。
- **给 Hans 的建议**：写驱动的 NMOS 下拉 ≥ 300n 就满足时序。考虑到 PEX 后 BL 电容可能变成 2–3 倍，建议用 600n 左右，留出余量。如果 Hans 的 CMOS 推挽写驱动用的是别的尺寸，按 $t\propto C_{BL}/w$ 换算即可。
- 其余输出（读时间、预充、PUF）和 §1 一致，没有受这次修改影响。

## 7. 负载电容（L1，给 08 设计驱动器）

用 $C=\left|\int i\,dt\right|/V_{DD}$，对驱动源在一个边沿里送出的电荷积分。不同 `wwd` 下结果相同（差 < 0.5%），下表取 `wwd` = 1u：

| 负载 | REF 1.0 V | TT/27 °C 0.85 V | TT/85 °C 0.85 V | SS/27 °C 0.85 V | SS/85 °C 0.85 V | 给 08 用 |
|---|---|---|---|---|---|---|
| `C_WL0`（一行 16 cell，32 个 120n 访问管栅极） | 3.19 fF | 3.05 fF | 3.09 fF | 2.35 fF | 2.48 fF | **3.2 fF** |
| `C_CUTB0`（一行 16 cell，32 个 400n FBC 管栅极） | 8.10 fF | 7.88 fF | 8.00 fF | 7.34 fF | 7.47 fF | **8.1 fF** |
| BL（每列 32 cell，器件部分） | 约 12 fF（cbl 扫描拟合，估算） | | | | | **约 12 fF + 导线** |

- 这些只是器件（栅极、结）电容，**不含导线**。一行 16 个 cell 的 WL/CUTB 走线和一列 32 个 cell 的 BL 走线，要等版图做完、用 PEX 补上。
- 比之前的粗估小：WL0 粗估 4–6 fF，CUTB0 粗估 15–20 fF，实测分别约 3.2 和 8.1 fF。按栅面积核对：$32\times0.4\,\mu\text{m}\times0.06\,\mu\text{m}\approx0.77\,\mu\text{m}^2$，乘以约 $10\,\text{fF}/\mu\text{m}^2$ 约为 8 fF，与实测一致。粗估偏大。
- CUTB0 约是 WL0 的 2.5 倍，比例与 FBC 管和访问管的宽度比（400n/120n ≈ 3.3）同量级。
- 这样的负载很小，08 的每行驱动器用最小尺寸反相器（或 2–4 倍）就能在几十 ps 内翻转。按行分 CUTB 之后，每根线只有约 8 fF；如果还是全局 CUTB，会是 $32\times8.1\approx260$ fF。

## 8. MC 结果（2026-11-19，详见 `results_mc_remanence.md`）

SS/0.85 V/27 °C，失配 50 点：$t_{100\text{mV}}$ 最大 123 ps，$t_{200\text{mV}}$ 最大 257 ps，`t_pf_eval` 最大 308 ps，`t_pre_w` 最大 138 ps。写 0 和写 1 后的 PUF 位 50/50 相同，**不需要 Write Reset**。
