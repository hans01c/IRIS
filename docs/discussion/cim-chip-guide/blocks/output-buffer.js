// 14 輸出 ping-pong 暫存器 buffer ｜ 14 Output ping-pong register buffer — Jiawei（沿用 sequencer.js 的輸出 FIFO）
// Irene 10/25：「Not reviewed」。下面只整理 01／03／04 已經定下的介面。
CIM.block({
  id: 'output-buffer',
  owner: ['jiawei'],
  ownerFrom: { zh: '沿用舊 sequencer.js（輸出 FIFO）的負責人，待組內確認', en: 'Carried over from the old sequencer.js (output FIFO); team to confirm' },
  kind: 'rtl',
  stage: 'plan',
  updated: '2026-10-25',
  ref: {
    no: '14', diagram: null, src: 'docs/architecture/ (Block 14 not reviewed)',
    status: { zh: '**還沒 review**。controller、AGU、serial 已經定了它要提供的介面；mvp 草案是 2 × 64 bit 資料。', en: '**Not reviewed yet**. The controller, AGU and serial already fix the interface it must provide; the MVP draft is 2 × 64 data bits.' }
  },
  changed: [
    { zh: '取代舊的輸出 FIFO：原本的暫存器 ping-pong bank，8 個處理後的 byte 全部存好才一次發布；主機用 READ_OUT 讀。', en: 'Replaces the old output FIFO: the original register ping-pong bank; all eight processed bytes are stored before one publish; the host reads them with READ_OUT.' },
    { zh: '輸出固定 8 個 U8（不再有 INT32／INT8 選擇）。', en: 'Output is fixed at eight U8 values (no INT32/INT8 choice).' }
  ],
  name:   { zh: '14 輸出 ping-pong buffer', en: '14 Output ping-pong buffer' },
  short:  { zh: '14 Output buf', en: '14 Output buf' },
  oneLine: {
    zh: '存一個 job 的 8 個輸出 byte；全部寫好後才發布（OUTPUT_READY），主機用 READ_OUT 0…7 讀；下一個 job 要等這批被讀走。',
    en: 'Holds one job’s eight output bytes; publishes them only when all are written (OUTPUT_READY); the host reads them with READ_OUT 0…7; the next job waits until they are consumed.'
  },
  tasks: [
    { zh: '和 Irene 一起 review Block 14：bank 數、發布／讀走的規則、`out_can_start` 的定義。', en: 'Review Block 14 with Irene: number of banks, publish/consume rules, the definition of `out_can_start`.', done: false },
    { zh: '寫 `output_buffer.v`：2 × 8 × 8-bit 暫存器、後處理寫入（out_addr = slot）、主機讀取（out_addr = host_out_addr[2:0]，組合讀值給 serial 在第 49 拍快照）。', en: 'Write `output_buffer.v`: 2 × 8 × 8-bit registers, post-processing writes (out_addr = slot), host reads (out_addr = host_out_addr[2:0], combinational for the serial edge-49 snapshot).', done: false },
    { zh: '介面：`out_begin_job` 保留空 bank、`out_publish_valid`／`out_publish_ready` 發布完整的 8 byte、`out_invalidate` 作廢未完成的 job。', en: 'Interface: `out_begin_job` reserves an empty bank, `out_publish_valid`/`out_publish_ready` publish all 8 bytes, `out_invalidate` drops an incomplete job.', done: false },
    { zh: '測試平台：不會發布部分結果、READ_OUT 在發布前回 BUSY、讀完才能 START 下一個、錯誤時作廢。', en: 'Testbench: no partial publication, READ_OUT returns BUSY before publish, next START only after consumption, invalidation on faults.', done: false }
  ],
  deliver: [
    { zh: '`output_buffer.v`、測試平台。', en: '`output_buffer.v` and its testbench.' }
  ],
  questions: [
    { zh: '「讀走」怎麼定義？讀完 8 個 byte、還是主機寫一個 CSR？目前沒有定。', en: 'What counts as “consumed”? All eight READ_OUTs, or a CSR write? Not decided.' }
  ],
  tables: [
    { title: { zh: '已經定下的介面（來自 01、03、04）', en: 'Interfaces already fixed (from 01, 03, 04)' },
      head: [{ zh: '訊號', en: 'Signal' }, { zh: '方向', en: 'Direction' }, { zh: '意義', en: 'Meaning' }],
      rows: [
        ['out_can_start', { zh: '→ controller', en: '→ controller' }, { zh: '有空 bank、沒有未讀的上一個 job（START 條件之一）', en: 'Free bank and no unread previous job (part of start_ready)' }],
        ['out_publish_ready', { zh: '→ controller', en: '→ controller' }, { zh: '完整的新 bank 可以發布', en: 'Complete new bank ready to publish' }],
        ['out_begin_job / out_publish_valid / out_invalidate', { zh: '← controller', en: '← controller' }, { zh: '保留／發布／作廢', en: 'Reserve / publish / invalidate' }],
        ['out_addr[2:0]', { zh: '← AGU', en: '← AGU' }, { zh: '主機讀或後處理寫的 slot', en: 'Slot for host read or post write' }],
        ['READ_OUT (op 05)', { zh: '← serial', en: '← serial' }, { zh: '回覆發布 bank 的 byte（補 0 到 32 bit）', en: 'Returns a zero-extended byte from the published bank' }]
      ] }
  ],
  code: `// output_buffer.v — DRAFT (Block 14 not reviewed yet)
module output_buffer (
  input  wire       CLK, RST_N, TEST_SCAN,
  input  wire [2:0] out_addr,          // AGU: slot (post write) or host_out_addr[2:0] (READ_OUT)
  input  wire [7:0] out_wdata,         // from post-processing (proposed name)
  input  wire       out_we,
  input  wire       out_begin_job, out_publish_valid, out_invalidate,
  output wire       out_can_start, out_publish_ready,
  output wire [7:0] out_rdata          // combinational, for the serial reply snapshot
);
  reg [7:0] O0 [0:7], O1 [0:7];        // 2 x 64 data bits (MVP draft)
  // TODO: write mask / count, publish only when all 8 are stored, consume rule, invalidate
endmodule`,
  about: [
    { zh: '和輸入 buffer 一樣是暫存器 ping-pong，不是 SRAM 或 FIFO；第一版循序使用，不重疊。', en: 'Like the input buffer it is a register ping-pong, not SRAM or FIFO; v1 uses it sequentially without overlap.' },
    { zh: 'DONE／DONE_IRQ 只在 PUBLISH 成功之後；controller 不會發布部分結果。', en: 'DONE/DONE_IRQ only after a successful PUBLISH; the controller never publishes partial results.' }
  ],
  signals: [
    { name: 'out_can_start / out_publish_ready', w: '1 / 1', from: 'output-buffer', to: 'controller', zh: '可以開始新 job／完整 bank 可以發布。', en: 'A new job may start / the complete bank can publish.' },
    { name: 'out_rdata', w: '8', from: 'output-buffer', to: 'serial', zh: 'READ_OUT 的組合讀值（補 0 成 rd_data[31:0]）。', en: 'Combinational READ_OUT value (zero-extended into rd_data[31:0]).' }
  ],
  params: {
    publish: { value: 1, zh: 'PUBLISH 拍數（估算用）', en: 'PUBLISH clocks (estimate)' }
  }
});
