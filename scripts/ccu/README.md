# scripts/ccu/

CCU 用課程流程（`ece1388_digital_flow_tsmcN65`）跑模擬、合成和 APR 的檔案與步驟。
Files and steps to run the CCU through the course flow (simulation, synthesis, APR).

| repo 裡的檔案 | 複製到課程流程的位置 | 內容 |
|---|---|---|
| `rtl/ccu.v` | `rtl/ccu.v` | CCU RTL（同步 reset；內含只在模擬時執行的控制訊號檢查） |
| `scripts/ccu/rtl.f` | `rtl/rtl.f` | RTL 檔案清單 |
| `tb/ccu/testbench.v`、`tb/ccu/ccu_golden.py` | `sim/` | 自我檢查 testbench、Python 參考模型 |
| `constraints/ccu.sdc` | `synth/sdc/constraints.sdc` | 5 ns 時脈、I/O 預算 30%（暫定）、input min delay 0.05 ns |
| `scripts/ccu/synth.tcl` | `synth/synth.tcl` | 課程版多一行：寫出 `ccu_hold_inputs.rpt`（從輸入出發的 hold 路徑） |
| `scripts/ccu/pin_placement.tcl` | `apr/user_scripts/pin_placement.tcl` | CCU 接腳位置（暫定：資料在上、結果在下、控制在右，照 CIM 總圖） |

## 步驟（EECG，csh）

```
set REPO = ~/sram-cim-accelerator
cp -r ece1388_digital_flow_tsmcN65 ccu_flow
cd ccu_flow
cp $REPO/rtl/ccu.v $REPO/scripts/ccu/rtl.f rtl/
cp $REPO/tb/ccu/testbench.v $REPO/tb/ccu/ccu_golden.py sim/
cp $REPO/constraints/ccu.sdc synth/sdc/constraints.sdc
cp $REPO/scripts/ccu/synth.tcl synth/
cp $REPO/scripts/ccu/pin_placement.tcl apr/user_scripts/
```

`REPO` 換成你 clone repo 的位置。打開 `setup.csh`，把 `DESIGN_NAME` 改成 `"ccu"`，然後：

```
source setup.csh
cd sim
python3 ccu_golden.py
make compile_rtl
make sim_rtl | tee sim_rtl.log
cd ../synth
make synth
cd ../sim
make compile_post_synth
make sim_post_synth | tee sim_post_synth.log
```

課程的 Makefile 不會自己存 log，所以用 `| tee`。vsim 結束時一律回傳 0，所以要用 grep 判斷結果：

```
grep "PASS: 10025 dots, 80231 accepted planes, 0 errors" sim_rtl.log sim_post_synth.log
grep "FAIL" sim_rtl.log sim_post_synth.log
```

- 預期：第一行印出兩個檔案各一行 PASS；第二行沒有輸出。
- 合成：`synth/reports/ccu_constraints.rpt` 寫 `This design has no violated constraints.`；`synth/logs/synth.log` 的 Inferred 表裡 `acc_q_reg` 是 AR = N、SR = Y（同步 reset）。
- 2026-10-29 的結果和報告見 [reports/ccu/summary.md](../../reports/ccu/summary.md)。

## 反向測試（只對 RTL）

確認 `ccu.v` 內建的控制訊號檢查真的會抓錯。在 `sim/` 執行：

```
vsim -c work_rtl.testbench +ccu_bad_ctrl -do "run -all; quit -f" | tee sim_rtl_negative.log
grep "ERROR ccu" sim_rtl_negative.log
```

- 預期：一般測試照樣印 PASS，最後多出兩行 `ERROR ccu`（`ccu_first`、`ccu_sub` 同時為 1；q6..q0 前面沒有 q7）。
- 合成後的 netlist 沒有這段檢查，所以反向測試只對 RTL 有意義。

## APR

```
cd ../apr
make all
```

報告在 `apr/RPT/`，layout 在 `apr/DBS/signoff.enc`（用 `innovus` → File → Restore Design 打開）。
