import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { HistoryStore } from '../src/services/historyStore';
import { QuotaSnapshot } from '../src/types/quota';

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'agy-history-test-'));
  tempDirs.push(dir);
  return dir;
}

function makeSnapshot(
  fetchedAt: string,
  geminiRemaining: number,
  source: 'agy-cli' | 'demo' = 'agy-cli'
): QuotaSnapshot {
  return {
    source,
    fetchedAt,
    groups: [
      {
        id: 'gemini',
        name: 'Gemini',
        models: ['gemini-2.5-pro'],
        remainingPercent: geminiRemaining,
        usedPercent: 100 - geminiRemaining,
      },
    ],
  };
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
});

describe('HistoryStore', () => {
  it('persists samples to disk and reloads them on init()', async () => {
    const dir = await makeTempDir();
    const now = Date.now();
    const t1 = new Date(now - 2 * 3600 * 1000).toISOString();

    const store1 = new HistoryStore(dir, { minIntervalMs: 60_000 });
    await store1.init();
    const recorded = await store1.record(makeSnapshot(t1, 80), 7);
    expect(recorded).toBe(true);

    const store2 = new HistoryStore(dir, { minIntervalMs: 60_000 });
    await store2.init();
    const summary = store2.getHistory('6h', 'agy-cli');
    expect(summary.samples).toHaveLength(1);
    expect(summary.groupIds).toEqual(['gemini']);
    expect(summary.groupNames.gemini).toBe('Gemini');
    expect(summary.stats.gemini).toEqual({
      minRemaining: 80,
      maxRemaining: 80,
      deltaRemaining: 0,
    });
  });

  it('throttles minor changes within minIntervalMs but records noticeable changes (>= 2%)', async () => {
    const dir = await makeTempDir();
    const baseMs = Date.now() - 30 * 60 * 1000;
    const store = new HistoryStore(dir, { minIntervalMs: 5 * 60 * 1000 });
    await store.init();

    // Initial sample
    expect(
      await store.record(makeSnapshot(new Date(baseMs).toISOString(), 80), 7)
    ).toBe(true);

    // Within 5m and delta < 2% -> skipped
    expect(
      await store.record(
        makeSnapshot(new Date(baseMs + 60 * 1000).toISOString(), 79),
        7
      )
    ).toBe(false);

    // Within 5m but delta >= 2% -> recorded
    expect(
      await store.record(
        makeSnapshot(new Date(baseMs + 2 * 60 * 1000).toISOString(), 75),
        7
      )
    ).toBe(true);

    // After minIntervalMs with 0% change -> recorded
    expect(
      await store.record(
        makeSnapshot(new Date(baseMs + 10 * 60 * 1000).toISOString(), 75),
        7
      )
    ).toBe(true);

    const summary = store.getHistory('6h', 'agy-cli');
    expect(summary.samples).toHaveLength(3);
    expect(summary.stats.gemini).toEqual({
      minRemaining: 75,
      maxRemaining: 80,
      deltaRemaining: -5,
    });
  });

  it('prunes samples older than retentionDays on record()', async () => {
    const dir = await makeTempDir();
    const now = Date.now();
    const tenDaysAgo = new Date(now - 10 * 24 * 3600 * 1000).toISOString();
    const oneHourAgo = new Date(now - 3600 * 1000).toISOString();

    const store = new HistoryStore(dir, { minIntervalMs: 0 });
    await store.init();
    await store.record(makeSnapshot(tenDaysAgo, 90), 7);
    await store.record(makeSnapshot(oneHourAgo, 65), 7);

    const summary = store.getHistory('7d', 'agy-cli');
    expect(summary.samples).toHaveLength(1);
    expect(summary.samples[0].groups.gemini.remainingPercent).toBe(65);
  });

  it('filters samples accurately across 6h, 24h, and 7d ranges', async () => {
    const dir = await makeTempDir();
    const now = Date.now();
    const store = new HistoryStore(dir, { minIntervalMs: 0 });
    await store.init();

    await store.record(
      makeSnapshot(new Date(now - 5 * 24 * 3600 * 1000).toISOString(), 90),
      7
    );
    await store.record(
      makeSnapshot(new Date(now - 12 * 3600 * 1000).toISOString(), 70),
      7
    );
    await store.record(
      makeSnapshot(new Date(now - 2 * 3600 * 1000).toISOString(), 50),
      7
    );

    expect(store.getHistory('6h', 'agy-cli').samples).toHaveLength(1);
    expect(store.getHistory('24h', 'agy-cli').samples).toHaveLength(2);
    expect(store.getHistory('7d', 'agy-cli').samples).toHaveLength(3);
    expect(store.getHistory('7d', 'agy-cli').stats.gemini).toEqual({
      minRemaining: 50,
      maxRemaining: 90,
      deltaRemaining: -40,
    });
  });

  it('seeds demo history only when empty and clears by source or all', async () => {
    const dir = await makeTempDir();
    const store = new HistoryStore(dir, { minIntervalMs: 0 });
    await store.init();

    await store.seedDemoHistoryIfEmpty();
    const seededCount = store.getHistory('7d', 'demo').samples.length;
    expect(seededCount).toBeGreaterThan(20);

    // Calling again should be a no-op
    await store.seedDemoHistoryIfEmpty();
    expect(store.getHistory('7d', 'demo').samples).toHaveLength(seededCount);

    // Record a real sample and clear only demo
    await store.record(
      makeSnapshot(new Date().toISOString(), 88, 'agy-cli'),
      7
    );
    await store.clear('demo');
    expect(store.getHistory('7d', 'demo').samples).toHaveLength(0);
    expect(store.getHistory('7d', 'agy-cli').samples).toHaveLength(1);

    // Clear all
    await store.clear();
    expect(store.getHistory('7d').samples).toHaveLength(0);
  });

  it('tracks separate 5h and weekly history metrics and detects 5h-only drops', async () => {
    const dir = await makeTempDir();
    const store = new HistoryStore(dir, { minIntervalMs: 60 * 60 * 1000 });
    await store.init();

    const nowMs = Date.now();
    const makeDualSnapshot = (
      tsIso: string,
      fiveHourRem: number,
      weeklyRem: number
    ): QuotaSnapshot => ({
      source: 'agy-cli',
      fetchedAt: tsIso,
      groups: [
        {
          id: 'gemini',
          name: 'Gemini',
          models: ['gemini'],
          remainingPercent: Math.min(fiveHourRem, weeklyRem),
          usedPercent: 100 - Math.min(fiveHourRem, weeklyRem),
          windows: [
            {
              label: 'Five Hour Limit Remaining',
              remainingPercent: fiveHourRem,
              usedPercent: 100 - fiveHourRem,
            },
            {
              label: 'Weekly Limit Remaining',
              remainingPercent: weeklyRem,
              usedPercent: 100 - weeklyRem,
            },
          ],
        },
      ],
    });

    const r1 = await store.record(
      makeDualSnapshot(new Date(nowMs - 10 * 60 * 1000).toISOString(), 95, 40),
      7
    );
    // 5h drops noticeably from 95 -> 70 while weekly stays 40 (so overall min stays 40)
    const r2 = await store.record(
      makeDualSnapshot(new Date(nowMs - 5 * 60 * 1000).toISOString(), 70, 40),
      7
    );

    expect(r1).toBe(true);
    expect(r2).toBe(true);

    const h5 = store.getHistory('6h', 'agy-cli', '5h');
    expect(h5.stats.gemini).toEqual({
      minRemaining: 70,
      maxRemaining: 95,
      deltaRemaining: -25,
    });

    const hW = store.getHistory('6h', 'agy-cli', 'weekly');
    expect(hW.stats.gemini).toEqual({
      minRemaining: 40,
      maxRemaining: 40,
      deltaRemaining: 0,
    });
  });
});
