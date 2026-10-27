// 13 最後的 bias／ReLU／requantization ｜ 13 Final-only bias / ReLU / requantization — Jiawei（沿用 sequencer.js 的後處理）
// Irene 10/25：「Not reviewed」。下面只整理她其他區塊已經定下的介面，以及 mvp-block-diagram.md 裡的草案公式。
CIM.block({
  id: 'postproc',
  owner: ['jiawei'],
  ownerFrom: { zh: '沿用舊 sequencer.js（ReLU、requant）的負責人，待組內確認', en: 'Carried over from the old sequencer.js (ReLU, requant); team to confirm' },
  kind: 'rtl',
  stage: 'plan',
  updated: '2026-10-25',
  ref: {
    no: '13', diagram: null, src: 'docs/architecture/ (Block 13 not reviewed)',
    status: { zh: '**還沒 review**（Irene 的下一個邏輯步驟）。介面由 02／03／07 定了一部分；公式是草案。', en: '**Not reviewed yet** (Irene’s next logical step). Interfaces are partly fixed by 02/03/07; the formula is a draft.' }
  },
  changed: [
    { zh: '從舊 sequencer 拆出來成為原本的獨立區塊；只處理**最後的** 8 個 sum，不累加部分和。', en: 'Split out of the old sequencer as its original separate block; it processes only the **final** eight sums and never accumulates partial sums.' },
    { zh: '拿掉 `rq_mult`（乘法 scale）、`relu_en`、`out_fmt`（INT32／INT8 選擇）、輸出 FIFO：草案是 bias + ReLU + 右移 → 一個 U8，存進輸出 bank。', en: 'Removed `rq_mult` (multiply scale), `relu_en`, `out_fmt` (INT32/INT8) and the output FIFO: the draft is bias + ReLU + right shift → one U8 stored in the output bank.' }
  ],
  name:   { zh: '13 後處理：bias／ReLU／requantization', en: '13 Post-processing: bias / ReLU / requantization' },
  short:  { zh: '13 Post', en: '13 Post' },
  oneLine: {
    zh: '每個 slot 拿一個完整的 raw S32（CI 從 DOMEM 讀回），加上通道 j 的 bias、ReLU、右移 shift，夾到 0…255，寫一個 byte 進輸出 bank。',
    en: 'For each slot, takes one complete raw S32 (read back from DOMEM by CI), adds channel j’s bias, applies ReLU and a right shift, clips to 0…255 and stores one byte in the output bank.'
  },
  tasks: [
    { zh: '和 Irene 一起 review Block 13：確定公式、bias／shift 的解讀、數值範圍、要不要四捨五入。', en: 'Review Block 13 with Irene: fix the formula, bias/shift interpretation, numeric limits and rounding.', done: false },
    { zh: '草案公式寫成 `postproc.v`：33-bit 中間值加 bias、ReLU、>> shift、clip 0…255。', en: 'Write the draft formula as `postproc.v`: 33-bit bias add, ReLU, >> shift, clip 0…255.', done: false },
    { zh: '握手：`post_rsp_valid` 只在輸出 byte **真的存進輸出 bank** 之後；每個 slot 只處理一次（raw_valid 是保持的旗標，不是每拍一筆）。', en: 'Handshake: `post_rsp_valid` only after the byte is **actually stored** in the output bank; each slot once (raw_valid is a held flag, not a per-clock stream).', done: false },
    { zh: '測試平台：正／負 raw、bias 讓結果跨 0、shift 0 和 31、超過 255 被夾、bias 加法不溢位（33-bit）。', en: 'Testbench: positive/negative raw, bias crossing zero, shift 0 and 31, clipping above 255, no overflow in the bias add (33-bit).', done: false }
  ],
  deliver: [
    { zh: '`postproc.v`、測試平台；review 後的公式寫回 Irene 的文件。', en: '`postproc.v` and its testbench; the reviewed formula written back into Irene’s docs.' }
  ],
  questions: [
    { zh: 'bias 用 signed32、只用 shift 不用乘法 scale、截斷不四捨五入——都是草案，等 review。', en: 'Signed32 bias, shift-only scaling (no multiplier) and truncation without rounding are all drafts awaiting review.' },
    { zh: '要不要另外讀 raw sum 做 debug？目前沒有同意的命令。', en: 'Should raw sums be readable for debug? No command is agreed.' }
  ],
  tables: [
    { title: { zh: '已經定下的介面（來自 02、03、07）', en: 'Interfaces already fixed (from 02, 03, 07)' },
      head: [{ zh: '訊號', en: 'Signal' }, { zh: '來源', en: 'From' }, { zh: '意義', en: 'Meaning' }],
      rows: [
        ['raw_data[31:0], raw_valid', 'CI (07)', { zh: '{DATA_REG[15:0], LO16}；後處理期間 controller 不發新 CI 請求，所以保持', en: '{DATA_REG[15:0], LO16}; held because the controller issues no CI request during post' }],
        ['bias[31:0], shift[4:0]', 'CSR (02)', { zh: '依 channel_sel = j 選的設定', en: 'Settings selected by channel_sel = j' }],
        ['post_req_valid / post_rsp_ready', 'controller (03)', { zh: 'POST_REQ 交出、POST_WAIT 等', en: 'Present in POST_REQ, wait in POST_WAIT' }],
        ['post_req_ready / post_rsp_valid / post_rsp_error', { zh: '本區塊', en: 'This block' }, { zh: '接受；byte 已存進輸出 bank；錯誤 → controller FAULT', en: 'Accept; byte stored in the output bank; error → controller FAULT' }]
      ] },
    { title: { zh: '草案公式（mvp-block-diagram.md §3，未 review）', en: 'Draft formula (mvp-block-diagram.md §3, not reviewed)' },
      head: [{ zh: '步驟', en: 'Step' }, { zh: '式子', en: 'Expression' }],
      rows: [
        [{ zh: '加 bias（33-bit）', en: 'Add bias (33-bit)' }, 't = sign_extend33(raw) + sign_extend33(bias)'],
        ['ReLU', 'r = max(0, t)'],
        [{ zh: '右移（截斷）', en: 'Right shift (truncate)' }, 's = r >> shift, shift = 0…31'],
        [{ zh: '夾成 U8', en: 'Clip to U8' }, 'u8 = min(s, 255)']
      ],
      note: { zh: '四個通道的 bias／shift 在 job 期間固定。要換量化語意就要刻意改規格和模型。', en: 'The four channels’ bias/shift stay fixed during a job. Different quantization semantics need a deliberate spec/model change.' } }
  ],
  code: `// postproc.v — DRAFT: final-only bias + ReLU + shift (Block 13 not reviewed yet)
module postproc (
  input  wire        CLK, RST_N, TEST_SCAN,
  input  wire [31:0] raw_data,        // from CI, held
  input  wire        raw_valid,
  input  wire [31:0] bias,            // from CSR, channel j
  input  wire [4:0]  shift,
  input  wire        post_req_valid,
  output wire        post_req_ready,
  output wire        post_rsp_valid, post_rsp_error,
  input  wire        post_rsp_ready,
  output wire [7:0]  out_wdata,       // to the output bank at out_addr = slot (names are proposals)
  output wire        out_we
);
  wire signed [32:0] t = $signed({raw_data[31], raw_data}) + $signed({bias[31], bias});
  wire        [32:0] r = t[32] ? 33'd0 : t;
  wire        [32:0] s = r >> shift;
  wire        [7:0]  u8 = (|s[32:8]) ? 8'd255 : s[7:0];
  assign out_wdata = u8;
  // TODO: accept once per slot; write the byte; respond only after the byte is stored
endmodule`,
  about: [
    { zh: '只處理完整的最終 sum；不做部分和累加。controller 在 8 個 dot 都 commit 之後才開始 POST_INIT。', en: 'Only complete final sums; no partial accumulation. The controller starts POST_INIT only after all eight dots commit.' },
    { zh: '輸出順序：slot 0…7（g0/j0…3，再 g1/j0…3），每個 slot 一個 byte。', en: 'Output order: slot 0…7 (g0/j0…3, then g1/j0…3), one byte per slot.' }
  ],
  signals: [
    { name: 'post_req_ready / post_rsp_valid / post_rsp_error', w: '1 / 1 / 1', from: 'postproc', to: 'controller', zh: '接受 raw；輸出 byte 已存好；錯誤（提案名稱）。', en: 'Raw accepted; output byte stored; error (proposed names).' },
    { name: 'out_wdata / out_we', w: '8 / 1', from: 'postproc', to: 'output-buffer', zh: '處理後的 U8 寫進輸出 bank 的 slot（提案名稱）。', en: 'Processed U8 written into the output bank slot (proposed names).' }
  ],
  params: {
    post: { value: 1, zh: '一個 slot 的後處理拍數（估算用）', en: 'Post-processing clocks per slot (estimate)' }
  }
});
