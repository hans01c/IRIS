// 09 權重 SRAM 32×16（8T feedback-cut，一般 SRAM 模式）｜ 09 Weight SRAM 32×16 in normal 8T mode — Alex
// 內容來源：Irene 10/25 docs/architecture/blocks/09-weight-sram.md（commit f4a08a8）
// 安全功能 10/30 確認要做：PUF 模式要回來（開機時讀 PUF 值做金鑰）。
CIM.block({
  id: 'weight-sram',
  owner: ['alex'],
  kind: 'layout',
  stage: 'design',
  updated: '2026-10-30',
  ref: {
    no: '09', diagram: 'arch/09-weight-sram.svg', src: 'docs/architecture/09-weight-sram/',
    status: { zh: 'Hardware v1：32×16 與「8T feedback-cut cell、只當一般 SRAM、feedback 一直開」已由 Irene 確認。實際電晶體 netlist、sense 與時序都還沒驗證。10/30 確認做安全功能：PUF 模式要回來。', en: 'Hardware v1: 32×16 and “8T feedback-cut cell in normal mode, feedback always on” confirmed by Irene. Transistor netlist, sensing and timing unverified. Security confirmed on 10/30: PUF mode returns.' }
  },
  changed: [
    { zh: '10/30：確認做安全功能；原本「有安全時要多做」的項目併進工作清單。', en: '10/30: security confirmed; the former “extra work with security” items are now regular tasks.' },
    { zh: '**10/25 基準不用 PUF 模式**：FBC 開關固定接著（`FBC_RUN` 常數），拿掉 `ws_mode`、`puf_fbcut`、`puf_eval`、`zeroize`。8T FBC cell 和 32×16 容量都沿用 Alex 原本的提案，由 Irene 確認。', en: '**The 10/25 baseline has no PUF mode**: the FBC switch stays closed (`FBC_RUN` constant); `ws_mode`, `puf_fbcut`, `puf_eval` and `zeroize` are gone. The 8T FBC cell and 32×16 capacity both come from Alex’s original proposal, confirmed by Irene.' },
    { zh: '權重是主機直接寫的明文（不經 ASCON）；讀取不再是「每拍一個 row」，而是由 B08 的 phase 計數完成，讀出存在 W_HOLD。', en: 'Weights are plaintext host writes (no ASCON); reads are B08 phase sequences, not one row per clock, and land in W_HOLD.' },
    { zh: '權重 bit 名稱改成 q：row = 8j + q（舊頁面寫 j·8 + b）。', en: 'The weight bit is now q: row = 8j + q (the old page said j·8 + b).' }
  ],
  name:   { zh: '09 權重 SRAM 32 × 16（8T，開機當 PUF）', en: '09 Weight SRAM 32 × 16 (8T, PUF at power-up)' },
  short:  { zh: '09 Weight SRAM', en: '09 Weight SRAM' },
  oneLine: {
    zh: '存四個通道各 16 個 S8 權重 = 512 bit，按 bit plane 放：row 8j+q 的 bit k 是 W[j,k] 的 bit q。讀一個 row 就是 16 條權重線要的值。',
    en: 'Stores four channels × 16 S8 weights = 512 bits as bit planes: bit k of row 8j+q is bit q of W[j,k]. One row read is exactly what the 16 weight lines need.'
  },
  tasks: [
    { zh: '**PUF go/no-go（Alex）**：用簡化版 PUF weight SRAM 測能不能穩定產生 128-bit 金鑰。10/30 結果：約 90% 的 bit 保持穩定（論文約 92%，蒙地卡羅 1000 次），決定做安全功能。', en: '**PUF go/no-go (Alex)**: test with a simplified PUF weight SRAM whether it reliably yields a 128-bit key. 10/30 result: about 90% of bits stay stable (paper: about 92%, 1,000 Monte Carlo runs); security goes ahead.', done: true },
    { zh: '定下 8T feedback-cut 的電晶體 netlist：多出的兩顆接哪裡、控制的互補訊號怎麼給、對穩定度和可寫性的影響；用 PDK 確認電源接法。功能示意圖不能拿去過 LVS。', en: 'Freeze the 8T feedback-cut transistor netlist: where the two extra devices connect, how complementary controls are supplied, their effect on stability and writability; check supply legality in the PDK. The function sketch cannot pass LVS.', done: false },
    { zh: '單一 cell 一般模式：兩種保持狀態、0→1／1→0 寫入、hold／read SNM、寫入裕度、read disturb、FBC 開關的影響。', en: 'Single cell in normal mode: both retained states, 0→1/1→0 writes, hold/read SNM, write margin, read disturb, FBC switch influence.', done: false },
    { zh: '周邊（和 B08 同一組）：5→32 row 解碼、32 個 WL driver（每條 16 個 cell）、16 對寫入驅動、16 個 precharge、16 個讀取 sense；沒有 column MUX。', en: 'Periphery (same set as B08): 5→32 row decode, 32 WL drivers (16 cells each), 16 write-driver pairs, 16 precharge channels, 16 read senses; no column mux.', done: false },
    { zh: '有負載的切片：16-cell WL、32-cell bitline pair 加寄生；precharge 殘留、sense 正確、寫入 overdrive、未選 cell 保持。', en: 'Loaded slices: 16-cell WL and 32-cell BL pair plus parasitics; precharge residue, sense correctness, write overdrive, unselected retention.', done: false },
    { zh: '完整 macro：32 個位址、全 0／全 1／棋盤／反棋盤／walking bit／row 相關圖樣、覆寫、鄰居保持；確認 word／bit 順序和主機打包一致。', en: 'Full macro: all 32 addresses, all-0/all-1/checkerboard/inverse/walking-bit/row-dependent patterns, overwrite and neighbour checks; confirm word/bit order matches host packing.', done: false },
    { zh: '時序／PVT 量測交給 B08 決定 phase 數；cell／周邊／macro DRC/LVS，抽出後重新量讀寫裕度。', en: 'Hand timing/PVT measurements to B08 for the phase counts; cell/periphery/macro DRC/LVS and re-measured margins after extraction.', done: false },
    { zh: '安全：`FBC_RUN` 改成可控：開機切斷再接回，讀出 PUF 值。', en: 'Security: `FBC_RUN` becomes controllable: open and close it at power-up to read the PUF values.', done: false },
    { zh: '安全：金鑰做好後鎖在一般模式，不能再進 PUF 模式。', en: 'Security: After the key is made, lock normal mode; PUF mode cannot be re-entered.', done: false }
  ],
  deliver: [
    { zh: 'cell 與 macro 的 GDS、LEF、SPICE netlist；給協定模擬用的 32×16 行為模型（不要和客製 macro 一起合成）。', en: 'GDS, LEF and SPICE netlist for cell and macro; a 32×16 behavioural model for protocol simulation (never synthesized next to the custom macro).' },
    { zh: '量到的讀寫時序與裕度，交給 B08；PUF 穩定度數據。', en: 'Measured read/write timing and margins for B08; PUF stability data.' }
  ],
  questions: [
    { zh: '**10/30 確定 GO**：PUF 模式要回來——FBC 控制改成可切換（`puf_fbcut`／`puf_eval`）、開機時先產生金鑰再寫權重、之後不能再進 PUF 模式；controller、serial、CSR 也要跟著改。', en: '**GO (10/30)**: PUF mode returns—FBC controls become switchable (`puf_fbcut`/`puf_eval`), the key is made at power-up before weights are written, PUF mode is off-limits afterwards; controller, serial and CSR change too.' },
    { zh: '如果實際的 feedback 網路讓一般記憶體不可靠，要明確重新討論 cell 選擇；8T 不保證比 6T 簡單。', en: 'If the actual feedback network prevents reliable normal operation, revisit the cell explicitly; 8T is not proven simpler than 6T.' },
    { zh: '整塊轉 90° 讓 16 個 sense 輸出直接對齊 B08 的 W_HOLD／權重線 buffer？', en: 'Rotate the macro 90° so the 16 sense outputs line up with B08’s W_HOLD / weight-line buffers?' }
  ],
  floorplan: {
    w: 440, h: 270,
    boxes: [
      { x: 80, y: 0, w: 280, h: 22, k: 'periph', t: { zh: 'FBC 固定接著（FBC_RUN）', en: 'FBC tied closed (FBC_RUN)' } },
      { x: 0, y: 28, w: 72, h: 180, k: 'periph', t: { zh: '列解碼', en: 'Row dec' }, s: '5 → 32' },
      { x: 80, y: 28, w: 280, h: 180, k: 'array', grid: [32, 16], t: { zh: '8T FBC 陣列', en: '8T FBC array' }, s: '32 × 16 · 512 bit' },
      { x: 80, y: 214, w: 280, h: 26, k: 'periph', t: { zh: '16 個 precharge · 16 個 sense', en: '16 precharge · 16 sense' } },
      { x: 80, y: 244, w: 280, h: 26, k: 'periph', t: { zh: '16 對寫入驅動', en: '16 write-driver pairs' } },
      { x: 366, y: 28, w: 74, h: 180, k: 'periph', t: 'WL drv', s: '× 32' }
    ],
    pins: [
      { side: 'left', at: 0.32, t: 'ws_addr[4:0]', dir: 'in' },
      { side: 'left', at: 0.5, t: 'ws_wl_en', dir: 'in' },
      { side: 'left', at: 0.68, t: 'ws_pre / ws_sae', dir: 'in' },
      { side: 'bottom', at: 0.3, t: 'ws_wdata[15:0]', dir: 'in' },
      { side: 'bottom', at: 0.62, t: 'ws_wdrv_en', dir: 'in' },
      { side: 'right', at: 0.9, t: 'ws_sensed[15:0] → W_HOLD', dir: 'out' }
    ]
  },
  tables: [
    { title: { zh: '內部硬體', en: 'Internal hardware' },
      head: [{ zh: '元件', en: 'Element' }, { zh: '大小／責任', en: 'Size / responsibility' }],
      rows: [
        [{ zh: '8T feedback-cut 陣列', en: '8T feedback-cut array' }, { zh: '32 × 16 cell，512 bit', en: '32 × 16 cells, 512 bits' }],
        [{ zh: '位址解碼', en: 'Address decode' }, { zh: '一個 5→32 組合解碼，不是 32 個位址暫存器', en: 'One combinational 5→32 decode, not 32 address registers' }],
        [{ zh: 'WL driver', en: 'Wordline drivers' }, { zh: '32 條，每條帶 16 個 cell 的 WL 電容加走線', en: '32 channels, each loaded by 16 cells plus wire' }],
        [{ zh: '寫入通道', en: 'Write channels' }, { zh: '16 對互補 BL/BLB 驅動，整個 row 寫', en: '16 complementary BL/BLB pairs, full-row writes' }],
        ['Precharge / equalization', { zh: '16 個 bitline pair', en: '16 bitline pairs' }],
        [{ zh: '讀取 sense／restoration', en: 'Read sensing / restoration' }, { zh: '16 個，配合實際 cell 的訊號形式', en: '16 channels matching the real cell’s signal' }],
        [{ zh: 'Feedback 設定', en: 'Feedback setting' }, { zh: '一般模式的固定電位，不能浮接', en: 'Fixed normal-mode levels, never floating' }],
        [{ zh: '輸出保持', en: 'Output retention' }, { zh: '用 B08 的 W_HOLD16，**不另加**輸出暫存器', en: 'B08’s W_HOLD16; **no extra** output register bank' }]
      ],
      note: { zh: '如果真的是 8T：cell 本身 512 × 8 = 4,096 顆電晶體，不含周邊；這不是面積或速度預估。', en: 'If the final cell is 8T: 512 × 8 = 4,096 cell transistors, excluding periphery—not an area or speed estimate.' } },
    { title: { zh: '寫入與讀取順序（由 B08 的 phase 執行）', en: 'Write and read sequences (run by B08 phases)' },
      head: [{ zh: '步驟', en: 'Step' }, { zh: '寫一個 16-bit plane', en: 'Write one 16-bit plane' }, { zh: '讀一個 16-bit plane', en: 'Read one 16-bit plane' }],
      rows: [
        ['1', { zh: 'CI 存 row／data；位址、資料保持', en: 'CI captures row/data; address and data held' }, { zh: 'PREP：WL、寫入驅動關；16 對 precharge', en: 'PREP: WLs and drivers off; precharge 16 pairs' }],
        ['2', { zh: 'PREP/GAP：precharge 關、WL 關、驅動建立 BL/BLB', en: 'PREP/GAP: precharge off, WLs off, drivers set BL/BLB' }, { zh: 'GAP：precharge 關、留非重疊', en: 'GAP: precharge off, non-overlap' }],
        ['3', { zh: 'ACCESS：只開選到的 WL', en: 'ACCESS: only the selected WL' }, { zh: 'ACCESS：開選到的 WL、bitline 拉開', en: 'ACCESS: selected WL, bitlines develop' }],
        ['4', { zh: 'RELEASE：先降 WL，資料再保持一下', en: 'RELEASE: WL first, data held a little longer' }, { zh: 'SENSE：拉開夠了才開 sense', en: 'SENSE: enable sense after enough signal' }],
        ['5', { zh: 'RECOVER：關驅動，回報完成', en: 'RECOVER: drivers off, report completion' }, { zh: 'CAPTURE：B08 把 ws_sensed 存進 W_HOLD', en: 'CAPTURE: B08 loads ws_sensed into W_HOLD' }],
        ['6', { zh: '只有成功完成才讓 AGU 的 W_COUNT +1', en: 'Only success advances AGU W_COUNT' }, { zh: 'RELEASE/RECOVER；W_HOLD 撐過 8 個 p', en: 'RELEASE/RECOVER; W_HOLD lasts all eight p' }]
      ] }
  ],
  about: [
    { zh: '主機／testbench 先打包：row = 8j + q（j = 0…3、q = 0…7），word bit k = (W[j,k] >> q) & 1（W 為二補數 8-bit）。32 個 row 剛好放滿整個工作集。', en: 'The host/testbench packs first: row = 8j + q (j = 0…3, q = 0…7), word bit k = (W[j,k] >> q) & 1 (two’s-complement 8-bit W). The 32 rows hold exactly the working set.' },
    { zh: '權重 SRAM 不位移、不解讀正負、不做 MAC；q7 的負權重由 AGU／CCU 處理。乘法在 DAMEM。', en: 'The Weight SRAM does not shift, interpret sign or MAC; q7’s negative weight is handled by the AGU/CCU. Multiplication happens in DAMEM.' },
    { zh: '系統 CLK 打的是 B08 的 phase／capture 暫存器（含 W_HOLD），**不直接打 512 個 cell**。RST_N 只重設周邊控制和有效旗標，不清權重、不打開 feedback。', en: 'The system CLK clocks B08’s phase/capture registers (including W_HOLD), **not the 512 cells**. RST_N resets periphery control and validity; it neither erases weights nor opens the feedback.' },
    { zh: '不要偷換成標準的 read-isolated 8T 或 DOMEM 的雙埠 8T：電晶體數相同不代表拓樸相同。', en: 'Do not silently substitute a standard read-isolated 8T or DOMEM’s dual-port 8T: equal transistor counts are not equal topologies.' },
    { zh: '這個基準裡沒有 512-bit 清除線、PUF 模式暫存器、feedback-cut 命令、zeroize 或額外的 serial 命令。', en: 'This baseline has no 512-bit clear line, PUF-mode register, feedback-cut command, zeroize or extra serial opcode.' }
  ],
  widgets: ['cell-fbc', 'bitmap-ws', 'board'],
  signals: [
    { name: 'ws_sensed', w: '16', from: 'weight-sram', to: 'wl-driver', zh: '恢復後的讀出 word，只在量好的讀取／capture 視窗內有效。', en: 'Restored read word, valid only inside the characterized read/capture window.' },
    { name: 'FBC_RUN', w: '1 (const)', from: 'tie', to: 'weight-sram', zh: '讓 cell feedback 一直接著的固定設定；實際控制數與極性看 netlist。', en: 'Fixed setting that keeps the cell feedback closed; actual count/polarity depends on the netlist.' }
  ],
  params: {}
});
