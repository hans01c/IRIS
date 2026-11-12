// Updated for the 2026-10-26 word-parallel baseline.
CIM.set("fsm",{
  "w": 1000,
  "h": 640,
  "box": {
    "w": 128,
    "h": 40
  },
  "legend": {
    "zh": "左：載入（A 欄）· 中：每個 dot 做 8 次（B、C 欄）· 右：後處理 8 次（D、E 欄）· 紅色虛線：服務錯誤 → FAULT",
    "en": "Left: loading (col A) · middle: once per dot ×8 (cols B, C) · right: post-processing ×8 (cols D, E) · red dashed: service error → FAULT"
  },
  "states": [
    {
      "id": "IDLE",
      "code": 0,
      "x": 85,
      "y": 60,
      "s2": {
        "zh": "待命",
        "en": "Idle"
      },
      "does": {
        "zh": "判定 START 或主機載入。LOAD_X 在 input buffer 同拍完成；LOAD_W 的密文交給 ASCON（不寫記憶體，`ct_step`）；ASCON 解出一個字（`asc_w_valid`）才經 07 發 WS WRITE、去等實體寫入（11/11）。權重寫齊後可以重用給下一個 job。",
        "en": "Qualifies START or a host load. LOAD_X completes in the input buffer on the same edge; LOAD_W ciphertext goes to ASCON (no memory write, `ct_step`); only when ASCON has a word (`asc_w_valid`) does a WS WRITE go out through 07 and wait for its physical write (11/11). Loaded weights can serve the next job."
      },
      "exit": {
        "zh": "START（start_ready）→ DA_REQ；`asc_w_valid` 的 WS WRITE 被 CI 收下 → HOST_W_WAIT。",
        "en": "START (start_ready) → DA_REQ; a WS WRITE for `asc_w_valid` taken by CI → HOST_W_WAIT."
      },
      "sig": [
        "start_ready",
        "host_w_ready",
        "host_x_ready",
        "in_write_valid",
        "w_load_restart",
        "ct_step",
        "asc_w_valid / asc_w_accept"
      ]
    },
    {
      "id": "HOST_W_WAIT",
      "code": 1,
      "x": 85,
      "y": 160,
      "s2": {
        "zh": "等權重寫入",
        "en": "Weight write"
      },
      "cyc": false,
      "does": {
        "zh": "收一個權重寫入回應；成功才讓 W_COUNT +1。service_busy = 1（不算進 job 計數）。",
        "en": "Accepts one weight-write response; only success increments W_COUNT. service_busy = 1 (not a job count)."
      },
      "exit": {
        "zh": "成功 → IDLE；錯誤 → FAULT。",
        "en": "Success → IDLE; error → FAULT."
      },
      "sig": [
        "service_busy",
        "ci_rsp_ready",
        "w_load_step"
      ]
    },
    {
      "id": "DA_REQ",
      "code": 2,
      "x": 85,
      "y": 300,
      "s2": {
        "zh": "DAMEM 寫入請求",
        "en": "DAMEM write req"
      },
      "cyc": true,
      "does": {
        "zh": "format_en；formatter 讀 A0[k]、A1[k]，row 有效時才發 DAMEM WRITE（ci_req_valid = fmt_row_valid）。",
        "en": "format_en; the formatter reads A0[k], A1[k]; the DAMEM WRITE is issued only with a valid row (ci_req_valid = fmt_row_valid)."
      },
      "exit": {
        "zh": "被接受（row_accept）→ DA_WAIT。",
        "en": "Accepted (row_accept) → DA_WAIT."
      },
      "sig": [
        "format_en",
        "ci_req_valid",
        "ci_target = 01",
        "ci_op = 01",
        "row_accept"
      ]
    },
    {
      "id": "DA_WAIT",
      "code": 3,
      "x": 85,
      "y": 400,
      "s2": {
        "zh": "等 DAMEM 寫完",
        "en": "DAMEM write wait"
      },
      "cyc": true,
      "does": {
        "zh": "等 row k 實體寫完；成功才 row_step。formatter 在這裡不讀，不會重載同一個 row。",
        "en": "Waits for row k’s physical write; row_step only on success. The formatter does not read here, so the row is not reloaded."
      },
      "exit": {
        "zh": "k < 15 → DA_REQ；last_row → DOT_INIT；錯誤 → FAULT。",
        "en": "k < 15 → DA_REQ; last_row → DOT_INIT; error → FAULT."
      },
      "sig": [
        "ci_rsp_ready",
        "row_step",
        "wait_tick"
      ]
    },
    {
      "id": "DOT_INIT",
      "code": 4,
      "x": 260,
      "y": 60,
      "s2": {
        "zh": "清累加器",
        "en": "Clear ACC"
      },
      "cyc": true,
      "does": {
        "zh": "Clear raw accumulator A; set q=7. No activation-bit p counter.",
        "en": "Clear raw accumulator A; set q=7. No activation-bit p counter."
      },
      "exit": {
        "zh": "Go to W_REQ.",
        "en": "Go to W_REQ."
      },
      "sig": [
        "acc_clear",
        "plane_init"
      ]
    },
    {
      "id": "W_REQ",
      "code": 5,
      "x": 260,
      "y": 160,
      "s2": {
        "zh": "讀權重 plane",
        "en": "Weight read req"
      },
      "cyc": true,
      "does": {
        "zh": "權重 SRAM READ，位址 ws_addr = {j, q}。",
        "en": "Weight SRAM READ at ws_addr = {j, q}."
      },
      "exit": {
        "zh": "被接受 → W_WAIT。",
        "en": "Accepted → W_WAIT."
      },
      "sig": [
        "ci_req_valid",
        "ci_target = 00",
        "ci_op = 00",
        "ws_addr"
      ]
    },
    {
      "id": "W_WAIT",
      "code": 6,
      "x": 260,
      "y": 260,
      "s2": {
        "zh": "等權重讀取",
        "en": "Weight read wait"
      },
      "cyc": true,
      "does": {
        "zh": "Capture the selected sixteen-bit weight plane into W_HOLD16 and wait for safe physical completion.",
        "en": "Capture the selected sixteen-bit weight plane into W_HOLD16 and wait for safe physical completion."
      },
      "exit": {
        "zh": "Success → P_REQ; error → FAULT.",
        "en": "Success → P_REQ; error → FAULT."
      },
      "sig": [
        "ci_rsp_ready",
        "wait_tick"
      ]
    },
    {
      "id": "P_REQ",
      "code": 7,
      "x": 260,
      "y": 360,
      "s2": {
        "zh": "DAMEM 運算請求",
        "en": "Compute req"
      },
      "cyc": true,
      "does": {
        "zh": "Request one DAMEM COMPUTE for group g. All eight activation bits per row are selected in parallel.",
        "en": "Request one DAMEM COMPUTE for group g. All eight activation bits per row are selected in parallel."
      },
      "exit": {
        "zh": "Accepted → MAC_WAIT.",
        "en": "Accepted → MAC_WAIT."
      },
      "sig": [
        "ci_req_valid",
        "ci_target = 01",
        "ci_op = 10",
        "g"
      ]
    },
    {
      "id": "MAC_WAIT",
      "code": 8,
      "x": 260,
      "y": 460,
      "s2": {
        "zh": "等乘積＋累加",
        "en": "Product + MAC"
      },
      "cyc": true,
      "does": {
        "zh": "On successful response acceptance: q7 loads A=S; q6..0 update A=2A-S. S is the sum of sixteen NAND bytes. Advance q once only.",
        "en": "On successful response acceptance: q7 loads A=S; q6..0 update A=2A-S. S is the sum of sixteen NAND bytes. Advance q once only."
      },
      "exit": {
        "zh": "q>0 → decrement q, W_REQ; q=0 → LO_WREQ; error → FAULT without arithmetic.",
        "en": "q>0 → decrement q, W_REQ; q=0 → LO_WREQ; error → FAULT without arithmetic."
      },
      "sig": [
        "mac_en",
        "ccu_prod_ready",
        "mac_fire",
        "ccu_first (q=7)",
        "ccu_sub (q<7)",
        "q_step",
        "wait_tick"
      ]
    },
    {
      "id": "DOT_NEXT",
      "code": 13,
      "x": 435,
      "y": 60,
      "s2": {
        "zh": "下一個 slot",
        "en": "Next slot"
      },
      "cyc": true,
      "does": {
        "zh": "還有 slot 就 slot_step；兩個寫入都完成前絕不清 CCU。",
        "en": "slot_step if more slots; the CCU is never cleared before both writes finish."
      },
      "exit": {
        "zh": "slot < 7 → DOT_INIT；last_slot → POST_INIT。",
        "en": "slot < 7 → DOT_INIT; last_slot → POST_INIT."
      },
      "sig": [
        "slot_step"
      ]
    },
    {
      "id": "LO_WREQ",
      "code": 9,
      "x": 435,
      "y": 160,
      "s2": {
        "zh": "寫低 16",
        "en": "Write low 16"
      },
      "cyc": true,
      "does": {
        "zh": "Write corrected result (A-4080)[15:0] into DOMEM row2s. Earliest capture is the cycle after the last accepted word update.",
        "en": "Write corrected result (A-4080)[15:0] into DOMEM row2s. Earliest capture is the cycle after the last accepted word update."
      },
      "exit": {
        "zh": "Accepted → LO_WWAIT.",
        "en": "Accepted → LO_WWAIT."
      },
      "sig": [
        "ci_req_valid",
        "ci_target = 10",
        "ci_op = 01",
        "half_sel = 0",
        "dm_addr"
      ]
    },
    {
      "id": "LO_WWAIT",
      "code": 10,
      "x": 435,
      "y": 260,
      "s2": {
        "zh": "等低半字寫完",
        "en": "Low write wait"
      },
      "cyc": true,
      "does": {
        "zh": "等低半字實體寫完；ACC 保持。",
        "en": "Waits for the physical low write; ACC held."
      },
      "exit": {
        "zh": "成功 → HI_WREQ；錯誤 → FAULT。",
        "en": "Success → HI_WREQ; error → FAULT."
      },
      "sig": [
        "ci_rsp_ready",
        "wait_tick"
      ]
    },
    {
      "id": "HI_WREQ",
      "code": 11,
      "x": 435,
      "y": 360,
      "s2": {
        "zh": "寫高 16",
        "en": "Write high 16"
      },
      "cyc": true,
      "does": {
        "zh": "Write corrected result (A-4080)[31:16] into DOMEM row2s+1; keep raw A held through both writes.",
        "en": "Write corrected result (A-4080)[31:16] into DOMEM row2s+1; keep raw A held through both writes."
      },
      "exit": {
        "zh": "Accepted → HI_WWAIT.",
        "en": "Accepted → HI_WWAIT."
      },
      "sig": [
        "ci_req_valid",
        "half_sel = 1",
        "dm_addr"
      ]
    },
    {
      "id": "HI_WWAIT",
      "code": 12,
      "x": 435,
      "y": 460,
      "s2": {
        "zh": "等高半字＋commit",
        "en": "High wait + commit"
      },
      "cyc": true,
      "does": {
        "zh": "等高半字完成；成功就發 dot_commit（MAC_COUNT +16）。只寫了一半不能 commit。",
        "en": "Waits for the high word; success emits dot_commit (MAC_COUNT +16). A half-written pair never commits."
      },
      "exit": {
        "zh": "成功 → DOT_NEXT；錯誤 → FAULT。",
        "en": "Success → DOT_NEXT; error → FAULT."
      },
      "sig": [
        "ci_rsp_ready",
        "dot_commit",
        "wait_tick"
      ]
    },
    {
      "id": "POST_INIT",
      "code": 14,
      "x": 610,
      "y": 60,
      "s2": {
        "zh": "準備讀出",
        "en": "Readout init"
      },
      "cyc": true,
      "does": {
        "zh": "slot 歸 0（post_init），重用 AGU 的 slot 計數器。",
        "en": "Reset slot to 0 (post_init), reusing the AGU slot counter."
      },
      "exit": {
        "zh": "→ LO_RREQ。",
        "en": "→ LO_RREQ."
      },
      "sig": [
        "post_init"
      ]
    },
    {
      "id": "LO_RREQ",
      "code": 15,
      "x": 610,
      "y": 160,
      "s2": {
        "zh": "讀低 16",
        "en": "Read low 16"
      },
      "cyc": true,
      "does": {
        "zh": "DOMEM READ row 2s，half_sel 0。這是最後結果的讀出，不是部分和累加。",
        "en": "DOMEM READ row 2s, half_sel 0. This is final-result readback, not continuation."
      },
      "exit": {
        "zh": "被接受 → LO_RWAIT。",
        "en": "Accepted → LO_RWAIT."
      },
      "sig": [
        "ci_req_valid",
        "ci_target = 10",
        "ci_op = 00",
        "half_sel = 0"
      ]
    },
    {
      "id": "LO_RWAIT",
      "code": 16,
      "x": 610,
      "y": 260,
      "s2": {
        "zh": "等低半字",
        "en": "Low read wait"
      },
      "cyc": true,
      "does": {
        "zh": "CI 把成功的低半字存進 LO_REG，設 LOW_PENDING。",
        "en": "CI stores the successful low half in LO_REG and sets LOW_PENDING."
      },
      "exit": {
        "zh": "成功 → HI_RREQ；錯誤 → FAULT。",
        "en": "Success → HI_RREQ; error → FAULT."
      },
      "sig": [
        "ci_rsp_ready",
        "wait_tick"
      ]
    },
    {
      "id": "HI_RREQ",
      "code": 17,
      "x": 610,
      "y": 360,
      "s2": {
        "zh": "讀高 16",
        "en": "Read high 16"
      },
      "cyc": true,
      "does": {
        "zh": "DOMEM READ row 2s+1，half_sel 1。",
        "en": "DOMEM READ row 2s+1, half_sel 1."
      },
      "exit": {
        "zh": "被接受 → HI_RWAIT。",
        "en": "Accepted → HI_RWAIT."
      },
      "sig": [
        "ci_req_valid",
        "half_sel = 1"
      ]
    },
    {
      "id": "HI_RWAIT",
      "code": 18,
      "x": 610,
      "y": 460,
      "s2": {
        "zh": "等高半字",
        "en": "High read wait"
      },
      "cyc": true,
      "does": {
        "zh": "Capture high word into DATA_REG[15:0]; raw_data={DATA_REG[15:0],LO_REG}.",
        "en": "Capture high word into DATA_REG[15:0]; raw_data={DATA_REG[15:0],LO_REG}."
      },
      "exit": {
        "zh": "Success → POST_REQ; error → FAULT.",
        "en": "Success → POST_REQ; error → FAULT."
      },
      "sig": [
        "ci_rsp_ready",
        "raw_valid",
        "wait_tick"
      ]
    },
    {
      "id": "FINISH",
      "code": 23,
      "x": 785,
      "y": 60,
      "s2": {
        "zh": "完成",
        "en": "Finish"
      },
      "cyc": true,
      "does": {
        "zh": "一次 job_done 和 input_release；最後一個計數的 job clock。CSR 保留 DONE、計數器和設定。",
        "en": "One job_done and input_release; the last counted job clock. The CSR keeps DONE, counters and settings."
      },
      "exit": {
        "zh": "→ IDLE。",
        "en": "→ IDLE."
      },
      "sig": [
        "job_done",
        "input_release"
      ]
    },
    {
      "id": "PUBLISH",
      "code": 22,
      "x": 785,
      "y": 160,
      "s2": {
        "zh": "發布輸出",
        "en": "Publish"
      },
      "cyc": true,
      "does": {
        "zh": "用 valid/ready 發布完整的 8-byte 輸出 bank；不會發布部分結果。",
        "en": "Publishes the complete 8-byte output bank with valid/ready; never a partial one."
      },
      "exit": {
        "zh": "被接受 → FINISH。",
        "en": "Accepted → FINISH."
      },
      "sig": [
        "out_publish_valid",
        "out_publish_ready"
      ]
    },
    {
      "id": "POST_NEXT",
      "code": 21,
      "x": 785,
      "y": 260,
      "s2": {
        "zh": "下一個輸出",
        "en": "Next output"
      },
      "cyc": true,
      "does": {
        "zh": "這個 slot 的 byte 存好之後才換 slot。",
        "en": "Advances slot only after its byte is stored."
      },
      "exit": {
        "zh": "slot < 7 → LO_RREQ；last_slot → PUBLISH。",
        "en": "slot < 7 → LO_RREQ; last_slot → PUBLISH."
      },
      "sig": [
        "slot_step"
      ]
    },
    {
      "id": "POST_WAIT",
      "code": 20,
      "x": 785,
      "y": 360,
      "s2": {
        "zh": "等 byte 存好",
        "en": "Byte stored"
      },
      "cyc": true,
      "does": {
        "zh": "post_rsp_valid 代表處理後的 byte 已經存進輸出 bank，不只是算出來。這段期間不發 CI 請求，raw 保持。",
        "en": "post_rsp_valid means the processed byte is already in the output bank, not just computed. No CI request here, so raw stays held."
      },
      "exit": {
        "zh": "成功 → POST_NEXT；錯誤 → FAULT。",
        "en": "Success → POST_NEXT; error → FAULT."
      },
      "sig": [
        "post_rsp_ready",
        "wait_tick"
      ]
    },
    {
      "id": "POST_REQ",
      "code": 19,
      "x": 785,
      "y": 460,
      "s2": {
        "zh": "交給後處理",
        "en": "To post"
      },
      "cyc": true,
      "does": {
        "zh": "把穩定的 raw sum 和通道 j 交給後處理；post_req_valid 用 raw_valid 和 ci_idle 閘控。",
        "en": "Presents the stable raw sum and channel j; post_req_valid is gated by raw_valid and ci_idle."
      },
      "exit": {
        "zh": "被接受 → POST_WAIT。",
        "en": "Accepted → POST_WAIT."
      },
      "sig": [
        "post_req_valid",
        "channel_sel = j"
      ]
    },
    {
      "id": "FAULT",
      "code": 24,
      "x": 435,
      "y": 585,
      "err": true,
      "s2": {
        "zh": "錯誤，等 reset",
        "en": "Fault, wait reset"
      },
      "does": {
        "zh": "任何被接受的服務錯誤：發一次 error_event、不做成功的更新、作廢目前 job／輸入／權重的 metadata。不再發請求、不更新 MAC、不發布。CLEAR_STATUS 只清旗標。",
        "en": "Any accepted service error: one error_event, no success update, invalidate job/input/weight metadata. No new requests, MAC updates or publication. CLEAR_STATUS only clears flags."
      },
      "exit": {
        "zh": "只有 RST_N → IDLE；之後要重新載入設定、權重和輸入。",
        "en": "Only RST_N → IDLE; then reload configuration, weights and inputs."
      },
      "sig": [
        "error_event",
        "invalidate_job",
        "DONE_IRQ"
      ]
    }
  ],
  "edges": [
    {
      "p": [
        [
          70,
          80
        ],
        [
          70,
          140
        ]
      ],
      "l": "asc_w_valid",
      "at": [
        40,
        110
      ]
    },
    {
      "p": [
        [
          100,
          140
        ],
        [
          100,
          80
        ]
      ],
      "l": "ok",
      "at": [
        122,
        110
      ]
    },
    {
      "p": [
        [
          149,
          70
        ],
        [
          172,
          70
        ],
        [
          172,
          300
        ],
        [
          149,
          300
        ]
      ],
      "l": "START",
      "at": [
        172,
        236
      ]
    },
    {
      "p": [
        [
          85,
          320
        ],
        [
          85,
          380
        ]
      ],
      "l": "accept",
      "at": [
        118,
        350
      ]
    },
    {
      "p": [
        [
          55,
          380
        ],
        [
          55,
          320
        ]
      ],
      "l": "k<15",
      "at": [
        30,
        350
      ]
    },
    {
      "p": [
        [
          149,
          412
        ],
        [
          186,
          412
        ],
        [
          186,
          22
        ],
        [
          245,
          22
        ],
        [
          245,
          40
        ]
      ],
      "l": "last_row",
      "at": [
        216,
        22
      ]
    },
    {
      "p": [
        [
          260,
          80
        ],
        [
          260,
          140
        ]
      ]
    },
    {
      "p": [
        [
          260,
          180
        ],
        [
          260,
          240
        ]
      ],
      "l": "accept",
      "at": [
        292,
        210
      ]
    },
    {
      "p": [
        [
          260,
          280
        ],
        [
          260,
          340
        ]
      ],
      "l": "ok",
      "at": [
        282,
        310
      ]
    },
    {
      "p": [
        [
          245,
          380
        ],
        [
          245,
          440
        ]
      ],
      "l": "accept",
      "at": [
        214,
        410
      ]
    },
    {
      "p": [
        [
          324,
          470
        ],
        [
          346,
          470
        ],
        [
          346,
          160
        ],
        [
          324,
          160
        ]
      ],
      "l": "q>0",
      "at": [
        346,
        290
      ]
    },
    {
      "p": [
        [
          300,
          480
        ],
        [
          300,
          505
        ],
        [
          361,
          505
        ],
        [
          361,
          172
        ],
        [
          371,
          172
        ]
      ],
      "l": "q=0",
      "at": [
        330,
        505
      ]
    },
    {
      "p": [
        [
          435,
          180
        ],
        [
          435,
          240
        ]
      ],
      "l": "accept",
      "at": [
        467,
        210
      ]
    },
    {
      "p": [
        [
          435,
          280
        ],
        [
          435,
          340
        ]
      ],
      "l": "ok",
      "at": [
        457,
        310
      ]
    },
    {
      "p": [
        [
          435,
          380
        ],
        [
          435,
          440
        ]
      ],
      "l": "accept",
      "at": [
        467,
        410
      ]
    },
    {
      "p": [
        [
          499,
          465
        ],
        [
          522,
          465
        ],
        [
          522,
          108
        ],
        [
          450,
          108
        ],
        [
          450,
          80
        ]
      ],
      "l": "dot_commit",
      "at": [
        522,
        300
      ]
    },
    {
      "p": [
        [
          371,
          60
        ],
        [
          324,
          60
        ]
      ],
      "l": "slot<7",
      "at": [
        348,
        28
      ]
    },
    {
      "p": [
        [
          499,
          60
        ],
        [
          546,
          60
        ]
      ],
      "l": "last_slot",
      "at": [
        522,
        28
      ]
    },
    {
      "p": [
        [
          610,
          80
        ],
        [
          610,
          140
        ]
      ]
    },
    {
      "p": [
        [
          610,
          180
        ],
        [
          610,
          240
        ]
      ],
      "l": "accept",
      "at": [
        642,
        210
      ]
    },
    {
      "p": [
        [
          610,
          280
        ],
        [
          610,
          340
        ]
      ],
      "l": "ok",
      "at": [
        632,
        310
      ]
    },
    {
      "p": [
        [
          610,
          380
        ],
        [
          610,
          440
        ]
      ],
      "l": "accept",
      "at": [
        642,
        410
      ]
    },
    {
      "p": [
        [
          674,
          460
        ],
        [
          721,
          460
        ]
      ],
      "l": "raw",
      "at": [
        697,
        444
      ]
    },
    {
      "p": [
        [
          785,
          440
        ],
        [
          785,
          380
        ]
      ],
      "l": "accept",
      "at": [
        818,
        410
      ]
    },
    {
      "p": [
        [
          785,
          340
        ],
        [
          785,
          280
        ]
      ],
      "l": {
        "zh": "已存",
        "en": "stored"
      },
      "at": [
        818,
        310
      ]
    },
    {
      "p": [
        [
          721,
          268
        ],
        [
          700,
          268
        ],
        [
          700,
          172
        ],
        [
          674,
          172
        ]
      ],
      "l": "slot<7",
      "at": [
        700,
        220
      ]
    },
    {
      "p": [
        [
          785,
          240
        ],
        [
          785,
          180
        ]
      ],
      "l": "last_slot",
      "at": [
        826,
        210
      ]
    },
    {
      "p": [
        [
          785,
          140
        ],
        [
          785,
          80
        ]
      ],
      "l": "accept",
      "at": [
        818,
        110
      ]
    },
    {
      "p": [
        [
          785,
          40
        ],
        [
          785,
          10
        ],
        [
          85,
          10
        ],
        [
          85,
          40
        ]
      ],
      "l": "job_done",
      "at": [
        520,
        10
      ]
    },
    {
      "p": [
        [
          85,
          420
        ],
        [
          85,
          545
        ],
        [
          425,
          545
        ],
        [
          425,
          565
        ]
      ],
      "err": true,
      "l": {
        "zh": "服務錯誤",
        "en": "service error"
      },
      "at": [
        160,
        545
      ]
    },
    {
      "p": [
        [
          230,
          480
        ],
        [
          230,
          545
        ],
        [
          425,
          545
        ]
      ],
      "err": true,
      "nomark": true
    },
    {
      "p": [
        [
          420,
          480
        ],
        [
          420,
          545
        ]
      ],
      "err": true,
      "nomark": true
    },
    {
      "p": [
        [
          610,
          480
        ],
        [
          610,
          545
        ],
        [
          445,
          545
        ],
        [
          445,
          565
        ]
      ],
      "err": true
    },
    {
      "p": [
        [
          849,
          365
        ],
        [
          880,
          365
        ],
        [
          880,
          545
        ],
        [
          610,
          545
        ]
      ],
      "err": true,
      "nomark": true
    },
    {
      "p": [
        [
          371,
          595
        ],
        [
          12,
          595
        ],
        [
          12,
          60
        ],
        [
          21,
          60
        ]
      ],
      "err": true,
      "l": {
        "zh": "RST_N → 重新載入",
        "en": "RST_N → reload"
      },
      "at": [
        200,
        595
      ]
    }
  ],
  "sec": {
    "w": 1000,
    "h": 210,
    "title": {
      "zh": "安全功能的狀態（沿用 10/19 版）",
      "en": "Security states (from the 10/19 page)"
    },
    "states": [
      {
        "id": "PUF_EVAL",
        "x": 150,
        "y": 62,
        "s2": {
          "zh": "讀 PUF",
          "en": "Read PUF"
        },
        "does": {
          "zh": "07 交給 PUF 用：PUF 經 07 發 PUF_EVAL，08 把 FBC 切斷再接回、讀出一列，每列重複 7 次做多數決。03 這段不發記憶體請求（11/11）。",
          "en": "07 is lent to the PUF: the PUF sends PUF_EVAL through 07, and 08 opens and closes the FBC and reads a row, 7 times per row for a majority vote. 03 sends no memory request meanwhile (11/11)."
        },
        "exit": {
          "zh": "讀完 → KEY_RECON。",
          "en": "Reads done → KEY_RECON."
        },
        "sig": [
          "puf_start",
          "puf_req / puf_rsp (via 07)",
          "PUF_EVAL (07 → 08)"
        ]
      },
      {
        "id": "KEY_RECON",
        "x": 330,
        "y": 62,
        "s2": {
          "zh": "做金鑰",
          "en": "Make key"
        },
        "does": {
          "zh": "用 helper data 修正錯誤，壓成 128-bit 金鑰。",
          "en": "Corrects errors with helper data and compresses the result into a 128-bit key."
        },
        "exit": {
          "zh": "成功 → IDLE；失敗 → FAULT。",
          "en": "Success → IDLE; failure → FAULT."
        },
        "sig": [
          "helper_valid",
          "ecc_fail",
          "key_valid"
        ]
      },
      {
        "id": "IDLE",
        "ghost": true,
        "x": 510,
        "y": 62
      },
      {
        "id": "ASCON_DEC",
        "x": 690,
        "y": 62,
        "s2": {
          "zh": "解密",
          "en": "Decrypt"
        },
        "does": {
          "zh": "ASCON 解密收到的密文；每個解好的 16-bit 字（asc_w_valid）由 03 經 07 發 WS WRITE 寫進權重 SRAM（11/11）。",
          "en": "ASCON decrypts the incoming ciphertext; for each decrypted 16-bit word (asc_w_valid) 03 sends a WS WRITE through 07 into the weight SRAM (11/11)."
        },
        "exit": {
          "zh": "明文 row 好了 → HOST_W_WAIT。",
          "en": "Plaintext row ready → HOST_W_WAIT."
        },
        "sig": [
          "asc_ct_valid",
          "asc_w_valid / asc_w_accept",
          "weight_valid = 0"
        ]
      },
      {
        "id": "HOST_W_WAIT",
        "ghost": true,
        "x": 870,
        "y": 62
      },
      {
        "id": "FAULT",
        "ghost": true,
        "x": 510,
        "y": 172
      },
      {
        "id": "ZEROIZE",
        "x": 690,
        "y": 172,
        "err": true,
        "s2": {
          "zh": "清除權重",
          "en": "Erase weights"
        },
        "does": {
          "zh": "`w_load_restart` 把 W_COUNT 清 0，拉 `zeroize`，經 07 → 08 把 32 個 row 全部寫 0（11/11）。",
          "en": "`w_load_restart` clears W_COUNT and `zeroize` is raised; 32 rows are written to 0 through 07 → 08 (11/11)."
        },
        "exit": {
          "zh": "寫完 → FAULT（auth_error）。",
          "en": "Done → FAULT (auth_error)."
        },
        "sig": [
          "zeroize",
          "auth_error"
        ]
      },
      {
        "id": "AUTH",
        "x": 870,
        "y": 172,
        "s2": {
          "zh": "檢查 tag",
          "en": "Check tag"
        },
        "does": {
          "zh": "32 個 row 都寫完後，算出 tag 和主機給的比對。",
          "en": "After all 32 rows, computes the tag and compares it with the host’s."
        },
        "exit": {
          "zh": "相符 → IDLE（權重可用）；不符 → ZEROIZE。",
          "en": "Match → IDLE (weights usable); mismatch → ZEROIZE."
        },
        "sig": [
          "tag_ok",
          "weight_valid"
        ]
      }
    ],
    "edges": [
      {
        "p": [
          [
            20,
            62
          ],
          [
            86,
            62
          ]
        ],
        "l": "RST_N",
        "at": [
          50,
          48
        ]
      },
      {
        "p": [
          [
            214,
            62
          ],
          [
            266,
            62
          ]
        ]
      },
      {
        "p": [
          [
            394,
            62
          ],
          [
            446,
            62
          ]
        ],
        "l": "key_valid",
        "at": [
          420,
          32
        ]
      },
      {
        "p": [
          [
            330,
            82
          ],
          [
            330,
            172
          ],
          [
            446,
            172
          ]
        ],
        "err": true,
        "l": {
          "zh": "做不出金鑰",
          "en": "no key"
        },
        "at": [
          388,
          172
        ]
      },
      {
        "p": [
          [
            574,
            62
          ],
          [
            626,
            62
          ]
        ],
        "l": "LOAD_W",
        "at": [
          600,
          32
        ]
      },
      {
        "p": [
          [
            754,
            62
          ],
          [
            806,
            62
          ]
        ],
        "l": {
          "zh": "明文",
          "en": "plain"
        },
        "at": [
          780,
          32
        ]
      },
      {
        "p": [
          [
            870,
            42
          ],
          [
            870,
            12
          ],
          [
            510,
            12
          ],
          [
            510,
            42
          ]
        ],
        "l": {
          "zh": "下一個 row",
          "en": "next row"
        },
        "at": [
          690,
          12
        ]
      },
      {
        "p": [
          [
            870,
            82
          ],
          [
            870,
            152
          ]
        ],
        "l": {
          "zh": "第 32 個 row",
          "en": "row 32"
        },
        "at": [
          918,
          118
        ]
      },
      {
        "p": [
          [
            820,
            152
          ],
          [
            820,
            118
          ],
          [
            530,
            118
          ],
          [
            530,
            82
          ]
        ],
        "l": {
          "zh": "tag 相符",
          "en": "tag ok"
        },
        "at": [
          675,
          118
        ]
      },
      {
        "p": [
          [
            806,
            172
          ],
          [
            754,
            172
          ]
        ],
        "err": true,
        "l": {
          "zh": "不符",
          "en": "bad"
        },
        "at": [
          780,
          146
        ]
      },
      {
        "p": [
          [
            626,
            172
          ],
          [
            574,
            172
          ]
        ],
        "err": true,
        "l": "auth_error",
        "at": [
          600,
          146
        ]
      }
    ]
  }
});
