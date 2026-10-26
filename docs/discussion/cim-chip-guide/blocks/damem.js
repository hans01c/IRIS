// 10 DAMEM 16×16：存 activation、產生 bit 乘積 ｜ 10 DAMEM 16×16: activation storage and bit products — Irene
// （吸收舊 group-mux.js：選擇器現在在 DAMEM 邊緣，每 row 一個 16:1）
// 內容來源：Irene 10/25 docs/architecture/blocks/10-damem.md（commit f4a08a8）
CIM.block({
  id: 'damem',
  owner: ['irene'],
  ownerFrom: { zh: '沿用；舊 group-mux.js（Irene + Ana）併進來成為 DAMEM 邊緣的選擇器', en: 'Unchanged; the old group-mux.js (Irene + Ana) is folded in as the DAMEM-edge selectors' },
  kind: 'layout',
  stage: 'design',
  updated: '2026-10-25',
  ref: {
    no: '10', diagram: 'arch/10-damem.svg', src: 'docs/architecture/10-damem/',
    status: { zh: 'Hardware v1：256 個獨立 DOUT、每 row 一個 16:1 選擇器、在 DAMEM 邊緣正規化成 16-bit 乘積送到既有 capture。實際 9T 電路、restoration、走線、時序都還沒驗證。', en: 'Hardware v1: 256 independent DOUTs, one 16:1 selector per row, normalized 16-bit products into the existing capture. Actual 9T circuit, restoration, routing and timing unverified.' }
  },
  changed: [
    { zh: '**Group MUX 拿掉**：不再是 128 個 2:1 選一組 8-bit word，改成每個 row 一個 16:1（共 16 個，約 240 個 2:1 等效），一次選一個 column `8g+p`，輸出 16 個 1-bit 乘積。', en: '**Group MUX removed**: instead of 128 two-to-one muxes picking 8-bit words, each row has a 16:1 selector (16 total, about 240 two-to-one equivalents) picking column `8g+p`, giving sixteen 1-bit products.' },
    { zh: 'NAND 在 DAMEM 邊緣就反成 AND（正規化），所以 CCU 不需要「最後加常數 C」。', en: 'NAND is inverted to AND at the DAMEM edge (normalization), so the CCU needs no final “+C” constant.' },
    { zh: '256 個 cell 輸出各自獨立直到選擇；DOCX 圖上的「每 column 一條 DOUT」和論文 §II-A／Fig. 3 衝突，以論文為準，不能短接。', en: 'All 256 cell outputs stay independent until selection; the DOCX picture’s “one DOUT per column” conflicts with paper §II-A/Fig. 3—follow the paper, never short them.' },
    { zh: '拿掉 `da_be` 半 row 寫入（整個 row 寫；保留的話兩個都接 1）。', en: 'Dropped `da_be` half-row writes (full-row writes; if kept in a wrapper, tie both to 1).' }
  ],
  name:   { zh: '10 DAMEM 16 × 16', en: '10 DAMEM 16 × 16' },
  short:  { zh: '10 DAMEM', en: '10 DAMEM' },
  oneLine: {
    zh: '16 × 16 個 9T cell（6T 存 activation bit ＋ 3T NAND）。載入時寫 16 個 row；運算時選一個 column，給單一 CCU 16 個 1-bit 乘積。',
    en: '16 × 16 9T cells (6T stores an activation bit + 3T NAND). Loading writes 16 rows; computing selects one column and hands the single CCU sixteen 1-bit products.'
  },
  tasks: [
    { zh: '照論文 Fig. 4(a) 畫 9T cell，逐一確認每個端點、共用儲存節點的負載和電晶體數；決定電源／body 接法和輸出極性。不要用 4T NAND 取代 3T 還叫它 9T。', en: 'Draw the 9T cell from paper Fig. 4(a): check every terminal, shared stored-node loading and transistor count; settle supply/body connections and output polarity. Do not swap in a 4T NAND and still call it 9T.', done: false },
    { zh: '單一 cell：兩個儲存狀態、四種 NAND 組合、兩種儲存狀態下 W 翻轉、0→1／1→0 寫入、保持、未選保持；量 DOUT 電位、驅動能力、儲存擾動，看需不需要額外 conditioning。', en: 'Single cell: both stored states, all four NAND cases, W transitions in each state, 0→1/1→0 writes, hold, unselected retention; measure DOUT levels, drive, storage disturb and whether extra conditioning is needed.', done: false },
    { zh: '寫入周邊（和 B08 同一組）：一個 4→16 解碼、16 個 WL driver、16 對 BL/BLB 寫入驅動；整個 row 寫入。', en: 'Write periphery (same set as B08): one 4→16 decoder, 16 WL drivers, 16 BL/BLB write-driver pairs; full-row writes.', done: false },
    { zh: '16 個 16:1 選擇器（共用 `da_col_sel[3:0]`）＋極性正規化／restoration，放在各 row 的 DOUT 出口旁；先模擬整條權重 buffer → NAND → 走線 → 選擇器 → capture 路徑，再決定客製 pass logic 或標準 cell MUX。', en: 'Sixteen 16:1 selectors (shared `da_col_sel[3:0]`) + polarity normalization/restoration near each row’s DOUT exits; simulate the whole weight buffer → NAND → wire → selector → capture path before choosing custom pass logic or standard-cell muxes.', done: false },
    { zh: '有負載的切片：一條權重線帶 16 個 NAND 輸入、一條儲存 WL／BL 帶 16 個 cell、真實的 DOUT 走線與 MUX 負載；檢查未選路徑漏電、選擇切換的 hazard。', en: 'Loaded slice: one weight line with 16 NAND inputs, 16 cells per storage WL/BL, realistic DOUT wire and mux load; check unselected leakage and select-transition hazards.', done: false },
    { zh: '邏輯對應：每個 row／column、兩個向量半邊、walking bit、0x00／0xFF／棋盤、各種權重 plane；逐 bit 比對選出的向量（只比 popcount 抓不到順序錯）。', en: 'Logical mapping: every row/column, both vector halves, walking bits, 0x00/0xFF/checkerboards, weight-plane encodings; compare the selected vector bit by bit (popcount alone misses ordering bugs).', done: false },
    { zh: 'Layout：DOUT 各自獨立走線、選擇器靠近 row／column 出口、track 和金屬層照 PDK；cell／陣列／周邊 DRC/LVS，再抽出重新量時序和能量。', en: 'Layout: independent DOUT routes, selectors near the exits, tracks and metal layers per the PDK; cell/array/periphery DRC/LVS, then re-measure timing and energy after extraction.', done: false }
  ],
  deliver: [
    { zh: 'GDS、LEF、SPICE、需要的時序 view；16×16 行為模型（含打包／NAND／選擇式子，綁 hard macro 時不要一起合成）。', en: 'GDS, LEF, SPICE and the timing views needed; a 16×16 behavioural model with the packing/NAND/selection equations (excluded from synthesis when binding the hard macro).' },
    { zh: '量到的：權重 buffer → capture 延遲、寫入 setup／access／hold／recovery，交給 B08。', en: 'Measured weight-buffer → capture delay and write setup/access/hold/recovery, handed to B08.' }
  ],
  questions: [
    { zh: '3T 路徑是不是連續回應（靜態）？Fig. 4(a) 沒有 precharge／evaluate pin；只有實際電路需要時才用 B08 的 da_pre／da_eval。', en: 'Is the 3T path continuously responsive (static)? Fig. 4(a) shows no precharge/evaluate pin; use B08’s da_pre/da_eval only if the real circuit needs them.' },
    { zh: '如果每個 cell 都要 restoring buffer，就是 256 個通道的面積／能量，要重新評估可行性。', en: 'If every cell needs a restoring buffer, that is 256 channels of area/energy—re-evaluate feasibility.' },
    { zh: '論文的 M4／M6 走線只是參考，課程 PDK 的 track 夠不夠？', en: 'The paper’s M4/M6 routing is a reference—does the course PDK have the tracks?' }
  ],
  floorplan: {
    w: 470, h: 280,
    boxes: [
      { x: 60, y: 0, w: 320, h: 24, k: 'periph', t: { zh: '16 對寫入驅動（整個 row）', en: '16 write-driver pairs (full row)' } },
      { x: 0, y: 30, w: 54, h: 180, k: 'io', t: 'weight_lines', s: '× 16' },
      { x: 60, y: 30, w: 320, h: 180, k: 'array', grid: [16, 16], t: { zh: '9T 陣列 16 × 16', en: '9T array 16 × 16' }, s: { zh: '左 A1（col 15..8）· 右 A0（col 7..0）', en: 'left A1 (col 15..8) · right A0 (col 7..0)' } },
      { x: 386, y: 30, w: 84, h: 180, k: 'periph', t: { zh: '寫入解碼', en: 'Write dec' }, s: '4 → 16' },
      { x: 60, y: 216, w: 320, h: 34, k: 'logic', t: { zh: '16 × 16:1 選擇器（每 row 一個）', en: '16 × 16:1 selectors (one per row)' } },
      { x: 60, y: 254, w: 320, h: 26, k: 'logic', t: { zh: 'NAND → 乘積正規化／restoration', en: 'NAND → product normalization / restoration' } }
    ],
    pins: [
      { side: 'top', at: 0.3, t: 'da_wdata[15:0]', dir: 'in' },
      { side: 'top', at: 0.72, t: 'da_wdrv_en', dir: 'in' },
      { side: 'left', at: 0.42, t: 'weight_lines[15:0]', dir: 'in' },
      { side: 'right', at: 0.24, t: 'da_row_addr[3:0]', dir: 'in' },
      { side: 'right', at: 0.42, t: 'da_wwl_en', dir: 'in' },
      { side: 'right', at: 0.82, t: 'da_col_sel[3:0]', dir: 'in' },
      { side: 'right', at: 0.95, t: 'da_compute', dir: 'in' },
      { side: 'bottom', at: 0.45, t: 'da_product_selected[15:0] → RET_HOLD', dir: 'out' }
    ]
  },
  tables: [
    { title: { zh: '來源事實 vs. 我們的實作', en: 'Source facts vs. this implementation' },
      head: [{ zh: '項目', en: 'Item' }, { zh: '依據／處理', en: 'Basis / treatment' }],
      rows: [
        [{ zh: '6T 儲存 + 3T NAND', en: '6T storage + 3T NAND' }, { zh: 'DOCX §5；論文 §II-A、Fig. 4(a)', en: 'DOCX §5; paper §II-A, Fig. 4(a)' }],
        [{ zh: '每個 cell 獨立 DOUT', en: 'Independent DOUT per cell' }, { zh: '論文 §II-A（p.1502）、Fig. 3（p.1503）', en: 'Paper §II-A (p.1502), Fig. 3 (p.1503)' }],
        [{ zh: '16 × 16、一個 CCU', en: '16 × 16, one CCU' }, { zh: 'Irene 確認，從原本 32×32／四個 CCU 縮小', en: 'Confirmed by Irene, reduced from 32×32 / four CCUs' }],
        [{ zh: '兩個向量：column 0…7 和 8…15', en: 'Two vectors: columns 0…7 and 8…15' }, { zh: '沿用團隊舊頁面的 DAMEM 打包', en: 'Kept from the team’s earlier DAMEM guide' }],
        [{ zh: '每次 CCU 更新選 16 個乘積', en: 'Sixteen selected products per CCU update' }, { zh: '我們的「串列化一個 CCU」提案；不同於舊的 128-bit 半陣列 group MUX', en: 'Our serialized-one-CCU proposal; differs from the old 128-bit half-array group MUX' }],
        [{ zh: '電晶體尺寸、restoration、時序', en: 'Transistor sizing, restoration, timing' }, { zh: '未驗證，要用選定的 PDK 量', en: 'Unverified; characterize with the chosen PDK' }]
      ] },
    { title: { zh: '內部硬體', en: 'Internal hardware' },
      head: [{ zh: '元件', en: 'Element' }, { zh: '大小／角色', en: 'Size / role' }, { zh: '狀態／歸屬', en: 'State / ownership' }],
      rows: [
        [{ zh: '9T 陣列', en: '9T array' }, { zh: '16 × 16，256 個 activation bit', en: '16 × 16, 256 activation bits' }, { zh: 'SRAM 狀態', en: 'SRAM state' }],
        [{ zh: '寫入 row 解碼', en: 'Write row decoder' }, { zh: '一個 4→16，da_wwl_en 閘控', en: 'One 4→16, gated by da_wwl_en' }, { zh: '組合，沒有位址暫存器', en: 'Combinational, no address register' }],
        [{ zh: 'WL driver', en: 'Wordline drivers' }, { zh: '16 條，各帶 16 個 cell', en: '16 rows, 16 cell loads each' }, { zh: '既有分散式周邊', en: 'Existing distributed periphery' }],
        [{ zh: '寫入驅動', en: 'Write drivers' }, { zh: '16 對 BL/BLB', en: '16 BL/BLB pairs' }, { zh: '整個 row 寫；MVP 不需要一般讀取', en: 'Full-row write; no ordinary read needed' }],
        [{ zh: '權重分配', en: 'Weight distribution' }, { zh: '16 條獨立 row 線', en: '16 independent row lines' }, { zh: 'B08 的 W_HOLD16 與 buffer，不重複', en: 'B08’s W_HOLD16 and buffers, not duplicated' }],
        [{ zh: '運算 DOUT', en: 'Compute DOUT' }, { zh: '256 個獨立 cell 輸出', en: '256 independent cell outputs' }, { zh: '電性節點，不是 256 個 flip-flop', en: 'Electrical nodes, not 256 flip-flops' }],
        [{ zh: '乘積選擇器', en: 'Product selectors' }, { zh: '16 個 16:1，共用 column select', en: 'Sixteen 16:1, common column select' }, { zh: '新細化的組合邏輯（圖上灰色）', en: 'Newly detailed combinational logic (gray in the drawing)' }],
        [{ zh: '極性／restoration', en: 'Polarity / restoration' }, { zh: 'NAND → 正乘積', en: 'NAND → positive product' }, { zh: '電性實作待量', en: 'Electrical implementation to characterize' }],
        ['Capture', { zh: 'B08 RET_HOLD16 → CI DATA16', en: 'B08 RET_HOLD16 → CI DATA16' }, { zh: '已在預算內，不新增 bank', en: 'Already budgeted; no new bank' }]
      ],
      note: { zh: '如果真的是 9T：256 × 9 = 2,304 顆 cell 電晶體，不含解碼／驅動／MUX／restorer／capture。少了 CCU 不代表面積或速度等比例變好。', en: 'If truly 9T: 256 × 9 = 2,304 cell transistors, excluding decoders/drivers/muxes/restorers/capture. Fewer CCUs do not scale area or speed proportionally.' } },
    { title: { zh: '真值表（每個 cell）', en: 'Truth table (each cell)' },
      head: [{ zh: '存的 activation bit', en: 'Stored activation bit' }, { zh: '權重 bit', en: 'Weight bit' }, 'NAND DOUT', { zh: '正規化乘積', en: 'Normalized product' }],
      rows: [['0', '0', '1', '0'], ['0', '1', '1', '0'], ['1', '0', '1', '0'], ['1', '1', '0', '1']],
      note: { zh: 'dout_n[k,c] = NOT(cell[k,c] AND weight_lines[k])；selected_n[k] = dout_n[k, da_col_sel]；da_product_selected[k] = da_compute ? NOT selected_n[k] : 0。', en: 'dout_n[k,c] = NOT(cell[k,c] AND weight_lines[k]); selected_n[k] = dout_n[k, da_col_sel]; da_product_selected[k] = da_compute ? NOT selected_n[k] : 0.' } }
  ],
  about: [
    { zh: '打包：row k = [ A[1,k][7:0] | A[0,k][7:0] ]，cell[k, 8g+p] = A[g,k] 的 bit p；weight_lines[k] = W[j,k] 的 bit q。圖上 group 1 在左、group 0 在右，netlist、主機打包、行為模型和 layout pin 的編號要一致。', en: 'Packing: row k = [ A[1,k][7:0] | A[0,k][7:0] ], cell[k, 8g+p] = bit p of A[g,k]; weight_lines[k] = bit q of W[j,k]. Group 1 is drawn left and group 0 right; numbering must match in netlist, host packing, model and layout pins.' },
    { zh: '例子：row 12 存 A0 = 0x35、A1 = 0xA2，寫入 0xA235。g = 1、p = 3 選 column 11 → 0xA2 的 bit 3 = 0，不管權重乘積都是 0；column 13 是 bit 5 = 1，乘積 = weight_lines[12]。', en: 'Example: row 12 holds A0 = 0x35, A1 = 0xA2, written as 0xA235. g = 1, p = 3 selects column 11 → bit 3 of 0xA2 = 0, so the product is 0 for any weight; column 13 is bit 5 = 1, so the product equals weight_lines[12].' },
    { zh: '一個權重 plane 保持 8 次 p 運算；controller 的 slot-first 迴圈對另一個 g 會再讀一次，不會自動跨 g 重用。每個 job：8 × 8 × 8 = 512 次乘積向量更新（= 128 個有用的 16 項 MAC 貢獻），64 次權重讀取，16 次 row 寫入。', en: 'One weight plane is held for eight p operations; the slot-first loop reads it again for the other g—no automatic reuse across g. Per job: 8 × 8 × 8 = 512 product-vector updates (128 useful MAC contributions), 64 weight reads, 16 row writes.' },
    { zh: '載入時寫入會改變 NAND 輸出，所以載入期間絕對不 consume 乘積；運算時儲存寫入 WL 和寫入驅動都關。', en: 'Writes change NAND outputs, so products are never consumed during loading; storage write WLs and drivers stay off while computing.' },
    { zh: '原圖上 DAMEM 到 DOMEM 的紅線是控制分配；算術資料一律 DAMEM → CCU → DOMEM。', en: 'The original drawing’s red DAMEM-to-DOMEM line is control distribution; arithmetic data always goes DAMEM → CCU → DOMEM.' },
    { zh: '舊頁面的 9T 圖「只表示功能」，不是電晶體 netlist；以論文 Fig. 4(a) 為準。', en: 'The old page’s 9T picture is “function only”, not a transistor netlist; use paper Fig. 4(a).' }
  ],
  widgets: ['cell-9t', 'bitmap-damem'],
  signals: [
    { name: 'da_product_selected', w: '16', from: 'damem', to: 'wl-driver', zh: '正規化的 AND 乘積，bit k = 第 k 項；B08 在 CAPTURE 存進 RET_HOLD。', en: 'Normalized AND products, bit k = term k; B08 captures it into RET_HOLD.' },
    { name: 'dout_n (internal)', w: '256', from: 'damem', to: 'damem', zh: '每個 cell 一個獨立的 NAND 輸出，選擇前不可短接。', en: 'One independent NAND output per cell, never shorted before selection.' }
  ],
  params: {}
});
