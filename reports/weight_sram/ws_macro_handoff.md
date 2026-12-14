# ws_macro 交给 Ana 的 LEF / GDS / PEX（2026-12-14）

决定（Alex，12-14）：最终芯片用 Ana 的版本（`ws_macro`，Ana 的 macro 流程 + Alex 的 post-stub 阵列）。Hans 的 `weight_sram_macro` 是他自己的对比流程。

## 交付内容

| 文件 | 内容 | 检查结果 |
|---|---|---|
| `ws_macro_m7.lef` | `scripts/weight_sram/ws_macro/gen_lef_ws.py` 生成 | SIZE 87.8 × 123 µm（和旧 LEF 相同，floorplan / .lib / ppa 尺寸不用改）；102 个 pin；阵列下移 0.35 µm（`ARR_DY = -0.35`），WL/CUTB pin 跟着移动；M7 OBS 从 LEF y = 4.0 µm 开始，底部 M6 VDD/VSS strap 带留给 `power_plan.tcl` 的 M7 stripe + via6 |
| `ws_macro.gds` | `AL_periph/ws_macro/layout` stream out | 0 error，37 个 cell；metal 全在 prBoundary 内，bbox 88.19 µm 宽只是左边缘的 pin text label |
| `ws_macro.pex.cc.netlist` + `.pxi` | Calibre xRC C+CC，HSPICE 格式，两个文件要放同一目录 | 102 pin，6512 个器件（阵列 4096 个 `nch_mac`/`pch_mac` X 实例 + 外围 2416 个），26,516 个电容，总 C 约 2.66 pF，无电阻 |
| `splice_srcnet_pex.py` | 把 PEX netlist 拼进全芯片 LVS source netlist，给 `ppa_v8.py --srcnet` 用 | 在真实 netlist 上测过 splice 和 ppa_v8 的 parse / write_spice |

版本一致性：tb（`SJ_1388_final_project/ws_macro`，12-10 复制）和 `AL_periph/ws_macro` 的 layout bBox、shape 数（1590）、instance 数（133）、子 cell 来源完全相同；layout 自 12-09 后没改过。所以 PUF MC、SA 验证、C+CC PEX 和 GDS 用的是同一个 layout。

## Ana 要做的

1. 在 `pd_v8/mac_v8.lef` 里用 `ws_macro_m7.lef` 替换 `MACRO ws_macro … END ws_macro` 段（dm/da macro 不动）。
2. GDS 合并时，同名 cell 要用 Alex 这份覆盖：`ws_macro, weight_sram_array, fbc8t, cutb_driver, wl_buffer, bl_precharge, puf_pulldown, write_driver, sense_amp`。Ana 旧 GDS 里的 `weight_sram_array` / `fbc8t` 是加 stub 之前的版本。PDK via cell 名字带 `_CDNS_<id>`，不会冲突。
3. `run_apr.csh` → core + 全芯片 DRC/LVS → `splice_srcnet_pex.py` → `ppa_v8.py --srcnet`。ppa_v8 提示 `nch_mac, pch_mac` 没有 subckt 是正常的（来自 model include）。

状态：12-14 已交给 Ana，等 APR / DRC / LVS / PPA 结果。
