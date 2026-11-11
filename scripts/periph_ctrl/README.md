# B08 periph_ctrl：區塊層級的模擬與合成

把 `rtl/periph_ctrl.v`（B08 的 phase 控制、W_HOLD、RET_HOLD）跑過課程數位流程
`ece1388_digital_flow_tsmcN65`（Tutorial 3、4）的**前半段**：RTL 模擬 → 合成 → 合成後模擬。
這個資料夾只放要覆蓋進課程 flow 的檔案；課程的 `synth.tcl`、Makefile 都不改。

**這裡不做 APR。** periph_ctrl 不會單獨變成一個 block：整顆晶片的數位部分
（serial、CSR、controller、AGU、buffers、formatter、CI、CCU、後處理、PUF、ASCON、periph_ctrl）
會合在一個 digital top 一起合成、一起 APR，再放進 padframe。那份 digital top 的 flow 之後另外做。
這裡的合成是為了先拿到 periph_ctrl 自己的面積和時序，並確認合成後的 netlist 功能正確。

狀態（2026-11-10）：RTL 模擬已在本機 Questa 通過；合成**還沒在 UG 上跑過**。

## 設定

| 項目 | 值 | 檔案 |
|---|---|---|
| 頂層模組 | `periph_ctrl` | `setup.csh` |
| 時脈 | 5 ns（200 MHz），和 CCU 一樣 | `synth/sdc/constraints.sdc` |
| I/O delay | 輸入、輸出各 1.5 ns（週期的 30%，暫定） | 同上 |
| Testbench | `tb_periph_ctrl`（`tb/periph_ctrl/tb_periph_ctrl.v`） | `sim/*.f`，`sim/Makefile` 的 TB_TOP |

寫入資料不經過這個 block：top level 把 `cim_if.m_wdata` 直接接到三塊記憶體的寫入驅動，
periph_ctrl 只負責 `*_wdrv_en`。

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
- `periph_ctrl_area.rpt`：記下 total cell area（估計約 2,400 µm²），拿來更新 floorplan 的數位區預算。
- `logs/synth.log`：搜尋 `Error` 和 `Warning`。
- `outputs/periph_ctrl_synth.v`：確認 `module` 名稱還是 `periph_ctrl`（DC 有時會替參數化模組改名）。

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
