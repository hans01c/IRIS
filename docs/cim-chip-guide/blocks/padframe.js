// 15 Padframe、CLK、RST_N、電源、TEST/SCAN、DONE/IRQ ｜ 15 Pads, clock, reset, power, test and IRQ — Hans
// 內容來源：Irene 10/25 original-plan-hardware.md §3、mvp-block-diagram.md §5、blocks/README.md（Block 15：待專門 review）
CIM.block({
  id: 'padframe',
  owner: ['hans'],
  kind: 'layout',
  stage: 'plan',
  updated: '2026-11-18',
  ref: {
    no: '15', diagram: null, src: 'docs/architecture/ (Block 15 dedicated review pending)',
    status: { zh: '要專門 review 接線與實作；各訊號已經出現在每個用到的區塊上。pad 位置、實體尺寸、總面積都還沒定。', en: 'Dedicated connection/implementation review pending; the signals already appear on every block that uses them. Pad positions, dimensions and total area are TBD.' }
  },
  changed: [
    { zh: '11/18：TEST_SCAN 現在也是 enrollment strap。依 11/17 組內決定，由 Jiawei 的 controller.v 實作：reset 時拉高就進 enrollment。這頁補上了 pad 的 pull-down、reset 與 strap 的時序，以及 TEST_SCAN 自己的 2 級同步器（後兩項是提案）。', en: '11/18: TEST_SCAN is now also the enrollment strap. This follows the team decision of 11/17 and is implemented in Jiawei’s controller.v: high during reset means enrollment. Added the pad pull-down, the reset and strap timing, and a separate 2-FF synchronizer for TEST_SCAN (the last two are proposals).' },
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
    { zh: 'RST_N：回 IDLE、清旗標與有效位元、讓週邊回 BOOT；**不清 SRAM**。top 有一個只給 RST_N 用的 2 級同步器，所以內部 reset 比 pad 晚約 2 個 CLK 才放開。各區塊用同步 reset，所以 reset 期間 CLK 一定要在跑。提案：reset 脈衝至少 4 個 CLK（見下面的時序表）。', en: 'RST_N: back to IDLE, clear flags and validity, periphery to BOOT; **does not erase SRAM**. The top has a 2-FF synchronizer for RST_N only, so the internal reset releases about 2 CLK cycles after the pad. The blocks reset synchronously, so CLK must run during reset. Proposal: a reset pulse of at least 4 CLK cycles (see the timing table below).', done: false },
    { zh: 'TEST_SCAN 當 scan 用：scan 模式用 MOSI／MISO 當 scan in/out，用同一個 CLK 移位。只在 idle 或 reset 時進入；scan 覆蓋範圍待 review。', en: 'TEST_SCAN for scan: scan mode uses MOSI/MISO for scan in/out, shifted by the same CLK. Enter it only when idle or in reset; coverage review pending.', done: false },
    { zh: 'TEST_SCAN 當 enrollment strap（11/17）：RST_N 為低的每個 CLK，controller 的 ENROLL_Q 都會取樣它，之後一直保持到下一次 reset。主機照下面的時序表操作。', en: 'TEST_SCAN as the enrollment strap (11/17): the controller’s ENROLL_Q samples it on every CLK edge while RST_N is low and keeps the value until the next reset. The host follows the timing table below.', done: false },
    { zh: 'TEST_SCAN 的 pad：選帶 pull-down 的 input pad（如果 I/O library 有），enrollment 之後在板子上接地。不然 reset 時一浮動到高電位，晶片就會進 enrollment（見下面「關於」）。', en: 'TEST_SCAN pad: use an input pad with a pull-down (if the I/O library has one), and tie it to ground on the board after enrollment. Otherwise a TEST_SCAN that floats high during reset puts the chip into enrollment (see About below).', done: false },
    { zh: '提案：TEST_SCAN 加一個自己的 2 級同步器，不跟 RST_N 共用，同步後的訊號送給每個區塊，ENROLL_Q 的取樣也用它。要和 Jiawei 確認；原因見下面「關於」。', en: 'Proposal: give TEST_SCAN its own 2-FF synchronizer, not shared with RST_N, and send the synchronized signal to every block, including the ENROLL_Q sample. To agree with Jiawei; the reason is under About below.', done: false },
    { zh: '估核心面積（handout 約 4 mm² 含 padframe），拼 pad ring 和 seal ring，整顆晶片 DRC/LVS。', en: 'Estimate core area (the handout targets about 4 mm² including padframe), assemble pad and seal rings, run full-chip DRC/LVS.', done: false },
    { zh: '安全：scan 讀不到金鑰；金鑰暫存器不上 scan chain。金鑰做好後（key_valid），Jiawei 的 serial_if 會擋掉 scan 輸出（scan_lock）。', en: 'Security: scan cannot read the key; the key register stays off the scan chain. After the key is made (key_valid), Jiawei’s serial_if blocks the scan output (scan_lock).', done: false },
    { zh: '安全：raw PUF 只有在 enrollment 時讀得到。要進 enrollment，必須在 reset 時把 TEST_SCAN 拉高，這是刻意設計成需要實體腳位，serial 自己打不開（11/17）。', en: 'Security: the raw PUF is readable only in enrollment. Entering enrollment needs TEST_SCAN high during reset; it deliberately takes a physical pin, so the serial bus alone cannot open it (11/17).', done: false }
  ],
  deliver: [
    { zh: '整顆晶片的 GDS、DRC／LVS 報告。', en: 'Full-chip GDS and DRC/LVS reports.' },
    { zh: '腳位表（testbench／量測用）。', en: 'A pin list for the testbench / measurement.' }
  ],
  questions: [
    { zh: 'pad 數和 pad 間距？電源／地 pad 要幾個？', en: 'Pad count and pitch? How many supply/ground pads?' },
    { zh: '兩組核心電源名義上同為 1.0 V（DOCX 提案），不需要核心間的 level shifter；但要用 PDK／pad 確認。', en: 'Both core supplies are nominally 1.0 V (DOCX proposal), so no core-to-core level shifters—still to confirm with the PDK/pads.' },
    { zh: 'TEST 模式怎麼鎖，大部分已經定了：key 做好後 scan_lock 擋掉 scan 輸出；raw PUF 要靠 enrollment strap。還要和 Alex、Jiawei 確認：金鑰暫存器和 ENROLL_Q 都不上 scan chain，不然 scan 移位就可能改到它們。', en: 'Most of the TEST lock is settled: after the key is made, scan_lock blocks the scan output, and the raw PUF needs the enrollment strap. Still to confirm with Alex and Jiawei: the key register and ENROLL_Q are both off the scan chain, otherwise scan shifting could change them.' },
    { zh: 'I/O library 有沒有帶 pull-down 的 input pad？沒有的話，TEST_SCAN 在板子上一定要接地，或加外部下拉電阻。', en: 'Does the I/O library have an input pad with a pull-down? If not, TEST_SCAN must be grounded on the board or get an external pull-down resistor.' },
    { zh: 'TEST_SCAN 加 2 級同步器（提案），Jiawei 同意嗎？他的區塊是否都改用同步後的 TEST_SCAN，包括 ENROLL_Q 的取樣？', en: 'Does Jiawei agree to a 2-FF synchronizer on TEST_SCAN (proposal), with all his blocks using the synchronized signal, including the ENROLL_Q sample?' }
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
        ['RST_N', 'in', { zh: '低態重置；經過 top 的 2 級同步器後送給各區塊，各區塊同步處理', en: 'Active-low reset; through the top’s 2-FF synchronizer to the blocks, which handle it synchronously' }],
        ['CS_N', 'in', { zh: 'serial 片選', en: 'Serial select' }],
        ['MOSI', 'in', { zh: '命令／資料；scan 時是 scan_in', en: 'Commands/data; scan_in in scan mode' }],
        ['MISO', 'out', { zh: '回覆；scan 時是 scan_out', en: 'Reply; scan_out in scan mode' }],
        ['DONE_IRQ', 'out', { zh: '(done | error) AND !TEST_SCAN', en: '(done | error) AND !TEST_SCAN' }],
        ['TEST_SCAN', 'in', { zh: '選 scan 模式、遮掉一般操作；reset 時兼當 enrollment strap（1 = enrollment）。input pad 帶 pull-down，板子上接地', en: 'Selects scan mode, masks normal operation; during reset it is the enrollment strap (1 = enrollment). Input pad with pull-down, tied low on the board' }]
      ],
      note: { zh: '電源：VDD_CIM／VSS_CIM、VDD_DIG／VSS_DIG（名義 1.0 V，分開量測）、VDDIO／VSSIO。不要 regulator 或電壓縮放。第一版的「主機」就是 Verilog／SystemVerilog testbench，不需要另做 FPGA 板。', en: 'Supplies: VDD_CIM/VSS_CIM, VDD_DIG/VSS_DIG (nominal 1.0 V, measured separately), VDDIO/VSSIO. No regulator or voltage scaling. In v1 the “host” is the Verilog/SystemVerilog testbench; no FPGA board is implied.' } },
    { title: { zh: '開機與 TEST_SCAN 時序（提案）', en: 'Power-up and TEST_SCAN timing (proposal)' },
      head: [{ zh: '情況', en: 'Case' }, { zh: 'RST_N', en: 'RST_N' }, { zh: 'TEST_SCAN', en: 'TEST_SCAN' }],
      rows: [
        [{ zh: '正常開機', en: 'Normal power-up' }, { zh: '拉低 ≥ 4 個 CLK，期間 CLK 要在跑', en: 'Low for ≥ 4 CLK cycles while CLK runs' }, { zh: '一直是 0（pull-down 加板子接地）', en: 'Always 0 (pull-down and board tie-low)' }],
        [{ zh: 'enrollment 開機', en: 'Enrollment power-up' }, { zh: '同上', en: 'Same' }, { zh: '在 RST_N 放開之前就是 1；放開後維持 ≥ 4 個 CLK（實驗台用 ≥ 1 µs），然後放回 0', en: '1 before RST_N is released; held for ≥ 4 CLK cycles after release (≥ 1 µs on the bench), then back to 0' }],
        [{ zh: 'scan', en: 'Scan' }, { zh: '—', en: '—' }, { zh: '只在 idle 或 reset 時拉高；key 做好後 scan 輸出被擋', en: 'Raise only when idle or in reset; after the key is made, the scan output is blocked' }]
      ],
      note: { zh: '為什麼要 ≥ 4 個 CLK：內部 reset 比 pad 晚約 2 個 CLK 才放開，而 ENROLL_Q 取樣到內部 reset 放開前的最後一個 edge。若 TEST_SCAN 也加 2 級同步器，兩邊延遲相同，4 個 CLK 仍然有餘裕。08 不受影響：它只在 RST_N = 1 且 TEST_SCAN = 0 時讓 array 控制線動作。', en: 'Why ≥ 4 CLK cycles: the internal reset releases about 2 CLK cycles after the pad, and ENROLL_Q samples on the last edge before that release. If TEST_SCAN also gets a 2-FF synchronizer, both paths have the same delay and 4 cycles still leave margin. 08 is not affected: it lets its array controls move only while RST_N = 1 and TEST_SCAN = 0.' } }
  ],
  about: [
    { zh: '**TEST_SCAN 為什麼要 pull-down**：reset 時如果 TEST_SCAN 浮動到高電位，晶片會進 enrollment。這時不會建金鑰，raw PUF 也可以從 serial 讀出來。所以 pad 要有 pull-down，板子上也要接地。', en: '**Why TEST_SCAN needs a pull-down**: if TEST_SCAN floats high during reset, the chip enters enrollment. It then builds no key, and the raw PUF becomes readable over serial. So the pad needs a pull-down and the board must tie it low.' },
    { zh: '**TEST_SCAN 為什麼要自己的同步器（提案）**：enrollment 時，host 會在任意時間點放下 TEST_SCAN，而 Jiawei 的區塊把 !TEST_SCAN 當暫存器的 enable。放下後的第一個 edge，controller 要從 PUF_EVAL（11001）跳到 ENROLL_ST（11110），一次改 3 個 bit。如果只有部分 bit 更新，可能落在 ZERO_REQ、AUTH、KEY_RECON 或 FAULT；其中 ZERO_REQ 會清掉 Weight SRAM，並讓 08 設起 PF_LOCK。', en: '**Why TEST_SCAN needs its own synchronizer (proposal)**: in enrollment the host drops TEST_SCAN at an arbitrary time, and Jiawei’s blocks use !TEST_SCAN as a register enable. On the first edge after the drop, the controller goes from PUF_EVAL (11001) to ENROLL_ST (11110), changing 3 bits at once. If only some bits update, the state can land in ZERO_REQ, AUTH, KEY_RECON or FAULT; ZERO_REQ clears the Weight SRAM and makes 08 set PF_LOCK.' },
    { zh: '正常開機時 TEST_SCAN 一直接地，沒有這個問題。Jiawei 的 SDC 本來就把 pad 輸入當成同步過的訊號，所以加同步器才符合他的時序假設。以上是讀 controller.v 得到的，沒有模擬過。', en: 'Normal power-up does not have this problem, because TEST_SCAN stays grounded. Jiawei’s SDC already treats the pad inputs as synchronized, so the synchronizer makes the hardware match that timing assumption. All of this comes from reading controller.v; it has not been simulated.' },
    { zh: 'SRAM cell 不是 flip-flop：wordline／bitline 回應受控的讀／寫／運算脈衝。階層是 controller → CI → WL／脈衝周邊 → 記憶體；共用 CLK 不代表三塊記憶體的脈衝寬度一樣。', en: 'SRAM cells are not flip-flops: wordlines/bitlines respond to controlled read/write/compute pulses. The hierarchy is controller → CI → WL/pulse periphery → memory; a shared CLK does not mean equal pulse widths for all memories.' },
    { zh: 'DONE_IRQ 是 controller 在輸出發布後經 pad 送出的，不是自由跑的 clock 或 SRAM 直接出來的訊號。', en: 'DONE_IRQ leaves through its pad from the controller after output publication—not a free-running clock or a raw SRAM signal.' },
    { zh: '圖只表示功能，不是 floorplan；handout §5.2 要求之後提供有尺寸和 pad 的 floorplan。', en: 'The drawings show function, not a floorplan; handout §5.2 asks for a dimensioned floorplan with pads later.' }
  ],
  signals: [
    { name: 'CLK', w: '1', from: 'pad', to: 'all', zh: '唯一的核心時脈。', en: 'The only core clock.' },
    { name: 'RST_N', w: '1', from: 'pad', to: 'all', zh: '低態重置，經過 top 的 2 級同步器；不清 SRAM。', en: 'Active-low reset through the top’s 2-FF synchronizer; does not erase SRAM.' },
    { name: 'TEST_SCAN', w: '1', from: 'pad', to: 'all', zh: '測試／scan 模式，遮掉一般請求和計數；reset 時是 enrollment strap。提案：經過自己的 2 級同步器。', en: 'Test/scan mode; masks normal requests and counting; during reset it is the enrollment strap. Proposal: through its own 2-FF synchronizer.' }
  ],
  params: {}
});
