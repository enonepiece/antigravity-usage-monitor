# Changelog

## [0.1.16]

- Replaced `conhost.exe --headless` wrapper with direct `child_process.spawn` (`windowsHide: true`, `stdio: ['ignore', 'pipe', 'pipe']`, `cwd: os.tmpdir()`), eliminating ConPTY VT100 escape sequence pollution and achieving 0 visible window flashes (`0` Win32 `EVENT_OBJECT_SHOW` events) with clean JSON output and faster execution.

## [0.1.15]

- Eliminated Windows 11 Default Terminal (`Windows Terminal`) console window flashing by hosting `agy usage --json` inside `conhost.exe --headless --width 32766` (a native `WINDOWS_GUI` subsystem host that bypasses console window delegation completely) and stripping ConPTY VT/OSC control sequences.

## [0.1.14]

- Fixed Windows console window flashing during background quota polling by running `agy usage --json` with `cwd: os.tmpdir()` so `agy` does not spawn child `git.exe` processes inside workspace repositories.

## [0.1.13]

- Preserved the last valid quota snapshot on transient fetch errors (stale-while-error) so cards and status bar values stay visible instead of blanking out.
- Added a 15-second focus-regain cooldown to avoid redundant CLI calls when rapidly switching windows.
- Added a spinning loading indicator on the refresh button (`↻`) while fetching.
- Added live client-side countdown ticking with automatic quota refresh when a reset timer reaches `0m`.
- Upgraded Usage History to record and chart **5-hour (`5h`)** and **Weekly** curves separately with a metric switcher in the History tab.

## [0.1.12]

- Added localized sidebar dashboard and status bar hover tooltip screenshots to all 4 READMEs (`English`, `繁體中文`, `日本語`, `한국어`).

## [0.1.11]

- Fixed narrow sidebar layout wrapping: kept header pills and buttons single-line with clean row wrapping, switched timestamp to compact 24-hour format, and moved reset countdown pills neatly beneath each progress bar so `5h` / `Weekly` labels and percentages never break across lines.

## [0.1.10]

- Cleaned up all 4 language READMEs (`English`, `繁體中文`, `日本語`, `한국어`) to focus strictly on end-user installation, features, settings, and privacy.

## [0.1.9]

- Switched to a Capybara + Yuzu (`🍊`) visual theme with a new 256×256 store icon, matching Activity Bar icon, and interactive capybara mascot.

## [0.1.8]

- Upgraded status bar hover tooltip to show separate 5-hour and Weekly columns with localized headers.
- Always show 5-hour quota above Weekly quota, with exact local reset times on hover.
- Added a one-click `🌐` language switcher in the sidebar header, collapsible model tags, and display-mode sync for the History chart.

## [0.1.7]

- Updated the status bar indicator to display both 5-hour (`5h`) and Weekly (`W`) percentages.

## [0.1.6]

- Split 5-hour and Weekly quotas into separate progress bars and hid Demo Mode from the default toolbar.

## [0.1.5]

- Redesigned sidebar dashboard with a cleaner pill layout and added `antigravityUsage.language` setting.

## [0.1.4]

- Added step-by-step `agy` CLI installation guidance in the sidebar onboarding card and READMEs.

## [0.1.3]

- Added full support for `agy` CLI `usage --json` group/bucket output and Windows auto-detection.

## [0.1.2]

- Fixed UI localization rendering in English and multi-language IDE environments.

## [0.1.1]

- Security hardening and 4-language README support.

## [0.1.0]

- Initial release of Antigravity Usage Monitor.
