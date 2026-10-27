// Current 2026-10-26 word-parallel contract; RTL remains an unverified design template.
CIM.block({
  "id": "group-mux",
  "owner": [
    "irene",
    "ana"
  ],
  "kind": "both",
  "stage": "design",
  "updated": "2026-10-26",
  "name": {
    "zh": "Group MUX · 128×2:1",
    "en": "Group MUX · 128×2:1"
  },
  "short": {
    "zh": "Group MUX",
    "en": "Group MUX"
  },
  "oneLine": {
    "zh": "選出一個 activation group 的 16 個 8-bit raw NAND word。",
    "en": "Select sixteen 8-bit raw NAND words for activation group g."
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
      "zh": "128 個 MUX2，逐 bit 比對兩組來源。",
      "en": "Implement 128 MUX2s; compare all 256 source-bit mappings for both grp_sel values.",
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
      "zh": "ccu_in[8*k+:8]=dout[16*k+8*grp_sel+:8]。",
      "en": "ccu_in[8*k+:8]=dout[16*k+8*grp_sel+:8]; raw NAND polarity unchanged."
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
        "t": "128 MUX2 · g select"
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
  "code": "module group_mux(input wire [255:0] dout, input wire grp_sel, output wire [127:0] ccu_in);\n  genvar k;\n  generate for(k=0;k<16;k=k+1) begin: rows\n    assign ccu_in[k*8 +: 8] = grp_sel ? dout[k*16+8 +: 8] : dout[k*16 +: 8];\n  end endgenerate\nendmodule",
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
      "zh": "16 個 raw NAND byte；B08 capture 到 RET_HOLD128。",
      "en": "Sixteen raw NAND bytes; B08 captures them into RET_HOLD128."
    }
  ],
  "params": {}
});
