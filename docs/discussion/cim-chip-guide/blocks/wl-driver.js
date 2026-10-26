// 08 WL 驅動、脈衝排序與記憶體周邊 ｜ 08 WL drivers, pulse sequencing and memory periphery — Irene + Hans
// （合併舊 wl-driver.js〔Irene〕與 pulse-gen.js〔Hans〕；資料夾名稱 docs/architecture/08-wl-driver/）
// 內容來源：Irene 10/25 docs/architecture/blocks/08-memory-periphery.md（commit f4a08a8）
CIM.block({
  id: 'wl-driver',
  owner: ['irene', 'hans'],
  ownerFrom: { zh: '合併舊 wl-driver.js（Irene）與 pulse-gen.js（Hans），待組內確認分工', en: 'Merges the old wl-driver.js (Irene) and pulse-gen.js (Hans); team to confirm the split' },
  kind: 'both',
  stage: 'design',
  updated: '2026-10-25',
  ref: {
    no: '08', diagram: 'arch/08-wl-driver.svg', src: 'docs/architecture/08-wl-driver/',
    status: { zh: 'Hardware v1：Irene 確認「先用 clock 計數的 phase」，只有電路模擬證明不夠時才加局部脈衝整形。暫存的控制 strobe、權重與回傳 capture 已定義；計數值、clock 和 cell 時序都還沒驗證。', en: 'Hardware v1: Irene confirmed “clock-counted phases first”, adding local pulse shaping only if circuit simulation requires it. Registered strobes and weight/return capture defined; counts, clock and cell timing unverified.' }
  },
  changed: [
    { zh: '舊的「權重驅動」和「脈衝產生器」合成一個周邊區塊，負責三塊記憶體的解碼、驅動、precharge、sense、capture 和時序。', en: 'The old WL driver and pulse generator become one periphery block owning decode, drive, precharge, sense, capture and timing for all three memories.' },
    { zh: '**拿掉延遲鏈和 3-bit trim**（`pg_trim`）：改成 phase FSM＋計數器，duration 是編譯時常數，沒有可程式的 trim 暫存器。', en: '**Delay chains and 3-bit trims (`pg_trim`) are gone**: a phase FSM + counter with compile-time durations, no programmable trim register.' },
    { zh: '權重 latch 變成 `W_HOLD[15:0]`：一個 plane 要保持 8 次 p 運算（不是舊的「兩組各一拍」）。新增 `RET_HOLD[15:0]` 在清除前先 capture 讀值／乘積。', en: 'The weight latch becomes `W_HOLD[15:0]`, held across eight p operations (not the old “one cycle per input set”). New `RET_HOLD[15:0]` captures reads/products before cleanup.' }
  ],
  name:   { zh: '08 WL 驅動、脈衝排序與記憶體周邊', en: '08 WL drivers, pulse sequencing and memory periphery' },
  short:  { zh: '08 WL/周邊', en: '08 WL / periphery' },
  oneLine: {
    zh: 'CI 給穩定的 target／op／位址／寫入資料；這裡依序產生陣列控制、驅動有負載的線、在有效視窗內 capture 讀值或乘積，再回一個保持住的完成給 CI。',
    en: 'CI supplies a stable target/op/address/write word; this block orders the array controls, drives the loaded lines, captures reads or products inside their valid window, and returns a held completion to CI.'
  },
  tasks: [
    { zh: '行為 Verilog：`PH_STATE[3:0]`（11 狀態）、`PH_COUNT[CW-1:0]`、暫存的 `CTRL_Q[6:0]` = {CAP, EVAL, SAE, RWL, WWL, WDRV, PRE}；duration 用符號常數，先接陣列 stub 測排序。', en: 'Behavioural Verilog: `PH_STATE[3:0]` (11 states), `PH_COUNT[CW-1:0]`, registered `CTRL_Q[6:0]` = {CAP, EVAL, SAE, RWL, WWL, WDRV, PRE}; symbolic durations and array stubs to test sequencing first.', done: false },
    { zh: '`W_HOLD[15:0]`＋`W_VALID`：Weight READ 的 CAPTURE 存入；16 個實體 buffer 驅動 `weight_lines[k]`（每條帶 16 個 NAND 輸入加走線）。Weight WRITE、reset、錯誤會清 W_VALID。', en: '`W_HOLD[15:0]` + `W_VALID`: loaded at the Weight READ CAPTURE; 16 physical buffers drive `weight_lines[k]` (16 NAND inputs plus wire each). Weight WRITE, reset and errors clear W_VALID.', done: false },
    { zh: '`RET_HOLD[15:0]`：DOMEM READ／DAMEM COMPUTE 在**關掉 evaluation／sensing 之前** capture，保持到 cleanup 和 CI 接受。', en: '`RET_HOLD[15:0]`: DOMEM READ / DAMEM COMPUTE capture **before** evaluation/sensing turns off, held through cleanup and CI acceptance.', done: false },
    { zh: '客製電路：WL buffer、寫入驅動、precharge／equalization、sense、capture／restoration；跟三塊記憶體的頁面對齊（同一組實體，不要做兩份）。', en: 'Custom circuits: WL buffers, write drivers, precharge/equalization, sensing, capture/restoration—aligned with the three memory sheets (one physical set, not two).', done: false },
    { zh: '量測下表每一項（含有負載的線、角落、mismatch），解出一個共同 Tclk＋整數 phase 數，**同時**滿足最小和最大視窗；解不出來再加最小的局部脈衝整形。', en: 'Measure every entry in the table below (loaded lines, corners, mismatch) and solve one common Tclk + integer phase counts that meet **both** minimum and maximum windows; only if none exists, add the smallest local pulse shaping.', done: false },
    { zh: 'RTL assertion：一個請求一個完成、一次 capture、共用路徑上 PRE 不和寫入／存取重疊、每個 target 的 WL onehot0、未選陣列不動、WL 降下後寫入資料還在、p 運算期間 W_HOLD 不變、回應保持時存取控制全關、權重 capture 前不能 COMPUTE。', en: 'RTL assertions: one request one completion, one capture, no PRE with active write/access on a shared path, onehot0 WL per target, non-selected arrays inactive, write data held after WL falls, W_HOLD stable across p operations, access controls off while a response is held, no COMPUTE before weight capture.', done: false },
    { zh: 'Layout／post-layout：客製電路 DRC/LVS、抽出有負載的線，重新量時間並更新 phase 常數。', en: 'Layout/post-layout: DRC/LVS for the custom circuits, extract loaded nets, re-measure timing and update the phase constants.', done: false }
  ],
  deliver: [
    { zh: '`periph_ctrl.v`（phase FSM、計數器、CTRL_Q、W_HOLD、RET_HOLD、握手）和測試平台。', en: '`periph_ctrl.v` (phase FSM, counter, CTRL_Q, W_HOLD, RET_HOLD, handshake) and its testbench.' },
    { zh: 'WL／寫入／precharge／sense 電路的 GDS、LEF、SPICE；量測表與選定的 Tclk 和 phase 數。', en: 'GDS, LEF, SPICE for the WL/write/precharge/sense circuits; the measurement table and the chosen Tclk and phase counts.' }
  ],
  questions: [
    { zh: '讀取時 RWL 要不要一直開到 sense／capture（表裡的 H）？由實際 cell 決定。', en: 'Does RWL stay on through sense/capture (H in the table)? Decided by the actual cell.' },
    { zh: 'DAMEM 的 3T 路徑需不需要 precharge／evaluate（表裡的 D／E）？論文 Fig. 4(a) 沒有這個 pin，不能因此在 cell 裡加電晶體。', en: 'Does the DAMEM 3T path need precharge/evaluate (D/E in the table)? Paper Fig. 4(a) shows no such pin—this is no licence to add cell transistors.' },
    { zh: '單端 sense 可以用 restoring inverter 取代差動 SA；用哪種要在抽出負載和變異下驗證。', en: 'Single-ended sensing may use a restoring inverter instead of a clocked SA; choose under extracted loading and variation.' }
  ],
  floorplan: {
    w: 440, h: 240,
    boxes: [
      { x: 0, y: 0, w: 140, h: 76, k: 'logic', t: { zh: 'phase FSM', en: 'Phase FSM' }, s: 'PH_STATE · PH_COUNT · CTRL_Q' },
      { x: 0, y: 84, w: 140, h: 70, k: 'logic', t: 'W_HOLD16', s: { zh: '＋16 個權重線 buffer', en: '+ 16 weight-line buffers' } },
      { x: 0, y: 162, w: 140, h: 78, k: 'logic', t: 'RET_HOLD16', s: { zh: '握手／錯誤', en: 'handshake / error' } },
      { x: 152, y: 0, w: 150, h: 76, k: 'periph', t: { zh: 'WS：5→32 解碼', en: 'WS: 5→32 decode' }, s: 'WL drv · pre · sense · wdrv' },
      { x: 152, y: 84, w: 150, h: 70, k: 'periph', t: { zh: 'DAMEM：4→16 解碼', en: 'DAMEM: 4→16 decode' }, s: { zh: 'WWL · 寫入驅動', en: 'WWL · write drivers' } },
      { x: 152, y: 162, w: 150, h: 78, k: 'periph', t: { zh: 'DOMEM：共用 4→16', en: 'DOMEM: shared 4→16' }, s: 'WL_A / WL_B · pre · sense' },
      { x: 314, y: 0, w: 126, h: 76, k: 'io', t: '→ Weight SRAM' },
      { x: 314, y: 84, w: 126, h: 70, k: 'io', t: '→ DAMEM' },
      { x: 314, y: 162, w: 126, h: 78, k: 'io', t: '→ DOMEM' }
    ],
    pins: [
      { side: 'left', at: 0.12, t: 'm_req_valid', dir: 'in' },
      { side: 'left', at: 0.26, t: 'm_target / m_op / m_addr', dir: 'in' },
      { side: 'left', at: 0.4, t: 'm_wdata[15:0]', dir: 'in' },
      { side: 'left', at: 0.62, t: 'm_rsp_ready', dir: 'in' },
      { side: 'left', at: 0.78, t: 'm_rsp_valid / m_rdata[15:0]', dir: 'out' },
      { side: 'left', at: 0.92, t: 'm_idle / m_quiescent', dir: 'out' },
      { side: 'top', at: 0.16, t: 'CLK', dir: 'in' }
    ]
  },
  tables: [
    { title: { zh: '數位儲存（45 + CW bit）', en: 'Digital storage (45 + CW bits)' },
      head: [{ zh: '暫存器', en: 'Register' }, 'Bit', { zh: '用途', en: 'Purpose' }],
      rows: [
        ['PH_STATE', '4', { zh: '11 個 phase／握手狀態', en: 'Eleven phase/handshake states' }],
        ['PH_COUNT', 'CW', { zh: '0…N−1，每進一個 phase 清 0', en: '0…N−1, cleared on each phase entry' }],
        ['CTRL_Q', '7', 'PRE, WDRV, WWL, RWL, SAE, EVAL, CAP'],
        ['W_HOLD', '16', { zh: '保留的權重 plane（Weight READ 後才 capture）', en: 'Retained weight plane (captured only after a Weight READ)' }],
        ['RET_HOLD', '16', { zh: 'DOMEM 讀值或 DAMEM 乘積；保持過 recovery／回應', en: 'DOMEM read or DAMEM products; held through recovery/response' }],
        ['W_VALID', '1', { zh: '權重 plane 可以拿來 COMPUTE', en: 'Weight plane available for COMPUTE' }],
        ['ERROR_Q', '1', { zh: '保持住的邏輯錯誤', en: 'Held logical error' }]
      ],
      note: { zh: 'CW = max(1, ceil(log2(NMAX)))；duration 是 target/op/phase 選的編譯時常數，不是新的軟體暫存器。', en: 'CW = max(1, ceil(log2(NMAX))); durations are compile-time constants picked by target/op/phase, not new software registers.' } },
    { title: { zh: 'Phase FSM', en: 'Phase FSM' },
      head: ['Code', { zh: '狀態', en: 'State' }, { zh: '動作／離開', en: 'Action / exit' }],
      rows: [
        ['0', 'BOOT', { zh: '全部關；等 reset 放開後的恢復時間 → IDLE', en: 'All off; wait the characterized reset-release interval → IDLE' }],
        ['1', 'IDLE', { zh: '全部關；收一個請求：合法 → PREP、非法 → RECOVER 帶錯誤', en: 'All off; accept one request: legal → PREP, illegal → RECOVER with error' }],
        ['2', 'PREP', { zh: 'READ：precharge；WRITE：WL 關、資料與驅動開；COMPUTE：只準備選到的路徑', en: 'READ: precharge; WRITE: data/drivers on with WL off; COMPUTE: prepare only the selected path' }],
        ['3', 'GAP', { zh: 'precharge 和 WL 都關，留非重疊時間；WRITE 驅動保持', en: 'Precharge and WLs off for non-overlap; WRITE keeps drivers on' }],
        ['4', 'ACCESS', { zh: 'WRITE：開選到的寫入 WL；READ：開讀取 WL；COMPUTE：讓乘積路徑穩定', en: 'WRITE: selected write WL; READ: read WL; COMPUTE: let the product path settle' }],
        ['5', 'SENSE', { zh: 'READ：bitline 拉開後開 sense；COMPUTE：維持有效條件；WRITE 跳過', en: 'READ: sense after enough development; COMPUTE: hold valid conditions; WRITE skips' }],
        ['6', 'CAPTURE', { zh: '來源還有效時存進 W_HOLD 或 RET_HOLD，一次；WRITE 跳過', en: 'One capture into W_HOLD or RET_HOLD while the source is valid; WRITE skips' }],
        ['7', 'RELEASE', { zh: '關 WL／evaluation／sense；WRITE 還保持資料到 hold time', en: 'Lower WL/evaluation/sense; WRITE still holds data for hold time' }],
        ['8', 'RECOVER', { zh: '全部關，等線恢復 → RESP', en: 'All off; wait for line recovery → RESP' }],
        ['9', 'RESP', { zh: '保持的完成＋quiescent；CI ack → IDLE（錯誤 → HALT）', en: 'Held completion + quiescent; CI ack → IDLE (error → HALT)' }],
        ['10', 'HALT', { zh: '全部關、權重無效；要 reset', en: 'All off, weights invalid; reset required' }]
      ],
      note: { zh: 'READ／COMPUTE：PREP → GAP → ACCESS → SENSE → CAPTURE → RELEASE → RECOVER → RESP。WRITE：PREP → GAP → ACCESS → RELEASE → RECOVER → RESP。11…15 非法：安全關閉 → HALT。', en: 'READ/COMPUTE: PREP → GAP → ACCESS → SENSE → CAPTURE → RELEASE → RECOVER → RESP. WRITE: PREP → GAP → ACCESS → RELEASE → RECOVER → RESP. Codes 11…15 are illegal: safe off → HALT.' } },
    { title: { zh: '名義 CTRL_Q 圖樣', en: 'Nominal CTRL_Q patterns' },
      head: [{ zh: '操作／phase', en: 'Operation / phase' }, 'PRE', 'WDRV', 'WWL', 'RWL', 'SAE', 'EVAL', 'CAP'],
      rows: [
        ['READ PREP', '1', '0', '0', '0', '0', '0', '0'],
        ['READ GAP', '0', '0', '0', '0', '0', '0', '0'],
        ['READ ACCESS', '0', '0', '0', '1', '0', '0', '0'],
        ['READ SENSE', '0', '0', '0', 'H', '1', '0', '0'],
        ['READ CAPTURE', '0', '0', '0', 'H', '1', '0', '1'],
        ['WRITE PREP/GAP', '0', '1', '0', '0', '0', '0', '0'],
        ['WRITE ACCESS', '0', '1', '1', '0', '0', '0', '0'],
        ['WRITE RELEASE', '0', '1', '0', '0', '0', '0', '0'],
        ['COMPUTE PREP', 'D', '0', '0', '0', '0', '0', '0'],
        ['COMPUTE GAP', '0', '0', '0', '0', '0', '0', '0'],
        ['COMPUTE ACCESS/SENSE', '0', '0', '0', '0', '0', 'E', '0'],
        ['COMPUTE CAPTURE', '0', '0', '0', '0', '0', 'E', '1'],
        ['RECOVER/RESP/IDLE/BOOT/HALT', '0', '0', '0', '0', '0', '0', '0']
      ],
      note: { zh: 'H = 讀取 WL 是否要一直開（看 cell）；D／E = 只有 3T 路徑真的需要時才有。', en: 'H = whether the read WL stays on (cell-dependent); D/E = only if the 3T path really needs them.' } },
    { title: { zh: '陣列端：每塊記憶體收什麼、送什麼', en: 'Array side: what each memory receives and returns' },
      head: [{ zh: '陣列／路徑', en: 'Array / path' }, { zh: '收到的數位輸入', en: 'Digital inputs received' }, { zh: '驅動到陣列', en: 'Driven toward the array' }, { zh: '陣列回傳', en: 'Returned from the array' }],
      rows: [
        ['Weight SRAM 32×16', 'addr5, data16', 'ws_wl[31:0], ws_pre, ws_sae, ws_wdrv_en, ws_wdata[15:0]', { zh: 'ws_sensed[15:0] → W_HOLD', en: 'ws_sensed[15:0] → W_HOLD' }],
        [{ zh: 'DAMEM 16×16 寫入', en: 'DAMEM 16×16 write' }, 'addr4, data16', { zh: 'da_wwl[15:0], da_wdrv_en, da_wdata[15:0]；整個 row', en: 'da_wwl[15:0], da_wdrv_en, da_wdata[15:0]; full row' }, { zh: 'MVP 不需要一般 DAMEM 讀取', en: 'No ordinary DAMEM read in this MVP' }],
        [{ zh: 'DAMEM 運算', en: 'DAMEM compute' }, { zh: 'column4、保留的權重 16', en: 'column4, retained weight16' }, { zh: 'weight_lines[15:0], da_col_sel[3:0]，必要時 da_pre/da_eval', en: 'weight_lines[15:0], da_col_sel[3:0], da_pre/da_eval only if needed' }, { zh: 'da_product_selected[15:0] → RET_HOLD', en: 'da_product_selected[15:0] → RET_HOLD' }],
        ['DOMEM 16×16', 'addr4, data16', 'dm_wwl[15:0], dm_rwl[15:0], dm_pre, dm_sae, dm_wdrv_en, dm_wdata[15:0]', { zh: 'dm_sensed[15:0] → RET_HOLD', en: 'dm_sensed[15:0] → RET_HOLD' }]
      ],
      note: { zh: '「WL」有兩個意思：wordline 選 SRAM 的儲存 row；weight line 把權重 bit 送到 DAMEM 一整列的 16 個 NAND。乘法時絕對不能開 DAMEM 的儲存寫入 wordline。', en: '“WL” has two meanings: a wordline selects an SRAM storage row; a weight line feeds one weight bit to the 16 NAND inputs of a DAMEM row. Multiplication must never assert DAMEM’s storage-write wordline.' } },
    { title: { zh: '要量的時間（決定 phase 數）', en: 'What must be measured (sets the phase counts)' },
      head: [{ zh: '量測', en: 'Measurement' }, { zh: '用在', en: 'Used for' }],
      rows: [
        [{ zh: 'precharge／equalization 穩定與殘留', en: 'Precharge/equalization settling and residue' }, { zh: 'PREP 最小值', en: 'Minimum PREP' }],
        [{ zh: 'precharge 關 → WL／evaluation，含 skew', en: 'Precharge-off → WL/evaluation incl. skew' }, { zh: 'GAP／非重疊', en: 'GAP / non-overlap' }],
        [{ zh: '寫入 bitline setup、最小寫入 WL 寬度、最大安全曝露', en: 'Write bitline setup, minimum write WL width, max safe exposure' }, { zh: 'PREP／ACCESS 上下限', en: 'PREP/ACCESS bounds' }],
        [{ zh: 'WL 真正降下後的資料 hold', en: 'Write data hold after the actual WL falls' }, 'RELEASE'],
        [{ zh: '讀取 bitline 拉開、sense offset、read disturb', en: 'Read bitline development, sense offset, read disturb' }, { zh: 'ACCESS／SENSE 上下限', en: 'ACCESS/SENSE min/max' }],
        [{ zh: 'sense／restorer／輸出 MUX 延遲與 capture setup/hold', en: 'Sense/restorer/output-mux delay and capture setup/hold' }, { zh: 'SENSE／CAPTURE 位置', en: 'SENSE/CAPTURE placement' }],
        [{ zh: '動態 DOUT 有效／保持視窗（如果有）', en: 'Dynamic DOUT valid/retention window, if any' }, { zh: 'capture 前與 evaluate 的上限', en: 'Upper bound before capture and on evaluate' }],
        [{ zh: 'WL／SAE／eval 關掉與線恢復', en: 'WL/SAE/eval deassertion and line recovery' }, { zh: 'quiescent 前的 RELEASE／RECOVER', en: 'RELEASE/RECOVER before m_quiescent' }],
        [{ zh: '權重 latch／buffer 帶 16 個負載的延遲', en: 'Weight latch/buffer delay with 16 loads per line' }, { zh: '乘積取樣前的時間', en: 'Time before product sampling' }]
      ],
      note: { zh: '把 clock、driver、sense 的 skew 和抽出的走線都算進不等式。放慢 clock 對動態／漏電節點不一定安全——最大視窗也要滿足。', en: 'Include clock/driver/sense skew and extracted wires in the inequalities. A slower clock is not automatically safe for dynamic/leaky nodes—maximum windows must hold too.' } }
  ],
  code: `// periph_ctrl.v — clock-counted memory phases (Irene 10/25 hardware proposal v1; behavioural, not simulated)
module periph_ctrl #(
  parameter integer CW = 3                    // max(1, ceil(log2(NMAX))) after characterization
)(
  input  wire        CLK, RST_N, TEST_SCAN,   // enter TEST_SCAN only while idle
  // CI side
  input  wire        m_req_valid,
  input  wire [1:0]  m_target, m_op,
  input  wire [4:0]  m_addr,
  input  wire [15:0] m_wdata,
  output wire        m_req_ready, m_idle,
  input  wire        m_rsp_ready,
  output wire        m_rsp_valid, m_rsp_error, m_quiescent,
  output wire [15:0] m_rdata,                 // W_HOLD (Weight READ), RET_HOLD (DOMEM READ / COMPUTE), 0 otherwise
  // array side (logical, active-high requests; translate polarity locally)
  output wire [15:0] weight_lines,            // from W_HOLD through 16 buffers
  input  wire [15:0] ws_sensed, da_product_selected, dm_sensed
);
  localparam BOOT=4'd0, IDLE=4'd1, PREP=4'd2, GAP=4'd3, ACCESS=4'd4, SENSE=4'd5,
             CAPTURE=4'd6, RELEASE=4'd7, RECOVER=4'd8, RESP=4'd9, HALT=4'd10;
  reg [3:0]    PH_STATE;
  reg [CW-1:0] PH_COUNT;
  reg [6:0]    CTRL_Q;                         // {CAP, EVAL, SAE, RWL, WWL, WDRV, PRE}
  reg [15:0]   W_HOLD, RET_HOLD;
  reg          W_VALID, ERROR_Q;
  assign m_idle       = (PH_STATE == IDLE);
  assign m_req_ready  = m_idle && RST_N && !TEST_SCAN;
  assign m_quiescent  = ((PH_STATE == IDLE) || (PH_STATE == RESP) || (PH_STATE == HALT)) && (CTRL_Q == 7'd0);
  assign weight_lines = W_HOLD;
  // TODO 1: per target/op/phase compile-time durations; PH_COUNT counts 0..N-1 (no wrap as completion)
  // TODO 2: register next-phase qualifiers into CTRL_Q; qualify with stable target/address; never drive WLs from raw decode
  // TODO 3: CAPTURE loads W_HOLD (+W_VALID) or RET_HOLD exactly once; COMPUTE without W_VALID -> error, no evaluation
  // TODO 4: RESP holds m_rsp_valid / data until m_rsp_ready; reset -> BOOT; errors -> HALT
endmodule`,
  about: [
    { zh: '兩種實作在同一個原始邊界裡：phase FSM、計數器、常數表、暫存的 strobe、握手用 Verilog；WL／權重線 buffer、寫入驅動、precharge、sense、capture／restoration 是客製電路；解碼器和輸出選擇放在陣列旁邊，整合時再決定標準 cell 或客製。', en: 'Two kinds of implementation share the original boundary: phase FSM, counter, constants, registered strobes and handshake in Verilog; WL/weight-line buffers, write drivers, precharge, sense and capture/restoration as custom circuits; decoders and output selection next to the arrays, standard or custom decided at integration.' },
    { zh: '暫存 strobe 很重要：不要讓 state／counter 的組合解碼直接驅動敏感的 wordline。先把下一個 phase 的 qualifier 存進 CTRL_Q，再配合穩定的 target／位址去 buffer。', en: 'Registered strobes matter: never let raw state/counter decode drive sensitive wordlines. Register the next phase’s qualifiers into CTRL_Q, then qualify with the stable target/address and buffer.' },
    { zh: '流程：讀權重 row → CAPTURE 存進 W_HOLD → 16 個 buffer 驅動權重線 → 8 次 p 運算都用同一個 plane，之後 controller 才讀下一個 plane。', en: 'Flow: read a weight row → CAPTURE into W_HOLD → 16 buffers drive the weight lines → all eight p operations use that plane, then the controller reads the next one.' },
    { zh: '沒有類比的寫入成功偵測、ECC 或 read-verify：完成只代表「已驗證的計時序列執行完」，不能偵測每一個邊緣 cell 或寫入失敗。正確性靠電路驗證和端到端比對。', en: 'No analog write-success detector, ECC or read-verify: completion means a characterized timed sequence ran, not proof that every marginal cell or write is right. Correctness comes from circuit characterization and end-to-end comparison.' },
    { zh: '論文 Fig. 6 的 CPU 子週期時序、舊頁面的 `tcim = 1` 和兩拍重用都不是 MVP 的脈衝寬度。沒有假設的頻率、角落、trim 值或延遲。', en: 'The paper’s Fig. 6 CPU sub-cycle timing, the old page’s `tcim = 1` and two-cycle reuse are not MVP pulse widths. No frequency, corners, trims or latency are assumed.' },
    { zh: 'Reset 把邏輯控制關掉、回 BOOT、清 ERROR／W_VALID；寫入中 reset 可能留下不確定的 word，要 reset＋重新載入。不要用 scan hold 來「暫停」類比操作。', en: 'Reset turns logical controls off, returns to BOOT and clears ERROR/W_VALID; a reset mid-write may leave an uncertain word, so reset + reload. Never use scan hold to “pause” an analog operation.' }
  ],
  widgets: ['link-timing'],
  signals: [
    { name: 'm_req_ready / m_idle', w: '1 / 1', from: 'wl-driver', to: 'cim-interface', zh: '在 IDLE、可以收一個請求。', en: 'In IDLE; one request can be accepted.' },
    { name: 'm_rsp_valid / m_rsp_error / m_rdata', w: '1 / 1 / 16', from: 'wl-driver', to: 'cim-interface', zh: '保持住的完成、邏輯錯誤、capture 的結果。', en: 'Held completion, logical error, captured result.' },
    { name: 'm_quiescent', w: '1', from: 'wl-driver', to: 'cim-interface', zh: 'recovery 做完、所有控制 qualifier 都關；回應可能還在保持。', en: 'Recovery done and all qualifiers off; a response may still be held.' },
    { name: 'ws_wl_en / ws_pre / ws_sae / ws_wdrv_en', w: '1 each', from: 'wl-driver', to: 'weight-sram', zh: '權重 SRAM 的 row 致能、precharge、sense、寫入驅動（解碼成 ws_wl[31:0]）。', en: 'Weight SRAM row enable, precharge, sense, write drivers (decoded to ws_wl[31:0]).' },
    { name: 'ws_wdata', w: '16', from: 'wl-driver', to: 'weight-sram', zh: '整個 row 的寫入資料（沒有 byte mask）。', en: 'Full-row write data (no byte masks).' },
    { name: 'weight_lines', w: '16', from: 'wl-driver', to: 'damem', zh: 'W_HOLD 經 16 個 buffer；第 k 條給 row k 的 16 個 NAND。', en: 'W_HOLD through 16 buffers; line k feeds the 16 NANDs of row k.' },
    { name: 'da_row_addr / da_col_sel', w: '4 / 4', from: 'wl-driver', to: 'damem', zh: '寫入 row／運算 column（可共用一個 da_addr[3:0]）。', en: 'Write row / compute column (may share one da_addr[3:0]).' },
    { name: 'da_wwl_en / da_wdrv_en / da_wdata', w: '1 / 1 / 16', from: 'wl-driver', to: 'damem', zh: 'DAMEM 寫入 WL、寫入驅動、{A1[k], A0[k]}。', en: 'DAMEM write WL, write drivers, {A1[k], A0[k]}.' },
    { name: 'da_compute', w: '1', from: 'wl-driver', to: 'damem', zh: '運算視窗內讓選到的乘積有效；不會寫儲存。', en: 'Qualifies the selected product in the compute window; never writes storage.' },
    { name: 'dm_wwl_en / dm_rwl_en / dm_wdrv_en / dm_pre / dm_sae', w: '1 each', from: 'wl-driver', to: 'domem', zh: 'DOMEM A 埠寫入 WL、B 埠讀取 WL、寫入驅動、B 埠 precharge、sense。', en: 'DOMEM port-A write WL, port-B read WL, write drivers, port-B precharge, sense.' },
    { name: 'dm_wdata', w: '16', from: 'wl-driver', to: 'domem', zh: 'CCU ACC 的低或高 16 bit。', en: 'Low or high 16 bits of the CCU ACC.' }
  ],
  params: {
    prep: { value: 1, zh: 'PREP 拍數（估算用）', en: 'PREP clocks (estimate)' },
    gap: { value: 1, zh: 'GAP 拍數', en: 'GAP clocks' },
    access: { value: 1, zh: 'ACCESS 拍數', en: 'ACCESS clocks' },
    sense: { value: 1, zh: 'SENSE 拍數', en: 'SENSE clocks' },
    release: { value: 1, zh: 'RELEASE 拍數', en: 'RELEASE clocks' },
    recover: { value: 1, zh: 'RECOVER 拍數', en: 'RECOVER clocks' }
  }
});
