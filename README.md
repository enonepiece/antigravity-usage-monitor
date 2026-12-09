# Antigravity Usage Monitor

**English** | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [한국어](README.ko.md)

Monitor your Antigravity AI model quota usage, reset countdowns, AI Credits, and historical usage trends directly inside VS Code and Antigravity IDE.

## Features

- **Status Bar Indicator**: Live remaining/used percentage for your pinned or lowest-remaining model group with warning/critical color states and rich hover tooltip.
- **Sidebar Quota Dashboard (Overview Tab)**:
  - Model group cards with accessible progress bars, reset countdowns, and 5-hour / weekly quota windows.
  - Pin any model group to the status bar.
  - Toggle between **Remaining %** and **Used %** display modes.
  - AI Credits status card.
  - Onboarding & troubleshooting cards when `agy` CLI is not found or not signed in.
- **Usage History Dashboard (History Tab)**:
  - Interactive pure-SVG multi-line trend chart across **6h**, **24h**, and **7d** ranges.
  - Group filter pills, hover tooltips, and per-group summary stats (**Min Remaining**, **Max Remaining**, **Net Change**).
  - History is collected locally while your IDE session is open and pruned automatically by retention settings.
- **Demo Mode**: One-click built-in sample data with realistic Gemini, Claude/Partner, and Fast/Image groups plus pre-seeded 7-day history so you can explore the full UI without `agy` CLI installed.
- **4-Language Localization (i18n)**: English (`en`), Traditional Chinese (`zh-tw`), Japanese (`ja`), and Korean (`ko`).

## Requirements

- VS Code `^1.85.0` (or compatible Open VSX IDE such as Antigravity IDE)
- Antigravity CLI (`agy`) installed and signed in for live quota data — or use **Demo Mode** at any time.

## Installing Antigravity CLI (`agy`)

1. **Install `agy` using the official installer**:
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
   *(Restart your terminal/IDE if `agy` is not immediately recognized in `PATH`.)*
2. **Verify installation**:
   ```bash
   agy --version
   ```
3. **Sign in with your Google account** (quota monitoring requires account OAuth rather than Gemini API Key mode):
   ```bash
   agy
   ```
   Follow the browser OAuth prompt to complete sign-in, then click **Refresh** in the extension dashboard.
4. **Custom path (optional)**: If `agy` is installed in a non-default location, set `antigravityUsage.agyPath` in User Settings (e.g., `%LOCALAPPDATA%\agy\bin\agy.exe` on Windows or `/usr/local/bin/agy` on macOS/Linux).

> Official documentation: https://antigravity.google/docs/getting-started

## Extension Settings

| Setting | Default | Description |
| --- | --- | --- |
| `antigravityUsage.dataSource` | `"auto"` | Data source: `"auto"` (tries `agy` CLI first), `"agy-cli"`, or `"demo"`. |
| `antigravityUsage.agyPath` | `""` | Custom path to the `agy` CLI executable (application-scoped; leave empty to auto-detect). |
| `antigravityUsage.displayMode` | `"remaining"` | Show `"remaining"` or `"used"` percentages. |
| `antigravityUsage.pinnedGroup` | `""` | Model group ID pinned to the status bar (empty = lowest remaining). |
| `antigravityUsage.refreshIntervalSeconds` | `60` | Polling interval in seconds (minimum `15`). |
| `antigravityUsage.pauseWhenUnfocused` | `true` | Pause background polling when the editor window is unfocused. |
| `antigravityUsage.warningThresholdPercent` | `30` | Remaining % threshold for warning state & notifications. |
| `antigravityUsage.criticalThresholdPercent` | `10` | Remaining % threshold for critical state & notifications. |
| `antigravityUsage.enableNotifications` | `true` | Enable threshold alert notifications. |
| `antigravityUsage.historyRetentionDays` | `7` | Days to retain local usage history (`1`–`30`). |

## Security & Privacy

- **Official CLI Only**: Executes `agy usage --json` directly via `child_process.execFile` without a shell, preventing command injection and avoiding any undocumented local ports or private APIs.
- **Workspace Trust Protection**: `antigravityUsage.agyPath` is `application`-scoped, so untrusted workspace `.vscode/settings.json` files cannot override the executable path.
- **Local-Only History**: Usage history is stored strictly in VS Code's `globalStorageUri` (`history.json`) with timestamps and group percentages only—no API keys, tokens, or prompts are ever stored or transmitted.
- **Strict Webview CSP**: The sidebar dashboard enforces `default-src 'none'` with a per-session cryptographic `nonce`, zero external network requests, and safe DOM `textContent` rendering.
- **Zero Telemetry**: This extension sends no analytics or telemetry to third-party servers.

## Publishing to Open VSX

1. Ensure `publisher` and `repository.url` in `package.json` match your Open VSX namespace (`enonepiece`).
2. Add your Open VSX Personal Access Token as a GitHub repository secret named `OVSX_PAT`.
3. Push a version tag (e.g., `git tag v0.1.0 && git push origin v0.1.0`) to trigger `.github/workflows/publish-open-vsx.yml`, or run locally:

```bash
npm run package:vsix
npx ovsx publish -p <YOUR_OVSX_PAT>
```
