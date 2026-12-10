# scripts/weight_sram/ws_macro/

只生成 weight SRAM macro（`ws_macro`）的脚本，基于 Ana 的 `scripts/full_chip_flow/2_macros/`（`ana` 分支）。完整步骤和排错表见 `reports/weight_sram/setup/ws_macro_flow_and_tb.md`。

| 文件 | 放到哪里 | 作用 |
|---|---|---|
| `mac_dump_ws.il` | 任意位置，在 CIW `load` | Ana `mac_dump.il` 的副本，`mdCores` 只保留 ws core；输出路径 `~/crn65gp/mac_dump.txt`（按自己的目录改） |
| `build_ws_alex.py` | Ana 的 `2_macros/mb/` | Ana `build_ws.py` 的副本，多一个 `ARR_DY`：阵列按 prBoundary 原点下移（当前阵列为 -0.35 µm） |
| `gen_ws.py` | Ana 的 `2_macros/mb/` | 从 dump 里自动量出 `ARR_DY`（找满宽 M3 VDD 和 row 0 VSS），检查 short/open，写出 `../out/mac_build_ws.il`，并附带 SKILL 过程 `wsBuild()`（fbc8t 方向检查 + 画 layout + 画 schematic） |

需要 Ana 流程里的 `tech_local.py`（设计规则数字，不进 repo）。脚本会写入 `AL_periph` 库，所以要用自己的一份拷贝，不要直接指向别人的目录。
