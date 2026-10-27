> **2026-10-26:** Current compute contract is raw256 → Group MUX128 → sixteen-byte CCU, q7→0, result=A−4080. Newer shared-clock serial/controller/CI infrastructure remains. Current final overview: `arch/cim-block-diagram.svg`. Historical 10/25 references do not override this revision.

# 65nm SRAM CIM 晶片導覽（ECE1388）｜ 65nm SRAM CIM Chip Guide (ECE1388)

一頁網頁，列出每個區塊要做什麼：Irene 的區塊圖、layout 草圖、要寫的程式、要交出的檔案。每個區塊一個檔案，負責人自己改，push 就更新，不用 PR。

One page that lists what each block needs: Irene's block drawing, a layout sketch, code to write, and files to hand in. Each block has its own file; owners edit and push, no pull requests.

架構以 Irene 10/25 的 `docs/architecture/`（without security）為準，共16個區塊（含 Group MUX）。PUF 和 ASCON 是「安全選項」，等本週 go/no-go（Alex）決定要不要加回來。

The architecture follows Irene's 10/25 `docs/architecture/` (without security): 16 blocks including Group MUX. PUF and ASCON are a security option, waiting on this week's go/no-go (Alex).

## 怎麼看 ｜ How to view

`git pull` 後雙擊這個資料夾的 `index.html`，不需要伺服器。要寄給別人：`node tools/build.js` 產生單一檔案 `dist/cim-guide.html`。

After `git pull`, double-click `index.html` in this folder; no server needed. To send it to someone: `node tools/build.js` writes one file, `dist/cim-guide.html`.

頁面最上面（和左邊選單）可以切換 **無安全／有安全**：架構圖、區塊、狀態機、訊號和時序都會跟著換。

The switch at the top (and in the side menu) toggles **without / with security**: the diagram, blocks, state machine, signals and timing all follow.

## 誰負責哪個檔案 ｜ Who owns which file

| 成員 Member | 檔案 Files |
|---|---|
| Alex | `blocks/weight-sram.js`；安全選項 go/no-go：`blocks/puf.js` ｜ security go/no-go: `blocks/puf.js` |
| Irene | `blocks/damem.js`, `blocks/wl-driver.js`（和 Hans 共用 / shared with Hans） |
| Ana | `blocks/ccu.js` |
| Hans | `blocks/domem.js`, `blocks/padframe.js`, `blocks/wl-driver.js` |
| Jiawei | `blocks/serial.js`, `blocks/config-status.js`, `blocks/controller.js`, `blocks/agu.js`, `blocks/postproc.js`, `blocks/output-buffer.js`, `content/fsm.js`；安全選項 / security option: `blocks/ascon.js` |
| 待分配 TBD | `blocks/input-buffer.js`, `blocks/formatter.js`, `blocks/cim-interface.js` |

負責人先沿用舊檔案的分工（每個區塊的 `ownerFrom` 寫了來源），組內確認後直接改 `owner`。
Owners carry over from the old files (each block's `ownerFrom` says where from); change `owner` once the team agrees.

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

## Irene 的區塊圖 ｜ Irene's drawings

`arch/` 是 `docs/architecture/NN-name/*.svg` 的複本，讓這個資料夾自己就看得到圖（單一檔案版也包含）。Irene 改圖之後，在這個資料夾執行：

`arch/` holds copies of `docs/architecture/NN-name/*.svg` so this folder (and the single-file build) shows them on its own. After Irene updates a drawing, run here:

```bash
node tools/sync-arch.js
```

`node tools/check.js` 發現 `arch/` 和 `docs/architecture/` 不一樣時會提醒。
`node tools/check.js` warns when `arch/` and `docs/architecture/` differ.

## 安全選項和舊檔案 ｜ Security option and old files

- `content/config.js` 的 `security` 記錄 go/no-go 的狀態（`pending`、`go`、`nogo`）、日期和負責人；`optional` 列出 `puf`、`ascon`，頁面上會標成「安全選項」。
  `security` in `content/config.js` holds the go/no-go status (`pending`, `go`, `nogo`), date and owner; `optional` lists `puf` and `ascon`, shown as the security option.
- 決定 go：把 `security.status` 改成 `go`，再把 `puf`、`ascon` 從 `optional` 移到 `blocks`。決定 no-go：改成 `nogo`，把兩個檔案移到 `blocks/archive/`。
  On go: set `security.status` to `go` and move `puf` and `ascon` from `optional` into `blocks`. On no-go: set it to `nogo` and move both files into `blocks/archive/`.
- `blocks/archive/` 放 10/25 被取代的舊區塊（spi、sequencer、group-mux、pulse-gen、result-buffer），頁面不再載入；對照表在 `blocks/archive/README.md` 和 `content/config.js` 的 `retired`。
  `blocks/archive/` keeps the blocks replaced on 10/25 (spi, sequencer, group-mux, pulse-gen, result-buffer); the page no longer loads them. The mapping is in `blocks/archive/README.md` and `retired` in `content/config.js`.
- 「10/25 更新」那一節的內容在 `content/update-1025.js`。
  The "10/25 update" section lives in `content/update-1025.js`.

## 區塊檔怎麼寫 ｜ Block file format

看 `blocks/_template.js` ｜ See `blocks/_template.js`.

| 欄位 Field | 用途 Purpose |
|---|---|
| `tasks` | 要做什麼，`done: true` 會打勾 ｜ what to do; `done: true` ticks it |
| `deliver` | 要交出的檔案 ｜ files to hand in |
| `questions` | 還要確認的事 ｜ things still to confirm |
| `ref` | 對應 Irene 的區塊：編號、`arch/` 裡的圖、來源資料夾、目前狀態 ｜ Irene's block: number, drawing in `arch/`, source folder, current status |
| `changed` | 10/25 改了什麼，顯示在區塊最上面 ｜ what changed on 10/25, shown at the top of the block |
| `tables` | 暫存器、腳位、位址等表格 ｜ tables for registers, pins, addresses |
| `ownerFrom` | 負責人是怎麼來的 ｜ where the owner assignment came from |
| `secWith` | 有安全（go）時要多做的事，只在「有安全」顯示 ｜ extra work if security is a go, shown only with “Security” |
| `floorplan` | layout 草圖：方塊和接腳位置 ｜ layout sketch: boxes and pins |
| `code` | 程式骨架 ｜ code skeleton |
| `about` | 怎麼運作（頁面上預設收起）｜ how it works (folded by default) |
| `signals` | 介面訊號，會進「所有訊號」表 ｜ interface signals, collected into the signal table |
| `params` | 時序模擬器的預設值，例如 wl-driver 的 `access` ｜ timing-simulator defaults, e.g. `access` in wl-driver |

新增區塊：複製 `blocks/_template.js`，把 id 加進 `content/config.js` 的 `blocks`；要出現在架構圖上，再在 `site/app.js` 的 `GEO` 加位置。
New block: copy `blocks/_template.js` and add its id to `blocks` in `content/config.js`; to show it in the diagram, add a position to `GEO` in `site/app.js`.

`node tools/build.js` 會產生 `dist/cim-guide.html`，一個檔案就能寄給別人（Irene 的圖也包在裡面）。頁面上的拍數都是可調參數的估算，不是電路結果。
`node tools/build.js` writes `dist/cim-guide.html`, one file you can send anywhere (Irene's drawings included). Cycle counts on the page are model estimates, not circuit results.
