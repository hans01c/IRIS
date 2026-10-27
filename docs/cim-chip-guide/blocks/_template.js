// 新區塊範本：複製成 blocks/<id>.js，再把 <id> 加進 content/config.js 的 blocks 清單。
// New-block template: copy to blocks/<id>.js, then add <id> to the blocks list in content/config.js.
//
// 小提醒 ｜ Tips
// - 每段文字都有 zh 和 en。英文可以先空著，頁面會先顯示中文。
//   Every text has zh and en. English may stay empty; the page falls back to Chinese.
// - 做完一項就把 done 改成 true，頁面會打勾並更新進度。
//   Set done: true when a task is finished; the page ticks it and updates progress.
// - 用反引號標訊號名：`ws_addr` 會顯示成程式字體。
//   Wrap signal names in backticks: `ws_addr` renders as code.
// - 改完執行 node tools/check.js，確認沒有打錯。
//   Run node tools/check.js after editing to catch typos.
CIM.block({
  id: 'my-block',                 // 和檔名相同 ｜ same as the file name
  owner: ['ana'],                 // content/config.js 裡的成員 id ｜ member ids from content/config.js
  kind: 'layout',                 // layout 畫版圖 | rtl 寫程式 | both 兩者都有
  stage: 'plan',                  // plan 規劃中 | design 設計中 | verify 驗證中 | done 完成
  updated: '2026-10-25',          // 最後更新日期 ｜ last edit date
  // ownerFrom: { zh: '負責人是怎麼來的（選填）', en: 'Where the owner came from (optional)' },

  // 對應 Irene 的區塊文件（選填）｜ Link to Irene's block docs (optional)
  // diagram 放 arch/ 裡的檔名；用 node tools/sync-arch.js 從 docs/architecture/ 複製
  // diagram is a file in arch/; copy it from docs/architecture/ with node tools/sync-arch.js
  ref: {
    no: '00', diagram: null, src: 'docs/architecture/00-my-block/',
    status: { zh: '目前做到哪。', en: 'Where it stands.' }
  },
  // 和上一版比改了什麼（選填，會顯示在區塊最上面）｜ What changed since the last version (optional, shown at the top)
  changed: [
    { zh: '改了什麼。', en: 'What changed.' }
  ],
  name:   { zh: '區塊全名', en: 'Full block name' },
  short:  { zh: '短名', en: 'Short name' },
  oneLine: { zh: '一句話說它做什麼。', en: 'One sentence on what it does.' },

  // 要做什麼：直接顯示在最上面 ｜ What to do: shown first
  tasks: [
    { zh: '第一件事。', en: 'First thing.', done: false }
  ],
  // 要交出的東西 ｜ What to hand in
  deliver: [
    { zh: 'GDS、LEF。', en: 'GDS, LEF.' }
  ],
  // 還要確認的事 ｜ Things still to confirm
  questions: [
    { zh: '要確認的事。', en: 'Something to confirm.' }
  ],
  // 表格（選填）：每列的欄數要和 head 一樣；格子可以是字串或 { zh, en } ｜ Tables (optional): each row has as many cells as head; a cell is a string or { zh, en }
  tables: [
    { title: { zh: '表格標題', en: 'Table title' },
      head: [{ zh: '名稱', en: 'Name' }, { zh: '用途', en: 'Purpose' }],
      rows: [['my_reg', { zh: '說明', en: 'Description' }]],
      note: { zh: '表格下的註解（選填）。', en: 'Note under the table (optional).' } }
  ],

  // layout 草圖（kind 是 layout 或 both 時）。座標單位任意，只表示相對位置。
  // Layout sketch (for layout / both). Units are arbitrary; only relative position matters.
  // k: array 陣列 | periph 周邊電路 | logic 邏輯 | io 腳位 | core 核心
  floorplan: {
    w: 300, h: 160,
    boxes: [
      { x: 0, y: 0, w: 300, h: 160, k: 'array', grid: [4, 4], t: { zh: '陣列', en: 'Array' }, s: '4 × 4' }
    ],
    pins: [                       // side: left | right | top | bottom，at: 0–1 沿著那一邊的位置
      { side: 'left', at: 0.5, t: 'my_in[3:0]', dir: 'in' },
      { side: 'right', at: 0.5, t: 'my_out', dir: 'out' }
    ]
  },

  // 要寫的程式（kind 是 rtl 或 both 時）｜ Code to write (for rtl / both)
  // code: `module my_block (...); endmodule`,

  // 怎麼運作：預設收起 ｜ How it works: collapsed by default
  about: [
    { zh: '說明。', en: 'Explanation.' }
  ],
  // widgets: ['bitmap-damem'],   // 放進「怎麼運作」的互動元件，見 tools/check.js 的清單

  // from / to 用區塊 id，或 host、all、pad、tie、csr、srams
  signals: [
    { name: 'my_en', w: '1', from: 'controller', to: 'my-block', zh: '這拍啟動。', en: 'Enable this cycle.' }
  ],
  params: {}                      // 時序模擬器預設值，例如 wl-driver 的 { access: { value: 1, zh: 'ACCESS 拍數', en: 'ACCESS clocks' } }
});
