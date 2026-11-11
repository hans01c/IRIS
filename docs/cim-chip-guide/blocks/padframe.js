// 15 Padframe、CLK、RST_N、電源、TEST/SCAN、DONE/IRQ ｜ 15 Pads, clock, reset, power, test and IRQ — Hans
// 內容來源：Irene 10/25 original-plan-hardware.md §3、mvp-block-diagram.md §5、blocks/README.md（Block 15：待專門 review）
CIM.block({
  id: 'padframe',
  owner: ['hans'],
  kind: 'layout',
  stage: 'plan',
  updated: '2026-11-11',
  ref: {
    no: '15', diagram: null, src: 'docs/architecture/ (Block 15 dedicated review pending)',
    status: { zh: '要專門 review 接線與實作；各訊號已經出現在每個用到的區塊上。pad 位置、實體尺寸、總面積都還沒定。', en: 'Dedicated connection/implementation review pending; the signals already appear on every block that uses them. Pad positions, dimensions and total area are TBD.' }
  },
  changed: [
    { zh: '10/30：確認做安全功能；原本「有安全時要多做」的項目併進工作清單。', en: '10/30: security confirmed; the former “extra work with security” items are now regular tasks.' },
    { zh: '訊號腳位從 8 個（含 SCLK）變成 7 個：CLK、RST_N、CS_N、MOSI、MISO、DONE_IRQ、TEST_SCAN。**沒有 SCLK、PLL、振盪器或第二個 clock domain。**', en: 'Signal pins go from 8 (with SCLK) to 7: CLK, RST_N, CS_N, MOSI, MISO, DONE_IRQ, TEST_SCAN. **No SCLK, PLL, oscillator or second clock domain.**' },
    { zh: '在 10/25 基準裡 TEST 不用擔心讀出金鑰／PUF（沒有安全功能）。10/30 決定做安全功能，這條已經回來（見工作「TEST_SCAN 要鎖住」）。', en: 'In the 10/25 baseline TEST need not guard a key/PUF (no security). Security was approved on 10/30, so the requirement is back (see the task “lock TEST_SCAN”).' },
    { zh: 'RST_N 不會清 SRAM（舊頁面寫「會清掉金鑰」）。', en: 'RST_N does not erase SRAM (the old page said it clears the key).' }
  ],
  name:   { zh: '15 Padframe、時脈、重置、電源、測試', en: '15 Padframe, clock, reset, power and test' },
  short:  { zh: '15 Pads', en: '15 Pads' },
  oneLine: {
    zh: '原本最上面那排 pad：外部 CLK、RST_N、單時脈 serial（CS_N／MOSI／MISO）、DONE_IRQ、TEST_SCAN，加上分開的 CIM／數位核心電源與 I/O 電源。',
    en: 'The original top pad row: external CLK, RST_N, single-clock serial (CS_N/MOSI/MISO), DONE_IRQ and TEST_SCAN, plus separate CIM/digital core supplies and the I/O supply.'
  },
  tasks: [
    { zh: '從 PDK 的 I/O library 選 pad：數位輸入、輸出、電源、地，都要有 ESD；確認 I/O 與核心電壓的介面合法。', en: 'Pick pads from the PDK I/O library—digital in/out, power, ground, all with ESD—and check the I/O-to-core interface is legal.', done: false },
    { zh: '排 pad：電源 pad 靠近用電的區塊；serial 腳位在數位那一側。下圖是草案。', en: 'Order the pads: power near the blocks that use it, serial pins on the digital side. The sketch is a draft.', done: false },
    { zh: 'CLK 樹：一條外部 CLK 打所有數位暫存器（serial、CSR、controller、AGU、buffer、formatter、CI、CCU、後處理、PUF、ASCON）和 B08 的 phase 暫存器。如果改成 digital top（11/11 提案），時脈樹在 digital top 的 CTS 一起做。', en: 'Clock tree: one external CLK drives all digital registers (serial, CSR, controller, AGU, buffers, formatter, CI, CCU, post, PUF, ASCON) and B08’s phase registers. With a digital top (11/11 proposal), the tree is built by the digital top’s CTS.', done: false },
    { zh: 'RST_N：回 IDLE、清旗標與有效位元、讓週邊回 BOOT；**不清 SRAM**。reset 的上升／放開時序還沒定。', en: 'RST_N: back to IDLE, clear flags and validity, periphery to BOOT; **does not erase SRAM**. Assertion/release timing is still open.', done: false },
    { zh: 'TEST_SCAN：serial 裡的頂層選擇；scan 模式用 MOSI／MISO 當 scan in/out，同一個 CLK 移位。只在 idle 或 reset 時進入；scan 覆蓋範圍待 review。', en: 'TEST_SCAN: a top-level select inside serial; scan mode uses MOSI/MISO for scan in/out with the same CLK. Enter only when idle or in reset; coverage review pending.', done: false },
    { zh: '估核心面積（handout 約 4 mm² 含 padframe），拼 pad ring 和 seal ring，整顆晶片 DRC/LVS。', en: 'Estimate core area (the handout targets about 4 mm² including padframe), assemble pad and seal rings, run full-chip DRC/LVS.', done: false },
    { zh: '安全：TEST_SCAN 要鎖住：讀不到金鑰和 PUF 原始值；金鑰暫存器不上 scan chain。', en: 'Security: Lock TEST_SCAN: no access to the key or raw PUF values; keep the key register off the scan chain.', done: false }
  ],
  deliver: [
    { zh: '整顆晶片的 GDS、DRC／LVS 報告。', en: 'Full-chip GDS and DRC/LVS reports.' },
    { zh: '腳位表（testbench／量測用）。', en: 'A pin list for the testbench / measurement.' }
  ],
  questions: [
    { zh: 'pad 數和 pad 間距？電源／地 pad 要幾個？', en: 'Pad count and pitch? How many supply/ground pads?' },
    { zh: '兩組核心電源名義上同為 1.0 V（DOCX 提案），不需要核心間的 level shifter；但要用 PDK／pad 確認。', en: 'Both core supplies are nominally 1.0 V (DOCX proposal), so no core-to-core level shifters—still to confirm with the PDK/pads.' },
    { zh: '**安全功能 10/30 已確定做**：TEST 模式要鎖住，不能讀出金鑰或 PUF 原始值。怎麼鎖（金鑰暫存器不上 scan chain、key 做好後 TEST_SCAN 不能讀 PUF 原始值）還要和 Alex 定。', en: '**Security was approved on 10/30**: TEST mode must be locked so it cannot read the key or raw PUF values. How to lock it (key register off the scan chain, no raw PUF read in TEST_SCAN after the key is made) is still to settle with Alex.' }
  ],
  floorplan: {
    w: 520, h: 400,
    boxes: [
      { x: 64, y: 0, w: 64, h: 40, k: 'io', t: 'VDD_CIM' }, { x: 146, y: 0, w: 64, h: 40, k: 'io', t: 'VSS_CIM' },
      { x: 228, y: 0, w: 64, h: 40, k: 'io', t: 'CLK' }, { x: 310, y: 0, w: 64, h: 40, k: 'io', t: 'RST_N' }, { x: 392, y: 0, w: 64, h: 40, k: 'io', t: 'TEST_SCAN' },
      { x: 450, y: 66, w: 70, h: 36, k: 'io', t: 'CS_N' }, { x: 450, y: 124, w: 70, h: 36, k: 'io', t: 'MOSI' }, { x: 450, y: 182, w: 70, h: 36, k: 'io', t: 'MISO' },
      { x: 450, y: 240, w: 70, h: 36, k: 'io', t: 'DONE_IRQ' }, { x: 450, y: 298, w: 70, h: 36, k: 'io', t: 'NC' },
      { x: 64, y: 360, w: 64, h: 40, k: 'io', t: 'VDDIO' }, { x: 146, y: 360, w: 64, h: 40, k: 'io', t: 'VSSIO' },
      { x: 228, y: 360, w: 64, h: 40, k: 'io', t: 'VDD_DIG' }, { x: 310, y: 360, w: 64, h: 40, k: 'io', t: 'VSS_DIG' }, { x: 392, y: 360, w: 64, h: 40, k: 'io', t: 'NC' },
      { x: 0, y: 66, w: 70, h: 36, k: 'io', t: 'VDD_CIM' }, { x: 0, y: 124, w: 70, h: 36, k: 'io', t: 'VSS_CIM' }, { x: 0, y: 182, w: 70, h: 36, k: 'io', t: 'VDDIO' },
      { x: 0, y: 240, w: 70, h: 36, k: 'io', t: 'VSSIO' }, { x: 0, y: 298, w: 70, h: 36, k: 'io', t: 'NC' },
      { x: 86, y: 56, w: 200, h: 288, k: 'core', t: { zh: 'CIM 核心（客製）', en: 'CIM core (custom)' }, s: 'Weight SRAM · DAMEM · DOMEM · B08' },
      { x: 292, y: 56, w: 142, h: 288, k: 'logic', t: { zh: '數位（合成）', en: 'Digital (synth.)' }, s: '01–07 · CCU · 13–14' }
    ],
    pins: []
  },
  tables: [
    { title: { zh: '外部訊號（7 個邏輯訊號腳位；電源 pad 另計）', en: 'External signals (7 logical signal pins; supply pads extra)' },
      head: [{ zh: '腳位', en: 'Pin' }, { zh: '方向', en: 'Dir' }, { zh: '用途', en: 'Use' }],
      rows: [
        ['CLK', 'in', { zh: '唯一的系統時脈，外部提供', en: 'The only system clock, supplied externally' }],
        ['RST_N', 'in', { zh: '同步低態重置（各區塊同步處理）', en: 'Active-low reset, handled synchronously by blocks' }],
        ['CS_N', 'in', { zh: 'serial 片選', en: 'Serial select' }],
        ['MOSI', 'in', { zh: '命令／資料；scan 時是 scan_in', en: 'Commands/data; scan_in in scan mode' }],
        ['MISO', 'out', { zh: '回覆；scan 時是 scan_out', en: 'Reply; scan_out in scan mode' }],
        ['DONE_IRQ', 'out', { zh: '(done | error) AND !TEST_SCAN', en: '(done | error) AND !TEST_SCAN' }],
        ['TEST_SCAN', 'in', { zh: '選 scan 模式、遮掉一般操作', en: 'Selects scan mode, masks normal operation' }]
      ],
      note: { zh: '電源：VDD_CIM／VSS_CIM、VDD_DIG／VSS_DIG（名義 1.0 V，分開量測）、VDDIO／VSSIO。不要 regulator 或電壓縮放。第一版的「主機」就是 Verilog／SystemVerilog testbench，不需要另做 FPGA 板。', en: 'Supplies: VDD_CIM/VSS_CIM, VDD_DIG/VSS_DIG (nominal 1.0 V, measured separately), VDDIO/VSSIO. No regulator or voltage scaling. In v1 the “host” is the Verilog/SystemVerilog testbench; no FPGA board is implied.' } }
  ],
  about: [
    { zh: 'SRAM cell 不是 flip-flop：wordline／bitline 回應受控的讀／寫／運算脈衝。階層是 controller → CI → WL／脈衝周邊 → 記憶體；共用 CLK 不代表三塊記憶體的脈衝寬度一樣。', en: 'SRAM cells are not flip-flops: wordlines/bitlines respond to controlled read/write/compute pulses. The hierarchy is controller → CI → WL/pulse periphery → memory; a shared CLK does not mean equal pulse widths for all memories.' },
    { zh: 'DONE_IRQ 是 controller 在輸出發布後經 pad 送出的，不是自由跑的 clock 或 SRAM 直接出來的訊號。', en: 'DONE_IRQ leaves through its pad from the controller after output publication—not a free-running clock or a raw SRAM signal.' },
    { zh: '圖只表示功能，不是 floorplan；handout §5.2 要求之後提供有尺寸和 pad 的 floorplan。', en: 'The drawings show function, not a floorplan; handout §5.2 asks for a dimensioned floorplan with pads later.' }
  ],
  signals: [
    { name: 'CLK', w: '1', from: 'pad', to: 'all', zh: '唯一的核心時脈。', en: 'The only core clock.' },
    { name: 'RST_N', w: '1', from: 'pad', to: 'all', zh: '低態重置；不清 SRAM。', en: 'Active-low reset; does not erase SRAM.' },
    { name: 'TEST_SCAN', w: '1', from: 'pad', to: 'all', zh: '測試／scan 模式，遮掉一般請求和計數。', en: 'Test/scan mode; masks normal requests and counting.' }
  ],
  params: {}
});
