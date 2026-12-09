import * as vscode from 'vscode';
import {
  buildStatusBarText,
  buildTooltipMarkdown,
  getHealthLevel,
  selectPrimaryGroup,
} from '../services/formatter';
import { ExtensionSettings, PollerState } from '../types/quota';

export class StatusBarController implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem;

  constructor() {
    this.item = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Right,
      100
    );
    this.item.command = 'antigravityUsage.openDashboard';
    this.item.text = `$(sync~spin) ${vscode.l10n.t('statusbar.loading')}`;
    this.item.show();
  }

  public update(state: PollerState, settings: ExtensionSettings): void {
    this.item.tooltip = buildTooltipMarkdown(state, settings);

    if (state.status === 'loading' && !state.snapshot) {
      this.item.text = `$(sync~spin) ${vscode.l10n.t('statusbar.loading')}`;
      this.item.backgroundColor = undefined;
      return;
    }

    if (state.error && !state.snapshot) {
      if (
        state.error.code === 'CLI_NOT_FOUND' ||
        state.error.code === 'NOT_AUTHENTICATED'
      ) {
        const icon =
          state.error.code === 'NOT_AUTHENTICATED' ? '$(key)' : '$(info)';
        this.item.text = `${icon} Antigravity: ${vscode.l10n.t('statusbar.setupRequired')}`;
        this.item.backgroundColor = new vscode.ThemeColor(
          'statusBarItem.warningBackground'
        );
      } else {
        this.item.text = `$(error) Antigravity: ${vscode.l10n.t('statusbar.error')}`;
        this.item.backgroundColor = new vscode.ThemeColor(
          'statusBarItem.errorBackground'
        );
      }
      return;
    }

    const snapshot = state.snapshot;
    if (!snapshot) {
      this.item.text = '$(pulse) Antigravity';
      this.item.backgroundColor = undefined;
      return;
    }

    const primary = selectPrimaryGroup(snapshot.groups, settings.pinnedGroup);
    if (!primary) {
      this.item.text = '$(pulse) Antigravity';
      this.item.backgroundColor = undefined;
      return;
    }

    const isDemo = snapshot.source === 'demo';
    this.item.text = buildStatusBarText(primary, settings, isDemo);

    const level = getHealthLevel(
      primary.remainingPercent,
      settings.warningThresholdPercent,
      settings.criticalThresholdPercent
    );

    if (level === 'exhausted' || level === 'critical') {
      this.item.backgroundColor = new vscode.ThemeColor(
        'statusBarItem.errorBackground'
      );
    } else if (level === 'warning') {
      this.item.backgroundColor = new vscode.ThemeColor(
        'statusBarItem.warningBackground'
      );
    } else {
      this.item.backgroundColor = undefined;
    }
  }

  public dispose(): void {
    this.item.dispose();
  }
}
