// SPI 與設定暫存器 ｜ SPI and registers — Jiawei
CIM.block({
  id: 'spi',
  owner: ['jiawei'],
  kind: 'rtl',
  stage: 'plan',
  updated: '2026-10-19',
  name:   { zh: 'SPI 與設定暫存器', en: 'SPI and registers' },
  short:  { zh: 'SPI', en: 'SPI' },
  oneLine: {
    zh: '外部主機唯一的出入口：收命令、收資料、回傳結果。',
    en: 'The host’s only way in and out: commands, data and results.'
  },
  tasks: [
    { zh: '寫 SPI slave（mode 0：SCLK 上升緣取樣 MOSI，下降緣送出 MISO）。', en: 'Write the SPI slave (mode 0: sample MOSI on the SCLK rising edge, drive MISO on the falling edge).', done: false },
    { zh: '跨時脈：SCLK 域收到的資料，用握手或非同步 FIFO 送到 CLK 域。', en: 'Clock crossing: move data from the SCLK domain to CLK with a handshake or an async FIFO.', done: false },
    { zh: '命令解碼：0x01 WR_CSR、0x02 RD_CSR、0x10 PUF_BOOT、0x20 LOAD_W、0x30 LOAD_X、0x40 RUN、0x50 READ_OUT。', en: 'Command decoder: 0x01 WR_CSR, 0x02 RD_CSR, 0x10 PUF_BOOT, 0x20 LOAD_W, 0x30 LOAD_X, 0x40 RUN, 0x50 READ_OUT.', done: false },
    { zh: '設定暫存器（見「怎麼運作」裡的表）。不能有讀出金鑰或權重的位址。', en: 'Registers (see the table under “How it works”). No address may read the key or the weights.', done: false },
    { zh: '測試平台：寫一個 SPI master 模型，跑完整流程：開機 → 載入權重 → 載入輸入 → RUN → 讀結果。', en: 'Testbench: an SPI master model that runs the full flow: boot → load weights → load inputs → RUN → read results.', done: false }
  ],
  deliver: [
    { zh: '`spi_if.v`、測試平台。', en: '`spi_if.v` and its testbench.' },
    { zh: '給主機用的命令範例（Python 或 C）。', en: 'Host command examples (Python or C).' }
  ],
  questions: [
    { zh: '要不要做 QSPI（4 條資料線）？', en: 'Support QSPI (4 data lines)?' }
  ],
  code: `// spi_if.v — SPI slave, clock crossing, command decoder, registers
module spi_if (
  input  wire         clk,
  input  wire         rst_n,
  // pins
  input  wire         SCLK, CS_N, MOSI,
  output wire         MISO,
  // commands to the sequencer (CLK domain, one-cycle pulses)
  output reg          cmd_boot, cmd_load_w, cmd_load_x, cmd_run, cmd_read_out,
  // data stream in (ciphertext, helper data, inputs)
  output reg          din_valid,
  output reg  [15:0]  din,
  // result stream out
  input  wire         dout_valid,
  input  wire [15:0]  dout,
  output reg          dout_ready,
  // registers
  output reg  [127:0] asc_nonce,
  output reg  [127:0] asc_tag_in,
  output reg  [31:0]  cfg, quant, tile,
  output reg  [8:0]   pg_trim,
  input  wire [31:0]  status
);
  // TODO 1: SCLK-domain shift registers (sample MOSI on the rising edge)
  // TODO 2: clock crossing into the CLK domain (handshake or async FIFO)
  // TODO 3: command decoder and register file (no key / weight read-back)
endmodule`,
  about: [
    { zh: '小原型的時間大多花在 SPI 傳輸上；QSPI 可以把傳輸時間降到約 1/4。', en: 'Most of the prototype’s time goes to SPI transfers; QSPI would cut that to about a quarter.' },
    { zh: '每筆交易前面有 24 bit 的命令與位址，時序模型有算進去。', en: 'Each transaction starts with 24 bits of command and address; the timing model counts them.' }
  ],
  widgets: ['spi-regs'],
  signals: [
    { name: 'SCLK', w: '1', from: 'host', to: 'spi', zh: 'SPI 時脈。', en: 'SPI clock.' },
    { name: 'CS_N', w: '1', from: 'host', to: 'spi', zh: '片選，低態有效。', en: 'Chip select, active low.' },
    { name: 'MOSI', w: '1', from: 'host', to: 'spi', zh: '命令與資料。', en: 'Commands and data.' },
    { name: 'MISO', w: '1', from: 'spi', to: 'host', zh: '狀態與結果；CS_N 為高時高阻抗。', en: 'Status and results; high-Z while CS_N is high.' },
    { name: 'DONE', w: '1', from: 'spi', to: 'host', zh: '結果好了，或出錯了。', en: 'Results are ready, or an error happened.' },
    { name: 'cmd_*', w: '1 each', from: 'spi', to: 'sequencer', zh: '命令脈衝。', en: 'Command pulses.' },
    { name: 'din_valid / din', w: '1 / 16', from: 'spi', to: 'ascon', zh: '資料串流（密文、helper data、輸入）。', en: 'Data stream (ciphertext, helper data, inputs).' },
    { name: 'dout_valid / dout', w: '1 / 16', from: 'ofifo', to: 'spi', zh: '結果串流。', en: 'Result stream.' }
  ],
  params: {
    spiRatio: { value: 4, zh: 'CLK / SCLK', en: 'CLK / SCLK' },
    lanes: { value: 1, zh: 'SPI 資料線數', en: 'SPI data lines' }
  }
});
