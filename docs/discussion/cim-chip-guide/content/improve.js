// Updated for the 2026-10-26 word-parallel baseline.
CIM.set("improve",{
  "question": {
    "zh": "能不能做出一顆完整、可驗證的小晶片：用真正的 SRAM bitcell 做乘法、旁邊的數位電路做累加，算出 bit-exact 的內積，並走完 padframe 和 DRC／LVS？",
    "en": "Can we build a complete, verifiable small chip that computes bit-exact dot products with genuine SRAM-bitcell multiplication and nearby digital accumulation, all the way through padframe and DRC/LVS?"
  },
  "items": [
    {
      "title": {
        "zh": "權重 plane 給兩個輸入共用（兩個 ACC）",
        "en": "Share each weight plane with both inputs (two ACCs)"
      },
      "what": {
        "zh": "j→q7..0→g；每個 plane 給兩組使用，兩個 raw accumulator 各自修正一次。",
        "en": "Loop j→q7..0→g; share each plane between groups, two raw accumulators each corrected once."
      },
      "cost": {
        "zh": "多一個 ACC32、controller／AGU 改迴圈、DOMEM 寫回順序改變。Irene 刻意**不**放進 MVP。",
        "en": "One more ACC32, new controller/AGU loops, different write-back order. Irene deliberately keeps it **out** of the MVP."
      },
      "gain": {
        "zh": "權重讀取 64 → 32 次；記憶體 phase 越長省越多。",
        "en": "Weight reads drop 64 → 32; the longer the memory phases, the bigger the saving."
      },
      "preset": {
        "reuse": true
      },
      "btn": {
        "zh": "在時序模型裡看（延伸）",
        "en": "Try it in the timing model (extension)"
      }
    },
    {
      "title": {
        "zh": "載入下一筆輸入時同時運算",
        "en": "Load the next inputs while computing"
      },
      "what": {
        "zh": "真的用兩個 input bank 做 ping-pong：job N 在算時，主機把 job N+1 的 32 個 byte 寫進另一個 bank。",
        "en": "Use the two input banks as a real ping-pong: while job N computes, the host writes job N+1’s 32 bytes into the other bank."
      },
      "cost": {
        "zh": "bank 擁有權和仲裁要驗證；每個 bank 自己的 count／valid；controller 要允許 job 中的 LOAD_X。",
        "en": "Verified bank ownership and arbitration; per-bank count/valid; the controller must allow LOAD_X during a job."
      },
      "gain": {
        "zh": "藏住每個 job 的 LOAD_X 時間（32 筆 serial 交易）。",
        "en": "Hides each job’s LOAD_X time (32 serial transactions)."
      },
      "preset": null,
      "btn": {
        "zh": "看整顆晶片的時間",
        "en": "See whole-chip time"
      }
    },
    {
      "title": {
        "zh": "32 項以上的內積（DOMEM 舊和回填）",
        "en": "Dot products longer than 16 (DOMEM old-sum seed)"
      },
      "what": {
        "zh": "較長內積要先各自修正每段16項，再加完整的已修正結果；不可把舊 sum 當作 raw recurrence 的 A。",
        "en": "For longer dots, correct each16-term segment and add corrected sums; never seed the raw recurrence A with an already-corrected partial sum."
      },
      "cost": {
        "zh": "新的 controller 狀態（SEED、FIRST／CONTINUE／LAST）、溢位語意、更多驗證。",
        "en": "New controller states (SEED, FIRST/CONTINUE/LAST), overflow semantics, more verification."
      },
      "gain": {
        "zh": "支援更長的層；N ≤ 32 時 raw sum 仍在 signed32 內。",
        "en": "Longer layers; for N ≤ 32 the raw sum still fits signed32."
      },
      "preset": null,
      "btn": {
        "zh": "看 CCU 的範圍",
        "en": "See the CCU range"
      },
      "block": "ccu"
    },
    {
      "title": {
        "zh": "必要時加局部脈衝整形",
        "en": "Local pulse shaping if needed"
      },
      "what": {
        "zh": "如果找不到一個共同 Tclk＋整數 phase 數能同時滿足最小和最大視窗，只在需要的路徑加最小的脈衝整形。",
        "en": "If no common Tclk + integer phase counts meet both minimum and maximum windows, add the smallest pulse shaping only on the path that needs it."
      },
      "cost": {
        "zh": "要另外量和驗證；不能拿來掩蓋太短的最大視窗。",
        "en": "Its own characterization and verification; never a cover for a too-short maximum window."
      },
      "gain": {
        "zh": "讓時序收斂，不必全部放慢 clock。",
        "en": "Closes timing without slowing every operation."
      },
      "preset": {
        "access": 3,
        "sense": 2,
        "reuse": false
      },
      "btn": {
        "zh": "看 ACCESS = 3 的影響",
        "en": "See ACCESS = 3"
      }
    }
  ],
  "experiments": [
    {
      "title": {
        "zh": "Bit-exact raw sum（含隨機 stall）",
        "en": "Bit-exact raw sums (with random stalls)"
      },
      "measure": {
        "zh": "16 DAMEM loads、64 accepted128-bit word updates、8 paired writes；隨機 stall 不應改變 raw sum。",
        "en": "Run16 DAMEM loads,64 accepted128-bit word updates and8 paired writes; random stalls must not alter the corrected raw sums."
      },
      "note": {
        "zh": "用目前 tools/check.js 的獨立 dot reference 檢查；不是 RTL／電路證據。",
        "en": "Use the current tools/check.js independent dot references; this is not RTL or circuit evidence."
      },
      "buttons": [
        {
          "label": {
            "zh": "逐拍看 CCU",
            "en": "Step through the CCU"
          },
          "jump": "#w-stepper"
        }
      ]
    },
    {
      "title": {
        "zh": "三個計數器對 testbench",
        "en": "Three counters vs. the testbench"
      },
      "measure": {
        "zh": "CYCLE_COUNT、MAC_COUNT（= 128）、STALL_COUNT 和 testbench 獨立數的 clock 一致；插入等待時 STALL 增加、MAC 不變。",
        "en": "CYCLE_COUNT, MAC_COUNT (= 128) and STALL_COUNT match an independent testbench count; inserted waits raise STALL but not MAC."
      },
      "note": {
        "zh": "核心時間（START → DONE）和主機傳輸時間分開報。",
        "en": "Report core time (START → DONE) and host transfer time separately."
      },
      "buttons": [
        {
          "label": {
            "zh": "基準",
            "en": "Baseline"
          },
          "preset": {
            "reuse": false,
            "prep": 1,
            "gap": 1,
            "access": 1,
            "sense": 1,
            "release": 1,
            "recover": 1
          }
        },
        {
          "label": {
            "zh": "慢記憶體",
            "en": "Slow memory"
          },
          "preset": {
            "reuse": false,
            "prep": 2,
            "access": 3,
            "sense": 2,
            "recover": 2
          }
        }
      ]
    },
    {
      "title": {
        "zh": "Clock／phase 數可行性",
        "en": "Clock / phase-count feasibility"
      },
      "measure": {
        "zh": "量 B08 表裡每一項（含最小和最大視窗），解出共同 Tclk 和每個 phase 的整數 clock 數；用時序模型看對 job 總拍數的影響。",
        "en": "Measure every B08 table entry (minimum and maximum windows), solve a common Tclk and integer clocks per phase, and use the timing model to see the effect on job clocks."
      },
      "note": {
        "zh": "拍數少不等於比較快：要乘上 Tclk，而 Tclk 也受記憶體視窗限制。",
        "en": "Fewer clocks is not faster by itself: multiply by Tclk, which the memory windows also limit."
      },
      "buttons": [
        {
          "label": {
            "zh": "看 phase 滑桿",
            "en": "Open the phase sliders"
          },
          "jump": "#timing"
        }
      ]
    }
  ]
});
