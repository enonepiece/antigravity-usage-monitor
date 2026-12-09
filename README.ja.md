# Antigravity Usage Monitor 🍊

[English](README.md) | [繁體中文](README.zh-TW.md) | **日本語** | [한국어](README.ko.md)

Antigravity IDE や VS Code の中で、Antigravity AI モデルのクォータ、5時間・週間の上限残量、リセットカウントダウン、使用履歴をリアルタイムに確認できる拡張機能です（かわいいカピバラ＆ゆずテーマ付き）。

| サイドバー ダッシュボード | ステータスバー＆ツールチップ |
| :---: | :---: |
| ![サイドバー ダッシュボード](media/screenshots/dashboard-ja.png) | ![ステータスバー＆ツールチップ](media/screenshots/tooltip-ja.png) |

## 主な機能

- **ステータスバーでひと目で確認**：ピン留めしたグループ（または残量が最小のグループ）の **5時間 (`5h`)** と **週間 (`W`)** の割合を常時表示。警告カラーとホバーツールチップ付き。
- **サイドバー ダッシュボード**：
  - **5時間**と**週間**の進捗バーを分けて表示（カウントダウンにホバーすると正確なローカルリセット時刻を表示）。
  - よく使うモデルグループをステータスバーにピン留め可能。
  - **残り %** と **使用済み %** をワンクリックで切り替え。
  - ヘッダーの `🌐` ボタンで **English**・**繁體中文**・**日本語**・**한국어** を即時切替。
  - AI Credits ステータス表示および低残量アラート通知。
- **使用履歴ダッシュボード**：
  - **6時間**・**24時間**・**7日間**のトレンドチャート、グループ絞り込み、統計サマリーを表示。
  - IDE を開いている間、お使いのデバイスに自動記録されます。

## はじめかた

### 1. 拡張機能をインストール
Antigravity IDE または VS Code の拡張機能マーケットプレイスから **Antigravity Usage Monitor** をインストールします。

### 2. Antigravity CLI (`agy`) のインストールとサインイン
ライブのクォータ取得には公式 Antigravity CLI (`agy`) が必要です：

1. **`agy` をインストール**：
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
   *(インストール後に `agy` が認識されない場合は、ターミナルまたは IDE を再起動してください。)*
2. **確認とサインイン**：
   ```bash
   agy --version
   agy
   ```
   ブラウザで Google アカウントにサインインした後、サイドバーの **更新** をクリックしてください。

> 公式 CLI ガイド：https://antigravity.google/docs/getting-started

## 設定項目

| 設定 | デフォルト | 説明 |
| --- | --- | --- |
| `antigravityUsage.language` | `"auto"` | UI 言語：`"auto"`（IDE に従う）、`"en"`、`"zh-tw"`、`"ja"`、`"ko"`。 |
| `antigravityUsage.displayMode` | `"remaining"` | `"remaining"`（残り %）または `"used"`（使用済み %）を表示。 |
| `antigravityUsage.pinnedGroup` | `""` | ステータスバーに固定するモデルグループ ID（空欄は最小残量グループ）。 |
| `antigravityUsage.refreshIntervalSeconds` | `60` | 自動更新間隔（秒、最小 `15`）。 |
| `antigravityUsage.pauseWhenUnfocused` | `true` | エディタが非アクティブ時にバックグラウンド更新を一時停止。 |
| `antigravityUsage.warningThresholdPercent` | `30` | 警告表示・通知を行う残り % しきい値。 |
| `antigravityUsage.criticalThresholdPercent` | `10` | 危険表示・通知を行う残り % しきい値。 |
| `antigravityUsage.enableNotifications` | `true` | クォータ低下通知の有効／無効。 |
| `antigravityUsage.historyRetentionDays` | `7` | ローカル履歴の保持日数（`1`–`30` 日）。 |
| `antigravityUsage.agyPath` | `""` | 標準以外の場所に `agy` がある場合のカスタムパス。 |

## プライバシーとセキュリティ

- **公式 CLI のみ使用**：公式 `agy` CLI のみを使用してクォータを取得し、非公開ポートへのアクセスは一切行いません。
- **ローカル保存のみ**：使用履歴はお使いの端末内にのみ保存され、時刻と割合データのみを記録します。
- **テレメトリなし**：認証情報・プロンプト・利用統計を外部サーバーへ送信することはありません。
