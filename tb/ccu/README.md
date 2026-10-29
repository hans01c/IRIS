# tb/ccu/

CCU 的自我檢查 testbench 和參考模型。執行步驟見 [scripts/ccu/README.md](../../scripts/ccu/README.md)。

| 檔案 | 內容 |
|---|---|
| `testbench.v` | 自我檢查 testbench（模組名稱 `testbench`，Verilog-2001）。RTL、合成後、APR 後的 netlist 都用同一個 |
| `ccu_golden.py` | 獨立的 Python 參考模型，產生測試向量 |

測試向量（`ccu_planes.hex`、`ccu_expected.hex`、`ccu_cases.txt`，共約 4.5 MB）不放進 git。`ccu_golden.py` 用固定的 seed 1388，執行 `python3 ccu_golden.py` 每次都會產生一模一樣的檔案。

The test vectors are not stored in git. `ccu_golden.py` uses a fixed seed (1388), so `python3 ccu_golden.py` always regenerates the same files.
