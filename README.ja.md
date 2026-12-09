# Antigravity Usage Monitor

[English](README.md) | [繁體中文](README.zh-TW.md) | **日本語** | [한국어](README.ko.md)

VS Code および Antigravity IDE 内で、Antigravity AI モデルのクォータ使用状況、リセットまでのカウントダウン、AI Credits、および使用履歴トレンドをリアルタイムに監視する拡張機能です。

## 主な機能

- **ステータスバー表示**：ピン留めしたグループ、または残量が最も少ないモデルグループの割合をリアルタイム表示（警告／危険カラー表示とリッチなホバーツールチップ付き）。
- **サイドバー ダッシュボード（概要タブ）**：
  - アクセシビリティ対応プログレスバー、リセットカウントダウン、5 時間ローリングウィンドウ／週間上限の詳細を含むモデルグループカード。
  - 任意のモデルグループをステータスバーにピン留め可能。
  - **残り %** と **使用済み %** の表示モードをワンクリックで切り替え。
  - **AI Credits** ステータスカード。
  - `agy` CLI が未検出または未サインイン時のトラブルシューティング＆デモ案内カード。
- **使用履歴ダッシュボード（履歴タブ）**：
  - **6時間 (`6h`)**・**24時間 (`24h`)**・**7日間 (`7d`)** に対応した純粋な SVG マルチライン・トレンドチャート。
  - グループ絞り込みフィルター、ホバーツールチップ、グループ別サマリー統計（**最小残量**・**最大残量**・**増減**）。
  - IDE セッション起動中にローカルへ自動収集され、保持日数設定に応じて自動整理されます。
- **デモモード**：`agy` CLI が未インストールでも、Gemini・Claude/Partner・Fast/Image のサンプルデータと 7 日間の模擬履歴を使ってすぐに UI を体験できます。
- **4 言語ローカライズ (i18n)**：英語 (`en`)・繁体字中国語 (`zh-tw`)・日本語 (`ja`)・韓国語 (`ko`) に対応。

## 動作要件

- VS Code `^1.85.0`（または Antigravity IDE などの Open VSX 互換エディタ）
- ライブデータ取得には Antigravity CLI（`agy`）のインストールとサインインが必要です（**デモモード**はいつでも利用可能）。

## Antigravity CLI (`agy`) のインストール方法

1. **公式インストーラーを実行**：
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
   *(インストール後に `agy` が認識されない場合は、ターミナルまたは IDE を再起動して `PATH` を更新してください。)*
2. **インストールの確認**：
   ```bash
   agy --version
   ```
3. **Google アカウントでサインイン**（クォータ監視には API キーモードではなくアカウント OAuth が必要です）：
   ```bash
   agy
   ```
   ブラウザの OAuth 認証を完了した後、ダッシュボードの **更新** をクリックしてください。
4. **カスタムパス（任意）**：標準以外の場所にインストールした場合は、ユーザー設定の `antigravityUsage.agyPath` に実行ファイルパスを指定してください（例：Windows は `%LOCALAPPDATA%\agy\bin\agy.exe`、macOS/Linux は `/usr/local/bin/agy`）。

> 公式ドキュメント：https://antigravity.google/docs/getting-started

## 拡張機能の設定

| 設定項目 | デフォルト値 | 説明 |
| --- | --- | --- |
| `antigravityUsage.dataSource` | `"auto"` | データソース：`"auto"`（`agy` CLI を優先）、`"agy-cli"`、または `"demo"`。 |
| `antigravityUsage.agyPath` | `""` | `agy` CLI 実行ファイルのカスタムパス（アプリケーションスコープ、空欄で自動検出）。 |
| `antigravityUsage.displayMode` | `"remaining"` | `"remaining"`（残り %）または `"used"`（使用済み %）を表示。 |
| `antigravityUsage.pinnedGroup` | `""` | ステータスバーに固定するモデルグループ ID（空欄時は最小残量グループ）。 |
| `antigravityUsage.refreshIntervalSeconds` | `60` | ポーリング間隔（秒、最小 `15`）。 |
| `antigravityUsage.pauseWhenUnfocused` | `true` | エディタウィンドウが非アクティブ時にバックグラウンド更新を一時停止。 |
| `antigravityUsage.warningThresholdPercent` | `30` | 警告状態および通知をトリガーする残り % しきい値。 |
| `antigravityUsage.criticalThresholdPercent` | `10` | 危険状態および通知をトリガーする残り % しきい値。 |
| `antigravityUsage.enableNotifications` | `true` | しきい値アラート通知を有効化。 |
| `antigravityUsage.historyRetentionDays` | `7` | ローカル使用履歴の保持日数（`1`–`30` 日）。 |

## セキュリティとプライバシー

- **公式 CLI のみ使用**：シェルを介さず `child_process.execFile` で `agy usage --json` を直接実行するため、コマンドインジェクションを防ぎ、非公開ローカルポートへのアクセスも行いません。
- **ワークスペース信頼保護**：`antigravityUsage.agyPath` は `application` スコープに設定されており、信頼されていないワークスペースの `.vscode/settings.json` から実行パスを上書きできません。
- **ローカル完結の履歴保存**：履歴データは VS Code の `globalStorageUri`（`history.json`）にタイムスタンプとグループ割合のみ保存され、API キー・トークン・プロンプト等は一切保存・送信されません。
- **厳格な Webview CSP とテレメトリなし**：`default-src 'none'` とセッションごとの暗号学的 `nonce` を適用し、外部通信およびテレメトリ送信は一切行いません。

## Open VSX への公開

1. `package.json` の `publisher` と `repository.url` が Open VSX Namespace（`enonepiece`）と一致していることを確認します。
2. GitHub リポジトリの Secrets に `OVSX_PAT`（Open VSX Personal Access Token）を設定します。
3. バージョンタグをプッシュ（例：`git tag v0.1.0 && git push origin v0.1.0`）すると `.github/workflows/publish-open-vsx.yml` が自動公開を実行します。ローカルで公開する場合は以下を実行してください：

```bash
npm run package:vsix
npx ovsx publish -p <YOUR_OVSX_PAT>
```
