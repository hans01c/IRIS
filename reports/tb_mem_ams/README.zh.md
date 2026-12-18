# B08 記憶體測試：Virtuoso AMS（`tb_mem_ams`）

[← 返回 IRIS 總覽](../../README.md) · [全部報告](../README.md)

English version: [README.md](README.md)

這個 testbench 把 B08 和它驅動的所有記憶體放在一起模擬：

- **數位部分**：B08 的控制器 `periph_ctrl`（Verilog RTL），加上一個扮演 07 的 stimulus。
- **類比部分**（電晶體級）：09 Weight SRAM、10 DAMEM 和 Group MUX、12 DOMEM，以及它們周圍所有 B08 客製周邊電路。

負責人：Hans。2026-11-17 在 UG 上建好並跑過。

2026-11-18 Cadence 的 cell 和 SKILL 工具都改了名稱；`periph_ctrl` 不變：

| 舊名稱 | 新名稱 |
|---|---|
| `tb_b08_ams` | `tb_mem_ams` |
| `b08_arrays` | `mem_arrays` |
| `b08_ams_stim` | `mem_ams_driver` |
| `b08_ams_build.il`、`b08_dump.il` | `mem_ams_build.il`、`mem_dump.il` |
| `b08Check()`、`b08Build()`、`b08Dump()`、`b08Spec()` | `memCheck()`、`memBuild()`、`memDump()`、`memSpec()` |
| `b08_ams.tar.gz` | `mem_ams.tar.gz` |

`mem_dump.txt`（原本叫 `b08_dump.txt`）用的是新名稱。截圖是改名前拍的，所以上面還是舊名稱。

- 腳本和逐步設定：`tb/periph_ctrl/ams/`（README 是中文）。
- RTL：`rtl/periph_ctrl.v`。

| 模擬 | 結果 |
|---|---|
| 數位版：`I_ARR` = 理想的 Verilog array | **13.77 µs 時 `AMS PASS`**，數值和 Questa 一樣（4.4 秒） |
| 電晶體版（11/17）：`I_ARR` = schematic，32 列 `fbc8t`、沒有 PUF 下拉，11362 顆電晶體，`wfbc` = 400n、`wpg` = 120n | **已跑完**，`AMS` 的 log 沒有記錄下來 |
| 電晶體版（11/19–11/22）：Alex 的 `weight_sram_array`（寬度已固定、每列一條 CUTB），加上 16 個 `puf_pulldown`，共 11398 顆電晶體 | **13.77 µs 時 `AMS PASS`**（11/22，`tran 14u`）：PUF、Weight SRAM、8 個內積和 DOMEM 都正確 |

11/19 起 Alex 的 library 叫 `SJ_1388_final_project`（原本是 `SJ_1388`），`cds.lib` 要用這個名稱 DEFINE。

| 檔案 | 內容 |
|---|---|
| `fig/mem_system.png` | 誰接到誰：stimulus、periph_ctrl、buffer、array |
| `fig/mem_phases.png` | 每種指令逐 clock 做什麼 |
| `fig/mem_cells.png` | 每種 cell 的電晶體級電路和尺寸 |
| `waveform_digital.png`、`waveform_transistor.png` | 數位版和 11/19 電晶體版的波形截圖 |
| `mem_ams.log` | 11/22 電晶體版（0–14 µs）的 `AMS` 訊息 |
| `mem_dump.txt` | 整個 testbench 的文字紀錄：pin、接線、電晶體尺寸（已刪掉 TSMC std-cell 的內部） |
| `fig/render.cjs` | 用 `mem_dump.txt` 畫出上面三張圖（`node render.cjs`，需要 `sharp`） |

這些圖是設計草稿，不是驗證過的電路。圖裡的文字是英文。

---

## 還沒做完的

1. **在波形確認下拉有作用**：把某一次 PF_EVAL 放大，看 `WS_BL` 和 `WS_BLB` 是不是都到 0。
2. **驗證新的 `write_driver`**（11/24 已改好：enable 電晶體移到 BL／BLB 那一端，data 電晶體移到 VDD／VSS 那一端，一樣 12 顆、尺寸不變；[schematic](../periph_ctrl/write_driver/write_driver.png)）。WE = 0 時，不管 `DIN` 是多少，BL 和 BLB 看到的負載都一樣，這是 PUF 需要的。`tb_write_driver` 重跑通過（11/24），`DIN` 耦合到 high-Z bitline 的突波從約 97／77 mV 降到約 3／6 mV（峰對峰，`reports/periph_ctrl/README.md` 9.2 節）。還要做：
   - 這個 testbench 的電晶體版：先跑 `tran 3u`（PUF 在 2.27 µs 結束，看 PUF 每列有沒有變），再跑 `tran 14u`（`AMS PASS`），最後 `memDump()` 產生新的 `mem_dump.txt`。
3. **layout**，包括 `puf_pulldown`（兩顆要鏡像對稱）。
4. **Alex 在 PEX 之後的時間表**（BL、WL、CUTB 的走線電容）。

---

## 結果

### 數位版（理想 array）

`I_ARR` 用 `mem_arrays.v`，所以只有 1 V 電源是類比的。這次模擬用幾秒鐘就能檢查 stimulus、RTL 和 AMS 的設定。15:18 那次的 log（時間單位是 ps）：

```
2270000 AMS PUF rows 0-3: 3524 5e81 d609 5663
5290000 AMS Weight SRAM: 32 rows written and read back
6730000 AMS slot 0: Y = -6109 (matches direct sum)
  ... slots 1-6 ...
12890000 AMS slot 7: Y = 29166 (matches direct sum)
13770000 AMS DOMEM: 16 rows written and read back
13770000 AMS PASS: periph_ctrl with Weight SRAM, DAMEM, Group MUX, DOMEM
```

那次理想模型的 PUF 位元是亂數。11/22 起 `mem_arrays.v` 改成電晶體版 nominal 的結果（第 0–6、8、10–12 列 `ffff`，其他 `0000`），所以數位版現在印出的 PUF 列和 Y 值都和下面的電晶體版一樣。整顆晶片的測試（`tb/full_chip/ams/`）會在同一次模擬裡先做 enrollment，所以兩種模型都能用。

![數位版，前 260 ns](waveform_digital.png)

前 260 ns 是最前面幾個 PUF_EVAL 指令：

- `CLK`：週期 5 ns（200 MHz）。
- `m_req_valid`：每 70 ns 一個寬一個 clock 的請求。
- `m_rsp_valid`：回覆，大約在每個請求之後 57 ns。
- `m_rdata<0>`：0、1、1，就是 PUF 第 0、1、2 列的 bit 0（`3524`、`5e81`、`d609`）。

### 電晶體版模擬

`I_ARR` 用 `mem_arrays` 的 schematic，裡面所有 array 和周邊電路都是電晶體級。11/22 這次（netlist 和 11/19 跑 0–6 µs 那次一樣）的設定：

- Alex 的 `weight_sram_array`（寬度已固定，不用設 ADE 變數）加上 16 個 `puf_pulldown`，共 11398 顆電晶體。
- Accuracy 選 liberal，只存選定的線，`tran 14u`。

`mem_ams.log`（時間單位 ps）：

```
2270000 AMS PUF row 0: ffff
  ... rows 0-6, 8, 10-12: ffff; rows 7, 9, 13-31: 0000 ...
2270000 AMS PUF summary: 2 distinct row values of 32, 176 of 512 bits are 1
5290000 AMS Weight SRAM: 32 rows written and read back
6730000 AMS slot 0: Y = -29489 (matches direct sum)
  ... slots 1-6 ...
12890000 AMS slot 7: Y = 8210 (matches direct sum)
13770000 AMS DOMEM: 16 rows written and read back
13770000 AMS PASS: periph_ctrl with Weight SRAM, DAMEM, Group MUX, DOMEM
```

沒有任何 `AMS ERROR`，所以每一項檢查都通過了：

- 32 列的 PUF，沒有 X；
- PUF 之後讀第 7 列，讀到的是它的 PUF 值；
- 兩條錯誤路徑（PF_LOCK、還沒讀權重就 COMPUTE）和之後的 reset；
- 32 次權重寫入和 32 次讀回；
- 8 個內積：64 組、每組 16 個 NAND byte，以及 8 個結果 Y，都和直接相加的結果一樣；
- 16 列 DOMEM 的寫入和讀回。

Y 的值和上面 15:18 那次數位版的 log 不一樣（slot 0 這裡是 −29489，那次是 −6109），這是測試資料不同，不是錯誤：11/22 以前理想的 `mem_arrays.v` 為了 PUF 模型先抽了 32 個 `$random`，driver 後面抽到的亂數就跟著位移了。11/22 起兩個版本的值一樣。

![電晶體版（11/22），0–14 µs](waveform_transistor.png)

因為 periph_ctrl 是數 clock 的，每個指令開始的時間都和數位版一樣。對照下面的順序看時間軸：

| 時間（µs） | 指令 |
|---|---|
| 0.04–2.27 | 第 0–31 列的 PUF_EVAL |
| 2.42–3.70 | 32 次權重寫入 |
| 3.70–5.29 | 32 次讀回 |
| 5.30–5.94 | 16 次 DAMEM 寫入（Weight SRAM 閒置） |
| 5.94–12.97 | 8 個內積：每個 bit plane 先 WS READ 再 DA COMPUTE；每個內積之後寫 2 列 DOMEM |
| 12.98–13.77 | 讀回 16 列 DOMEM，然後 `AMS PASS` |

| 訊號 | 波形看到什麼 |
|---|---|
| `WS_WLB<31:0>`（WL）、`WS_CUTB<31:0>` | 一次只有一列。每條 CUTB 只在自己那列的 PUF_EVAL 拉低 15 ns，2.27 µs 之後就不再動：每列一條 CUTB 運作正確 |
| `WS_PREB`、`WS_SAE` | Precharge：每個 PUF_EVAL 和讀取的 PREP 都有一個 5 ns 的低脈衝。SAE：一個 10 ns 的脈衝。寫入時兩者都不出現 |
| `WS_BL`、`WS_BLB<15:0>` | **寫入**：全擺幅、互補。**讀取**：先 precharge 到 1 V，再由 cell 把其中一邊放電。**5.30–5.94 µs**：閒置，慢慢漂到約 0.4–0.6 V。**5.94 µs**：一次 PREP 就拉回來。**5.94–12.89 µs**：內積的 64 次讀取，每個 slot 寫 DOMEM 時又會漂。**12.89 µs 之後**：閒置、浮接 |
| `ws_sensed<15:0>` | SAE 開著時有脈衝，其他時間是 0（sense amp 重置）。PUF 期間只有讀到 1 的那幾列有脈衝（到大約 0.95 µs），和 log 對得上 |
| `DA_W<15:0>`（weight line） | `W_VALID` = 0 時是 0，之後跟著每次讀回變化。DAMEM 寫入期間保持第 31 列的值 |
| `DM_BLR`、`DM_BLBR<15:0>` | 12.98 µs 之前浮接（`DM_BLR` 約 0.8 V、`DM_BLBR` 約 0.4 V）。**12.98–13.77 µs**：B 埠讀 16 列，先 precharge 再放電其中一邊，全擺幅。之後又浮接 |

#### 電晶體版模擬看到什麼

1. **控制順序照設計傳到電晶體。**
   - 一次只有一條 WL，最多一條 CUTB。
   - precharge 只在 PREP；SAE 只在 SENSE 和 CAPTURE。
   - 寫入資料只在寫入時出現在 bitline 上。
2. **PUF：每一列都穩定到乾淨的值，但同一列的 16 個位元永遠一樣。**
   - 同一列的 16 個 cell 完全一樣，看到的 WL、CUTB 和下拉也一樣，nominal 的 transient 又沒有 mismatch，所以沒有東西能把它們分開。真正的 PUF 位元要靠 Monte Carlo，像 Alex 的 stage G 那樣。
   - 列和列之間會不一樣：第 0–6、8、10–12 列是 `ffff`，第 7、9、13–31 列是 `0000`。模擬裡沒有隨機性，所以是某種系統性的差異決定了每一列。可能的原因（猜的，還沒查證）：每次 PF_EVAL 之前 bitline 上留著什麼，或是 write driver 對 BL 和 BLB 的負載不一樣（11/24 對調之前 data 電晶體在輸出端，重跑就知道）。Alex 單獨模擬 cell 時每個 corner 都是 `Qpuf` = 1，看起來周邊電路足以把 cell 推向某一邊。
   - 11/17 那次沒有下拉，每一列都是複製前一次讀出的值。

   所以這個 testbench 驗的是 PUF 的**順序**，不是它的隨機性。
3. **指令之間 bitline 是浮接的**，因為 precharge 只在讀取的 PREP 那一個 clock 打開。閒置 0.64 µs 後 bitline 在約 0.4–0.6 V，一次 5 ns 的 PREP 還是拉得回來。**11/24 決定：維持這樣**（Weight SRAM 和 DOMEM；DAMEM 的 `da_pre` 是 Irene 的），見工作紀錄。
4. **計算路徑和 DOMEM 在電晶體級都正確**：Weight SRAM 讀取 → `weight_lines` → DAMEM NAND → Group MUX → `ccu_in`，8 個 slot 的 8 個 bit plane 全部對；DOMEM 16 列都存得進去、讀得回來。

---

## 運作原理

### Testbench

![B08 記憶體部分：stimulus、periph_ctrl、buffer、array](fig/mem_system.png)

1. **Stimulus（07）**：
   - 一次送一個指令給 periph_ctrl，並檢查每個回覆。
   - 寫入資料 `m_wdata` 直接送到全部 48 個 write driver，不經過 periph_ctrl。
2. **periph_ctrl**：
   - 把指令拆成一連串 phase，目前每個 phase 1 個 clock。
   - 每種控制訊號用一個暫存器位元（`CTRL_Q`），再和 target 以及保持住的位址解碼做 AND。
   - 讀回來的東西存在兩個暫存器：`W_HOLD`（WS READ 的結果，當作權重向量）和 `RET_HOLD`（PUF 位元、NAND byte 或 DOMEM 資料）。
3. **每條控制線都先經過 connect module 進到類比端，再經過一個 B08 buffer**：
   - wordline 經過 `wl_buffer`（2 級反相器）。
   - CUTB 和 PRE_B 經過反相的 `cutb_driver`（3 級反相器）。
   - WE 和 SAE 各經過一個 `wl_buffer`。
4. **09 Weight SRAM**：
   - 32 × 16 個 `fbc8t`：11/19 起，pin 對得上就用 Alex 的 `weight_sram_array`，否則由 `memBuild()` 自己排 32 列 `fbc8t`。
   - 每一行有一個 precharge、一個 write driver、一個 sense amp，11/19 起再加一個 `puf_pulldown`。
   - `ws_sensed` 回到 `W_HOLD`。
5. **10 DAMEM + Group MUX**：
   - `W_HOLD` 驅動 DAMEM 每一列的 weight line，每個 cell 輸出 Q AND weight。
   - Group MUX 從 16 行裡挑 8 行並反相，得到 128 個 NAND 位元（`ccu_in`），送到 `RET_HOLD`。
   - 這條路徑沒有 clock。
6. **12 DOMEM**：port A 寫入，port B 讀取（precharge + sense amp），`dm_sensed` 送到 `RET_HOLD`。
7. **schematic 裡沒用到的 pin**：`CLK`、`da_pre`、`da_eval`、`puf_eval`。

| 區塊 | Cell | B08 周邊 | 合計 |
|---|---|---|---|
| 09 Weight SRAM | 512 個 `fbc8t` × 8 = 4096 | 850（814 ＋ 16 個 `puf_pulldown` × 2 ＋ 1 個驅動 `PEVAL` 的 `wl_buffer`） | 4946 |
| 10 DAMEM | 256 個 `damem9t_cell` × 9 = 2304 | 324 | 2628 |
| Group MUX | 128 × 8 + 130 = 1154 | – | 1154 |
| 12 DOMEM | 256 個 `domem8t_cell` × 8 = 2048 | 622 | 2670 |
| **合計** | | | **11398**（加下拉之前是 11362） |

**一次模擬同時跑數位和類比。** AMS 同時跑 Xcelium（Verilog）和 Spectre（電晶體）。config view 對每個 instance 選擇 `verilog` view（數位）或 `schematic` view（類比）。在兩者相接的線上，AMS 會插入 *connect module*，在邏輯值和電壓之間轉換：

- **邏輯 → 電壓**：periph_ctrl 的每個輸出，以及 `m_wdata`。
- **電壓 → 邏輯**：`ws_sensed`、`ccu_in`、`dm_sensed`。電壓會被轉成 0、1，在兩個門檻之間則是 X。

Connect Rules 的 supply 一定要設 **1 V**。用預設的 1.8 V 的話，每個邏輯 1 都會變成 1.8 V。

### periph_ctrl

| 指令 | target, op | addr | 做什麼 | `m_rdata` |
|---|---|---|---|---|
| WS READ | 00, 00 | 列 0–31 | 讀 16 個位元；這些位元同時變成 weight line | `W_HOLD` |
| WS WRITE | 00, 01 | 列 0–31 | 寫入 `m_wdata` | 0 |
| WS PUF_EVAL | 00, 11 | 列 0–31 | 切斷該列的 feedback、清除、重新接回、讀取。只能在其他指令之前做（`PF_LOCK`） | PUF 位元 |
| DA WRITE | 01, 01 | 列 0–15 | 寫入 `{A1[k], A0[k]}` | 0 |
| DA COMPUTE | 01, 10 | group 0/1 | 16 個 NAND byte；上次寫權重之後如果沒有 WS READ 就回 error | `ccu_in` |
| DM WRITE | 10, 01 | 列 0–15 | 經 port A 寫入 | 0 |
| DM READ | 10, 00 | 列 0–15 | 經 port B 讀取 | DOMEM 位元 |

其他任何指令都會回 error，之後 periph_ctrl 停在 HALT，直到 reset。

![periph_ctrl 的 phase](fig/mem_phases.png)

- **READ** 要 40 ns：
  - PREP 時 precharge；
  - GAP 讓 precharge 和 WL 錯開；
  - WL 開 3 個 clock，SAE 開 2 個；
  - 結果在 CAPTURE 結束時取樣，那時 SAE 還開著。
- **WRITE** 要 30 ns。資料在 WL 脈衝前後各多一個 clock 留在 bitline 上。
- **PUF_EVAL** 要 60 ns。CUTB 低 3 個 clock，中間包著 1 個 clock 的 WL，之後接一次正常的讀取。
- **COMPUTE** 要 40 ns。因為 DAMEM 和 Group MUX 是靜態邏輯，它只等待並取樣 `ccu_in`。

每個 phase 的長度都是參數（`T_*`）。在客製電路量測完之前都先設 1 個 clock。PUF 註冊（enrollment）之後 `T_WS_PF` 就不能再改。

### Stimulus

| 時間（µs，理想版） | 步驟 |
|---|---|
| 0.04–2.27 | 全部 32 列做 PUF_EVAL（因為 `PF_LOCK`，一定要最先做） |
| 2.28–2.42 | 讀第 7 列（必須等於它的 PUF 位元），兩個錯誤指令，每個之後都 reset |
| 2.42–3.70 | 以 bit plane 的方式寫入 32 列權重 |
| 3.70–5.29 | 32 列全部讀回比對 |
| 5.30–5.94 | 寫入 16 列 DAMEM |
| 5.94–12.97 | 8 個內積：每個 bit plane 先 WS READ 再 DA COMPUTE；每個內積之後寫 2 列 DOMEM |
| 12.98–13.77 | 16 列 DOMEM 讀回比對 |

每個內積由 stimulus 扮演 CCU。它把 NAND byte 加總成
S_q = 4080 − Σ A_k·w_k,q，再算 ACC = S_7，然後 ACC = 2·ACC − S_q，最後 Y = ACC − 4080。Y 必須等於直接相加的結果，算法和 `docs/cim-chip-guide/site/model.js` 裡的 `mac()` 相同。

每個預期值都來自 stimulus 自己寫進去的資料，所以理想 array 和電晶體 array 可以用同一套檢查。PUF 位元無法預測，所以只檢查它們不是 X，而且之後讀回來的值一樣。

### Cell

![各 cell 的電晶體尺寸](fig/mem_cells.png)

讀 `mem_dump.txt` 確認過的事：

- **讀寫極性一致。**
  - write driver 輸出 BL = DIN。
  - 每種 cell 的 BL 都接在 Q 那一側。
  - BL > BLB 時 sense amp 輸出 DOUT = 1。

  所以讀回來的就是寫進去的值。
- **位元順序和 stimulus 的假設一致。** DAMEM 第 k 列驅動 `dout<16k+15:16k>`，而且
  `ccu_in<8k+p>` = NOT `dout<16k + 8·grp_sel + p>`。
- **DOMEM 的 instance 名稱沒有照列排**（例如 `I11` 是第 9 列），但每一列、每一行都接對了。
- **sense amp 不會拉 bitline。** 它的 BL/BLB 輸入只接到 gate。
- **兩個 ADE 變數都會影響 `fbc8t` 的讀取速度。** 讀取電流要流過兩顆串聯的 NMOS，access（`wpg`）和 feedback cut（`wfbc`），再經過 300n 的 pull-down。
- **方向相反的 bus 名稱也接得起來。** `<0:127>` 和 `<127:0>` 照位元名稱相連；這就是不影響結果的 `OSSHNL-360` 警告。

---

## 怎麼跑

### UG 上的一次性設定

1. **開機 alias**：寫在 `~/.cshrc`（只有一行；檔案最後一定要有換行）。開一個新的 terminal，輸入 `ams1388`；出現 `LD_PRELOAD ... ignored` 是正常的。
   ```
   alias ams1388 'source /CMC/tools/CSHRCs/Cadence.IC617; source /CMC/tools/CSHRCs/Cadence.XCELIUM; setenv LD_PRELOAD /usr/lib/x86_64-linux-gnu/libstdc++.so.6; setenv PATH ${HOME}/bin:${PATH}; cd ~/CRN65GP; startCds -t ic6-crn65gp'
   ```
2. **讓 ADE 的 `irun` 改跑 Xcelium 的 `xrun`。** UG 上的 `irun` 是 Incisive 15.20，會出現 GCC 版本不符的錯誤。用 gedit 建立 `~/bin/irun`，再執行 `chmod +x ~/bin/irun`。之後 `which irun` 要顯示 `~/bin/irun`。
   ```sh
   #!/bin/sh
   exec /CMC/tools/cadence/XCELIUMMAIN20.03.008_lnx86/tools/bin/xrun "$@"
   ```
3. **`~/CRN65GP/cds.lib`**：加入下面幾行。要用隊友自己的 library 名稱，因為他們的 schematic 是用這些名稱去找下層的 cell。
   ```
   SOFTINCLUDE $AMSHOME/tools/affirma_ams/etc/connect_lib/cds.lib
   DEFINE SJ_1388_final_project <Alex 的路徑>
   DEFINE IL_1388_final_project <Irene 的路徑>
   DEFINE AL_1388_final_project <Ana 的路徑>
   ```

### 建 testbench（RTL 或 stimulus 改過之後要再做一次）

1. **打包、複製。** 在 Windows 上執行 `sh scripts/periph_ctrl/pack_ams.sh`；它會在 repo 所在的資料夾產生 `mem_ams.tar.gz`。用
   `scp mem_ams.tar.gz <utorid>@ug250.eecg.utoronto.ca:~/CRN65GP/` 複製過去，再到 UG 執行
   `cd ~/CRN65GP && tar xzf mem_ams.tar.gz`。
2. **建立。** 在 CIW 執行下面幾行，兩個指令最後都要是 `0 error(s)`：
   ```
   load("~/CRN65GP/mem_ams/mem_ams_build.il")
   memCheck()
   memBuild("~/CRN65GP/mem_ams")
   ```
3. **Verilog view**（`periph_ctrl`、`mem_ams_driver`、`mem_arrays`）：
   - 第一次：每個都用 File → New → Cell View 建立（view 填 `verilog`，type 選 **Verilog**），貼上對應的 `.v`，存檔。
   - 之後每次跑完 `memBuild()`：每個都打開、存檔一次。存完 `netlist.oa` 的時間要比 `verilog.v` 晚。

### 跑模擬

1. 打開 `final_project_lib/tb_mem_ams/config`。在 Hierarchy Editor 把 `I_ARR` 設成要用的 view（Set Instance View），然後存檔：
   - 數位版用 **`verilog`**；
   - 電晶體版用 **`schematic`**。
2. ADE L 的設定：

   | 設定 | 值 |
   |---|---|
   | Simulator／design view | `ams`／`config` |
   | Netlister and Run Options | OSS-based netlister with irun（透過 `~/bin/irun` 跑 `xrun`） |
   | Connect Rules | supply **1** |
   | tran | **14u**（電晶體版：先跑 6u，Accuracy 選 liberal） |
   | Variables（電晶體版） | 11/19 起不用設（`fbc8t` 已經是固定寬度）；之前是 `wfbc` = 400n、`wpg` = 120n |
   | Outputs | 數位：`CLK`、`m_req_valid`、`m_rsp_valid`、`m_rdata<0>`；`I_ARR` 裡面的線：先 Descend Read，再點有標名稱的線 |

3. Simulation → Netlist and Run。用 Session → Save State 存下這組設定。

**沒有 `~/bin/irun` 小腳本的話**，先產生 netlist，再手動跑：
```tcsh
cd ~/simulation/tb_mem_ams/ams/config/netlist
sed -i "s|^.*/final_project_lib/|$HOME/CRN65GP/final_project_lib/|" textInputs
xrun -f irunArgs
```

### 檢查結果

11/19 起，driver 會把每一行 `AMS` 訊息同時寫進模擬器的 log 和 **`mem_ams.log`**，最後一行要是 `AMS PASS`。

- **位置**：xrun 執行時所在的資料夾，通常是 `~/simulation/tb_mem_ams/ams/config/netlist/`。找不到就用 `find ~/simulation/tb_mem_ams -name mem_ams.log`。
- **指定位置**：在 xrun 的命令列加 `+MEMLOG=<路徑>`，例如 `xrun -f irunArgs +MEMLOG=$HOME/CRN65GP/mem_ams.log`。
- **提早停也會留下**：每 1 µs 會寫入檔案一次，所以只跑 `tran 6u` 也會留下前面的結果。
- **內容**：每一行 `AMS` 訊息、PUF 全部 32 列，以及 `AMS PUF summary: N distinct row values of 32, M of 512 bits are 1`。

模擬器的 log 裡也還是有同樣的內容：`grep -n "AMS" ~/simulation/tb_mem_ams/ams/config/psf/irun.log`。

**不用 Virtuoso 的話**，同一個 testbench 也可以當純 Verilog 跑，應該在 13770000 看到 `AMS PASS`：
```
vlog rtl/periph_ctrl.v tb/periph_ctrl/ams/mem_ams_driver.v tb/periph_ctrl/ams/mem_arrays.v tb/periph_ctrl/ams/tb_mem_ams_digital.v
vsim -c tb_mem_ams_digital -do "run -all; quit"
```

### 留下文字紀錄

有兩種方式可以記錄模擬了什麼：

- **`memDump()`**（`tb/periph_ctrl/ams/mem_dump.il`，用法見那份 README 第 7 步）會寫出 `mem_dump.txt`，列出每個 pin、每條接線和每顆電晶體的尺寸。TSMC std-cell 的內部是 TSMC 的 IP，所以會跳過。
- **AMS netlist** 記錄了每個 instance 用的 view 和 ADE 變數（`cds_globals.vams`）。裡面有 PDK 的路徑，所以放在 repo 外面：
  ```tcsh
  cd ~/simulation/tb_mem_ams/ams/config
  tar czf ~/CRN65GP/tb_mem_ams_netlist.tar.gz --exclude=xcelium.d --exclude=INCA_libs netlist psf/irun.log
  ```

---

## 除錯

| 訊息 | 原因 | 解法 |
|---|---|---|
| `schPinListToSymbol is not available` | schematic 編輯器的 SKILL 還沒載入 | 現在的 `mem_ams_build.il` 會自己載入 |
| `Net "WS_BL<15:0>" shorted to net "WS_BLB<15:0>"` | 舊版 SKILL 把接線方向畫反了 | 用現在的 SKILL |
| `Connect rules are not found in your AMS installation` | `cds.lib` 少了 `connect_lib` | 加上 `SOFTINCLUDE` 那一行，File → Refresh |
| `OSSHNL-381: Missing or corrupt .oa file ... verilog` | verilog view 是用複製檔案建的 | 用 File → New → Cell View（type Verilog）重建 |
| `VACOMP-2353: GCC version mismatch` | UG 上的 `irun` 是 Incisive 15.20 | 用 `~/bin/irun` 小腳本 |
| `FILEMIS: Cannot find /final_project_lib/...` | 手動跑 `xrun`，少了 ADE 設定的變數 | 修改 `textInputs`（見上面的 sed） |
| `CUBSPA ... dynamicparam real wfbc = "** unset **"` | 舊版 `fbc8t` 還在用設計變數 | 在 ADE 設 `wfbc` = 400n、`wpg` = 120n（11/19 起不需要） |
| `DB-270337 ... IL_1388_final_project` | library 在 `cds.lib` 裡用了別的名稱 | 用隊友自己的名稱 DEFINE |
| `OSSHNL-366 ... bound to an invalid placed master 'SJ_1388_final_project/weight_sram_row16/symbol'` | Alex 的 array 用 `SJ_1388_final_project` 這個名稱找下層 cell，但 `cds.lib` 定義的是 `SJ_1388` | 把那行 DEFINE 改名成 `SJ_1388_final_project`（路徑不變）；現在的 SKILL 已經用這個名稱 |
| `OSSHNL-360`、`VLOGNET-186` 警告 | bus 方向混用（`<0:127>` 和 `<127:0>`）、bus 被拆開 | 不影響；如果 port 出錯，設 `hnlVerilogTermSyncUp = 'mergeAll` |

---

## 工作紀錄

### 2026-11-18、11-19

| 日期 | 步驟 | 問題 | 解法 |
|---|---|---|---|
| 11/18 | Cadence 的 cell 和 SKILL 工具改名成 `mem_*` | verilog view 和 config 還是舊名稱 | 重跑 `memBuild()`，再把三個 verilog view 各存一次（`netlist.oa` 要比 `verilog.v` 新） |
| 11/18 | Alex 回覆 | — | `wfbc`／`wpg` 定案、確定每列一條 CUTB、`puf_pulldown` 的規格（兩顆一樣的 `nch_mac` 480n／60n） |
| 11/19 | Alex 的 Weight SRAM 時間表（schematic 級） | — | Weight SRAM 每個 phase 1 個 clock 就夠，`T_*` 不用改 |
| 11/19 | 模擬 log | `AMS` 訊息只在 `irun.log` 裡 | `mem_ams_driver` 同時寫出 `mem_ams.log`，包含 PUF 全部 32 列和統計 |
| 11/19 | `puf_pulldown` | 還沒畫 | 新增 SKILL `memPufPulldown()` 自動畫（兩顆一樣的 `nch_mac` 480n／60n，gate 接 `PEVAL`）；`memBuild()` 會接上 16 個。`puf_eval` 只在 PF_EVAL 是 1，所以 PF_HOLD 時已經關掉。只加在 Weight SRAM：DOMEM 沒有 PUF，加了只會多負載和漏電 |
| 11/19 | 新的 `mem_dump.txt` | — | Alex 的 array 和 `puf_pulldown` 都接對了；`fbc8t` 已經是固定寬度；共 11398 顆電晶體 |
| 11/24 | 閒置時要不要開 precharge（Weight SRAM、DOMEM） | 指令之間 bitline 浮接，漂到約 0.4–0.6 V | **維持浮接**，不改 RTL。WL 都關著時，浮接的 bitline 改不到 cell；每次讀取都先經過 PREP，一拍 5 ns，實際只要 133 ps（Alex，最慢的 corner）。閒置時一直開 precharge 的話，每次寫入和 PUF_EVAL 前都要先關掉，否則會和 write driver、`puf_pulldown` 打架。只有在 PEX 或 sense amp 餘量顯示 PREP 之前耦合太大時才重新考慮，那時先試加長 PREP（`T_WS_RD`／`T_DM_RD`） |
| 11/24 | 畫 layout 前的 schematic 修改（根據 Alex 第二版時間表） | — | `write_driver`：enable 電晶體移到輸出端（gate 對調，尺寸不變）；`cutb_driver`：維持原尺寸，取最大驅動能力（它也推 `PRE_B`）；`write_driver` 的 NMOS 維持 1u + 1u（≥ 300n 就夠，PEX 後再看）。`tb_write_driver` 通過；`DIN` 耦合到 high-Z bitline 從約 97／77 mV 降到 3／6 mV |
| 11/22 | 理想版 `mem_arrays.v` | PUF 是亂數，數位版的 Y 和電晶體版不同 | PUF 改成電晶體版 nominal 的 pattern；數位版（Questa）現在和電晶體版的 log 完全一樣 |
| 11/22 | 電晶體版跑到 14 µs（`tran 14u`） | — | **13.77 µs 時 `AMS PASS`**；PUF 和 0–6 µs 那次完全一樣；8 個內積和 DOMEM 都正確 |
| 11/19 | 電晶體版重跑，0–6 µs（`tran 6u`），Alex 的 array 加 16 個 `puf_pulldown` | — | 沒有錯誤；PUF 每列是 `ffff` 或 `0000`（2 種值，512 位元中 176 個是 1）；32 次寫入和讀回都正確；`AMS PASS` 要跑 `tran 14u` |
| 11/19 | `memPufPulldown()` | 一次性的產生器可能把畫好的 cell 蓋掉 | 從 `mem_ams_build.il` 拿掉；`memBuild()`／`memCheck()` 還是會用 `puf_pulldown` |
| 11/19 | `memBuild()` 改用 Alex 的 `weight_sram_array`（pin 對上了） | netlist 報 `OSSHNL-366`，找不到 `SJ_1388_final_project/weight_sram_row16` | Alex 的 library 現在叫 `SJ_1388_final_project`：`cds.lib` 的 DEFINE 改名，SKILL 的 `memAlex` 也改了；`memCheck()` 現在也會檢查這個 array 底下的整個階層 |

### 2026-11-17

當天用的是改名前的名稱（`b08Check`、`b08Build`、`tb_b08_ams`…），下表直接寫成現在的名稱。

| 時間 | 步驟 | 問題 | 解法 |
|---|---|---|---|
| ~13:50 | 讀 Alex 的 Weight SRAM／PUF 更新 | — | `T_WS_PF = 16'h1111` 不變，註冊後固定；回覆已擬好 |
| ~14:00 | `memCheck()` | `schPinListToSymbol is not available` | SKILL 先打開一個 schematic；不行就畫簡單的 symbol |
| ~14:10 | `memBuild()` | `WS_BL`↔`WS_BLB`、`DM_BLR`↔`DM_BLBR` 短路；`freed object` | 改用 symbol 的 `instance` 框判斷 pin 在哪一邊；直線接線；先清掉殘留的 cellview |
| ~14:20 | `memBuild()` | — | `build done, 0 error(s)` |
| ~14:25 | ADE 設定 | Connect Rules supply 是 1.8 V | 改成 1 V |
| ~14:35 | Netlist | 找不到 connect rules | 在 `cds.lib` 加 `SOFTINCLUDE connect_lib/cds.lib` |
| ~14:40 | 開機 alias | `.cshrc` 最後沒有換行，變成 `endifalias` | 用 `sed` 拆開；`ams1388` 可以用了 |
| ~14:50 | Netlist | verilog view 報 `OSSHNL-381` | 用 File → New → Cell View 重建三個 view |
| ~15:00 | 跑模擬 | `VACOMP-2353` GCC 版本不符 | `irun` 是 Incisive 15.20；改用 `xrun` |
| ~15:15 | 手動 `xrun -f irunArgs` | `FILEMIS` | `textInputs` 改成完整路徑 |
| 15:18 | **數位版** | — | **13.77 µs 時 `AMS PASS`** |
| ~15:30 | Repo | — | 把 `origin/main` 合併進 `hans`（`f709b46`） |
| 17:29 | 電晶體版 | `CUBSPA`：`wfbc`、`wpg` 沒設 | 在 ADE 設成 400n、120n |
| 19:09 | **電晶體版，0–6 µs** | — | 跑得起來；PUF 位元全部一樣；閒置時 bitline 浮接 |
| 晚上 | **電晶體版，完整跑完** | — | 跑完了（log 待記錄） |
| 晚上 | 文件 | — | `memDump()` 文字紀錄；用它畫出三張圖；這份報告 |
