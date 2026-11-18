// 2026-11-18: schematic verified in five corners; 8T kept after the 6T test; bit-cell layout done (DRC 0, LVS CORRECT, PEX); used by b08_arrays; full block layout next.
CIM.block({
  "id": "group-mux",
  "owner": [
    "irene",
    "ana"
  ],
  "kind": "both",
  "stage": "verify",
  "updated": "2026-11-18",
  "name": {
    "zh": "Group MUX · 128×2:1",
    "en": "Group MUX · 128×2:1"
  },
  "short": {
    "zh": "Group MUX",
    "en": "Group MUX"
  },
  "oneLine": {
    "zh": "選出一個 activation group，反相成 16 個 8-bit NAND word。",
    "en": "Select activation group g and invert it into sixteen 8-bit NAND words."
  },
  "ref": {
    "no": "10",
    "diagram": "arch/10-damem.svg",
    "src": "docs/architecture/10-damem/",
    "status": {
      "zh": "11/18：schematic 五個 corner 都通過；和 6T 比較後保留 8T（11/15，用真的 DAMEM 列測試）；單一 bit 的 layout 完成（11/10：2.54 × 2.62 µm，DRC 0、LVS CORRECT；PEX 後 TT 最慢 59.6 ps）。08 的 `final_project_lib/b08_arrays` 已經用 `AL_1388_final_project/group_mux`。整塊 layout 約 12/04。報告頁：`reports/group_mux/README.md`。組合邏輯；不是 16:1 bit selector。",
      "en": "11/18: schematic passes in five corners; 8T kept after the 6T comparison (11/15, tested with the real DAMEM row); bit-cell layout done (11/10: 2.54 × 2.62 µm, DRC 0, LVS CORRECT; slowest delay after PEX 59.6 ps at TT). 08's `final_project_lib/b08_arrays` already uses `AL_1388_final_project/group_mux`. Full block layout by about 12/04. Report page: `reports/group_mux/README.md`. Combinational selection; not a per-row 16:1 bit selector."
    }
  },
  "changed": [
    {
      "zh": "11/07–11/08（Ana）：電晶體層級 schematic：`grp_mux_bit`（8T tristate 反相 mux，pch 400n／nch 200n；尺寸掃描後從 800n／400n 縮小）× 128，加上 `grp_sel_drv`（標準元件 buffer 產生 S、SB）。自我檢查 testbench 五個 corner 都 0 錯；最慢資料延遲 82 ps（SS、0.9 V、125 °C），S／SB skew ≤ 1.5 ps，hold 突波 < 3% VDD。",
      "en": "11/07–11/08 (Ana): transistor-level schematic: `grp_mux_bit` (8T inverting tristate mux, pch 400n / nch 200n, sized down from 800n / 400n after a sweep) × 128, plus `grp_sel_drv` (standard-cell buffers that make S and SB). The self-checking testbench has 0 errors in five corners; slowest data delay 82 ps (SS, 0.9 V, 125 °C); S/SB skew ≤ 1.5 ps; hold glitch < 3% of VDD."
    },
    {
      "zh": "11/08（Ana）：和 Irene 的介面（暫定）：Group MUX 在 DAMEM 正下方，寬 53 µm、高 ≤ 22 µm；column 寬度 3.3 µm；column 交錯排（A0b0、A1b0、A0b1、A1b1…）；DOUT 全部從陣列下緣出、M4 垂直往下。testbench 產生器放進 repo（`custom/group_mux/grp_mux_tbgen.va`），可給 DAMEM 測試參考。",
      "en": "11/08 (Ana): interface with Irene (provisional): Group MUX directly below DAMEM, 53 µm wide, ≤ 22 µm tall; column pitch 3.3 µm; interleaved columns (A0b0, A1b0, A0b1, A1b1, …); all DOUT leave the array bottom edge on vertical M4. The testbench generator is now in the repo (`custom/group_mux/grp_mux_tbgen.va`) as a starting point for DAMEM tests."
    },
    {
      "zh": "11/10（Ana）：單一 bit 的 layout（SKILL 腳本產生）：`grp_mux_bit` 2.54 × 2.62 µm、tap cell `gm_tap` 0.74 × 2.62 µm；Calibre DRC 0、LVS CORRECT。PEX 後上升比 schematic 慢 24.8%、下降 11.2%：上升多出來的是 PMOS 的 well proximity effect（離 N-well 邊太近）。在陣列的 N-well 條件下，把 N-well 下緣移到兩排電晶體中間（不加面積），上升的損失降到 13.3%。",
      "en": "11/10 (Ana): bit-cell layout (made by a SKILL script): `grp_mux_bit` 2.54 × 2.62 µm, tap cell `gm_tap` 0.74 × 2.62 µm; Calibre DRC 0, LVS CORRECT. After PEX, rise is 24.8% slower than the schematic and fall 11.2%: the extra rise delay is the well proximity effect on the PMOS (too close to the N-well edge). With array-like N-well, moving the N-well bottom edge to the middle between the two transistor rows (no area cost) cuts the rise loss to 13.3%."
    },
    {
      "zh": "11/15（Ana）：和 6T（2 個 TG + 反相器）比較，用真的 DAMEM 列（`damem_row16`）推 8 個 bit、五個 corner：6T 把 DOUT 拉掉 34–40% VDD（我們的上限 10%），8T 不到 1%；SS 時 6T 慢 8.8%。保留 8T。",
      "en": "11/15 (Ana): compared with a 6T mux (2 TGs + inverter), with the real DAMEM row (`damem_row16`) driving 8 bits, five corners: the 6T pulls DOUT by 34–40% of VDD (our limit is 10%), the 8T by less than 1%; the 6T is 8.8% slower at SS. The 8T is kept."
    },
    {
      "zh": "11/17（Ana）：`group_mux`、`grp_mux_bit`、`grp_sel_drv`、`gm_tap` 和 testbench 都在 `AL_1388_final_project`，組員可以讀（`reports/cadence_libs/README.md`）；6T 等研究用的 cell 搬到私人 library。08 的 `b08_arrays` 已經放了 `group_mux`。",
      "en": "11/17 (Ana): `group_mux`, `grp_mux_bit`, `grp_sel_drv`, `gm_tap` and the testbenches are in `AL_1388_final_project`, readable by the team (`reports/cadence_libs/README.md`); the 6T and other study cells moved to a private library. 08's `b08_arrays` already contains `group_mux`."
    }
  ],
  "tasks": [
    {
      "zh": "128 個反相 MUX2（每 bit 一級閘），逐 bit 比對兩組來源。",
      "en": "Implement 128 inverting MUX2s (one gate stage per bit); compare all 256 source-bit mappings for both grp_sel values.",
      "done": true
    },
    {
      "zh": "驗證 data/select 路徑及載入。",
      "en": "Characterize data/select delay and electrical compatibility into 128-bit capture.",
      "done": true
    },
    {
      "zh": "Layout：單一 bit 完成（11/10，DRC 0、LVS CORRECT、PEX）；整塊約 12/04，再做 Calibre DRC／LVS、萃取寄生後重跑。",
      "en": "Layout: bit cell done (11/10, DRC 0, LVS CORRECT, PEX); full block by about 12/04, then Calibre DRC/LVS and re-simulate with extracted parasitics.",
      "done": false
    }
  ],
  "deliver": [
    {
      "zh": "`AL_1388_final_project`：schematic `grp_mux_bit`、`grp_sel_drv`、`group_mux`；layout `grp_mux_bit`（含 calibre view）、`gm_tap`、檢查用 `grp_mux_bit_chk`；testbench `tb_grp_mux_bit`、`tb_group_mux`（自我檢查的 Verilog-A `grp_mux_tbgen`）、`tb_gm_byte_damem`（接真的 DAMEM 列）。之後：整塊 layout、DRC／LVS。",
      "en": "`AL_1388_final_project`: schematics `grp_mux_bit`, `grp_sel_drv`, `group_mux`; layouts `grp_mux_bit` (with a calibre view), `gm_tap`, check cell `grp_mux_bit_chk`; testbenches `tb_grp_mux_bit`, `tb_group_mux` (self-checking Verilog-A `grp_mux_tbgen`), `tb_gm_byte_damem` (with the real DAMEM row). Next: full block layout, DRC/LVS."
    },
    {
      "zh": "testbench 產生器 `custom/group_mux/grp_mux_tbgen.va`（Verilog-A，自我檢查）。寫法可以拿去測 DAMEM：每個 phase 給一組輸入、照公式算期望值、在 phase 的 90% 取樣比對、累計錯誤數，最後看 `err`。DAMEM 要改的是輸出（先用 WWL、BL／BLB 寫每一列，再給 weight lines）和期望值（`dout[16k+8g+p] = A[g][k][p] & W[k]`）。",
      "en": "Testbench generator `custom/group_mux/grp_mux_tbgen.va` (Verilog-A, self-checking). The same pattern works for DAMEM: one input set per phase, the expected value from the formula, a compare at 90% of each phase, a running error count read at the end on `err`. For DAMEM change the outputs (write each row with WWL and BL/BLB, then drive the weight lines) and the expected value (`dout[16k+8g+p] = A[g][k][p] & W[k]`)."
    },
    {
      "zh": "系統模擬用的行為模型 `custom/group_mux/group_mux.v`（和 schematic 同功能：128 個反相 2:1 mux 加 `grp_sel` buffer）。",
      "en": "Behavioural model for system simulation, `custom/group_mux/group_mux.v` (same function as the schematic: 128 inverting 2:1 muxes plus the `grp_sel` buffer)."
    }
  ],
  "questions": [
    {
      "zh": "**Irene（DAMEM）**：`dout` 實際由什麼推、邊緣多快？目前假設理想訊號源、20 ps 邊緣。",
      "en": "**Irene (DAMEM)**: what really drives `dout`, and how fast are its edges? The testbench assumes ideal sources with 20 ps edges."
    },
    {
      "zh": "**Irene／Hans**：`ccu_in` 每 bit 的負載（RET_HOLD128 輸入 + 走線）是多少？目前假設 5 fF。",
      "en": "**Irene/Hans**: what is the load on each `ccu_in` bit (RET_HOLD128 input + wire)? The testbench assumes 5 fF."
    },
    {
      "zh": "**Hans（08）**：`grp_sel` 由哪顆 cell 推、在 PREP 什麼時候切？目前假設標準元件輸出、在 PREP 就切好。（Hans 11/10 的 periph_ctrl.v：`grp_sel = m_addr[0]`，07 從 ISSUE 起一直保持住，所以在 PREP 之前就穩定。）",
      "en": "**Hans (08)**: which cell drives `grp_sel`, and when does it switch in PREP? The testbench assumes a standard-cell output that switches during PREP. (In Hans’s 11/10 periph_ctrl.v `grp_sel = m_addr[0]`, which 07 holds from ISSUE on, so it is stable before PREP.)"
    },
    {
      "zh": "具體 layout 分工和位置待 Irene/Ana 確認。",
      "en": "Final physical placement and handoff ownership to be confirmed by Irene/Ana."
    }
  ],
  "about": [
    {
      "zh": "ccu_in[8*k+:8]=~dout[16*k+8*grp_sel+:8]：把 cell 的 AND 反相成 NAND byte。",
      "en": "ccu_in[8*k+:8]=~dout[16*k+8*grp_sel+:8]; inverts the cells’ AND outputs into NAND bytes."
    },
    {
      "zh": "電路：每 bit 兩個 tristate 反相器共用 Y（lect 1 投影片 35）。和 TG mux 比：有驅動力、會反相；和 AOI22 比：S、SB 錯開時不會把 Y 推到錯的值，只會短暫懸空。資料電晶體在電源側、選擇電晶體在輸出側，減少沒被選的那組資料對 Y 的影響。",
      "en": "Circuit: two tristate inverters per bit share Y (lect 1, slide 35). Compared with a TG mux it restores and inverts; compared with AOI22 it never drives Y to a wrong value when S and SB overlap, it only floats for a moment. Data transistors sit at the supply side and select transistors at the output side, which reduces the effect of the unselected data on Y."
    },
    {
      "zh": "尺寸：掃描 wn 150n～800n（wp = 2wn）。延遲 ≈ 18 ps + 6886 ps·nm ÷ wn，越大越平；功率 = 推 5 fF 的 1.25 µW + 隨 W 線性增加。5 ns 週期下速度遠遠夠，所以選 200n／400n：每 bit gate 面積和 `dout` 負載減半，功率少 19%；不選最小，是為了留實際走線負載、128 條平行線 crosstalk 和製程變異的餘裕。",
      "en": "Sizing: wn swept from 150n to 800n (wp = 2wn). Delay ≈ 18 ps + 6886 ps·nm ÷ wn, flattening at large W; power = 1.25 µW to drive 5 fF plus a part linear in W. Speed is far from the limit at a 5 ns cycle, so 200n / 400n: half the gate area and `dout` load per bit, 19% less power; not the minimum, to keep margin for the real wire load, crosstalk on the 128 parallel lines and process variation."
    },
    {
      "zh": "`grp_sel_drv`：SB 走 3 級（INVD1 → INVD4 → INVD24）、S 走 4 級（INVD1 → INVD3 → INVD8 → INVD24），用 logical effort 讓兩條延遲接近（負載約 117 fF，H ≈ 73：16.0 τ 對 15.7 τ）。",
      "en": "`grp_sel_drv`: SB uses 3 stages (INVD1 → INVD4 → INVD24) and S uses 4 (INVD1 → INVD3 → INVD8 → INVD24); logical effort keeps the two delays close (load about 117 fF, H ≈ 73: 16.0 τ vs 15.7 τ)."
    }
  ],
  "tables": [
    {
      "title": {
        "zh": "結果（2026-11-08，200n／400n）",
        "en": "Results (2026-11-08, 200n / 400n)"
      },
      "head": [
        {
          "zh": "項目",
          "en": "Item"
        },
        "FF · 1.1 V · 0 °C",
        "TT · 1.0 V · 25 °C",
        "SS · 0.9 V · 125 °C",
        "SF · 1.0 V · 25 °C",
        "FS · 1.0 V · 25 °C"
      ],
      "rows": [
        [
          {
            "zh": "功能（自我檢查）",
            "en": "Function (self-check)"
          },
          {
            "zh": "0 錯",
            "en": "0 errors"
          },
          {
            "zh": "0 錯",
            "en": "0 errors"
          },
          {
            "zh": "0 錯",
            "en": "0 errors"
          },
          {
            "zh": "0 錯",
            "en": "0 errors"
          },
          {
            "zh": "0 錯",
            "en": "0 errors"
          }
        ],
        [
          {
            "zh": "資料延遲 上升／下降",
            "en": "Data delay rise / fall"
          },
          "37.9 / 31.8 ps",
          "52.6 / 47.1 ps",
          "82.0 / 79.5 ps",
          "46.6 / 56.1 ps",
          "59.6 / 40.2 ps"
        ],
        [
          {
            "zh": "grp_sel↑ → S／SB",
            "en": "grp_sel↑ → S / SB"
          },
          "34.4 / 33.9 ps",
          "46.6 / 46.1 ps",
          "69.7 / 68.8 ps",
          "47.0 / 47.4 ps",
          "46.8 / 45.3 ps"
        ],
        [
          {
            "zh": "S／SB skew（grp_sel ↑／↓）",
            "en": "S/SB skew (grp_sel ↑ / ↓)"
          },
          "0.53 / 0.57 ps",
          "0.48 / 0.01 ps",
          "0.92 / 0.94 ps",
          "0.40 / 0.88 ps",
          "1.46 / 0.81 ps"
        ],
        [
          {
            "zh": "S／SB 最慢邊緣（10–90%）",
            "en": "Slowest S/SB edge (10–90%)"
          },
          "16.8 ps",
          "21.2 ps",
          "31.2 ps",
          "20.9 ps",
          "22.2 ps"
        ],
        [
          {
            "zh": "hold 突波（1-bit）低／高",
            "en": "Hold glitch (1-bit) low / high"
          },
          "24.7 / 24.0 mV",
          "26.5 / 22.9 mV",
          "25.1 / 20.7 mV",
          "25.2 / 22.6 mV",
          "27.4 / 22.8 mV"
        ],
        [
          {
            "zh": "功率（整塊）",
            "en": "Power (block)"
          },
          "275.9 µW",
          "224.0 µW",
          "185.7 µW",
          "224.4 µW",
          "224.2 µW"
        ]
      ],
      "note": {
        "zh": "測試條件：`dout` 用理想訊號源（20 ps 邊緣），每個 `ccu_in` 接 5 fF，`grp_sel` 經過 `grp_sel_drv`；延遲在 50% VDD 量，輸入電位跟著 corner 的 VDD；SS、FF 用和標準元件 lib 一樣的 PVT。自我檢查 testbench 每 1 ns 換一組位址編碼（每條 `dout` 的波形就是自己的編號），每個時段檢查 128 個輸出；TT、SS、FF 另外加了 `dout` 全 0、全 1 的時段。hold 突波是 1-bit testbench 裡「Y 應該不動」時的最大偏移（高：比 VDD 低多少）。目標：5 ns 週期（CCU 200 MHz）、S／SB 邊緣 < 100 ps、skew < 10 ps、突波 < 10% VDD；全部通過。",
        "en": "Test conditions: `dout` from ideal sources (20 ps edges), 5 fF on each `ccu_in`, `grp_sel` through `grp_sel_drv`; delays at 50% VDD, input levels follow the corner VDD; SS and FF use the same PVT as the standard-cell libraries. The self-checking testbench changes an address code every 1 ns (each `dout` waveform is its own index) and checks all 128 outputs in every phase; TT, SS and FF also run phases with all `dout` = 0 and all = 1. The hold glitch is the largest move of Y when it should hold, in the 1-bit testbench (high: how far below VDD). Targets: 5 ns cycle (CCU at 200 MHz), S/SB edges < 100 ps, skew < 10 ps, glitch < 10% of VDD; all pass."
      }
    },
    {
      "title": {
        "zh": "尺寸掃描（TT、1-bit、5 fF）",
        "en": "Size sweep (TT, 1-bit, 5 fF)"
      },
      "head": [
        {
          "zh": "wn／wp",
          "en": "wn / wp"
        },
        {
          "zh": "每 bit gate 寬",
          "en": "Gate width per bit"
        },
        {
          "zh": "最慢延遲",
          "en": "Slowest delay"
        },
        {
          "zh": "功率",
          "en": "Power"
        },
        {
          "zh": "hold 突波",
          "en": "Hold glitch"
        }
      ],
      "rows": [
        [
          "150n / 300n",
          "1.8 µm",
          "63.6 ps",
          "1.55 µW",
          "22.9 mV"
        ],
        [
          {
            "zh": "200n／400n（選用）",
            "en": "200n / 400n (chosen)"
          },
          "2.4 µm",
          "52.6 ps",
          "1.65 µW",
          "26.5 mV"
        ],
        [
          {
            "zh": "400n／800n（第一版）",
            "en": "400n / 800n (first version)"
          },
          "4.8 µm",
          "35.5 ps",
          "2.05 µW",
          "36.0 mV"
        ],
        [
          "800n / 1.6µ",
          "9.6 µm",
          "26.4 ps",
          "2.84 µW",
          "44.6 mV"
        ]
      ],
      "note": {
        "zh": "掃描 wn 150n～800n，每 50n 一點（wp = 2wn）。面積 × 延遲隨 W 變大，突波和功率也隨 W 變大，所以速度夠時選小的。第一版（400n）五個 corner 也都通過，數字留在報告裡。",
        "en": "wn swept from 150n to 800n in 50n steps (wp = 2wn). Area × delay grows with W, and so do the glitch and the power, so a small size wins when speed is enough. The first version (400n) also passed all five corners; its numbers stay in the report."
      }
    }
  ],
  "floorplan": {
    "w": 440,
    "h": 90,
    "boxes": [
      {
        "x": 0,
        "y": 0,
        "w": 440,
        "h": 90,
        "k": "logic",
        "t": "128 inverting MUX2 · g select"
      }
    ],
    "pins": [
      {
        "side": "top",
        "at": 0.5,
        "t": "dout[255:0]",
        "dir": "in"
      },
      {
        "side": "left",
        "at": 0.5,
        "t": "grp_sel",
        "dir": "in"
      },
      {
        "side": "bottom",
        "at": 0.5,
        "t": "ccu_in[127:0]",
        "dir": "out"
      }
    ]
  },
  "code": "// Behavioral model of the function only (for system-level simulation).\n// The real block is the transistor-level schematic group_mux in AL_1388_final_project.\nmodule group_mux(input wire [255:0] dout, input wire grp_sel, output wire [127:0] ccu_in);\n  genvar k;\n  generate for(k=0;k<16;k=k+1) begin: rows\n    assign ccu_in[k*8 +: 8] = ~(grp_sel ? dout[k*16+8 +: 8] : dout[k*16 +: 8]);  // inverting: cell AND -> NAND byte\n  end endgenerate\nendmodule",
  "signals": [
    {
      "name": "grp_sel",
      "w": "1",
      "from": "wl-driver",
      "to": "group-mux",
      "zh": "由保持的 compute command 選 group。",
      "en": "Select group from the held compute command address bit0."
    },
    {
      "name": "ccu_in",
      "w": "128",
      "from": "group-mux",
      "to": "wl-driver",
      "zh": "16 個 NAND byte（已反相）；B08 capture 到 RET_HOLD128。",
      "en": "Sixteen NAND bytes (inverted); B08 captures them into RET_HOLD128."
    }
  ],
  "params": {}
});
