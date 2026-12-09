import type * as vscodeType from 'vscode';
import {
  ExtensionSettings,
  QuotaHealthLevel,
  QuotaSnapshot,
} from '../types/quota';
import { clampPercent, getHealthLevel } from './formatter';

export interface QuotaAlert {
  groupId: string;
  groupName: string;
  level: Exclude<QuotaHealthLevel, 'normal'>;
  remainingPercent: number;
  resetsAt?: string;
  message: string;
}

export class AlertService {
  private readonly notifiedKeys = new Set<string>();

  public evaluate(
    snapshot: QuotaSnapshot,
    settings: ExtensionSettings
  ): QuotaAlert[] {
    if (!settings.enableNotifications) {
      return [];
    }

    const alerts: QuotaAlert[] = [];

    for (const group of snapshot.groups) {
      const level = getHealthLevel(
        group.remainingPercent,
        settings.warningThresholdPercent,
        settings.criticalThresholdPercent
      );

      if (level === 'normal') {
        continue;
      }

      const key = `${group.id}|${level}|${group.resetsAt ?? ''}`;
      if (this.notifiedKeys.has(key)) {
        continue;
      }

      this.notifiedKeys.add(key);
      const rem = Math.round(clampPercent(group.remainingPercent));

      let message: string;
      if (level === 'exhausted') {
        message = `Antigravity quota exhausted for ${group.name} (0% remaining).`;
      } else if (level === 'critical') {
        message = `Antigravity quota critical for ${group.name} (${rem}% remaining).`;
      } else {
        message = `Antigravity quota low for ${group.name} (${rem}% remaining).`;
      }

      alerts.push({
        groupId: group.id,
        groupName: group.name,
        level,
        remainingPercent: group.remainingPercent,
        ...(group.resetsAt ? { resetsAt: group.resetsAt } : {}),
        message,
      });
    }

    return alerts;
  }

  public async notifyIfNeeded(
    snapshot: QuotaSnapshot,
    settings: ExtensionSettings
  ): Promise<void> {
    const alerts = this.evaluate(snapshot, settings);
    if (alerts.length === 0) {
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const vscode = require('vscode') as typeof vscodeType;
    const openLabel = vscode.l10n.t('alert.openDashboard');

    for (const alert of alerts) {
      const rem = Math.round(clampPercent(alert.remainingPercent));
      const localizedMsg =
        alert.level === 'exhausted'
          ? vscode.l10n.t('alert.exhausted', alert.groupName)
          : alert.level === 'critical'
            ? vscode.l10n.t('alert.critical', alert.groupName, rem)
            : vscode.l10n.t('alert.warning', alert.groupName, rem);

      const showFn =
        alert.level === 'critical' || alert.level === 'exhausted'
          ? vscode.window.showErrorMessage
          : vscode.window.showWarningMessage;

      void showFn(localizedMsg, openLabel).then((choice) => {
        if (choice === openLabel) {
          void vscode.commands.executeCommand('antigravityUsage.openDashboard');
        }
      });
    }
  }

  public reset(): void {
    this.notifiedKeys.clear();
  }
}
