import { QuotaSnapshot } from '../types/quota';
import { QuotaProvider } from './quotaProvider';

export class DemoQuotaProvider implements QuotaProvider {
  public readonly id = 'demo' as const;

  public async isAvailable(): Promise<boolean> {
    return true;
  }

  public async fetchQuota(signal?: AbortSignal): Promise<QuotaSnapshot> {
    if (signal?.aborted) {
      throw new Error('Aborted');
    }

    const nowMs = Date.now();
    const fetchedAt = new Date(nowMs).toISOString();

    const fiveHoursSec = 3 * 3600 + 25 * 60; // 3h 25m until 5h window reset
    const weeklySec = 4 * 86400 + 11 * 3600; // 4d 11h until weekly reset
    const fiveHoursReset = new Date(nowMs + fiveHoursSec * 1000).toISOString();
    const weeklyReset = new Date(nowMs + weeklySec * 1000).toISOString();

    return {
      source: 'demo',
      fetchedAt,
      accountLabel: 'demo@antigravity.dev',
      planName: 'Antigravity Pro (Demo)',
      aiCreditsEnabled: true,
      aiCreditsRemaining: 420,
      groups: [
        {
          id: 'gemini',
          name: 'Gemini',
          models: ['gemini-2.5-pro', 'gemini-2.5-flash'],
          remainingPercent: 74,
          usedPercent: 26,
          resetsAt: fiveHoursReset,
          windows: [
            {
              label: '5h',
              remainingPercent: 74,
              usedPercent: 26,
              resetsAt: fiveHoursReset,
              resetInSeconds: fiveHoursSec,
            },
            {
              label: 'Weekly',
              remainingPercent: 82,
              usedPercent: 18,
              resetsAt: weeklyReset,
              resetInSeconds: weeklySec,
            },
          ],
          usingCredits: false,
        },
        {
          id: 'claude-partner',
          name: 'Claude / Partner',
          models: ['claude-sonnet-4', 'claude-opus-4'],
          remainingPercent: 24,
          usedPercent: 76,
          resetsAt: fiveHoursReset,
          windows: [
            {
              label: '5h',
              remainingPercent: 24,
              usedPercent: 76,
              resetsAt: fiveHoursReset,
              resetInSeconds: fiveHoursSec,
            },
            {
              label: 'Weekly',
              remainingPercent: 51,
              usedPercent: 49,
              resetsAt: weeklyReset,
              resetInSeconds: weeklySec,
            },
          ],
          usingCredits: false,
          note: 'Approaching 5h window limit',
        },
        {
          id: 'fast-image',
          name: 'Fast / Image',
          models: ['gemini-2.5-flash-lite', 'imagen-3'],
          remainingPercent: 91,
          usedPercent: 9,
          resetsAt: fiveHoursReset,
          windows: [
            {
              label: '5h',
              remainingPercent: 91,
              usedPercent: 9,
              resetsAt: fiveHoursReset,
              resetInSeconds: fiveHoursSec,
            },
            {
              label: 'Weekly',
              remainingPercent: 95,
              usedPercent: 5,
              resetsAt: weeklyReset,
              resetInSeconds: weeklySec,
            },
          ],
          usingCredits: false,
        },
      ],
    };
  }
}
