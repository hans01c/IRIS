# Stage F 结果：一般模式读写裕度 (normal-mode read/write margin)（2026-11-01）

设置：TT，27 °C，VDD = 1.0 V，CUTB = VDD（反馈接通）。
- SNM：`fbc8t_open` / `sram6t_open` 在反相器栅极 (gate) 处断环，DC 扫描 `vin`。Hold：WL = 0；Read：WL = 1，BL = BLB = VDD。
- 最大正方形 (largest square) 用 Seevinck 45° 旋转法计算，脚本 `analyze_stage_F.py`。
- 写裕度 (write margin, WM)：`fbc8t_wm_tb`，先存 Q = 1，BL 用 10 ns 斜坡从 VDD 降到 0，记 Q 翻转时的 BL 电压（越高越好写）。

固定尺寸：PU 120n，PD 300n，L 60n。扫描 FBC 管宽度 `wfbc`（M4/M5）和访问管 (access transistor) 宽度 `wpg`（M6/M7）。

## 1. 结果

| `wfbc` | `wpg` | Hold SNM | Read SNM | 读时低电平 | WM |
|---|---|---|---|---|---|
| 200n | 150n（原尺寸） | 331.3 mV | 118.6 mV | 224 mV | 484 mV |
| 200n | 120n | 332.1 mV | 139.5 mV | 199 mV | 465 mV |
| 300n | 150n | 332.0 mV | 133.6 mV | 196 mV | 475 mV |
| 300n | 120n | 332.6 mV | 153.9 mV | 172 mV | 454 mV |
| 400n | 150n | 332.5 mV | 141.9 mV | 179 mV | 467 mV |
| **400n** | **120n** | **333.1 mV** | **161.9 mV** | **156 mV** | **446 mV** |
| 6T 基准 (baseline)，PG 150n | — | 336.4 mV | 161.8 mV | 122 mV | 360.9 mV |
| 6T，PG 120n（仅 WM） | — | — | — | — | 342.0 mV |

## 2. 解读

- **Hold SNM 基本不受尺寸影响**（331–333 mV），比 6T 只低约 1%。NMOS FBC 管传高电平会掉阈值 (threshold drop)，高电平约 0.90–0.91 V，但这个损失落在蝴蝶曲线 (butterfly curve) 的角上，几乎不影响最大正方形。
- **Read SNM 是这个单元的短板。** BL 经访问管直接接到反相器输入 QX，而 QX 要经过 FBC 管和下拉管两个串联管子才能接地。读的时候 QX 的低电平被抬高（原尺寸时 224 mV，6T 是 122 mV），而且这个扰动 (read disturb) 正好加在反相器输入上。
- **访问管改窄比加宽 FBC 管更有效。** `wpg` 150n → 120n，read SNM 多约 20 mV；`wfbc` 加宽 100n 只多 8–15 mV，而且收益递减。例如 200n/120n（139.5 mV）就和 400n/150n（141.9 mV）差不多，晶体管总宽度却小得多。
- **写裕度 (write margin) 一直很充裕**（446–484 mV）。BL 直接驱动反相器输入，写入很容易，所以可以拿写裕度换读裕度。

## 3. 建议尺寸

**`wfbc` = 400n，`wpg` = 120n**：read SNM 161.9 mV，和 6T 持平；hold 333 mV（−1%）；WM 446 mV，比标准 6T（361 mV）还高 24%。也就是说，调完尺寸后这个单元在一般模式下的读写裕度都不比 6T 差。

备选 **300n / 120n**：read SNM 153.9 mV（比 6T 低 5%），晶体管总宽度少 200n（约 −5%）。如果版图面积很紧，可以选这个。

120n 已经接近这个工艺的最小宽度，访问管不再往下调。

## 4. 待做

1. ~~用选定尺寸重跑 B~~（已做，11-02，见 `results_stage_B_resize.md`）（`fbc8t_tb`，1000 点，seed 12345，只开失配 (mismatch)），确认均匀性 $U$ 和稳定时间 $t_{res}$。访问管变窄后，评估 (evaluation) 时经 BL 的预放电 (pre-discharge) 会变慢，要确认 WL 关闭（2.2 ns）前 QX/QBX 已经放到接近 0。
2. 可选：选定尺寸后做 read SNM 的失配 MC，看 $\mu-3\sigma$（没做）；~~做 ss/ff 工艺角~~（已做，11-17，见 `results_stage_P.md`）。

数据：`stageF_wfbc_wpg_snm_all.csv`（SNM，全部组合），`stageF_wfbc_wpg_wm.csv`（WM）。
