// 09 權重 SRAM 32×16（8T feedback-cut，一般 SRAM 模式）｜ 09 Weight SRAM 32×16 in normal 8T mode — Alex
// 內容來源：Irene 10/25 docs/architecture/blocks/09-weight-sram.md（commit f4a08a8）
// 安全功能 10/30 確認要做：PUF 模式要回來（開機時讀 PUF 值做金鑰）。
CIM.block({
  id: 'weight-sram',
  owner: ['alex'],
  kind: 'layout',
  stage: 'design',
  updated: '2026-11-11',
  ref: {
    no: '09', diagram: 'arch/09-weight-sram.svg', src: 'docs/architecture/09-weight-sram/',
    status: { zh: 'Hardware v1：32×16 與 8T feedback-cut cell 已由 Irene 確認。10/30 確認做安全功能：PUF 模式要回來。11/02：單一 cell（原理圖、TT）的 PUF 特性和一般模式讀寫裕度都已驗證，尺寸定為 FBC 400n／存取管 120n；11/15：註冊（enrollment）方式定案（stage G）；製程角 SS 通過，FF 有 13 點待重跑。sense、周邊與時序還沒驗證。', en: 'Hardware v1: 32×16 and the 8T feedback-cut cell confirmed by Irene. Security confirmed on 10/30: PUF mode returns. 11/02: single-cell (schematic, TT) PUF behaviour and normal-mode margins verified; sizing frozen at FBC 400n / access 120n. 11/15: enrollment method settled (stage G); process corners: SS passes, FF has 13 points to rerun. Sensing, periphery and timing not yet verified.' }
  },
  changed: [
    { zh: '11/11：開機的 PUF 評估改成經 07 → 08（PUF_EVAL）：`puf_fbcut`、`puf_eval` 改由 08 給，PUF 不直接碰陣列；權重只從 ASCON 經 07 → 08 寫入。WL 由 08 解碼成 `ws_wl[31:0]` 直接給（照 Hans 11/10 的 periph_ctrl.v）。', en: '11/11: power-up PUF evaluation now goes through 07 → 08 (PUF_EVAL): `puf_fbcut` and `puf_eval` come from 08 and the PUF no longer touches the array; weights are written only from ASCON through 07 → 08. 08 decodes the row and drives `ws_wl[31:0]` directly (as in Hans’s 11/10 periph_ctrl.v).' },
    { zh: '11/02：PUF go/no-go 改成實際模擬結果並和論文對照（舊文字把「多數決後答對率」和「保留位元比例」放在一起比）；單一 cell 一般模式讀寫裕度完成，尺寸定為 FBC 400n／存取管 120n。', en: '11/02: PUF go/no-go now quotes our simulation results next to the paper (the old text compared a post-vote accuracy with a kept-bit fraction); single-cell normal-mode margins done, sizing frozen at FBC 400n / access 120n.' },
    { zh: '10/30：確認做安全功能；原本「有安全時要多做」的項目併進工作清單。', en: '10/30: security confirmed; the former “extra work with security” items are now regular tasks.' },
    { zh: '**10/25 基準不用 PUF 模式**：FBC 開關固定接著（`FBC_RUN` 常數），拿掉 `ws_mode`、`puf_fbcut`、`puf_eval`、`zeroize`。8T FBC cell 和 32×16 容量都沿用 Alex 原本的提案，由 Irene 確認。（10/30 決定做安全功能後，PUF 模式已加回。）', en: '**The 10/25 baseline has no PUF mode**: the FBC switch stays closed (`FBC_RUN` constant); `ws_mode`, `puf_fbcut`, `puf_eval` and `zeroize` are gone. The 8T FBC cell and 32×16 capacity both come from Alex’s original proposal, confirmed by Irene. (The PUF mode came back after the 10/30 security decision.)' },
    { zh: '10/25 基準：權重是主機直接寫的明文（不經 ASCON；10/30 起改成密文經 ASCON，11/11 定為唯一的寫入路）；讀取不再是「每拍一個 row」，而是由 B08 的 phase 計數完成，讀出存在 W_HOLD。', en: '10/25 baseline: weights are plaintext host writes (no ASCON; from 10/30 they are ciphertext through ASCON, the only write path since 11/11); reads are B08 phase sequences, not one row per clock, and land in W_HOLD.' },
    { zh: '權重 bit 名稱改成 q：row = 8j + q（舊頁面寫 j·8 + b）。', en: 'The weight bit is now q: row = 8j + q (the old page said j·8 + b).' }
  ],
  name:   { zh: '09 權重 SRAM 32 × 16（8T，開機當 PUF）', en: '09 Weight SRAM 32 × 16 (8T, PUF at power-up)' },
  short:  { zh: '09 Weight SRAM', en: '09 Weight SRAM' },
  oneLine: {
    zh: '存四個通道各 16 個 S8 權重 = 512 bit，按 bit plane 放：row 8j+q 的 bit k 是 W[j,k] 的 bit q。讀一個 row 就是 16 條權重線要的值。',
    en: 'Stores four channels × 16 S8 weights = 512 bits as bit planes: bit k of row 8j+q is bit q of W[j,k]. One row read is exactly what the 16 weight lines need.'
  },
  tasks: [
    { zh: '**PUF go/no-go（Alex）**：10/30–11/02 單一 cell 模擬（1000 點蒙地卡羅＋雜訊＋電壓/溫度角）。均勻性 48.8%、晶片間漢明距離 50.9%、原始錯誤率約 1.4%（9 個雜訊 seed；論文 14 nm 實測 13.5%）；決定做安全功能。11/15 stage G：晶片上量不到 t_res，改成註冊時 1.0 V 讀 3 次、0.85 V 和 1.15 V 各讀 1 次，任何不一致就遮掉（約 6.4%，剩約 479 位），留出測試錯誤率 1.8×10⁻⁴。和論文的對照見下方表格。', en: '**PUF go/no-go (Alex)**: 10/30–11/02 single-cell simulation (1,000-point Monte Carlo + noise + voltage/temperature corners). Uniformity 48.8%, inter-chip HD 50.9%, raw BER about 1.4% over 9 noise seeds (paper, 14 nm silicon: 13.5%); security goes ahead. 11/15 stage G: the chip cannot measure t_res, so enrollment reads 3× at 1.0 V plus once each at 0.85 V and 1.15 V and masks any disagreement (about 6.4%, about 479 bits left); held-out error 1.8×10⁻⁴. See the comparison table below.', done: true },
    { zh: '**PUF 剩下的驗證（Alex）**：製程角 SS 通過（均勻性 49.0%），FF 有 13 點沒量到 t_res，要重跑；08 的 PF_HOLD 最短 1 拍 = 5 ns，但單一 cell 模擬只用 0.2 ns，要做 thold 掃描（0.2／5／10 ns），確認結果不隨保持時間改變；是否要補論文的 Write Reset，看資料殘留 (data remanence) 測試。', en: '**Remaining PUF checks (Alex)**: process corners: SS passes (uniformity 49.0%), FF has 13 points without t_res and must be rerun; 08 holds PF_HOLD for at least 1 clock = 5 ns while the single-cell sim used 0.2 ns, so run a thold sweep (0.2/5/10 ns) and confirm results do not depend on hold time; whether to add the paper’s Write Reset depends on a data-remanence test.', done: false },
    { zh: '定下 8T feedback-cut 的電晶體 netlist：多出的兩顆接哪裡、控制的互補訊號怎麼給、對穩定度和可寫性的影響；用 PDK 確認電源接法。功能示意圖不能拿去過 LVS。11/02 進度：拓樸照 Ashok Fig. 7（兩顆 NMOS FBC 管，閘極接 CUTB），尺寸 PU 120n／PD 300n／存取管 120n／FBC 400n，L 60n；還差 cell 版圖。', en: 'Freeze the 8T feedback-cut transistor netlist: where the two extra devices connect, how complementary controls are supplied, their effect on stability and writability; check supply legality in the PDK. The function sketch cannot pass LVS. 11/02 progress: topology per Ashok Fig. 7 (two NMOS FBC devices gated by CUTB), sizes PU 120n / PD 300n / access 120n / FBC 400n, L 60n; cell layout still to do.', done: false },
    { zh: '單一 cell 一般模式：兩種保持狀態、0→1／1→0 寫入、hold／read SNM、寫入裕度、read disturb、FBC 開關的影響。11/01 結果（FBC 400n／存取管 120n）：hold SNM 333 mV、read SNM 162 mV（6T 162 mV）、寫入裕度 446 mV（6T 361 mV）。原尺寸 read SNM 只有 119 mV，靠加寬 FBC、縮小存取管解決。', en: 'Single cell in normal mode: both retained states, 0→1/1→0 writes, hold/read SNM, write margin, read disturb, FBC switch influence. 11/01 result (FBC 400n / access 120n): hold SNM 333 mV, read SNM 162 mV (6T 162 mV), write margin 446 mV (6T 361 mV). The original sizing had only 119 mV read SNM; fixed by a wider FBC and a narrower access device.', done: true },
    { zh: '周邊（和 B08 同一組）：5→32 row 解碼、32 個 WL driver（每條 16 個 cell）、16 對寫入驅動、16 個 precharge、16 個讀取 sense；沒有 column MUX。', en: 'Periphery (same set as B08): 5→32 row decode, 32 WL drivers (16 cells each), 16 write-driver pairs, 16 precharge channels, 16 read senses; no column mux.', done: false },
    { zh: '有負載的切片：16-cell WL、32-cell bitline pair 加寄生；precharge 殘留、sense 正確、寫入 overdrive、未選 cell 保持。', en: 'Loaded slices: 16-cell WL and 32-cell BL pair plus parasitics; precharge residue, sense correctness, write overdrive, unselected retention.', done: false },
    { zh: '完整 macro：32 個位址、全 0／全 1／棋盤／反棋盤／walking bit／row 相關圖樣、覆寫、鄰居保持；確認 word／bit 順序和主機打包一致。', en: 'Full macro: all 32 addresses, all-0/all-1/checkerboard/inverse/walking-bit/row-dependent patterns, overwrite and neighbour checks; confirm word/bit order matches host packing.', done: false },
    { zh: '**PUF 版圖約束**：cell 和陣列要左右鏡像對稱。Q／QB 兩側負載差要在 0.05 fF 以內（模擬：差 0.05 fF → 0/1 比例 53.5%，0.2 fF → 74%）；如果讀出或 CIM 埠只接在 Q 一側，QB 一側要加一樣的 dummy 負載。', en: '**PUF layout constraint**: cell and array must be mirror-symmetric. Keep the Q/QB load mismatch within 0.05 fF (simulated: 0.05 fF → 53.5% ones, 0.2 fF → 74%); if a read or CIM port hangs only on Q, add an identical dummy load on QB.', done: false },
    { zh: '時序／PVT 量測交給 B08 決定 phase 數；cell／周邊／macro DRC/LVS，抽出後重新量讀寫裕度。', en: 'Hand timing/PVT measurements to B08 for the phase counts; cell/periphery/macro DRC/LVS and re-measured margins after extraction.', done: false },
    { zh: '安全：FBC 控制改成可切換（`puf_fbcut`／`puf_eval`，時序見「怎麼運作」）：開機切斷、預放電、再接回，讀出 PUF 值。', en: 'Security: FBC control becomes switchable (`puf_fbcut`/`puf_eval`, timing under “How it works”): cut, pre-discharge and reconnect at power-up to read the PUF values.', done: false },
    { zh: '安全：寫入驅動多一個「BL、BLB 同時拉到 0」的模式給 PUF 預放電用（一般寫入是一邊 0、一邊 1）。', en: 'Security: the write drivers need a “BL and BLB both low” mode for PUF pre-discharge (a normal write drives one low and one high).', done: false },
    { zh: '安全：金鑰做好後鎖在一般模式，不能再進 PUF 模式。', en: 'Security: After the key is made, lock normal mode; PUF mode cannot be re-entered.', done: false }
  ],
  deliver: [
    { zh: 'cell 與 macro 的 GDS、LEF、SPICE netlist；給協定模擬用的 32×16 行為模型（不要和客製 macro 一起合成）。', en: 'GDS, LEF and SPICE netlist for cell and macro; a 32×16 behavioural model for protocol simulation (never synthesized next to the custom macro).' },
    { zh: '量到的讀寫時序與裕度，交給 B08；PUF 穩定度數據。', en: 'Measured read/write timing and margins for B08; PUF stability data.' }
  ],
  questions: [
    { zh: '**10/30 確定 GO**：PUF 模式要回來——FBC 控制改成可切換（`puf_fbcut`／`puf_eval`）、開機時先產生金鑰再寫權重、之後不能再進 PUF 模式；controller、serial、CSR 也要跟著改。', en: '**GO (10/30)**: PUF mode returns—FBC controls become switchable (`puf_fbcut`/`puf_eval`), the key is made at power-up before weights are written, PUF mode is off-limits afterwards; controller, serial and CSR change too.' },
    { zh: '如果實際的 feedback 網路讓一般記憶體不可靠，要明確重新討論 cell 選擇；8T 不保證比 6T 簡單。**11/01 已解決**：調尺寸後 read SNM 和 6T 一樣、寫入裕度比 6T 高。', en: 'If the actual feedback network prevents reliable normal operation, revisit the cell explicitly; 8T is not proven simpler than 6T. **Resolved 11/01**: after resizing, read SNM matches 6T and write margin exceeds it.' },
    { zh: '整塊轉 90° 讓 16 個 sense 輸出直接對齊 B08 的 W_HOLD／權重線 buffer？', en: 'Rotate the macro 90° so the 16 sense outputs line up with B08’s W_HOLD / weight-line buffers?' }
  ],
  floorplan: {
    w: 440, h: 270,
    boxes: [
      { x: 80, y: 0, w: 280, h: 22, k: 'periph', t: { zh: 'FBC 控制（CUTB；一般模式一直接著）', en: 'FBC control (CUTB; closed in normal mode)' } },
      { x: 0, y: 28, w: 72, h: 180, k: 'periph', t: { zh: '列解碼', en: 'Row dec' }, s: { zh: '在 08 解碼', en: 'in 08' } },
      { x: 80, y: 28, w: 280, h: 180, k: 'array', grid: [32, 16], t: { zh: '8T FBC 陣列', en: '8T FBC array' }, s: '32 × 16 · 512 bit' },
      { x: 80, y: 214, w: 280, h: 26, k: 'periph', t: { zh: '16 個 precharge · 16 個 sense', en: '16 precharge · 16 sense' } },
      { x: 80, y: 244, w: 280, h: 26, k: 'periph', t: { zh: '16 對寫入驅動', en: '16 write-driver pairs' } },
      { x: 366, y: 28, w: 74, h: 180, k: 'periph', t: 'WL drv', s: '× 32' }
    ],
    pins: [
      { side: 'left', at: 0.4, t: 'ws_wl[31:0]', dir: 'in' },
      { side: 'left', at: 0.68, t: 'ws_pre / ws_sae', dir: 'in' },
      { side: 'left', at: 0.86, t: 'puf_fbcut / puf_eval', dir: 'in' },
      { side: 'bottom', at: 0.3, t: 'ws_wdata[15:0]', dir: 'in' },
      { side: 'bottom', at: 0.62, t: 'ws_wdrv_en', dir: 'in' },
      { side: 'right', at: 0.9, t: 'ws_sensed[15:0] → W_HOLD', dir: 'out' }
    ]
  },
  tables: [
    { title: { zh: 'PUF 結果和論文對照', en: 'PUF results vs. the paper' },
      head: [{ zh: '指標', en: 'Metric' }, { zh: '論文（Ashok，14 nm 實測晶片）', en: 'Paper (Ashok, 14 nm silicon)' }, { zh: '我們（65 nm，單一 cell 模擬）', en: 'Ours (65 nm, single-cell simulation)' }],
      rows: [
        [{ zh: '均勻性', en: 'Uniformity' }, { zh: '最小熵 0.91–0.93', en: 'Min-entropy 0.91–0.93' }, { zh: '48.8%（1000 點蒙地卡羅）', en: '48.8% (1,000-point Monte Carlo)' }],
        [{ zh: '晶片間漢明距離', en: 'Inter-chip HD' }, '≈ 50% (192/384)', '50.9%'],
        [{ zh: '原始錯誤率', en: 'Raw BER' }, '13.5%', { zh: '約 1.4%（只含電晶體雜訊）', en: 'about 1.4% (transistor noise only)' }],
        [{ zh: '穩定化', en: 'Stabilization' }, { zh: '多數決 TMV-7 → 6.93%，再用片外 BCH → 0%', en: 'TMV-7 → 6.93%, then off-chip BCH → 0%' }, { zh: '註冊時在 3 個電壓共讀 5 次，不一致就遮掉（約 6.4%）→ 留出測試 1.8×10⁻⁴，再加 3 倍重複碼', en: 'Enrollment: 5 reads at 3 voltages, mask any disagreement (about 6.4%) → held-out 1.8×10⁻⁴, then a 3× repetition code' }],
        [{ zh: '金鑰長度', en: 'Key length' }, '384 bit', '128 bit']
      ],
      note: { zh: '我們的錯誤率低很多，是因為模擬只有元件雜訊，沒有電源雜訊、溫度漂移和老化，不能直接說比論文好；所以設計還是保留多數決、遮罩、重複碼三層保護。詳細數據在 Alex 的 PUF 模擬報告。', en: 'Our BER is much lower because the simulation has device noise only—no supply noise, drift or aging—so it is not a claim of beating the paper; the design keeps all three layers (voting, masking, repetition code). Details are in Alex’s PUF simulation reports.' } },
    { title: { zh: '內部硬體', en: 'Internal hardware' },
      head: [{ zh: '元件', en: 'Element' }, { zh: '大小／責任', en: 'Size / responsibility' }],
      rows: [
        [{ zh: '8T feedback-cut 陣列', en: '8T feedback-cut array' }, { zh: '32 × 16 cell，512 bit', en: '32 × 16 cells, 512 bits' }],
        [{ zh: '位址解碼', en: 'Address decode' }, { zh: '一個 5→32 組合解碼，在 08 的 periph_ctrl（解碼 07 保持住的 m_addr），不是 32 個位址暫存器', en: 'One combinational 5→32 decode in 08’s periph_ctrl (of the m_addr 07 holds), not 32 address registers' }],
        [{ zh: 'WL driver', en: 'Wordline drivers' }, { zh: '32 條，每條帶 16 個 cell 的 WL 電容加走線', en: '32 channels, each loaded by 16 cells plus wire' }],
        [{ zh: '寫入通道', en: 'Write channels' }, { zh: '16 對互補 BL/BLB 驅動，整個 row 寫', en: '16 complementary BL/BLB pairs, full-row writes' }],
        ['Precharge / equalization', { zh: '16 個 bitline pair', en: '16 bitline pairs' }],
        [{ zh: '讀取 sense／restoration', en: 'Read sensing / restoration' }, { zh: '16 個，配合實際 cell 的訊號形式', en: '16 channels matching the real cell’s signal' }],
        [{ zh: 'Feedback 控制', en: 'Feedback control' }, { zh: '一條 CUTB 接到所有 FBC 管：一般模式固定為 1（接著），只在開機 PUF 評估時拉低；任何時候都不能浮接', en: 'One CUTB to every FBC device: held at 1 (closed) in normal mode, pulled low only during power-up PUF evaluation; never floating' }],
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
    { zh: '**PUF 評估（10/30 確認做安全功能）**，一個 row 一次：① `puf_fbcut`=1 → CUTB=0，切斷兩個反相器之間的回授；② `puf_eval`=1 → 開選到的 WL、BL=BLB=0，把 QX／QBX 放到 0（Q、QB 都被推高，原本的資料也被清掉）；③ `puf_eval`=0 先關 WL，再 `puf_fbcut`=0 接回 FBC，cell 由失配決定倒向 0 或 1（模擬約 80 ps 穩定）；④ 用一般讀取讀出 16 bit 給 `puf_ctrl` 多數決。模擬時序：CUTB 低 1.4 ns、WL 脈衝 1.0 ns。11/11 起這個順序由 08 執行（07 的 PUF_EVAL 命令），PUF 經 07 拿回 16 bit。', en: '**PUF evaluation (security confirmed 10/30)**, one row at a time: ① `puf_fbcut`=1 → CUTB=0, cutting the feedback between the two inverters; ② `puf_eval`=1 → selected WL on with BL=BLB=0, discharging QX/QBX to 0 (Q and QB both go high and the old data is lost); ③ `puf_eval`=0 turns the WL off first, then `puf_fbcut`=0 reconnects the FBC and mismatch decides 0 or 1 (about 80 ps to settle in simulation); ④ a normal read sends the 16 bits to `puf_ctrl` for voting. Simulated timing: CUTB low 1.4 ns, WL pulse 1.0 ns. Since 11/11, 08 runs this sequence (the PUF_EVAL command from 07) and the PUF gets the 16 bits back through 07.' },
    { zh: 'PUF 評估會清掉 row 的內容，所以開機一定先做 PUF、再寫權重；金鑰做好後 CUTB 鎖在 1，不能再進 PUF 模式。', en: 'PUF evaluation wipes the row, so power-up always runs the PUF before weights are written; once the key is made, CUTB is locked at 1 and PUF mode cannot be re-entered.' }
  ],
  widgets: ['cell-fbc', 'bitmap-ws', 'board'],
  signals: [
    { name: 'ws_sensed', w: '16', from: 'weight-sram', to: 'wl-driver', zh: '恢復後的讀出 word，只在量好的讀取／capture 視窗內有效。', en: 'Restored read word, valid only inside the characterized read/capture window.' },
    { name: 'puf_fbcut', w: '1', from: 'wl-driver', to: 'weight-sram', zh: '由 08 在 PUF_EVAL 時給（11/11，原本由 PUF 直接給）。1 = 切斷回授（CUTB=0）。一般模式和金鑰做好後固定為 0。', en: '1 = cut the feedback (CUTB=0). Held at 0 in normal mode and after the key is made.' },
    { name: 'puf_eval', w: '1', from: 'wl-driver', to: 'weight-sram', zh: '由 08 在 PUF_EVAL 時給（11/11，原本由 PUF 直接給）。1 = PUF 預放電：開選到的 WL，BL、BLB 都拉到 0。只在 puf_fbcut=1 時有效。', en: '1 = PUF pre-discharge: selected WL on, BL and BLB both low. Valid only while puf_fbcut=1.' }
  ],
  params: {}
});
