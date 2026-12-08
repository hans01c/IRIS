// 12 DOMEM 16×16：存並讀回 8 個 raw sum ｜ 12 DOMEM 16×16: store and read back eight raw sums — Hans
// 內容來源：Irene 10/25 docs/architecture/blocks/12-domem.md（commit f4a08a8）
CIM.block({
  id: 'domem',
  owner: ['hans'],
  kind: 'layout',
  stage: 'design',
  updated: '2026-12-08',
  ref: {
    no: '12', diagram: 'arch/12-domem.svg', src: 'docs/architecture/12-domem/',
    status: { zh: '12/08（Hans）：DOMEM 的 layout 三層都完成：bit cell（6.58 × 4.475 µm）和 16-bit 列（106.2 × 4.475 µm）12/06 完成、12/08 重跑結果相同；16×16 陣列 `AL_1388_final_project/domem_array16`（106.4 × 71.6 µm = 7,622 µm²）12/07 由列堆疊而成。三者都 Calibre DRC 0 個結果、LVS CORRECT（陣列：98 個 ports、610 條 nets、1,280 個 instances）。B08 的周邊 cell 全部有 layout（sense amp 12/08 最後完成），但還沒放到陣列旁邊。還沒做：周邊擺放、陣列與 macro 的 PEX、read SNM／disturb、寫入裕度、角落。說明：`reports/domem/README.md`、`reports/domem/domem8t_array16/README.md`。以下是 11/18 的狀態。11/18（Hans）：cell 定了：`domem8t_cell`，論文 Fig. 4(b) 那種雙埠 8T（6T 核心 PD 240n、PU 120n，A 埠寫、B 埠讀，access 都是 120n）。`domem8t_row16`、`domem8t_array16` 的 schematic 完成；單一 cell 和 16×16 array 的 testbench 用集總 bitline 電容跑過 A 埠寫入和 B 埠讀取（截圖在 `reports/domem/`）。周邊沿用 B08 的 cell，已經接進整個記憶體的 AMS 模擬 `tb_mem_ams`：理想版 `AMS PASS`，電晶體版已跑完、log 待記錄。還沒做：read SNM／disturb、寫入裕度、角落、完整 16×16 陣列 layout。', en: '12/08 (Hans): all three DOMEM layout levels are done: the bit cell (6.58 × 4.475 µm) and the 16-bit row (106.2 × 4.475 µm) on 12/06, rerun on 12/08 with the same results; the 16×16 array `AL_1388_final_project/domem_array16` (106.4 × 71.6 µm = 7,622 µm²), stacked from the row on 12/07. All three are Calibre DRC clean (0 results) and LVS CORRECT (array: 98 ports, 610 nets, 1,280 instances). Every B08 periphery cell has a layout (the sense amp last, on 12/08), but none is placed next to the array yet. Still to do: periphery placement, PEX of the array and the macro, read SNM / disturb, write margin, corners. Write-up: `reports/domem/README.md`, `reports/domem/domem8t_array16/README.md`. Status of 11/18 follows. 11/18 (Hans): the cell is chosen: `domem8t_cell`, a dual-port 8T like paper Fig. 4(b) (6T core PD 240n, PU 120n; port A writes, port B reads; all access transistors 120n). `domem8t_row16` and `domem8t_array16` schematics are done; single-cell and 16×16-array testbenches run port-A writes and port-B reads with lumped bitline capacitors (screenshots in `reports/domem/`). The periphery reuses the B08 cells and is part of the whole-memory AMS simulation `tb_mem_ams`: `AMS PASS` with the ideal model; the transistor-level run has finished, log still to be recorded. Still to do: read SNM / disturb, write margin, corners and full 16×16 array layout.' }
  },
  changed: [
    { zh: '12/07：16×16 陣列 layout 由 16-bit 列直接堆疊（16 列、4.475 µm 間距、全部 R0），每行四條 bitline 往上接到 M5 直線，pin 在上緣（bitline，M5）和每列左端（WL，M4），VDD／VSS 用 M5 strap。DRC 0、LVS CORRECT。做法和佈線見 `reports/domem/domem8t_array16/README.md`。', en: '12/07: the 16×16 array layout stacks the 16-bit row as it is (16 rows at a 4.475 µm pitch, all R0). The four bitlines of each column go up to vertical M5 lines, with pins on the top edge (bitlines, M5) and at the left end of each row (WLs, M4); VDD / VSS on M5 straps. DRC clean, LVS CORRECT. Routing and how it was generated: `reports/domem/domem8t_array16/README.md`.' },
    { zh: '12/06（Irene）：16-bit DOMEM 列版圖在 `IL_1388_final_project/domem8t_row16/layout`，LVS 比對同一 cell 的 `schematic`（Hans 的副本）。16 顆 8T cell 以 6.58 µm 間距排列，列尺寸為 106.2 × 4.475 µm。Calibre DRC 為 0 個違規，LVS 為 CORRECT（68 個 ports、100 條 nets、合併前 128 顆 MOS）。完整 16×16 陣列的佈線與 DRC／LVS 尚待完成。', en: '12/06 (Irene): The 16-bit DOMEM row is in `IL_1388_final_project/domem8t_row16/layout` and was compared against the same cell’s `schematic`, copied from Hans. Sixteen 8T bitcells on a 6.58 µm pitch fit in a 106.2 × 4.475 µm row. Calibre DRC reported zero violations, and LVS reported CORRECT (68 ports, 100 nets, 128 MOS devices before reduction). Full 16×16 array routing and DRC/LVS remain pending.' },
    { zh: '12/06：Virtuoso 的 8T bitcell layout 在 `IL_1388_final_project/domem8t_cell/layout_8t_draft`，LVS 比對同一 cell 的 schematic（Hans 的副本）。修正後單顆 cell 通過 DRC（0 個違規）與 LVS（CORRECT）。', en: '12/06: Open `IL_1388_final_project/domem8t_cell/layout_8t_draft` in Virtuoso for the routed 8T bitcell. LVS uses the same cell’s schematic, copied from Hans. The repaired bitcell passed DRC (zero violations) and LVS (CORRECT).' },
    { zh: '11/15–11/18（Hans）：cell 選定並畫好（`domem8t_cell` → `domem8t_row16` → `domem8t_array16`），單一 cell 和 array 的 testbench 跑過讀寫；整個 DOMEM 加上 B08 周邊（32 個 WL buffer、A 埠 16 個 write driver、B 埠 16 個 precharge 和 sense amp）接進 `tb_mem_ams`。array 裡 row 和 cell 的 instance 名稱沒照順序排（例如 `I11` 是第 9 列），但接線都正確。DOMEM 不需要 PUF 的 BL = BLB = 0 下拉。', en: '11/15–11/18 (Hans): cell chosen and drawn (`domem8t_cell` → `domem8t_row16` → `domem8t_array16`); single-cell and array testbenches exercise reads and writes; the whole DOMEM with its B08 periphery (32 WL buffers, 16 port-A write drivers, 16 port-B precharges and sense amps) is part of `tb_mem_ams`. Row and cell instance names in the array are not in order (e.g. `I11` is row 9), but every connection is correct. DOMEM needs no PUF BL = BLB = 0 pull-down.' },
    { zh: '11/11（Ana）：照 Hans 11/10 的 periph_ctrl.v，4→16 解碼在 08 裡，08 直接給 `dm_wwl[15:0]`（A 埠寫）和 `dm_rwl[15:0]`（B 埠讀），DOMEM 不再收位址。', en: '11/11 (Ana): as in Hans’s 11/10 periph_ctrl.v, the 4→16 decode is inside 08, which drives `dm_wwl[15:0]` (port-A write) and `dm_rwl[15:0]` (port-B read) directly; DOMEM no longer takes an address.' },
    { zh: '不再有獨立的讀／寫解碼器：一個 4→16 解碼供兩組分開閘控的 WL（WL_A 寫、WL_B 讀），因為一次只做一個操作。', en: 'No separate read/write decoders: one 4→16 decode feeds two separately gated WL banks (WL_A write, WL_B read), since only one access happens at a time.' },
    { zh: '**不允許** A 寫／B 讀重疊（就算不同位址）；舊頁面的「同時讀寫、讀到舊值」規則不需要了。', en: '**No** A-write/B-read overlap (even at different addresses); the old “simultaneous read/write returns old value” rule is unnecessary.' },
    { zh: '拿掉部分和讀回 CCU（psum）：MVP 只有 16 項，DOMEM 只給最後的後處理讀。寫入資料直接來自 CI 選的 CCU 半字，不經結果緩衝。', en: 'No partial-sum readback to the CCU (psum): with 16 terms DOMEM is read only for final post-processing. Write data comes straight from the CCU half selected by CI, no result buffer.' },
    { zh: '舊頁面寫「1R/1W 8T」不等於論文的雙埠 8T；也不同於權重 SRAM 的 FBC 8T。', en: 'The old page’s “1R/1W 8T” is not the paper’s dual-port 8T, nor Weight SRAM’s FBC 8T.' }
  ],
  name:   { zh: '12 DOMEM 16 × 16', en: '12 DOMEM 16 × 16' },
  short:  { zh: '12 DOMEM', en: '12 DOMEM' },
  oneLine: {
    zh: '存 CCU 的 8 個 raw sum 直到後處理讀走：16 × 16 = 256 bit = 剛好 8 個 32-bit 結果，每個佔兩個 row（2s 低、2s+1 高）。不做任何運算。',
    en: 'Keeps the CCU’s eight raw sums until post-processing reads them: 16 × 16 = 256 bits = exactly eight 32-bit results, two rows each (2s low, 2s+1 high). No arithmetic.'
  },
  tasks: [
    { zh: '**先決定 cell**：照論文 Fig. 4(b) 確認 4 顆儲存＋4 顆存取電晶體、WL_A／WL_B、兩組 bitline pair、電源與極性；或改選別的拓樸並更新 bitline／sense。', en: '**Decide the cell first**: from paper Fig. 4(b) confirm 4 storage + 4 access transistors, WL_A/WL_B, two bitline pairs, supplies and polarity; or pick another topology and update bitlines/sensing. (Done by Hans on 11/15: `domem8t_cell`, 6T core PD 240n / PU 120n, access 120n on both ports)', done: true },
    { zh: '單一 cell：兩種保持、A 埠 0→1／1→0 寫入、B 埠讀、read SNM／disturb、寫入裕度、保持；包含沒用到的那對存取電晶體的負載。不要假設 B 埠是 read-isolated。（11/16：A 埠寫入和 B 埠讀取在集總電容下功能正確；SNM、disturb、裕度、保持還沒做）', en: 'Single cell: both states, port-A 0→1/1→0 writes, port-B reads, read SNM/disturb, write margin, retention, including the idle access pair’s loading. Do not assume port B is read-isolated. (11/16: port-A writes and port-B reads work with lumped capacitors; SNM, disturb, margins and retention not done yet)', done: false },
    { zh: '周邊（和 B08 同一組）：一個共用 4→16 解碼、16 個 A 寫入 WL driver、16 個 B 讀取 WL driver、16 對 A 寫入驅動、16 對 B precharge／sense。（11/17 schematic 完成：用 B08 的 `wl_buffer`、`write_driver`、`bl_precharge`、`sense_amp`，接在 `tb_mem_ams` 裡；4→16 解碼在 periph_ctrl RTL）', en: 'Periphery (same set as B08): one shared 4→16 decode, 16 A write-WL drivers, 16 B read-WL drivers, 16 A write-driver pairs, 16 B precharge/sense channels. (Schematic done on 11/17 with B08’s `wl_buffer`, `write_driver`, `bl_precharge`, `sense_amp`, wired in `tb_mem_ams`; the 4→16 decode is in the periph_ctrl RTL)', done: true },
    { zh: '有負載的切片與所有位址／圖樣：0x0000／FFFF、棋盤、walking bit、覆寫、鄰居保持；低／高不同的組合與負的 32-bit 值。', en: 'Loaded slices and all addresses/patterns: 0x0000/FFFF, checkerboards, walking bits, overwrite and neighbours; differing low/high halves and negative 32-bit values.', done: false },
    { zh: '協定：A/B 不重疊、每組 WL onehot0、位址／資料保持、cleanup 前 capture、實體完成才 dot_commit、ACC／slot 在兩次寫入期間不變、8 個都 commit 才開始讀。', en: 'Protocol: no A/B overlap, onehot0 WL per bank, address/data held, capture before cleanup, dot_commit only after physical completion, ACC/slot held through both writes, no reads until all eight commit.', done: false },
    { zh: 'Layout／抽出：64 條獨立類比 bitline、32 條 wordline；DRC/LVS 後重新量保持／寫入／讀取／sense 視窗，交給 B08 決定 phase 數。', en: 'Layout/extraction: 64 separate analog bitlines and 32 wordlines; after DRC/LVS re-measure retention/write/read/sense windows for B08’s phase counts.', done: false }
  ],
  deliver: [
    { zh: 'GDS、LEF、SPICE、需要的時序 view；16×16 行為模型（不要和客製 macro 一起合成）。', en: 'GDS, LEF, SPICE and needed timing views; a 16×16 behavioural model (never synthesized next to the custom macro).' },
    { zh: '量到的寫入／讀取視窗與 sense → RET_HOLD 的 setup/hold。', en: 'Measured write/read windows and sense → RET_HOLD setup/hold.' }
  ],
  questions: [
    { zh: 'cell 已選定（11/15，`domem8t_cell`，A 寫／B 讀，循序）。B 埠讀取用的是差動的 BL_B／BLB_B，所以可以直接用 B08 的差動 sense amp。', en: 'Cell chosen (11/15, `domem8t_cell`, A write / B read, sequential). Port B reads differentially on BL_B / BLB_B, so B08’s differential sense amp fits directly.' },
    { zh: '舊頁面問的「改成一次寫 32 bit」：目前不需要，容量維持 16×16；低／高兩次寫入靠 controller 保證可見性。', en: 'The old question “switch to 32-bit writes”: not needed; capacity stays 16×16 and controller sequencing protects the two writes.' }
  ],
  floorplan: {
    w: 470, h: 270,
    boxes: [
      { x: 60, y: 0, w: 320, h: 24, k: 'periph', t: { zh: 'A 埠：16 對寫入驅動', en: 'Port A: 16 write-driver pairs' } },
      { x: 0, y: 30, w: 54, h: 180, k: 'periph', t: { zh: '共用解碼', en: 'Shared dec' }, s: { zh: '在 08', en: 'in 08' } },
      { x: 60, y: 30, w: 320, h: 180, k: 'array', grid: [16, 16], t: { zh: '8T 陣列 16 × 16（提案）', en: '8T array 16 × 16 (proposed)' }, s: { zh: 'row 2s = 低 16 · 2s+1 = 高 16', en: 'row 2s = low 16 · 2s+1 = high 16' } },
      { x: 386, y: 30, w: 84, h: 180, k: 'periph', t: { zh: 'WL_A / WL_B', en: 'WL_A / WL_B' }, s: { zh: '16 + 16 driver', en: '16 + 16 drivers' } },
      { x: 60, y: 216, w: 320, h: 54, k: 'periph', t: { zh: 'B 埠：16 對 precharge／sense', en: 'Port B: 16 precharge / sense' }, s: '→ dm_sensed → RET_HOLD' }
    ],
    pins: [
      { side: 'top', at: 0.5, t: 'dm_wdata[15:0]', dir: 'in' },
      { side: 'right', at: 0.2, t: 'dm_wwl[15:0]', dir: 'in' },
      { side: 'right', at: 0.36, t: 'dm_rwl[15:0]', dir: 'in' },
      { side: 'top', at: 0.86, t: 'dm_wdrv_en', dir: 'in' },
      { side: 'left', at: 0.86, t: 'dm_pre / dm_sae', dir: 'in' },
      { side: 'bottom', at: 0.5, t: 'dm_sensed[15:0]', dir: 'out' }
    ]
  },
  tables: [
    { title: { zh: '誰說了什麼', en: 'Which source says what' },
      head: [{ zh: '來源', en: 'Source' }, { zh: '說了什麼', en: 'What it says' }, { zh: '代表', en: 'Implication' }],
      rows: [
        ['DOCX §5', { zh: '雙埠結果記憶體；運算在 CCU；controller／CI／周邊管存取', en: 'Dual-port result memory; arithmetic in CCU; controller/CI/periphery govern access' }, { zh: '保留原本 DOMEM 角色', en: 'Keep the original DOMEM role' }],
        [{ zh: '論文 §II-A、Fig. 4(b)', en: 'Paper §II-A, Fig. 4(b)' }, { zh: '8T：WL_A／WL_B、BL_A/BLB_A 和 BL_B/BLB_B', en: '8T with WL_A/WL_B, BL_A/BLB_A and BL_B/BLB_B' }, { zh: '兩對存取電晶體接同一個 latch', en: 'Two access pairs on the same latch' }],
        [{ zh: '舊頁面 domem.js', en: 'Old domem.js' }, { zh: '一寫一讀、兩個解碼器、16 個寫入驅動、16 個 SA', en: 'One write, one read port, two decoders, 16 drivers, 16 SAs' }, { zh: '用法清楚，但不是驗證過的 netlist', en: 'Usage is clear, but not a verified netlist' }],
        [{ zh: '現在的 controller／CI／B08', en: 'Current controller/CI/B08' }, { zh: '一次一筆、一個位址、先寫完再讀', en: 'One operation, one address, writes then reads' }, { zh: 'MVP 不需要同時存取或碰撞規則', en: 'No simultaneous access or collision rules in the MVP' }]
      ] },
    { title: { zh: '內部硬體', en: 'Internal hardware' },
      head: [{ zh: '元件', en: 'Element' }, { zh: '大小／角色', en: 'Size / role' }],
      rows: [
        [{ zh: '提案的論文 8T cell', en: 'Proposed paper 8T cells' }, { zh: '16 × 16；256 bit；每 cell 4 儲存 + 4 存取', en: '16 × 16; 256 bits; 4 latch + 4 access per cell' }],
        [{ zh: '共用 row 解碼', en: 'Shared row decoder' }, { zh: '一個 4→16，在 08 的 periph_ctrl（解碼 07 保持住的 m_addr），沒有新的位址暫存器', en: 'One 4→16 in 08’s periph_ctrl (of the m_addr 07 holds), no new address register' }],
        [{ zh: 'A 寫入 WL driver', en: 'A write-WL drivers' }, { zh: '16 條，各帶 16 個 A 存取 gate', en: '16, each with 16 A access gates' }],
        [{ zh: 'B 讀取 WL driver', en: 'B read-WL drivers' }, { zh: '16 條，各帶 16 個 B 存取 gate', en: '16, each with 16 B access gates' }],
        [{ zh: 'A 寫入 bitline／驅動', en: 'A write bitlines / drivers' }, { zh: '16 對 BL_A/BLB_A，整個 row', en: '16 BL_A/BLB_A pairs, full row' }],
        [{ zh: 'B 讀取 bitline／conditioning', en: 'B read bitlines / conditioning' }, { zh: '16 對 BL_B/BLB_B＋precharge', en: '16 BL_B/BLB_B pairs + precharge' }],
        [{ zh: 'B sense', en: 'B sensing' }, { zh: '16 個差動讀取，拓樸未定', en: '16 differential channels, topology open' }],
        [{ zh: '初始 capture', en: 'Initial capture' }, { zh: 'B08 RET_HOLD128[15:0]（cleanup 前）', en: 'B08 RET_HOLD128[15:0] (before cleanup)' }],
        [{ zh: '32-bit 組合', en: '32-bit assembly' }, { zh: 'CI 的 LO16＋共用 DATA_REG[15:0]（高半字）', en: 'CI LO16 + shared DATA_REG[15:0] (high)' }]
      ],
      note: { zh: '用論文 8T 的話 cell 本身 256 × 8 = 2,048 顆電晶體，不含周邊。MVP 不需要 A 埠 sense 或 B 埠寫入驅動，但每個 cell 的兩對存取電晶體都要保留。', en: 'With the paper 8T: 256 × 8 = 2,048 cell transistors, excluding periphery. The MVP needs no port-A sense or port-B write drivers, but both access pairs stay in every cell.' } }
  ],
  about: [
    { zh: 'slot s = 4g + j（0…7）：row 2s = raw_sum[s][15:0]、row 2s+1 = raw_sum[s][31:16]；`dm_addr[3:0] = {slot, half_sel}`。例子：g = 1、j = 2 → slot 6 → row 12／13；−6 = 0xFFFFFFFA → row 12 = 0xFFFA、row 13 = 0xFFFF。組合時用 {高, 低}，不要先把低半字做 sign-extend。', en: 'Slot s = 4g + j (0…7): row 2s = raw_sum[s][15:0], row 2s+1 = raw_sum[s][31:16]; `dm_addr[3:0] = {slot, half_sel}`. Example: g = 1, j = 2 → slot 6 → rows 12/13; −6 = 0xFFFFFFFA → row 12 = 0xFFFA, row 13 = 0xFFFF. Combine as {high, low}; never sign-extend the low half first.' },
    { zh: '**一對不是原子的 32-bit 寫入**：低半字寫完、高半字還沒完成時，記憶體裡是新低＋舊高。靠 controller 的順序保證：8 對都 commit 之前不准讀；錯誤／reset 作廢 job，不會用到撕裂的一對。', en: '**A pair is not an atomic 32-bit write**: after the low write and before the high completes, memory holds new low + old high. Controller ordering protects it: no reads until all eight pairs commit; faults/resets invalidate the job.' },
    { zh: '讀取：PREP precharge B 埠 → GAP → ACCESS 開 WL_B → SENSE → CAPTURE 進 RET_HOLD（在 RELEASE／RECOVER 之前）→ CI 存低半字到 LO16、高半字到 DATA_REG[15:0] → raw32 給後處理。', en: 'Read: PREP precharges port B → GAP → ACCESS raises WL_B → SENSE → CAPTURE into RET_HOLD (before RELEASE/RECOVER) → CI puts low in LO16, high in DATA_REG[15:0] → raw32 to post-processing.' },
    { zh: '每個成功的 job 會覆寫全部 16 個 row，所以不需要主機預載、清除掃描或額外的 serial 命令。', en: 'Every successful job overwrites all 16 rows, so no host preload, clear sweep or extra serial opcode is needed.' },
    { zh: '完成只代表計時序列執行完；沒有類比寫入成功偵測、ECC、read-verify。CLK 打的是 B08／CI 的暫存器，不直接打 cell；reset 不清 DOMEM。', en: 'Completion means the timed sequence ran; no analog write detector, ECC or read-verify. CLK clocks B08/CI registers, not the cells; reset does not erase DOMEM.' }
  ],
  widgets: ['bitmap-domem'],
  signals: [
    { name: 'dm_sensed', w: '16', from: 'domem', to: 'wl-driver', zh: 'B 埠 sense 恢復後的讀出 word，在量好的 capture 視窗內有效。', en: 'Restored port-B read word, valid in the characterized capture window.' }
  ],
  params: {}
});
