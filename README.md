# SRAM-CIM Accelerator

ECE1388 專題：SRAM Compute-in-Memory 加速器。

## 專題介紹

_TODO_

## 架構

_TODO_

## 目前狀態

- [x] 建立 repository 結構
- [ ] 規格與架構定義
- [ ] CIM macro 行為模型
- [ ] RTL 實作與驗證
- [ ] 合成與 P&R

## 如何執行

_TODO_

## 目錄結構

| 路徑 | 放什麼 |
|---|---|
| `README.md` | 專題介紹、架構、目前狀態、如何執行 |
| `docs/` | 規格、架構圖、介面時序、register map、分工 |
| `rtl/` | 控制器、datapath、SoC interface、top module |
| `models/` | CIM macro 的 SystemVerilog 行為模型 |
| `tb/` | Testbench、測試資料、reference model |
| `custom/` | 自己設計的 SRAM-CIM／ADC 電路相關資料 |
| `constraints/` | SDC 等設計限制 |
| `scripts/` | 模擬、合成、P&R 與資料匯出的腳本 |
| `physical/` | 實體整合設定，以及允許保存的 macro views |
| `sw/` | Register definitions、操作範例或 driver |
| `reports/` | 精選的驗證與 PPA 結果，不放全部原始輸出 |
