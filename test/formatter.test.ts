import { describe, expect, it } from 'vitest';
import {
  buildStatusBarText,
  clampPercent,
  escapeMarkdown,
  formatCountdown,
  formatPercentValue,
  getHealthLevel,
  selectPrimaryGroup,
} from '../src/services/formatter';
import { ModelGroupQuota } from '../src/types/quota';

const sampleGroups: ModelGroupQuota[] = [
  {
    id: 'gemini',
    name: 'Gemini',
    models: ['gemini-2.5-pro'],
    remainingPercent: 74,
    usedPercent: 26,
  },
  {
    id: 'claude-partner',
    name: 'Claude / Partner',
    models: ['claude-sonnet-4'],
    remainingPercent: 24,
    usedPercent: 76,
  },
  {
    id: 'fast-image',
    name: 'Fast / Image',
    models: ['gemini-2.5-flash-lite'],
    remainingPercent: 91,
    usedPercent: 9,
  },
];

describe('formatter', () => {
  it('clampPercent clamps to [0, 100] and handles non-finite numbers', () => {
    expect(clampPercent(-5)).toBe(0);
    expect(clampPercent(0)).toBe(0);
    expect(clampPercent(42.345)).toBe(42.35);
    expect(clampPercent(150)).toBe(100);
    expect(clampPercent(Number.NaN)).toBe(0);
    expect(clampPercent(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('getHealthLevel classifies exhausted, critical, warning, and normal', () => {
    expect(getHealthLevel(0, 30, 10)).toBe('exhausted');
    expect(getHealthLevel(-2, 30, 10)).toBe('exhausted');
    expect(getHealthLevel(10, 30, 10)).toBe('critical');
    expect(getHealthLevel(11, 30, 10)).toBe('warning');
    expect(getHealthLevel(30, 30, 10)).toBe('warning');
    expect(getHealthLevel(31, 30, 10)).toBe('normal');
  });

  it('selectPrimaryGroup picks pinned group by id or case-insensitive name, else lowest remaining', () => {
    expect(selectPrimaryGroup([])).toBeUndefined();
    expect(selectPrimaryGroup(sampleGroups)?.id).toBe('claude-partner');
    expect(selectPrimaryGroup(sampleGroups, 'gemini')?.id).toBe('gemini');
    expect(selectPrimaryGroup(sampleGroups, '  fast / image ')?.id).toBe('fast-image');
    expect(selectPrimaryGroup(sampleGroups, 'nonexistent')?.id).toBe('claude-partner');
  });

  it('formatPercentValue formats remaining vs used mode', () => {
    const group = { remainingPercent: 74.4, usedPercent: 25.6 };
    expect(formatPercentValue(group, 'remaining')).toBe('74%');
    expect(formatPercentValue(group, 'used')).toBe('26%');
  });

  it('formatCountdown formats days, hours, minutes, and expired/invalid dates', () => {
    const nowMs = Date.parse('2026-01-15T12:00:00.000Z');
    expect(formatCountdown(undefined, nowMs)).toBe('');
    expect(formatCountdown('invalid-date', nowMs)).toBe('');
    expect(formatCountdown('2026-01-15T11:59:00.000Z', nowMs)).toBe('0m');
    expect(formatCountdown('2026-01-15T12:00:20.000Z', nowMs)).toBe('1m');
    expect(formatCountdown('2026-01-15T12:45:00.000Z', nowMs)).toBe('45m');
    expect(formatCountdown('2026-01-15T15:25:00.000Z', nowMs)).toBe('3h 25m');
    expect(formatCountdown('2026-01-19T23:00:00.000Z', nowMs)).toBe('4d 11h');
  });

  it('buildStatusBarText renders health icon, group name, percentage, and optional demo badge', () => {
    const settings = {
      displayMode: 'remaining' as const,
      warningThresholdPercent: 30,
      criticalThresholdPercent: 10,
    };

    expect(buildStatusBarText(sampleGroups[0], settings, false)).toBe(
      '$(pulse) Gemini: 74%'
    );
    expect(buildStatusBarText(sampleGroups[1], settings, true)).toBe(
      '$(warning) Claude / Partner: 24% (Demo)'
    );
    expect(
      buildStatusBarText(
        { ...sampleGroups[1], remainingPercent: 5, usedPercent: 95 },
        { ...settings, displayMode: 'used' },
        false
      )
    ).toBe('$(error) Claude / Partner: 95%');

    expect(
      buildStatusBarText(
        {
          ...sampleGroups[0],
          remainingPercent: 43,
          usedPercent: 57,
          windows: [
            {
              label: 'Weekly Limit Remaining',
              remainingPercent: 43,
              usedPercent: 57,
            },
            {
              label: 'Five Hour Limit Remaining',
              remainingPercent: 76,
              usedPercent: 24,
            },
          ],
        },
        settings,
        false
      )
    ).toBe('$(pulse) Gemini: 5h 76% · W 43%');
  });

  it('escapeMarkdown neutralizes links, command URIs, table pipes, and newlines', () => {
    const malicious = '[click](command:evil)\n| *bold* _it_ `code`';
    const escaped = escapeMarkdown(malicious);
    expect(escaped).not.toContain('\n');
    expect(escaped).toBe('\\[click\\]\\(command:evil\\) \\| \\*bold\\* \\_it\\_ \\`code\\`');
  });
});
