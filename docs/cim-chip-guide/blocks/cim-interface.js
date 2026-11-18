// 2026-11-18: version 2; no change needed for the v4 enrollment mode; Cadence cell AL_1388_final_project/cim_if.
CIM.block({
  "id": "cim-interface",
  "owner": [
    "ana"
  ],
  "ownerFrom": {
    "zh": "10/25 新增區塊；10/30 分配給 Jiawei；11/08 改由 Ana 負責",
    "en": "New on 10/25; assigned to Jiawei on 10/30; Ana from 11/08"
  },
  "kind": "rtl",
  "stage": "verify",
  "updated": "2026-11-18",
  "ref": {
    "no": "07",
    "diagram": null,
    "src": "docs/architecture/07-cim-interface/",
    "status": {
      "zh": "11/15：第二版完成（11/11 規則：權重改接 ASCON 明文字 `asc_w_data`、開機時服務 PUF、`zeroize`、新增 `puf_rsp_error`）。RTL、接真的 08 控制、合成後 netlist 都通過同一個 testbench；DC（WC，5 ns）2,292.48 µm²、setup +0.43 ns。晶片用 digital top，07 和其他數位區塊一起做 APR。報告頁：`reports/cim_if/README.md`。 11/18：v4 controller 的註冊模式（reset 期間 TEST_SCAN = 1）07 不用改：`key_valid` = 0 時 PUF 埠收任意次 PUF_EVAL，raw read 由 `puf_ascon_top` 經這個埠送出；reset 優先於 TEST_SCAN 已確認。Virtuoso：`AL_1388_final_project/cim_if`。",
      "en": "11/15: version 2 done for the 11/11 rules (weight input is ASCON's plaintext word `asc_w_data`, PUF served at power-up, `zeroize`, new `puf_rsp_error`). RTL, the real 08 control and the post-synthesis netlist all pass the same testbench; DC (WC, 5 ns) 2,292.48 µm², setup +0.43 ns. The chip uses one digital top, so 07 is placed and routed with the other digital blocks. Report page: `reports/cim_if/README.md`. 11/18: no change needed for the v4 enrollment mode (TEST_SCAN = 1 during reset): while `key_valid` = 0 the PUF port takes any number of PUF_EVAL requests, and `puf_ascon_top` sends the raw reads through it; reset wins over TEST_SCAN (checked). Virtuoso: `AL_1388_final_project/cim_if`."
    }
  },
  "changed": [
    {
      "zh": "10/26：恢復 raw256 → Group MUX128 → 16×8-bit CCU；其他新介面保留。",
      "en": "10/26: restore raw256 → Group MUX128 → 16×8-bit CCU; preserve compatible newer interfaces."
    },
    {
      "zh": "11/08（Ana）：接手 07，寫完 `rtl/cim_if.v`（159 bit）。網站沒寫清楚的三點這樣定：寫／讀 DOMEM 用存住的位址最低位分低半（0）和高半（1）；08 一側也是 fire = valid && ready，`m_rsp_ready` 再加 `m_quiescent`；`job_init` 在 IDLE 時清 RAW_VALID、LOW_PENDING、ERROR_REG，`invalidate_job` 任何狀態都進 HALT。",
      "en": "11/08 (Ana): took over block 07 and wrote `rtl/cim_if.v` (159 bits). Three points the page left open: DOMEM writes and reads use bit 0 of the held address for the low (0) and high (1) half; the periphery side also uses fire = valid && ready, with `m_quiescent` added to `m_rsp_ready`; `job_init` clears RAW_VALID, LOW_PENDING and ERROR_REG in IDLE, and `invalidate_job` goes to HALT from any state."
    },
    {
      "zh": "11/11（Ana）：定位和規則寫清楚——07 是記憶體交易的櫃檯：三個記憶體陣列（09、10、12）的所有寫入、讀出和運算，都由 07 一次收一筆、交給 08 執行，再把結果交回 CCU、13 或 PUF；其他區塊都不能直接碰記憶體。介面要改（RTL 待改）：(1) weight 的入口改成 ASCON 解出的 16-bit 字 `asc_w_data`，拿掉 serial 直接進來的 `host_w_data`（沒有明文的寫入路，tag 檢查不能被繞過）；(2) 多一個命令來源 PUF（`puf_req`／`puf_rsp`），`boot = ~key_valid` 時給 PUF 用，之後回到 03；(3) 新命令 PUF_EVAL（target WS、op 11），只在開機、只從 PUF 來才接受；(4) 多一個輸入 `zeroize`（03 給）：ZEROIZE 時 WS WRITE 的資料變成 0，tag 不符就用它把 32 個 row 清掉，寫入位址照 AGU 的 `W_COUNT`。",
      "en": "11/11 (Ana): role and rule made explicit — 07 is the front desk for memory transactions: every write, read and compute on the three memory arrays (09, 10, 12) is taken by 07 one at a time, run by 08, and its result handed back to the CCU, 13 or the PUF; no other block touches the arrays. Interface changes (RTL to update): (1) the weight input becomes ASCON’s decrypted 16-bit word `asc_w_data`, and `host_w_data` straight from serial is removed (no plaintext write path, so the tag check cannot be bypassed); (2) a second command source, the PUF (`puf_req` / `puf_rsp`), used while `boot = ~key_valid`, then back to 03; (3) a new command PUF_EVAL (target WS, op 11), accepted only at power-up and only from the PUF; (4) a new input `zeroize` (from 03): during ZEROIZE the WS WRITE data becomes 0, which clears all 32 rows after a tag mismatch, with the write address from the AGU's `W_COUNT`."
    },
    {
      "zh": "11/13：第二版 RTL（160 bit，多 1 bit SRC_REG 記住交易是 controller 還是 PUF 的）。網站沒寫的三點：`ci_idle` 多乘 `key_valid`；`key_valid` = 1 之後 PUF 請求永遠不接受（不回錯誤）；新增 `puf_rsp_error`（08 對 PUF_EVAL 回錯誤時交給 PUF，07 進 HALT）。驗證：stub PASS 4,111 筆、514,492 次檢查；接真的 08 控制 581,476 次；非 1 拍 phase 790,110 次；合成後和 RTL 一樣；故意放錯 7 個全抓到。DC：160 個正反器、2,292.48 µm²、setup +0.43 ns、hold +0.01 ns。",
      "en": "11/13: version 2 RTL (160 bits: one more bit, SRC_REG, remembers whether the transaction belongs to the controller or the PUF). Three points the page does not cover: `ci_idle` also needs `key_valid`; after `key_valid` = 1, PUF requests are never accepted (no error); new `puf_rsp_error` (if 08 answers a PUF_EVAL with an error, the PUF gets it and 07 goes to HALT). Verification: stub PASS, 4,111 transactions and 514,492 checks; with the real 08 control 581,476 checks; non-unit phases 790,110 checks; post-synthesis same as RTL; 7 of 7 planted bugs caught. DC: 160 flip-flops, 2,292.48 µm², setup +0.43 ns, hold +0.01 ns."
    },
    {
      "zh": "11/15：新增報告頁 `reports/cim_if/README.md`；區塊單獨 APR 的檔案拿掉（晶片改用 digital top）。",
      "en": "11/15: report page `reports/cim_if/README.md` added; the block-level APR files are removed (the chip uses a digital top)."
    },
    {
      "zh": "11/17：合成版 `cim_if` 搬進 `AL_1388_final_project`（舊的私人 library `AL_cim_if` 刪掉），top schematic 的 u_ci 指向這裡（`reports/cadence_libs/README.md`）。",
      "en": "11/17: the synthesized `cim_if` moved into `AL_1388_final_project` (the old private library `AL_cim_if` is deleted), and u_ci in the top schematic points there (`reports/cadence_libs/README.md`)."
    },
    {
      "zh": "11/18：v4 controller 的註冊模式不用改 07。理由：註冊模式下 `key_valid` 一直是 0，所以 PUF 埠每次 RD_PUF 都收；`ci_idle` = `idle_free & key_valid` 一直是 0，controller 不會用 CI 埠；只有 PUF_EVAL 到 08，PF_LOCK 不會被設。PUF + ASCON 那邊的改法：`reports/puf_ascon_top/README.md`。",
      "en": "11/18: no change to 07 for the v4 enrollment mode. In enrollment `key_valid` stays 0, so the PUF port takes every RD_PUF; `ci_idle` = `idle_free & key_valid` stays 0, so the controller never uses the CI port; only PUF_EVAL reaches 08, so PF_LOCK is never set. The PUF + ASCON side: `reports/puf_ascon_top/README.md`."
    }
  ],
  "name": {
    "zh": "07 CIM Interface (synthesized)",
    "en": "07 CIM Interface (synthesized)"
  },
  "short": {
    "zh": "07 CI",
    "en": "07 CI"
  },
  "oneLine": {
    "zh": "記憶體交易的櫃檯：09、10、12 的所有讀、寫、運算都由它一次收一筆、交給 08，再把結果交回給 CCU、13 後處理或 PUF。DATA_REG 128 bit，16-bit 的字用低 16 位。",
    "en": "The front desk for memory transactions: every read, write and compute on 09, 10 and 12 is taken by 07 one at a time, handed to 08, and its result handed back to the CCU, 13 (post-processing) or the PUF. DATA_REG is 128 bits; 16-bit words use the low 16."
  },
  "tasks": [
    {
      "zh": "11/11 改版（RTL）：weight 入口 `host_w_data` → `asc_w_data`（ASCON）；加 PUF 命令來源（`puf_req_valid`／`puf_req_row`／`puf_req_ready`、`puf_rsp_valid`／`puf_rsp_data`／`puf_rsp_ready`，`key_valid` 當 boot 切換）；新命令 PUF_EVAL（WS、op 11）：PUF 來的轉成 m_op = 11 給 08，03 送 op 11 一律本地拒絕，`key_valid` = 1 之後 PUF 的請求也拒絕；讀回的 16 bit 交給 PUF；加 `zeroize` 輸入，WS WRITE 的資料 = `zeroize ? 0 : asc_w_data`。testbench 加開機 PUF 流程、上鎖和 ZEROIZE 測試，再跑一次 RTL → 合成 → 合成後模擬 → schematic。",
      "en": "11/11 update (RTL): weight input `host_w_data` → `asc_w_data` (ASCON); add the PUF as a command source (`puf_req_valid` / `puf_req_row` / `puf_req_ready`, `puf_rsp_valid` / `puf_rsp_data` / `puf_rsp_ready`, with `key_valid` as the boot switch); new command PUF_EVAL (WS, op 11): a PUF request becomes m_op = 11 for 08, op 11 from 03 is always rejected locally, and PUF requests are rejected once `key_valid` = 1; the 16 read bits go to the PUF; add a `zeroize` input so the WS WRITE data is `zeroize ? 0 : asc_w_data`. Add the power-up PUF flow, the lock and ZEROIZE to the testbench, then rerun RTL → synthesis → post-synthesis simulation → schematic.",
      "done": true
    },
    {
      "zh": "暫存器：`CMD_REG[8:0]`（TARGET2、OP2、ADDR5）、`DATA_REG[127:0]`、`LO_REG[15:0]`、`STATE_REG[2:0]`、`ERROR_REG`、`LOW_PENDING`、`RAW_VALID_REG`、`SRC_REG`（共 160 bit）。",
      "en": "Registers: `CMD_REG[8:0]` (TARGET2, OP2, ADDR5), `DATA_REG[127:0]`, `LO_REG[15:0]`, `STATE_REG[2:0]`, `ERROR_REG`, `LOW_PENDING`, `RAW_VALID_REG`, `SRC_REG` (160 bits).",
      "done": true
    },
    {
      "zh": "FSM：IDLE → ISSUE → WAIT → RESP → IDLE，錯誤 ack 或作廢 → HALT（只有 RST_N 能離開）。",
      "en": "FSM: IDLE → ISSUE → WAIT → RESP → IDLE; error ack or invalidation → HALT (only RST_N leaves).",
      "done": true
    },
    {
      "zh": "照下面的握手式子；只在相關的接受事件 capture；WAIT 不重發命令、RESP 不重新 capture。",
      "en": "Use the handshake equations below; capture only on the relevant accepted event; WAIT never reissues and RESP never recaptures.",
      "done": true
    },
    {
      "zh": "**不要**把 `invalidate_job` 放進 `ci_rsp_valid` 的組合式（它是由那個回應產生的，會形成迴圈）；作廢在錯誤被接受之後同步進 HALT。",
      "en": "**Do not** put `invalidate_job` into the combinational `ci_rsp_valid` (it is generated from that response—a loop); invalidation enters HALT synchronously after the error is accepted.",
      "done": true
    },
    {
      "zh": "低／高半字：任何新請求清 RAW_VALID_REG；低半字讀取成功 → LO_REG、LOW_PENDING；高半字讀取成功 → DATA_REG、RAW_VALID_REG；沒有低半字的高半字讀取在本地拒絕。；高半字僅用 DATA_REG[15:0]，其他位元清0。",
      "en": "Low/high halves: any new request clears RAW_VALID_REG; successful low read → LO_REG, LOW_PENDING; successful high read → zero-extended DATA_REG[15:0], RAW_VALID_REG; a high read without a low is rejected locally.",
      "done": true
    },
    {
      "zh": "先用行為模型的週邊 stub 測：六種合法 target/op、非法組合、一次一筆、A 之後欄位穩定、B/C/D 前的 backpressure、不重複命令/MAC、低／高順序、raw 在後處理期間保持、reset/test/HALT。",
      "en": "Test with a behavioural periphery stub first: six legal target/op combinations, illegal ones, one outstanding, fields stable after A, backpressure before B/C/D, no duplicate command/MAC, low/high order, raw held through post, reset/test/HALT.",
      "done": true
    },
    {
      "zh": "10/26：檢查128-bit資料與 group/q metadata、沒有bit p迴圈，NAND極性和修正只做一次。",
      "en": "10/26: verify128-bit data with group/q metadata, no bit-p loop, NAND polarity and exactly one correction.",
      "done": true
    },
    {
      "zh": "和其他數位區塊一起在 digital top 做 APR、corner、DRC／LVS。",
      "en": "APR, corners and DRC/LVS together with the other digital blocks in the digital top.",
      "done": false
    }
  ],
  "deliver": [
    {
      "zh": "`rtl/cim_if.v`（第二版）；testbench `tb/cim_if/tb_cim_if.v`（扮演 controller 和 PUF，四個握手隨機卡）、週邊行為模型 `tb/cim_if/periph_stub.v`、接真的 08 控制（`periph_ctrl.v`）的 `tb/cim_if/periph_real.v`；限制檔 `constraints/cim_if.sdc`；合成 `scripts/cim_if/`。報告頁 `reports/cim_if/README.md`。",
      "en": "`rtl/cim_if.v` (version 2); testbench `tb/cim_if/tb_cim_if.v` (plays the controller and the PUF, random stalls on all four handshakes), periphery model `tb/cim_if/periph_stub.v`, and `tb/cim_if/periph_real.v` for the real 08 control (`periph_ctrl.v`); constraints `constraints/cim_if.sdc`; synthesis `scripts/cim_if/`. Report page: `reports/cim_if/README.md`."
    }
  ],
  "questions": [
    {
      "zh": "controller 送來的輸入（例如 `ccu_sub`、`ccu_first`）目前假設在週期的 30% 才到；在 digital top 裡這些會變成真正的路徑。controller 時序確定後重跑（Jiawei）。",
      "en": "Controller inputs (for example `ccu_sub`, `ccu_first`) are still assumed to arrive at 30% of the period; in the digital top these become real paths. Re-run once the controller timing is known (Jiawei)."
    },
    {
      "zh": "（11/11 定案，待 Alex 確認接口）ASCON 解出的 weight 經 07 寫進權重 SRAM：07 的 weight 入口改成 `asc_w_data`（16 bit），03 看 `asc_w_valid` 發 WS WRITE，07 收下時 `asc_w_accept`；`host_w_data` 不再直接進 07。",
      "en": "(Settled 11/11; interface to confirm with Alex) ASCON’s decrypted weights reach the weight SRAM through 07: 07’s weight input becomes `asc_w_data` (16 bits), 03 sends a WS WRITE on `asc_w_valid`, and 07 pulses `asc_w_accept` when it takes the word; `host_w_data` no longer goes straight to 07."
    }
  ],
  "tables": [
    {
      "title": {
        "zh": "驗證（2026-11-13，第二版）",
        "en": "Verification (2026-11-13, version 2)"
      },
      "head": [
        {
          "zh": "測試",
          "en": "Test"
        },
        {
          "zh": "規模",
          "en": "Size"
        },
        {
          "zh": "結果",
          "en": "Result"
        }
      ],
      "rows": [
        [
          {
            "zh": "stub：週邊模型、四個握手隨機卡（T1–T10）",
            "en": "Stub: periphery model, random stalls on all four handshakes (T1–T10)"
          },
          {
            "zh": "4,111 筆、514,492 次檢查",
            "en": "4,111 transactions, 514,492 checks"
          },
          {
            "zh": "0 錯",
            "en": "0 errors"
          }
        ],
        [
          {
            "zh": "真的 08 控制（`periph_ctrl.v`，11/12 版）",
            "en": "Real 08 control (`periph_ctrl.v`, 11/12 version)"
          },
          {
            "zh": "4,110 筆、581,476 次檢查",
            "en": "4,110 transactions, 581,476 checks"
          },
          {
            "zh": "0 錯",
            "en": "0 errors"
          }
        ],
        [
          {
            "zh": "同上，非 1 拍的 phase（SLOW）",
            "en": "Same, non-unit phase lengths (SLOW)"
          },
          {
            "zh": "790,110 次檢查",
            "en": "790,110 checks"
          },
          {
            "zh": "0 錯",
            "en": "0 errors"
          }
        ],
        [
          {
            "zh": "合成後 netlist",
            "en": "Post-synthesis netlist"
          },
          {
            "zh": "4,111 筆、514,492 次檢查（和 RTL 一樣）",
            "en": "4,111 transactions, 514,492 checks (same as RTL)"
          },
          {
            "zh": "0 錯",
            "en": "0 errors"
          }
        ],
        [
          {
            "zh": "故意放錯 7 個（zeroize 沒作用、key_valid 後還收 PUF、開機時收 controller、PUF 回覆給 controller、PUF 讀值沒存、op 11 變合法、PUF 命令送成 op 00）",
            "en": "7 planted bugs (zeroize ignored, PUF accepted after key_valid, controller accepted at power-up, PUF reply sent to the controller, PUF read value not stored, op 11 made legal, PUF command sent as op 00)"
          },
          "—",
          {
            "zh": "7 個全抓到",
            "en": "all 7 caught"
          }
        ]
      ],
      "note": {
        "zh": "EECG ModelSim：RTL、真的 08 控制、SLOW、合成後；故意放錯在雲端 Icarus 跑。periph_ctrl 沒有錯誤注入，所以真的 08 控制那兩列少 1 筆注入錯誤的交易。",
        "en": "EECG ModelSim: RTL, real 08 control, SLOW and post-synthesis; the planted bugs ran on Icarus. periph_ctrl has no error injection, so the injected-error transaction is skipped in the two real-08 rows."
      }
    },
    {
      "title": {
        "zh": "合成（2026-11-13，DC，WC，5 ns）",
        "en": "Synthesis (2026-11-13, DC, WC, 5 ns)"
      },
      "head": [
        {
          "zh": "項目",
          "en": "Item"
        },
        {
          "zh": "結果",
          "en": "Result"
        }
      ],
      "rows": [
        [
          {
            "zh": "正反器",
            "en": "Flip-flops"
          },
          {
            "zh": "160（第一版 159）",
            "en": "160 (version 1: 159)"
          }
        ],
        [
          {
            "zh": "面積",
            "en": "Area"
          },
          {
            "zh": "2,292.48 µm²（第一版 2,225.16，+3.0%）",
            "en": "2,292.48 µm² (version 1: 2,225.16, +3.0%)"
          }
        ],
        [
          {
            "zh": "Setup slack",
            "en": "Setup slack"
          },
          "+0.43 ns"
        ],
        [
          {
            "zh": "Hold slack",
            "en": "Hold slack"
          },
          "+0.01 ns"
        ],
        [
          {
            "zh": "違規",
            "en": "Violations"
          },
          {
            "zh": "沒有",
            "en": "None"
          }
        ]
      ],
      "note": {
        "zh": "晶片用 digital top，07 和其他數位區塊一起合成和 APR；這裡是區塊單獨合成的檢查。",
        "en": "The chip uses one digital top, so 07 is synthesized and placed with the other digital blocks; this is the stand-alone synthesis check."
      }
    },
    {
      "title": {
        "zh": "給組員：APR／signoff 遇到的問題（11/09 區塊單獨 APR 時遇到，digital top 也適用）",
        "en": "For the team: problems met in APR / signoff (from the 11/09 block-level runs; they apply to the digital top too)"
      },
      "head": [
        {
          "zh": "項目",
          "en": "Item"
        },
        {
          "zh": "遇到的問題",
          "en": "Problem"
        },
        {
          "zh": "怎麼處理",
          "en": "What to do"
        }
      ],
      "rows": [
        [
          {
            "zh": "接腳間距",
            "en": "Pin spacing"
          },
          {
            "zh": "接腳間距會被進位到走線格（M2／M3 是 0.2 µm）：0.5 µm 變 0.6 µm，放不下的接腳被跳過，後面幾邊的 editPin 也沒做，flow 卻不報錯，到 route 才停（NRDB-631）。",
            "en": "Pin spacing is rounded up to the routing grid (0.2 µm on M2/M3): 0.5 µm became 0.6 µm, pins that did not fit were skipped, the other sides were not placed, and the flow gave no error until routing stopped (NRDB-631)."
          },
          {
            "zh": "間距用整數個 track；放完檢查有沒有沒放的 port，有就停（`scripts/cim_if/pin_placement.tcl`）。",
            "en": "Use a whole number of tracks; after placing, check for unplaced ports and stop if any (`scripts/cim_if/pin_placement.tcl`)."
          }
        ],
        [
          {
            "zh": "buffer 被刪",
            "en": "Deleted buffer"
          },
          {
            "zh": "place 的 `deleteBufferTree` 把 `ci_req_ready` 和 `ci_idle` 之間的 buffer 刪掉，兩個 output port 變成同一條線。",
            "en": "The place step's `deleteBufferTree` removed the buffer between `ci_req_ready` and `ci_idle`, so the two output ports shared one net."
          },
          {
            "zh": "對那顆 buffer 設 dontTouch。",
            "en": "Set dontTouch on that buffer."
          }
        ],
        [
          {
            "zh": "最高繞線層",
            "en": "Top routing layer"
          },
          {
            "zh": "課程 flow 允許繞線到第 10 層；07 用到 M8／M9，Calibre DRC 在 VIA8／M9 有 15 個錯，Innovus 自己檢查卻是 0。",
            "en": "The course flow allows routing up to layer 10; block 07 used M8/M9 and Calibre DRC found 15 errors on VIA8/M9, while Innovus's own checks were 0."
          },
          {
            "zh": "`apr/setup.tcl` 設 `set vars(max_route_layer) 7`，M8／M9 留給晶片上層。改完確認 `LOG/route.log` 的 routeTopRoutingLayer 真的是 7。",
            "en": "Set `set vars(max_route_layer) 7` in `apr/setup.tcl` and leave M8/M9 for the chip top level. Check that routeTopRoutingLayer in `LOG/route.log` really is 7."
          }
        ],
        [
          {
            "zh": "名字大小寫",
            "en": "Name case"
          },
          {
            "zh": "Calibre LVS 預設不分大小寫：`RAW_VALID` 和 `raw_valid` 被當成同一條線，LVS 差一條 net；錯誤一直指在同一個名字，改繞線、換 cell 都沒用。",
            "en": "Calibre LVS ignores case by default: `RAW_VALID` and `raw_valid` were taken as one net and LVS was off by one net; the error always pointed at the same name, and changing the routing or the cell did not help."
          },
          {
            "zh": "**名字不要只差大小寫**（reg、wire、port 都一樣）。",
            "en": "**Never use names that differ only in case** (regs, wires and ports alike)."
          }
        ],
        [
          {
            "zh": "ECO 目標",
            "en": "ECO targets"
          },
          {
            "zh": "optDesign 看到的時序比 signoff（timeDesign -signoff）樂觀約 50 ps：setup 目標 5、20 ps 它都不修，signoff 還是 −1 ps。",
            "en": "optDesign sees timing about 50 ps more optimistic than signoff (timeDesign -signoff): with setup targets of 5 and 20 ps it fixed nothing and signoff stayed at −1 ps."
          },
          {
            "zh": "ECO 的 setup 目標設 80 ps、hold 5 ps（`scripts/apr/eco.tcl`）。hold 餘裕很貴（介面路徑都在 0 附近），不要設大：20 ps 讓 cell 多 14%。",
            "en": "Use a setup target of 80 ps and a hold target of 5 ps in the ECO (`scripts/apr/eco.tcl`). Hold margin is expensive (interface paths sit near 0), so keep it small: 20 ps added 14% cell area."
          }
        ]
      ]
    }
  ],
  "code": "// cim_if.v version 2 (2026-11-13): RTL and post-synthesis simulation PASS; DC 5 ns, no violations. Full file with header: rtl/cim_if.v\n`default_nettype none   // a typo in a net name becomes a compile error\n\nmodule cim_if (\n    input  wire         CLK,\n    input  wire         RST_N,          // synchronous, active-low (team spec)\n    input  wire         TEST_SCAN,      // 1 = test mode: hold all registers\n    input  wire         job_init,       // new job: clear RAW_VALID_REG, LOW_PENDING\n    input  wire         invalidate_job, // controller fault: go to HALT\n    // controller\n    input  wire         ci_req_valid,\n    input  wire [1:0]   ci_target,      // 00 WS / 01 DAMEM / 10 DOMEM\n    input  wire [1:0]   ci_op,          // 00 READ / 01 WRITE / 10 COMPUTE\n    output wire         ci_req_ready,\n    output wire         ci_idle,\n    output wire         ci_rsp_valid,\n    output wire         ci_rsp_error,\n    input  wire         ci_rsp_ready,\n    // AGU addresses and data sources (sampled only at A)\n    input  wire [4:0]   ws_addr,\n    input  wire [3:0]   da_row,\n    input  wire [3:0]   dm_addr,        // {slot[2:0], half}\n    input  wire         g,              // COMPUTE group: m_addr = {4'b0000, g}\n    input  wire [15:0]  asc_w_data,     // ASCON plaintext word for a WS WRITE\n    input  wire         zeroize,        // 1 = a WS WRITE stores 0 (controller ZEROIZE)\n    input  wire [15:0]  fmt_row_data,\n    input  wire [31:0]  ccu_acc,\n    // PUF (power-up only)\n    input  wire         key_valid,      // 0 = power-up: 07 serves the PUF\n    input  wire         puf_req_valid,\n    input  wire [4:0]   puf_req_row,\n    output wire         puf_req_ready,\n    output wire         puf_rsp_valid,\n    output wire         puf_rsp_error,\n    output wire [15:0]  puf_rsp_data,   // the row's 16 bits from this evaluation\n    input  wire         puf_rsp_ready,\n    // CCU / post-processing\n    output wire [127:0] ci_prod_data,   // 16 raw NAND bytes, held until accepted\n    output wire         ci_prod_valid,\n    output wire [31:0]  raw_data,       // {high half, low half} of a DOMEM read\n    output wire         raw_valid,\n    // memory periphery (block 08)\n    output wire         m_req_valid,\n    input  wire         m_req_ready,\n    input  wire         m_idle,\n    output wire [1:0]   m_target,\n    output wire [1:0]   m_op,\n    output wire [4:0]   m_addr,         // held for the whole transaction (grp_sel = m_addr[0])\n    output wire [15:0]  m_wdata,\n    input  wire         m_rsp_valid,\n    input  wire         m_rsp_error,\n    input  wire         m_quiescent,\n    input  wire [127:0] m_rdata,\n    output wire         m_rsp_ready\n);\n\n    localparam [2:0] IDLE = 3'd0, ISSUE = 3'd1, WAIT = 3'd2, RESP = 3'd3, HALT = 3'd4;\n    localparam [1:0] T_WS = 2'b00, T_DA = 2'b01, T_DM = 2'b10;\n    localparam [1:0] OP_RD = 2'b00, OP_WR = 2'b01, OP_CMP = 2'b10, OP_PF = 2'b11;\n\n    reg [2:0]   STATE_REG;\n    reg [8:0]   CMD_REG;        // {target[1:0], op[1:0], addr[4:0]}\n    reg [127:0] DATA_REG;\n    reg [15:0]  LO_REG;\n    reg         ERROR_REG;\n    reg         LOW_PENDING;    // a good DOMEM low-half read was the last command\n    reg         RAW_VALID_REG;  // raw_data holds a complete 32-bit result (not \"RAW_VALID\": Calibre LVS ignores case, so it would be the same name as port raw_valid)\n    reg         SRC_REG;        // 1 = the transaction in flight came from the PUF\n\n    wire run = RST_N & ~TEST_SCAN;\n\n    // ------------------------------------------------------------------\n    // 1. Handshake events\n    // ------------------------------------------------------------------\n    wire ci_req_fire  = ci_req_valid  & ci_req_ready;   // A (controller)\n    wire puf_req_fire = puf_req_valid & puf_req_ready;  // A (PUF)\n    wire m_req_fire   = m_req_valid   & m_req_ready;    // B\n    wire m_rsp_fire   = m_rsp_valid   & m_rsp_ready;    // C\n    wire ci_rsp_fire  = ci_rsp_valid  & ci_rsp_ready;   // D (controller)\n    wire puf_rsp_fire = puf_rsp_valid & puf_rsp_ready;  // D (PUF)\n    wire rsp_fire     = SRC_REG ? puf_rsp_fire : ci_rsp_fire;\n\n    // ------------------------------------------------------------------\n    // 2. Decode of the incoming controller command (used only at A)\n    //    op 11 (PUF_EVAL) is not in the legal list: only the PUF port can\n    //    start it, so the controller can never wipe a weight row.\n    // ------------------------------------------------------------------\n    wire in_ws    = (ci_target == T_WS);\n    wire in_da    = (ci_target == T_DA);\n    wire in_dm    = (ci_target == T_DM);\n    wire in_legal = (in_ws & ((ci_op == OP_RD) | (ci_op == OP_WR)))  |\n                    (in_da & ((ci_op == OP_WR) | (ci_op == OP_CMP))) |\n                    (in_dm & ((ci_op == OP_RD) | (ci_op == OP_WR)));\n    wire in_hi_read = in_dm & (ci_op == OP_RD) & dm_addr[0];\n    wire in_reject  = ~in_legal | (in_hi_read & ~LOW_PENDING);\n\n    wire [4:0]  in_addr  = in_ws ? ws_addr :\n                           in_dm ? {1'b0, dm_addr} :\n                           (ci_op == OP_CMP) ? {4'b0000, g} : {1'b0, da_row};\n    wire [15:0] in_wdata = in_ws ? (zeroize ? 16'd0 : asc_w_data) :\n                           in_da ? fmt_row_data :\n                           (dm_addr[0] ? ccu_acc[31:16] : ccu_acc[15:0]);\n\n    // ------------------------------------------------------------------\n    // 3. Decode of the held command\n    // ------------------------------------------------------------------\n    wire [1:0] cmd_target  = CMD_REG[8:7];\n    wire [1:0] cmd_op      = CMD_REG[6:5];\n    wire       cmd_half    = CMD_REG[0];\n    wire       cmd_compute = (cmd_target == T_DA) & (cmd_op == OP_CMP);\n    wire       cmd_read    = (cmd_op == OP_RD);\n    wire       cmd_dm_read = (cmd_target == T_DM) & cmd_read;\n    wire       cmd_puf     = (cmd_op == OP_PF);\n\n    // ------------------------------------------------------------------\n    // 4. Outputs (all from registers, plus m_idle / m_quiescent / key_valid)\n    // ------------------------------------------------------------------\n    wire idle_free = run & (STATE_REG == IDLE) & m_idle;\n\n    assign ci_idle       = idle_free & key_valid;       // 07 belongs to the PUF until key_valid\n    assign ci_req_ready  = ci_idle;\n    assign puf_req_ready = idle_free & ~key_valid;\n    assign m_req_valid   = run & (STATE_REG == ISSUE);\n    assign m_rsp_ready   = run & (STATE_REG == WAIT) & m_quiescent;\n\n    assign ci_rsp_valid  = run & (STATE_REG == RESP) & ~SRC_REG;   // never masked by invalidate_job\n    assign ci_rsp_error  = ci_rsp_valid & ERROR_REG;\n    assign ci_prod_valid = ci_rsp_valid & ~ERROR_REG & cmd_compute;\n    assign ci_prod_data  = ci_prod_valid ? DATA_REG : 128'd0;\n    assign raw_valid     = run & RAW_VALID_REG & (STATE_REG != HALT);\n    assign raw_data      = raw_valid ? {DATA_REG[15:0], LO_REG} : 32'd0;\n\n    assign puf_rsp_valid = run & (STATE_REG == RESP) & SRC_REG;\n    assign puf_rsp_error = puf_rsp_valid & ERROR_REG;\n    assign puf_rsp_data  = (puf_rsp_valid & ~ERROR_REG) ? DATA_REG[15:0] : 16'd0;\n\n    assign m_target = cmd_target;\n    assign m_op     = cmd_op;\n    assign m_addr   = CMD_REG[4:0];\n    assign m_wdata  = DATA_REG[15:0];\n\n    // ------------------------------------------------------------------\n    // 5. State and data registers\n    //    Each register changes only on its own accepted event (A or C),\n    //    so WAIT never re-sends the command and RESP never re-captures.\n    // ------------------------------------------------------------------\n    // synopsys sync_set_reset \"RST_N\"\n    always @(posedge CLK) begin\n        if (!RST_N) begin\n            STATE_REG     <= IDLE;\n            CMD_REG       <= 9'd0;\n            DATA_REG      <= 128'd0;\n            LO_REG        <= 16'd0;\n            ERROR_REG     <= 1'b0;\n            LOW_PENDING   <= 1'b0;\n            RAW_VALID_REG <= 1'b0;\n            SRC_REG       <= 1'b0;\n        end else if (!TEST_SCAN) begin\n            if (invalidate_job) begin\n                STATE_REG     <= HALT;\n                LOW_PENDING   <= 1'b0;\n                RAW_VALID_REG <= 1'b0;\n            end else begin\n                case (STATE_REG)\n                    IDLE: begin\n                        if (ci_req_fire) begin                       // A (controller)\n                            CMD_REG       <= {ci_target, ci_op, in_addr};\n                            DATA_REG      <= (ci_op == OP_WR) ? {112'd0, in_wdata} : 128'd0;\n                            SRC_REG       <= 1'b0;\n                            RAW_VALID_REG <= 1'b0;                   // any new request\n                            if (!in_hi_read) LOW_PENDING <= 1'b0;    // low and high must be back to back\n                            ERROR_REG     <= in_reject;\n                            STATE_REG     <= in_reject ? RESP : ISSUE;\n                        end else if (puf_req_fire) begin             // A (PUF)\n                            CMD_REG       <= {T_WS, OP_PF, puf_req_row};\n                            DATA_REG      <= 128'd0;\n                            SRC_REG       <= 1'b1;\n                            RAW_VALID_REG <= 1'b0;\n                            LOW_PENDING   <= 1'b0;\n                            ERROR_REG     <= 1'b0;\n                            STATE_REG     <= ISSUE;\n                        end else if (job_init) begin\n                            ERROR_REG     <= 1'b0;\n                            LOW_PENDING   <= 1'b0;\n                            RAW_VALID_REG <= 1'b0;\n                        end\n                    end\n                    ISSUE: begin\n                        if (m_req_fire) STATE_REG <= WAIT;           // B\n                    end\n                    WAIT: begin\n                        if (m_rsp_fire) begin                        // C\n                            STATE_REG <= RESP;\n                            ERROR_REG <= m_rsp_error;\n                            if (m_rsp_error) begin\n                                LOW_PENDING <= 1'b0;\n                            end else if (cmd_compute) begin\n                                DATA_REG <= m_rdata;                 // all 128 bits\n                            end else if (cmd_dm_read & ~cmd_half) begin\n                                LO_REG      <= m_rdata[15:0];\n                                LOW_PENDING <= 1'b1;\n                            end else if (cmd_dm_read & cmd_half) begin\n                                DATA_REG      <= {112'd0, m_rdata[15:0]};\n                                RAW_VALID_REG <= 1'b1;\n                                LOW_PENDING   <= 1'b0;\n                            end else if (cmd_read | cmd_puf) begin   // WS READ, PUF_EVAL\n                                DATA_REG <= {112'd0, m_rdata[15:0]};\n                            end\n                            // WRITE: DATA_REG keeps the write data\n                        end\n                    end\n                    RESP: begin\n                        if (rsp_fire)                                // D\n                            STATE_REG <= ERROR_REG ? HALT : IDLE;\n                    end\n                    HALT: begin\n                        STATE_REG <= HALT;                           // only RST_N leaves\n                    end\n                    default: begin\n                        STATE_REG <= HALT;\n                    end\n                endcase\n            end\n        end\n    end\n\nendmodule\n\n`default_nettype wire\n",
  "about": [
    {
      "zh": "160 個儲存位元 = CMD 9 + DATA 128 + LO 16 + STATE 3 + ERROR、LOW_PENDING、RAW_VALID_REG + SRC_REG（第二版；第一版 159）。",
      "en": "160 stored bits = CMD 9 + DATA 128 + LO 16 + STATE 3 + ERROR, LOW_PENDING, RAW_VALID_REG + SRC_REG (version 2; 159 in version 1)."
    },
    {
      "zh": "COMPUTE capture128；其他讀取 zero extend16→128；m_wdata=DATA_REG[15:0]。",
      "en": "Capture all128 bits for COMPUTE; zero-extend ordinary16-bit reads; m_wdata=DATA_REG[15:0]."
    },
    {
      "zh": "raw={DATA_REG[15:0],LO_REG}；post期間不能新發命令。",
      "en": "Raw result={DATA_REG[15:0],LO_REG}; no new CI command during post. Product data/valid and group metadata stay held through stalls."
    },
    {
      "zh": "RET_HOLD128（08）和 DATA_REG（07）是前後兩級 128-bit 暫存器：前者在陣列運算視窗內抓結果，後者保持到 CCU 收下，也讓 CCU 加法樹的輸入從自己 block 的正反器出來。兩個都留。",
      "en": "RET_HOLD128 (block 08) and DATA_REG (block 07) are two 128-bit registers in a row: the first captures the result inside the array's compute window, the second holds it until the CCU takes it and gives the CCU adder tree a local flip-flop as its source. Both stay."
    }
  ],
  "signals": [
    {
      "name": "puf_req_ready / puf_rsp_valid / puf_rsp_data",
      "w": "1 / 1 / 16",
      "from": "cim-interface",
      "to": "puf",
      "zh": "11/11：開機時 PUF 的請求和回覆；回覆是那一列這次評估的 16 bit。",
      "en": "11/11: the PUF’s request and reply at power-up; the reply is that row’s 16 bits from this evaluation."
    },
    {
      "name": "ci_req_ready / ci_idle",
      "w": "1 / 1",
      "from": "cim-interface",
      "to": "controller",
      "zh": "可以收新請求／沒有未完成的交易且週邊閒置。",
      "en": "Can capture a new request / nothing outstanding and periphery idle."
    },
    {
      "name": "ci_rsp_valid / ci_rsp_error",
      "w": "1 / 1",
      "from": "cim-interface",
      "to": "controller",
      "zh": "保持住的實體完成狀態，或本地拒絕的命令。",
      "en": "Held physically completed status, or a locally rejected command."
    },
    {
      "name": "ci_prod_data / ci_prod_valid",
      "w": "128 / 1",
      "from": "cim-interface",
      "to": "ccu",
      "zh": "16 個 NAND byte（反相 Group MUX 輸出），保持至 CCU 接受。",
      "en": "Sixteen NAND bytes (inverting Group MUX output), held until CCU acceptance."
    },
    {
      "name": "raw_data / raw_valid",
      "w": "32 / 1",
      "from": "cim-interface",
      "to": "postproc",
      "zh": "完整讀回 {DATA_REG[15:0],LO_REG}。",
      "en": "Complete readback {DATA_REG[15:0],LO_REG}."
    },
    {
      "name": "m_req_valid / m_target / m_op / m_addr / m_wdata",
      "w": "1 / 2 / 2 / 5 / 16",
      "from": "cim-interface",
      "to": "wl-driver",
      "zh": "ISSUE 時送出、整個交易保持的命令。",
      "en": "Command offered in ISSUE and held for the whole transaction."
    },
    {
      "name": "m_rsp_ready",
      "w": "1",
      "from": "cim-interface",
      "to": "wl-driver",
      "zh": "WAIT 且 quiescent 時接受週邊完成。",
      "en": "Accept periphery completion in WAIT when quiescent."
    }
  ],
  "params": {}
});
