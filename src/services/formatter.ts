import type * as vscodeType from 'vscode';
import {
  DisplayMode,
  ExtensionSettings,
  ModelGroupQuota,
  PollerState,
  QuotaHealthLevel,
} from '../types/quota';
import { t } from './i18n';

export function escapeMarkdown(text: string): string {
  return text
    .replace(/[\r\n]+/g, ' ')
    .replace(/([\\`*_{}[\]()#+\-.!|<>])/g, '\\$1');
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const clamped = Math.max(0, Math.min(100, value));
  return Math.round(clamped * 100) / 100;
}

export function getHealthLevel(
  remainingPercent: number,
  warningThreshold: number,
  criticalThreshold: number
): QuotaHealthLevel {
  const rem = clampPercent(remainingPercent);
  if (rem <= 0) {
    return 'exhausted';
  }
  if (rem <= criticalThreshold) {
    return 'critical';
  }
  if (rem <= warningThreshold) {
    return 'warning';
  }
  return 'normal';
}

export function selectPrimaryGroup(
  groups: ModelGroupQuota[],
  pinnedGroup?: string
): ModelGroupQuota | undefined {
  if (groups.length === 0) {
    return undefined;
  }

  const target = pinnedGroup?.trim();
  if (target) {
    const lower = target.toLowerCase();
    const pinned = groups.find(
      (g) => g.id === target || g.name.toLowerCase() === lower
    );
    if (pinned) {
      return pinned;
    }
  }

  return groups.reduce((lowest, current) =>
    current.remainingPercent < lowest.remainingPercent ? current : lowest
  );
}

export function formatPercentValue(
  group: Pick<ModelGroupQuota, 'remainingPercent' | 'usedPercent'>,
  displayMode: DisplayMode
): string {
  const raw =
    displayMode === 'used' ? group.usedPercent : group.remainingPercent;
  return `${Math.round(clampPercent(raw))}%`;
}

export function formatCountdown(
  resetsAt?: string,
  nowMs: number = Date.now()
): string {
  if (!resetsAt) {
    return '';
  }
  const targetMs = Date.parse(resetsAt);
  if (!Number.isFinite(targetMs)) {
    return '';
  }

  const diffSec = Math.floor((targetMs - nowMs) / 1000);
  if (diffSec <= 0) {
    return '0m';
  }

  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);

  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  return `${Math.max(1, minutes)}m`;
}

export function buildStatusBarText(
  group: ModelGroupQuota,
  settings: Pick<
    ExtensionSettings,
    'displayMode' | 'warningThresholdPercent' | 'criticalThresholdPercent'
  >,
  isDemo: boolean = false
): string {
  const level = getHealthLevel(
    group.remainingPercent,
    settings.warningThresholdPercent,
    settings.criticalThresholdPercent
  );

  const icon =
    level === 'exhausted' || level === 'critical'
      ? '$(error)'
      : level === 'warning'
        ? '$(warning)'
        : '$(pulse)';

  const suffix = isDemo ? ' (Demo)' : '';
  const windows = group.windows ?? [];
  const win5h = windows.find((w) => /five\s*hour|5h/i.test(w.label));
  const winWeekly = windows.find((w) => /weekly|7d|seven\s*day/i.test(w.label));

  if (win5h && winWeekly) {
    const p5h = formatPercentValue(win5h, settings.displayMode);
    const pW = formatPercentValue(winWeekly, settings.displayMode);
    return `${icon} ${group.name}: 5h ${p5h} · W ${pW}${suffix}`;
  }

  const pct = formatPercentValue(group, settings.displayMode);
  return `${icon} ${group.name}: ${pct}${suffix}`;
}

export function buildTooltipMarkdown(
  state: PollerState,
  settings: ExtensionSettings
): vscodeType.MarkdownString {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const vscode = require('vscode') as typeof vscodeType;
  const md = new vscode.MarkdownString('', true);
  md.isTrusted = {
    enabledCommands: [
      'antigravityUsage.refresh',
      'antigravityUsage.openDashboard',
      'antigravityUsage.toggleDisplayMode',
      'antigravityUsage.toggleDemoMode',
    ],
  };
  md.supportThemeIcons = true;

  const isDemo = state.snapshot?.source === 'demo';
  const title = t('tooltip.title');
  const titleBadge = isDemo ? t('statusbar.demoSuffix') : '';
  md.appendMarkdown(`**${title}**${titleBadge}\n\n`);

  if (state.status === 'loading' && !state.snapshot) {
    md.appendMarkdown(`$(sync~spin) ${t('statusbar.loading')}\n`);
    return md;
  }

  if (state.error && !state.snapshot) {
    md.appendMarkdown(`$(warning) ${escapeMarkdown(state.error.message)}\n\n`);
    md.appendMarkdown(
      `[${t('tooltip.openDashboard')}](command:antigravityUsage.openDashboard) | [${t('error.tryDemo')}](command:antigravityUsage.toggleDemoMode)`
    );
    return md;
  }

  const snapshot = state.snapshot;
  if (!snapshot) {
    md.appendMarkdown(`${t('dashboard.noGroups')}\n\n`);
    md.appendMarkdown(
      `[${t('tooltip.refresh')}](command:antigravityUsage.refresh)`
    );
    return md;
  }

  const sourceLabel =
    snapshot.source === 'demo'
      ? t('tooltip.sourceDemo')
      : t('tooltip.sourceCli');
  md.appendMarkdown(`${t('tooltip.source', sourceLabel)}`);
  if (snapshot.accountLabel || snapshot.planName) {
    const meta = [snapshot.accountLabel, snapshot.planName]
      .filter((v): v is string => Boolean(v))
      .map((v) => escapeMarkdown(v))
      .join(' · ');
    md.appendMarkdown(` · ${meta}`);
  }
  md.appendMarkdown(`\n\n`);

  const hasDualWindows = snapshot.groups.some((g) => {
    const wins = g.windows ?? [];
    return (
      wins.some((w) => /five\s*hour|5h/i.test(w.label)) &&
      wins.some((w) => /weekly|7d|seven\s*day/i.test(w.label))
    );
  });

  if (hasDualWindows) {
    md.appendMarkdown(
      `| ${t('tooltip.group')} | ${t('tooltip.window5h')} | ${t('tooltip.windowWeekly')} |\n`
    );
    md.appendMarkdown(`| :--- | :---: | :---: |\n`);

    for (const group of snapshot.groups) {
      const wins = group.windows ?? [];
      const win5h = wins.find((w) => /five\s*hour|5h/i.test(w.label));
      const winW = wins.find((w) => /weekly|7d|seven\s*day/i.test(w.label));
      const pinMark =
        settings.pinnedGroup &&
        (settings.pinnedGroup === group.id ||
          settings.pinnedGroup.toLowerCase() === group.name.toLowerCase())
          ? ' $(pin)'
          : '';

      const fmtWin = (w?: { remainingPercent: number; usedPercent: number; resetsAt?: string }) => {
        if (!w) {
          return '-';
        }
        const p = formatPercentValue(w, settings.displayMode);
        const cd = formatCountdown(w.resetsAt);
        return cd ? `**${p}** (${cd})` : `**${p}**`;
      };

      md.appendMarkdown(
        `| ${escapeMarkdown(group.name)}${pinMark} | ${fmtWin(win5h)} | ${fmtWin(winW)} |\n`
      );
    }
  } else {
    const modeLabel =
      settings.displayMode === 'used'
        ? t('dashboard.displayMode.used')
        : t('dashboard.displayMode.remaining');
    md.appendMarkdown(`| ${t('tooltip.group')} | ${modeLabel} | ${t('tooltip.resets')} |\n`);
    md.appendMarkdown(`| :--- | :---: | :---: |\n`);

    for (const group of snapshot.groups) {
      const pct = formatPercentValue(group, settings.displayMode);
      const countdown = formatCountdown(group.resetsAt) || '-';
      const pinMark =
        settings.pinnedGroup &&
        (settings.pinnedGroup === group.id ||
          settings.pinnedGroup.toLowerCase() === group.name.toLowerCase())
          ? ' $(pin)'
          : '';
      md.appendMarkdown(
        `| ${escapeMarkdown(group.name)}${pinMark} | **${pct}** | ${countdown} |\n`
      );
    }
  }

  if (snapshot.aiCreditsEnabled) {
    const creditsText =
      snapshot.aiCreditsRemaining !== undefined
        ? t('tooltip.aiCredits', snapshot.aiCreditsRemaining)
        : `${t('dashboard.aiCredits.title')}: ${t('dashboard.aiCredits.enabled')}`;
    md.appendMarkdown(`\n$(sparkle) ${creditsText}\n`);
  }

  md.appendMarkdown(
    `\n---\n[$(refresh) ${t('tooltip.refresh')}](command:antigravityUsage.refresh) · [$(dashboard) ${t('tooltip.openDashboard')}](command:antigravityUsage.openDashboard) · [$(arrow-swap) ${settings.displayMode === 'used' ? t('dashboard.displayMode.remaining') : t('dashboard.displayMode.used')}](command:antigravityUsage.toggleDisplayMode)`
  );

  return md;
}
