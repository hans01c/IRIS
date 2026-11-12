// Updated for the 2026-10-26 word-parallel baseline.
CIM.set("u1025",{
  "commits": [
    {
      "hash": "85a5565",
      "time": "10/25 17:56",
      "title": "Add architectural diagrams",
      "what": {
        "zh": "Block 01–09 的 hardware v1 和圖",
        "en": "Hardware v1 + drawings for Blocks 01–09"
      }
    },
    {
      "hash": "f4a08a8",
      "time": "10/25 18:46",
      "title": "Add ccu and domem architecture",
      "what": {
        "zh": "10 DAMEM、11 CCU、12 DOMEM",
        "en": "10 DAMEM, 11 CCU, 12 DOMEM"
      }
    },
    {
      "hash": "0328052",
      "time": "10/25 20:14",
      "title": "Reorganize block diagrams",
      "what": {
        "zh": "圖搬到 `NN-name/`；.md 被刪（本頁文字取自 f4a08a8）",
        "en": "Drawings move to `NN-name/`; .md deleted (text here from f4a08a8)"
      }
    }
  ],
  "summary": [
    {
      "zh": "10/26 決定：恢復 raw256 → Group MUX128 → CCU，保留單 CLK serial 和 ready/valid。",
      "en": "10/26 decision: restore raw256 → Group MUX128 → CCU; retain single-CLK serial and ready/valid infrastructure."
    },
    {
      "zh": "固定 U8×S8→S32；2 個輸入、4 個輸出、16 項。",
      "en": "Fixed U8×S8→S32; two inputs, four channels, sixteen terms."
    },
    {
      "zh": "每 dot 8 次 word update；每 job64次，不是64個 clocks。",
      "en": "Eight word updates per dot,64 per job; update counts are not elapsed clocks."
    },
    {
      "zh": "16 個 baseline blocks；部分介面/RTL仍需驗證。",
      "en": "Sixteen baseline blocks; interfaces/RTL still need verification."
    }
  ],
  "gonogo": {
    "title": {
      "zh": "安全功能：10/30 決定做（GO）",
      "en": "Security: GO (decided 10/30)"
    },
    "what": {
      "zh": "Alex 用簡化版 PUF 權重 SRAM 測試能不能穩定產生 128-bit 金鑰；10/30 開會確認結果可用，決定做安全功能（見下面的開會紀錄）。",
      "en": "Alex tested with a simplified PUF weight SRAM whether it reliably yields a 128-bit key; the 10/30 meeting found the result usable and confirmed security (see the meeting notes below)."
    },
    "measure": [
      {
        "zh": "FBC 切斷再接回後，0／1 平不平均。",
        "en": "After opening and closing the FBC switch: are 0s and 1s balanced?"
      },
      {
        "zh": "跨電壓的翻轉率，多數決後剩幾個穩定 bit。",
        "en": "Bit-flip rate across voltage; stable bits left after voting."
      },
      {
        "zh": "一般模式的讀寫裕度沒有變差（兩種結果都要）。",
        "en": "Normal-mode read/write margins not degraded (needed either way)."
      }
    ],
    "criteria": {
      "zh": "門檻還沒定，Alex 測完和大家一起決定。",
      "en": "Thresholds are open; decided with the team after the test."
    },
    "without": {
      "title": {
        "zh": "無安全",
        "en": "Without security"
      },
      "tag": {
        "zh": "Irene 10/25 基準",
        "en": "Irene’s 10/25 baseline"
      },
      "points": [
        {
          "zh": "權重明文載入",
          "en": "Plaintext weight loading"
        },
        {
          "zh": "FBC 一直接著，就是一般 SRAM",
          "en": "FBC always closed: an ordinary SRAM"
        },
        {
          "zh": "16 個區塊，照 Irene 的圖",
          "en": "16 blocks, per Irene’s drawings"
        }
      ]
    },
    "with": {
      "title": {
        "zh": "有安全",
        "en": "With security"
      },
      "tag": {
        "zh": "10/30 確認",
        "en": "Confirmed 10/30"
      },
      "points": [
        {
          "zh": "開機：權重 SRAM 當 PUF，做出金鑰",
          "en": "Power-up: weight SRAM acts as a PUF and makes the key"
        },
        {
          "zh": "LOAD_W 送密文，ASCON 解密＋檢查 tag",
          "en": "LOAD_W sends ciphertext; ASCON decrypts and checks the tag"
        },
        {
          "zh": "多 2 塊 RTL，改 01、02、03、09、15（11/11 起還要改 04、07、08）",
          "en": "2 more RTL blocks; changes in 01, 02, 03, 09, 15 (and 04, 07, 08 since 11/11)"
        }
      ]
    }
  },
  "decisions": [
    {
      "zh": "DAMEM 16×16/9T；Weight SRAM32×16；DOMEM16×16；一個 CCU。",
      "en": "DAMEM16×16/9T, Weight SRAM32×16, DOMEM16×16, one CCU."
    },
    {
      "zh": "256 個 AND 輸出 → 128 個反相 MUX2 → 16 個 8-bit NAND word（11/06 更正）。",
      "en": "256 AND outputs → 128 inverting MUX2s → sixteen 8-bit NAND words (corrected 11/06)."
    },
    {
      "zh": "q7→q0：A=S7，之後2A-S；結果A-4080。",
      "en": "q7→q0: A=S7, then2A-S; corrected result A-4080."
    },
    {
      "zh": "CI DATA128和 periphery RET_HOLD128；一般記憶體 word仍16-bit。",
      "en": "CI DATA128 and periphery RET_HOLD128; ordinary memory words stay16-bit."
    },
    {
      "zh": "CCU 直接加 NAND byte，最後減 4080；沒有 activation-bit p 迴圈。",
      "en": "The CCU sums the NAND bytes directly and subtracts 4080 once; no activation-bit p loop."
    },
    {
      "zh": "其餘新版主機、buffer、formatter、controller、clock-counted phase不退回舊版。",
      "en": "Retain the newer host, buffers, formatter, controller and clock-counted phases."
    },
    {
      "zh": "10/30 開會：安全功能確定做（PUF 金鑰＋ASCON），網站只保留有安全的版本。",
      "en": "10/30 meeting: security is confirmed (PUF key + ASCON); the site keeps only the security version."
    },
    {
      "zh": "延伸選項不是本次硬體驗證結果。",
      "en": "Extensions remain proposals, not hardware validation results."
    }
  ],
  "diff": [
    {
      "item": {
        "zh": "DAMEM → CCU",
        "en": "DAMEM → CCU"
      },
      "old": "10/25 imported draft: sixteen AND bits",
      "now": "Current: raw256 → Group MUX128 → sixteen NAND bytes",
      "blocks": [
        "damem",
        "group-mux",
        "ccu"
      ]
    },
    {
      "item": {
        "zh": "CCU 算法",
        "en": "CCU arithmetic"
      },
      "old": "popcount16 << (p+q)",
      "now": "q7..0: A=S7; A=2A-S; result=A-4080",
      "blocks": [
        "ccu"
      ]
    },
    {
      "item": {
        "zh": "更新次數",
        "en": "Accepted updates"
      },
      "old": "64/dot,512/job",
      "now": "8/dot,64/job; elapsed clocks include all memory phases",
      "blocks": [
        "controller"
      ]
    },
    {
      "item": {
        "zh": "Capture 寬度",
        "en": "Capture widths"
      },
      "old": "CI DATA16; RET_HOLD16",
      "now": "CI DATA128 (+112 bits); RET_HOLD128 (+112 bits)",
      "blocks": [
        "cim-interface",
        "wl-driver"
      ]
    },
    {
      "item": {
        "zh": "位址/控制",
        "en": "Address/control"
      },
      "old": "slot → q0..7 → p0..7; column={g,p}",
      "now": "slot → q7..0; select full group g, no P_REG",
      "blocks": [
        "agu"
      ]
    },
    {
      "item": {
        "zh": "保留的新版部分",
        "en": "Newer parts retained"
      },
      "old": "Single-CLK serial;25-state controller;CI",
      "now": "Unchanged structure; ready/valid metadata revised for word planes",
      "blocks": [
        "serial",
        "controller",
        "cim-interface"
      ]
    }
  ],
  "mapping": [
    {
      "old": "spi.js",
      "oldOwner": "Jiawei",
      "now": [
        "serial",
        "config-status"
      ]
    },
    {
      "old": "sequencer.js, fsm.js",
      "oldOwner": "Jiawei",
      "now": [
        "controller",
        "agu",
        "postproc",
        "output-buffer"
      ]
    },
    {
      "old": "—",
      "oldOwner": "—",
      "now": [
        "input-buffer",
        "formatter",
        "cim-interface"
      ]
    },
    {
      "old": "wl-driver.js + pulse-gen.js",
      "oldOwner": "Irene + Hans",
      "now": [
        "wl-driver"
      ]
    },
    {
      "old": "weight-sram.js",
      "oldOwner": "Alex",
      "now": [
        "weight-sram"
      ]
    },
    {
      "old": "ccu.js",
      "oldOwner": "Ana",
      "now": [
        "ccu"
      ]
    },
    {
      "old": "result-buffer.js",
      "oldOwner": "Hans",
      "now": [],
      "note": {
        "zh": "拿掉",
        "en": "Removed"
      }
    },
    {
      "old": "domem.js",
      "oldOwner": "Hans",
      "now": [
        "domem"
      ]
    },
    {
      "old": "padframe.js",
      "oldOwner": "Hans",
      "now": [
        "padframe"
      ]
    },
    {
      "old": "puf.js, ascon.js",
      "oldOwner": "Alex, Jiawei",
      "now": [
        "puf",
        "ascon"
      ],
      "note": {
        "zh": "10/30 確認做安全功能；ASCON 改給 Alex",
        "en": "Security confirmed 10/30; ASCON moved to Alex"
      }
    },
    {
      "old": "DAMEM + Group MUX",
      "oldOwner": "Irene (+ Ana)",
      "now": [
        "damem",
        "group-mux"
      ]
    }
  ],
  "mappingNote": {
    "zh": "Group MUX 由 Irene + Ana；05/06/07 在 10/30 分配給 Jiawei（07 在 11/08 改由 Ana），ASCON 給 Alex；其他分工保留。",
    "en": "Group MUX: Irene + Ana; 05/06/07 assigned to Jiawei (07 moved to Ana on 11/08) and ASCON to Alex on 10/30; other ownership retained."
  },
  "open": [
    {
      "zh": "128-bit capture/load、restoration、有效視窗和資料路由待電路驗證。",
      "en": "Verify128-bit capture/loading, restoration, valid windows and routing electrically."
    },
    {
      "zh": "DOMEM cell 還沒選",
      "en": "DOMEM cell not chosen"
    },
    {
      "zh": "三種 cell 的電晶體接法和時序要驗證",
      "en": "Verify transistor wiring and timing of the three cells"
    },
    {
      "zh": "客製邊界的訊號合約、有負載的時序",
      "en": "Custom-boundary signal contract, loaded timing"
    },
    {
      "zh": "後處理公式、數值範圍、負責人",
      "en": "Post-processing formula, numeric limits, owners"
    },
    {
      "zh": "最後合成一份 Word 文件（還沒有）",
      "en": "One consolidated Word document (not yet)"
    }
  ],
  "schedule": [
    {
      "date": "10/30",
      "what": {
        "zh": "安全功能：GO",
        "en": "Security: GO"
      },
      "key": true
    },
    {
      "date": "11/06",
      "what": {
        "zh": "書面 outline ✓ 完成",
        "en": "Written outline ✓ done"
      },
      "key": true
    },
    {
      "date": "11/13",
      "what": {
        "zh": "cell＋模擬",
        "en": "Cells + sim"
      }
    },
    {
      "date": "11/20",
      "what": {
        "zh": "報告／schematic",
        "en": "Talk / schematic"
      }
    },
    {
      "date": "11/27",
      "what": {
        "zh": "cell layout",
        "en": "Cell layout"
      }
    },
    {
      "date": "≈12/04",
      "what": {
        "zh": "完整 layout",
        "en": "Full layout"
      }
    },
    {
      "date": "≈12/22",
      "what": {
        "zh": "期末＋DRC／LVS",
        "en": "Final + DRC/LVS"
      }
    }
  ],
  "scheduleSrc": {
    "zh": "來源：Irene 的 final-project.md；以課程公告為準。",
    "en": "From Irene’s final-project.md; course announcements win."
  },
  "notes": [
    {
      "zh": "10/25 是歷史草案；10/26 word-parallel 決定優先。",
      "en": "10/25 is historical; the10/26 word-parallel decision takes precedence."
    },
    {
      "zh": "03/04/07/08 舊圖不代表新版 capture 寬度；文字與 code template 已更新。",
      "en": "Older03/04/07/08 drawings do not define revised capture widths; current descriptions/code templates take precedence."
    },
    {
      "zh": "圖源和簡圖由 tools/sync-arch.js 同步。",
      "en": "tools/sync-arch.js synchronizes diagram copies."
    }
  ]
});
