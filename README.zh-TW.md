# Antigravity Usage Monitor 🍊

[English](README.md) | **繁體中文** | [日本語](README.ja.md) | [한국어](README.ko.md)

在 Antigravity IDE 與 VS Code 中即時查看 Antigravity AI 模型額度、5 小時與每週剩餘量、重設倒數時間與歷史趨勢 — 搭配療癒系水豚與小橘子介面風格。

| 側邊欄儀表板 | 狀態列與懸停詳情 |
| :---: | :---: |
| ![側邊欄儀表板](media/screenshots/dashboard-zh-tw.png) | ![狀態列與懸停詳情](media/screenshots/tooltip-zh-tw.png) |

## 功能特色

- **狀態列一目了然**：直接顯示釘選群組（或剩餘最低群組）的 **5 小時（`5h`）** 與 **每週（`W`）** 百分比，搭配綠／黃／紅警示色與懸停詳情表格。
- **側邊欄額度儀表板**：
  - **5 小時**與**每週**額度獨立進度條，滑鼠移到倒數膠囊即可查看確切的本地重設時間。
  - 可將常用模型群組釘選至狀態列。
  - 隨時切換 **剩餘 %** 與 **已用 %** 顯示模式。
  - 頂部一鍵切換語言（`🌐`），支援 **English**、**繁體中文**、**日本語**、**한국어**。
  - 支援 AI Credits 狀態顯示與低額度提醒通知。
- **歷史使用看板**：
  - 提供 **6 小時**、**24 小時**、**7 天**互動式趨勢折線圖、群組篩選與區間統計摘要。
  - 於 IDE 開啟期間自動記錄於本機裝置。

## 快速開始

### 1. 安裝擴充套件
在 Antigravity IDE 或 VS Code 的擴充套件商店搜尋並安裝 **Antigravity Usage Monitor**。

### 2. 安裝並登入 Antigravity CLI (`agy`)
即時額度資料需透過官方 Antigravity CLI（`agy`）取得：

1. **安裝 `agy`**：
   - **Windows (PowerShell)**：
     ```powershell
     irm https://antigravity.google/cli/install.ps1 | iex
     ```
   - **Windows (CMD)**：
     ```cmd
     curl -fsSL https://antigravity.google/cli/install.cmd -o install.cmd && install.cmd && del install.cmd
     ```
   - **macOS / Linux**：
     ```bash
     curl -fsSL https://antigravity.google/cli/install.sh | bash
     ```
   *(若安裝後尚未識別 `agy`，請重新啟動終端機或 IDE。)*
2. **驗證並登入帳號**：
   ```bash
   agy --version
   agy
   ```
   依瀏覽器提示完成 Google 帳號登入後，回到擴充套件側邊欄點擊 **重新整理** 即可。

> 官方 CLI 說明文件：https://antigravity.google/docs/getting-started

## 設定項目

| 設定 | 預設值 | 說明 |
| --- | --- | --- |
| `antigravityUsage.language` | `"auto"` | 介面語言：`"auto"`（跟隨 IDE）、`"en"`、`"zh-tw"`、`"ja"` 或 `"ko"`。 |
| `antigravityUsage.displayMode` | `"remaining"` | 顯示 `"remaining"`（剩餘 %）或 `"used"`（已用 %）。 |
| `antigravityUsage.pinnedGroup` | `""` | 釘選於狀態列的模型群組 ID（留空則顯示剩餘最低者）。 |
| `antigravityUsage.refreshIntervalSeconds` | `60` | 自動更新間隔秒數（最小 `15` 秒）。 |
| `antigravityUsage.pauseWhenUnfocused` | `true` | 視窗失焦時暫停背景更新。 |
| `antigravityUsage.warningThresholdPercent` | `30` | 黃燈警告與提醒通知的剩餘 % 門檻。 |
| `antigravityUsage.criticalThresholdPercent` | `10` | 紅燈嚴重警告與提醒通知的剩餘 % 門檻。 |
| `antigravityUsage.enableNotifications` | `true` | 開啟或關閉低額度提醒通知。 |
| `antigravityUsage.historyRetentionDays` | `7` | 本機歷史紀錄保留天數（`1`–`30` 天）。 |
| `antigravityUsage.agyPath` | `""` | 若 `agy` 安裝於非預設路徑，可在此手動指定。 |

## 隱私與安全

- **僅使用官方 CLI**：全程透過官方 `agy` CLI 讀取額度，不探測未公開本機服務。
- **資料僅存於本機**：歷史紀錄只儲存在您的裝置上，僅包含時間與百分比數據。
- **零追蹤與零憑證收集**：絕不收集、儲存或上傳任何帳號金鑰、對話內容或遙測資料。
