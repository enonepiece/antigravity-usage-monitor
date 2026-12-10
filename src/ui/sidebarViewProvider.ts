import * as crypto from 'crypto';
import * as vscode from 'vscode';
import { SettingsManager } from '../config/settings';
import { formatCountdown } from '../services/formatter';
import { HistoryStore } from '../services/historyStore';
import { resolveLocale, t } from '../services/i18n';
import { QuotaPoller } from '../services/quotaPoller';
import { HistoryMetric, HistoryRange, LanguageSetting } from '../types/quota';

type WebviewMessage =
  | { type: 'ready' }
  | { type: 'refresh' }
  | { type: 'toggleDisplayMode' }
  | { type: 'toggleDemoMode' }
  | { type: 'pinGroup'; groupId: string }
  | { type: 'openSettings' }
  | { type: 'selectHistoryRange'; range: HistoryRange }
  | { type: 'selectHistoryMetric'; metric: HistoryMetric }
  | { type: 'clearHistory' }
  | { type: 'copyInstallCommand' }
  | { type: 'openInstallDocs' }
  | { type: 'cycleLanguage' };

const INSTALL_DOCS_URL = 'https://antigravity.google/docs/getting-started';

function getInstallCommand(): string {
  return process.platform === 'win32'
    ? 'irm https://antigravity.google/cli/install.ps1 | iex'
    : 'curl -fsSL https://antigravity.google/cli/install.sh | bash';
}

function isHistoryRange(value: unknown): value is HistoryRange {
  return value === '6h' || value === '24h' || value === '7d';
}

function isHistoryMetric(value: unknown): value is HistoryMetric {
  return value === '5h' || value === 'weekly' || value === 'overall';
}

export class SidebarViewProvider
  implements vscode.WebviewViewProvider, vscode.Disposable
{
  public static readonly viewId = 'antigravityUsage.dashboard';

  private view: vscode.WebviewView | undefined;
  private currentRange: HistoryRange = '24h';
  private currentMetric: HistoryMetric = '5h';
  private readonly disposables: vscode.Disposable[] = [];

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly poller: QuotaPoller,
    private readonly settingsManager: SettingsManager,
    private readonly historyStore: HistoryStore
  ) {
    this.disposables.push(
      this.poller.onDidUpdate(() => {
        void this.postState();
      })
    );
  }

  public resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.extensionUri],
    };

    webviewView.webview.html = this.buildHtml(webviewView.webview);

    const msgSub = webviewView.webview.onDidReceiveMessage((msg: unknown) => {
      void this.handleMessage(msg);
    });
    const visSub = webviewView.onDidChangeVisibility(() => {
      if (webviewView.visible) {
        void this.postState();
      }
    });
    const disposeSub = webviewView.onDidDispose(() => {
      if (this.view === webviewView) {
        this.view = undefined;
      }
      msgSub.dispose();
      visSub.dispose();
      disposeSub.dispose();
    });
  }

  public async postState(): Promise<void> {
    if (!this.view) {
      return;
    }

    const state = this.poller.getState();
    const settings = this.settingsManager.getSettings();
    const historySource =
      settings.dataSource === 'demo' ? 'demo' : state.snapshot?.source;
    const history = this.historyStore.getHistory(
      this.currentRange,
      historySource,
      this.currentMetric
    );

    const countdowns: Record<string, string> = {};
    if (state.snapshot) {
      for (const group of state.snapshot.groups) {
        if (group.resetsAt) {
          countdowns[group.id] = formatCountdown(group.resetsAt);
        }
        if (group.windows) {
          for (let i = 0; i < group.windows.length; i++) {
            const win = group.windows[i];
            if (win.resetsAt) {
              countdowns[`${group.id}::${i}`] = formatCountdown(win.resetsAt);
            }
          }
        }
      }
    }

    await this.view.webview.postMessage({
      type: 'state',
      payload: {
        state,
        settings,
        history,
        activeRange: this.currentRange,
        activeMetric: this.currentMetric,
        countdowns,
        strings: this.getLocalizedStrings(),
      },
    });
  }

  private async handleMessage(rawMsg: unknown): Promise<void> {
    if (!rawMsg || typeof rawMsg !== 'object') {
      return;
    }
    const msg = rawMsg as Partial<WebviewMessage>;
    switch (msg.type) {
      case 'ready':
        await this.postState();
        break;
      case 'refresh':
        await this.poller.refresh();
        break;
      case 'toggleDisplayMode':
        await vscode.commands.executeCommand(
          'antigravityUsage.toggleDisplayMode'
        );
        break;
      case 'toggleDemoMode':
        await vscode.commands.executeCommand('antigravityUsage.toggleDemoMode');
        break;
      case 'pinGroup': {
        if (typeof msg.groupId !== 'string' || msg.groupId.length > 128) {
          return;
        }
        const current = this.settingsManager.getSettings().pinnedGroup;
        const next = current === msg.groupId ? '' : msg.groupId;
        await this.settingsManager.updateSetting('pinnedGroup', next);
        break;
      }
      case 'openSettings':
        await vscode.commands.executeCommand('antigravityUsage.openSettings');
        break;
      case 'selectHistoryRange':
        if (isHistoryRange(msg.range)) {
          this.currentRange = msg.range;
          await this.postState();
        }
        break;
      case 'selectHistoryMetric':
        if (isHistoryMetric(msg.metric)) {
          this.currentMetric = msg.metric;
          await this.postState();
        }
        break;
      case 'clearHistory':
        await vscode.commands.executeCommand('antigravityUsage.clearHistory');
        await this.postState();
        break;
      case 'copyInstallCommand':
        await vscode.env.clipboard.writeText(getInstallCommand());
        void vscode.window.showInformationMessage(t('error.cliNotFound.copied'));
        break;
      case 'openInstallDocs':
        await vscode.env.openExternal(vscode.Uri.parse(INSTALL_DOCS_URL));
        break;
      case 'cycleLanguage': {
        const order: LanguageSetting[] = ['en', 'zh-tw', 'ja', 'ko'];
        const curSetting = this.settingsManager.getSettings().language;
        const effective =
          curSetting === 'auto' ? resolveLocale(vscode.env.language) : curSetting;
        const idx = order.indexOf(effective);
        const next = order[(idx + 1) % order.length];
        await this.settingsManager.updateSetting('language', next);
        break;
      }
    }
  }

  private getLocalizedStrings(): Record<string, string> {
    return {
      title: t('dashboard.title'),
      tabOverview: t('dashboard.tab.overview'),
      tabHistory: t('dashboard.tab.history'),
      lastUpdated: t('dashboard.lastUpdated', '{0}'),
      refresh: t('dashboard.refresh'),
      modeRemaining: t('dashboard.displayMode.remaining'),
      modeUsed: t('dashboard.displayMode.used'),
      demoBadge: t('dashboard.demoBadge'),
      enableDemo: t('dashboard.enableDemo'),
      disableDemo: t('dashboard.disableDemo'),
      settings: t('dashboard.settings'),
      switchLanguage: t('dashboard.switchLanguage'),
      moreModels: t('dashboard.moreModels', '{0}'),
      window5h: t('tooltip.window5h'),
      windowWeekly: t('tooltip.windowWeekly'),
      pinGroup: t('dashboard.pinGroup'),
      pinnedGroup: t('dashboard.pinnedGroup'),
      remainingLabel: t('dashboard.remainingLabel', '{0}'),
      usedLabel: t('dashboard.usedLabel', '{0}'),
      resetsIn: t('dashboard.resetsIn', '{0}'),
      usingCredits: t('dashboard.usingCredits'),
      aiCreditsTitle: t('dashboard.aiCredits.title'),
      aiCreditsEnabled: t('dashboard.aiCredits.enabled'),
      aiCreditsDisabled: t('dashboard.aiCredits.disabled'),
      aiCreditsRemaining: t('dashboard.aiCredits.remaining', '{0}'),
      noGroups: t('dashboard.noGroups'),
      loading: t('statusbar.loading'),
      range6h: t('history.range.6h'),
      range24h: t('history.range.24h'),
      range7d: t('history.range.7d'),
      allGroups: t('history.allGroups'),
      statsMin: t('history.stats.min'),
      statsMax: t('history.stats.max'),
      statsDelta: t('history.stats.delta'),
      clearHistory: t('history.clear'),
      historyEmpty: t('history.empty'),
      collectionNote: t('history.collectionNote'),
      tryDemo: t('error.tryDemo'),
      openSettings: t('error.openSettings'),
      retry: t('error.retry'),
      errCliNotFoundTitle: t('error.cliNotFound.title'),
      errCliNotFoundBody: t('error.cliNotFound.body'),
      errCliStep1: t('error.cliNotFound.step1'),
      errCliStep2: t('error.cliNotFound.step2'),
      errCliStep3: t('error.cliNotFound.step3'),
      errCliDocs: t('error.cliNotFound.docs'),
      errCliCopyCmd: t('error.cliNotFound.copyCmd'),
      installCommand: getInstallCommand(),
      errNotAuthTitle: t('error.notAuthenticated.title'),
      errNotAuthBody: t('error.notAuthenticated.body'),
      errApiKeyTitle: t('error.apiKeyMode.title'),
      errApiKeyBody: t('error.apiKeyMode.body'),
      errTimeoutTitle: t('error.timeout.title'),
      errTimeoutBody: t('error.timeout.body'),
      errParseTitle: t('error.parseError.title'),
      errParseBody: t('error.parseError.body'),
      errUnknownTitle: t('error.unknown.title'),
      errUnknownBody: t('error.unknown.body'),
    };
  }

  private buildHtml(webview: vscode.Webview): string {
    const nonce = crypto.randomBytes(16).toString('base64');
    const stringsJson = JSON.stringify(this.getLocalizedStrings()).replace(
      /</g,
      '\\u003c'
    );

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';" />
  <title>Antigravity Usage</title>
  <style>
    :root {
      --radius: 12px;
      --radius-sm: 8px;
      --gap: 10px;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 10px 12px 14px;
      color: var(--vscode-foreground);
      background: var(--vscode-sideBar-background);
      font-family: var(--vscode-font-family);
      font-size: var(--vscode-font-size, 13px);
      line-height: 1.4;
    }
    button {
      font-family: inherit;
      font-size: 11px;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
      border: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.22));
      border-radius: 999px;
      padding: 4px 10px;
      background: var(--vscode-button-secondaryBackground, rgba(128,128,128,0.14));
      color: var(--vscode-button-secondaryForeground, var(--vscode-foreground));
      transition: transform 0.12s ease, background 0.15s ease;
    }
    button:hover {
      background: var(--vscode-button-secondaryHoverBackground, rgba(128,128,128,0.26));
    }
    button:active {
      transform: scale(0.97);
    }
    button.primary {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border-color: transparent;
      font-weight: 600;
    }
    button.primary:hover {
      background: var(--vscode-button-hoverBackground);
    }
    button.active {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      border-color: transparent;
      font-weight: 600;
    }
    .icon-btn {
      padding: 4px 8px;
      min-width: 26px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      font-size: 12px;
    }
    @keyframes spinIcon {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    .icon-btn.spinning {
      animation: spinIcon 0.9s linear infinite;
      opacity: 0.72;
      pointer-events: none;
    }
    .top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 10px;
    }
    .status-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      white-space: nowrap;
      flex-shrink: 0;
      font-size: 11px;
      color: var(--vscode-descriptionForeground);
      background: var(--vscode-editor-background, rgba(128,128,128,0.08));
      border: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.2));
      padding: 3px 9px;
      border-radius: 999px;
    }
    .toolbar {
      display: flex;
      align-items: center;
      flex-wrap: nowrap;
      gap: 4px;
      flex-shrink: 0;
    }
    .tabs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px;
      padding: 3px;
      margin-bottom: 12px;
      border-radius: 999px;
      background: var(--vscode-editor-background, rgba(128,128,128,0.1));
      border: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.2));
    }
    .tab-btn {
      padding: 5px 8px;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      border: none;
      background: transparent;
      border-radius: 999px;
    }
    .tab-btn.active {
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
    }
    .badge {
      display: inline-flex;
      align-items: center;
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
      background: var(--vscode-badge-background);
      color: var(--vscode-badge-foreground);
    }
    .badge.demo {
      background: var(--vscode-charts-blue, #3794ff);
      color: #ffffff;
    }
    .badge.credits {
      background: var(--vscode-charts-yellow, #cca700);
      color: #000000;
    }
    .stack {
      display: flex;
      flex-direction: column;
      gap: var(--gap);
    }
    .card {
      border: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.22));
      border-radius: var(--radius);
      padding: 11px 12px;
      background: var(--vscode-editor-background, rgba(128,128,128,0.06));
    }
    .card.tone-normal { border-left: 3px solid var(--vscode-charts-green, #388a34); }
    .card.tone-warning { border-left: 3px solid var(--vscode-charts-yellow, #cca700); }
    .card.tone-critical, .card.tone-exhausted { border-left: 3px solid var(--vscode-charts-red, #f14c4c); }
    .card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      margin-bottom: 6px;
    }
    .card-title-wrap {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .card-title {
      font-weight: 700;
      font-size: 13px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .pct-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 6px;
    }
    .pct-value {
      font-weight: 800;
      font-size: 18px;
      letter-spacing: -0.02em;
    }
    .reset-pill {
      font-size: 11px;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--vscode-input-background, rgba(128,128,128,0.14));
      color: var(--vscode-descriptionForeground);
      white-space: nowrap;
    }
    .progress-track {
      width: 100%;
      height: 10px;
      border-radius: 999px;
      background: var(--vscode-input-background, rgba(128,128,128,0.18));
      overflow: hidden;
      margin-bottom: 8px;
    }
    .progress-fill {
      height: 100%;
      border-radius: 999px;
      transition: width 0.3s ease;
      background-image: linear-gradient(
        90deg,
        rgba(255,255,255,0) 0%,
        rgba(255,255,255,0.22) 50%,
        rgba(255,255,255,0) 100%
      );
      background-size: 200% 100%;
    }
    .health-normal {
      background-color: var(--vscode-charts-green, #388a34);
    }
    .health-warning {
      background-color: var(--vscode-charts-yellow, #cca700);
    }
    .health-critical, .health-exhausted {
      background-color: var(--vscode-charts-red, #f14c4c);
      animation: pulseWarn 1.8s ease-in-out infinite;
    }
    @keyframes pulseWarn {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.72; }
    }
    .mascot-btn {
      cursor: pointer;
      user-select: none;
      white-space: nowrap;
      font-size: 12px;
      font-weight: 600;
      padding: 1px 4px;
      border-radius: 999px;
      transition: transform 0.15s ease;
    }
    .mascot-btn:hover {
      transform: scale(1.08);
    }
    .window-block {
      padding: 7px 9px;
      border-radius: var(--radius-sm);
      background: var(--vscode-input-background, rgba(128,128,128,0.09));
      margin-bottom: 6px;
    }
    .window-block:last-of-type {
      margin-bottom: 8px;
    }
    .window-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 4px 8px;
      margin-bottom: 5px;
    }
    .window-name {
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .window-pct {
      font-size: 13px;
      font-weight: 800;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .window-meta {
      display: flex;
      justify-content: flex-end;
      margin-top: 5px;
    }
    .reset-pill {
      font-size: 10px;
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--vscode-editor-background, rgba(128,128,128,0.14));
      color: var(--vscode-descriptionForeground);
      white-space: nowrap;
    }
    .progress-track.slim {
      height: 8px;
      margin-bottom: 0;
    }
    .models-row {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: 2px;
    }
    .model-chip {
      font-size: 10px;
      padding: 1px 7px;
      border-radius: 999px;
      border: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.25));
      color: var(--vscode-descriptionForeground);
    }
    .model-chip-toggle {
      font-size: 10px;
      padding: 1px 7px;
      border-radius: 999px;
      cursor: pointer;
    }
    .empty-state {
      text-align: center;
      padding: 18px 12px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
    }
    .empty-face {
      font-size: 16px;
      font-weight: 700;
    }
    .error-card {
      border-left: 3px solid var(--vscode-charts-yellow, #cca700);
    }
    .error-title {
      font-weight: 700;
      margin-bottom: 4px;
    }
    .error-body {
      color: var(--vscode-descriptionForeground);
      font-size: 12px;
      margin-bottom: 8px;
    }
    .steps-box {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-bottom: 10px;
      font-size: 11px;
    }
    .cmd-row {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 5px 8px;
      border-radius: var(--radius-sm);
      background: var(--vscode-textCodeBlock-background, rgba(128,128,128,0.14));
      border: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.25));
    }
    .cmd-code {
      flex: 1;
      font-family: var(--vscode-editor-font-family, monospace);
      font-size: 11px;
      word-break: break-all;
      user-select: all;
    }
    .btn-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .history-controls {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .pill-row {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .chart-wrap {
      position: relative;
      width: 100%;
      border: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.22));
      border-radius: var(--radius);
      padding: 8px 6px 6px;
      background: var(--vscode-editor-background, rgba(128,128,128,0.06));
    }
    .chart-svg {
      width: 100%;
      height: auto;
      display: block;
    }
    .chart-tooltip {
      position: absolute;
      pointer-events: none;
      background: var(--vscode-editorWidget-background, var(--vscode-sideBar-background));
      border: 1px solid var(--vscode-panel-border, rgba(128,128,128,0.4));
      border-radius: var(--radius-sm);
      padding: 5px 8px;
      font-size: 11px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.25);
      display: none;
      z-index: 10;
      min-width: 120px;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 6px;
      font-size: 11px;
    }
    .legend-item {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .legend-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      display: inline-block;
    }
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      margin-top: 6px;
      font-size: 11px;
    }
    .stat-box {
      padding: 5px 7px;
      border-radius: var(--radius-sm);
      background: var(--vscode-input-background, rgba(128,128,128,0.12));
      text-align: center;
    }
    .stat-label {
      color: var(--vscode-descriptionForeground);
      font-size: 10px;
    }
    .stat-val {
      font-weight: 700;
      font-size: 12px;
    }
    .note {
      font-size: 11px;
      color: var(--vscode-descriptionForeground);
    }
    .footer-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }
  </style>
</head>
<body>
  <div id="app"></div>
  <script nonce="${nonce}">
    (function () {
      const vscode = acquireVsCodeApi();
      let STR = ${stringsJson};
      const CHART_COLORS = [
        'var(--vscode-charts-blue, #3794ff)',
        'var(--vscode-charts-green, #388a34)',
        'var(--vscode-charts-yellow, #cca700)',
        'var(--vscode-charts-red, #f14c4c)',
        'var(--vscode-charts-purple, #b180d7)',
        'var(--vscode-charts-orange, #d18616)'
      ];

      let activeTab = 'overview';
      let selectedHistoryGroup = 'all';
      let latestPayload = null;
      let mascotIndex = 0;
      const expandedModelGroups = new Set();
      const autoRefreshedResets = new Set();

      function formatCountdownLocal(resetsAt) {
        if (!resetsAt) return '';
        const targetMs = Date.parse(resetsAt);
        if (!Number.isFinite(targetMs)) return '';
        const diffSec = Math.floor((targetMs - Date.now()) / 1000);
        if (diffSec <= 0) return '0m';
        const days = Math.floor(diffSec / 86400);
        const hours = Math.floor((diffSec % 86400) / 3600);
        const minutes = Math.floor((diffSec % 3600) / 60);
        if (days > 0) return days + 'd ' + hours + 'h';
        if (hours > 0) return hours + 'h ' + minutes + 'm';
        return Math.max(1, minutes) + 'm';
      }

      function pickHistoryValue(groupEntry, metric, isUsed) {
        if (!groupEntry) return null;
        if (metric === '5h') {
          if (isUsed) {
            return groupEntry.fiveHourUsed !== undefined
              ? groupEntry.fiveHourUsed
              : (groupEntry.fiveHourRemaining !== undefined ? 100 - groupEntry.fiveHourRemaining : groupEntry.usedPercent);
          }
          return groupEntry.fiveHourRemaining !== undefined
            ? groupEntry.fiveHourRemaining
            : groupEntry.remainingPercent;
        }
        if (metric === 'weekly') {
          if (isUsed) {
            return groupEntry.weeklyUsed !== undefined
              ? groupEntry.weeklyUsed
              : (groupEntry.weeklyRemaining !== undefined ? 100 - groupEntry.weeklyRemaining : groupEntry.usedPercent);
          }
          return groupEntry.weeklyRemaining !== undefined
            ? groupEntry.weeklyRemaining
            : groupEntry.remainingPercent;
        }
        return isUsed ? groupEntry.usedPercent : groupEntry.remainingPercent;
      }

      const KAOMOJI_BY_LEVEL = {
        normal: ['ʕ•ᴥ•ʔ🍊', '( ˘ω˘ )🍊', 'ʕ·ᴥ·ʔ✨'],
        warning: ['ʕ•ᴥ•;ʔ🍊', 'ʕ・_・ʔ💧', '(・ω・;)'],
        critical: ['ʕ°Д°;ʔ🔥', 'ʕ>_<ʔ💦', 'ʕ;_;ʔ'],
        exhausted: ['ʕ×_×ʔ🪫', 'ʕ _ _ ʔ..zzZ', '_(┐「ε:)_🍊']
      };

      function fmt(template, value) {
        return String(template || '').replace('{0}', String(value));
      }

      function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
      }

      function svgEl(tag, attrs) {
        const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
        if (attrs) {
          for (const [k, v] of Object.entries(attrs)) {
            node.setAttribute(k, String(v));
          }
        }
        return node;
      }

      function formatShortTime(iso) {
        if (!iso) return '-';
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '-';
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
      }

      function formatExactReset(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '';
        const now = new Date();
        const sameDay =
          d.getFullYear() === now.getFullYear() &&
          d.getMonth() === now.getMonth() &&
          d.getDate() === now.getDate();
        if (sameDay) {
          return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }
        return d.toLocaleString([], {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        });
      }

      function formatAxisTime(iso, range) {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '';
        if (range === '7d') {
          return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
        }
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      }

      function getHealthLevel(rem, warn, crit) {
        if (rem <= 0) return 'exhausted';
        if (rem <= crit) return 'critical';
        if (rem <= warn) return 'warning';
        return 'normal';
      }

      function getMoodEmoji(level) {
        switch (level) {
          case 'exhausted': return '🪫';
          case 'critical': return '🔥';
          case 'warning': return '🌤️';
          default: return '🍊';
        }
      }

      function shortenWindowLabel(label) {
        const l = String(label || '');
        if (/five\\s*hour|5h/i.test(l)) return '⚡ ' + (STR.window5h || '5h');
        if (/weekly|7d|seven\\s*day/i.test(l)) return '📅 ' + (STR.windowWeekly || 'Weekly');
        return l.replace(/\\s*limit\\s*remaining/i, '').trim() || l;
      }

      function windowSortRank(label) {
        const l = String(label || '');
        if (/five\\s*hour|5h/i.test(l)) return 0;
        if (/weekly|7d|seven\\s*day/i.test(l)) return 1;
        return 2;
      }

      function getOverallLevel(payload) {
        const groups = payload && payload.state && payload.state.snapshot && payload.state.snapshot.groups;
        if (!groups || groups.length === 0) return 'normal';
        const minRem = Math.min(...groups.map((g) => g.remainingPercent));
        return getHealthLevel(
          minRem,
          payload.settings.warningThresholdPercent,
          payload.settings.criticalThresholdPercent
        );
      }

      function getErrorCopy(code) {
        switch (code) {
          case 'CLI_NOT_FOUND':
            return { title: STR.errCliNotFoundTitle, body: STR.errCliNotFoundBody };
          case 'NOT_AUTHENTICATED':
            return { title: STR.errNotAuthTitle, body: STR.errNotAuthBody };
          case 'API_KEY_MODE':
            return { title: STR.errApiKeyTitle, body: STR.errApiKeyBody };
          case 'TIMEOUT':
            return { title: STR.errTimeoutTitle, body: STR.errTimeoutBody };
          case 'PARSE_ERROR':
            return { title: STR.errParseTitle, body: STR.errParseBody };
          default:
            return { title: STR.errUnknownTitle, body: STR.errUnknownBody };
        }
      }

      function renderHeader(payload) {
        const { state, settings } = payload;
        const isDemo = settings.dataSource === 'demo' || (state.snapshot && state.snapshot.source === 'demo');
        const overallLevel = getOverallLevel(payload);
        const faces = KAOMOJI_BY_LEVEL[overallLevel] || KAOMOJI_BY_LEVEL.normal;
        const face = faces[mascotIndex % faces.length];

        const top = el('div', 'top-bar');

        const pill = el('div', 'status-pill');
        const mascot = el('span', 'mascot-btn', face);
        mascot.title = 'Click me!';
        mascot.addEventListener('click', () => {
          mascotIndex = (mascotIndex + 1) % faces.length;
          render();
        });
        pill.appendChild(mascot);
        pill.appendChild(el('span', '', state.lastUpdatedAt ? formatShortTime(state.lastUpdatedAt) : STR.loading));
        if (isDemo) {
          pill.appendChild(el('span', 'badge demo', STR.demoBadge));
        }
        top.appendChild(pill);

        const toolbar = el('div', 'toolbar');

        const isLoading = state.status === 'loading';
        const refreshBtn = el('button', 'icon-btn' + (isLoading ? ' spinning' : ''), '↻');
        refreshBtn.title = STR.refresh;
        if (isLoading) refreshBtn.disabled = true;
        refreshBtn.addEventListener('click', () => vscode.postMessage({ type: 'refresh' }));
        toolbar.appendChild(refreshBtn);

        const isUsed = settings.displayMode === 'used';
        const modeBtn = el('button', 'icon-btn' + (isUsed ? ' active' : ''), isUsed ? STR.modeUsed : STR.modeRemaining);
        modeBtn.addEventListener('click', () => vscode.postMessage({ type: 'toggleDisplayMode' }));
        toolbar.appendChild(modeBtn);

        if (isDemo) {
          const exitDemoBtn = el('button', 'icon-btn active', '✕ ' + STR.demoBadge);
          exitDemoBtn.title = STR.disableDemo;
          exitDemoBtn.addEventListener('click', () => vscode.postMessage({ type: 'toggleDemoMode' }));
          toolbar.appendChild(exitDemoBtn);
        }

        const langBtn = el('button', 'icon-btn', '🌐');
        langBtn.title = STR.switchLanguage + ' (' + (settings.language || 'auto') + ')';
        langBtn.addEventListener('click', () => vscode.postMessage({ type: 'cycleLanguage' }));
        toolbar.appendChild(langBtn);

        const settingsBtn = el('button', 'icon-btn', '⚙');
        settingsBtn.title = STR.settings;
        settingsBtn.addEventListener('click', () => vscode.postMessage({ type: 'openSettings' }));
        toolbar.appendChild(settingsBtn);

        top.appendChild(toolbar);
        return top;
      }

      function renderTabs() {
        const tabs = el('div', 'tabs');
        const ovBtn = el('button', 'tab-btn' + (activeTab === 'overview' ? ' active' : ''), '🍊 ' + STR.tabOverview);
        ovBtn.addEventListener('click', () => { activeTab = 'overview'; render(); });

        const hiBtn = el('button', 'tab-btn' + (activeTab === 'history' ? ' active' : ''), '📈 ' + STR.tabHistory);
        hiBtn.addEventListener('click', () => { activeTab = 'history'; render(); });

        tabs.appendChild(ovBtn);
        tabs.appendChild(hiBtn);
        return tabs;
      }

      function renderErrorCard(error) {
        const copy = getErrorCopy(error.code);
        const card = el('div', 'card error-card');
        card.appendChild(el('div', 'error-title', '💡 ' + copy.title));
        card.appendChild(el('div', 'error-body', copy.body));

        if (error.code === 'CLI_NOT_FOUND') {
          const steps = el('div', 'steps-box');
          steps.appendChild(el('div', '', STR.errCliStep1));

          const cmdRow = el('div', 'cmd-row');
          cmdRow.appendChild(el('code', 'cmd-code', STR.installCommand));
          const copyBtn = el('button', '', STR.errCliCopyCmd);
          copyBtn.addEventListener('click', () => vscode.postMessage({ type: 'copyInstallCommand' }));
          cmdRow.appendChild(copyBtn);
          steps.appendChild(cmdRow);

          steps.appendChild(el('div', '', STR.errCliStep2));
          steps.appendChild(el('div', '', STR.errCliStep3));
          card.appendChild(steps);
        }

        const row = el('div', 'btn-row');
        const demoBtn = el('button', 'primary', '🧪 ' + STR.tryDemo);
        demoBtn.addEventListener('click', () => vscode.postMessage({ type: 'toggleDemoMode' }));
        row.appendChild(demoBtn);

        if (error.code === 'CLI_NOT_FOUND') {
          const docsBtn = el('button', '', STR.errCliDocs);
          docsBtn.addEventListener('click', () => vscode.postMessage({ type: 'openInstallDocs' }));
          row.appendChild(docsBtn);
        }

        const settingsBtn = el('button', '', STR.openSettings);
        settingsBtn.addEventListener('click', () => vscode.postMessage({ type: 'openSettings' }));
        row.appendChild(settingsBtn);

        const retryBtn = el('button', '', STR.retry);
        retryBtn.addEventListener('click', () => vscode.postMessage({ type: 'refresh' }));
        row.appendChild(retryBtn);

        card.appendChild(row);
        return card;
      }

      function renderOverview(payload) {
        const { state, settings, countdowns } = payload;
        const container = el('div', 'stack');

        if (state.error) {
          container.appendChild(renderErrorCard(state.error));
        }

        const snapshot = state.snapshot;
        if (!snapshot) {
          if (!state.error) {
            container.appendChild(el('div', 'card note', STR.loading));
          }
          return container;
        }

        if (!snapshot.groups || snapshot.groups.length === 0) {
          container.appendChild(el('div', 'card note', STR.noGroups));
        } else {
          for (const group of snapshot.groups) {
            const level = getHealthLevel(
              group.remainingPercent,
              settings.warningThresholdPercent,
              settings.criticalThresholdPercent
            );
            const card = el('div', 'card tone-' + level);

            const head = el('div', 'card-header');
            const titleWrap = el('div', 'card-title-wrap');
            titleWrap.appendChild(el('span', '', getMoodEmoji(level)));
            titleWrap.appendChild(el('span', 'card-title', group.name));
            if (group.usingCredits) {
              titleWrap.appendChild(el('span', 'badge credits', STR.usingCredits));
            }
            head.appendChild(titleWrap);

            const isPinned = settings.pinnedGroup &&
              (settings.pinnedGroup === group.id ||
               settings.pinnedGroup.toLowerCase() === group.name.toLowerCase());
            const pinBtn = el('button', 'icon-btn' + (isPinned ? ' active' : ''), '📌');
            pinBtn.title = isPinned ? STR.pinnedGroup : STR.pinGroup;
            pinBtn.addEventListener('click', () => vscode.postMessage({ type: 'pinGroup', groupId: group.id }));
            head.appendChild(pinBtn);
            card.appendChild(head);

            const isUsed = settings.displayMode === 'used';

            if (group.windows && group.windows.length > 0) {
              const indexedWindows = group.windows
                .map((win, origIdx) => ({ win, origIdx }))
                .sort((a, b) => windowSortRank(a.win.label) - windowSortRank(b.win.label));

              for (const { win, origIdx } of indexedWindows) {
                const wVal = Math.round(isUsed ? win.usedPercent : win.remainingPercent);
                const wLevel = getHealthLevel(
                  win.remainingPercent,
                  settings.warningThresholdPercent,
                  settings.criticalThresholdPercent
                );
                const wCd = win.resetsAt
                  ? formatCountdownLocal(win.resetsAt)
                  : (countdowns && countdowns[group.id + '::' + origIdx]);

                const block = el('div', 'window-block');
                const wHead = el('div', 'window-head');
                wHead.appendChild(el('span', 'window-name', shortenWindowLabel(win.label)));

                const pctText = isUsed ? fmt(STR.usedLabel, wVal) : fmt(STR.remainingLabel, wVal);
                wHead.appendChild(el('span', 'window-pct', pctText + (win.remainingPercent >= 100 ? ' 🌟' : '')));
                block.appendChild(wHead);

                const track = el('div', 'progress-track slim');
                track.setAttribute('role', 'progressbar');
                track.setAttribute('aria-valuemin', '0');
                track.setAttribute('aria-valuemax', '100');
                track.setAttribute('aria-valuenow', String(wVal));

                const fill = el('div', 'progress-fill health-' + wLevel);
                fill.style.width = Math.max(0, Math.min(100, wVal)) + '%';
                track.appendChild(fill);
                block.appendChild(track);

                if (wCd) {
                  const meta = el('div', 'window-meta');
                  const resetPill = el('span', 'reset-pill', '⏳ ' + wCd);
                  const exact = formatExactReset(win.resetsAt);
                  if (exact) resetPill.title = fmt(STR.resetsIn, wCd) + ' · ' + exact;
                  meta.appendChild(resetPill);
                  block.appendChild(meta);
                }

                card.appendChild(block);
              }
            } else {
              const displayVal = Math.round(isUsed ? group.usedPercent : group.remainingPercent);
              const pctText = isUsed ? fmt(STR.usedLabel, displayVal) : fmt(STR.remainingLabel, displayVal);

              const pctRow = el('div', 'pct-row');
              pctRow.appendChild(el('span', 'pct-value', pctText + (group.remainingPercent >= 100 ? ' 🌟' : '')));
              const cd = group.resetsAt
                ? formatCountdownLocal(group.resetsAt)
                : (countdowns && countdowns[group.id]);
              if (cd) {
                const resetPill = el('span', 'reset-pill', '⏳ ' + cd);
                const exact = formatExactReset(group.resetsAt);
                if (exact) resetPill.title = fmt(STR.resetsIn, cd) + ' · ' + exact;
                pctRow.appendChild(resetPill);
              }
              card.appendChild(pctRow);

              const track = el('div', 'progress-track');
              track.setAttribute('role', 'progressbar');
              track.setAttribute('aria-valuemin', '0');
              track.setAttribute('aria-valuemax', '100');
              track.setAttribute('aria-valuenow', String(displayVal));

              const fill = el('div', 'progress-fill health-' + level);
              fill.style.width = Math.max(0, Math.min(100, displayVal)) + '%';
              track.appendChild(fill);
              card.appendChild(track);
            }

            if (group.models && group.models.length > 0) {
              const modelsRow = el('div', 'models-row');
              const isExpanded = expandedModelGroups.has(group.id);
              const limit = isExpanded ? group.models.length : 2;
              const visibleModels = group.models.slice(0, limit);
              for (const model of visibleModels) {
                modelsRow.appendChild(el('span', 'model-chip', model));
              }
              if (group.models.length > 2) {
                const toggleChip = el(
                  'button',
                  'model-chip-toggle',
                  isExpanded ? '▴' : fmt(STR.moreModels, group.models.length - 2) + ' ▾'
                );
                toggleChip.addEventListener('click', () => {
                  if (expandedModelGroups.has(group.id)) {
                    expandedModelGroups.delete(group.id);
                  } else {
                    expandedModelGroups.add(group.id);
                  }
                  render();
                });
                modelsRow.appendChild(toggleChip);
              }
              card.appendChild(modelsRow);
            }

            container.appendChild(card);
          }
        }

        if (snapshot.aiCreditsEnabled !== undefined || snapshot.aiCreditsRemaining !== undefined) {
          const creditsCard = el('div', 'card');
          const cHead = el('div', 'card-header');
          cHead.appendChild(el('span', 'card-title', '🪙 ' + STR.aiCreditsTitle));
          const enabled = snapshot.aiCreditsEnabled !== false;
          cHead.appendChild(el('span', 'badge', enabled ? STR.aiCreditsEnabled : STR.aiCreditsDisabled));
          creditsCard.appendChild(cHead);
          if (snapshot.aiCreditsRemaining !== undefined) {
            creditsCard.appendChild(el('div', 'note', fmt(STR.aiCreditsRemaining, snapshot.aiCreditsRemaining)));
          }
          container.appendChild(creditsCard);
        }

        return container;
      }

      function renderSvgChart(history, visibleGroupIds, groupColorMap, isUsed, activeMetric) {
        const samples = history.samples || [];
        const wrap = el('div', 'chart-wrap');
        const W = 320;
        const H = 160;
        const padL = 32;
        const padR = 10;
        const padT = 10;
        const padB = 24;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;

        const svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'chart-svg' });

        for (const pct of [0, 25, 50, 75, 100]) {
          const y = padT + plotH - (pct / 100) * plotH;
          svg.appendChild(svgEl('line', {
            x1: padL, y1: y, x2: W - padR, y2: y,
            stroke: 'var(--vscode-panel-border, rgba(128,128,128,0.25))',
            'stroke-width': 1,
            'stroke-dasharray': pct === 0 ? '' : '2,2'
          }));
          const label = svgEl('text', {
            x: padL - 4, y: y + 3,
            'text-anchor': 'end',
            fill: 'var(--vscode-descriptionForeground, #888)',
            'font-size': 9
          });
          label.textContent = pct + '%';
          svg.appendChild(label);
        }

        if (samples.length > 0) {
          const idxs = samples.length === 1 ? [0] : [0, Math.floor((samples.length - 1) / 2), samples.length - 1];
          const seen = new Set();
          for (const idx of idxs) {
            if (seen.has(idx)) continue;
            seen.add(idx);
            const x = samples.length === 1 ? padL + plotW / 2 : padL + (idx / (samples.length - 1)) * plotW;
            const tLabel = svgEl('text', {
              x: x, y: H - 6,
              'text-anchor': idx === 0 ? 'start' : idx === samples.length - 1 ? 'end' : 'middle',
              fill: 'var(--vscode-descriptionForeground, #888)',
              'font-size': 9
            });
            tLabel.textContent = formatAxisTime(samples[idx].timestamp, history.range);
            svg.appendChild(tLabel);
          }
        }

        for (const gid of visibleGroupIds) {
          const pts = [];
          for (let i = 0; i < samples.length; i++) {
            const g = samples[i].groups && samples[i].groups[gid];
            if (!g) continue;
            const x = samples.length === 1 ? padL + plotW / 2 : padL + (i / (samples.length - 1)) * plotW;
            const rawPct = pickHistoryValue(g, activeMetric, isUsed);
            if (rawPct === null) continue;
            const y = padT + plotH - (Math.max(0, Math.min(100, rawPct)) / 100) * plotH;
            pts.push(x.toFixed(1) + ',' + y.toFixed(1));
          }
          if (pts.length >= 2) {
            svg.appendChild(svgEl('polyline', {
              fill: 'none',
              stroke: groupColorMap[gid],
              'stroke-width': 2.2,
              'stroke-linejoin': 'round',
              'stroke-linecap': 'round',
              points: pts.join(' ')
            }));
          } else if (pts.length === 1) {
            const [cx, cy] = pts[0].split(',');
            svg.appendChild(svgEl('circle', {
              cx: cx, cy: cy, r: 3.5,
              fill: groupColorMap[gid]
            }));
          }
        }

        const hoverLine = svgEl('line', {
          x1: 0, y1: padT, x2: 0, y2: padT + plotH,
          stroke: 'var(--vscode-foreground, #ccc)',
          'stroke-width': 1,
          'stroke-dasharray': '2,2',
          style: 'display:none;'
        });
        svg.appendChild(hoverLine);

        const tooltip = el('div', 'chart-tooltip');

        svg.addEventListener('mousemove', (ev) => {
          if (samples.length === 0) return;
          const rect = svg.getBoundingClientRect();
          const relX = ((ev.clientX - rect.left) / rect.width) * W;
          if (relX < padL || relX > W - padR) {
            hoverLine.style.display = 'none';
            tooltip.style.display = 'none';
            return;
          }
          const ratio = samples.length === 1 ? 0 : (relX - padL) / plotW;
          const idx = Math.max(0, Math.min(samples.length - 1, Math.round(ratio * (samples.length - 1))));
          const sample = samples[idx];
          const snapX = samples.length === 1 ? padL + plotW / 2 : padL + (idx / (samples.length - 1)) * plotW;

          hoverLine.setAttribute('x1', snapX.toFixed(1));
          hoverLine.setAttribute('x2', snapX.toFixed(1));
          hoverLine.style.display = 'block';

          while (tooltip.firstChild) tooltip.removeChild(tooltip.firstChild);
          tooltip.appendChild(el('div', 'note', formatShortTime(sample.timestamp)));
          for (const gid of visibleGroupIds) {
            const g = sample.groups && sample.groups[gid];
            if (!g) continue;
            const rawPct = pickHistoryValue(g, activeMetric, isUsed);
            if (rawPct === null) continue;
            const row = el('div', '', (history.groupNames[gid] || gid) + ': ' + Math.round(rawPct) + '%');
            row.style.color = groupColorMap[gid];
            row.style.fontWeight = '600';
            tooltip.appendChild(row);
          }

          tooltip.style.display = 'block';
          const leftPx = Math.min(rect.width - 130, Math.max(6, (snapX / W) * rect.width + 8));
          tooltip.style.left = leftPx + 'px';
          tooltip.style.top = '8px';
        });

        svg.addEventListener('mouseleave', () => {
          hoverLine.style.display = 'none';
          tooltip.style.display = 'none';
        });

        wrap.appendChild(svg);
        wrap.appendChild(tooltip);

        const legend = el('div', 'legend');
        for (const gid of visibleGroupIds) {
          const item = el('div', 'legend-item');
          const dot = el('span', 'legend-dot');
          dot.style.background = groupColorMap[gid];
          item.appendChild(dot);
          item.appendChild(el('span', '', history.groupNames[gid] || gid));
          legend.appendChild(item);
        }
        wrap.appendChild(legend);
        return wrap;
      }

      function renderHistory(payload) {
        const { history, activeRange, activeMetric, settings } = payload;
        const metric = activeMetric || '5h';
        const isUsed = settings && settings.displayMode === 'used';
        const container = el('div', 'stack');

        const controls = el('div', 'history-controls');
        const rangeRow = el('div', 'pill-row');
        for (const [r, lbl] of [['6h', STR.range6h], ['24h', STR.range24h], ['7d', STR.range7d]]) {
          const btn = el('button', activeRange === r ? 'active' : '', lbl);
          btn.addEventListener('click', () => vscode.postMessage({ type: 'selectHistoryRange', range: r }));
          rangeRow.appendChild(btn);
        }
        controls.appendChild(rangeRow);

        const metricRow = el('div', 'pill-row');
        for (const [m, lbl] of [
          ['5h', '⚡ ' + (STR.window5h || '5h')],
          ['weekly', '📅 ' + (STR.windowWeekly || 'Weekly')]
        ]) {
          const btn = el('button', metric === m ? 'active' : '', lbl);
          btn.addEventListener('click', () => vscode.postMessage({ type: 'selectHistoryMetric', metric: m }));
          metricRow.appendChild(btn);
        }
        controls.appendChild(metricRow);

        const groupIds = history.groupIds || [];
        if (selectedHistoryGroup !== 'all' && !groupIds.includes(selectedHistoryGroup)) {
          selectedHistoryGroup = 'all';
        }

        if (groupIds.length > 0) {
          const filterRow = el('div', 'pill-row');
          const allBtn = el('button', selectedHistoryGroup === 'all' ? 'active' : '', STR.allGroups);
          allBtn.addEventListener('click', () => { selectedHistoryGroup = 'all'; render(); });
          filterRow.appendChild(allBtn);

          for (const gid of groupIds) {
            const btn = el('button', selectedHistoryGroup === gid ? 'active' : '', history.groupNames[gid] || gid);
            btn.addEventListener('click', () => { selectedHistoryGroup = gid; render(); });
            filterRow.appendChild(btn);
          }
          controls.appendChild(filterRow);
        }
        container.appendChild(controls);

        if (!history.samples || history.samples.length === 0) {
          const emptyCard = el('div', 'card empty-state');
          emptyCard.appendChild(el('div', 'empty-face', 'ʕ ˘ω˘ ʔ 🍊'));
          emptyCard.appendChild(el('div', 'note', STR.historyEmpty));
          container.appendChild(emptyCard);
        } else {
          const groupColorMap = {};
          groupIds.forEach((gid, idx) => {
            groupColorMap[gid] = CHART_COLORS[idx % CHART_COLORS.length];
          });
          const visibleGroupIds = selectedHistoryGroup === 'all' ? groupIds : [selectedHistoryGroup];

          container.appendChild(renderSvgChart(history, visibleGroupIds, groupColorMap, isUsed, metric));

          for (const gid of visibleGroupIds) {
            const st = history.stats && history.stats[gid];
            if (!st) continue;
            const card = el('div', 'card');
            card.appendChild(el('div', 'card-title', history.groupNames[gid] || gid));
            const grid = el('div', 'stats-grid');

            const minVal = isUsed ? Math.round(100 - st.maxRemaining) : Math.round(st.minRemaining);
            const maxVal = isUsed ? Math.round(100 - st.minRemaining) : Math.round(st.maxRemaining);
            const deltaVal = isUsed ? Math.round(-st.deltaRemaining) : Math.round(st.deltaRemaining);

            const minBox = el('div', 'stat-box');
            minBox.appendChild(el('div', 'stat-label', STR.statsMin));
            minBox.appendChild(el('div', 'stat-val', minVal + '%'));
            grid.appendChild(minBox);

            const maxBox = el('div', 'stat-box');
            maxBox.appendChild(el('div', 'stat-label', STR.statsMax));
            maxBox.appendChild(el('div', 'stat-val', maxVal + '%'));
            grid.appendChild(maxBox);

            const deltaPrefix = deltaVal > 0 ? '+' : '';
            const deltaBox = el('div', 'stat-box');
            deltaBox.appendChild(el('div', 'stat-label', STR.statsDelta));
            deltaBox.appendChild(el('div', 'stat-val', deltaPrefix + deltaVal + '%'));
            grid.appendChild(deltaBox);

            card.appendChild(grid);
            container.appendChild(card);
          }
        }

        const footer = el('div', 'card footer-row');
        footer.appendChild(el('span', 'note', STR.collectionNote));
        const clearBtn = el('button', '', '🗑 ' + STR.clearHistory);
        clearBtn.addEventListener('click', () => vscode.postMessage({ type: 'clearHistory' }));
        footer.appendChild(clearBtn);
        container.appendChild(footer);

        return container;
      }

      function render() {
        const app = document.getElementById('app');
        if (!app || !latestPayload) return;
        if (latestPayload.strings) {
          STR = latestPayload.strings;
        }
        while (app.firstChild) app.removeChild(app.firstChild);
        app.appendChild(renderHeader(latestPayload));
        app.appendChild(renderTabs());
        app.appendChild(activeTab === 'history' ? renderHistory(latestPayload) : renderOverview(latestPayload));
      }

      window.addEventListener('message', (event) => {
        const msg = event.data;
        if (msg && msg.type === 'state') {
          latestPayload = msg.payload;
          render();
        }
      });

      setInterval(() => {
        if (!latestPayload || !latestPayload.state || !latestPayload.state.snapshot) return;
        const groups = latestPayload.state.snapshot.groups || [];
        let shouldAutoRefresh = false;
        const nowMs = Date.now();
        for (const g of groups) {
          const resetTargets = [];
          if (g.resetsAt) resetTargets.push(g.resetsAt);
          if (g.windows) {
            for (const w of g.windows) {
              if (w.resetsAt) resetTargets.push(w.resetsAt);
            }
          }
          for (const iso of resetTargets) {
            const ms = Date.parse(iso);
            if (Number.isFinite(ms) && ms <= nowMs && !autoRefreshedResets.has(iso)) {
              autoRefreshedResets.add(iso);
              shouldAutoRefresh = true;
            }
          }
        }
        if (shouldAutoRefresh && latestPayload.state.status !== 'loading') {
          vscode.postMessage({ type: 'refresh' });
        } else if (activeTab === 'overview') {
          render();
        }
      }, 30000);

      vscode.postMessage({ type: 'ready' });
    })();
  </script>
</body>
</html>`;
  }

  public dispose(): void {
    while (this.disposables.length > 0) {
      this.disposables.pop()?.dispose();
    }
  }
}
