# Weight SRAM macro 生成、PEX 与全芯片合并流程

整理日期：2026-12-10。来源：Ana 在 ana 分支推送的 `scripts/full_chip_flow/`（commit `63c0af2`，含 `README.md` 和 `WORKFLOW.md`），以及本 thread 里的讨论。

---

## 0. 背景与目标

**Alex 预期的流程：**

1. 把 weight SRAM array 和 periphery 合并成一个 macro（`ws_macro`），然后跑 PEX，确认不影响 PUF 的均匀性 (uniformity)。
2. 再和 Ana 那边的其余部分（DOMEM、DAMEM、digital core、padframe）合并，跑 DRC、LVS 和 PEX。

**为什么要在自己的环境里重做 `ws_macro`：**
- Ana 的 `ws_macro` 是用 12/09 晚上的 array 生成的，之后 array 又改过。
- 她那一版还没有做 PEX。

**现在 repo 里有两套 periphery，组里需要定用哪一套：**

| | Hans | Ana |
|---|---|---|
| 库 (library) | `final_project_lib` | `AL_periph` |
| 7 个 periphery cell | 已画好，单 cell DRC/LVS clean | 已画好，按 Hans README 的电路和 sizing 重画，DRC/LVS clean |
| WS macro builder | 只有 plan（`macro_plans.py`），还没有 SKILL builder | 有：`build_ws.py`，`ws_macro` DRC/LVS clean |

本文按 **Ana 的 builder 加上她的 periphery（复制到你自己的库）** 来写，因为这是现在唯一能直接跑通的路径。如果组里改用 Hans 的 cell，要改 `mdPerLib`、`mbLib`，以及 `build_ws.py` 里写死的 cell 偏移量。

---

## 1. Ana 的 8 步流程概览

> **Alex 的 Virtuoso 目录是小写的 `~/crn65gp`**（Linux 区分大小写）。下文凡是写 `~/CRN65GP` 的地方，在 Alex 的环境里都替换成 `~/crn65gp`。`mac_dump_ws.il` 已经改成写入 `~/crn65gp/mac_dump.txt`。

在 UG 上的工作目录（Ana 的环境）：Virtuoso 在 `~/CRN65GP`，SKILL 文件放 `~/CRN65GP/skill`；digital flow 在 `~/ci_work/dtop_flow`；大的仿真放 `/tmp/$USER`。

| 步骤 | 文件夹 | 做什么 | 工具 | 她的结果 |
|---|---|---|---|---|
| 1 | `1_periphery_cells` | 用 SKILL 画 7 个 periphery cell（`paBuildAll()`） | Virtuoso | 全部 DRC clean、LVS correct |
| 2 | `2_macros` | 生成 `ws_macro`、`dm_macro`、`da_macro` 和 LEF | Virtuoso + Python | 三个都 DRC clean、LVS correct |
| 3 | `3_macro_timing` | 给 macro 做 `.lib`（OCEAN 跑 3 个 corner） | Spectre + Python | WC/TC/BC lib |
| 4 | `4_synthesis` | 综合 `cim_chip_core`（macro 当 black box）+ 仿真 | DC, ModelSim | RTL sim 和 gate sim 都 PASS |
| 5 | `5_apr` | Innovus 布局布线 | Innovus | setup +0.024 ns，hold +0.002 ns；core DRC clean、LVS correct |
| 6 | `6_padframe` | 加 pad ring，全芯片 DRC/LVS | Virtuoso + Calibre | LVS correct；DRC 只剩两类按课程豁免 (waive) 的错误 |
| 7 | `7_ppa` | 功耗 (power)、面积 (area)、时序 (timing) | PrimePower, Spectre | — |
| 8 | `8_mnist_tamper` | MNIST 跑通 + 篡改测试 (tamper test) | Python, ModelSim | 100 张图中 99 张正确；tamper 测试 PASS |

**`ws_macro` 的组成：**
- 尺寸约 87.8 × 123.0 µm，102 个 port。
- 内容：array，加上 32 个 `wl_buffer`、32 个 `cutb_driver`，以及每列一个的 precharge、PUF pull-down、write driver、sense amp，外加 PRE、PEVAL、WE、SAE 四个 driver。
- 在 core 里的放置：R180，位于左下角。

**design rule 的数字不在 repo 里**（TSMC NDA）。每个 `*_template` 都要复制成本地文件，再自己填：
- `1_periphery_cells/pa_rules_template.il` → `pa_rules_local.il`
- `2_macros/mb/tech_local_template.py` → `tech_local.py`
- `6_padframe/tech_local_template.py` → `tech_local.py`

---

## 2. 第 2 步的原理：Cadence 和 Python 之间怎么传数据

整个循环都在 UG 上完成，用文本文件传数据，不需要把 layout 信息交给 Claude。

```
Virtuoso (CIW)                         终端 (python3)
--------------                         --------------
mac_dump.il -> macDump()   只读  ->   mac_dump.txt
                                         |
                                         v
                                       mb/gen.py（或 gen_ws.py）
                                       - placement + routing（M1 rail, M2 spine, M4 jog, M5 bitline, M6 control）
                                       - 在内存模型里检查：short, spacing, wide-metal spacing, min area,
                                         via spacing, small jog, open net
                                       - 全部干净才写出
                                         |
                                         v
mac_build(_ws).il <-------------------- out/mac_build(_ws).il
load -> wsBuild()：用同一份 instance list 画出 layout + schematic + symbol
                                       mb/gen_lef.py -> out/mac_v8.lef（给 APR 用）
```

- `mac_dump.txt` 里有：array 的 outline，outline 2 µm 以内的 shape 和 pin，periphery cell 的 pin 和 shape，via 尺寸，以及 techfile 里的 `RULE` 行（M1–M7 的 minWidth、minSpacing、minArea）。
- WS array 是 mosaic，它的 layout 里只有电源 pin。所以 BL/BLB/WL/CUTB 的位置是按 fbc8t 的几何推算的，运行时再用 fbc8t 的 terminal 核对：
  - BL：左边的 M2 线（x 0.60–0.70）
  - BLB：右边的 M2 线（x 2.575–2.675）
  - WL：上面的 M3 线（y 2.05–2.15）
  - CUTB：中间的 M3 线（y 1.335–1.435）
- **`build_ws.py` 在 array 上方不画任何东西**，只有两处碰到 array：BL/BLB 的 M2 从下边缘 y=0 往下引出；WL/CUTB 的 M3 从左边缘往左延长 0.6 µm。所以对 QX/QBX 内部 coupling 的影响只可能出现在边缘的 cell（row 0、col 0）。

---

## 3. 在 Alex 自己的环境里生成 `ws_macro`（WS-only 版）

原版 `gen.py` 和 `macBuildAll()` 会一次生成三个 macro，你这边没有 DOMEM/DAMEM 的库会报错。所以用只生成 WS 的版本，文件在 project files 的 `layout_merge/ws_only/`：
- `mac_dump_ws.il`：和原版 `mac_dump.il` 只差 `mdCores`，只保留 `ws`。
- `gen_ws.py`：只建 `ws_macro`，写出 `out/mac_build_ws.il`，并在里面加了 `wsBuild()`。

### 3.1 库设置（只做一次）

**不要让 `AL_periph` 指向 Ana 的目录。** 脚本会写入 `AL_periph`：`mac_dump` 会建 `mac_probe`，build 会写 `ws_macro`。指向她的目录的话，要么没有权限报错，要么覆盖掉她的文件。所以要先复制一份到自己目录。

UG 默认的 shell 是 **tcsh**：不能用 `2>/dev/null`，要用 `|&` 或者 `sh -c '...'`。

```csh
cd ~/CRN65GP
cp -r <Ana 的 CRN65GP 目录>/AL_periph ./AL_periph
cp cds.lib cds.lib.bak_1210b
sed -i '/^DEFINE AL_periph /d' cds.lib          # 删掉所有旧的 AL_periph DEFINE
echo "DEFINE AL_periph ./AL_periph" >> cds.lib   # 相对路径按 cds.lib 所在目录解析
grep AL_periph cds.lib                            # 应该只剩一行
```

然后重启 Virtuoso，在 Library Manager 里确认能打开 `AL_periph/wl_buffer` 的 layout。

注意 `cds.lib` 里同一个库名只能 DEFINE 一次。`SJ_1388_final_project` 必须继续指向你自己的库。

### 3.2 准备脚本和 `tech_local.py`

1. 把 ana 分支的 `scripts/full_chip_flow/2_macros/` 整个文件夹拷到 UG，比如 `~/ws_flow/2_macros/`。
2. 把 `gen_ws.py` 放进 `2_macros/mb/`，把 `mac_dump_ws.il` 放进 `~/CRN65GP/skill/`。
3. **（12/10 更新）Ana 已经把填好的文件放在 `<Ana 的 CRN65GP 目录>/iris_flow_local/`**，直接复制即可：
   `cp <Ana 的 CRN65GP 目录>/iris_flow_local/macros_tech_local.py 2_macros/mb/tech_local.py`
   （padframe 用的 `padframe_tech_local.py` 和第 1 步用的 `pa_rules_local.il` 只有重跑那两步时才需要。）
   如果需要自己填，就执行 `cp mb/tech_local_template.py mb/tech_local.py`，再按下表填写：

| 变量 | 含义 | 从哪里来 |
|---|---|---|
| `MINW[M1–M6]` | 最小线宽 | `mac_dump.txt` 的 `RULE` 行（先跑 3.3 的第 1 步）或 DRM |
| `SPACE[M1–M6]` | 同层最小间距 | `RULE` 行或 DRM |
| `SPACE[NW, PP, NP, OD, PO]` | well、implant、OD、poly 的间距 | DRM |
| `AREA[M1–M6]` | 最小面积 (µm²) | `RULE` 行或 DRM |
| `VIA_CUT` | via cut 尺寸 | DRM，可对照 `VIA` 行的 bBox |
| `CUT` | `VIA_CUT` 的一半 | 由上一行算出 |
| `ENC` | via pad 四边的 enclosure | DRM，可对照 `VIA ... enc04` 行 |
| `VIA_SP` | via cut 之间的间距 | DRM |
| `WIDE_W`, `WIDE_RUN`, `WIDE_S` | wide-metal 规则：线宽超过 W、平行长度超过 RUN 时，间距至少为 S | DRM |
| `JOG_MIN` | via pad 的端部要么和线端齐平，要么至少离开这个距离（对应 G.4 类 small-jog 规则） | DRM |

填写原则：
- spacing、area、jog 这类检查用的值，拿不准时填大一点（更保守）。填大了只会多报 check error，不会画出违规的 layout。
- `CUT`、`ENC`、`VIA_CUT` 直接决定画出来的 pad 尺寸，**必须准确**。
- 这个文件已经在 `.gitignore` 里，不要 commit，也不要外传。

### 3.3 运行

1. **Dump（CIW，只读）**
   ```
   load(simplifyFilename("~/CRN65GP/skill/mac_dump_ws.il"))
   macDump()
   ```
   正常的输出是 `cores 1 of 3, periphery cells 7 of 7`。“1 of 3” 是预期结果，不是错误。**不要**运行 `macDumpWin()`，那是给 DAMEM 用的。
2. **生成（终端）**
   ```csh
   cp ~/CRN65GP/mac_dump.txt ~/ws_flow/2_macros/data/
   cd ~/ws_flow/2_macros/mb
   python3 gen_ws.py
   ```
   有任何 check error 都会停下，不会写出文件。通过后生成 `../out/mac_build_ws.il`。
3. **画 layout 和 schematic（CIW）**
   ```
   load("~/ws_flow/2_macros/out/mac_build_ws.il")
   wsBuild()
   ```
   它会先打印 fbc8t 的 pin 位置。如果 WL 或 CUTB 不在预期的位置，会报错停下；如果 BL 和 BLB 左右反了，会自动交换 schematic 里的名字。然后生成 `AL_periph/ws_macro` 的 layout、schematic 和 symbol。
4. **用 Calibre 对 `AL_periph/ws_macro` 跑 DRC 和 LVS。**
   - 把报告分享给别人之前，先用 Hans 的 `scripts/mem_arrays/drc_summary.py` 和 `lvs_summary.py` 缩短，去掉 deck 原文。
   - Calibre 默认不区分大小写，要留意只有大小写不同的 net 名（Hans 和 Ana 都踩过这个坑）。
5. （做 APR 时才需要）`python3 gen_lef.py` 会出 LEF，见第 5 节关于 M7 OBS 的说明。

### 3.4 常见报错

| 现象 | 可能原因 | 处理 |
|---|---|---|
| `gen_ws.py` 报 short、spacing 或 jog | array 边缘的 shape 改过；或者 `tech_local.py` 的值不对 | 看报错的坐标是在 array 边缘还是在 periphery 里 |
| `wsBuild()` 提示 WL/CUTB 位置不对 | fbc8t 的 M3 线移动过（比如昨晚的修改） | 改 `build_ws.py` 里的 2.10、1.385 和 0.65、2.625，或者把 cell 改回去 |
| `cannot write ... (open in a window?)` | `ws_macro` 正在某个窗口里打开 | 关掉窗口后重新运行 |
| Library Manager 里看不到 `AL_periph` | `cds.lib` 没改对，或者没有重启 | 运行 `grep AL_periph cds.lib`，然后重启 Virtuoso |

---

## 4. `ws_macro` PEX：确认不影响 PUF 均匀性

**判断方法：** 不需要对 512 个 cell 做 MC。只需要用 macro PEX 的 calibre view 跑一次 nominal 的 PUF_EVAL 序列（TT/27 °C/1.0 V 和 SS 各一次），比较每个位置在 PF_HOLD 结束时的差分电压

$$\Delta V = V_{QX}-V_{QBX}$$

和单 cell PEX 的 nominal 值，得到**系统性偏移** $\delta$。偏移对均匀性的影响可以这样估算：

$$\Delta U \approx \phi(0)\,\frac{\delta}{\sigma}=0.399\,\frac{\delta}{\sigma},\qquad \sigma\approx 45.7\ \text{mV（post-PEX stage B）}$$

- 例子：$\delta = 2$ mV 时，$\Delta U\approx 1.7\%$。
- 只有 $|\delta|$ 达到几 mV 的位置，才需要像 stage B 那样单独跑 1000 点 MC（LDS，seed 12345）来确认。

**要重点检查的项目：**

| 项目 | 原因 | 判据 |
|---|---|---|
| row 0、col 0 以及四个角的 $\delta$ | 只有边缘的 cell 靠近新加的 metal | 和单 cell PEX 的差值 ≪ σ |
| 远端 CUTB 的边沿 | 现在由真实的 `cutb_driver` 驱动，负载约 20 fF/row | 落在 PF 各 phase（5 ns）以内 |
| PF_JOIN 时 WL 上的 glitch | WL–CUTB 耦合约 2.7 fF/row，`wl_buffer` 必须把 WL 保持在 0 | glitch 远小于 access transistor 的 Vth |
| SS 下 BL/BLB 在 PF_EVAL 内是否拉到 0 | 真实的 `puf_pulldown` 加上更长的 BL（经 M5 连到下方的 periphery） | PF_EVAL 结束前 < 1 mV |
| BL 和 BLB 的电容差 | BLB 比 BL 多几段 M4 横向 jog | 记录下来；对 read offset 有影响，对 PUF 影响很小（PF_EVAL 时两条线都被拉到 0） |

存储注意：Project Directory 放 `/tmp/<user>_sim`；MC 不要勾 Save Waveforms；跑完马上导出 CSV。

---

## 5. 和 Ana 的其余部分合并

1. 用新的 `ws_macro` 重新出 LEF（`gen_lef.py`）。**建议在 array 区域加一层 M7 OBS。** 现在的 `ws_macro` 只 block 了 M1–M6（`gen_lef.py` 里是 `(ws, 'ws_macro', M16, None)`），而 `da_macro` 还多 block 了 M7。core APR 的布线最高到 M7，所以 Innovus 可能在你的 array 上方走 digital 信号线。PF_HOLD 期间 QX/QBX 是浮空的，最好不留这个耦合风险。
2. 第 3 步：用新的 `ws_macro` 重新做 `.lib`（如果 pin 位置没变，时序变化应该很小）。
3. 第 5 步：重跑 APR。`ws_macro` 以 R180 放在左下角 (10.0, 11.6)；它的 VDD/VSS 由 VDD_CIM 的 M7 stripe 接到 macro 的 M6 strap。
4. 第 6 步：加 padframe，然后跑全芯片 DRC 和 LVS。
5. **全芯片 PEX：** transistor-level 的全芯片 PEX（约 79k instance）不现实。常规做法是 digital 部分用 Innovus 的 SPEF（Ana 已经在用），macro 部分用各自的 calibre view。

---

## 6. 待确认事项

- [x] 组里定下用 Hans 的还是 Ana 的 periphery → Ana 的（12-14）
- [x] Ana 的 `cds.lib` 里 `SJ_1388_final_project` 指向的是 Alex 的原库还是一份副本 → 不再相关：Alex 用自己的 `AL_periph` 拷贝和当前阵列重建了 `ws_macro`（12-10），交给 Ana 的是这一版（12-14）
- [x] 昨晚的修改有没有改到 fbc8t 的 BL/BLB/WL/CUTB 线的位置 → `wsBuild()` 检查通过，DRC/LVS clean（12-10）
- [x] `ws_macro` LEF 加 M7 OBS → 已做（12-14）
- [x] `ws_macro` PEX 的 $\delta$ 表和三项波形检查 → 已做（12-10，`results_ws_macro_pex.md`）

---

## 7. `ws_macro` PEX testbench：和 `ws_array_tb` 的区别（12/10）

**periphery 的极性**（来自 Ana 的 `1_periphery_cells/plan.py`，和 Hans README 的电路一致）：

| macro 输入 | 经过 | 内部节点 | 有效电平 | 对应旧 tb 的源 |
|---|---|---|---|---|
| `ws_wl<r>` | `wl_buffer`（2 级反相器，不反相） | `wl<r>` | 1 = WL 开 | `WL0`（r=0）、`WLR`（r=1..31） |
| `ws_fbcut<r>` | `cutb_driver`（3 级，**反相**） | `cutb<r>` | **1 = 切断反馈**（CUTB=0） | `CUTB0` 取反；`CUTBR`=1 → `ws_fbcut<31:1>`=0 |
| `ws_pre` | `cutb_driver`（反相） | `preb` | **1 = 预充** | `PREB` 取反 |
| `puf_eval` | `wl_buffer` | `peval` | 1 = BL、BLB 同时拉 0 | `PFEV` |
| `ws_wdrv_en` | `wl_buffer` | `we` | 1 = 写驱动开 | `WDL`/`WDLB` 的使能 |
| `m_wdata<c>` | `write_driver` 的 DIN | — | **0 → BL=0 → 写 Q=0**；1 → BLB=0 → 写 Q=1 | `WDL`（写 0）/`WDLB`（写 1） |
| `ws_sae` | `wl_buffer` | `sae` | 1 = sense amp 开 | 旧 tb 没有 |

**主要区别：**
1. `ws_colio` 替身和 `cbl` 都去掉；periphery 是真实电路，也一起被 PEX。
2. 写驱动是全摆幅的：WE=1 时一侧拉 0、另一侧推到 VDD，16 列一起按 `m_wdata` 写。
3. 只有一个 VDD 和一个 VSS，能量里包含了 driver 和 periphery，不能再用 V0/V9 分开。
4. 输入边沿到内部 WL/CUTB 多了 2–3 级 driver 的延迟。时序从**内部节点**（`wl<0>`、`cutb<0>`）量，才能和 array 表比较。
5. row 0 的 16 个 cell 同时做 PUF：一次 nominal 运行就能得到 16 列的 $\Delta V$，正好覆盖底边一整行。要看顶边，再跑一次 r=31。
6. QX/QBX 的节点名要等 netlist 生成后再确认（会多一层 `XARR`）。
