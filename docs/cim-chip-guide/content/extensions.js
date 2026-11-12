// Updated for the 2026-10-26 word-parallel baseline.
CIM.set("extensions",[
  {
    "when": "v1",
    "name": {
      "zh": "安全功能（PUF 金鑰＋ASCON 解密）",
      "en": "Security (PUF key + ASCON decryption)"
    },
    "gain": {
      "zh": "權重在晶片外一直是密文；被改過的權重不會被用。**10/30 確認放回 v1**。",
      "en": "Weights stay encrypted off-chip; tampered weights are never used. **Confirmed for v1 on 10/30.**"
    },
    "cost": {
      "zh": "PUF 模式、PUF 控制、ASCON、開機與解密狀態、serial／CSR 新命令與暫存器、TEST 要鎖。",
      "en": "PUF mode, PUF control, ASCON, boot/decrypt states, new serial commands and CSR registers, locked TEST."
    }
  },
  {
    "when": "v1",
    "name": {
      "zh": "Scan chain 覆蓋與 SRAM 測試",
      "en": "Scan coverage and SRAM test"
    },
    "gain": {
      "zh": "TEST_SCAN 已在 serial 裡；Block 15 review 決定 chain 覆蓋哪些暫存器。",
      "en": "TEST_SCAN already exists in serial; the Block 15 review decides which registers the chain covers."
    },
    "cost": {
      "zh": "SRAM 還是要用真的記憶體操作測；scan 不能用來暫停類比操作。",
      "en": "SRAMs still need real memory operations; scan must never pause an analog operation."
    }
  },
  {
    "when": "v1",
    "name": {
      "zh": "raw sum debug 讀出",
      "en": "Raw-sum debug readback"
    },
    "gain": {
      "zh": "可以直接比對 8 個 S32，不用只看後處理的 byte。",
      "en": "Compare the eight S32 sums directly instead of only processed bytes."
    },
    "cost": {
      "zh": "要新的命令或 CSR 窗口；目前**沒有同意**，先用 testbench 階層觀察。",
      "en": "Needs a new command or CSR window; **not agreed**—use hierarchical testbench observation for now."
    }
  },
  {
    "when": "circuit",
    "name": {
      "zh": "局部脈衝整形",
      "en": "Local pulse shaping"
    },
    "gain": {
      "zh": "clock 計數的 phase 解不出可行時序時的備案（Irene 已授權）。",
      "en": "Fallback if clock-counted phases cannot meet timing (authorized by Irene)."
    },
    "cost": {
      "zh": "要另外量測；只加在需要的路徑。",
      "en": "Separate characterization; only on the path that needs it."
    }
  },
  {
    "when": "circuit",
    "name": {
      "zh": "每個 DOUT 加 restoring buffer",
      "en": "Restoring buffer per DOUT"
    },
    "gain": {
      "zh": "9T 的 DOUT 不夠全擺幅時讓選擇器可靠（反相 Group MUX 本身已是一級有驅動力的閘）。",
      "en": "Makes the selectors reliable if the 9T DOUT is not full swing (the inverting Group MUX is already one driving gate stage)."
    },
    "cost": {
      "zh": "256 個通道的面積和能量，要重新評估可行性。",
      "en": "256 channels of area and energy; feasibility must be re-checked."
    }
  },
  {
    "when": "circuit",
    "name": {
      "zh": "不反相 Group MUX ＋ AND 版 CCU",
      "en": "Non-inverting Group MUX + AND-domain CCU"
    },
    "gain": {
      "zh": "CCU 不用最後的 −4080；速度和現在一樣（作者也說兩種做法對效率的影響可以忽略）。",
      "en": "The CCU drops the final −4080; same speed as now (the author also says the efficiency impact is negligible)."
    },
    "cost": {
      "zh": "不反相又要有驅動力的 mux 每 bit 要多一級反相器（8 → 10 顆電晶體），不然就是沒有驅動力的 TG mux；CCU 改成 q7 減、q6～q0 加。",
      "en": "A non-inverting mux that still drives needs an extra inverter per bit (8 → 10 transistors), or else a TG mux that does not drive; the CCU changes to subtract at q7 and add at q6..q0."
    }
  },
  {
    "when": "circuit",
    "name": {
      "zh": "自畫 16T 全加器 CCU",
      "en": "Custom 16T full-adder CCU"
    },
    "gain": {
      "zh": "論文 Fig. 9 的做法，可能省功耗／面積。",
      "en": "Paper Fig. 9’s approach; may save power/area."
    },
    "cost": {
      "zh": "要驗證過的 FA cell、驅動、layout、抽出時序；MVP 已選合成 Verilog。",
      "en": "Needs a verified FA cell, drive, layout and extracted timing; the MVP chose synthesized Verilog."
    }
  },
  {
    "when": "circuit",
    "name": {
      "zh": "DOMEM 換成 read-isolated 1R/1W cell",
      "en": "Read-isolated 1R/1W DOMEM cell"
    },
    "gain": {
      "zh": "讀取不擾動儲存節點。",
      "en": "Reads do not disturb the stored node."
    },
    "cost": {
      "zh": "和論文 Fig. 4(b) 不同；bitline／sense／驗證要改。DOMEM cell 還沒定。",
      "en": "Differs from paper Fig. 4(b); bitlines/sensing/validation change. The DOMEM cell is still open."
    }
  },
  {
    "when": "later",
    "name": {
      "zh": "權重 plane 跨輸入重用（兩個 ACC）",
      "en": "Weight-plane reuse across inputs (two ACCs)"
    },
    "gain": {
      "zh": "權重讀取 64 → 32；模型估計 job 9.73 → 7.93 µs，一次推論（權重已在晶片上）30.1 → 28.1 µs。",
      "en": "Weight reads 64 → 32; the model estimates a job at 9.73 → 7.93 µs and one inference (weights on chip) at 30.1 → 28.1 µs."
    },
    "cost": {
      "zh": "多一個 ACC32（約 +300 µm²，估計）、迴圈和寫回順序改變；Irene 刻意不放進 MVP。",
      "en": "Another ACC32 (about +300 µm², estimated), new loops and write-back order; Irene keeps it out of the MVP."
    }
  },
  {
    "when": "later",
    "name": {
      "zh": "兩個 CCU、不用 Group MUX",
      "en": "Two CCUs, no Group MUX"
    },
    "gain": {
      "zh": "DAMEM 每次算出的 256 個乘積都用到（DAMEM 計算 64 → 32 次）；模型估計 job 9.73 → 6.17 µs，一次推論 30.1 → 26.2 µs。",
      "en": "All 256 products of each DAMEM compute are used (DAMEM computes 64 → 32); the model estimates a job at 9.73 → 6.17 µs and one inference at 30.1 → 26.2 µs."
    },
    "cost": {
      "zh": "多約 8,000 µm²（填充率約 72% → 82%，估計）；RET_HOLD 和 CI DATA 變 256 bit，controller 和 floorplan 要改；一次推論大部分時間在 serial 傳輸，所以整體只快約 13%。",
      "en": "About +8,000 µm² (fill about 72% → 82%, estimated); RET_HOLD and CI DATA grow to 256 bits, and the controller and floorplan change; most of an inference is serial transfer, so the whole is only about 13% faster."
    }
  },
  {
    "when": "later",
    "name": {
      "zh": "ping-pong 載入與運算重疊",
      "en": "Overlapped ping-pong load/compute"
    },
    "gain": {
      "zh": "藏住每個 job 的輸入傳輸時間。",
      "en": "Hides each job’s input transfer."
    },
    "cost": {
      "zh": "bank 擁有權／仲裁驗證；每個 bank 自己的 valid。",
      "en": "Bank ownership/arbitration verification; per-bank valid."
    }
  },
  {
    "when": "later",
    "name": {
      "zh": "32 項以上（DOMEM 舊和回填）",
      "en": "Longer than 16 terms (DOMEM old-sum seed)"
    },
    "gain": {
      "zh": "支援更長的層。",
      "en": "Longer layers."
    },
    "cost": {
      "zh": "acc_load、FIRST／CONTINUE／LAST、溢位語意。",
      "en": "acc_load, FIRST/CONTINUE/LAST, overflow semantics."
    }
  },
  {
    "when": "later",
    "name": {
      "zh": "零 bubble 寫回（結果緩衝）",
      "en": "Zero-bubble write-back (result buffer)"
    },
    "gain": {
      "zh": "CCU 不用等兩次 DOMEM 寫入就能開始下一個 dot。",
      "en": "The CCU starts the next dot without waiting for both DOMEM writes."
    },
    "cost": {
      "zh": "約 64 個 flip-flop；共用 CI DATA_REG 的假設要重新檢查。",
      "en": "About 64 flip-flops; the shared CI DATA_REG assumption must be revisited."
    }
  },
  {
    "when": "later",
    "name": {
      "zh": "可調精度、可程式長度、更多 CCU、CPU 模式、電壓縮放",
      "en": "Selectable precision, programmable length, more CCUs, CPU mode, voltage scaling"
    },
    "gain": {
      "zh": "更接近論文的通用處理器。",
      "en": "Closer to the paper’s general-purpose processor."
    },
    "cost": {
      "zh": "都在 Irene 第一版範圍之外；先把 MVP 的記憶體驗證放在關鍵路徑。",
      "en": "All outside Irene’s first implementation; keep MVP memory validation on the critical path first."
    }
  },
  {
    "when": "research",
    "name": {
      "zh": "載入與運算排程",
      "en": "Load and compute scheduling"
    },
    "gain": {
      "zh": "直接用 CYCLE／STALL 計數器量等待在哪裡。",
      "en": "Use the CYCLE/STALL counters to see where waiting happens."
    },
    "cost": {
      "zh": "先要 MVP 的計數器跑通。",
      "en": "Needs the MVP counters working first."
    }
  }
]);
