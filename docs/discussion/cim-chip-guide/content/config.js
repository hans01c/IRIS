// 全站設定 ｜ Site settings
CIM.set('config', {
  course: 'ECE1388',

  // 組裡的 GitHub repo（擁有者/名稱）和分支。用來產生「在 GitHub 編輯」連結。
  // The team's GitHub repo (owner/name) and branch. Used for "Edit on GitHub" links.
  repo: 'hans01c/sram-cim-accelerator',
  branch: 'main',
  // 這個資料夾在 repo 裡的位置 ｜ Where this folder sits in the repo
  path: 'docs/discussion/cim-chip-guide',
  // GitHub Pages 網址（開了 Pages 之後填；留空會自動猜）｜ Pages address (fill in once Pages is on; empty = best guess)
  site: '',

  // github 欄填 GitHub 帳號（不含 @）｜ GitHub usernames, without @
  team: [
    { id: 'alex',   name: 'Alex',   github: '' },
    { id: 'irene',  name: 'Irene',  github: '' },
    { id: 'ana',    name: 'Ana',    github: '12yuuuu' },
    { id: 'hans',   name: 'Hans',   github: '' },
    { id: 'jiawei', name: 'Jiawei', github: '' }
  ],

  // 要載入的區塊檔（blocks/<id>.js）。新增區塊時加在這裡。
  // Block files to load (blocks/<id>.js). Add new blocks here.
  blocks: [
    'weight-sram', 'puf',
    'wl-driver', 'damem', 'group-mux',
    'ccu',
    'result-buffer', 'domem', 'pulse-gen', 'padframe',
    'ascon', 'sequencer', 'spi'
  ]
});
