# B08 periph_ctrl：區塊層級的模擬與合成

把 `rtl/periph_ctrl.v`（B08 的 phase 控制、W_HOLD、RET_HOLD、PUF_EVAL）跑過課程數位流程
`ece1388_digital_flow_tsmcN65`（Tutorial 3、4）的**前半段**：RTL 模擬 → 合成 → 合成後模擬。
這個資料夾只放要覆蓋進課程 flow 的檔案；課程的 `synth.tcl`、Makefile 都不改。

**這裡不做 APR。** periph_ctrl 不會單獨變成一個 block：整顆晶片的數位部分
（serial、CSR、controller、AGU、buffers、formatter、CI、CCU、後處理、PUF、ASCON、periph_ctrl）
會合在一個 digital top 一起合成、一起 APR，再放進 padframe。那份 digital top 的 flow 之後另外做。
這裡的合成是為了先拿到 periph_ctrl 自己的面積和時序，並確認合成後的 netlist 功能正確。

狀態（2026-11-24）：RTL 模擬已在本機 Questa 通過（含 PUF_EVAL）；**11/24 在 UG 上合成完成**：2,490 µm²、164 個 flip-flop、setup MET（+0.76 ns），RTL 和合成後模擬都 PASS；hold 有 311 條違規（最多 −0.05 ns），全部是 block 邊界上的輸入路徑，原因和數字見 `reports/periph_ctrl/README.md` 7.6 A。第一次合成後模擬失敗，是因為 RTL 少了 `// synopsys sync_set_reset "RST_N"`，`PH_COUNT` 的 reset 在 gate-level 模擬裡清不掉 X；已補上。

## 設定

| 項目 | 值 | 檔案 |
|---|---|---|
| 頂層模組 | `periph_ctrl` | `setup.csh` |
| 時脈 | 5 ns（200 MHz），和 CCU 一樣 | `constraints/periph_ctrl.sdc` |
| I/O delay | 輸入、輸出各 1.5 ns（週期的 30%，暫定） | 同上 |
| Testbench | `tb_periph_ctrl`（`tb/periph_ctrl/tb_periph_ctrl.v`） | `scripts/periph_ctrl/sim_*.f`，flow 裡 `sim/Makefile` 的 TB_TOP |
| 命令 | 7 種：WS READ／WRITE／PUF_EVAL、DAMEM WRITE／COMPUTE、DOMEM READ／WRITE | `rtl/periph_ctrl.v` |
| Phase 拍數 | 全部 1 拍（`T_WS_RD` … `T_DM_WR`、`T_WS_PF` 的預設值，暫定） | `rtl/periph_ctrl.v` 的參數 |

寫入資料不經過這個 block：top level 把 `cim_if.m_wdata` 直接接到三塊記憶體的寫入驅動，
periph_ctrl 只負責 `*_wdrv_en`。

合成用的是參數的**預設值**（每個 phase 1 拍）。等 custom 電路量出真實拍數後，改 `rtl/periph_ctrl.v`
裡參數的預設值，再重新 `install.sh` 和合成；合成後的 netlist 沒有參數，所以 `+define+SLOW`
（非 1 拍的測試）只能跑 RTL 模擬。

## 步驟（在 UG 機器上）

### 0. 準備
```tcsh
# 課程 flow：解壓一份新的給 periph_ctrl 用
unzip ece1388_digital_flow_tsmcN65.zip -d ~/periph_ctrl_flow
# repo：clone 或 git pull 到最新
git clone https://github.com/hans01c/sram-cim-accelerator.git ~/sram-cim-accelerator
# 把 periph_ctrl 的檔案裝進 flow
sh ~/sram-cim-accelerator/scripts/periph_ctrl/install.sh ~/periph_ctrl_flow/ece1388_digital_flow_tsmcN65
cd ~/periph_ctrl_flow/ece1388_digital_flow_tsmcN65
source setup.csh            # 提示字元會出現 [ece1388_periph_ctrl]
```
RTL 或腳本改過之後，重新 `git pull` 再跑一次 `install.sh` 即可。

### 1. RTL 模擬（Tutorial 4 §3）
```tcsh
cd sim
make compile_rtl
make sim_rtl                # 要看到 "PASS: tb_periph_ctrl"
```

### 2. 合成（§4）
```tcsh
cd ../synth
make synth
make shallow_clean
```
檢查 `reports/`：
- `periph_ctrl_constraints.rpt`：要寫 "This design has no violated constraints."
- `periph_ctrl_setup.rpt`、`periph_ctrl_hold.rpt`：slack 都要是正的（MET）。
- `periph_ctrl_area.rpt`：記下 total cell area（估計約 2,400 µm²，約 164 個 flip-flop），拿來更新 floorplan 的數位區預算。
- `logs/synth.log`：搜尋 `Error` 和 `Warning`。
- `outputs/periph_ctrl_synth.v`：確認 `module` 名稱還是 `periph_ctrl`（DC 有時會替參數化模組改名）。
- 把 `reports/` 裡的 5 個 `.rpt` 拷回 repo 的 `reports/periph_ctrl/periph_ctrl_synth/`。`.rpt` 有工具路徑，還列出時序路徑上每一顆標準 cell 和它的延遲（TSMC library 的特性資料），已經列在 `.gitignore`，不會被 commit；要 commit 的是只有設計總結數字的 `synth_summary.txt`，數字也寫進 `reports/periph_ctrl/README.md` 7.6 A。

### 3. 合成後模擬（§5）
```tcsh
cd ../sim
make compile_post_synth
make sim_post_synth         # 一樣要 PASS
```

## 跑不過時先看這裡

| 現象 | 可能原因 | 調整 |
|---|---|---|
| setup 違規在 I/O 路徑 | 30% I/O delay 太緊 | 先看是哪條路徑；等 CI 時序確定再調 `IO_DELAY` |
| post-synth 模擬不過、RTL 會過 | 通常是 reset 或 X 傳遞 | 用 `make sim_post_synth_gui` 看第一個出現 X 的訊號 |
| `check_design` 警告 `grp_sel` 是 feed-through | `grp_sel = m_addr[0]` 本來就是直接接過去 | 可以忽略 |
| post-synth 模擬一開始就有 `latency 1`／`unexpected m_rsp_error`，狀態變成 X | 同步 reset 被 DC 合進計數器邏輯，開機的 X 清不掉（11/24 遇過） | RTL 要有 `// synopsys sync_set_reset "RST_N"`；用 `add list` 看哪個暫存器在 reset 後還是 X |
| post-synth 模擬一開始就有 `PUF_EVAL bits mismatch` | 測試平台的 PUF 模型靠 `puf_eval`／`ws_fbcut` 的時序判斷，netlist 裡這兩條線的順序不對 | 用 GUI 看 PF_EVAL、PF_HOLD 那幾拍：`puf_eval` 要先落下，`ws_fbcut` 那一列才能落下 |
