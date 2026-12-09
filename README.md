# Antigravity Usage Monitor 🍊

**English** | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md)

Track your Antigravity AI model quota, 5-hour & weekly remaining limits, reset countdowns, and usage history right inside Antigravity IDE and VS Code — featuring a chill capybara & yuzu theme.

| Sidebar Dashboard | Status Bar & Hover Tooltip |
| :---: | :---: |
| ![Sidebar Dashboard](media/screenshots/dashboard-en.png) | ![Status Bar Tooltip](media/screenshots/tooltip-en.png) |

## Features

- **Status Bar at a Glance**: Displays both **5-hour (`5h`)** and **Weekly (`W`)** percentages for your pinned or lowest-remaining model group, with color-coded warning states and a rich hover tooltip.
- **Sidebar Dashboard**:
  - Separate **5-hour** and **Weekly** progress bars with independent reset countdowns (hover any countdown to see the exact local reset time).
  - Pin your favorite model group to the status bar.
  - Toggle between **Remaining %** and **Used %** anytime.
  - One-click language switcher (`🌐`) supporting **English**, **繁體中文**, **日本語**, and **한국어**.
  - AI Credits status indicator and low-quota threshold notifications.
- **Usage History**:
  - Interactive trend chart across **6h**, **24h**, and **7d** ranges with group filters and min/max/change summaries.
  - Automatically recorded on your device while your IDE is open.

## Getting Started

### 1. Install the Extension
Install **Antigravity Usage Monitor** from the Open VSX Marketplace inside Antigravity IDE or VS Code.

### 2. Install & Sign In to Antigravity CLI (`agy`)
Live quota data requires the official Antigravity CLI (`agy`):

1. **Install `agy`**:
   - **Windows (PowerShell)**:
     ```powershell
     irm https://antigravity.google/cli/install.ps1 | iex
     ```
   - **Windows (CMD)**:
     ```cmd
     curl -fsSL https://antigravity.google/cli/install.cmd -o install.cmd && install.cmd && del install.cmd
     ```
   - **macOS / Linux**:
     ```bash
     curl -fsSL https://antigravity.google/cli/install.sh | bash
     ```
   *(Restart your terminal or IDE if `agy` is not immediately recognized.)*
2. **Verify & Sign In**:
   ```bash
   agy --version
   agy
   ```
   Complete the Google account sign-in in your browser, then click **Refresh** in the extension sidebar.

> Official CLI guide: https://antigravity.google/docs/getting-started

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `antigravityUsage.language` | `"auto"` | UI language: `"auto"` (follows IDE), `"en"`, `"zh-tw"`, `"ja"`, or `"ko"`. |
| `antigravityUsage.displayMode` | `"remaining"` | Show `"remaining"` or `"used"` percentages. |
| `antigravityUsage.pinnedGroup` | `""` | Model group ID pinned to the status bar (empty = lowest remaining). |
| `antigravityUsage.refreshIntervalSeconds` | `60` | Auto-refresh interval in seconds (minimum `15`). |
| `antigravityUsage.pauseWhenUnfocused` | `true` | Pause background refresh while the editor window is unfocused. |
| `antigravityUsage.warningThresholdPercent` | `30` | Remaining % threshold for warning highlights and alerts. |
| `antigravityUsage.criticalThresholdPercent` | `10` | Remaining % threshold for critical highlights and alerts. |
| `antigravityUsage.enableNotifications` | `true` | Enable low-quota notifications. |
| `antigravityUsage.historyRetentionDays` | `7` | Days to keep local usage history (`1`–`30`). |
| `antigravityUsage.agyPath` | `""` | Custom path to `agy` if installed in a non-default folder. |

## Privacy & Security

- **Official CLI Only**: Reads quota strictly through the official `agy` CLI — no private APIs or unauthorized local probing.
- **Local-Only Data**: Usage history is saved only on your device and contains timestamps and percentages only.
- **Zero Tracking**: No credentials, prompts, or telemetry are ever collected or sent to third-party servers.

---

## 👨‍💻 作者

**Andrew Chen** — [LinkedIn](https://tw.linkedin.com/in/andrew-chen-a76900264)
