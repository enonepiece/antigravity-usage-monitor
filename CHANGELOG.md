# Changelog

## [0.1.9]

- Switched the visual theme to a chill Capybara + Yuzu (`🍊`) style, including a new 256×256 capybara energy-ring store icon (`media/icon.png`), matching capybara Activity Bar SVG (`media/activity-icon.svg`), and capybara kaomoji mascot in the sidebar.

## [0.1.8]

- Replaced the extension icon (`media/icon.png`, 256×256) and Activity Bar icon (`media/activity-icon.svg`) with a cute glowing space-cat energy gauge design.
- Upgraded status bar hover tooltip to show separate `5h` and `Weekly` columns with fully localized headers across all 4 languages.
- Always sort `5h` above `Weekly` in model group cards, and show exact local reset timestamps when hovering over countdown pills.
- Added a one-click `🌐` language switcher button in the sidebar header toolbar.
- Made model chips collapsible (shows 2 by default with `+N ▾` expand toggle) and synced History chart & stats with `Remaining % / Used %` display mode plus a cute empty state.

## [0.1.7]

- Updated the status bar indicator to display both 5-hour (`5h`) and Weekly (`W`) percentages when available (e.g. `Gemini Models: 5h 76% · W 43%`).

## [0.1.6]

- Split 5-hour and Weekly quotas into separate visual progress blocks with independent percentages, reset countdowns, and health-colored bars.
- Hidden Demo Mode button from the default header toolbar (still accessible in error onboarding, Command Palette, and Settings, with an exit badge when active).
- Added playful UI touches including an interactive health-reactive kaomoji mascot in the header, `🌟` full-quota badges, and gentle pulse animations on critical bars.

## [0.1.5]

- Redesigned sidebar dashboard with a cuter, cleaner, pill-based layout, health mood indicators, chunky rounded progress bars, compact sub-window pills, and reduced redundant text.
- Added `antigravityUsage.language` setting (`auto`, `en`, `zh-tw`, `ja`, `ko`) with instant live switching across the sidebar dashboard and status bar.

## [0.1.4]

- Enhanced the `CLI_NOT_FOUND` onboarding card in the sidebar dashboard with a 3-step `agy` CLI installation guide, OS-aware install command, one-click Copy button, and Install Guide link.
- Added full `agy` CLI installation instructions (Windows PowerShell/CMD, macOS/Linux, verification, and OAuth sign-in) across all 4 READMEs (`README.md`, `README.zh-TW.md`, `README.ja.md`, `README.ko.md`).

## [0.1.3]

- Added full support for the real `agy 1.5.27` (`agy usage --json`) payload schema (`command.data.groups[].buckets[]`, `remaining_fraction`, `reset_time`, and model extraction from group descriptions).
- Added `%LOCALAPPDATA%\agy\bin\agy.exe` to Windows auto-detection paths.

## [0.1.2]

- Fixed an issue where raw `l10n` keys (e.g., `dashboard.refresh`, `history.empty`) were displayed in English / VS Code environments by resolving `l10n/bundle.l10n*.json` directly via `src/services/i18n.ts`.

## [0.1.1]

- Security hardening:
  - Scoped `antigravityUsage.agyPath` to `application` level to prevent untrusted workspaces from overriding the CLI binary path.
  - Restricted status bar Markdown tooltip `isTrusted` to an explicit command allowlist and escaped dynamic text (`escapeMarkdown`).
  - Added runtime type and length validation for incoming Webview messages (`handleMessage`).
  - Scoped GitHub Actions workflow permissions (`contents: read`) and passed `OVSX_PAT` via environment variable.
- Added localized README documentation in 4 languages (`README.md`, `README.zh-TW.md`, `README.ja.md`, `README.ko.md`) with a Security & Privacy section.

## [0.1.0]

- Initial release of Antigravity Usage Monitor.
- Added status bar quota indicator with warning/critical highlights and markdown tooltip.
- Added sidebar Quota Dashboard with Overview tab, model group cards, AI Credits card, and onboarding/error states.
- Added Usage History tab with pure-SVG multi-line trend chart (`6h`, `24h`, `7d`), group filters, and summary stats.
- Added Demo Mode with realistic sample groups and pre-seeded history.
- Added localization for English (`en`), Traditional Chinese (`zh-tw`), Japanese (`ja`), and Korean (`ko`).
- Added Open VSX packaging and GitHub Actions release workflow.
