// 11 CCU × 1：數乘積、加權、累加 ｜ 11 One CCU: count, weight and accumulate bit products — Ana
// 內容來源：Irene 10/25 docs/architecture/blocks/11-ccu.md（commit f4a08a8）
CIM.block({
  id: 'ccu',
  owner: ['ana'],
  kind: 'rtl',
  stage: 'design',
  updated: '2026-10-25',
  ref: {
    no: '11', diagram: 'arch/11-ccu.svg', src: 'docs/architecture/11-ccu/',
    status: { zh: 'Hardware v1：Irene 確認 CCU 用合成 Verilog；16-bit popcount → 依 p+q 位移 → 32-bit 加／減 → 一個 ACC32；每個 dot 64 次更新；寫回時保持 ACC。RTL／時序還沒驗證。', en: 'Hardware v1: synthesized Verilog CCU confirmed by Irene; 16-bit popcount → shift by p+q → 32-bit add/sub → one ACC32; 64 updates per dot; ACC held through write-back. RTL/timing unverified.' }
  },
  changed: [
    { zh: '**算法換了**：輸入不再是 128-bit（16 個 8-bit NAND word），而是 DAMEM 已正規化的 16 個 1-bit 乘積；做 popcount（0…16，5 bit），左移 p+q 再加到 ACC。', en: '**New arithmetic**: the input is no longer 128 bits (16 eight-bit NAND words) but sixteen already-normalized 1-bit products; popcount (0…16, 5 bits), shift left by p+q, add to ACC.' },
    { zh: '拿掉 MSB-first 的 `A = 2A ± S`、`ccu_first`、`ccu_fin`、常數 C、`x_signed`、`psum`：activation 是 U8，只有 q7（權重 bit 7）用減的。', en: 'Removed MSB-first `A = 2A ± S`, `ccu_first`, `ccu_fin`, the constant C, `x_signed` and `psum`: activations are U8, only q7 (weight bit 7) subtracts.' },
    { zh: '只有一個累加器（不是 acc0／acc1），沒有結果緩衝：ACC 本身在兩次 DOMEM 寫入期間保持。', en: 'One accumulator (not acc0/acc1) and no result buffer: ACC itself holds through both DOMEM writes.' },
    { zh: '實作改成**合成的 Verilog**；自畫 16T 全加器是延後的替代方案，不在 MVP。', en: 'Implementation is now **synthesized Verilog**; the custom 16T full adder is a deferred alternative, not in the MVP.' }
  ],
  name:   { zh: '11 CCU（count → 加權 → 累加）', en: '11 CCU (count → weight → accumulate)' },
  short:  { zh: '11 CCU', en: '11 CCU' },
  oneLine: {
    zh: '收 16 個 1-bit 乘積，數有幾個 1（popcount），乘上 2^(p+q)，加進 ACC32（q7 時減）；64 次後就是 S[g,j]。',
    en: 'Takes sixteen 1-bit products, counts the ones (popcount), scales by 2^(p+q), and adds it to ACC32 (subtracts on q7); after 64 updates ACC holds S[g,j].'
  },
  tasks: [
    { zh: '把下面的式子寫成 `ccu.v`：四層 popcount（8×2b → 4×3b → 2×4b → 1×5b）、4-bit `shift_amt = {0,p} + {0,q}`、把 count 先擴成 32 bit 再左移、一個加／減、ACC32。', en: 'Turn the equations below into `ccu.v`: four-level popcount (8×2b → 4×3b → 2×4b → 1×5b), 4-bit `shift_amt = {0,p} + {0,q}`, zero-extend count to 32 bits before shifting, one add/sub, ACC32.', done: false },
    { zh: '握手：`ccu_prod_ready = run && mac_en && !acc_clear`（不依賴 valid）、`mac_fire = ci_prod_valid && ccu_prod_ready`；優先順序 reset > acc_clear > mac_fire > hold。', en: 'Handshake: `ccu_prod_ready = run && mac_en && !acc_clear` (independent of valid), `mac_fire = ci_prod_valid && ccu_prod_ready`; priority reset > acc_clear > mac_fire > hold.', done: false },
    { zh: 'popcount：窮舉全部 65,536 種 16-bit 輸入對獨立的計數；另外保留 Block 10 的逐 bit 比對（popcount 抓不到順序錯）。', en: 'Popcount: exhaust all 65,536 sixteen-bit inputs against an independent count; keep Block 10’s bitwise comparison (popcount cannot catch ordering bugs).', done: false },
    { zh: '加權／正負：所有 (p,q)、count = 16 最大值、q7 減、count = 0 不動；A ∈ {0,1,127,128,255}、W ∈ {−128,−1,0,1,127}。', en: 'Significance/sign: all (p,q), max count 16, q7 subtraction, count 0 no-op; A ∈ {0,1,127,128,255}, W ∈ {−128,−1,0,1,127}.', done: false },
    { zh: 'RTL 邊緣：reset／test／clear 優先、valid 保持、空檔、錯誤回應、沒有 mac_fire 不更新、成功一次更新一次、p/q 接受前不變；明確看 E 和 E+1。', en: 'RTL edges: reset/test/clear priority, held valid, idle gaps, error responses, no update without mac_fire, one update per success, p/q stable until acceptance; observe E vs E+1 explicitly.', done: false },
    { zh: '寫回：低／高不同的圖樣、負數、很長的寫入 stall、任一半出錯；assert ACC 和 slot 一直到高半字成功都不變；8 次 commit = 128 MAC 才進後處理。', en: 'Write-back: asymmetric low/high patterns, negatives, long write stalls, an error on either half; assert ACC and slot stable until the high half succeeds; 8 commits = 128 MACs before post.', done: false },
    { zh: '合成：lint、signed 型別、mapped netlist 等價、STA（CI DATA16 → 四層加法 → shifter → add/sub → ACC setup，以及 ACC feedback 路徑）、繞線後時序與面積。', en: 'Synthesis: lint, explicit signed types, mapped-netlist equivalence, STA (CI DATA16 → four levels → shifter → add/sub → ACC setup, plus the ACC feedback path), routed timing and area.', done: false }
  ],
  deliver: [
    { zh: '`ccu.v`、測試平台、65,536 popcount 與隨機 job 的結果。', en: '`ccu.v`, testbench, results for the 65,536 popcounts and random jobs.' },
    { zh: '合成與 STA 報告（mapped／routed）。', en: 'Synthesis and STA reports (mapped / routed).' }
  ],
  questions: [
    { zh: '時序不過時：先看 mapping 和 constraint，再看更慢的共同 clock 是否仍滿足記憶體的最小／最大視窗；加 pipeline 要同時改 CI／controller 的 metadata，不能只把路徑 constrain 掉。', en: 'If timing fails: check mapping and constraints first, then whether a slower common clock still fits the memories’ min/max windows; a pipeline stage needs CI/controller metadata changes—never just constrain the path away.' },
    { zh: '32-bit bias 加進來會不會溢位？在 Block 13 後處理再看；CCU 裡不飽和、不加 bias。', en: 'Can adding a 32-bit bias overflow? Reviewed in Block 13; the CCU neither saturates nor adds bias.' }
  ],
  tables: [
    { title: { zh: '舊提案 vs. 現在的單一 CCU', en: 'Older proposals vs. the current single CCU' },
      head: [{ zh: '來源／舊提案', en: 'Source / older proposal' }, { zh: '現在', en: 'Now' }],
      rows: [
        [{ zh: 'DOCX §5：32 輸入加法樹、四個 CCU', en: 'DOCX §5: 32-input trees, four CCUs' }, { zh: 'Irene 縮成 16 項、一個 CCU', en: 'Reduced by Irene to 16 terms, one CCU' }],
        [{ zh: '論文 Fig. 8：32 × 8-bit 輸入、四個 CCU、CPU 重用', en: 'Paper Fig. 8: 32 × 8-bit inputs, four CCUs, CPU reuse' }, { zh: '16 個正規化 1-bit 輸入，只做 DNN', en: 'Sixteen normalized 1-bit inputs, DNN only' }],
        [{ zh: '舊 ccu.js：128-bit、9→13-bit 樹、MSB-first 2A ± S、8 步', en: 'Old ccu.js: 128-bit, 9→13-bit tree, MSB-first 2A ± S, eight steps' }, { zh: 'Block 10 給 16 bit；count 0…16，ACC ± (count << (p+q))，64 次更新', en: 'Block 10 gives 16 bits; count 0…16, ACC ± (count << (p+q)), 64 updates' }],
        [{ zh: '舊頁面 acc0／acc1 和最後的 NAND 修正常數', en: 'Old page acc0/acc1 and the final NAND-correction constant' }, { zh: '一個累加器；NAND 已在 DAMEM 正規化，不需要常數（兩個都做會修正兩次）', en: 'One accumulator; NAND already normalized in DAMEM, so no constant (doing both corrects twice)' }],
        [{ zh: '團隊舊的自畫 16T 全加器／論文 Fig. 9', en: 'Team’s custom 16T full adder / paper Fig. 9' }, { zh: '改用合成 Verilog；不能宣稱論文的功耗／面積節省', en: 'Synthesized Verilog instead; paper power/area savings cannot be claimed' }]
      ] },
    { title: { zh: '內部硬體與寬度', en: 'Internal hardware and widths' },
      head: [{ zh: '元件', en: 'Element' }, { zh: '寬度／數量', en: 'Width / count' }, { zh: '運算', en: 'Operation' }],
      rows: [
        [{ zh: 'Popcount 第 1 層', en: 'Popcount level 1' }, { zh: '8 個 2-bit', en: 'Eight 2-bit sums' }, '0…2'],
        [{ zh: '第 2 層', en: 'Level 2' }, { zh: '4 個 3-bit', en: 'Four 3-bit sums' }, '0…4'],
        [{ zh: '第 3 層', en: 'Level 3' }, { zh: '2 個 4-bit', en: 'Two 4-bit sums' }, '0…8'],
        [{ zh: '第 4 層', en: 'Level 4' }, { zh: '1 個 5-bit', en: 'One 5-bit sum' }, { zh: 'count 0…16（16 需要 5 bit）', en: 'count 0…16 (16 needs 5 bits)' }],
        [{ zh: '位移量加法', en: 'Shift-amount adder' }, { zh: '一個 4-bit 加法', en: 'One 4-bit add' }, 'shift_amt = p + q, 0…14'],
        [{ zh: '位移器', en: 'Magnitude shifter' }, { zh: '32-bit，左移 0…14', en: '32-bit, left 0…14' }, 'delta32 = count · 2^(p+q)'],
        [{ zh: '加／減', en: 'Add/subtract' }, { zh: '一個 32-bit', en: 'One 32-bit' }, 'ACC ± delta'],
        [{ zh: '次值 MUX／致能', en: 'Next-value mux / enables' }, { zh: '0、運算結果、保持', en: 'Zero, result, hold' }, 'clear > mac_fire > hold'],
        ['ACC', 'signed 32', { zh: 'CCU 唯一的 payload 狀態，不另加結果暫存器', en: 'Only CCU payload state; no duplicate result register' }]
      ],
      note: { zh: '加法樹是 4 層共 15 個小的二進位加法，不是 15 個全加器；舊的「146 個 FA」估計不適用。', en: 'The tree is fifteen small binary additions over four levels, not fifteen full adders; the old “146 FA” estimate does not apply.' } },
    { title: { zh: '範圍（16 項 U8 × S8）', en: 'Range (16 terms of U8 × S8)' },
      head: [{ zh: '量', en: 'Quantity' }, { zh: '值', en: 'Value' }],
      rows: [
        [{ zh: '最小', en: 'Minimum' }, '16 · 255 · (−128) = −522,240'],
        [{ zh: '最大', en: 'Maximum' }, '16 · 255 · 127 = 518,160'],
        [{ zh: '單次最大 delta', en: 'Largest single delta' }, '16 · 2^14 = 262,144'],
        [{ zh: '需要', en: 'Needs' }, { zh: 'signed 20 bit；q0…6 先加、q7 再減的順序下中間值也在範圍內。ACC32 保留介面和餘裕。', en: 'Signed 20 bits; with q0…6 added before q7 subtracts, every intermediate stays in range. ACC32 keeps the interface and headroom.' }]
      ] },
    { title: { zh: '寫回時序', en: 'Write-back timing' },
      head: [{ zh: '期間／邊緣', en: 'Interval / edge' }, { zh: 'ACC', en: 'ACC' }, { zh: '誰可以用', en: 'Permitted consumers' }],
      rows: [
        [{ zh: 'DOT_INIT 邊緣', en: 'DOT_INIT edge' }, { zh: '清 0', en: 'Clear 0' }, { zh: '不寫結果', en: 'No result store' }],
        [{ zh: '成功接受乘積', en: 'Successful product acceptance' }, 'ACC ± delta', { zh: '一次運算，還沒 commit', en: 'One arithmetic event, not committed' }],
        [{ zh: 'stall／沒回應／錯誤', en: 'Stalled / missing / error' }, { zh: '保持', en: 'Hold' }, { zh: '不更新 MAC 或索引', en: 'No MAC/index update' }],
        [{ zh: '最後一次接受 E', en: 'Last acceptance E' }, { zh: '更新成最終值', en: 'Final update' }, { zh: '同一拍不能拿舊 ACC 當結果', en: 'No same-edge capture of old ACC' }],
        [{ zh: '低半字請求 E+1 或之後', en: 'Low request E+1 or later' }, { zh: '保持', en: 'Hold' }, { zh: 'CI 存低 16', en: 'CI captures low 16' }],
        [{ zh: '低半字回應 → 高半字請求／回應', en: 'Low response → high request/response' }, { zh: '保持', en: 'Hold' }, { zh: 'CI 存高 16、等實體完成', en: 'CI captures high 16, waits for completion' }],
        [{ zh: '高半字成功', en: 'High success' }, { zh: '保持', en: 'Hold' }, { zh: 'controller 發 dot_commit', en: 'Controller emits dot_commit' }],
        [{ zh: '下一個 slot 的 DOT_INIT', en: 'Next slot DOT_INIT' }, { zh: '清 0', en: 'Clear' }, { zh: '上一對必須已完成', en: 'Previous pair already complete' }]
      ] }
  ],
  code: `// ccu.v — one CCU: popcount16 -> << (p+q) -> ACC32 +/- (Irene 10/25 hardware proposal v1)
// Arithmetic matches this page's model (tools/check.js mirrors it); the Verilog itself has not been simulated yet.
module ccu (
  input  wire               CLK,
  input  wire               RST_N,          // synchronous active low; clears ACC even in TEST_SCAN
  input  wire               TEST_SCAN,      // hold ACC, suppress normal acceptance
  input  wire        [15:0] ci_prod_data,   // normalized AND products, bit k = term k (held in CI DATA_REG)
  input  wire               ci_prod_valid,  // successful DAMEM COMPUTE response only
  input  wire        [2:0]  p, q,           // from the AGU, stable until mac_fire
  input  wire               mac_en,         // controller: state is MAC_WAIT (permission, not mac_fire)
  input  wire               acc_clear,      // controller: DOT_INIT
  input  wire               ccu_sub,        // controller: q == 7 for the accepted update
  output wire signed [31:0] ccu_acc,        // live ACC; a final sum only after the controller says so
  output wire               ccu_prod_ready,
  output wire               mac_fire
);
  wire run = RST_N & ~TEST_SCAN;
  assign ccu_prod_ready = run & mac_en & ~acc_clear;      // independent of ci_prod_valid
  assign mac_fire       = ci_prod_valid & ccu_prod_ready;

  // four-level popcount; widen every operand before adding so no carry is lost
  wire [1:0] l1 [0:7];  wire [2:0] l2 [0:3];  wire [3:0] l3 [0:1];  wire [4:0] count;
  genvar i;
  generate
    for (i = 0; i < 8; i = i + 1) begin : g_l1
      assign l1[i] = {1'b0, ci_prod_data[2*i]} + {1'b0, ci_prod_data[2*i+1]};
    end
    for (i = 0; i < 4; i = i + 1) begin : g_l2
      assign l2[i] = {1'b0, l1[2*i]} + {1'b0, l1[2*i+1]};
    end
    for (i = 0; i < 2; i = i + 1) begin : g_l3
      assign l3[i] = {1'b0, l2[2*i]} + {1'b0, l2[2*i+1]};
    end
  endgenerate
  assign count = {1'b0, l3[0]} + {1'b0, l3[1]};             // 0..16

  wire        [3:0]  shift_amt  = {1'b0, p} + {1'b0, q};      // 0..14, 4 bits so 8..14 cannot wrap
  wire signed [31:0] delta      = $signed({27'b0, count}) <<< shift_amt;
  reg  signed [31:0] acc_q;
  wire signed [31:0] next_arith = ccu_sub ? acc_q - delta : acc_q + delta;
  assign ccu_acc = acc_q;

  always @(posedge CLK) begin
    if (!RST_N)          acc_q <= 32'sd0;
    else if (TEST_SCAN)  acc_q <= acc_q;                      // scan replacement reviewed later
    else if (acc_clear)  acc_q <= 32'sd0;
    else if (mac_fire)   acc_q <= next_arith;
  end
endmodule`,
  about: [
    { zh: 'S[g,j] = Σ_k A[g,k]·W[j,k]。在某個 activation bit p、權重 bit q，16 個輸入 bit 告訴你哪幾項「兩個 bit 都是 1」；數有幾個，就是這個權重 2^(p+q) 要加幾次。W 是二補數，q7 的權重是 −2^7，所以 q7 用減的。', en: 'S[g,j] = Σ_k A[g,k]·W[j,k]. At activation bit p and weight bit q the sixteen inputs say which terms have both bits 1; counting them gives how many 2^(p+q) contributions to add. W is two’s complement so q7 weighs −2^7 and subtracts.' },
    { zh: 'Irene 的例子：只有一項 A = 3（00000011）、W = −2（11111110）。p0、p1 在 q1…7 的乘積是 1：正的 plane 給 3 × 126 = 378，q7 給 −3 × 128 = −384，加起來 −6 = 3 × (−2)。32-bit 編碼 0xFFFFFFFA：低半字 0xFFFA、高半字 0xFFFF。', en: 'Irene’s example: one term A = 3 (00000011), W = −2 (11111110). Products are 1 at p0, p1 for q1…7: positive planes give 3 × 126 = 378, q7 gives −3 × 128 = −384, total −6 = 3 × (−2). Encoded 0xFFFFFFFA: low 0xFFFA, high 0xFFFF.' },
    { zh: '順序：slot 內 q 0…7、每個 q 裡 p 0…7（這個 p、q 遞增的順序**不要**每次把 ACC 乘 2）。p7/q7 之後不再多更新一次，直接進 LO_WREQ。', en: 'Order: within a slot q 0…7, and p 0…7 inside each q (with increasing p and q, **do not** double ACC each update). After p7/q7 there is no extra update; go straight to LO_WREQ.' },
    { zh: '`ccu_acc` 是即時的 Q，可能是部分和；它很穩定不代表是最終結果——controller 知道 p7/q7 被接受後才進寫回。', en: '`ccu_acc` is live Q and may be partial; being stable does not make it final—the controller enters write-back only after p7/q7 is accepted.' },
    { zh: '原本 DOCX 有 DOMEM → CCU 的舊部分和回填（較長的內積）；Irene 選 16 項就好，所以這條延後，不留假的 port。', en: 'DOCX §5 had a DOMEM → CCU old-sum return for longer dots; with 16 terms only, it is deferred—no phantom port.' }
  ],
  widgets: ['board', 'ccu-math', 'stepper'],
  signals: [
    { name: 'ccu_acc', w: '32', from: 'ccu', to: 'cim-interface', zh: 'signed ACC；CI 依 half_sel 選低／高 16 寫進 DOMEM。', en: 'Signed ACC; CI picks low/high 16 by half_sel for DOMEM writes.' },
    { name: 'ccu_prod_ready', w: '1', from: 'ccu', to: 'controller', zh: '可以收一個乘積向量（不依賴 valid），也接到 CI 的 response-ready。', en: 'Can accept one product vector (independent of valid); also feeds CI response-ready.' },
    { name: 'mac_fire', w: '1', from: 'ccu', to: 'controller', zh: '剛好一次被接受的更新；controller／AGU 之後才前進 p/q。', en: 'Exactly one accepted update; controller/AGU advance p/q afterwards.' }
  ],
  params: {}
});
