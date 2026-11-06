// Current 2026-10-26 word-parallel contract; RTL remains an unverified design template.
CIM.block({
  "id": "damem",
  "owner": [
    "irene"
  ],
  "ownerFrom": {
    "zh": "沿用；舊 group-mux.js（Irene + Ana）併進來成為 DAMEM 邊緣的選擇器",
    "en": "Unchanged; the old group-mux.js (Irene + Ana) is folded in as the DAMEM-edge selectors"
  },
  "kind": "layout",
  "stage": "design",
  "updated": "2026-10-26",
  "ref": {
    "no": "10",
    "diagram": "arch/10-damem.svg",
    "src": "docs/architecture/10-damem/",
    "status": {
      "zh": "10/26 word-parallel revision；尚未完成 RTL／電路驗證。",
      "en": "10/26 word-parallel revision; RTL/circuit verification pending."
    }
  },
  "changed": [
    {
      "zh": "10/26：恢復 raw256 → Group MUX128 → 16×8-bit CCU；其他新介面保留。",
      "en": "10/26: restore raw256 → Group MUX128 → 16×8-bit CCU; preserve compatible newer interfaces."
    }
  ],
  "name": {
    "zh": "10 DAMEM 16 × 16",
    "en": "10 DAMEM 16 × 16"
  },
  "short": {
    "zh": "10 DAMEM",
    "en": "10 DAMEM"
  },
  "oneLine": {
    "zh": "256 independent AND outputs (1-bit products); two activation vectors resident; no per-bit column serializer.",
    "en": "256 independent AND outputs (1-bit products); two activation vectors resident; no per-bit column serializer."
  },
  "tasks": [
    {
      "zh": "驗證 6T storage + paper 3T compute 組成的 9T cell。",
      "en": "Verify the paper-derived 6T storage + 3T compute cell: write/hold, AND truth table, voltage levels and storage disturb.",
      "done": false
    },
    {
      "zh": "建立 4→16 寫入解碼和 16 組 BL/BLB 驅動；MVP 全 row 寫入。",
      "en": "Build the 4→16 write decoder and sixteen differential write drivers; MVP writes full rows.",
      "done": false
    },
    {
      "zh": "每個 cell 的 DOUT 獨立，256 條連到 Group MUX。",
      "en": "Keep all 256 DOUTs independent and route them to the Group MUX.",
      "done": false
    },
    {
      "zh": "兩個 group / 所有 row / 每個 bit 做逐 bit 驗證。",
      "en": "Verify both groups, all rows, every source bit, write isolation, finite load and extracted timing.",
      "done": false
    },
    {
      "zh": "確認 Group MUX → 128-bit capture 的有效視窗。",
      "en": "Agree loaded Group MUX output validity and the 128-bit capture window with periphery/CCU owners.",
      "done": false
    }
  ],
  "deliver": [
    {
      "zh": "Schematic/layout、DRC/LVS/PEX、SPICE/GDS/LEF 和有條件的 timing。",
      "en": "Schematic/layout, DRC/LVS/PEX evidence, SPICE/GDS/LEF and characterized timing conditions."
    }
  ],
  "questions": [
    {
      "zh": "實際 3T 接法、全擺幅、是否需要 pre/eval 都還沒驗證。",
      "en": "The exact 3T circuit, full-swing behavior and any need for precharge/evaluate remain unverified."
    }
  ],
  "floorplan": {
    "w": 440,
    "h": 260,
    "boxes": [
      {
        "x": 60,
        "y": 0,
        "w": 320,
        "h": 28,
        "k": "periph",
        "t": "16 write drivers"
      },
      {
        "x": 0,
        "y": 40,
        "w": 54,
        "h": 160,
        "k": "io",
        "t": "weight16"
      },
      {
        "x": 60,
        "y": 40,
        "w": 320,
        "h": 160,
        "k": "array",
        "grid": [
          16,
          16
        ],
        "t": "9T 16×16"
      },
      {
        "x": 386,
        "y": 40,
        "w": 54,
        "h": 160,
        "k": "periph",
        "t": "4→16"
      },
      {
        "x": 60,
        "y": 215,
        "w": 320,
        "h": 45,
        "k": "io",
        "t": "raw DOUT256 → Group MUX"
      }
    ],
    "pins": [
      {
        "side": "top",
        "at": 0.4,
        "t": "da_wdata[15:0]",
        "dir": "in"
      },
      {
        "side": "left",
        "at": 0.5,
        "t": "weight_lines[15:0]",
        "dir": "in"
      },
      {
        "side": "right",
        "at": 0.4,
        "t": "da_row[3:0], write enable",
        "dir": "in"
      },
      {
        "side": "bottom",
        "at": 0.5,
        "t": "dout[255:0]",
        "dir": "out"
      }
    ]
  },
  "tables": [],
  "about": [
    {
      "zh": "row k = {A1[k],A0[k]}；每 row 共用一條權重線。",
      "en": "Row k = {A1[k],A0[k]}; all sixteen cells of row k share weight_lines[k]."
    },
    {
      "zh": "dout[16*k+8*g+p]=A[g][k][p]&weight_lines[k]。",
      "en": "dout[16*k+8*g+p]=A[g][k][p]&weight_lines[k]."
    },
    {
      "zh": "DAMEM 邊緣不加反相；反相 Group MUX 把 AND 變成 NAND byte，修正由 CCU 做。",
      "en": "No inverter at the DAMEM edge; the inverting Group MUX turns AND into NAND bytes and the CCU does the matching correction."
    },
    {
      "zh": "16:1 selectors 和 bit p 迴圈不在此版本。",
      "en": "The per-row 16:1 selectors and activation-bit p loop are superseded. Physical buffering must preserve raw logical polarity."
    }
  ],
  "widgets": [
    "cell-9t",
    "bitmap-damem"
  ],
  "signals": [
    {
      "name": "dout",
      "w": "256",
      "from": "damem",
      "to": "group-mux",
      "zh": "256 個獨立 AND outputs。",
      "en": "256 independent AND outputs; no output shorting."
    }
  ],
  "params": {}
});
