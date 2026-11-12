// Word-parallel revision; original verification tasks retained and updated.
CIM.block({
  "id": "agu",
  "owner": [
    "jiawei"
  ],
  "ownerFrom": {
    "zh": "沿用舊 sequencer.js（j、b、g 迴圈）的負責人，待組內確認",
    "en": "Carried over from the old sequencer.js (j, b, g loops); team to confirm"
  },
  "kind": "rtl",
  "stage": "design",
  "updated": "2026-11-11",
  "ref": {
    "no": "04",
    "diagram": null,
    "src": "docs/architecture/04-agu/",
    "status": {
      "zh": "10/26 word-parallel revision；尚未完成 RTL／電路驗證。",
      "en": "10/26 word-parallel revision; RTL/circuit verification pending."
    }
  },
  "changed": [
    {
      "zh": "11/11（Ana 提案，待 Jiawei 確認）：weight 改成經 ASCON 寫入（01 → ASCON → 07 → 08 → 09）。ASCON 收滿 8 個密文字、解完一塊才連寫 8 個 row，這時 `host_w_addr` 已經不是那個 row，所以寫入位址改用 `W_COUNT[4:0]`；LOAD_W 的順序改用新的密文計數 `CT_COUNT` 檢查。ZEROIZE 也用 `W_COUNT` 從 0 寫到 31。",
      "en": "11/11 (Ana's proposal, for Jiawei to confirm): weights now arrive through ASCON (01 → ASCON → 07 → 08 → 09). ASCON collects 8 ciphertext words and decrypts a whole block before the 8 row writes, so by then `host_w_addr` no longer names that row: the write address becomes `W_COUNT[4:0]`, and LOAD_W order is checked against a new ciphertext counter `CT_COUNT`. ZEROIZE also walks `W_COUNT` from 0 to 31."
    },
    {
      "zh": "10/26：恢復 raw256 → Group MUX128 → 16×8-bit CCU；其他新介面保留。",
      "en": "10/26: restore raw256 → Group MUX128 → 16×8-bit CCU; preserve compatible newer interfaces."
    }
  ],
  "name": {
    "zh": "04 Address generator (AGU)",
    "en": "04 Address generator (AGU)"
  },
  "short": {
    "zh": "04 AGU",
    "en": "04 AGU"
  },
  "oneLine": {
    "zh": "K、Q、SLOT、W_COUNT、CT_COUNT；q 從7遞減到0，g 選完整的8-bit group。",
    "en": "K, Q, SLOT, W_COUNT, CT_COUNT; q decrements 7→0 and g selects a complete 8-bit group."
  },
  "tasks": [
    {
      "zh": "五個暫存器：W_COUNT6、CT_COUNT6、K4、Q3、SLOT3；Q載入7、成功接受後遞減，其餘依事件遞增或保持。",
      "en": "Five registers: W_COUNT6, CT_COUNT6, K4, Q3, SLOT3. Q loads7 and decrements on accepted word updates; other registers increment or hold on qualified events.",
      "done": false
    },
    {
      "zh": "reset → TEST_SCAN hold → invalidate → init → permitted step → hold；Q初值7，終值0。",
      "en": "Priority reset → TEST_SCAN hold → invalidate → init → permitted step → hold; Q initializes to7 and terminates at0.",
      "done": false
    },
    {
      "zh": "位址輸出照下表；兩個 2:1 MUX：`ws_addr` 在權重寫入（ASCON 的字、ZEROIZE）時選 `W_COUNT[4:0]`、運算時選 {j,q}（`w_wr_sel`）；`out_addr` 選主機或運算的位址。",
      "en": "Address outputs per the table; two 2:1 muxes: `ws_addr` picks `W_COUNT[4:0]` for weight writes (ASCON words, ZEROIZE) and {j,q} for compute (`w_wr_sel`); `out_addr` picks host or compute indices.",
      "done": false
    },
    {
      "zh": "`w_load_addr_ok`（LOAD_W 密文的順序）：完整 8-bit 位址在 0…31，且是 0（重新開始）或 = `CT_COUNT`（下一個密文字）。`CT_COUNT` 在 LOAD_W 被接受時 +1（`ct_step`），位址 0 時和 `W_COUNT` 一起清 0（`w_load_restart`）。兩個計數都要 6 bit，32 不能截成 0。",
      "en": "`w_load_addr_ok` (ciphertext order of LOAD_W): full 8-bit address in 0…31 and either 0 (restart) or equal to `CT_COUNT` (the next ciphertext word). `CT_COUNT` increments when a LOAD_W is accepted (`ct_step`) and clears with `W_COUNT` on address 0 (`w_load_restart`). Both counters need 6 bits so 32 never truncates to 0.",
      "done": false
    },
    {
      "zh": "`W_COUNT` 只在權重寫入**成功回應**時 +1；START 不清它（權重可以重用）。ZEROIZE 前 `w_load_restart` 把它清 0，再用它寫 32 個 row 的 0。",
      "en": "`W_COUNT` increments only on a **successful write response**; START does not clear it (weights can be reused). Before ZEROIZE, `w_load_restart` clears it and it then addresses the 32 zero writes.",
      "done": false
    },
    {
      "zh": "測試平台：被接受／被拒的 address 0、先收 8 個密文字才寫 8 個 row（`CT_COUNT` 領先 `W_COUNT`）、32 次成功寫入、計數停在 32、START 保留權重、16 個 DAMEM row、64 次成功更新、stall 和錯誤時不前進、slot 在寫回和後處理期間不變。",
      "en": "Testbench: accepted/rejected address 0, 8 ciphertext words before 8 row writes (`CT_COUNT` ahead of `W_COUNT`), 32 successful writes, count held at 32, START keeps weights, 16 DAMEM rows, 64 successful updates, no advance on stalls/errors, slot held through write-back and post-processing.",
      "done": false
    },
    {
      "zh": "10/26：檢查128-bit資料與 group/q metadata、沒有bit p迴圈，NAND極性和修正只做一次。",
      "en": "10/26: verify128-bit data with group/q metadata, no bit-p loop, NAND polarity and exactly one correction.",
      "done": false
    }
  ],
  "deliver": [
    {
      "zh": "`agu.v`、測試平台；主機端把 S8 權重打包成 32 個 16-bit plane 的腳本。",
      "en": "`agu.v` and testbench; a host script that packs S8 weights into 32 sixteen-bit planes."
    }
  ],
  "questions": [
    {
      "zh": "RTL 仍有 TODO，不能當作已完成實作。",
      "en": "RTL retains TODOs and is an implementation template, not verified hardware."
    }
  ],
  "tables": [],
  "code": "// agu.v — address generator (Irene 10/25 hardware proposal v1; not simulated)\nmodule agu (\n  input  wire       CLK, RST_N, TEST_SCAN,\n  // controller events (exactly-once)\n  input  wire       job_init, row_step, plane_init, q_step, slot_step, post_init,\n  input  wire       w_load_restart, w_load_step, ct_step, invalidate_job,\n  input  wire       half_sel, w_wr_sel, host_out_sel,   // w_wr_sel: weight write (ASCON word or ZEROIZE)\n  // serial routing (checked before truncation)\n  input  wire [7:0] host_w_addr, host_out_addr,\n  input  wire       fmt_group,                 // formatter: 0 = A0[k], 1 = A1[k]\n  // addresses\n  output wire [4:0] ws_addr,\n  output wire [3:0] da_row, dm_addr,\n  output wire [4:0] in_addr,\n  output wire [2:0] out_addr,\n  output wire [2:0] q, slot,\n  output wire [1:0] j,\n  output wire       g,\n  // flags\n  output wire       last_row, first_q, last_q, last_slot, weights_complete, w_load_addr_ok, host_out_addr_ok\n);\n  reg [5:0] W_COUNT, CT_COUNT;  reg [3:0] K_REG;  reg [2:0] Q_REG, SLOT_REG;   // 22 bits; P_REG removed\n  assign q = Q_REG;  assign slot = SLOT_REG;\n  assign j = SLOT_REG[1:0];  assign g = SLOT_REG[2];\n  assign ws_addr  = w_wr_sel ? W_COUNT[4:0] : {j, q};   // 11/11: writes follow W_COUNT, not host_w_addr\n  assign da_row   = K_REG;\n  assign dm_addr  = {SLOT_REG, half_sel};\n  assign in_addr  = {fmt_group, K_REG};\n  assign out_addr = host_out_sel ? host_out_addr[2:0] : SLOT_REG;\n  assign last_row = (K_REG == 4'd15);  assign first_q = (Q_REG == 3'd7);\n  assign last_q   = (Q_REG == 3'd0);   assign last_slot = (SLOT_REG == 3'd7);\n  assign weights_complete = (W_COUNT == 6'd32);\n  assign w_load_addr_ok = (host_w_addr[7:5] == 3'b000) &&\n                          ((host_w_addr[4:0] == 5'd0) ||\n                           ((CT_COUNT < 6'd32) && (host_w_addr[4:0] == CT_COUNT[4:0])));\n  assign host_out_addr_ok = (host_out_addr[7:3] == 5'd0);\n  // TODO: K/SLOT/W_COUNT/CT_COUNT increment only on permitted events; Q loads 7 on plane_init, decrements on q_step; hold otherwise.\nendmodule",
  "about": [],
  "signals": [
    {
      "name": "ws_addr",
      "w": "5",
      "from": "agu",
      "to": "cim-interface",
      "zh": "權重 row：寫入（ASCON 解出的字、ZEROIZE）時 `W_COUNT[4:0]`，運算時 {j,q}（11/11）。",
      "en": "Weight row: `W_COUNT[4:0]` for writes (ASCON words, ZEROIZE), {j,q} when computing (11/11)."
    },
    {
      "name": "da_row / g",
      "w": "4 / 1",
      "from": "agu",
      "to": "cim-interface",
      "zh": "row k 寫入／g 選完整的8-bit group；compute address={4'b0,g}。",
      "en": "Write row k / select complete group g; COMPUTE address={4'b0,g}."
    },
    {
      "name": "dm_addr",
      "w": "4",
      "from": "agu",
      "to": "cim-interface",
      "zh": "{slot, half_sel}；CI 保持住，08 解碼成 `dm_wwl`／`dm_rwl`。",
      "en": "{slot, half_sel}; CI holds it and 08 decodes it into `dm_wwl`/`dm_rwl`."
    },
    {
      "name": "in_addr",
      "w": "5",
      "from": "agu",
      "to": "input-buffer",
      "zh": "{fmt_group, k}：被鎖住 bank 裡的 byte。",
      "en": "{fmt_group, k}: byte in the locked bank."
    },
    {
      "name": "out_addr",
      "w": "3",
      "from": "agu",
      "to": "output-buffer",
      "zh": "主機讀或後處理寫的輸出 slot。",
      "en": "Output slot for a host read or a post-processing write."
    },
    {
      "name": "channel_sel (j)",
      "w": "2",
      "from": "agu",
      "to": "config-status",
      "zh": "slot[1:0]，選 bias[j]／shift[j]。",
      "en": "slot[1:0], selects bias[j]/shift[j]."
    },
    {
      "name": "last_row / first_q / last_q / last_slot",
      "w": "1 each",
      "from": "agu",
      "to": "controller",
      "zh": "迴圈終點比較。",
      "en": "Loop terminal comparisons."
    },
    {
      "name": "weights_complete / w_load_addr_ok / host_out_addr_ok",
      "w": "1 each",
      "from": "agu",
      "to": "controller",
      "zh": "32 個權重 row 齊了／LOAD_W 位址合法（= `CT_COUNT` 或 0）／READ_OUT 位址在範圍內。",
      "en": "All 32 weight rows done / LOAD_W address legal (= `CT_COUNT` or 0) / READ_OUT address in range."
    }
  ],
  "params": {}
});
