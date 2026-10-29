# reports/ccu/ — CCU 驗證與合成結果

- 日期：2026-10-29（RTL 模擬 17:17、合成 17:17、合成後模擬 17:18）
- 機器與工具：EECG ug226；ModelSim SE-64 10.7c；Design Compiler N-2017.09；課程流程 `ece1388_digital_flow_tsmcN65`
- 檔案：本 commit 的 `rtl/ccu.v`、`tb/ccu/`、`constraints/ccu.sdc`、`scripts/ccu/`。步驟見 [scripts/ccu/README.md](../../scripts/ccu/README.md)。
- 函式庫：`tcbn65gpluswc`（WCCOM、0.9 V、ZeroWireload）

## 結果

| 項目 | 結果 |
|---|---|
| 測試向量 | `python3 ccu_golden.py`：10025 個 dot（80200 個 plane），參考模型和 `sum(a*w)` 不一致 0 個。`ccu_planes.hex` md5 `786a8177cb3a7c8942b041b88b982464`，`ccu_expected.hex` md5 `d71b00da0bf144857a5f97cd30c74279` |
| RTL 模擬 | `PASS: 10025 dots, 80231 accepted planes, 0 errors`；`Errors: 0, Warnings: 0` |
| 反向測試 1：控制訊號錯（`+ccu_bad_ctrl`） | 照預期印出兩行 `ERROR ccu`：`ccu_first=1 and ccu_sub=1 must be opposite`、`q6..q0 plane without a q7 plane first` |
| 反向測試 2：`ccu_expected.hex` 截成 10000 行 | 照預期 `FAIL: 2 errors (10000 dots run)`（少跑 25 個 dot、少 200 個 plane 都被抓到） |
| 合成（5 ns） | `This design has no violated constraints.` |
| Setup | 最差 slack 0.00 ns（MET）。路徑：`ci_prod_data[33]` → 加法樹 → 減法 / 左移 → `acc_q_reg[31]/D`，抵達 4.83 ns |
| Hold | 最差 +0.01 ns（`acc_q_reg[3]` → `ccu_acc[3]`）；從輸入出發最差 +0.03 ns（`acc_clear` → `ccu_prod_ready`），`RST_N` → `acc_q_reg` +0.04 ns |
| 面積 | 3122.64 µm²：633 個 cell（組合 601、flip-flop 32、buf/inv 182）；組合 2892.24、flip-flop 230.40 |
| 功率 | 0.281 mW（DC 預設切換率，只能參考） |
| Reset | `acc_q_reg` 推論為 AR = N、SR = Y（同步 reset，flip-flop 為 DFKCNQD1） |
| 合成後模擬 | 和 RTL 相同的 PASS 行；`Errors: 0, Warnings: 0` |

## 這些結果「沒有」證明的事

- 合成後模擬只檢查功能：netlist 沒有加 SDF（零延遲），testbench 時脈是 10 ns。時序只看 DC 的報告。
- I/O 延遲是暫定值（各占週期的 30%），要等 CI 和 DOMEM 的實際數字。
- Input min delay 0.05 ns 是區塊層級的假設（同函式庫最快的 clock-to-Q），不是 hold sign-off。CTS 之後在 Innovus 和整顆晶片時序裡要再檢查。
- 功率用的是 DC 預設切換率，不是真實工作負載。
- APR 還沒做。

## 檔案

| 檔案 | 內容 |
|---|---|
| `ccu_constraints.rpt` | 違規檢查（`report_constraint -all_violators`） |
| `ccu_area.rpt` | 面積與 cell 數 |
| `ccu_setup.rpt` | 最差 10 條 setup 路徑 |
| `ccu_hold.rpt` | 最差 10 條 hold 路徑 |
| `ccu_hold_inputs.rpt` | 從輸入埠出發的最差 10 條 hold 路徑 |
| `ccu_power.rpt` | 功率（預設切換率） |

模擬 log 不放（repo 的 `.gitignore` 忽略 `*.log`）；上面的結果欄就是 log 裡的對應行。
