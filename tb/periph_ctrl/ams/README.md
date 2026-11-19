# B08 mixed-signal（AMS）測試：periph_ctrl ＋ 09 Weight SRAM ＋ 10 DAMEM ＋ Group MUX ＋ 12 DOMEM

照 Tutorial 6（`TUT06 - Mixed signal simulations.pdf`）的 AMS 流程：數位部分用 `verilog` view
（Xcelium 跑），記憶體和周邊用電晶體級 `schematic`（Spectre 跑），中間由 connect rules 轉換。

狀態（2026-11-18）：
- **11/17 在 UG 跑過**：
  - 理想 array 在 13.77 µs `AMS PASS`。
  - 電晶體版（`wfbc` = 400n、`wpg` = 120n）也跑完了。
  - 結果和說明在 `reports/tb_mem_ams/README.md`。
- **11/18 Cadence 的 cell 改名**（`periph_ctrl` 不變），repo 裡的檔名和模組名稱也跟著改了：

  | 舊名稱 | 新名稱 | repo 的檔案 |
  |---|---|---|
  | `tb_b08_ams` | `tb_mem_ams` | （SKILL 畫的 schematic） |
  | `b08_arrays` | `mem_arrays` | `mem_arrays.v` |
  | `b08_ams_stim` | `mem_ams_driver` | `mem_ams_driver.v` |
  | `tb_b08_ams_digital` | `tb_mem_ams_digital` | `tb_mem_ams_digital.v` |
  | `b08_dump.txt` | `mem_dump.txt` | `memDump()` 的預設輸出 |
  | `b08_ams_build.il`、`b08_dump.il` | `mem_ams_build.il`、`mem_dump.il` | SKILL 檔 |
  | `b08Check()`、`b08Build()`、`b08Dump()`、`b08Spec()` | `memCheck()`、`memBuild()`、`memDump()`、`memSpec()` | CIW 指令；內部函式和設定變數也都改成 `mem` 開頭，CIW 訊息開頭從 `B08:` 改成 `MEM:`，`b08_spec.txt` 改成 `mem_spec.txt` |
  | `b08_ams/`、`b08_ams.tar.gz` | `mem_ams/`、`mem_ams.tar.gz` | `pack_ams.sh` 打的包 |

**在 Cadence 改名後要檢查**（用 Library Manager 改名時，這三樣不會自動跟著改）：
1. `mem_ams_driver` 和 `mem_arrays` 的 `verilog` view：打開後把 `module` 那一行改成新名稱（`module mem_ams_driver`、`module mem_arrays`），
   或直接貼上 repo 裡的新 `.v`，存檔。模組名稱和 cell 名稱不一樣的話，AMS netlist 會失敗。
2. `tb_mem_ams` 的 `config`：Hierarchy Editor 的 top cell 要是 `tb_mem_ams`，`I_ARR` 的 view 要設對，再存檔。
   舊的 config 可能還指向 `tb_b08_ams`。
3. ADE：舊的 state 存在舊 cell 底下。模擬資料夾會變成 `~/simulation/tb_mem_ams/`，
   `wfbc`／`wpg`、Connect Rules、tran 和 outputs 都要重新設定。

## 檔案

| 檔案 | 內容 |
|---|---|
| `periph_ctrl.v` | B08 RTL（打包時從 `rtl/periph_ctrl.v` 複製） |
| `mem_ams_driver.v` | 扮演 07：CLK、reset、送命令、`m_wdata`，並檢查所有結果 |
| `mem_arrays.v` | 理想（數位）版的全部 array，pin 和電晶體版 `mem_arrays` schematic 一樣，用來先確認 AMS 設定 |
| `tb_mem_ams_digital.v` | 純 Verilog 版的整個 testbench（stim ＋ periph_ctrl ＋ 理想 array） |
| `mem_ams_build.il` | SKILL：建 verilog view、symbol、`mem_arrays` 和 `tb_mem_ams` schematic、config |
| `mem_dump.il` | SKILL（唯讀）：`memDump()` 把整個 testbench 的 pin、接線、RTL 與 schematic 的交界、每顆 MOS 的尺寸寫成 `mem_dump.txt`（見第 7 步） |

## 測試內容（`mem_ams_driver.v`）

1. 32 列 PUF_EVAL（一定要第一個做，之後 PF_LOCK 會擋），PUF bit 不能是 X；之後讀 row 7 要和 PUF 值一樣。
2. PF_LOCK、權重還沒讀就 COMPUTE：要報錯（純數位）。
3. 32 列權重寫入、讀回比對。
4. 16 列 DAMEM 寫入 `{A1[k], A0[k]}`。
5. 8 個 U8 × S8 內積：每個 bit plane 做 WS READ ＋ DA COMPUTE，檢查 Group MUX 出來的 16 個 NAND byte，
   再用 CCU 遞迴算出 Y，和直接相乘的和比對。
6. 8 個結果寫進 DOMEM（第 2s 列放低 16 bit、第 2s+1 列放高 16 bit）再讀回比對。`DO_DOMEM = 0` 可以跳過這步。

每個 phase 1 拍、5 ns 時脈時，在 **13.77 µs** 印出 `AMS PASS`（transient 設 14 µs）。

## 電晶體級的 `mem_arrays`（SKILL 自動畫）

| 區塊 | 內容 | 來自 |
|---|---|---|
| 09 cell | 32 列 × 16 個 `fbc8t`（`XWS_R0<15:0>` … `XWS_R31<15:0>`） | `SJ_1388_final_project`（Alex） |
| 09 周邊 | 32 個 `wl_buffer`、16 個 `write_driver`、16 個 `bl_precharge`、16 個 `sense_amp`、32 個 `cutb_driver`（CUTB 每列一條：`CUTB<r>` = NOT `ws_fbcut<r>`，只切斷正在評估的那一列） | `final_project_lib` |
| 09 共用控制 | `ws_wdrv_en`、`ws_sae` 各經過一個 `wl_buffer`；`ws_pre` 經過一個 `cutb_driver`（三級反相）變成低電位有效的 `PRE_B` | `final_project_lib` |
| 09 PUF 下拉 | `puf_pulldown` 有畫才放（見下面「還要畫的」） | `final_project_lib` |
| 10 | `damem_array16x16`，16 個 `wl_buffer`、16 個 `write_driver`、16 個 `weight_line_buffer` | `IL_1388_final_project`（Irene）＋你的 |
| Group MUX | `group_mux` | `AL_1388_final_project`（Ana） |
| 12 cell | `domem8t_array16`（16 × 16 `domem8t_cell`，A 埠寫、B 埠讀） | `final_project_lib`（你的） |
| 12 周邊 | 32 個 `wl_buffer`（16 條 `WL_A` 寫入、16 條 `WL_B` 讀取）、16 個 `write_driver`（A 埠 `BL_A`／`BLB_A`）、16 個 `bl_precharge` ＋ 16 個 `sense_amp`（B 埠 `BL_B`／`BLB_B`）；`dm_wdrv_en`、`dm_sae` 各經過一個 `wl_buffer`，`dm_pre` 經過一個 `cutb_driver` | `final_project_lib` |

`m_wdata<15:0>` 直接接所有 write driver 的 `DIN`（和晶片上 07 的接法一樣）。電源用 global net
`VDD!`、`gnd!`，在 `tb_mem_ams` 由一個 1 V 的 `vdc` 供應。

## 步驟

### 0. 打包、傳到 UG
在 Windows 的 Git Bash（repo 根目錄）：
```sh
sh scripts/periph_ctrl/pack_ams.sh          # 產生 ../mem_ams.tar.gz
scp ../mem_ams.tar.gz <帳號>@<UG 機器>:~/CRN65GP/
```
在 UG：
```tcsh
cd ~/CRN65GP && tar xzf mem_ams.tar.gz      # 得到 ~/CRN65GP/mem_ams/
```
（可選）先用 Xcelium 跑純數位版，確認檔案沒問題：
```tcsh
cd ~/CRN65GP/mem_ams
xrun periph_ctrl.v mem_ams_driver.v mem_arrays.v tb_mem_ams_digital.v     # 要看到 AMS PASS
```

### 1. 環境（Tutorial 6 §1.1）
```tcsh
source /CMC/tools/CSHRCs/Cadence.IC617
source /CMC/tools/CSHRCs/Cadence.XCELIUM
setenv LD_PRELOAD /usr/lib/x86_64-linux-gnu/libstdc++.so.6
setenv PATH ${HOME}/bin:${PATH}          # 讓 ADE 的 irun 變成 xrun，見下面
startCds -t ic6-crn65gp
```
（`ld.so ... LD_PRELOAD cannot be preloaded ... ignored` 的訊息照講義忽略。）

**UG 上一定要讓 ADE 用 xrun（2026-11-17 實測）**：ADE 的 AMS（OSS netlister）會呼叫 `irun`，但 UG 的
`irun` 是舊版 `INCISIVE15.20`，而其他環境是 Xcelium 20.03，結果編譯 TSMC model 裡的 Verilog-A
（`mosCAPrf_ahdl.va`）時報 `VACOMP-2353 ... GCC version mismatch`。用 Xcelium 的 `xrun` 跑同一份 netlist
就正常（理想版 13.77 µs `AMS PASS`）。做法：建一個叫 `irun` 的小腳本，內容是呼叫 `xrun`，放在 `~/bin`，
再把 `~/bin` 放到 PATH 最前面（上面倒數第二行）。腳本用 `gedit ~/bin/irun` 建（tcsh 會把指令裡的 `!`
當成歷史指令，不要用 echo 寫），內容：
```sh
#!/bin/sh
# ECE1388: ADE (OSS mode) calls irun; run Xcelium's xrun so the compiler versions match
exec /CMC/tools/cadence/XCELIUMMAIN20.03.008_lnx86/tools/bin/xrun "$@"
```
存檔後 `chmod +x ~/bin/irun`，在設好環境的 terminal 打 `which irun` 要顯示 `~/bin/irun`。UNL netlister（xrun 選項）
在這台機器上沒說原因就失敗，所以 Netlister and Run Options 用 **OSS-based netlister with irun**。

`cds.lib` 要有：
```
SOFTINCLUDE $AMSHOME/tools/affirma_ams/etc/connect_lib/cds.lib
DEFINE SJ_1388_final_project <Alex 的路徑>
DEFINE IL_1388_final_project <Irene 的路徑>
DEFINE AL_1388_final_project <Ana 的路徑>
```
**library 名稱一定要和隊友自己 `cds.lib` 裡的一樣**：他們的 schematic 用這個名稱參照自己的子 cell。
例如 Irene 的 `damem_array16x16` 裡面放的是 `IL_1388_final_project/damem_row16`，如果你把她的
library 叫成 `IL_1388`，netlist 時就找不到 `damem_row16`。不確定的話問本人他們 `cds.lib` 的那一行；
`memCheck()` 會把整個階層裡用到、但 `cds.lib` 沒定義的 library 都列出來。改完 `cds.lib` 要在
CIW 做 File → Refresh（或重開 Virtuoso）。

### 2. 跑 SKILL（CIW）
先關掉所有 `mem_*`、`tb_mem_ams` 的視窗，然後：
```
load("~/CRN65GP/mem_ams/mem_ams_build.il")
memSpec()
memCheck()
memBuild("~/CRN65GP/mem_ams")
```
- `memSpec()` 把每個要用的 cell 的 pin、layout 寬高、電晶體 W/L 和子 cell 寫進 `mem_spec.txt`
  （在啟動 Virtuoso 的資料夾，例如 `~/CRN65GP/`），只讀不改。
- `memCheck()` 只檢查：每個要用的 cell 和 pin 都找得到，整個階層裡用到的 library 都有定義；
  最後一行要是 `check done, 0 error(s)`。
- `memBuild()` 最後一行要是 `build done, 0 error(s)`。會建立或**覆蓋**：
  `periph_ctrl`、`mem_ams_driver`、`mem_arrays`（verilog、symbol、schematic）、`tb_mem_ams`（schematic、config）。
- 打開 `mem_arrays` schematic 看一下：每個 pin 都有一小段線和線名；Check and Save 不能有 error。
- **三個 verilog view 要用 Virtuoso 自己建（第一次做一次）**：SKILL 不建 verilog view，因為用複製檔案建出來的
  view 沒有 `netlist.oa`，AMS netlist 會報 `OSSHNL-381: Missing or corrupt .oa file in cellview ... verilog`。
  對 `periph_ctrl`、`mem_ams_driver`、`mem_arrays` 各做一次：
  1. Library Manager → `final_project_lib` → 該 cell，如果已經有 `verilog` view，右鍵 Delete（只刪 `verilog`，留 `symbol`）。
  2. File → New → Cell View：cell 填該 cell 的名字，View 填 `verilog`，Type 選 **Verilog**，OK。
  3. 編輯器打開後全選刪掉，貼上 `~/CRN65GP/mem_ams/<cell>.v` 的內容（可以 `gedit` 打開該檔 Ctrl+A、Ctrl+C 再貼），
     File → Save。問要不要更新 symbol 選 No。
  4. CIW 確認：`ddGetObj("final_project_lib" "<cell>" "verilog")~>files~>name` 要有 `netlist.oa`。

  `memBuild()` 找不到有效的 verilog view 時會報錯並說明這幾步；找得到時只把新的 `.v` 複製進去。
- **之後每次 `memBuild()` 之後**：把這三個 `verilog` view 各打開一次、File → Save，讓 Virtuoso 重新解析新的 `.v`。

### 3. 先用理想 array 確認 AMS 設定（建議）
打開 `tb_mem_ams` 的 `config`，在 Hierarchy Editor 把 **`mem_arrays` 的 view 改成 `verilog`**，存檔，
照第 4 步跑。這樣只有數位，幾秒就跑完，要看到 `AMS PASS`。過了再改回 `schematic`。

### 4. ADE L（Tutorial 6 §1.4）
1. 打開 `tb_mem_ams` 的 `config`（兩個都選 yes），Launch → ADE L。
2. Setup → Simulator：`ams`；Setup → Design：view 是 `config`。
3. Analyses：tran，stop 14u。
   - 電晶體版：先跑 6u，Accuracy 選 liberal。
   - Variables → Copy From Cellview，把 Alex 的 `fbc8t` 用的兩個變數設成 `wfbc` = **400n**、`wpg` = **120n**。
     沒設的話 elaborate 會報 `CUBSPA ... "** unset **"`。
4. Simulation → Netlister and Run Options：照講義第 6 頁的截圖。
5. Setup → Connect Rules：Supply 改 **1**，Advanced Setup 裡 tr 改 **10p**。
6. Outputs → Save Options：電晶體很多、時間又長，**不要存全部**，只存下面這些（在 schematic 上點 `I_ARR` 裡面的線）：
   `CLK`、`/I_ARR/WS_WLB<0>`、`/I_ARR/WS_BL<0>`、`/I_ARR/WS_BLB<0>`、`/I_ARR/WS_PREB`、`/I_ARR/WS_WE`、
   `/I_ARR/WS_SAE`、`/I_ARR/WS_CUTB<0>`、`ws_sensed<0>`、`/I_ARR/DA_W<0>`、`/I_ARR/DA_DOUT<0>`、`ccu_in<0>`、
   `/I_ARR/DM_WWLB<0>`、`/I_ARR/DM_RWLB<0>`、`/I_ARR/DM_BLA<0>`、`/I_ARR/DM_BLR<0>`、`/I_ARR/DM_BLBR<0>`、`dm_sensed<0>`、`m_rdata<0>`。
7. Simulation → Netlist and Run。

如果 `config` 沒有自動建好：Library Manager 對 `tb_mem_ams` 新增 `config`，Use Template 選 AMS，
Library List 填 `final_project_lib SJ_1388_final_project IL_1388_final_project AL_1388_final_project analogLib basic`，View List 填
`schematic verilog veriloga spectre`，Stop List 填 `verilog veriloga spectre`。

### 5. 看結果

**`mem_ams.log`（11/19 起）**：`mem_ams_driver` 會把每一行 `AMS` 訊息同時寫進 `mem_ams.log`，不用再去 `irun.log` 裡找。
- **位置**：放在 xrun 執行時所在的資料夾，通常是 `~/simulation/tb_mem_ams/ams/config/netlist/`。找不到的話用
  `find ~/simulation/tb_mem_ams -name mem_ams.log`。
- **指定位置**：在 xrun 的命令列加 `+MEMLOG=<路徑>`，例如手動跑時用
  `xrun -f irunArgs +MEMLOG=$HOME/CRN65GP/mem_ams.log`。
- **提早停也會留下**：每 1 µs 會寫入檔案一次，所以只跑 `tran 6u` 也會留下前面的結果。
- **內容**：每一行 `AMS` 訊息，加上 PUF 32 列的值，以及一行統計：有幾種不同的值、512 個位元裡有幾個是 1。

也可以在 Output Log 搜尋 `AMS`：

| 訊息 | 可能原因 |
|---|---|
| `AMS PASS: ... DOMEM` | 全部通過 |
| `DOMEM slot s read ..., expected ...` | DOMEM 寫入（A 埠）或讀取（B 埠）出錯：先看 `DM_BLR`／`DM_BLBR` 在 SENSE 時有沒有拉開；access 120 nm 的讀取電流小，可能要把 `T_DM_RD` 的 ACCESS 拍數調大 |
| `WS row r read ..., wrote ...`，每個 bit 都反了 | `fbc8t` 的 Q 在 BLB 那一側（和 write driver／sense amp 的假設相反）：跟 Alex 確認 |
| `WS row r read ...`，只錯幾個 bit | ACCESS 太短、bitline 電壓差不夠 sense amp 分辨：把 `periph_ctrl` verilog view 裡 `T_WS_RD` 的 ACCESS 拍數調大（例如 `24'h111211`），重跑 |
| `PUF_EVAL row r returned X bits` | sense amp 輸出在取樣邊緣還沒穩定，或 CUTB／PUF 順序有問題 |
| `NAND bytes ..., expected ...` | DAMEM 寫入、weight line 或 Group MUX 的 bit 順序不對：本測試假設 `dout<16k + c>` = row k、column c，Group MUX 照 guide 的 `ccu_in[8k+p] = ~dout[16k + 8g + p]`；跟 Irene、Ana 確認 |
| `no response` | 數位卡住；先跑第 3 步的理想版 |

### 6. 還要畫的（畫好後重跑 `memBuild()` 即可）

- **`puf_pulldown`**（11/18 和 Alex 確認）：兩顆完全一樣的 `nch_mac`，W = 480n、L = 60n，一顆 BL → VSS、一顆 BLB → VSS，
  gate 都接 `PEVAL`。pin：`PEVAL`（input）、`BL`、`BLB`、`VSS`（inputOutput）。

  **不用自己畫**，在 CIW 執行：
  ```
  load("~/CRN65GP/mem_ams/mem_ams_build.il")
  memPufPulldown()
  ```
  它會畫出 schematic 和 symbol，最後一行應該是 `puf_pulldown done, 0 error(s)`。之後：
  1. 打開 `final_project_lib/puf_pulldown` 的 schematic，選每顆電晶體按 `q`，確認 w = 480n、l = 60n。
  2. 再跑一次 `memBuild("~/CRN65GP/mem_ams")`，它會自動在每一行加一個，由 `puf_eval` 經過一個 `wl_buffer` 驅動。
  3. layout 要自己畫，兩顆要鏡像對稱。

  沒有這個 cell 時，PUF_EVAL 期間 BL／BLB 不會被拉到 0，PUF 的值沒有意義，但測試不會因此失敗。
- **Alex 的 `weight_sram_array`**（他說之後會改成 `CUTB<31:0>`）：
  - `memCheck()` 會印出這個 array 的 pin。
  - pin 符合 `mem_ams_build.il` 裡的 `memWsArrayPins` 時，`memBuild()` 會自動改用他的 array，不再自己排 32 列 `fbc8t`。
  - 名稱不一樣的話，改 `memWsArrayPins` 那張對照表。
- **`fbc8t` 的寬度**：`memCheck()` 也會檢查 `fbc8t` 還有沒有用到 `wfbc`／`wpg` 這兩個 ADE 變數。Alex 把寬度直接寫進 cell 之後，就不用在 ADE 設了。

### 7. 把接線和電晶體尺寸存成文字檔（`memDump`）
`mem_dump.il` 只讀不改。它從 `tb_mem_ams` 一路往下走到電晶體，寫出 `mem_dump.txt`，內容依序是：
1. config 的 view 綁定（`expand.cfg`，看得到 `I_ARR` 現在用 verilog 還是 schematic）。
2. top 每條 net 接了誰。
3. `mem_arrays` 每個 pin 的兩邊：外面是 Verilog 那側（periph_ctrl／stimulus 的 port），裡面是 schematic
   那側（接到哪些周邊電路的 pin）。
4. 每個 cell（只寫一次）：views、Verilog 的 module port 宣告、pin、每個 instance 的 pin=net、每顆 MOS 的
   `w`／`l`／`nf`／`m` 和 D G S B 接到哪、所有 net、底下總共幾顆電晶體。

```
load("~/CRN65GP/mem_ams/mem_dump.il")
memDump()                 ; 寫到 ~/CRN65GP/mem_dump.txt（Virtuoso 從 ~/CRN65GP 開時）
```
ADE 的設定（`wfbc`／`wpg` 等 design variables、connect rules、tran）不存在 schematic 裡，所以不在這個檔；
要看 netlist 的 `cds_globals.vams`。

## 假設（跑出錯時先檢查）

1. `fbc8t`、`damem_array16x16` 的 cell：BL = 1 寫入 1，存 1 時讀取 BLB 會掉下去（`DOUT` = 1）。
2. Irene 的 `dout<255:0>`：`dout<16k + c>` 是 row k、column c 的 AND 輸出；`wl<k>`、`weight<k>` 是 row k；`bl<c>` 是 column c。
3. Ana 的 `group_mux`：`ccu_in<8k + p>` = NOT `dout<16k + 8·grp_sel + p>`（guide 的 Verilog）。
4. Weight SRAM 的 column c → `ws_sensed[c]` → `W_HOLD[c]` → `weight_lines[c]` → DAMEM row c。
5. `domem8t_array16`：`WL_A<r>`／`WL_B<r>` 是 row r，`BL_x<c>`／`BLB_x<c>` 是 column c；Q 在 `BL_A`／`BL_B` 那一側。
6. 所有 phase 先用 1 拍（5 ns）；跑不過就調參數，量出來的拍數要回填 repo 的 `rtl/periph_ctrl.v`。

## SKILL 失敗時的手動做法

| 步驟 | 手動 |
|---|---|
| verilog view | 見第 2 步「三個 verilog view 要用 Virtuoso 自己建」 |
| symbol | 打開 verilog view 後 Create → Cellview → From Cellview，To View 選 `symbol` |
| schematic | 照「電晶體級的 `mem_arrays`」那張表，用 iterated instance（例如 `XWS_WD<15:0>`）和線名接 |
| config | 見第 4 步最後一段 |
