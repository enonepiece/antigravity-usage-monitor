import { describe, expect, it } from 'vitest';
import { parseAgyUsageJson } from '../src/providers/agyJsonParser';
import { QuotaFetchError } from '../src/providers/quotaProvider';

describe('parseAgyUsageJson', () => {
  const fixedNow = '2026-01-15T12:00:00.000Z';

  it('parses 0..1 fraction fields and converts them to 0..100 percentages', () => {
    const raw = JSON.stringify({
      account: 'dev@example.com',
      plan: 'Pro',
      groups: [
        {
          id: 'gemini',
          name: 'Gemini',
          models: ['gemini-2.5-pro'],
          remainingFraction: 0.75,
          resetsAt: '2026-01-15T16:00:00.000Z',
        },
        {
          id: 'claude',
          name: 'Claude',
          usedFraction: 0.4,
        },
      ],
    });

    const snapshot = parseAgyUsageJson(raw, fixedNow);
    expect(snapshot.source).toBe('agy-cli');
    expect(snapshot.fetchedAt).toBe(fixedNow);
    expect(snapshot.accountLabel).toBe('dev@example.com');
    expect(snapshot.planName).toBe('Pro');
    expect(snapshot.groups).toHaveLength(2);

    expect(snapshot.groups[0]).toMatchObject({
      id: 'gemini',
      name: 'Gemini',
      models: ['gemini-2.5-pro'],
      remainingPercent: 75,
      usedPercent: 25,
      resetsAt: '2026-01-15T16:00:00.000Z',
    });

    expect(snapshot.groups[1]).toMatchObject({
      id: 'claude',
      name: 'Claude',
      remainingPercent: 60,
      usedPercent: 40,
    });
  });

  it('parses 0..100 percent fields and clamps out-of-range values', () => {
    const raw = JSON.stringify({
      groups: [
        {
          name: 'Explicit Percent',
          remainingPercent: 82.5,
        },
        {
          name: 'Explicit One Percent',
          remainingPercent: 1,
        },
        {
          name: 'Generic One Fraction',
          remaining: 1,
        },
        {
          name: 'Over Hundred',
          remainingPercent: 130,
        },
        {
          name: 'Negative Remaining',
          remainingPercent: -10,
        },
      ],
    });

    const snapshot = parseAgyUsageJson(raw, fixedNow);
    expect(snapshot.groups[0].remainingPercent).toBe(82.5);
    expect(snapshot.groups[0].usedPercent).toBe(17.5);

    expect(snapshot.groups[1].remainingPercent).toBe(1);
    expect(snapshot.groups[1].usedPercent).toBe(99);

    expect(snapshot.groups[2].remainingPercent).toBe(100);
    expect(snapshot.groups[2].usedPercent).toBe(0);

    expect(snapshot.groups[3].remainingPercent).toBe(100);
    expect(snapshot.groups[3].usedPercent).toBe(0);

    expect(snapshot.groups[4].remainingPercent).toBe(0);
    expect(snapshot.groups[4].usedPercent).toBe(100);
  });

  it('parses sub-windows and derives group percentage from the most constrained window', () => {
    const raw = JSON.stringify({
      data: {
        user: { email: 'nested@example.com' },
        tier: 'Ultra',
        model_groups: {
          'gemini-group': {
            display_name: 'Gemini',
            five_hour: {
              remaining_fraction: 0.2,
              reset_in_seconds: 3600,
            },
            weekly: {
              remaining_percent: 80,
              resets_at: '2026-01-20T00:00:00.000Z',
            },
          },
        },
      },
    });

    const snapshot = parseAgyUsageJson(raw, fixedNow);
    expect(snapshot.accountLabel).toBe('nested@example.com');
    expect(snapshot.planName).toBe('Ultra');
    expect(snapshot.groups).toHaveLength(1);

    const group = snapshot.groups[0];
    expect(group.id).toBe('gemini-group');
    expect(group.name).toBe('Gemini');
    expect(group.remainingPercent).toBe(20);
    expect(group.usedPercent).toBe(80);
    expect(group.resetsAt).toBe('2026-01-15T13:00:00.000Z');
    expect(group.windows).toHaveLength(2);
    expect(group.windows?.[0]).toMatchObject({
      label: '5h',
      remainingPercent: 20,
      usedPercent: 80,
      resetsAt: '2026-01-15T13:00:00.000Z',
      resetInSeconds: 3600,
    });
    expect(group.windows?.[1]).toMatchObject({
      label: 'Weekly',
      remainingPercent: 80,
      usedPercent: 20,
      resetsAt: '2026-01-20T00:00:00.000Z',
    });
  });

  it('extracts AI credits from top-level or nested credit fields', () => {
    const raw = JSON.stringify({
      aiCredits: {
        enabled: true,
        balance: 350,
      },
      groups: [
        {
          id: 'g1',
          name: 'Group 1',
          remainingPercent: 0,
          usingCredits: true,
          note: 'Falling back to AI credits',
        },
      ],
    });

    const snapshot = parseAgyUsageJson(raw, fixedNow);
    expect(snapshot.aiCreditsEnabled).toBe(true);
    expect(snapshot.aiCreditsRemaining).toBe(350);
    expect(snapshot.groups[0].usingCredits).toBe(true);
    expect(snapshot.groups[0].note).toBe('Falling back to AI credits');
  });

  it('strips ANSI escape codes and prefix/suffix CLI noise before parsing', () => {
    const raw = [
      '\u001b[?9001h\u001b[?25l\u001b[2J\u001b[m\u001b[H',
      '\u001b[36mChecking Antigravity account...\u001b[0m',
      'Warning: experimental flag',
      '[{"id":"gemini","name":"Gemini","remainingPercent":65}]',
      'Done in 120ms.',
      '\u001b]0;C:\\Windows\\System32\\conhost.exe\u0007\u001b[?25h\u001b[?9001l',
    ].join('\n');

    const snapshot = parseAgyUsageJson(raw, fixedNow);
    expect(snapshot.groups).toHaveLength(1);
    expect(snapshot.groups[0]).toMatchObject({
      id: 'gemini',
      name: 'Gemini',
      remainingPercent: 65,
      usedPercent: 35,
    });
  });

  it('throws QuotaFetchError(PARSE_ERROR) on empty, non-JSON, or unrecognized JSON', () => {
    const invalidInputs = [
      '',
      '   \n\t  ',
      'Not JSON at all',
      '{broken json',
      JSON.stringify({ hello: 'world' }),
      JSON.stringify([{ name: 'NoPercent' }]),
    ];

    for (const input of invalidInputs) {
      expect(() => parseAgyUsageJson(input, fixedNow)).toThrowError(QuotaFetchError);
      try {
        parseAgyUsageJson(input, fixedNow);
      } catch (err) {
        expect((err as QuotaFetchError).code).toBe('PARSE_ERROR');
      }
    }
  });

  it('parses real agy 1.5.27 command.data.groups[].buckets[] payload', () => {
    const raw = JSON.stringify({
      conversation_id: '',
      status: 'SUCCESS',
      command: {
        name: 'usage',
        data: {
          description: 'Within each group, models share a weekly limit and a 5-hour limit.',
          groups: [
            {
              name: 'Gemini Models',
              description:
                'Models within this group: Gemini 4 Neon, Gemini 4 Carbon, Gemini 4 Hydrogen',
              buckets: [
                {
                  id: 'gemini-weekly',
                  name: 'Weekly Limit Remaining',
                  window: 'weekly',
                  remaining_fraction: 0.4260178804397583,
                  reset_time: '2026-12-13T16:21:14Z',
                },
                {
                  id: 'gemini-5h',
                  name: 'Five Hour Limit Remaining',
                  window: '5h',
                  remaining_fraction: 0.7628313899040222,
                  reset_time: '2026-12-09T05:57:26Z',
                },
              ],
            },
            {
              name: 'Claude and GPT models',
              description: 'Models within this group: Claude Opus 5.5, Claude Sonnet 5.5',
              buckets: [
                {
                  id: '3p-weekly',
                  name: 'Weekly Limit Remaining',
                  window: 'weekly',
                  remaining_fraction: 1,
                },
                {
                  id: '3p-5h',
                  name: 'Five Hour Limit Remaining',
                  window: '5h',
                  remaining_fraction: 1,
                },
              ],
            },
          ],
        },
      },
    });

    const snapshot = parseAgyUsageJson(raw, fixedNow);
    expect(snapshot.groups).toHaveLength(2);

    expect(snapshot.groups[0]).toMatchObject({
      id: 'gemini-models',
      name: 'Gemini Models',
      remainingPercent: 42.6,
      usedPercent: 57.4,
      resetsAt: '2026-12-13T16:21:14Z',
      models: ['Gemini 4 Neon', 'Gemini 4 Carbon', 'Gemini 4 Hydrogen'],
    });
    expect(snapshot.groups[0].windows).toHaveLength(2);
    expect(snapshot.groups[0].windows?.[1]).toMatchObject({
      label: 'Five Hour Limit Remaining',
      remainingPercent: 76.28,
      resetsAt: '2026-12-09T05:57:26Z',
    });

    expect(snapshot.groups[1]).toMatchObject({
      id: 'claude-and-gpt-models',
      name: 'Claude and GPT models',
      remainingPercent: 100,
      usedPercent: 0,
      models: ['Claude Opus 5.5', 'Claude Sonnet 5.5'],
    });
    expect(snapshot.groups[1].windows).toHaveLength(2);
  });
});
