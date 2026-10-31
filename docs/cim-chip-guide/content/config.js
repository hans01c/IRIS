// Word-parallel datapath revision; newer serial/controller infrastructure retained.
CIM.set("config",{
  "course": "ECE1388",
  "repo": "hans01c/sram-cim-accelerator",
  "branch": "main",
  "path": "docs/cim-chip-guide",
  "baseline": {
    "date": "2026-10-26",
    "by": "Irene",
    "src": "docs/architecture/cim-block-diagram/",
    "datapath": "raw256 -> group MUX128 -> sixteen NAND bytes -> CCU"
  },
  "team": [
    {
      "id": "alex",
      "name": "Alex",
      "github": ""
    },
    {
      "id": "irene",
      "name": "Irene",
      "github": ""
    },
    {
      "id": "ana",
      "name": "Ana",
      "github": "12yuuuu"
    },
    {
      "id": "hans",
      "name": "Hans",
      "github": ""
    },
    {
      "id": "jiawei",
      "name": "Jiawei",
      "github": ""
    },
    {
      "id": "tbd",
      "name": "待分配 TBD",
      "github": ""
    }
  ],
  "blocks": [
    "serial",
    "config-status",
    "controller",
    "agu",
    "input-buffer",
    "formatter",
    "cim-interface",
    "wl-driver",
    "weight-sram",
    "puf",
    "ascon",
    "damem",
    "group-mux",
    "ccu",
    "domem",
    "postproc",
    "output-buffer",
    "padframe"
  ],
  "security": {
    "status": "go",
    "decided": "2026-10-30",
    "due": "2026-11-01",
    "owner": "alex"
  },
  "optional": [],
  "retired": {
    "spi": [
      "serial",
      "config-status"
    ],
    "sequencer": [
      "controller",
      "agu",
      "postproc",
      "output-buffer"
    ],
    "pulse-gen": [
      "wl-driver"
    ],
    "result-buffer": [
      "ccu",
      "cim-interface"
    ]
  }
});
