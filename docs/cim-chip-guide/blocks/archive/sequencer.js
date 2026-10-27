// 序列器與後處理 ｜ Sequencer and post-processing — Jiawei
CIM.block({
  id: 'sequencer',
  owner: ['jiawei'],
  kind: 'rtl',
  stage: 'plan',
  updated: '2026-10-19',
  name:   { zh: '序列器與後處理', en: 'Sequencer and post-processing' },
  short:  { zh: '序列器', en: 'sequencer' },
  oneLine: {
    zh: '整顆晶片的指揮：照順序送控制訊號，算完做 ReLU 和 requant。',
    en: 'Runs the whole chip: drives the control signals in order, then applies ReLU and requant.'
  },
  tasks: [
    { zh: '寫主控狀態機，狀態和轉移照「控制流程」那張圖。', en: 'Write the main state machine; states and transitions follow the Control flow diagram.', done: false },
    { zh: '寫 MAC 迴圈：j、b、g 三個計數器。原版 j → g → b，重用版 j → b → g（由 `cfg_reuse` 選）。', en: 'Write the MAC loops: counters j, b, g. Original order j → g → b; reuse order j → b → g (picked by `cfg_reuse`).', done: false },
    { zh: '每拍產生控制訊號：`ws_addr` = j·8 + b、`ccu_first`、`ccu_sub`、`ccu_fin`、`grp_sel`、`acc_sel`。對照「時序」裡的波形。', en: 'Drive the control signals each cycle: `ws_addr` = j·8 + b, `ccu_first`, `ccu_sub`, `ccu_fin`, `grp_sel`, `acc_sel`. Match the Timing waveforms.', done: false },
    { zh: '守門：`compute_en` 為 0 時不能進 MAC；`weight_valid` 只在 `tag_ok` 時設 1。', en: 'Guard: no MAC while `compute_en` is 0; `weight_valid` is set only on `tag_ok`.', done: false },
    { zh: '後處理：ReLU、requant（q = clamp((y·M) >> S)）、輸出 FIFO。', en: 'Post-processing: ReLU, requant (q = clamp((y·M) >> S)), output FIFO.', done: false },
    { zh: '六個效能計數器（改善 4）。', en: 'Six performance counters (improvement 4).', done: false },
    { zh: '測試平台：把「時序」的逐拍表當答案，逐拍比對控制訊號。', en: 'Testbench: use the Timing cycle table as the answer key and compare control signals cycle by cycle.', done: false }
  ],
  deliver: [
    { zh: '`sequencer.v`、測試平台。', en: '`sequencer.v` and its testbench.' },
    { zh: '整合測試：接上所有區塊的行為模型，跑完整流程。', en: 'Integration test: connect every block’s behavioral model and run the full flow.' }
  ],
  questions: [
    { zh: 'requant 的 M、S 用幾 bit？', en: 'How many bits for requant M and S?' }
  ],
  code: `// sequencer.v — main state machine, MAC loops, post-processing
module sequencer (
  input  wire        clk,
  input  wire        rst_n,
  // commands from SPI
  input  wire        cmd_boot, cmd_load_w, cmd_load_x, cmd_run, cmd_read_out,
  // configuration
  input  wire        cfg_reuse,      // 1: loop order j -> b -> g
  input  wire        cfg_two_sets,   // 1: two input sets
  input  wire        w_signed,
  // status
  input  wire        key_valid, ecc_fail, ws_mode,
  input  wire        asc_done, tag_ok,
  input  wire        rb_full,
  // weight SRAM, WL driver, DAMEM, MUX
  output reg         ws_rd_en,
  output reg  [4:0]  ws_addr,        // j*8 + b
  output reg         wdrv_load,
  output reg         da_en,
  output reg         grp_sel,
  // CCU
  output reg         ccu_en, ccu_first, ccu_sub, ccu_fin, acc_sel,
  output reg  [3:0]  result_slot,    // g*4 + j
  // flags
  output reg         weight_valid, auth_error, zeroize,
  output wire        compute_en,
  output reg  [2:0]  perf_phase
);
  localparam RESET = 4'd0,  PUF_EVAL = 4'd1, KEY_RECON = 4'd2, KEY_ERR = 4'd3,
             IDLE  = 4'd4,  LOAD_W   = 4'd5, AUTH      = 4'd6, ZEROIZE = 4'd7,
             ERROR = 4'd8,  LOAD_X   = 4'd9, MAC       = 4'd10, POST   = 4'd11,
             OUT   = 4'd12;
  reg [3:0] state;
  reg [1:0] j;  reg [2:0] b;  reg g;

  assign compute_en = key_valid & weight_valid & ~auth_error & ~ws_mode;

  // TODO 1: state register + next-state logic (see Control flow)
  // TODO 2: MAC loop counters; order set by cfg_reuse
  // TODO 3: control outputs each cycle (see the Timing waveforms)
  // TODO 4: post-processing and output FIFO
  // TODO 5: performance counters indexed by perf_phase
endmodule`,
  about: [
    { zh: '驗證前的明文已經在權重 SRAM 裡，所以要靠 `compute_en` 擋住運算，而且沒有讀出權重 SRAM 的路徑。', en: 'Unchecked plaintext is already in the weight SRAM, so `compute_en` must block computing, and nothing can read the weight SRAM out.' },
    { zh: '輸出 INT8 時，送出的資料量是 INT32 的 1/4。', en: 'Sending INT8 is a quarter of the data of INT32.' }
  ],
  widgets: ['link-ctrl', 'link-timing'],
  signals: [
    { name: 'compute_en', w: '1', from: 'sequencer', to: 'all', zh: '為 0 時不能做 MAC。', en: 'MAC is blocked while this is 0.' },
    { name: 'weight_valid', w: '1', from: 'sequencer', to: 'all', zh: '權重可以用了。', en: 'The weights are usable.' },
    { name: 'auth_error', w: '1', from: 'sequencer', to: 'csr', zh: '檢查失敗，主機清除才會放掉。', en: 'Check failed; stays set until the host clears it.' },
    { name: 'seq_busy / seq_done', w: '1 / 1', from: 'sequencer', to: 'csr', zh: '運算中、完成。', en: 'Busy, done.' },
    { name: 'relu_en', w: '1', from: 'csr', to: 'post', zh: '先取 max(0, y)。', en: 'Apply max(0, y) first.' },
    { name: 'rq_mult / rq_shift', w: '16 / 5', from: 'csr', to: 'post', zh: 'requant 的 M 和 S。', en: 'Requant M and S.' },
    { name: 'out_fmt', w: '1', from: 'csr', to: 'post', zh: '0 = 送 INT32，1 = 送 INT8。', en: '0 = send INT32, 1 = send INT8.' },
    { name: 'ofifo_push / ofifo_full', w: '1 / 1', from: 'post', to: 'ofifo', zh: '把結果放進輸出 FIFO。', en: 'Push results into the output FIFO.' },
    { name: 'perf_phase', w: '3', from: 'sequencer', to: 'counters', zh: '目前在哪個階段，對應的計數器每拍 +1。', en: 'Current phase; its counter adds 1 each cycle.', imp: true },
    { name: 'cyc_puf … cyc_out', w: '6 × 32', from: 'counters', to: 'csr', zh: '每個階段花了幾拍。', en: 'Cycles spent in each phase.', imp: true }
  ],
  params: {}
});
