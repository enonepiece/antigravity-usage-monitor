# Antigravity Usage Monitor

[English](README.md) | **繁體中文** | [日本語](README.ja.md) | [한국어](README.ko.md)

直接在 VS Code 與 Antigravity IDE 中即時監控您的 Antigravity AI 模型額度使用量、重設倒數時間、AI Credits 狀態與歷史使用趨勢。

## 功能特色

- **狀態列即時摘要**：顯示釘選群組或剩餘最低模型群組的百分比，支援綠／黃／紅健康狀態背景色與豐富的懸停 Tooltip。
- **側邊欄額度儀表板（即時概覽分頁）**：
  - 模型群組卡片，包含無障礙進度條、重設倒數計時，以及 5 小時滾動窗口／每週上限明細。
  - 可將任一模型群組釘選至狀態列。
  - 一鍵切換 **剩餘 %** 與 **已用 %** 顯示模式。
  - 顯示 **AI Credits** 啟用狀態與剩餘點數。
  - 未偵測到 `agy` CLI 或尚未登入時，提供明確排除引導與一鍵體驗模式。
- **歷史使用看板（歷史紀錄分頁）**：
  - 支援 **6 小時 (`6h`)**、**24 小時 (`24h`)** 與 **7 天 (`7d`)** 區間的純原生 SVG 多折線互動趨勢圖。
  - 支援群組篩選標籤、滑鼠懸停檢視精確時間與數值，以及各群組統計摘要（**最低剩餘**、**最高剩餘**、**區間變化**）。
  - 歷史資料於 IDE 開啟期間自動採集並儲存於本機，依保留天數自動清理過期紀錄。
- **Demo 展示模式**：未安裝 `agy` CLI 時可一鍵切換內建範例資料與 7 天模擬曲線，立即預覽完整介面。
- **四語系在地化（i18n）**：支援英文（`en`）、繁體中文（`zh-tw`）、日文（`ja`）與韓文（`ko`），自動跟隨 IDE 語系。

## 系統需求

- VS Code `^1.85.0`（或相容 Open VSX 的編輯器，如 Antigravity IDE）
- 已安裝並登入 Antigravity CLI（`agy`）以取得即時額度資料；亦可隨時啟用 **Demo 模式** 預覽。

## 安裝 Antigravity CLI (`agy`)

1. **執行官方安裝指令**：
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
   *(若安裝後系統尚未識別 `agy`，請重新啟動終端機或 IDE 以更新 `PATH`。)*
2. **驗證安裝**：
   ```bash
   agy --version
   ```
3. **登入 Google 帳號**（額度查詢需使用帳號 OAuth 登入，不支援 Gemini API 金鑰模式）：
   ```bash
   agy
   ```
   依畫面指示完成瀏覽器 OAuth 驗證後，回到擴充套件儀表板點擊 **重新整理** 即可。
4. **自訂路徑（選填）**：若安裝於非預設目錄，請於使用者設定填入 `antigravityUsage.agyPath`（例如 Windows 的 `%LOCALAPPDATA%\agy\bin\agy.exe` 或 macOS/Linux 的 `/usr/local/bin/agy`）。

> 官方說明文件：https://antigravity.google/docs/getting-started

## 擴充套件設定

| 設定項目 | 預設值 | 說明 |
| --- | --- | --- |
| `antigravityUsage.dataSource` | `"auto"` | 資料來源：`"auto"`（優先嘗試 `agy` CLI）、`"agy-cli"` 或 `"demo"`。 |
| `antigravityUsage.agyPath` | `""` | 自訂 `agy` CLI 執行檔路徑（限應用程式層級設定，留空則自動偵測）。 |
| `antigravityUsage.displayMode` | `"remaining"` | 顯示 `"remaining"`（剩餘 %）或 `"used"`（已用 %）。 |
| `antigravityUsage.pinnedGroup` | `""` | 釘選顯示於狀態列的模型群組 ID（留空則顯示剩餘最低者）。 |
| `antigravityUsage.refreshIntervalSeconds` | `60` | 自動輪詢間隔秒數（最小 `15` 秒）。 |
| `antigravityUsage.pauseWhenUnfocused` | `true` | 當編輯器視窗失焦時暫停背景輪詢。 |
| `antigravityUsage.warningThresholdPercent` | `30` | 黃燈警告狀態與通知的剩餘 % 門檻。 |
| `antigravityUsage.criticalThresholdPercent` | `10` | 紅燈嚴重警告與通知的剩餘 % 門檻。 |
| `antigravityUsage.enableNotifications` | `true` | 是否啟用低額度門檻提醒通知。 |
| `antigravityUsage.historyRetentionDays` | `7` | 本機歷史紀錄保留天數（`1`–`30` 天）。 |

## 資訊安全與隱私保護

- **僅使用官方 CLI**：透過 Node.js `child_process.execFile` 直接執行 `agy usage --json`，不經過 Shell，杜絕命令注入風險，亦不探測任何未公開之本機連接埠或私有服務。
- **工作區信任防護**：`antigravityUsage.agyPath` 設為 `application` 層級，不受信任的工作區無法透過 `.vscode/settings.json` 覆寫執行檔路徑。
- **純本機歷史紀錄**：歷史紀錄僅儲存於 VS Code 專屬的 `globalStorageUri`（`history.json`），內容僅含時間戳與群組百分比，絕不儲存或上傳任何 API 金鑰、Token 或對話內容。
- **嚴格 Webview CSP 與零遙測**：側邊欄儀表板強制套用 `default-src 'none'` 與隨機 `nonce`，無任何外部網路請求，並使用安全 DOM `textContent` 渲染，完全不含任何遙測追蹤。

## 上架至 Open VSX

1. 確認 `package.json` 中的 `publisher` 與 `repository.url` 已對應您的 Open VSX Namespace（`enonepiece`）。
2. 在 GitHub Repo 的 Secrets 新增 `OVSX_PAT`（您的 Open VSX Personal Access Token）。
3. 推送版本 Tag（例如 `git tag v0.1.0 && git push origin v0.1.0`）即可觸發 `.github/workflows/publish-open-vsx.yml` 自動發布，或於本機執行：

```bash
npm run package:vsix
npx ovsx publish -p <YOUR_OVSX_PAT>
```
