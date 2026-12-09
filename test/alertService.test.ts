import { describe, expect, it } from 'vitest';
import { AlertService } from '../src/services/alertService';
import { ExtensionSettings, QuotaSnapshot } from '../src/types/quota';

function makeSettings(
  overrides: Partial<ExtensionSettings> = {}
): ExtensionSettings {
  return {
    dataSource: 'auto',
    agyPath: '',
    displayMode: 'remaining',
    pinnedGroup: '',
    refreshIntervalSeconds: 60,
    pauseWhenUnfocused: true,
    warningThresholdPercent: 30,
    criticalThresholdPercent: 10,
    enableNotifications: true,
    historyRetentionDays: 7,
    ...overrides,
  };
}

function makeSnapshot(
  groups: QuotaSnapshot['groups']
): QuotaSnapshot {
  return {
    source: 'agy-cli',
    fetchedAt: '2026-01-15T12:00:00.000Z',
    groups,
  };
}

describe('AlertService', () => {
  it('returns no alerts when notifications are disabled', () => {
    const service = new AlertService();
    const snapshot = makeSnapshot([
      {
        id: 'gemini',
        name: 'Gemini',
        models: ['gemini-2.5-pro'],
        remainingPercent: 5,
        usedPercent: 95,
      },
    ]);

    const alerts = service.evaluate(
      snapshot,
      makeSettings({ enableNotifications: false })
    );
    expect(alerts).toEqual([]);
  });

  it('triggers warning, critical, and exhausted alerts based on thresholds', () => {
    const service = new AlertService();
    const snapshot = makeSnapshot([
      {
        id: 'healthy',
        name: 'Healthy',
        models: ['m1'],
        remainingPercent: 55,
        usedPercent: 45,
      },
      {
        id: 'warn',
        name: 'WarnGroup',
        models: ['m2'],
        remainingPercent: 30,
        usedPercent: 70,
        resetsAt: '2026-01-15T15:00:00.000Z',
      },
      {
        id: 'crit',
        name: 'CritGroup',
        models: ['m3'],
        remainingPercent: 10,
        usedPercent: 90,
        resetsAt: '2026-01-15T15:00:00.000Z',
      },
      {
        id: 'empty',
        name: 'EmptyGroup',
        models: ['m4'],
        remainingPercent: 0,
        usedPercent: 100,
        resetsAt: '2026-01-15T15:00:00.000Z',
      },
    ]);

    const alerts = service.evaluate(snapshot, makeSettings());
    expect(alerts).toHaveLength(3);
    expect(alerts.map((a) => [a.groupId, a.level])).toEqual([
      ['warn', 'warning'],
      ['crit', 'critical'],
      ['empty', 'exhausted'],
    ]);
    expect(alerts[0].message).toContain('WarnGroup');
    expect(alerts[0].message).toContain('30%');
    expect(alerts[1].message).toContain('critical');
    expect(alerts[2].message).toContain('exhausted');
  });

  it('deduplicates repeated alerts within the same reset window', () => {
    const service = new AlertService();
    const settings = makeSettings();
    const snapshot = makeSnapshot([
      {
        id: 'claude',
        name: 'Claude',
        models: ['claude-sonnet-4'],
        remainingPercent: 25,
        usedPercent: 75,
        resetsAt: '2026-01-15T15:00:00.000Z',
      },
    ]);

    expect(service.evaluate(snapshot, settings)).toHaveLength(1);
    expect(service.evaluate(snapshot, settings)).toHaveLength(0);
  });

  it('fires a new alert when severity escalates or reset window changes', () => {
    const service = new AlertService();
    const settings = makeSettings();

    const first = makeSnapshot([
      {
        id: 'claude',
        name: 'Claude',
        models: ['claude-sonnet-4'],
        remainingPercent: 25,
        usedPercent: 75,
        resetsAt: '2026-01-15T15:00:00.000Z',
      },
    ]);
    expect(service.evaluate(first, settings)).toHaveLength(1);

    // Escalate from warning -> critical in same window
    const escalated = makeSnapshot([
      {
        id: 'claude',
        name: 'Claude',
        models: ['claude-sonnet-4'],
        remainingPercent: 8,
        usedPercent: 92,
        resetsAt: '2026-01-15T15:00:00.000Z',
      },
    ]);
    const escalatedAlerts = service.evaluate(escalated, settings);
    expect(escalatedAlerts).toHaveLength(1);
    expect(escalatedAlerts[0].level).toBe('critical');

    // New reset window
    const nextWindow = makeSnapshot([
      {
        id: 'claude',
        name: 'Claude',
        models: ['claude-sonnet-4'],
        remainingPercent: 8,
        usedPercent: 92,
        resetsAt: '2026-01-15T20:00:00.000Z',
      },
    ]);
    expect(service.evaluate(nextWindow, settings)).toHaveLength(1);

    // Reset clears deduplication cache
    service.reset();
    expect(service.evaluate(nextWindow, settings)).toHaveLength(1);
  });
});
