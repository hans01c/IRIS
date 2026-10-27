> **10/26 revision:** Group MUX has been restored as the active `blocks/group-mux.js` (128×2:1). The table below documents the superseded 10/25 merge, not the current compute interface.

# blocks/archive — 10/19 版本的舊區塊檔（10/25 合併）｜ Old 10/19 block files (merged on 10/25)

這些檔案已經不會被頁面載入。10/25 起架構以 Irene 的 `docs/architecture/`（without_security 版本）為準，
舊區塊的工作搬到下面這些新區塊；內容留在這裡當參考，也可以從 git history 看。

These files are no longer loaded by the page. From 10/25 the architecture follows Irene's `docs/architecture/`
(without_security plan); the old blocks' work moved to the blocks below. Kept here for reference (also in git history).

| 舊檔案 Old file | 現在由誰負責 Now covered by |
|---|---|
| `spi.js` | `serial.js`（01）、`config-status.js`（02） |
| `sequencer.js` | `controller.js`（03）、`agu.js`（04）、`postproc.js`（13）、`output-buffer.js`（14） |
| `group-mux.js` | `damem.js`（10）：每 row 一個 16:1 選擇器 ｜ one 16:1 selector per row |
| `pulse-gen.js` | `wl-driver.js`（08）：clock 計數的 phase，沒有 trim ｜ clock-counted phases, no trim |
| `result-buffer.js` | `ccu.js`（11）保持 ACC、`cim-interface.js`（07）組低／高半字 ｜ CCU holds ACC, CI assembles halves |

`puf.js`、`ascon.js` 不在這裡：它們是「安全選項」，等本週 go/no-go（見 content/update-1025.js）。
`puf.js` and `ascon.js` are not here: they are the security option awaiting this week's go/no-go (see content/update-1025.js).
