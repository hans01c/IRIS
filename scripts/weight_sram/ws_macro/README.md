# scripts/weight_sram/ws_macro/

只生成 weight SRAM macro（`ws_macro`）的脚本，基于 Ana 的 `scripts/full_chip_flow/2_macros/`（`ana` 分支）。完整步骤和排错表见 `reports/weight_sram/setup/ws_macro_flow_and_tb.md`。

| 文件 | 放到哪里 | 作用 |
|---|---|---|
| `mac_dump_ws.il` | 任意位置，在 CIW `load` | Ana `mac_dump.il` 的副本，`mdCores` 只保留 ws core；输出路径 `~/crn65gp/mac_dump.txt`（按自己的目录改） |
| `build_ws_alex.py` | Ana 的 `2_macros/mb/` | Ana `build_ws.py` 的副本，多一个 `ARR_DY`：阵列按 prBoundary 原点下移（当前阵列为 -0.35 µm） |
| `gen_ws.py` | Ana 的 `2_macros/mb/` | 从 dump 里自动量出 `ARR_DY`（找满宽 M3 VDD 和 row 0 VSS），检查 short/open，写出 `../out/mac_build_ws.il`，并附带 SKILL 过程 `wsBuild()`（fbc8t 方向检查 + 画 layout + 画 schematic） |
| `gen_lef_ws.py` | Ana 的 `2_macros/mb/` | 用同样的 `ARR_DY` 生成 ws_macro 的 LEF，并加 M7 OBS（覆盖整个 macro，底部 M6 VDD/VSS strap 带除外，因为 `power_plan.tcl` 的 VDD_CIM M7 stripe 打在 strap 上）；打印 metal 伸出 prBoundary 的情况；把新的 ws_macro 段拼进 Ana 的 `mac_v8.lef`。用法：`python3 gen_lef_ws.py --lef <mac_v8.lef> [--gap 0.7]`。2026-12-14 已在真实 dump 上运行：SIZE 87.8 x 123，102 pins，M7 OBS 从 LEF y = 4.0 开始；88.19 的 bbox 只是左边缘的 pin text label，metal 全在 prBoundary 内 |
| `splice_srcnet_pex.py` | 任意位置 | 把 ws_macro 的 C+CC PEX netlist（HSPICE 格式）拼进全芯片 LVS source netlist：PEX 里的 subckt 改名为 `pex_*`，按 schematic pin 顺序包一层 `ws_macro`；之后跑 `ppa_v8.py --srcnet <输出>`，macro 能量就是 PEX 版本。2026-12-14 已在真实 C+CC PEX（6512 devices、26,516 caps、~2.66 pF、102 pins）上测试 splice 和 ppa_v8 的 parse/write_spice；修正了 device 计数（X 实例 + 只计顶层） |

需要 Ana 流程里的 `tech_local.py`（设计规则数字，不进 repo）。脚本会写入 `AL_periph` 库，所以要用自己的一份拷贝，不要直接指向别人的目录。
