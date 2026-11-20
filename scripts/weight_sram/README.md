# scripts/weight_sram/

| 脚本 | 用途 | 用法 |
|---|---|---|
| `analyze_mc_remanence.py` | 阵列 MC 的统计；两次 MC（写 0 / 写 1，同 seed）逐点对比 PUF 位，判断数据残留 | `python analyze_mc_remanence.py mc_a_write0.csv [mc_b_write1.csv]` |

输入是 ADE Explorer MC 结果表导出的 CSV（列 Point, Test, Output, Nominal, ...）。原始 CSV 不在 repo 里，放在组里的共享文件夹。结果见 `reports/weight_sram/`。
