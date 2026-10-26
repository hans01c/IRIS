// 全站設定 ｜ Site settings
CIM.set('config', {
  course: 'ECE1388',

  // 組裡的 GitHub repo（擁有者/名稱）和分支。用來產生「在 GitHub 編輯」連結。
  // The team's GitHub repo (owner/name) and branch. Used for "Edit on GitHub" links.
  repo: 'hans01c/sram-cim-accelerator',
  branch: 'main',
  // 這個資料夾在 repo 裡的位置 ｜ Where this folder sits in the repo
  path: 'docs/discussion/cim-chip-guide',

  // 架構基準：10/25 起以 Irene 的 docs/architecture（without_security 版本）為準。
  // Architecture baseline: from 10/25 the page follows Irene's docs/architecture (without_security plan).
  baseline: { date: '2026-10-25', by: 'Irene', src: 'docs/architecture/' },

  // github 欄填 GitHub 帳號（不含 @）｜ GitHub usernames, without @
  // tbd = 還沒分配的新區塊 ｜ tbd = new blocks nobody owns yet
  team: [
    { id: 'alex',   name: 'Alex',   github: '' },
    { id: 'irene',  name: 'Irene',  github: '' },
    { id: 'ana',    name: 'Ana',    github: '12yuuuu' },
    { id: 'hans',   name: 'Hans',   github: '' },
    { id: 'jiawei', name: 'Jiawei', github: '' },
    { id: 'tbd',    name: '待分配 TBD', github: '' }
  ],

  // 要載入的區塊檔（blocks/<id>.js），順序 = Irene 的 review 編號 01–15。新增區塊時加在這裡。
  // Block files to load (blocks/<id>.js), in Irene's review order 01–15. Add new blocks here.
  blocks: [
    'serial', 'config-status', 'controller', 'agu',
    'input-buffer', 'formatter', 'cim-interface', 'wl-driver',
    'weight-sram', 'damem', 'ccu', 'domem',
    'postproc', 'output-buffer', 'padframe'
  ],

  // 安全功能 go/no-go：本週畫簡化版 PUF weight SRAM、測電壓能否產生金鑰，再決定 with / without security。
  // 結果出來後把 status 改成 'go' 或 'nogo'（細節在 content/update-1025.js 的 gonogo）。
  // Security go/no-go: this week a simplified PUF weight SRAM is drawn and tested across voltage; then the team
  // decides with or without security. Set status to 'go' or 'nogo' once decided (details: gonogo in content/update-1025.js).
  security: { status: 'pending', due: '2026-11-01', owner: 'alex' },
  // 安全選項的區塊：檔案保留、頁面另外列出；在 go 之前不畫進架構圖、不進訊號表。
  // Security-option blocks: kept and listed separately; not drawn or in the signal table until a go.
  optional: ['puf', 'ascon'],

  // 10/25 合併掉的舊區塊檔（已移到 blocks/archive/）→ 現在由哪些區塊負責。
  // Old block files merged on 10/25 (moved to blocks/archive/) → the blocks that now cover them.
  retired: {
    'spi':           ['serial', 'config-status'],
    'sequencer':     ['controller', 'agu', 'postproc', 'output-buffer'],
    'group-mux':     ['damem'],
    'pulse-gen':     ['wl-driver'],
    'result-buffer': ['ccu', 'cim-interface']
  }
});
