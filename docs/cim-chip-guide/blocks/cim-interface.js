// 2026-11-09: RTL done; laid out with the CCU as one block (ccu_ci) and alone for comparison; DRC 0, LVS CORRECT.
CIM.block({
  "id": "cim-interface",
  "owner": [
    "ana"
  ],
  "ownerFrom": {
    "zh": "10/25 新增區塊；10/30 分配給 Jiawei；11/08 改由 Ana 負責（和 CCU 合成一塊）",
    "en": "New on 10/25; assigned to Jiawei on 10/30; Ana from 11/08 (one block with the CCU)"
  },
  "kind": "rtl",
  "stage": "verify",
  "updated": "2026-11-11",
  "ref": {
    "no": "07",
    "diagram": null,
    "src": "docs/architecture/07-cim-interface/",
    "status": {
      "zh": "11/11：RTL 完成並驗證（11/11 改版：weight 入口改接 ASCON、加 PUF 命令來源和 `zeroize`，RTL 待改）。07 單獨、和 CCU 合成一塊 `ccu_ci` 都做完整 layout（APR、三個 corner、ECO、APR 後模擬、Calibre DRC 0、LVS CORRECT），用同一套規則比較：合併版 die 面積少 29%、接腳少 56%，而且不需要時序例外（見比較表）。這個結果是 11/11 提案的根據：整顆晶片的數位部分（01–07、11、13、14、PUF、ASCON、08 的 periph_ctrl）合成一個 digital top，一起合成、一起 APR（Hans 的 README，待全組確認）。確定的話，每個數位區塊做到 RTL 驗證、合成、schematic，APR 統一在 digital top 做。",
      "en": "11/11: RTL done and verified (11/11 update: weight input from ASCON, PUF as a command source, `zeroize`; RTL to update). 07 alone and 07 merged with the CCU as one block, `ccu_ci`, both have a full layout (APR, three corners, ECO, post-APR simulation, Calibre DRC 0, LVS CORRECT), compared with the same rules: the merged block is 29% smaller in die area, has 56% fewer pins, and needs no timing exception (see the comparison table). This result is the basis of the 11/11 proposal: all digital logic on the chip (01–07, 11, 13, 14, PUF, ASCON and 08’s periph_ctrl) becomes one digital top, synthesized and placed and routed together (Hans’s README; team to confirm). If agreed, each digital block goes as far as verified RTL, synthesis and schematic, and APR is done once on the digital top."
    }
  },
  "changed": [
    {
      "zh": "10/26：恢復 raw256 → Group MUX128 → 16×8-bit CCU；其他新介面保留。",
      "en": "10/26: restore raw256 → Group MUX128 → 16×8-bit CCU; preserve compatible newer interfaces."
    },
    {
      "zh": "11/08（Ana）：接手 07，寫完 `rtl/cim_if.v`（159 bit）。網站沒寫清楚的三點這樣定：寫／讀 DOMEM 用存住的位址最低位分低半（0）和高半（1）；08 一側也是 fire = valid && ready，`m_rsp_ready` 再加 `m_quiescent`；`job_init` 在 IDLE 時清 RAW_VALID、LOW_PENDING、ERROR_REG，`invalidate_job` 任何狀態都進 HALT。和 CCU 合成同一塊（`rtl/ccu_ci.v`），`ci_prod_data`、`ccu_acc` 變成內部線。",
      "en": "11/08 (Ana): took over block 07 and wrote `rtl/cim_if.v` (159 bits). Three points the page left open: DOMEM writes and reads use bit 0 of the held address for the low (0) and high (1) half; the periphery side also uses fire = valid && ready, with `m_quiescent` added to `m_rsp_ready`; `job_init` clears RAW_VALID, LOW_PENDING and ERROR_REG in IDLE, and `invalidate_job` goes to HALT from any state. Synthesized as one block with the CCU (`rtl/ccu_ci.v`), so `ci_prod_data` and `ccu_acc` are internal nets."
    },
    {
      "zh": "11/09（Ana）：APR 和 signoff 完成。07 單獨和合併版 `ccu_ci` 都是 Calibre DRC 0、LVS CORRECT，比較表在下面。為了過 LVS，暫存器 `RAW_VALID` 改名 `RAW_VALID_REG`：Calibre LVS 預設不分大小寫，`RAW_VALID` 和輸出 `raw_valid` 被當成同一條線，LVS 就差一條 net。電路沒有改。合併版裡這條線叫 `u_ci_RAW_VALID`，不撞名，所以一開始就 CORRECT。",
      "en": "11/09 (Ana): APR and signoff done. Both 07 alone and the merged `ccu_ci` are Calibre DRC 0 and LVS CORRECT; the comparison table is below. To pass LVS, register `RAW_VALID` is renamed `RAW_VALID_REG`: Calibre LVS ignores case by default, so `RAW_VALID` and the output `raw_valid` were taken as one net and LVS was off by one net. The circuit is unchanged. In the merged block the net is `u_ci_RAW_VALID`, so there was no clash and it was CORRECT from the start."
    },
    {
      "zh": "11/11（Ana）：定位和規則寫清楚——07 是記憶體交易的櫃檯：三個記憶體陣列（09、10、12）的所有寫入、讀出和運算，都由 07 一次收一筆、交給 08 執行，再把結果交回 CCU、13 或 PUF；其他區塊都不能直接碰記憶體。介面要改（RTL 待改）：(1) weight 的入口改成 ASCON 解出的 16-bit 字 `asc_w_data`，拿掉 serial 直接進來的 `host_w_data`（沒有明文的寫入路，tag 檢查不能被繞過）；(2) 多一個命令來源 PUF（`puf_req`／`puf_rsp`），`boot = ~key_valid` 時給 PUF 用，之後回到 03；(3) 新命令 PUF_EVAL（target WS、op 11），只在開機、只從 PUF 來才接受；(4) 多一個輸入 `zeroize`（03 給）：ZEROIZE 時 WS WRITE 的資料變成 0，tag 不符就用它把 32 個 row 清掉，寫入位址照 AGU 的 `W_COUNT`。",
      "en": "11/11 (Ana): role and rule made explicit — 07 is the front desk for memory transactions: every write, read and compute on the three memory arrays (09, 10, 12) is taken by 07 one at a time, run by 08, and its result handed back to the CCU, 13 or the PUF; no other block touches the arrays. Interface changes (RTL to update): (1) the weight input becomes ASCON’s decrypted 16-bit word `asc_w_data`, and `host_w_data` straight from serial is removed (no plaintext write path, so the tag check cannot be bypassed); (2) a second command source, the PUF (`puf_req` / `puf_rsp`), used while `boot = ~key_valid`, then back to 03; (3) a new command PUF_EVAL (target WS, op 11), accepted only at power-up and only from the PUF; (4) a new input `zeroize` (from 03): during ZEROIZE the WS WRITE data becomes 0, which clears all 32 rows after a tag mismatch, with the write address from the AGU's `W_COUNT`."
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
      "done": false
    },
    {
      "zh": "暫存器：`CMD_REG[8:0]`（TARGET2、OP2、ADDR5）、`DATA_REG[127:0]`、`LO_REG[15:0]`、`STATE_REG[2:0]`、`ERROR_REG`、`LOW_PENDING`、`RAW_VALID_REG`（共 159 bit）。",
      "en": "Registers: `CMD_REG[8:0]` (TARGET2, OP2, ADDR5), `DATA_REG[127:0]`, `LO_REG[15:0]`, `STATE_REG[2:0]`, `ERROR_REG`, `LOW_PENDING`, `RAW_VALID_REG` (159 bits).",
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
      "zh": "和 CCU 一起做 APR、三個 corner、DRC／LVS、匯入 Virtuoso（`ccu_ci`）。",
      "en": "APR, three corners, DRC/LVS and Virtuoso import together with the CCU (`ccu_ci`).",
      "done": true
    }
  ],
  "deliver": [
    {
      "zh": "`rtl/cim_if.v`；testbench `tb/cim_if/tb_cim_if.v`（扮演 controller，四個握手隨機卡）、週邊行為模型 `tb/cim_if/periph_stub.v`、接 Hans `periph_ctrl.v` 的 `tb/cim_if/periph_real.v`；和 CCU 合併的 `rtl/ccu_ci.v`、`tb/ccu_ci/tb_ccu_ci.v`、`constraints/ccu_ci.sdc`、`scripts/ccu_ci/`。",
      "en": "`rtl/cim_if.v`; testbench `tb/cim_if/tb_cim_if.v` (plays the controller, random stalls on all four handshakes), periphery model `tb/cim_if/periph_stub.v`, and `tb/cim_if/periph_real.v` for Hans's `periph_ctrl.v`; merged with the CCU: `rtl/ccu_ci.v`, `tb/ccu_ci/tb_ccu_ci.v`, `constraints/ccu_ci.sdc`, `scripts/ccu_ci/`."
    },
    {
      "zh": "07 單獨的 layout（比較用）：`constraints/cim_if.sdc`、`scripts/cim_if/`；兩塊共用的 `scripts/apr/three_corners.tcl`（三個 corner 報告）、`scripts/apr/eco.tcl`（post-route ECO）；APR 後模擬的檔案清單 `tb/cim_if/sim_*.f`、`tb/ccu_ci/sim_*.f`。合併版 `ccu_ci`（88.2 × 87.6 µm）的接腳位置見 CCU 頁；如果改成 digital top（11/11 提案），APR 統一在 digital top 做，這兩份 layout 是比較用的。",
      "en": "Block 07 alone (for comparison): `constraints/cim_if.sdc`, `scripts/cim_if/`; shared by both: `scripts/apr/three_corners.tcl` (three-corner reports) and `scripts/apr/eco.tcl` (post-route ECO); post-APR simulation file lists `tb/cim_if/sim_*.f`, `tb/ccu_ci/sim_*.f`. Pin sides of the merged `ccu_ci` (88.2 × 87.6 µm) are on the CCU page; with a digital top (11/11 proposal), APR happens once on the digital top and these two layouts are for comparison."
    }
  ],
  "questions": [
    {
      "zh": "controller 送來的輸入（例如 `ccu_sub`、`ccu_first`）目前假設在週期的 30% 才到；合併後最差路徑從 `ccu_sub` 開始。controller 時序確定後重跑（Jiawei）。",
      "en": "Controller inputs (for example `ccu_sub`, `ccu_first`) are still assumed to arrive at 30% of the period; after the merge the worst path starts at `ccu_sub`. Re-run once the controller timing is known (Jiawei)."
    },
    {
      "zh": "（11/11 定案，待 Alex 確認接口）ASCON 解出的 weight 經 07 寫進權重 SRAM：07 的 weight 入口改成 `asc_w_data`（16 bit），03 看 `asc_w_valid` 發 WS WRITE，07 收下時 `asc_w_accept`；`host_w_data` 不再直接進 07。",
      "en": "(Settled 11/11; interface to confirm with Alex) ASCON’s decrypted weights reach the weight SRAM through 07: 07’s weight input becomes `asc_w_data` (16 bits), 03 sends a WS WRITE on `asc_w_valid`, and 07 pulses `asc_w_accept` when it takes the word; `host_w_data` no longer goes straight to 07."
    }
  ],
  "tables": [
    {
      "title": {
        "zh": "驗證（2026-11-09）",
        "en": "Verification (2026-11-09)"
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
            "zh": "單獨：週邊行為模型，四個握手隨機卡",
            "en": "Alone: periphery model, random stalls on all four handshakes"
          },
          {
            "zh": "3,485 筆交易",
            "en": "3,485 transactions"
          },
          {
            "zh": "0 錯",
            "en": "0 errors"
          }
        ],
        [
          {
            "zh": "故意放錯 3 種（DOMEM 高半、m_quiescent、位址沒保持）",
            "en": "3 injected bugs (DOMEM high half, m_quiescent, address not held)"
          },
          "—",
          {
            "zh": "3 種都抓到",
            "en": "all 3 caught"
          }
        ],
        [
          {
            "zh": "接 Hans 的 periph_ctrl.v（每步 1 拍；SLOW）",
            "en": "With Hans's periph_ctrl.v (1-clock phases; SLOW)"
          },
          {
            "zh": "3,483 筆交易",
            "en": "3,483 transactions"
          },
          {
            "zh": "0 錯",
            "en": "0 errors"
          }
        ],
        [
          {
            "zh": "和 CCU 合併（RTL）",
            "en": "Merged with the CCU (RTL)"
          },
          {
            "zh": "488 個 dot product",
            "en": "488 dot products"
          },
          {
            "zh": "0 錯",
            "en": "0 errors"
          }
        ],
        [
          {
            "zh": "和 CCU 合併（合成後 netlist）",
            "en": "Merged with the CCU (post-synthesis netlist)"
          },
          {
            "zh": "488 個 dot product",
            "en": "488 dot products"
          },
          {
            "zh": "0 錯",
            "en": "0 errors"
          }
        ],
        [
          {
            "zh": "07 單獨：APR + ECO 後 netlist",
            "en": "07 alone: netlist after APR + ECO"
          },
          {
            "zh": "3,485 筆交易",
            "en": "3,485 transactions"
          },
          {
            "zh": "0 錯",
            "en": "0 errors"
          }
        ],
        [
          {
            "zh": "ccu_ci：APR + ECO 後 netlist",
            "en": "ccu_ci: netlist after APR + ECO"
          },
          {
            "zh": "488 個 dot product",
            "en": "488 dot products"
          },
          {
            "zh": "0 錯",
            "en": "0 errors"
          }
        ]
      ],
      "note": {
        "zh": "periph_ctrl 沒有錯誤注入，所以少 2 筆注入錯誤的交易。dot product 包含極值 −522,240 和 518,160。APR 後模擬是零延遲（沒有 SDF）。",
        "en": "periph_ctrl has no error injection, so 2 injected-error transactions are skipped there. The dot products include the extremes −522,240 and 518,160. Post-APR simulation is zero-delay (no SDF)."
      }
    },
    {
      "title": {
        "zh": "合成：和 CCU 合成一塊（DC，WC，5 ns）",
        "en": "Synthesis: one block with the CCU (DC, WC, 5 ns)"
      },
      "head": [
        {
          "zh": "項目",
          "en": "Item"
        },
        {
          "zh": "CCU 單獨（10/29）",
          "en": "CCU alone (10/29)"
        },
        {
          "zh": "ccu_ci（07 + CCU）",
          "en": "ccu_ci (07 + CCU)"
        }
      ],
      "rows": [
        [
          {
            "zh": "面積",
            "en": "Area"
          },
          "3,122.64 µm²",
          "4,023.36 µm²"
        ],
        [
          {
            "zh": "正反器",
            "en": "Flip-flops"
          },
          "32",
          "191"
        ],
        [
          {
            "zh": "動態功耗",
            "en": "Dynamic power"
          },
          "248.7 µW",
          "218.0 µW"
        ],
        [
          {
            "zh": "漏電",
            "en": "Leakage"
          },
          "32.2 µW",
          "28.7 µW"
        ],
        [
          {
            "zh": "setup slack",
            "en": "Setup slack"
          },
          {
            "zh": "0.00 ns（起點 ci_prod_data）",
            "en": "0.00 ns (from ci_prod_data)"
          },
          {
            "zh": "+0.01 ns（起點 ccu_sub）",
            "en": "+0.01 ns (from ccu_sub)"
          }
        ],
        [
          {
            "zh": "hold slack",
            "en": "Hold slack"
          },
          "+0.01 ns",
          "+0.01 ns"
        ]
      ],
      "note": {
        "zh": "功耗是 DC 用預設翻轉率算的，只能互相比。合併後多了 07 本身的 159 個正反器（32 → 191）；ci_prod_data 不再是接腳，CCU 加法樹不用再扣 1.5 ns 的輸入假設，DC 改用較小的 cell，所以功耗反而較低。",
        "en": "Power uses DC default toggle rates, so compare only. The merge adds 07's own 159 flip-flops (32 → 191). ci_prod_data is no longer a port, so the CCU adder tree no longer pays the 1.5 ns input assumption and DC uses smaller cells, which is why power is lower anyway."
      }
    },
    {
      "title": {
        "zh": "APR：07 單獨 vs 和 CCU 合併（2026-11-09，ECO 後）—— digital top 的根據",
        "en": "APR: 07 alone vs merged with the CCU (2026-11-09, after ECO) — the case for a digital top"
      },
      "figs": [
        {
          "src": "img/ccu-ci-layout-regions.png",
          "clear": true,
          "caption": {
            "zh": "合併版 `ccu_ci` 的 layout（Innovus，APR + ECO 後，88.2 × 87.6 µm）。左邊 `m_*` 160 個接腳（M3）接 08；上面 64 個（M2）接 controller、AGU、Fmt、host 和 CCU 控制；下面 `raw_data[31:0]`、`raw_valid` 33 個（M2）往後處理；右邊 `CLK`、`RST_N`、`TEST_SCAN`。藍色是 07 的 cell、橘色是 CCU 的 cell（Innovus 依每顆 cell 的連線分類，16 × 16 格；07 2,428 µm²、CCU 1,986 µm²）：07 靠近自己的接腳，圍在左、上、下三邊，CCU 的加法樹在中間偏右。白色叉叉是上層金屬的低密度視窗，可以忽略。點圖看原尺寸。",
            "en": "Merged `ccu_ci` layout (Innovus, after APR + ECO, 88.2 × 87.6 µm). Left: `m_*`, 160 pins (M3) to block 08; top: 64 pins (M2) for the controller, AGU, Fmt, host and CCU control; bottom: `raw_data[31:0]`, `raw_valid`, 33 pins (M2) to post-processing; right: `CLK`, `RST_N`, `TEST_SCAN`. Blue = 07 cells, orange = CCU cells (Innovus sorts every cell by what it drives, 16 × 16 tiles; 07 2,428 µm², CCU 1,986 µm²): 07 sits near its own pins on the left, top and bottom, and the CCU adder tree is in the middle-right. The white crosses are low-density windows on the upper metals and can be ignored. Click for full size."
          }
        }
      ],
      "head": [
        {
          "zh": "項目",
          "en": "Item"
        },
        {
          "zh": "07 單獨",
          "en": "07 alone"
        },
        {
          "zh": "CCU 單獨",
          "en": "CCU alone"
        },
        {
          "zh": "分開合計",
          "en": "Separate, total"
        },
        {
          "zh": "合併 ccu_ci",
          "en": "Merged ccu_ci"
        },
        {
          "zh": "差",
          "en": "Change"
        }
      ],
      "rows": [
        [
          "die",
          "69.0 × 68.0 = 4,692 µm²",
          "79.0 × 78.6 = 6,209 µm²",
          "10,901 µm²",
          "88.2 × 87.6 = 7,726 µm²",
          "−29.1%"
        ],
        [
          "std cell",
          "2,520.0 µm²",
          "3,181.7 µm²",
          "5,701.7 µm²",
          "4,479.1 µm²",
          "−21.4%"
        ],
        [
          {
            "zh": "接腳",
            "en": "Pins"
          },
          "415",
          "170",
          "585",
          "260",
          "−55.6%"
        ],
        [
          {
            "zh": "總線長",
            "en": "Total wire length"
          },
          "22,206 µm",
          "14,716 µm",
          {
            "zh": "36,922 µm（兩塊之間的線沒算）",
            "en": "36,922 µm (wires between the two blocks not counted)"
          },
          "25,597 µm",
          {
            "zh": "至少 −30.7%",
            "en": "at least −30.7%"
          }
        ],
        [
          {
            "zh": "setup slack（SS）",
            "en": "Setup slack (SS)"
          },
          "+0.324 ns",
          "+0.006 ns",
          "+0.006 ns",
          "+0.134 ns",
          {
            "zh": "合併較好",
            "en": "merged is better"
          }
        ],
        [
          {
            "zh": "hold slack（FF）",
            "en": "Hold slack (FF)"
          },
          "+0.004 ns",
          "+0.018 ns",
          "+0.004 ns",
          "+0.000 ns",
          {
            "zh": "都 ≥ 0",
            "en": "all ≥ 0"
          }
        ],
        [
          {
            "zh": "時序例外",
            "en": "Timing exceptions"
          },
          {
            "zh": "1 條 false path",
            "en": "1 false path"
          },
          "—",
          "1",
          "0",
          "—"
        ],
        [
          {
            "zh": "功耗 SS／TT／FF",
            "en": "Power SS/TT/FF"
          },
          {
            "zh": "0.336／0.406／0.575 mW",
            "en": "0.336/0.406/0.575 mW"
          },
          {
            "zh": "0.379／0.441／0.659 mW",
            "en": "0.379/0.441/0.659 mW"
          },
          {
            "zh": "0.715／0.847／1.234 mW",
            "en": "0.715/0.847/1.234 mW"
          },
          {
            "zh": "0.636／0.760／1.092 mW",
            "en": "0.636/0.760/1.092 mW"
          },
          {
            "zh": "約 −11%",
            "en": "about −11%"
          }
        ],
        [
          {
            "zh": "ECO 加的 cell",
            "en": "Cells added by ECO"
          },
          "+142 µm² (+6.0%)",
          "+3 µm²",
          "+145 µm²",
          "+89 µm² (+2.0%)",
          "—"
        ],
        [
          "DRC / LVS",
          {
            "zh": "0／CORRECT",
            "en": "0 / CORRECT"
          },
          {
            "zh": "0／CORRECT",
            "en": "0 / CORRECT"
          },
          "—",
          {
            "zh": "0／CORRECT",
            "en": "0 / CORRECT"
          },
          "—"
        ]
      ],
      "note": {
        "zh": "三塊用同一套規則：使用率 0.70、aspect 1.0、margin 6 µm、最高繞線 M7、同一支 ECO 和報告腳本；corner 是 SS 0.9 V 125 °C、TT 1.0 V 25 °C、FF 1.1 V 0 °C。std cell 不含 filler；線長含電源線。功耗是 vectorless（預設翻轉率），只能看趨勢。分開時 07 要一條 false path（`RST_N`／`TEST_SCAN` → `ci_prod_*`）：一個週期要分給兩塊，這條路沒有時間；合併後它是內部路徑。這個比較是在問「區塊切開做，要付多少代價」：切開的那條邊界要多 325 個接腳、多一條 false path、多加 hold buffer。digital top 把所有數位區塊之間的邊界都拿掉，所以 11/11 提案整顆晶片的數位部分一起合成、APR；07 單獨和 `ccu_ci` 的 layout 都是這個實驗用的，不一定是上晶片的那一份。",
        "en": "All three use the same rules: utilization 0.70, aspect 1.0, 6 µm margin, routing up to M7, the same ECO and report scripts; corners SS 0.9 V 125 °C, TT 1.0 V 25 °C, FF 1.1 V 0 °C. Std cell area excludes fillers; wire length includes power wires. Power is vectorless (default toggle rates), so it shows only the trend. Separately, block 07 needs one false path (`RST_N`/`TEST_SCAN` → `ci_prod_*`): one clock period is split between two blocks and this path gets no time; in the merged block it is an internal path. This comparison asks what cutting blocks apart costs: that one boundary adds 325 pins, a false path and extra hold buffers. A digital top removes every boundary between digital blocks, which is why the 11/11 proposal synthesizes and places and routes all digital logic together; the layouts of 07 alone and of `ccu_ci` belong to this experiment and are not necessarily what goes on the chip."
      },
      "open": true
    },
    {
      "title": {
        "zh": "給組員：APR／signoff 遇到的問題",
        "en": "For the team: problems met in APR / signoff"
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
  "code": "// cim_if.v (2026-11-09): RTL, post-synthesis and post-APR simulation PASS; DRC 0, LVS CORRECT. Full file with header: rtl/cim_if.v\n`default_nettype none   // a typo in a net name becomes a compile error\n\nmodule cim_if (\n    input  wire         CLK,\n    input  wire         RST_N,          // synchronous, active-low (team spec)\n    input  wire         TEST_SCAN,      // 1 = test mode: hold all registers\n    input  wire         job_init,       // new job: clear RAW_VALID_REG, LOW_PENDING\n    input  wire         invalidate_job, // controller fault: go to HALT\n    // controller\n    input  wire         ci_req_valid,\n    input  wire [1:0]   ci_target,      // 00 WS / 01 DAMEM / 10 DOMEM\n    input  wire [1:0]   ci_op,          // 00 READ / 01 WRITE / 10 COMPUTE\n    output wire         ci_req_ready,\n    output wire         ci_idle,\n    output wire         ci_rsp_valid,\n    output wire         ci_rsp_error,\n    input  wire         ci_rsp_ready,\n    // AGU addresses and data sources (sampled only at A)\n    input  wire [4:0]   ws_addr,\n    input  wire [3:0]   da_row,\n    input  wire [3:0]   dm_addr,        // {slot[2:0], half}\n    input  wire         g,              // COMPUTE group: m_addr = {4'b0000, g}\n    input  wire [15:0]  host_w_data,\n    input  wire [15:0]  fmt_row_data,\n    input  wire [31:0]  ccu_acc,\n    // CCU / post-processing\n    output wire [127:0] ci_prod_data,   // 16 raw NAND bytes, held until accepted\n    output wire         ci_prod_valid,\n    output wire [31:0]  raw_data,       // {high half, low half} of a DOMEM read\n    output wire         raw_valid,\n    // memory periphery (block 08)\n    output wire         m_req_valid,\n    input  wire         m_req_ready,\n    input  wire         m_idle,\n    output wire [1:0]   m_target,\n    output wire [1:0]   m_op,\n    output wire [4:0]   m_addr,         // held for the whole transaction (grp_sel = m_addr[0])\n    output wire [15:0]  m_wdata,\n    input  wire         m_rsp_valid,\n    input  wire         m_rsp_error,\n    input  wire         m_quiescent,\n    input  wire [127:0] m_rdata,\n    output wire         m_rsp_ready\n);\n\n    localparam [2:0] IDLE = 3'd0, ISSUE = 3'd1, WAIT = 3'd2, RESP = 3'd3, HALT = 3'd4;\n    localparam [1:0] T_WS = 2'b00, T_DA = 2'b01, T_DM = 2'b10;\n    localparam [1:0] OP_RD = 2'b00, OP_WR = 2'b01, OP_CMP = 2'b10;\n\n    reg [2:0]   STATE_REG;\n    reg [8:0]   CMD_REG;        // {target[1:0], op[1:0], addr[4:0]}\n    reg [127:0] DATA_REG;\n    reg [15:0]  LO_REG;\n    reg         ERROR_REG;\n    reg         LOW_PENDING;    // a good DOMEM low-half read was the last command\n    reg         RAW_VALID_REG;  // raw_data holds a complete 32-bit result (not \"RAW_VALID\": Calibre LVS ignores case, so it would be the same name as port raw_valid)\n\n    wire run = RST_N & ~TEST_SCAN;\n\n    // ------------------------------------------------------------------\n    // 1. Handshake events\n    // ------------------------------------------------------------------\n    wire ci_req_fire = ci_req_valid & ci_req_ready;   // A\n    wire m_req_fire  = m_req_valid  & m_req_ready;    // B\n    wire m_rsp_fire  = m_rsp_valid  & m_rsp_ready;    // C\n    wire ci_rsp_fire = ci_rsp_valid & ci_rsp_ready;   // D\n\n    // ------------------------------------------------------------------\n    // 2. Decode of the incoming command (used only at A)\n    // ------------------------------------------------------------------\n    wire in_ws    = (ci_target == T_WS);\n    wire in_da    = (ci_target == T_DA);\n    wire in_dm    = (ci_target == T_DM);\n    wire in_legal = (in_ws & ((ci_op == OP_RD) | (ci_op == OP_WR)))  |\n                    (in_da & ((ci_op == OP_WR) | (ci_op == OP_CMP))) |\n                    (in_dm & ((ci_op == OP_RD) | (ci_op == OP_WR)));\n    wire in_hi_read = in_dm & (ci_op == OP_RD) & dm_addr[0];\n    wire in_reject  = ~in_legal | (in_hi_read & ~LOW_PENDING);\n\n    wire [4:0]  in_addr  = in_ws ? ws_addr :\n                           in_dm ? {1'b0, dm_addr} :\n                           (ci_op == OP_CMP) ? {4'b0000, g} : {1'b0, da_row};\n    wire [15:0] in_wdata = in_ws ? host_w_data :\n                           in_da ? fmt_row_data :\n                           (dm_addr[0] ? ccu_acc[31:16] : ccu_acc[15:0]);\n\n    // ------------------------------------------------------------------\n    // 3. Decode of the held command\n    // ------------------------------------------------------------------\n    wire [1:0] cmd_target  = CMD_REG[8:7];\n    wire [1:0] cmd_op      = CMD_REG[6:5];\n    wire       cmd_half    = CMD_REG[0];\n    wire       cmd_compute = (cmd_target == T_DA) & (cmd_op == OP_CMP);\n    wire       cmd_read    = (cmd_op == OP_RD);\n    wire       cmd_dm_read = (cmd_target == T_DM) & cmd_read;\n\n    // ------------------------------------------------------------------\n    // 4. Outputs (all from registers, plus m_idle / m_quiescent)\n    // ------------------------------------------------------------------\n    assign ci_idle       = run & (STATE_REG == IDLE) & m_idle;\n    assign ci_req_ready  = ci_idle;\n    assign m_req_valid   = run & (STATE_REG == ISSUE);\n    assign m_rsp_ready   = run & (STATE_REG == WAIT) & m_quiescent;\n    assign ci_rsp_valid  = run & (STATE_REG == RESP);   // never masked by invalidate_job\n    assign ci_rsp_error  = ci_rsp_valid & ERROR_REG;\n    assign ci_prod_valid = ci_rsp_valid & ~ERROR_REG & cmd_compute;\n    assign ci_prod_data  = ci_prod_valid ? DATA_REG : 128'd0;\n    assign raw_valid     = run & RAW_VALID_REG & (STATE_REG != HALT);\n    assign raw_data      = raw_valid ? {DATA_REG[15:0], LO_REG} : 32'd0;\n\n    assign m_target = cmd_target;\n    assign m_op     = cmd_op;\n    assign m_addr   = CMD_REG[4:0];\n    assign m_wdata  = DATA_REG[15:0];\n\n    // ------------------------------------------------------------------\n    // 5. State and data registers\n    //    Each register changes only on its own accepted event (A or C),\n    //    so WAIT never re-sends the command and RESP never re-captures.\n    // ------------------------------------------------------------------\n    // synopsys sync_set_reset \"RST_N\"\n    always @(posedge CLK) begin\n        if (!RST_N) begin\n            STATE_REG   <= IDLE;\n            CMD_REG     <= 9'd0;\n            DATA_REG    <= 128'd0;\n            LO_REG      <= 16'd0;\n            ERROR_REG   <= 1'b0;\n            LOW_PENDING <= 1'b0;\n            RAW_VALID_REG   <= 1'b0;\n        end else if (!TEST_SCAN) begin\n            if (invalidate_job) begin\n                STATE_REG   <= HALT;\n                LOW_PENDING <= 1'b0;\n                RAW_VALID_REG   <= 1'b0;\n            end else begin\n                case (STATE_REG)\n                    IDLE: begin\n                        if (ci_req_fire) begin                       // A\n                            CMD_REG   <= {ci_target, ci_op, in_addr};\n                            DATA_REG  <= (ci_op == OP_WR) ? {112'd0, in_wdata} : 128'd0;\n                            RAW_VALID_REG <= 1'b0;                       // any new request\n                            if (!in_hi_read) LOW_PENDING <= 1'b0;    // low and high must be back to back\n                            ERROR_REG <= in_reject;\n                            STATE_REG <= in_reject ? RESP : ISSUE;\n                        end else if (job_init) begin\n                            ERROR_REG   <= 1'b0;\n                            LOW_PENDING <= 1'b0;\n                            RAW_VALID_REG   <= 1'b0;\n                        end\n                    end\n                    ISSUE: begin\n                        if (m_req_fire) STATE_REG <= WAIT;           // B\n                    end\n                    WAIT: begin\n                        if (m_rsp_fire) begin                        // C\n                            STATE_REG <= RESP;\n                            ERROR_REG <= m_rsp_error;\n                            if (m_rsp_error) begin\n                                LOW_PENDING <= 1'b0;\n                            end else if (cmd_compute) begin\n                                DATA_REG <= m_rdata;                 // all 128 bits\n                            end else if (cmd_dm_read & ~cmd_half) begin\n                                LO_REG      <= m_rdata[15:0];\n                                LOW_PENDING <= 1'b1;\n                            end else if (cmd_dm_read & cmd_half) begin\n                                DATA_REG    <= {112'd0, m_rdata[15:0]};\n                                RAW_VALID_REG   <= 1'b1;\n                                LOW_PENDING <= 1'b0;\n                            end else if (cmd_read) begin             // WS READ\n                                DATA_REG <= {112'd0, m_rdata[15:0]};\n                            end\n                            // WRITE: DATA_REG keeps the write data\n                        end\n                    end\n                    RESP: begin\n                        if (ci_rsp_fire)                             // D\n                            STATE_REG <= ERROR_REG ? HALT : IDLE;\n                    end\n                    HALT: begin\n                        STATE_REG <= HALT;                           // only RST_N leaves\n                    end\n                    default: begin\n                        STATE_REG <= HALT;\n                    end\n                endcase\n            end\n        end\n    end\n\nendmodule\n\n`default_nettype wire\n",
  "about": [
    {
      "zh": "159 bits=CMD9+DATA128+LO16+STATE3+metadata3；比47-bit版本多112 bits。",
      "en": "159 logical stored bits=CMD9+DATA128+LO16+STATE3+metadata3, up112 from the old47-bit version."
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
