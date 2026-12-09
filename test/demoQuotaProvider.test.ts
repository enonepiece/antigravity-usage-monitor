import { describe, expect, it } from 'vitest';
import { DemoQuotaProvider } from '../src/providers/demoQuotaProvider';

describe('DemoQuotaProvider', () => {
  it('reports available and returns a valid demo QuotaSnapshot', async () => {
    const provider = new DemoQuotaProvider();
    expect(provider.id).toBe('demo');
    await expect(provider.isAvailable()).resolves.toBe(true);

    const snapshot = await provider.fetchQuota();
    expect(snapshot.source).toBe('demo');
    expect(Number.isFinite(Date.parse(snapshot.fetchedAt))).toBe(true);
    expect(snapshot.aiCreditsEnabled).toBe(true);
    expect(snapshot.aiCreditsRemaining).toBeGreaterThan(0);
    expect(snapshot.groups.length).toBeGreaterThanOrEqual(3);

    for (const group of snapshot.groups) {
      expect(group.id.length).toBeGreaterThan(0);
      expect(group.name.length).toBeGreaterThan(0);
      expect(group.models.length).toBeGreaterThan(0);
      expect(group.remainingPercent).toBeGreaterThanOrEqual(0);
      expect(group.remainingPercent).toBeLessThanOrEqual(100);
      expect(group.remainingPercent + group.usedPercent).toBe(100);
      expect(group.windows?.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('rejects when AbortSignal is already aborted', async () => {
    const provider = new DemoQuotaProvider();
    const controller = new AbortController();
    controller.abort();

    await expect(provider.fetchQuota(controller.signal)).rejects.toThrow('Aborted');
  });
});
