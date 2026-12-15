# 32×16 阵列 PEX 结果（2026-12-08）

Calibre xRC，R + C + CC，`weight_sram_array` 整个阵列（512 个 `fbc8t`，版图 53.2 × 86.36 µm，含上下两条 M3 VDD）。2146 个 net，约 25.6 万个耦合电容。下表只含导线寄生；器件的栅电容和结电容在器件模型里。
数据：`weight_sram_array_pex_rve_netinfo_1208.txt`。

## 1. 每条线的电容

| net | $C_{tot}$ (fF) | 其中对地 (fF) | $\sum R$ (Ω) | 单 cell × 数量的估算 |
|---|---|---|---|---|
| BL<1:15> | 10.21 | 0.98 | 1654 | $32\times0.307=9.8$ |
| BLB<0:14> | 10.23 | 1.00 | 1653 | $32\times0.312=10.0$ |
| BL<0>（最左列） | 9.71 | 1.20 | 1654 | |
| BLB<15>（最右列） | 9.86 | 1.21 | 1653 | |
| WL<i> | 10.4–11.0 | 2.6 | 2737 | $16\times0.640=10.2$ |
| CUTB<i> | 9.4–10.3 | 2.0 | 3721 | $16\times0.627=10.0$ |

- 估算和 PEX 差不到 5%。边缘列少一个邻居，只小约 0.4 fF。
- 加上器件电容：$C_{BL,tot}\approx12+10.2\approx22$ fF，和 11-19 时序表里假设的 20 fF 只差约 10%。WL 每行约 $3.2+10.8\approx14$ fF，CUTB 每行约 $8.1+10.3\approx18$ fF。
- $\sum R$ 是 net 上所有电阻之和，是上限。BL 的 Elmore 延迟上限约 $\tfrac12\times1.65\,\text{k}\Omega\times10\,\text{fF}\approx8$ ps。

## 2. BL 的电容都去哪了（BL<7>）

| 对象 | fF |
|---|---|
| VSS | 3.50 |
| 所有 cell 的 QX（访问管 drain 那一侧的节点） | 1.22 |
| 所有 cell 的 Q | 0.74 |
| VDD | 0.91 |
| 对地 | 0.98 |
| 其他（QBX、WL 等） | 其余 |

## 3. 串扰 (crosstalk)

| 耦合 | aF |
|---|---|
| 同一列 BL<j>–BLB<j> | 0（中间隔着 VDD 的 M2） |
| 相邻列 BLB<j>–BL<j+1> | 60.2 |
| 相邻行 WL<i>–WL<i+1> | 4.9 |
| 同一行 WL<i>–CUTB<i> | 约 2700 |

- BL 之间的串扰只占 $C_{BL}$ 的 $60/22000\approx0.3\%$。邻列 BL 全摆 1 V 时，对本列的耦合噪声约 $1\,\text{V}\times0.06/22\approx2.7$ mV，远小于 sense 用的 100 mV。**不需要告诉 Hans 加屏蔽。**
- 同一行的 WL 和 CUTB 之间有 2.7 fF 的耦合（两条 M3 平行走过 16 个 cell）。PUF 时 CUTB 翻转，会通过它在 WL 上耦合出 $\Delta V\approx1\,\text{V}\times2.7/14\approx0.2$ V 的毛刺，如果 WL 驱动器很弱就可能短暂打开访问管。Hans 的 WL 驱动器在 PUF 期间要稳稳地把 WL 拉在 0（正常的反相器驱动就够，这是提醒，不是问题）。

## 4. 下一步（12-09 已完成，结果见 `results_array_pex_timing_power.md`）

阵列时序 tb：config view 把 `weight_sram_array` 绑到 calibre，`cbl` 设 0，跑 REF 和 0.85 V × {TT, SS} × {27, 85 °C}，同时量能量和漏电（`array_pex_timing_power_setup.md`）。预期时间约为 schematic 结果的 1.1 倍。

## 5. 12-09 更新：BL/BLB M2 延伸到下边界后重新 PEX

数据：`weight_sram_array_pex_rve_netinfo_1209.txt`。和 12-08 相比：

| 量 | 12-08 | 12-09 |
|---|---|---|
| BL/BLB 中间列 $C_{tot}$ | 10.21 / 10.23 fF | 10.26 / 10.27 fF |
| 边缘列 BL<0> / BLB<15> | 9.71 / 9.86 fF | 9.74 / 9.90 fF |
| 同列 BL–BLB 耦合 | 0 aF | 0.8 aF |
| 相邻列 BLB<j>–BL<j+1> | 60.2 aF | 67.5 aF |
| WL、CUTB | — | 不变 |

M2 加长只给每条 BL 加了约 0.05 fF，耦合仍然可以忽略。12-08 的 PEX 时序结果不需要重跑。
