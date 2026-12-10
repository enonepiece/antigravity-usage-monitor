import * as fs from 'fs/promises';
import * as path from 'path';
import {
  HistoryMetric,
  HistoryRange,
  HistorySample,
  HistorySummary,
  QuotaSnapshot,
} from '../types/quota';

const DEFAULT_MIN_INTERVAL_MS = 5 * 60 * 1000;
const NOTICEABLE_DELTA_PERCENT = 2;
const HISTORY_FILE_NAME = 'history.json';

function rangeToMs(range: HistoryRange): number {
  switch (range) {
    case '6h':
      return 6 * 3600 * 1000;
    case '24h':
      return 24 * 3600 * 1000;
    case '7d':
      return 7 * 24 * 3600 * 1000;
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export class HistoryStore {
  private readonly storageDir: string;
  private readonly filePath: string;
  private readonly minIntervalMs: number;
  private samples: HistorySample[] = [];
  private initialized = false;

  constructor(storageDir: string, options?: { minIntervalMs?: number }) {
    this.storageDir = storageDir;
    this.filePath = path.join(storageDir, HISTORY_FILE_NAME);
    this.minIntervalMs = options?.minIntervalMs ?? DEFAULT_MIN_INTERVAL_MS;
  }

  public async init(): Promise<void> {
    await fs.mkdir(this.storageDir, { recursive: true });
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        this.samples = parsed.filter(
          (item): item is HistorySample =>
            typeof item === 'object' &&
            item !== null &&
            typeof item.timestamp === 'string' &&
            (item.source === 'agy-cli' || item.source === 'demo') &&
            typeof item.groups === 'object' &&
            item.groups !== null
        );
      } else {
        this.samples = [];
      }
    } catch {
      this.samples = [];
    }
    this.initialized = true;
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.initialized) {
      await this.init();
    }
  }

  private async persist(): Promise<void> {
    await fs.mkdir(this.storageDir, { recursive: true });
    await fs.writeFile(
      this.filePath,
      JSON.stringify(this.samples, null, 2),
      'utf8'
    );
  }

  private hasNoticeableChange(
    prev: HistorySample,
    snapshot: QuotaSnapshot
  ): boolean {
    const prevIds = Object.keys(prev.groups);
    if (prevIds.length !== snapshot.groups.length) {
      return true;
    }

    for (const group of snapshot.groups) {
      const old = prev.groups[group.id];
      if (!old) {
        return true;
      }
      if (
        Math.abs(old.remainingPercent - group.remainingPercent) >=
        NOTICEABLE_DELTA_PERCENT
      ) {
        return true;
      }
      const wins = group.windows ?? [];
      const w5h = wins.find((w) => /five\s*hour|5h/i.test(w.label));
      const wWk = wins.find((w) => /weekly|7d|seven\s*day/i.test(w.label));
      if (
        w5h &&
        old.fiveHourRemaining !== undefined &&
        Math.abs(old.fiveHourRemaining - w5h.remainingPercent) >=
          NOTICEABLE_DELTA_PERCENT
      ) {
        return true;
      }
      if (
        wWk &&
        old.weeklyRemaining !== undefined &&
        Math.abs(old.weeklyRemaining - wWk.remainingPercent) >=
          NOTICEABLE_DELTA_PERCENT
      ) {
        return true;
      }
    }

    return false;
  }

  public async record(
    snapshot: QuotaSnapshot,
    retentionDays: number
  ): Promise<boolean> {
    await this.ensureInitialized();

    const nowMs = Date.parse(snapshot.fetchedAt) || Date.now();
    const effectiveRetentionDays = Math.max(1, retentionDays);
    const cutoffMs = nowMs - effectiveRetentionDays * 24 * 3600 * 1000;

    // Prune expired samples
    this.samples = this.samples.filter((s) => {
      const ts = Date.parse(s.timestamp);
      return Number.isFinite(ts) && ts >= cutoffMs;
    });

    // Find latest sample for the same source
    let lastSameSource: HistorySample | undefined;
    for (let i = this.samples.length - 1; i >= 0; i--) {
      if (this.samples[i].source === snapshot.source) {
        lastSameSource = this.samples[i];
        break;
      }
    }

    if (lastSameSource) {
      const lastMs = Date.parse(lastSameSource.timestamp);
      const elapsed = nowMs - lastMs;
      if (
        elapsed >= 0 &&
        elapsed < this.minIntervalMs &&
        !this.hasNoticeableChange(lastSameSource, snapshot)
      ) {
        return false;
      }
    }

    const groups: HistorySample['groups'] = {};
    for (const g of snapshot.groups) {
      const wins = g.windows ?? [];
      const w5h = wins.find((w) => /five\s*hour|5h/i.test(w.label));
      const wWk = wins.find((w) => /weekly|7d|seven\s*day/i.test(w.label));
      groups[g.id] = {
        name: g.name,
        remainingPercent: g.remainingPercent,
        usedPercent: g.usedPercent,
        ...(w5h
          ? {
              fiveHourRemaining: w5h.remainingPercent,
              fiveHourUsed: w5h.usedPercent,
            }
          : {}),
        ...(wWk
          ? {
              weeklyRemaining: wWk.remainingPercent,
              weeklyUsed: wWk.usedPercent,
            }
          : {}),
      };
    }

    this.samples.push({
      timestamp: new Date(nowMs).toISOString(),
      source: snapshot.source,
      groups,
    });

    await this.persist();
    return true;
  }

  public getHistory(
    range: HistoryRange,
    source?: 'agy-cli' | 'demo',
    metric: HistoryMetric = 'overall'
  ): HistorySummary {
    const nowMs = Date.now();
    const cutoffMs = nowMs - rangeToMs(range);

    const filtered = this.samples
      .filter((s) => {
        if (source && s.source !== source) {
          return false;
        }
        const ts = Date.parse(s.timestamp);
        return Number.isFinite(ts) && ts >= cutoffMs;
      })
      .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

    const groupIds: string[] = [];
    const seenIds = new Set<string>();
    const groupNames: Record<string, string> = {};
    const groupValues: Record<string, number[]> = {};

    for (const sample of filtered) {
      for (const [id, info] of Object.entries(sample.groups)) {
        if (!seenIds.has(id)) {
          seenIds.add(id);
          groupIds.push(id);
        }
        groupNames[id] = info.name;
        if (!groupValues[id]) {
          groupValues[id] = [];
        }
        const val =
          metric === '5h'
            ? (info.fiveHourRemaining ?? info.remainingPercent)
            : metric === 'weekly'
              ? (info.weeklyRemaining ?? info.remainingPercent)
              : info.remainingPercent;
        groupValues[id].push(val);
      }
    }

    const stats: HistorySummary['stats'] = {};
    for (const id of groupIds) {
      const vals = groupValues[id];
      if (!vals || vals.length === 0) {
        continue;
      }
      const minRemaining = Math.min(...vals);
      const maxRemaining = Math.max(...vals);
      const deltaRemaining = round2(vals[vals.length - 1] - vals[0]);
      stats[id] = {
        minRemaining: round2(minRemaining),
        maxRemaining: round2(maxRemaining),
        deltaRemaining,
      };
    }

    return {
      range,
      metric,
      samples: filtered,
      groupIds,
      groupNames,
      stats,
    };
  }

  public async seedDemoHistoryIfEmpty(): Promise<void> {
    await this.ensureInitialized();

    if (this.samples.some((s) => s.source === 'demo')) {
      return;
    }

    const nowMs = Date.now();
    const totalHours = 7 * 24;
    const stepHours = 2;

    const seeded: HistorySample[] = [];
    for (let h = totalHours - stepHours; h >= 0; h -= stepHours) {
      const ts = new Date(nowMs - h * 3600 * 1000).toISOString();
      // Create realistic 5h-like sawtooth cycles
      const cyclePos = ((totalHours - h) % 6) / 6; // 0..1
      const geminiRem = round2(
        Math.max(35, Math.min(100, 96 - cyclePos * 30 - ((h % 12) * 0.5)))
      );
      const claudeRem = round2(
        Math.max(12, Math.min(100, 88 - cyclePos * 64 - ((h % 10) * 0.8)))
      );
      const fastRem = round2(
        Math.max(70, Math.min(100, 99 - cyclePos * 12))
      );

      const weekProgress = (totalHours - h) / totalHours;
      const geminiWk = round2(Math.max(40, Math.min(100, 98 - weekProgress * 46)));
      const claudeWk = round2(Math.max(25, Math.min(100, 95 - weekProgress * 55)));
      const fastWk = round2(Math.max(75, Math.min(100, 99 - weekProgress * 15)));

      seeded.push({
        timestamp: ts,
        source: 'demo',
        groups: {
          gemini: {
            name: 'Gemini',
            remainingPercent: geminiRem,
            usedPercent: round2(100 - geminiRem),
            fiveHourRemaining: geminiRem,
            fiveHourUsed: round2(100 - geminiRem),
            weeklyRemaining: geminiWk,
            weeklyUsed: round2(100 - geminiWk),
          },
          'claude-partner': {
            name: 'Claude / Partner',
            remainingPercent: claudeRem,
            usedPercent: round2(100 - claudeRem),
            fiveHourRemaining: claudeRem,
            fiveHourUsed: round2(100 - claudeRem),
            weeklyRemaining: claudeWk,
            weeklyUsed: round2(100 - claudeWk),
          },
          'fast-image': {
            name: 'Fast / Image',
            remainingPercent: fastRem,
            usedPercent: round2(100 - fastRem),
            fiveHourRemaining: fastRem,
            fiveHourUsed: round2(100 - fastRem),
            weeklyRemaining: fastWk,
            weeklyUsed: round2(100 - fastWk),
          },
        },
      });
    }

    // Ensure final sample aligns with current demo snapshot values
    if (seeded.length > 0) {
      seeded[seeded.length - 1] = {
        timestamp: new Date(nowMs - 60 * 1000).toISOString(),
        source: 'demo',
        groups: {
          gemini: {
            name: 'Gemini',
            remainingPercent: 74,
            usedPercent: 26,
            fiveHourRemaining: 74,
            fiveHourUsed: 26,
            weeklyRemaining: 82,
            weeklyUsed: 18,
          },
          'claude-partner': {
            name: 'Claude / Partner',
            remainingPercent: 24,
            usedPercent: 76,
            fiveHourRemaining: 24,
            fiveHourUsed: 76,
            weeklyRemaining: 58,
            weeklyUsed: 42,
          },
          'fast-image': {
            name: 'Fast / Image',
            remainingPercent: 91,
            usedPercent: 9,
            fiveHourRemaining: 91,
            fiveHourUsed: 9,
            weeklyRemaining: 95,
            weeklyUsed: 5,
          },
        },
      };
    }

    this.samples.push(...seeded);
    this.samples.sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
    await this.persist();
  }

  public async clear(source?: 'agy-cli' | 'demo'): Promise<void> {
    await this.ensureInitialized();
    if (source) {
      this.samples = this.samples.filter((s) => s.source !== source);
    } else {
      this.samples = [];
    }
    await this.persist();
  }
}
