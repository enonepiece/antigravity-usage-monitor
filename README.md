# Antigravity Usage Monitor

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
- Antigravity CLI (`agy`) installed and signed in (`agy login`) for live quota data — or use **Demo Mode** at any time.

## Extension Settings

| Setting | Default | Description |
| --- | --- | --- |
| `antigravityUsage.dataSource` | `"auto"` | Data source: `"auto"` (tries `agy` CLI first), `"agy-cli"`, or `"demo"`. |
| `antigravityUsage.agyPath` | `""` | Custom path to the `agy` CLI executable (leave empty to auto-detect). |
| `antigravityUsage.displayMode` | `"remaining"` | Show `"remaining"` or `"used"` percentages. |
| `antigravityUsage.pinnedGroup` | `""` | Model group ID pinned to the status bar (empty = lowest remaining). |
| `antigravityUsage.refreshIntervalSeconds` | `60` | Polling interval in seconds (minimum `15`). |
| `antigravityUsage.pauseWhenUnfocused` | `true` | Pause background polling when the editor window is unfocused. |
| `antigravityUsage.warningThresholdPercent` | `30` | Remaining % threshold for warning state & notifications. |
| `antigravityUsage.criticalThresholdPercent` | `10` | Remaining % threshold for critical state & notifications. |
| `antigravityUsage.enableNotifications` | `true` | Enable threshold alert notifications. |
| `antigravityUsage.historyRetentionDays` | `7` | Days to retain local usage history (`1`–`30`). |

## Publishing to Open VSX

1. Ensure `publisher` and `repository.url` in `package.json` match your Open VSX namespace (`enonepiece`).
2. Add your Open VSX Personal Access Token as a GitHub repository secret named `OVSX_PAT`.
3. Push a version tag (e.g., `git tag v0.1.0 && git push origin v0.1.0`) to trigger `.github/workflows/publish-open-vsx.yml`, or run locally:

```bash
npm run package:vsix
npx ovsx publish -p <YOUR_OVSX_PAT>
```
