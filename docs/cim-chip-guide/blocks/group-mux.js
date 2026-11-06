// Current 2026-10-26 word-parallel contract; RTL remains an unverified design template.
CIM.block({
  "id": "group-mux",
  "owner": [
    "irene",
    "ana"
  ],
  "kind": "both",
  "stage": "design",
  "updated": "2026-11-06",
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
      "zh": "組合邏輯；不是 16:1 bit selector。",
      "en": "Combinational selection; not a per-row 16:1 bit selector."
    }
  },
  "tasks": [
    {
      "zh": "128 個反相 MUX2（每 bit 一級閘），逐 bit 比對兩組來源。",
      "en": "Implement 128 inverting MUX2s (one gate stage per bit); compare all 256 source-bit mappings for both grp_sel values.",
      "done": false
    },
    {
      "zh": "驗證 data/select 路徑及載入。",
      "en": "Characterize data/select delay and electrical compatibility into 128-bit capture.",
      "done": false
    }
  ],
  "deliver": [
    {
      "zh": "group_mux.v、測試和 timing。",
      "en": "group_mux.v, tests and loaded timing."
    }
  ],
  "questions": [
    {
      "zh": "具體 layout 分工和位置待 Irene/Ana 確認。",
      "en": "Final physical placement and handoff ownership to be confirmed by Irene/Ana."
    }
  ],
  "about": [
    {
      "zh": "ccu_in[8*k+:8]=~dout[16*k+8*grp_sel+:8]：把 cell 的 AND 反相成 NAND byte。",
      "en": "ccu_in[8*k+:8]=~dout[16*k+8*grp_sel+:8]; inverts the cells’ AND outputs into NAND bytes."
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
  "code": "module group_mux(input wire [255:0] dout, input wire grp_sel, output wire [127:0] ccu_in);\n  genvar k;\n  generate for(k=0;k<16;k=k+1) begin: rows\n    assign ccu_in[k*8 +: 8] = ~(grp_sel ? dout[k*16+8 +: 8] : dout[k*16 +: 8]);  // inverting: cell AND -> NAND byte\n  end endgenerate\nendmodule",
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
