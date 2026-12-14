// Word-parallel revision; the code header follows Hans's periph_ctrl.v (hans branch, 11/11, with PUF_EVAL).
CIM.block({
  "id": "wl-driver",
  "owner": [
    "irene",
    "hans"
  ],
  "ownerFrom": {
    "zh": "合併舊 wl-driver.js（Irene）與 pulse-gen.js（Hans），待組內確認分工",
    "en": "Merges the old wl-driver.js (Irene) and pulse-gen.js (Hans); team to confirm the split"
  },
  "kind": "both",
  "stage": "design",
  "updated": "2026-12-08",
  "ref": {
    "no": "08",
    "diagram": null,
    "src": "docs/architecture/08-wl-driver/",
    "status": {
      "zh": "12/08（Hans）：7 個客製 cell（`wl_buffer`、`weight_line_buffer`、`cutb_driver`、`write_driver`、`bl_precharge`、`sense_amp`、`puf_pulldown`）的單 cell layout 全部畫完，每個都 Calibre DRC 0 個結果、LVS CORRECT（11/26–12/08，`sense_amp` 最後完成）；`puf_pulldown` 的 schematic 也已收進報告。還沒做：PEX、真實負載、角落、column／row strip 和記憶體 macro。PEX 的優先順序（sense amp 最先）和外圍電路的金屬層規劃（cell 內只用 M1–M3，M4 以上留給 macro 走線）是提案，待組內確認。細節在 `reports/periph_ctrl/README.md` 第 4 節第 7 步。以下是 11/24 的狀態。11/24（Hans）：記憶體部分的電晶體級 AMS 模擬（`tb_mem_ams`：periph_ctrl RTL ＋ Alex 的 `weight_sram_array`、16 個 `puf_pulldown`、DAMEM、Group MUX、DOMEM，共 11398 顆電晶體）11/22 跑完 14 µs，**13.77 µs `AMS PASS`**：PUF 32 列、32 列權重讀寫、8 個內積和 DOMEM 都正確。write driver 改成 enable 電晶體在輸出端（11/24，尺寸不變），`DIN` 耦合到 high-Z bitline 從約 97／77 mV 降到約 3／6 mV。決定：`cutb_driver` 維持原尺寸、write driver NMOS 維持 1u + 1u、閒置時 bitline 維持浮接。**periph_ctrl 合成完成（11/24，DC，5 ns）：2,489.8 µm²，164 個 flip-flop，setup MET（+0.76 ns），RTL 和合成後模擬都 PASS**；hold 有 311 條違規（最多 −0.05 ns），全在 block 輸入 port 的路徑上，由暫定的 0 ns 最小輸入延遲造成，真正的 hold 在 `digital_top` 的 APR 檢查。第一次合成後模擬失敗：RTL 少了 `// synopsys sync_set_reset \"RST_N\"`（團隊其他 RTL 都有），DC 把同步 reset 合進 `PH_COUNT` 的邏輯，gate-level 模擬裡開機的 X 清不掉；補上之後通過。下一步：用新的 write driver 重跑 `tb_mem_ams`、custom periphery 的 layout（`reports/periph_ctrl/README.md` 第 4 節）。以下是 11/18 的狀態。11/18（Hans）：整個記憶體部分已經在 Virtuoso AMS 裡一起模擬（`tb_mem_ams`：periph_ctrl RTL ＋ 09／10／Group MUX／12 全部電晶體級，共 11362 顆）。理想 array 版在 13.77 µs `AMS PASS`；電晶體版（`wfbc` = 400n、`wpg` = 120n）已跑完，log 待記錄。Alex 11/18 同意每列一條 CUTB，也確認 PUF 下拉的規格；`puf_pulldown` 還要畫。說明：`reports/tb_mem_ams/README.md`（另有中文版）。以下是 11/16 以前的狀態。11/11（Hans）：`rtl/periph_ctrl.v`（hans 分支）加上 PUF_EVAL：7 種命令、11 個 phase（7 個一般 + 4 個 PUF）、`CTRL_Q[8:0]`、`W_HOLD`／`RET_HOLD`、`PF_LOCK`，WL 在 08 裡解碼。自我檢查 testbench 在 Questa PASS（每個 phase 1 拍，以及 2–3 拍的 `+define+SLOW`），另外故意做的 4 種 PUF 錯誤都抓得到。區塊合成腳本在 `scripts/periph_ctrl/`（還沒在 UG 跑；APR 跟 digital top 一起）。客製電路：WL buffer schematic 完成、初步功能驗證通過，待負載與時序驗證；11/12–11/13 寫入驅動、bitline precharge／equalize、weight-line buffer、CUTB 驅動、sense amp（StrongARM 型）的 schematic 都完成，用集總電容測過功能（寫入驅動還沒有 PUF 的 BL = BLB = 0 模式）；全部還沒接真實負載、跑角落或畫 layout。11/16：CUTB 改成每列一條（提案，待 Alex 同意）：`puf_fbcut` 換成 `ws_fbcut[31:0]`，和 WL 同一個解碼，只切斷正在評估的那一列。phase 拍數都是暫定的 1 拍。說明文件：`reports/periph_ctrl/README.md`。",
      "en": "12/08 (Hans): all 7 custom cells (`wl_buffer`, `weight_line_buffer`, `cutb_driver`, `write_driver`, `bl_precharge`, `sense_amp`, `puf_pulldown`) have a single-cell layout, each Calibre DRC clean (0 results) and LVS CORRECT (11/26–12/08, `sense_amp` last); the `puf_pulldown` schematic is now in the report. Still to do: PEX, real loads, corners, the column / row strips and the memory macro. The PEX priority (sense amp first) and the metal-layer plan for the periphery (M1–M3 inside the cells, M4 and up left for the macro routing) are proposals for the team to confirm. Details: section 4, step 7 of `reports/periph_ctrl/README.md`. Status of 11/24 follows. 11/24 (Hans): the transistor-level AMS run of the memory part (`tb_mem_ams`: the periph_ctrl RTL plus Alex’s `weight_sram_array`, 16 `puf_pulldown`, DAMEM, Group MUX and DOMEM, 11398 transistors) ran the full 14 µs on 11/22: **`AMS PASS` at 13.77 µs**, with the PUF on all 32 rows, 32 weight writes and read-backs, all 8 dot products and the DOMEM correct. The write driver now has the enable transistors at the output (11/24, sizes unchanged); the `DIN` coupling into a high-Z bitline fell from about 97 / 77 mV to about 3 / 6 mV. Decided: `cutb_driver` keeps its size, the write-driver NMOS stays 1u + 1u, and the bitlines stay floating while idle. **periph_ctrl synthesized (11/24, DC, 5 ns): 2,489.8 µm², 164 flip-flops, setup met (+0.76 ns), RTL and post-synthesis simulation PASS**; 311 hold violations (at most −0.05 ns), all on paths from the block’s input ports under the placeholder 0 ns minimum input delay; the real hold check is the `digital_top` APR. The first post-synthesis simulation failed: the RTL lacked `// synopsys sync_set_reset \"RST_N\"` (every other team RTL file has it), so DC merged the synchronous reset into the `PH_COUNT` logic and the power-up X never cleared in the gate-level simulation; with the pragma it passes. Next: rerun `tb_mem_ams` with the new write driver, and the layout of the custom periphery (`reports/periph_ctrl/README.md` section 4). Status of 11/18 follows. 11/18 (Hans): the whole memory part is simulated together in Virtuoso AMS (`tb_mem_ams`: the periph_ctrl RTL plus 09 / 10 / Group MUX / 12 all at transistor level, 11362 transistors). With ideal arrays: `AMS PASS` at 13.77 µs; the transistor-level run (`wfbc` = 400n, `wpg` = 120n) has finished, log still to be recorded. On 11/18 Alex agreed to one CUTB per row and confirmed the PUF pull-down spec; `puf_pulldown` is still to be drawn. Write-up: `reports/tb_mem_ams/README.md` (Chinese version alongside). Status up to 11/16 follows. 11/11 (Hans): `rtl/periph_ctrl.v` (hans branch) now has PUF_EVAL: 7 commands, 11 phases (7 normal + 4 PUF), `CTRL_Q[8:0]`, `W_HOLD`/`RET_HOLD`, `PF_LOCK`, with the WL decode inside 08. The self-checking testbench passes in Questa (1 clock per phase, and 2–3 clocks with `+define+SLOW`) and catches four deliberately injected PUF bugs. Block synthesis scripts are in `scripts/periph_ctrl/` (not yet run on UG; APR goes with the digital top). Custom circuits: the WL buffer schematic is done and passes a first functional check, with loaded and timing verification next; on 11/12–11/13 the write driver, bitline precharge/equalize, weight-line buffer, CUTB driver and a StrongARM-style sense amp were drawn and pass functional tests with lumped capacitors (the write driver has no PUF BL = BLB = 0 mode yet); none has real loads, corners or layout yet. On 11/16 CUTB became one line per row (proposal, Alex to agree): `puf_fbcut` is replaced by `ws_fbcut[31:0]`, decoded like the WL, so only the row under evaluation is cut. Every phase is a 1-clock placeholder. Write-up: `reports/periph_ctrl/README.md`."
    }
  },
  "changed": [
    {
      "zh": "11/19–11/24（Hans）：(1) Alex 的時間表（兩版，schematic 級）：Weight SRAM 每個 phase 1 拍都夠，`T_*` 不變；WL0 3.2 fF、每列 CUTB0 8.1 fF；write driver 下拉 ≥ 300n 就夠；Monte Carlo 下仍遠小於 5 ns，不需要 Write Reset。(2) `tb_mem_ams` 改用 Alex 的 `weight_sram_array`（每列一條 CUTB、寬度固定）和 16 個 `puf_pulldown`，電晶體版 11/22 跑到 14 µs，13.77 µs `AMS PASS`；nominal 模擬沒有 mismatch，每列 16 個 PUF 位元相同，列和列之間有差。(3) write driver：enable 電晶體移到輸出端（只對調 gate），`tb_write_driver` 重跑通過，DIN 耦合約 97／77 mV → 3／6 mV。(4) 決定：`cutb_driver` 維持原尺寸（它也推 `PRE_B`）、NMOS 維持 1u + 1u、閒置時 bitline 浮接（PREP 一拍 5 ns，只需要 133 ps）。(5) periph_ctrl 合成：2,489.8 µm²、164 個 flip-flop、setup +0.76 ns，合成後模擬 PASS（補上 `sync_set_reset` pragma 之後）；311 條 hold 違規都在 block 輸入路徑上，等 `digital_top` APR 處理。(6) 合成與 layout 的待辦清單：`reports/periph_ctrl/README.md` 第 4 節。",
      "en": "11/19–11/24 (Hans): (1) Alex’s timing table (two versions, schematic level): every Weight SRAM phase fits in 1 clock, so `T_*` stay; WL0 3.2 fF, CUTB0 8.1 fF per row; a write-driver pull-down ≥ 300n is enough; Monte Carlo worst cases stay far below 5 ns, and no Write Reset is needed. (2) `tb_mem_ams` now uses Alex’s `weight_sram_array` (one CUTB per row, fixed widths) and 16 `puf_pulldown`; the transistor-level run reached 14 µs on 11/22 with `AMS PASS` at 13.77 µs. Without mismatch the 16 PUF bits of a row are equal, while rows differ. (3) Write driver: enable transistors moved to the output (gates swapped); `tb_write_driver` passes again and the DIN coupling fell from about 97 / 77 mV to 3 / 6 mV. (4) Decided: `cutb_driver` keeps its size (it also drives `PRE_B`), the NMOS stays 1u + 1u, and the bitlines float while idle (one 5 ns PREP against 133 ps needed). (5) periph_ctrl synthesis: 2,489.8 µm², 164 flip-flops, setup +0.76 ns, post-synthesis simulation PASS (after adding the `sync_set_reset` pragma); the 311 hold violations are all on block input paths and are left to the `digital_top` APR. (6) To-do list for synthesis and layout: section 4 of `reports/periph_ctrl/README.md`."
    },
    {
      "zh": "11/17–11/18（Hans）：AMS 整合模擬與 Alex 的回覆。`tb_mem_ams`（`tb/periph_ctrl/ams/`，SKILL 自動建）把 periph_ctrl RTL 接到電晶體級的 Weight SRAM（Alex 的 `fbc8t`）、DAMEM（Irene）、Group MUX（Ana）、DOMEM 和全部 B08 客製周邊。理想 array 版 13.77 µs `AMS PASS`，電晶體版已跑完。0–6 µs 的波形顯示：控制順序照 RTL 傳到電晶體、每次只有一列 WL／CUTB；沒有下拉時 PF_EVAL 會把上一次讀出的值寫進下一列，所以 PUF 位元全一樣；指令之間 bitline 浮接。Alex 11/18：400n／120n 定案（會寫進 `fbc8t`）、CUTB 每列一條（他的 array 會改成 `CUTB<31:0>`）、BL／BLB 各一顆相同的下拉 NMOS（W ≥ 480n、鏡像對稱、PF_HOLD 時關掉，RTL 已符合）；讀寫時間表他在做。另外讀 schematic 發現：write driver 的串聯是資料管接輸出端，PUF 時 BL、BLB 的負載和殘留電荷不一樣（提案：把 enable 管換到輸出端）。",
      "en": "11/17–11/18 (Hans): AMS integration and Alex’s answers. `tb_mem_ams` (`tb/periph_ctrl/ams/`, built by SKILL) connects the periph_ctrl RTL to the transistor-level Weight SRAM (Alex’s `fbc8t`), DAMEM (Irene), Group MUX (Ana), DOMEM and all the B08 custom periphery. Ideal arrays: `AMS PASS` at 13.77 µs; the transistor-level run has finished. The 0–6 µs waveform shows the control sequence reaching the transistors as in the RTL, one WL / CUTB row at a time; without pull-downs PF_EVAL writes the previous read into the next row, so every PUF bit is the same; bitlines float between commands. Alex on 11/18: 400n / 120n are final (he writes them into `fbc8t`), CUTB is per row (his array will take `CUTB<31:0>`), one identical pull-down NMOS on each of BL and BLB (W ≥ 480n, mirror-symmetric, off in PF_HOLD, which the RTL already does); he is preparing the timing table. Also found from the schematic: the write driver stacks put the data transistor at the output, so during PUF BL and BLB see different loads and leftover charge (proposal: move the enable transistor to the output)."
    },
    {
      "zh": "11/16（Hans 提案，待 Alex 同意；11/18 Alex 已同意）：CUTB 從一條改成每列一條。periph_ctrl 的輸出 `puf_fbcut`（1 bit）換成 `ws_fbcut[31:0]`（one-hot0，`= (is_ws && fbcut) ? (1 << m_addr) : 0`，和 `ws_wl` 同一個解碼）；custom 每列一個反相驅動，`CUTB<i>` = NOT `ws_fbcut[i]`。好處：每條 CUTB 只帶一列 16 個 cell（原本 512 個，約小 32 倍），邊緣快得多；PUF_EVAL 時只切斷被評估的那一列，其他 31 列回授一直接著，不再靠節點電容保持資料，PF phase 拉長也沒關係。不變的：PUF phase 順序、`puf_eval`、PUF_EVAL 15 拍、reset／scan 時每列 CUTB 都是 1。testbench 加三個每拍檢查（one-hot0、只切被選到的列、`puf_eval` 只在已切斷的列），兩種模式都 PASS，故意做的三種 CUTB 錯誤都抓得到；AMS testbench 也改成 32 個 `cutb_driver`。還要 Alex：同意、在 Weight SRAM layout 裡讓 CUTB 每列橫向走線、更新 weight-sram.js 和 puf.js。",
      "en": "11/16 (Hans’s proposal, Alex to agree; Alex agreed on 11/18): CUTB goes from one line to one line per row. periph_ctrl’s output `puf_fbcut` (1 bit) becomes `ws_fbcut[31:0]` (one-hot0, `= (is_ws && fbcut) ? (1 << m_addr) : 0`, the same decode as `ws_wl`); the custom side has one inverting driver per row, `CUTB<i>` = NOT `ws_fbcut[i]`. Gains: each CUTB line carries one row of 16 cells instead of 512 (about 32 times less load), so its edges are much faster; PUF_EVAL cuts only the row being evaluated, so the other 31 rows keep their feedback and never hold data on node capacitance, and longer PF phases no longer matter. Unchanged: the PUF phase order, `puf_eval`, the 15-clock PUF_EVAL, and CUTB = 1 on every row in reset and scan. The testbench adds three per-clock checks (one-hot0, only the addressed row, `puf_eval` only on a cut row); both modes pass and three injected CUTB bugs are caught; the AMS testbench now has 32 `cutb_driver`s. Still needed from Alex: agreement, a horizontal CUTB line per row in the Weight SRAM layout, and updates to weight-sram.js and puf.js."
    },
    {
      "zh": "11/12–11/13（Hans）：其餘客製電路的 schematic 完成，都只用集總電容測功能：bitline precharge／equalize（3 顆 1 µm PMOS，`PRE_B` 低電位有效，所以 `ws_pre`／`dm_pre` 要先經過一個反相器）；precharge 和寫入驅動接在同一對 BL／BLB 上測（先 precharge、寫 0、放開、再 precharge，兩者不打架）；weight-line buffer（兩級反相器，尺寸和 WL buffer 一樣）；CUTB 驅動（三級反相器，CUTB = NOT `puf_fbcut`，負載用 ADE 變數 `cload`）；sense amp（15 顆電晶體的 StrongARM 型 latch，BL = 1.00 V、BLB = 0.95 V 時 `DOUT` = 1，`SAE` 降下時輸出歸 0，所以要在 CAPTURE 結束那一拍取樣，periph_ctrl 本來就是這樣）。還沒做：真實負載、角落、反向與最小 ΔV、Monte Carlo offset；DOMEM 若是單端讀取埠，差動 sense amp 要另外處理。說明在 `reports/periph_ctrl/README.md` 第 5.3 節。",
      "en": "11/12–11/13 (Hans): schematics for the remaining custom circuits, all tested only with lumped capacitors: bitline precharge/equalize (three 1 µm PMOS; `PRE_B` is active low, so `ws_pre`/`dm_pre` need an inverter); precharge plus write driver on one BL/BLB pair (precharge, write 0, release, precharge again, without fighting); weight-line buffer (two inverters, same sizes as the WL buffer); CUTB driver (three inverters, CUTB = NOT `puf_fbcut`, load set by the ADE variable `cload`); sense amp (15-transistor StrongARM-style latch: `DOUT` = 1 for BL = 1.00 V, BLB = 0.95 V; outputs reset when `SAE` falls, so data is sampled on the edge that leaves CAPTURE, as periph_ctrl already does). Still to do: real loads, corners, the opposite polarity and minimum ΔV, Monte Carlo offset; a single-ended DOMEM read port would need something other than this differential sense amp. Write-up: section 5.3 of `reports/periph_ctrl/README.md`."
    },
    {
      "zh": "11/12（Hans）：寫入驅動 schematic（`write_driver`）：DIN、WE 各一個反相器，BL、BLB 各一個三態反相器（P 2 µm × 2 串聯、N 1 µm × 2 串聯，L 60 nm），WE = 1 時 BL = DIN、BLB = DIN_B，WE = 0 時高阻抗。20 fF 負載下三項測試通過：WE = 1 跟著 DIN 全擺幅；WE = 0 不拉 BL／BLB（DIN 切換時只有幾十 mV 的耦合）；寫入相反值後 WE 放開，線回到原本電位。還沒做：真實 bitline 與 cell 負載、角落、Weight SRAM 那一份要的 PUF 模式（BL = BLB = 0，提案：BL、BLB 各加一顆相同、由 `puf_eval` 控制的 NMOS 下拉，待 Alex 確認）。說明在 `reports/periph_ctrl/README.md` 第 5.3 節。",
      "en": "11/12 (Hans): write driver schematic (`write_driver`): one inverter each for DIN and WE, and a tri-state inverter each for BL and BLB (P 2 µm × 2 in series, N 1 µm × 2 in series, L 60 nm); WE = 1 gives BL = DIN and BLB = DIN_B, WE = 0 is high-Z. Three tests pass with 20 fF loads: with WE = 1 the lines follow DIN rail to rail; with WE = 0 they are not pulled (only tens of mV of coupling on DIN edges); after writing the opposite value, WE falls and the lines return. Still to do: real bitline and cell load, corners, and the PUF mode the Weight SRAM copy needs (BL = BLB = 0; proposal: one identical NMOS pull-down on each of BL and BLB gated by `puf_eval`, to confirm with Alex). Write-up: section 5.3 of `reports/periph_ctrl/README.md`."
    },
    {
      "zh": "11/11（Hans）：PUF_EVAL 照第 1、2 項做進 RTL：4 個 PUF phase（PF_CUT → PF_EVAL → PF_HOLD → PF_JOIN）後接一般讀取；新輸出 `puf_fbcut`、`puf_eval`；新參數 `T_WS_PF`；PUF 值放 `RET_HOLD[15:0]`、不進 `W_HOLD`，收下時清 `W_VALID`；`PF_LOCK` 擋住非 PUF 命令之後的 PUF_EVAL。儲存從 157 + CW 變 160 + CW。PUF_EVAL 共 15 拍（含 07 的 REQ、RESP）。phase 順序照 Ana 的提案，還要 Irene 確認。WL buffer schematic 完成、初步功能驗證通過。",
      "en": "11/11 (Hans): PUF_EVAL added to the RTL per tasks 1–2: four PUF phases (PF_CUT → PF_EVAL → PF_HOLD → PF_JOIN) before a normal read; new outputs `puf_fbcut`, `puf_eval`; new parameter `T_WS_PF`; the PUF bits go to `RET_HOLD[15:0]`, never `W_HOLD`, and accepting the command clears `W_VALID`; `PF_LOCK` rejects PUF_EVAL after any other command. Storage grows from 157 + CW to 160 + CW. PUF_EVAL takes 15 clocks including 07’s REQ and RESP. The phase order follows Ana’s proposal and still needs Irene’s confirmation. WL buffer schematic done; first functional check passes."
    },
    {
      "zh": "11/11（Ana）：網頁照 Hans 11/10 的 periph_ctrl.v 更新：狀態、程式的接腳、訊號表（WL 在 08 解碼成 `ws_wl[31:0]`、`da_wwl[15:0]`、`dm_wwl`／`dm_rwl[15:0]`，不再分開給位址和致能；`da_eval` 取代 `da_compute`，多一條 `da_pre`；寫入資料不經 periph_ctrl，頂層把 07 的 `m_wdata` 直接接到三組寫入驅動）。",
      "en": "11/11 (Ana): page updated to Hans’s 11/10 periph_ctrl.v: status, code ports and signal table (08 decodes the WLs into `ws_wl[31:0]`, `da_wwl[15:0]`, `dm_wwl`/`dm_rwl[15:0]` instead of an address plus enable; `da_eval` replaces `da_compute` and `da_pre` is added; write data skips periph_ctrl, as the top wires 07’s `m_wdata` straight to the three write drivers)."
    },
    {
      "zh": "11/11（Ana 提案，待 Hans、Irene 確認）：定位寫清楚——08 是掌管記憶體電路的周邊，只收 07 的命令。加一種命令 PUF_EVAL（target WS、op 11）：開機時 PUF 經 07 讀 Weight SRAM 的 PUF 值，08 照 weight-sram 頁的順序操作 cell（切斷回授 → 開 WL、BL = BLB = 0 → 關 WL → 接回 → 一般讀取）。Hans 11/10 的 periph_ctrl.v 只有 6 種命令，還沒有這一種。",
      "en": "11/11 (Ana’s proposal, Hans and Irene to confirm): the role is now explicit — 08 is the periphery that runs the memory circuits and takes commands only from 07. One more command, PUF_EVAL (target WS, op 11): at power-up the PUF reads the weight SRAM’s PUF values through 07, and 08 runs the cell sequence from the weight-SRAM page (cut the feedback → WL on with BL = BLB = 0 → WL off → reconnect → normal read). Hans’s 11/10 periph_ctrl.v has the 6 other commands but not this one."
    },
    {
      "zh": "10/26：恢復 raw256 → Group MUX128 → 16×8-bit CCU；其他新介面保留。",
      "en": "10/26: restore raw256 → Group MUX128 → 16×8-bit CCU; preserve compatible newer interfaces."
    }
  ],
  "name": {
    "zh": "08 WL drivers, pulse sequencing and memory periphery",
    "en": "08 WL drivers, pulse sequencing and memory periphery"
  },
  "short": {
    "zh": "08 WL/周邊",
    "en": "08 WL / periphery"
  },
  "oneLine": {
    "zh": "掌管記憶體電路的周邊：把 07 的每一筆命令照拍數打開、關掉字線、寫入驅動、precharge 和 sense amp，並把讀出的資料暫存起來交回 07（W_HOLD16 推 weight line，RET_HOLD128 抓 Group MUX 的輸出）。",
    "en": "The periphery that runs the memory circuits: for each command from 07 it turns the wordlines, write drivers, precharge and sense amps on and off on a fixed clock count, and holds the read data for 07 (W_HOLD16 drives the weight lines, RET_HOLD128 captures the Group MUX output)."
  },
  "tasks": [
    {
      "zh": "11/11：加命令 PUF_EVAL（target 00、op 11、addr = row）。讀取前多 4 個階段：PF_CUT（`puf_fbcut` = 1，CUTB = 0）→ PF_EVAL（開 `ws_wl`，`puf_eval` = 1 讓寫入驅動 BL、BLB 同時拉 0；`ws_wdrv_en` 不開）→ PF_HOLD（先關 WL）→ PF_JOIN（`puf_fbcut` = 0，接回），再接原本的 PREP…CAPTURE。拍數多一組 `T_WS_PF`，先每階段 1 拍，之後照 Alex 的模擬改（CUTB 低 1.4 ns、WL 1.0 ns）。CTRL_Q 從 7 bit 變 9 bit。（11/11 Hans 完成：`rtl/periph_ctrl.v`，hans 分支）（11/16：`puf_fbcut` 改成每列一條 `ws_fbcut[31:0]`，見修改紀錄）",
      "en": "11/11: add the command PUF_EVAL (target 00, op 11, addr = row). Four phases before the read: PF_CUT (`puf_fbcut` = 1, CUTB = 0) → PF_EVAL (`ws_wl` on, `puf_eval` = 1 so the write drivers pull BL and BLB both low; `ws_wdrv_en` stays off) → PF_HOLD (WL off first) → PF_JOIN (`puf_fbcut` = 0, reconnect), then the usual PREP…CAPTURE. One more duration table `T_WS_PF`, 1 clock per phase for now, later from Alex’s simulation (CUTB low 1.4 ns, WL 1.0 ns). CTRL_Q grows from 7 to 9 bits. (Done by Hans on 11/11: `rtl/periph_ctrl.v`, hans branch) (11/16: `puf_fbcut` became the per-row `ws_fbcut[31:0]`, see the change log)",
      "done": true
    },
    {
      "zh": "11/11：PUF_EVAL 讀出的 16 bit 存 `RET_HOLD[15:0]`，`m_rdata` 回 `{112'b0, RET_HOLD[15:0]}`（不要寫進 W_HOLD）；接受 PUF_EVAL 時清 `W_VALID`（那一列被洗掉）。建議加 1 bit `PF_LOCK`：收過任何非 PUF 命令之後 PUF_EVAL 一律報錯，只有 reset 能解開（07 也會擋，兩層保險）。testbench 加：階段順序、W_VALID 被清、上鎖後報錯、op 11 配其他 target 不合法。（11/11 Hans 完成，含 `PF_LOCK` 和上述 testbench 檢查）",
      "en": "11/11: PUF_EVAL keeps its 16 bits in `RET_HOLD[15:0]` and returns `{112'b0, RET_HOLD[15:0]}` on `m_rdata` (never into W_HOLD); accepting PUF_EVAL clears `W_VALID` (the row is wiped). Suggested: a 1-bit `PF_LOCK` — after any non-PUF command, PUF_EVAL always errors until reset (07 blocks it too, so there are two locks). Testbench: phase order, W_VALID cleared, error after the lock, op 11 with any other target is illegal. (Done by Hans on 11/11, including `PF_LOCK` and these testbench checks)",
      "done": true
    },
    {
      "zh": "行為 Verilog：`PH_STATE[3:0]`（11 狀態）、`PH_COUNT[CW-1:0]`、暫存的 `CTRL_Q[6:0]` = {CAP, EVAL, SAE, RWL, WWL, WDRV, PRE}；duration 用符號常數，先接陣列 stub 測排序。（11/10 Hans 完成：`rtl/periph_ctrl.v`、`tb/periph_ctrl/`，hans 分支）（11/11 加 PUF_EVAL 後：15 個狀態、`CTRL_Q[8:0]`）",
      "en": "Behavioural Verilog: `PH_STATE[3:0]` (11 states), `PH_COUNT[CW-1:0]`, registered `CTRL_Q[6:0]` = {CAP, EVAL, SAE, RWL, WWL, WDRV, PRE}; symbolic durations and array stubs to test sequencing first. (Done by Hans on 11/10: `rtl/periph_ctrl.v`, `tb/periph_ctrl/`, hans branch) (After PUF_EVAL on 11/11: 15 states, `CTRL_Q[8:0]`)",
      "done": true
    },
    {
      "zh": "`W_HOLD[15:0]`＋`W_VALID`：Weight READ 的 CAPTURE 存入；16 個實體 buffer 驅動 `weight_lines[k]`（每條經 TG 推 16 個 cell 的 DOUT，加走線）。Weight WRITE、reset、錯誤會清 W_VALID。（RTL 部分 11/10 已寫在 periph_ctrl.v；16 個實體 buffer 還沒做）",
      "en": "`W_HOLD[15:0]` + `W_VALID`: loaded at the Weight READ CAPTURE; 16 physical buffers drive `weight_lines[k]` (each drives 16 cells’ DOUT through their TGs, plus wire). Weight WRITE, reset and errors clear W_VALID. (The RTL part is in the 11/10 periph_ctrl.v; the 16 physical buffers are not built yet)",
      "done": false
    },
    {
      "zh": "`RET_HOLD[127:0]`：DOMEM READ／DAMEM COMPUTE 在**關掉 evaluation／sensing 之前** capture，保持到 cleanup 和 CI 接受。（RTL 部分 11/10 完成：在 CAPTURE 那拍存，testbench 的陣列模型在 sense／eval 窗外輸出 X，抓錯拍會失敗）",
      "en": "`RET_HOLD[127:0]`: DOMEM READ / DAMEM COMPUTE capture **before** evaluation/sensing turns off, held through cleanup and CI acceptance. (RTL part done on 11/10: captured in CAPTURE; the testbench's array models output X outside the sense/eval window, so a wrong capture clock fails)",
      "done": true
    },
    {
      "zh": "客製電路：WL buffer、寫入驅動、precharge／equalization、sense、capture／restoration；跟三塊記憶體的頁面對齊（同一組實體，不要做兩份）。（11/11：WL buffer schematic 完成、初步功能驗證通過，待負載與時序驗證。11/12：寫入驅動 schematic 完成，20 fF 負載下驅動／高阻抗／放開測試通過，還缺 PUF 的 BL = BLB = 0 模式。11/12–11/13：precharge／equalize、weight-line buffer、CUTB 驅動、sense amp 的 schematic 完成，集總電容下功能正確。全部還缺真實負載、角落和 layout）",
      "en": "Custom circuits: WL buffers, write drivers, precharge/equalization, sensing, capture/restoration—aligned with the three memory sheets (one physical set, not two). (11/11: WL buffer schematic done, first functional check passes; loaded and timing verification next. 11/12: write driver schematic done; drive, high-Z and release tests pass with 20 fF loads; the PUF BL = BLB = 0 mode is still missing. 11/12–11/13: precharge/equalize, weight-line buffer, CUTB driver and sense amp schematics done and functional with lumped capacitors. All still need real loads, corners and layout)",
      "done": false
    },
    {
      "zh": "AMS 整合模擬：periph_ctrl RTL 接上電晶體級的 09／10／Group MUX／12 和全部 B08 周邊（`tb_mem_ams`）。（11/17 Hans 完成：理想 array 版 `AMS PASS`，電晶體版已跑完；說明在 `reports/tb_mem_ams/README.md`）（11/22：電晶體版跑到 14 µs，13.77 µs `AMS PASS`，用 Alex 的 array 和 16 個 `puf_pulldown`。）",
      "en": "AMS integration: the periph_ctrl RTL with the transistor-level 09 / 10 / Group MUX / 12 and all B08 periphery (`tb_mem_ams`). (Done by Hans on 11/17: `AMS PASS` with ideal arrays, transistor-level run finished; write-up in `reports/tb_mem_ams/README.md`) (11/22: transistor-level run to 14 µs, `AMS PASS` at 13.77 µs, with Alex’s array and 16 `puf_pulldown`.)",
      "done": true
    },
    {
      "zh": "畫 `puf_pulldown`（只給 Weight SRAM 用）：BL、BLB 各一顆 `nch_mac`，W = 480n、L = 60n，gate 接 `puf_eval`，兩顆完全一樣、layout 鏡像對稱（11/18 和 Alex 確認）。畫好後用 AMS 確認每列的 PUF 不再一樣，並讓 Alex 在上面跑 mismatch Monte Carlo。（11/19：schematic 和 symbol 完成，`tb_mem_ams` 裡 16 個都接上，電晶體版 AMS PASS；layout 在最後一項。）",
      "en": "Draw `puf_pulldown` (Weight SRAM only): one `nch_mac` on each of BL and BLB, W = 480n, L = 60n, gated by `puf_eval`, the two identical and mirror-symmetric in layout (agreed with Alex on 11/18). Then check in AMS that the PUF rows differ, and let Alex run a mismatch Monte Carlo on it. (11/19: schematic and symbol done, all 16 wired in `tb_mem_ams`, transistor-level AMS passes; layout is part of the last task.)",
      "done": true
    },
    {
      "zh": "提案：write driver 把每組串聯的 enable 管換到輸出端、資料管換到電源端（gate 對調，尺寸不變），讓 WE = 0 時 BL、BLB 的負載對稱、不受 DIN 影響。PUF 對兩邊對稱很敏感（Alex）。（11/24 完成：`tb_write_driver` 重跑通過，DIN 耦合到 high-Z bitline 約 97／77 mV → 3／6 mV；`reports/periph_ctrl/README.md` 第 5.3 節。）",
      "en": "Proposal: in the write driver, put the enable transistor of each stack at the output and the data transistor at the rail (swap the gates; sizes unchanged), so that with WE = 0 BL and BLB see the same load whatever DIN is. The PUF is sensitive to that symmetry (Alex). (Done 11/24: `tb_write_driver` passes again, DIN coupling into a high-Z bitline about 97 / 77 mV → 3 / 6 mV; section 5.3 of `reports/periph_ctrl/README.md`.)",
      "done": true
    },
    {
      "zh": "量測下表每一項（含有負載的線、角落、mismatch），解出一個共同 Tclk＋整數 phase 數，**同時**滿足最小和最大視窗；解不出來再加最小的局部脈衝整形。（11/19：Alex 的 Weight SRAM 陣列時間表，schematic 級、還沒 PEX，最慢的 corner 是 SS／0.85 V／27 °C：precharge 133 ps、bitline 拉開 100 mV 要 80 ps、寫入 32 ps、PF_EVAL 313 ps，都遠小於 5 ns，所以 Weight SRAM 的 phase 全部維持 1 拍。第二版加上負載和 Monte Carlo：WL0 3.2 fF、每列 CUTB0 8.1 fF（`cutb_driver` 仍維持原尺寸，取最大驅動能力），write driver 下拉 ≥ 300n 就夠（我們的約 500n），Monte Carlo 最差仍遠小於 5 ns，不需要 Write Reset。還要等 PEX、我們自己的 buffer 和 sense amp 延遲，以及 DOMEM／DAMEM 的數字。細節在 `reports/periph_ctrl/README.md` 第 4 節第 5 步）",
      "en": "Measure every entry in the characterization plan (loaded lines, corners, mismatch) and solve one common Tclk + integer phase counts that meet **both** minimum and maximum windows; only if none exists, add the smallest local pulse shaping. (11/19: Alex’s Weight SRAM array timing table, schematic level without PEX, slowest corner SS/0.85 V/27 °C: precharge 133 ps, 100 mV of bitline split in 80 ps, write 32 ps, PF_EVAL 313 ps, all far below 5 ns, so every Weight SRAM phase stays at 1 clock. The second version adds loads and Monte Carlo: WL0 3.2 fF, CUTB0 8.1 fF per row (`cutb_driver` keeps its size for the strongest drive), a write-driver pull-down ≥ 300n is enough (ours is about 500n), Monte Carlo worst cases stay far below 5 ns, and no Write Reset is needed. Still waiting for PEX, our own buffer and sense amp delays, and the DOMEM/DAMEM numbers. Details: section 4 (step 5) of `reports/periph_ctrl/README.md`)",
      "done": false
    },
    {
      "zh": "RTL assertion：一個請求一個完成、一次 capture、共用路徑上 PRE 不和寫入／存取重疊、每個 target 的 WL onehot0、未選陣列不動、WL 降下後寫入資料還在、p 運算期間 W_HOLD 不變、回應保持時存取控制全關、權重 capture 前不能 COMPUTE。（11/10–11/11：除了「一次 capture」，其他都已寫成 testbench 每拍的檢查，不是 SVA）",
      "en": "RTL assertions: one request one completion, one capture, no PRE with active write/access on a shared path, onehot0 WL per target, non-selected arrays inactive, write data held after WL falls, W_HOLD stable through word capture/response, access controls off while a response is held, no COMPUTE before weight capture. (11/10–11/11: all except “one capture” are per-clock testbench checks, not SVA)",
      "done": false
    },
    {
      "zh": "區塊合成（課程 flow，`scripts/periph_ctrl/`）：合成、看報告、合成後模擬；之後在 `digital_top` 裡檢查 periph_ctrl 的路徑和記憶體 pin 的順序。（11/24：DC、5 ns，2,489.8 µm²、164 個 flip-flop、setup +0.76 ns MET，RTL 和合成後模擬 PASS；311 條 hold 違規都在 block 輸入路徑上，交給 `digital_top` APR。`digital_top` 裡的檢查還要和 Jiawei 一起做。）",
      "en": "Block synthesis (course flow, `scripts/periph_ctrl/`): synthesize, read the reports, post-synthesis simulation; then check the periph_ctrl paths and the memory pin order inside `digital_top`. (11/24: DC, 5 ns, 2,489.8 µm², 164 flip-flops, setup +0.76 ns met, RTL and post-synthesis simulation PASS; 311 hold violations, all on block input paths, left to the `digital_top` APR. The checks inside `digital_top` are still to do with Jiawei.)",
      "done": true
    },
    {
      "zh": "Layout／post-layout：客製電路 DRC/LVS、抽出有負載的線，重新量時間並更新 phase 常數。（11/24：完整的待辦清單、各 cell 份數和要對齊的 pitch 在 `reports/periph_ctrl/README.md` 第 4 節第 7 步。12/08：7 個 cell 的單 cell layout 都 DRC／LVS clean；PEX、strip 和 macro 還沒做。）",
      "en": "Layout/post-layout: DRC/LVS for the custom circuits, extract loaded nets, re-measure timing and update the phase constants. (11/24: the full to-do list, copy counts and pitches are in section 4 (step 7) of `reports/periph_ctrl/README.md`. 12/08: all 7 single-cell layouts are DRC/LVS clean; PEX, the strips and the macro are still to do.)",
      "done": false
    },
    {
      "zh": "10/26：檢查128-bit資料與 group/q metadata、沒有bit p迴圈，NAND極性和修正只做一次。（11/10 RTL 層級完成：testbench 跑 8 個完整 U8×S8 點積，經 NAND／Group MUX 路徑和 CCU 遞迴，和直接相乘比對一致）",
      "en": "10/26: verify128-bit data with group/q metadata, no bit-p loop, NAND polarity and exactly one correction. (Done at RTL level on 11/10: the testbench runs eight full U8×S8 dot products through the NAND/Group MUX path and the CCU recurrence and matches the direct sum)",
      "done": true
    }
  ],
  "deliver": [
    {
      "zh": "`periph_ctrl.v`（phase FSM、計數器、CTRL_Q、W_HOLD、RET_HOLD、握手）和測試平台。",
      "en": "`periph_ctrl.v` (phase FSM, counter, CTRL_Q, W_HOLD, RET_HOLD, handshake) and its testbench."
    },
    {
      "zh": "WL／寫入／precharge／sense 電路的 GDS、LEF、SPICE；量測表與選定的 Tclk 和 phase 數。",
      "en": "GDS, LEF, SPICE for the WL/write/precharge/sense circuits; the measurement table and the chosen Tclk and phase counts."
    }
  ],
  "questions": [
    {
      "zh": "網頁的程式只列 periph_ctrl.v 的參數和接腳；完整檔案是 `rtl/periph_ctrl.v`，testbench 在 `tb/periph_ctrl/`（AMS 在 `tb/periph_ctrl/ams/`），說明在 `reports/periph_ctrl/README.md` 和 `reports/tb_mem_ams/README.md`（11/18 合進 main）。phase 拍數都是暫定的 1 拍：`T_WS_RD`／`T_WS_WR` 等 Alex 帶 bitline 負載的時間表（0.85／1.0 V、TT／SS、27／85 °C）再定；`T_WS_PF` = 16'h1111 註冊後不能再改。",
      "en": "The page shows only the parameters and ports of periph_ctrl.v; the full file is `rtl/periph_ctrl.v`, its testbench is in `tb/periph_ctrl/` (AMS in `tb/periph_ctrl/ams/`), and the write-ups are `reports/periph_ctrl/README.md` and `reports/tb_mem_ams/README.md` (merged into main on 11/18). Every phase count is a 1-clock placeholder: `T_WS_RD` / `T_WS_WR` wait for Alex’s loaded timing table (0.85 / 1.0 V, TT / SS, 27 / 85 °C); `T_WS_PF` = 16'h1111 must not change after enrollment."
    },
    {
      "zh": "11/11：Hans 的 README 寫整顆晶片的數位部分（含 periph_ctrl）會合成一個 digital top 一起 APR。確定的話，08 的控制邏輯在 digital top 裡，WL 驅動、寫入驅動、precharge、sense 是客製電路、放在記憶體旁邊；要決定 periph_ctrl 的擺放範圍，讓 weight line、WL 解碼和 128-bit 的 Group MUX 輸出不要拉太長。",
      "en": "11/11: Hans’s README says all digital logic (including periph_ctrl) becomes one digital top, synthesized and placed and routed together. If so, 08’s control logic sits in the digital top while the WL drivers, write drivers, precharge and sense amps are custom and sit by the arrays; a placement region for periph_ctrl is needed so the weight lines, WL decodes and the 128-bit Group MUX output stay short."
    }
  ],
  "floorplan": {
    "w": 440,
    "h": 180,
    "boxes": [
      {
        "x": 0,
        "y": 0,
        "w": 140,
        "h": 180,
        "k": "logic",
        "t": "phase FSM"
      },
      {
        "x": 150,
        "y": 0,
        "w": 140,
        "h": 80,
        "k": "logic",
        "t": "W_HOLD16"
      },
      {
        "x": 150,
        "y": 90,
        "w": 290,
        "h": 90,
        "k": "logic",
        "t": "RET_HOLD128"
      },
      {
        "x": 300,
        "y": 0,
        "w": 140,
        "h": 80,
        "k": "periph",
        "t": "local drivers"
      }
    ],
    "pins": [
      {
        "side": "left",
        "at": 0.3,
        "t": "CI command",
        "dir": "in"
      },
      {
        "side": "left",
        "at": 0.8,
        "t": "response128",
        "dir": "out"
      },
      {
        "side": "right",
        "at": 0.3,
        "t": "weight_lines16",
        "dir": "out"
      },
      {
        "side": "right",
        "at": 0.8,
        "t": "ccu_in128",
        "dir": "in"
      }
    ]
  },
  "tables": [
    {
      "title": {
        "zh": "驗證與合成（2026-11-24）",
        "en": "Verification and synthesis (2026-11-24)"
      },
      "head": [
        {
          "zh": "項目",
          "en": "Item"
        },
        {
          "zh": "結果",
          "en": "Result"
        }
      ],
      "rows": [
        [
          {
            "zh": "RTL",
            "en": "RTL"
          },
          {
            "zh": "`tb/periph_ctrl/tb_periph_ctrl.v`：Questa PASS（每個 phase 1 拍，和 `+define+SLOW`）；故意做的 PUF、CUTB 錯誤都抓得到",
            "en": "`tb/periph_ctrl/tb_periph_ctrl.v`: Questa PASS (1 clock per phase, and `+define+SLOW`); injected PUF and CUTB bugs are caught"
          }
        ],
        [
          {
            "zh": "合成（11/24，DC，WC，5 ns）",
            "en": "Synthesis (11/24, DC, WC, 5 ns)"
          },
          {
            "zh": "2,489.8 µm²（組合 1,309.0、時序 1,180.8）；164 個 flip-flop；setup +0.76 ns（MET）；RTL 和合成後模擬 PASS；hold 311 條違規、最多 −0.05 ns，全在 block 輸入 port 的路徑上（暫定的 0 ns 最小輸入延遲），由 `digital_top` APR 處理",
            "en": "2,489.8 µm² (combinational 1,309.0, sequential 1,180.8); 164 flip-flops; setup +0.76 ns (met); RTL and post-synthesis simulation PASS; hold: 311 violations, at most −0.05 ns, all on paths from the block’s input ports (placeholder 0 ns minimum input delay), left to the `digital_top` APR"
          }
        ],
        [
          {
            "zh": "記憶體 AMS（電晶體級）",
            "en": "Memory AMS (transistor level)"
          },
          {
            "zh": "`tb_mem_ams`，11398 顆電晶體：13.77 µs `AMS PASS`（11/22）",
            "en": "`tb_mem_ams`, 11398 transistors: `AMS PASS` at 13.77 µs (11/22)"
          }
        ],
        [
          {
            "zh": "整顆晶片（數位）",
            "en": "Whole chip (digital)"
          },
          {
            "zh": "Jiawei 的 `tb/full_chip_ams/ams/tb_chip_top.v`（`digital_top` ＋ 理想 `mem_arrays`）：PASS，148.85 µs",
            "en": "Jiawei’s `tb/full_chip_ams/ams/tb_chip_top.v` (`digital_top` + ideal `mem_arrays`): PASS, 148.85 µs"
          }
        ]
      ],
      "note": {
        "zh": "細節：`reports/periph_ctrl/README.md`（第 4、5 節）、`reports/tb_mem_ams/README.md`。",
        "en": "Details: `reports/periph_ctrl/README.md` (sections 4 and 5) and `reports/tb_mem_ams/README.md`."
      }
    }
  ],
  "code": "// periph_ctrl.v — parameters and ports from Hans's 11/16 RTL (hans branch: rtl/periph_ctrl.v, tb/periph_ctrl/).\n// Behavioural RTL + self-checking testbench pass in Questa, including PUF_EVAL; phase durations are 1-clock placeholders.\n// Write data does not pass through this block: the top wires cim_if.m_wdata straight to the three write drivers.\nmodule periph_ctrl #(\n  parameter integer CW = 4,                     // phase counter width; every duration must be 1..2^CW\n  // Phase durations in clocks, one nibble per phase: {RECOVER, RELEASE, SENSE, ACCESS, GAP, PREP}.\n  // CAPTURE is always 1 clock. SENSE is ignored for writes. Placeholders until characterization.\n  parameter [23:0] T_WS_RD = 24'h111111,        // also the read part of PUF_EVAL\n  parameter [23:0] T_WS_WR = 24'h111111,\n  parameter [23:0] T_DA_WR = 24'h111111,\n  parameter [23:0] T_DA_CP = 24'h111111,\n  parameter [23:0] T_DM_RD = 24'h111111,\n  parameter [23:0] T_DM_WR = 24'h111111,\n  // PUF phases, one nibble each: {PF_JOIN, PF_HOLD, PF_EVAL, PF_CUT}. Placeholders; Alex's cell\n  // simulation needs CUTB low for about 1.4 ns and WL on for about 1.0 ns.\n  parameter [15:0] T_WS_PF = 16'h1111\n)(\n  input  wire         CLK,\n  input  wire         RST_N,                    // synchronous, active-low (top-level synchronizer)\n  input  wire         TEST_SCAN,                // enter only while idle or in reset\n\n  // ---- CI side (cim_if.v) ----\n  input  wire         m_req_valid,              // ISSUE: one-clock offer\n  input  wire [1:0]   m_target,                 // held for the whole transaction\n  input  wire [1:0]   m_op,\n  input  wire [4:0]   m_addr,\n  output wire         m_req_ready,\n  output wire         m_idle,\n  output wire         m_rsp_valid,              // held in RESP until m_rsp_ready\n  output wire         m_rsp_error,\n  output wire         m_quiescent,              // recovery done, every qualifier off\n  output wire [127:0] m_rdata,                  // {112'b0, W_HOLD} | RET_HOLD | 0\n  input  wire         m_rsp_ready,\n\n  // ---- Weight SRAM local periphery (B09) ----\n  output wire [31:0]  ws_wl,                    // one-hot0 row wordline (read, write or PUF eval)\n  output wire         ws_pre,                   // bitline precharge / equalize\n  output wire         ws_sae,                   // sense enable\n  output wire         ws_wdrv_en,               // BL/BLB write drivers\n  output wire [31:0]  ws_fbcut,                 // one-hot0; 1 = cut row i's feedback (CUTB<i> = 0); PUF_EVAL only\n  output wire         puf_eval,                 // 1 = write drivers pull BL and BLB low; only while its WL row is cut\n  input  wire [15:0]  ws_sensed,                // sense-amp outputs, valid while ws_sae\n\n  // ---- DAMEM local periphery (B10) ----\n  output wire [15:0]  da_wwl,                   // one-hot0 write wordline\n  output wire         da_wdrv_en,\n  output wire         da_pre,                   // only if the 3T NAND path needs a precharge\n  output wire         da_eval,                  // compute window (da_compute); never writes storage\n  output wire [15:0]  weight_lines,             // W_HOLD through 16 buffers, masked if !W_VALID\n  output wire         grp_sel,                  // Group MUX select = held m_addr[0]\n  input  wire [127:0] ccu_in,                   // Group MUX output, valid while da_eval\n\n  // ---- DOMEM local periphery (B12) ----\n  output wire [15:0]  dm_wwl,                   // port-A write wordline\n  output wire [15:0]  dm_rwl,                   // port-B read wordline\n  output wire         dm_pre,                   // port-B precharge\n  output wire         dm_sae,\n  output wire         dm_wdrv_en,\n  input  wire [15:0]  dm_sensed\n);\n\n  // ---------------- encodings ----------------\n  localparam [1:0] TGT_WS = 2'b00, TGT_DA = 2'b01, TGT_DM = 2'b10;\n  localparam [1:0] OP_RD  = 2'b00, OP_WR  = 2'b01, OP_CP  = 2'b10, OP_PF = 2'b11;\n\n  localparam [3:0] BOOT = 4'd0, IDLE = 4'd1, PREP = 4'd2, GAP = 4'd3, ACCESS = 4'd4, SENSE = 4'd5,\n                   CAPTURE = 4'd6, RELEASE = 4'd7, RECOVER = 4'd8, RESP = 4'd9, HALT = 4'd10,\n                   PF_CUT = 4'd11, PF_EVAL = 4'd12, PF_HOLD = 4'd13, PF_JOIN = 4'd14;\n\n  // CTRL_Q bit positions: {PEVAL, FBCUT, CAP, EVAL, SAE, RWL, WWL, WDRV, PRE}\n  localparam integer B_PRE = 0, B_WDRV = 1, B_WWL = 2, B_RWL = 3, B_SAE = 4, B_EVAL = 5, B_CAP = 6,\n                     B_FBCUT = 7, B_PEVAL = 8;\n  // ... full file: rtl/periph_ctrl.v (hans branch); write-up: reports/periph_ctrl/README.md\nendmodule",
  "about": [
    {
      "zh": "RET_HOLD128 在 evaluation 關閉前 capture，RESP 保持到 CI 接受。",
      "en": "Capture RET_HOLD128 before evaluation cleanup; keep it stable until CI accepts RESP."
    },
    {
      "zh": "Weight/DOMEM READ只用低16位，其餘補0；COMPUTE保持全部128位。",
      "en": "For Weight/DOMEM READ, zero-fill upper112 bits; COMPUTE retains all128 bits."
    },
    {
      "zh": "W_HOLD 保持一個 plane 到該次 group word capture 和完成回應；沒有 p 迴圈。",
      "en": "W_HOLD retains a plane through group-word capture/completion; no p loop."
    },
    {
      "zh": "儲存成本 160 + CW bits（157 + CW，加上 2 個 PUF qualifier 和 `PF_LOCK`）。合成（11/24，CW = 4）：164 個 flip-flop、2,489.8 µm²。",
      "en": "Logical storage 160 + CW bits (157 + CW plus the two PUF qualifiers and `PF_LOCK`). Synthesized on 11/24 with CW = 4: 164 flip-flops, 2,489.8 µm²."
    }
  ],
  "widgets": [
    "link-timing"
  ],
  "signals": [
    {
      "name": "m_req_ready / m_idle",
      "w": "1 / 1",
      "from": "wl-driver",
      "to": "cim-interface",
      "zh": "在 IDLE、可以收一個請求。",
      "en": "In IDLE; one request can be accepted."
    },
    {
      "name": "m_rsp_valid / m_rsp_error / m_rdata",
      "w": "1 / 1 / 128",
      "from": "wl-driver",
      "to": "cim-interface",
      "zh": "保持狀態和128-bit payload；一般讀值用低16。",
      "en": "Held status plus128-bit payload; ordinary reads use the low16."
    },
    {
      "name": "m_quiescent",
      "w": "1",
      "from": "wl-driver",
      "to": "cim-interface",
      "zh": "recovery 做完、所有控制 qualifier 都關；回應可能還在保持。",
      "en": "Recovery done and all qualifiers off; a response may still be held."
    },
    {
      "name": "ws_wl / ws_pre / ws_sae / ws_wdrv_en",
      "w": "32 / 1 / 1 / 1",
      "from": "wl-driver",
      "to": "weight-sram",
      "zh": "08 解碼好的 one-hot row WL（讀、寫、PUF_EVAL 共用）、precharge、sense、寫入驅動致能（照 Hans 的 periph_ctrl.v）。",
      "en": "The one-hot row WL decoded by 08 (shared by read, write and PUF_EVAL), precharge, sense and write-driver enable (as in Hans’s periph_ctrl.v)."
    },
    {
      "name": "ws_fbcut / puf_eval",
      "w": "32 / 1",
      "from": "wl-driver",
      "to": "weight-sram",
      "zh": "只在 PUF_EVAL：`ws_fbcut[i]` = 1 只切斷第 i 列的回授（該列 CUTB<i> = 0，PF_CUT 到 PF_HOLD；one-hot0，和 WL 同一個解碼，11/16 起取代一條的 `puf_fbcut`，待 Alex 同意）；`puf_eval` = 1 讓寫入驅動把 BL、BLB 都拉到 0（PF_EVAL，WL 同時開），只在 WL 那一列已切斷時出現；WL 先關，回授才接回。",
      "en": "PUF_EVAL only: `ws_fbcut[i]` = 1 cuts the feedback of row i only (its CUTB<i> = 0, PF_CUT through PF_HOLD; one-hot0, same decode as the WL; replaces the single `puf_fbcut` since 11/16, Alex to agree); `puf_eval` = 1 makes the write drivers pull BL and BLB both low (PF_EVAL, with the WL on), only while the WL row is cut; the WL falls before the feedback rejoins."
    },
    {
      "name": "ws_wdata",
      "w": "16",
      "from": "wl-driver",
      "to": "weight-sram",
      "zh": "整個 row 的寫入資料 = 07 的 `m_wdata`：頂層直接接到 08 的寫入驅動，不經 periph_ctrl（沒有 byte mask）。",
      "en": "Full-row write data = 07’s `m_wdata`: the top level wires it straight to 08’s write drivers, not through periph_ctrl (no byte masks)."
    },
    {
      "name": "weight_lines",
      "w": "16",
      "from": "wl-driver",
      "to": "damem",
      "zh": "W_HOLD 經 16 個 buffer；第 k 條給 row k 的 16 個 cell（3T）；`W_VALID` = 0 時為 0。",
      "en": "W_HOLD through 16 buffers; line k feeds the 16 cells (3T) of row k; 0 while `W_VALID` = 0."
    },
    {
      "name": "da_wwl / da_wdrv_en / da_wdata",
      "w": "16 / 1 / 16",
      "from": "wl-driver",
      "to": "damem",
      "zh": "DAMEM 寫入 WL（08 解碼好的 one-hot）、寫入驅動、{A1[k], A0[k]}（= 07 的 `m_wdata`，頂層直接接寫入驅動）。",
      "en": "DAMEM write WL (one-hot, decoded by 08), write drivers, {A1[k], A0[k]} (= 07’s `m_wdata`, wired straight to the write drivers)."
    },
    {
      "name": "da_eval / da_pre",
      "w": "1 / 1",
      "from": "wl-driver",
      "to": "damem",
      "zh": "`da_eval`：運算視窗，讓選到的乘積有效，不會寫儲存（原本叫 da_compute）；`da_pre`：3T 路徑需要 precharge 時才用。",
      "en": "`da_eval`: the compute window, which qualifies the selected products and never writes storage (formerly da_compute); `da_pre`: only if the 3T path needs a precharge."
    },
    {
      "name": "dm_wwl / dm_rwl / dm_pre / dm_sae / dm_wdrv_en",
      "w": "16 / 16 / 1 / 1 / 1",
      "from": "wl-driver",
      "to": "domem",
      "zh": "DOMEM A 埠寫入 WL、B 埠讀取 WL（都是 08 解碼好的 one-hot）、B 埠 precharge、sense、寫入驅動。",
      "en": "DOMEM port-A write WL and port-B read WL (both one-hot, decoded by 08), port-B precharge, sense, write drivers."
    },
    {
      "name": "dm_wdata",
      "w": "16",
      "from": "wl-driver",
      "to": "domem",
      "zh": "CCU ACC 的低或高 16 bit（= 07 的 `m_wdata`，頂層直接接寫入驅動）。",
      "en": "Low or high 16 bits of the CCU ACC (= 07’s `m_wdata`, wired straight to the write drivers)."
    }
  ],
  "params": {}
});
