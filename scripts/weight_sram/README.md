# scripts/weight_sram/

| 脚本 | 用途 | 用法 |
|---|---|---|
| `analyze_ws_macro_sa.py` | ws_macro SA 读出：单个 MC 的读错/PUF 读出错/U；两次 MC（原数据 / 反相，同 seed）逐点比 PUF 位，看数据残留 | `python analyze_ws_macro_sa.py MC.csv --vdd 0.85`；`python analyze_ws_macro_sa.py A.csv B.csv --vdd 1.0` |
| `analyze_ws_macro_mc.py` | ws_macro MC：16 列 `Qpuf_c*` 统计 U、每点 1 的个数，以及时序/能量的分布 | `python analyze_ws_macro_mc.py ws_macro_MC50.csv` |
| `ws_macro/` | 用 Ana 的 macro builder 只生成 WS macro 的脚本（见 `ws_macro/README.md`） | — |
| `analyze_mc_remanence.py` | 阵列 MC 的统计；两次 MC（写 0 / 写 1，同 seed）逐点对比 PUF 位，判断数据残留 | `python analyze_mc_remanence.py mc_a_write0.csv [mc_b_write1.csv]` |

输入是 ADE Explorer MC 结果表导出的 CSV（列 Point, Test, Output, Nominal, ...）。原始 CSV 不在 repo 里，放在组里的共享文件夹。结果见 `reports/weight_sram/`。
