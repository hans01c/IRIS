# 65nm 安全 CIM 晶片導覽（ECE1388）｜ 65nm Secure CIM Chip Guide (ECE1388)

一頁網頁，列出每個區塊要做什麼：layout 草圖、要寫的程式、要交出的檔案。每個區塊一個檔案，負責人自己改，push 就更新，不用 PR。

One page that lists what each block needs: a layout sketch, code to write, and files to hand in. Each block has its own file; owners edit and push, no pull requests.

## 怎麼看 ｜ How to view

- **自己電腦**：`git pull` 後雙擊這個資料夾的 `index.html`。
  **Locally**: after `git pull`, double-click `index.html` in this folder.
- **共用網址**：repo 管理員開一次 GitHub Pages（見下面），之後每次 push 自動更新。
  **Shared link**: a repo admin turns on GitHub Pages once (below); it then updates on every push.

## 誰負責哪個檔案 ｜ Who owns which file

| 成員 Member | 檔案 Files |
|---|---|
| Alex | `blocks/weight-sram.js`, `blocks/puf.js` |
| Irene | `blocks/wl-driver.js`, `blocks/damem.js`, `blocks/group-mux.js`（和 Ana 共用 / shared with Ana） |
| Ana | `blocks/ccu.js`, `blocks/group-mux.js` |
| Hans | `blocks/result-buffer.js`, `blocks/domem.js`, `blocks/pulse-gen.js`, `blocks/padframe.js` |
| Jiawei | `blocks/ascon.js`, `blocks/sequencer.js`, `blocks/spi.js`, `content/fsm.js` |

## 怎麼更新 ｜ How to update

1. 在網頁上自己的區塊按 **在 GitHub 編輯**（或在 GitHub 打開 `blocks/<你的區塊>.js` 按鉛筆）。
   Click **Edit on GitHub** in your block (or open `blocks/<your block>.js` on GitHub and click the pencil).
2. 做完一項工作，把 `done: false` 改成 `done: true`；順便改 `stage` 和 `updated`。
   When a task is done, change `done: false` to `done: true`; update `stage` and `updated`.
3. **Commit changes…** → **Commit directly to the main branch**。
4. 用 git 的話：在 repo 根目錄 `git pull` → 改 → `git add -A` → `git commit -m "..."` → `git push`。
   With git, from the repo root: `git pull` → edit → `git add -A` → `git commit -m "..."` → `git push`.

改壞了：頁面最上面會出現紅框寫出是哪個檔案；用 GitHub 上那個檔案的 **History** 還原。想先檢查：在這個資料夾執行 `node tools/check.js`。
Broke something? A red box at the top names the file; restore it from the file’s **History** on GitHub. Optional check: `node tools/check.js` in this folder.

## 開啟 GitHub Pages（只做一次，要 repo 管理員）｜ Turn on GitHub Pages (once, repo admin)

1. 先看 **Settings → Pages**，如果 repo 已經在用 Pages，先和大家確認。
   Check **Settings → Pages** first; if Pages is already in use, agree with the team.
2. 在 repo 根目錄 ｜ From the repo root:
   ```bash
   mkdir -p .github/workflows
   cp docs/discussion/cim-chip-guide/tools/guide-pages.yml .github/workflows/guide-pages.yml
   git add .github/workflows/guide-pages.yml
   git commit -m "ci: publish the chip guide to GitHub Pages"
   git push
   ```
3. **Settings → Pages** → Source 選 **GitHub Actions**。
4. **Actions** 分頁 → **guide-pages** → **Run workflow**。約一分鐘後網址出現在 Pages 頁面，格式是 `https://<擁有者>.github.io/<repo 名稱>/`。
   **Actions** → **guide-pages** → **Run workflow**. The address appears on the Pages screen, like `https://<owner>.github.io/<repo>/`.

- 只會公開這個資料夾；網站是公開的，知道網址的人都看得到。 Only this folder is published, and the site is public.
- 私人 repo 要開 Pages，擁有者要有付費方案（Pro、Team 或 Enterprise）。沒有的話，就請大家在自己電腦打開 `index.html`。
  Pages on a private repo needs a paid plan for the owner. Without one, everyone opens `index.html` locally.
- 網址確定後，可以填進 `content/config.js` 的 `site`。 Put the final address in `site` in `content/config.js`.

## 區塊檔怎麼寫 ｜ Block file format

看 `blocks/_template.js` ｜ See `blocks/_template.js`.

| 欄位 Field | 用途 Purpose |
|---|---|
| `tasks` | 要做什麼，`done: true` 會打勾 ｜ what to do; `done: true` ticks it |
| `deliver` | 要交出的檔案 ｜ files to hand in |
| `questions` | 還要確認的事 ｜ things still to confirm |
| `floorplan` | layout 草圖：方塊和接腳位置 ｜ layout sketch: boxes and pins |
| `code` | 程式骨架 ｜ code skeleton |
| `about` | 怎麼運作（頁面上預設收起）｜ how it works (folded by default) |
| `signals` | 介面訊號，會進「所有訊號」表 ｜ interface signals, collected into the signal table |
| `params` | 時序模擬器的預設值，例如 `twr` ｜ timing-simulator defaults, e.g. `twr` |

新增區塊：複製 `blocks/_template.js`，把 id 加進 `content/config.js` 的 `blocks`；要出現在架構圖上，再在 `site/app.js` 的 `GEO` 加位置。
New block: copy `blocks/_template.js` and add its id to `blocks` in `content/config.js`; to show it in the diagram, add a position to `GEO` in `site/app.js`.

`node tools/build.js` 會產生 `dist/cim-guide.html`，一個檔案就能寄給別人。頁面上的拍數都是可調參數的估算，不是電路結果。
`node tools/build.js` writes `dist/cim-guide.html`, one file you can send anywhere. Cycle counts on the page are model estimates, not circuit results.
