# fbc8t 单 cell 版图、DRC/LVS 和 PEX（2026-11-24）

单 cell `fbc8t`（FBC 400n、访问管 120n、PD 300n、PU 120n，L 60n）的版图。目标是：DRC/LVS 通过，能直接拼接 (abutment) 成 32×16 阵列，并把列间距 (column pitch) 和 PEX 后的寄生电容交给 08（Hans）。

## 1. 结果一览

| 项目 | 结果 |
|---|---|
| cell 尺寸 | $W\times H=3.325\times2.68\,\mu\text{m}$，面积 $8.91\,\mu\text{m}^2$ |
| 列间距 / 行间距 | 3.325 µm / 2.68 µm |
| 32×16 阵列（只算 cell） | $53.2\times85.8\,\mu\text{m}\approx4560\,\mu\text{m}^2=0.0046\,\text{mm}^2$，约占 core（0.0959 mm²）的 4.8% |
| 单 cell DRC | clean |
| 单 cell LVS | clean（6 个 pin：BL、BLB、WL、CUTB、VDD、VSS） |
| 2×2 拼接 DRC | clean（Delta X = 3.325，Delta Y = 2.68，直接平移） |
| PEX | Calibre xRC，Transistor Level，R + C + CC，CALIBREVIEW；0 error，0 warning；523 个电容、161 个电阻 |

## 2. 版图结构

- **薄 cell (thin cell)**：OD 竖着走，poly 横着走。左 NMOS 条（M7、M4、M0）| 中间 PMOS（M1、M2，一块 N-well）| 右 NMOS 条（M6、M5、M3）。
- **右半边 = 左半边旋转 180°**（point symmetry，先 horizontal flip 再 vertical flip），不用左右镜像。这样 QX、QBX 两条交叉耦合 (cross-couple) 线一上一下，不会交叉，两侧的几何相同。
- **金属分层**
  - M2 竖线：BL、BLB、VDD（VDD 在中间）。都画到上下边界，靠拼接连通。
  - M3 横线：WL、CUTB，以及上下边界上的两条 VSS rail。都画到左右边界，按行共用。
  - WL：两个 WL 栅分别在左上（M7）和右下（M6），中间隔着 CUTB。所以 WL 用一条 M3 横线，加上右侧一段 **M2 竖线**下到 M6，这样 CUTB 的 M3 可以从上面跨过去。
  - M4 竖线：一条 VSS strap，用 VIA3 连接上下两条 M3 VSS rail。拼成阵列后，它和各行的 M3 rail 组成一张 VSS 网格 (mesh)。
- **衬底接触**：M0 侧和 M1 侧各有一个 body tie。VSS 的 via stack 放在左下角和右上角，并从边界往内缩，避免拼接时角对角相碰。

![fbc8t 单 cell 版图（11-24 中间版本）](fig/fbc8t_layout_1124.png)

*图 1：11-24 的中间版本（M4 strap 已加，VSS rail 已移到上下边界）。最终版本在 2×2 检查后又把左下、右上两个 VSS stack 和 VIA3 往 cell 内部挪了至少 0.05 µm，M4 拉到上下边界，NP 补到边界。*

![2×2 拼接检查](fig/fbc8t_2x2_1124.png)

*图 2：2×2 拼接（修正之前的版本）。*

## 3. 2×2 拼接时遇到的问题和修法

| 报错 | 原因 | 修法 |
|---|---|---|
| VIA3.S.1（≥ 0.10） | 上下两行的 VIA3 隔着接缝紧挨着 | VIA3 往内挪 ≥ 0.05 µm |
| M1.W.1 / M1.S.1 / M2.S.1 | 四个 cell 交汇处，两个 VSS stack 角对角相碰（`SINGULAR`） | VSS stack 在 x、y 方向都离边界 ≥ 0.05 µm |
| M4.S.1（≥ 0.10） | M4 上下各差 0.04–0.05 µm 没到边界，两行之间留了 0.09 µm 的缝 | M4 画到 y = 0 和 2.68 |
| NP.S.1（≥ 0.18） | 下方一块 NP 被误删，留下窄缝 | 补回 NP，并画到边界 |
| 拼接后有缝 | 量尺寸用的 ruler 以 marker 的形式存在 cell 里，把 bBox 撑大了 0.125/0.115 µm | `Shift+K` 清除 ruler 后保存；阵列用 Delta 而不是 bBox 对齐 |

规则：同一个 net、要靠拼接连通的线，要正好画到边界；其他图形离边界至少留 $\tfrac12 S_{min}$。

## 4. PEX 寄生（每个 cell 范围内，只含导线）

器件本身的栅电容、结电容在器件模型里（PEX 会按版图更新 `ad/as/pd/ps`），不在下表中。

| net | $C_{gnd}$ (fF) | $C_{tot}$ (fF，含耦合) | $\sum R$ (Ω) |
|---|---|---|---|
| BL | 0.040 | 0.307 | 49 |
| BLB | 0.040 | 0.308 | 49 |
| WL | 0.197 | 0.576 | 170 |
| CUTB | 0.129 | 0.614 | 232 |
| QX | 0.128 | 0.376 | 388 |
| QBX | 0.132 | 0.365 | 388 |
| Q | 0.040 | 0.278 | 97 |
| QB | 0.034 | 0.286 | 97 |
| VDD | 0.087 | 0.300 | 212 |
| VSS | 0.439 | 0.665 | 165 |

$\sum R$ 是 net 上所有电阻值之和，不是两点之间的电阻，只能做相对比较。

### 4.1 推到整列和整行（估算）

- **BL**：每列导线约 $32\times0.307\approx9.8$ fF。阵列 tb 里用的是 `cbl` = 8 fF，所以
$$C_{BL,tot}\approx12+9.8\approx22\,\text{fF}$$
  比原来的 20 fF 大约多 10%。读和预充时间大约与 $C_{BL}$ 成正比，所以 SS/0.85 V/27 °C 的 $t_{100\text{mV}}$ 约从 80 ps 变成 88 ps，MC 最坏约从 123 ps 变成 135 ps，仍然远小于 1 个 clk（5 ns）。
- **WL**（每行）：$16\times0.576\approx9.2$ fF 导线，加 3.2 fF 器件，约 12 fF。
- **CUTB**（每行）：$16\times0.614\approx9.8$ fF 导线，加 8.1 fF 器件，约 18 fF。
- 以上都是用单 cell PEX 乘出来的，没有算相邻 cell 之间的耦合，所以只是估算。

### 4.2 PUF 对称性

Stage C（`../puf/results_stage_C.md`）给出的容差是：内部节点两侧电容差 $\Delta C\lesssim0.05$ fF 时，均匀性 $U$ 在 45%–55%。PEX 的结果是：

| 节点对 | $C_{tot}$ 差 | 相对容差 |
|---|---|---|
| Q / QB | 0.008 fF | 约 0.15 × |
| QX / QBX | 0.010 fF | 约 0.2 × |

两者都远小于 0.05 fF。按 stage C 每 0.05 fF 使 $U$ 偏移约 3.5% 的斜率，预计偏移不到 1%。但 $C_{tot}$ 里包含对其他 net 的耦合电容，这些 net 在 PUF 评估时也在动，所以仍然要用 calibre view 重跑一次 stage B 来确认。

## 5. 下一步

1. 单 cell stage B 用 calibre view 重跑：看 $U$ 和 $\Delta V$ 的 σ。
2. 阵列 tb：只把目标 cell `I0<0>` 在 Hierarchy Editor 里绑定 calibre view，`cbl` 改成 $31\times0.307\approx9.5$ fF，重跑 REF 和 SS/0.85 V/27 °C。
3. 拼 32×16 阵列版图，和 Hans 的外围电路对齐列间距。
