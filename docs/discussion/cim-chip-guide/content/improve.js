// 改善與實驗 ｜ Improvements and experiments
// 10/25 起：MVP 照 Irene 的基準；下面的「改善」都是 MVP 跑通之後才考慮的延伸（Irene 明確不放進 MVP）。
// From 10/25: the MVP follows Irene's baseline; the "improvements" below are extensions for after the MVP works
// (Irene explicitly keeps them out of the MVP).
// preset 會把時序模擬器切到對應設定 ｜ preset switches the timing simulator to matching settings
CIM.set('improve', {
  question: {
    zh: '能不能做出一顆完整、可驗證的小晶片：用真正的 SRAM bitcell 做乘法、旁邊的數位電路做累加，算出 bit-exact 的內積，並走完 padframe 和 DRC／LVS？',
    en: 'Can we build a complete, verifiable small chip that computes bit-exact dot products with genuine SRAM-bitcell multiplication and nearby digital accumulation, all the way through padframe and DRC/LVS?'
  },
  items: [
    { title: { zh: '權重 plane 給兩個輸入共用（兩個 ACC）', en: 'Share each weight plane with both inputs (two ACCs)' },
      what: { zh: '迴圈改成 j → q →（g, p）：每個權重 row 只讀一次，給 g = 0、1 都用，CCU 要兩個累加器，寫回兩個 slot。', en: 'Loop j → q → (g, p): each weight row is read once for g = 0 and 1; the CCU needs two accumulators and writes back two slots.' },
      cost: { zh: '多一個 ACC32、controller／AGU 改迴圈、DOMEM 寫回順序改變。Irene 刻意**不**放進 MVP。', en: 'One more ACC32, new controller/AGU loops, different write-back order. Irene deliberately keeps it **out** of the MVP.' },
      gain: { zh: '權重讀取 64 → 32 次；記憶體 phase 越長省越多。', en: 'Weight reads drop 64 → 32; the longer the memory phases, the bigger the saving.' },
      preset: { reuse: true },
      btn: { zh: '在時序模型裡看（延伸）', en: 'Try it in the timing model (extension)' } },
    { title: { zh: '載入下一筆輸入時同時運算', en: 'Load the next inputs while computing' },
      what: { zh: '真的用兩個 input bank 做 ping-pong：job N 在算時，主機把 job N+1 的 32 個 byte 寫進另一個 bank。', en: 'Use the two input banks as a real ping-pong: while job N computes, the host writes job N+1’s 32 bytes into the other bank.' },
      cost: { zh: 'bank 擁有權和仲裁要驗證；每個 bank 自己的 count／valid；controller 要允許 job 中的 LOAD_X。', en: 'Verified bank ownership and arbitration; per-bank count/valid; the controller must allow LOAD_X during a job.' },
      gain: { zh: '藏住每個 job 的 LOAD_X 時間（32 筆 serial 交易）。', en: 'Hides each job’s LOAD_X time (32 serial transactions).' },
      preset: null,
      btn: { zh: '看整顆晶片的時間', en: 'See whole-chip time' } },
    { title: { zh: '32 項以上的內積（DOMEM 舊和回填）', en: 'Dot products longer than 16 (DOMEM old-sum seed)' },
      what: { zh: 'DOCX §5 原本有 DOMEM → CCU 的部分和回填：讀完整的低／高一對、acc_load 到 ACC，再加下一段 16 項。', en: 'DOCX §5 had the DOMEM → CCU partial-sum return: read a complete low/high pair, acc_load it into ACC, then add the next 16 terms.' },
      cost: { zh: '新的 controller 狀態（SEED、FIRST／CONTINUE／LAST）、溢位語意、更多驗證。', en: 'New controller states (SEED, FIRST/CONTINUE/LAST), overflow semantics, more verification.' },
      gain: { zh: '支援更長的層；N ≤ 32 時 raw sum 仍在 signed32 內。', en: 'Longer layers; for N ≤ 32 the raw sum still fits signed32.' },
      preset: null,
      btn: { zh: '看 CCU 的範圍', en: 'See the CCU range' }, block: 'ccu' },
    { title: { zh: '必要時加局部脈衝整形', en: 'Local pulse shaping if needed' },
      what: { zh: '如果找不到一個共同 Tclk＋整數 phase 數能同時滿足最小和最大視窗，只在需要的路徑加最小的脈衝整形。', en: 'If no common Tclk + integer phase counts meet both minimum and maximum windows, add the smallest pulse shaping only on the path that needs it.' },
      cost: { zh: '要另外量和驗證；不能拿來掩蓋太短的最大視窗。', en: 'Its own characterization and verification; never a cover for a too-short maximum window.' },
      gain: { zh: '讓時序收斂，不必全部放慢 clock。', en: 'Closes timing without slowing every operation.' },
      preset: { access: 3, sense: 2, reuse: false },
      btn: { zh: '看 ACCESS = 3 的影響', en: 'See ACCESS = 3' } }
  ],
  experiments: [
    { title: { zh: 'Bit-exact raw sum（含隨機 stall）', en: 'Bit-exact raw sums (with random stalls)' },
      measure: { zh: '獨立打包權重／輸入，跑 16 個 DAMEM 載入、512 次更新、8 個成對寫入，比對 DOMEM 裡的 raw sum 和直接相乘的答案；插入隨機 stall 結果不能變。', en: 'Pack weights/inputs independently, run 16 DAMEM loads, 512 updates and 8 paired writes, and compare DOMEM raw sums with direct multiplication; random stalls must not change them.' },
      note: { zh: '數學檢查（120 個 job／960 個 dot）已經過，但那不是 RTL 或電路證據。', en: 'The math audit (120 jobs / 960 dots) passed, but it is not RTL or circuit evidence.' },
      buttons: [ { label: { zh: '逐拍看 CCU', en: 'Step through the CCU' }, jump: '#w-stepper' } ] },
    { title: { zh: '三個計數器對 testbench', en: 'Three counters vs. the testbench' },
      measure: { zh: 'CYCLE_COUNT、MAC_COUNT（= 128）、STALL_COUNT 和 testbench 獨立數的 clock 一致；插入等待時 STALL 增加、MAC 不變。', en: 'CYCLE_COUNT, MAC_COUNT (= 128) and STALL_COUNT match an independent testbench count; inserted waits raise STALL but not MAC.' },
      note: { zh: '核心時間（START → DONE）和主機傳輸時間分開報。', en: 'Report core time (START → DONE) and host transfer time separately.' },
      buttons: [ { label: { zh: '基準', en: 'Baseline' }, preset: { reuse: false, prep: 1, gap: 1, access: 1, sense: 1, release: 1, recover: 1 } }, { label: { zh: '慢記憶體', en: 'Slow memory' }, preset: { reuse: false, prep: 2, access: 3, sense: 2, recover: 2 } } ] },
    { title: { zh: 'Clock／phase 數可行性', en: 'Clock / phase-count feasibility' },
      measure: { zh: '量 B08 表裡每一項（含最小和最大視窗），解出共同 Tclk 和每個 phase 的整數 clock 數；用時序模型看對 job 總拍數的影響。', en: 'Measure every B08 table entry (minimum and maximum windows), solve a common Tclk and integer clocks per phase, and use the timing model to see the effect on job clocks.' },
      note: { zh: '拍數少不等於比較快：要乘上 Tclk，而 Tclk 也受記憶體視窗限制。', en: 'Fewer clocks is not faster by itself: multiply by Tclk, which the memory windows also limit.' },
      buttons: [ { label: { zh: '看 phase 滑桿', en: 'Open the phase sliders' }, jump: '#timing' } ] }
  ]
});
