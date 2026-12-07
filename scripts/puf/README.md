# scripts/puf/

分析 PUF 单 cell 仿真结果的 Python 脚本（需要 numpy）。输入是 ADE Explorer 逐点 (Detail) 视图导出的 CSV，原始 CSV 不在 repo 里，放在组里的共享文件夹。结果见 `reports/puf/`。

| 脚本 | 用途 | 用法 |
|---|---|---|
| `analyze_stage_B.py` | 均匀性、片间 HD、$t_{res}$ 统计 | `python analyze_stage_B.py stage_B.csv` |
| `compare_B_resize.py` | 新旧尺寸逐 cell 对比 | 两个 B 的 CSV |
| `analyze_stage_C.py` | 负载不对称，和 B 逐 cell 对比 | B 和 C 的 CSV |
| `analyze_stage_D.py` | 噪声翻转率 | B 和 D 的 CSV |
| `fit_stage_D.py` | 翻转概率对 $t_{res}$ 拟合 | B 和 D 的 CSV |
| `analyze_stage_E.py` | 各电压 / 温度角翻转 | B 和 E 的 CSV |
| `analyze_stage_F.py` | Seevinck 45° 法算 SNM | 波形窗口导出的蝴蝶曲线 CSV |
| `model_enrollment.py` | 注册规则的模型比较 | 各阶段 CSV |
| `analyze_enrollment.py` | 注册屏蔽 + 留出测试出错率 | 注册用和检验用的 CSV |
| `analyze_stage_T.py` | PF_HOLD 保持时间扫描，和同温度的 B / E 逐 cell 比 | `python analyze_stage_T.py stage_T.csv stage_B.csv` |
| `analyze_stage_D_PEX.py` | 任一次 run 和无噪声 B 逐 cell 比：翻转数、方向、$\Delta V$ 平移、翻转 cell 的 $t_{res}$ 排名（PEX 后 D、E、G 都用它） | `python analyze_stage_D_PEX.py stage_B.csv stage_D.csv` |
| `analyze_stage_P.py` | 工艺角 | `python analyze_stage_P.py stage_P_ss.csv stage_P_ff.csv` |

每个脚本开头的注释写了它期望的 CSV 列名和参数顺序。
