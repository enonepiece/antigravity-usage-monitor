import {
  ModelGroupQuota,
  QuotaSnapshot,
  QuotaWindow,
} from '../types/quota';
import { QuotaFetchError } from './quotaProvider';

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const clamped = Math.max(0, Math.min(100, value));
  return Math.round(clamped * 100) / 100;
}

function parseNumeric(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string') {
    const cleaned = value.trim().replace(/%$/, '');
    if (cleaned.length > 0) {
      const parsed = Number(cleaned);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }
  return undefined;
}

function normalizePercentValue(
  raw: number,
  isExplicitPercentField: boolean,
  isExplicitFractionField: boolean
): number {
  if (raw < 0) {
    return 0;
  }
  if (isExplicitFractionField) {
    return clampPercent(raw <= 1 ? raw * 100 : raw);
  }
  if (raw > 0 && raw < 1) {
    return clampPercent(raw * 100);
  }
  if (raw === 1 && !isExplicitPercentField) {
    return 100;
  }
  return clampPercent(raw);
}

function extractPercents(obj: JsonRecord): {
  remainingPercent: number;
  usedPercent: number;
} | null {
  const remainingFractionKeys = [
    'remainingFraction',
    'remaining_fraction',
    'remainingRatio',
    'remaining_ratio',
  ];
  const remainingPercentKeys = [
    'remainingPercent',
    'remaining_percent',
    'remainingPct',
    'remaining_pct',
    'percentRemaining',
    'percent_remaining',
  ];
  const remainingGenericKeys = ['remaining', 'quotaRemaining', 'quota_remaining'];

  const usedFractionKeys = [
    'usedFraction',
    'used_fraction',
    'usedRatio',
    'used_ratio',
  ];
  const usedPercentKeys = [
    'usedPercent',
    'used_percent',
    'usedPct',
    'used_pct',
    'percentUsed',
    'percent_used',
    'usagePercent',
    'usage_percent',
  ];
  const usedGenericKeys = ['used', 'usage'];

  for (const key of remainingFractionKeys) {
    const num = parseNumeric(obj[key]);
    if (num !== undefined) {
      const rem = normalizePercentValue(num, false, true);
      return { remainingPercent: rem, usedPercent: clampPercent(100 - rem) };
    }
  }

  for (const key of remainingPercentKeys) {
    const num = parseNumeric(obj[key]);
    if (num !== undefined) {
      const rem = normalizePercentValue(num, true, false);
      return { remainingPercent: rem, usedPercent: clampPercent(100 - rem) };
    }
  }

  for (const key of remainingGenericKeys) {
    const num = parseNumeric(obj[key]);
    if (num !== undefined) {
      const rem = normalizePercentValue(num, false, false);
      return { remainingPercent: rem, usedPercent: clampPercent(100 - rem) };
    }
  }

  for (const key of usedFractionKeys) {
    const num = parseNumeric(obj[key]);
    if (num !== undefined) {
      const used = normalizePercentValue(num, false, true);
      return { remainingPercent: clampPercent(100 - used), usedPercent: used };
    }
  }

  for (const key of usedPercentKeys) {
    const num = parseNumeric(obj[key]);
    if (num !== undefined) {
      const used = normalizePercentValue(num, true, false);
      return { remainingPercent: clampPercent(100 - used), usedPercent: used };
    }
  }

  for (const key of usedGenericKeys) {
    const num = parseNumeric(obj[key]);
    if (num !== undefined) {
      const used = normalizePercentValue(num, false, false);
      return { remainingPercent: clampPercent(100 - used), usedPercent: used };
    }
  }

  return null;
}

function extractString(obj: JsonRecord, keys: string[]): string | undefined {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return undefined;
}

function extractResetInfo(
  obj: JsonRecord,
  nowMs: number
): { resetsAt?: string; resetInSeconds?: number } {
  const resetsAt = extractString(obj, [
    'resetsAt',
    'resets_at',
    'quota_resets',
    'quotaResets',
    'resetTime',
    'reset_time',
    'resetAt',
    'reset_at',
  ]);

  const resetInSeconds =
    parseNumeric(obj.resetInSeconds) ??
    parseNumeric(obj.reset_in_seconds) ??
    parseNumeric(obj.resetsInSeconds) ??
    parseNumeric(obj.resets_in_seconds);

  let resolvedResetsAt = resetsAt;
  if (!resolvedResetsAt && resetInSeconds !== undefined && resetInSeconds >= 0) {
    resolvedResetsAt = new Date(nowMs + resetInSeconds * 1000).toISOString();
  }

  return {
    ...(resolvedResetsAt ? { resetsAt: resolvedResetsAt } : {}),
    ...(resetInSeconds !== undefined ? { resetInSeconds } : {}),
  };
}

function parseWindow(
  raw: unknown,
  fallbackLabel: string,
  nowMs: number
): QuotaWindow | null {
  if (!isRecord(raw)) {
    return null;
  }
  const percents = extractPercents(raw);
  if (!percents) {
    return null;
  }
  const label =
    extractString(raw, ['label', 'name', 'window', 'period', 'id']) ??
    fallbackLabel;
  const reset = extractResetInfo(raw, nowMs);

  return {
    label,
    remainingPercent: percents.remainingPercent,
    usedPercent: percents.usedPercent,
    ...reset,
  };
}

function extractWindows(obj: JsonRecord, nowMs: number): QuotaWindow[] | undefined {
  const windows: QuotaWindow[] = [];
  const rawList =
    obj.buckets ?? obj.windows ?? obj.quota_windows ?? obj.quotaWindows ?? obj.limits;

  if (Array.isArray(rawList)) {
    for (let i = 0; i < rawList.length; i++) {
      const w = parseWindow(rawList[i], `Window ${i + 1}`, nowMs);
      if (w) {
        windows.push(w);
      }
    }
  } else if (isRecord(rawList)) {
    for (const [key, val] of Object.entries(rawList)) {
      const w = parseWindow(val, key, nowMs);
      if (w) {
        windows.push(w);
      }
    }
  }

  // Also check inline shorthand fields like five_hour / 5h / weekly / 7d
  const inlineKeys: Array<[string[], string]> = [
    [['fiveHour', 'five_hour', '5h', 'window5h', 'shortWindow'], '5h'],
    [['weekly', '7d', 'seven_day', 'sevenDay', 'window7d', 'longWindow'], 'Weekly'],
  ];

  for (const [keys, label] of inlineKeys) {
    for (const k of keys) {
      if (isRecord(obj[k])) {
        const w = parseWindow(obj[k], label, nowMs);
        if (w) {
          windows.push(w);
          break;
        }
      }
    }
  }

  return windows.length > 0 ? windows : undefined;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'group';
}

function extractModels(obj: JsonRecord, fallbackName: string): string[] {
  const raw = obj.models ?? obj.model_ids ?? obj.modelIds;
  if (Array.isArray(raw)) {
    const result: string[] = [];
    for (const item of raw) {
      if (typeof item === 'string' && item.trim().length > 0) {
        result.push(item.trim());
      } else if (isRecord(item)) {
        const name = extractString(item, ['id', 'name', 'model', 'displayName']);
        if (name) {
          result.push(name);
        }
      }
    }
    if (result.length > 0) {
      return result;
    }
  }
  const single = extractString(obj, ['model', 'modelId', 'model_id']);
  if (single) {
    return [single];
  }

  const desc = extractString(obj, ['description']);
  if (desc) {
    const match = desc.match(/models\s+within\s+this\s+group:\s*(.+)$/i);
    if (match && match[1]) {
      const parsed = match[1]
        .split(',')
        .map((m) => m.trim())
        .filter((m) => m.length > 0);
      if (parsed.length > 0) {
        return parsed;
      }
    }
  }

  return [fallbackName];
}

function parseGroup(
  raw: unknown,
  fallbackId: string | undefined,
  nowMs: number
): ModelGroupQuota | null {
  if (!isRecord(raw)) {
    return null;
  }

  const name =
    extractString(raw, [
      'name',
      'label',
      'displayName',
      'display_name',
      'title',
      'group',
      'model',
      'id',
    ]) ?? fallbackId;

  if (!name) {
    return null;
  }

  const id =
    extractString(raw, ['id', 'group_id', 'groupId', 'slug']) ??
    fallbackId ??
    slugify(name);

  const windows = extractWindows(raw, nowMs);
  let percents = extractPercents(raw);
  let minWindowResetsAt: string | undefined;

  if (!percents && windows && windows.length > 0) {
    // Derive group percent from most constrained window
    const minWindow = windows.reduce((prev, curr) =>
      curr.remainingPercent < prev.remainingPercent ? curr : prev
    );
    percents = {
      remainingPercent: minWindow.remainingPercent,
      usedPercent: minWindow.usedPercent,
    };
    minWindowResetsAt = minWindow.resetsAt;
  }

  if (!percents) {
    return null;
  }

  const reset = extractResetInfo(raw, nowMs);
  const resetsAt =
    reset.resetsAt ??
    minWindowResetsAt ??
    windows?.find((w) => w.resetsAt)?.resetsAt;
  const models = extractModels(raw, name);

  const usingCreditsRaw = raw.usingCredits ?? raw.using_credits ?? raw.overage;
  const usingCredits =
    typeof usingCreditsRaw === 'boolean' ? usingCreditsRaw : undefined;
  const note = extractString(raw, ['note', 'message', 'description']);

  return {
    id,
    name,
    models,
    remainingPercent: percents.remainingPercent,
    usedPercent: percents.usedPercent,
    ...(resetsAt ? { resetsAt } : {}),
    ...(windows ? { windows } : {}),
    ...(usingCredits !== undefined ? { usingCredits } : {}),
    ...(note ? { note } : {}),
  };
}

function stripAnsiAndNoise(raw: string): string {
  // Remove CSI (including private '?' modes) and OSC escape sequences emitted by ConPTY / conhost --headless
  return raw
    // eslint-disable-next-line no-control-regex
    .replace(/\x1B\][^\x07\x1B]*(?:\x07|\x1B\\)/g, '')
    // eslint-disable-next-line no-control-regex
    .replace(/\x1B\[[0-9;?]*[A-Za-z]/g, '')
    .trim();
}

function extractJsonValue(rawOutput: string): unknown {
  const cleaned = stripAnsiAndNoise(rawOutput);
  if (!cleaned) {
    throw new QuotaFetchError('PARSE_ERROR', 'Empty output from agy CLI');
  }

  try {
    return JSON.parse(cleaned);
  } catch {
    // Fallback: strip non-JSON prefix/suffix lines or surrounding text
  }

  const firstBrace = cleaned.indexOf('{');
  const firstBracket = cleaned.indexOf('[');
  let start = -1;
  let endChar = '}';

  if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
    start = firstBrace;
    endChar = '}';
  } else if (firstBracket !== -1) {
    start = firstBracket;
    endChar = ']';
  }

  if (start !== -1) {
    const end = cleaned.lastIndexOf(endChar);
    if (end > start) {
      const candidate = cleaned.slice(start, end + 1);
      try {
        return JSON.parse(candidate);
      } catch (err) {
        throw new QuotaFetchError(
          'PARSE_ERROR',
          'Failed to parse JSON from agy CLI output',
          err instanceof Error ? err.message : String(err)
        );
      }
    }
  }

  throw new QuotaFetchError(
    'PARSE_ERROR',
    'No valid JSON payload found in agy CLI output'
  );
}

function unwrapRootData(root: JsonRecord): JsonRecord {
  if (isRecord(root.command) && isRecord(root.command.data)) {
    return root.command.data;
  }
  if (isRecord(root.data)) {
    return root.data;
  }
  return root;
}

function extractGroupsContainer(
  root: JsonRecord
): { container: unknown; recognized: boolean } {
  const candidateObj = unwrapRootData(root);
  const keys = ['groups', 'model_groups', 'modelGroups', 'models', 'quotas'];
  for (const key of keys) {
    if (key in candidateObj && candidateObj[key] !== undefined) {
      return { container: candidateObj[key], recognized: true };
    }
  }
  return { container: undefined, recognized: false };
}

function extractAiCredits(root: JsonRecord): {
  aiCreditsEnabled?: boolean;
  aiCreditsRemaining?: number;
} {
  const source = unwrapRootData(root);
  const nested = isRecord(source.aiCredits)
    ? source.aiCredits
    : isRecord(source.ai_credits)
      ? source.ai_credits
      : isRecord(source.credits)
        ? source.credits
        : undefined;

  const enabledRaw =
    source.aiCreditsEnabled ??
    source.ai_credits_enabled ??
    source.creditsEnabled ??
    source.credits_enabled ??
    nested?.enabled;

  const remainingRaw =
    source.aiCreditsRemaining ??
    source.ai_credits_remaining ??
    source.creditsRemaining ??
    source.credits_remaining ??
    nested?.remaining ??
    nested?.balance;

  const aiCreditsEnabled =
    typeof enabledRaw === 'boolean' ? enabledRaw : undefined;
  const aiCreditsRemaining = parseNumeric(remainingRaw);

  return {
    ...(aiCreditsEnabled !== undefined ? { aiCreditsEnabled } : {}),
    ...(aiCreditsRemaining !== undefined ? { aiCreditsRemaining } : {}),
  };
}

export function parseAgyUsageJson(
  rawOutput: string,
  nowIso: string = new Date().toISOString()
): QuotaSnapshot {
  const parsed = extractJsonValue(rawOutput);
  const nowMs = Date.parse(nowIso);
  const effectiveNowMs = Number.isFinite(nowMs) ? nowMs : Date.now();
  const fetchedAt = new Date(effectiveNowMs).toISOString();

  const groups: ModelGroupQuota[] = [];
  let rootObj: JsonRecord = {};

  if (Array.isArray(parsed)) {
    for (let i = 0; i < parsed.length; i++) {
      const group = parseGroup(parsed[i], `group-${i + 1}`, effectiveNowMs);
      if (group) {
        groups.push(group);
      }
    }
    if (parsed.length > 0 && groups.length === 0) {
      throw new QuotaFetchError(
        'PARSE_ERROR',
        'No recognizable model groups in agy JSON array'
      );
    }
  } else if (isRecord(parsed)) {
    rootObj = parsed;
    const { container, recognized } = extractGroupsContainer(parsed);
    if (!recognized) {
      throw new QuotaFetchError(
        'PARSE_ERROR',
        'Unrecognized agy usage JSON structure: missing groups/models/quotas'
      );
    }

    if (Array.isArray(container)) {
      for (let i = 0; i < container.length; i++) {
        const group = parseGroup(container[i], undefined, effectiveNowMs);
        if (group) {
          groups.push(group);
        }
      }
    } else if (isRecord(container)) {
      for (const [key, value] of Object.entries(container)) {
        const group = parseGroup(value, key, effectiveNowMs);
        if (group) {
          groups.push(group);
        }
      }
    } else {
      throw new QuotaFetchError(
        'PARSE_ERROR',
        'Invalid groups field in agy usage JSON'
      );
    }
  } else {
    throw new QuotaFetchError(
      'PARSE_ERROR',
      'agy usage JSON must be an object or array'
    );
  }

  const metaSource = unwrapRootData(rootObj);
  const userObj = isRecord(metaSource.user) ? metaSource.user : undefined;
  const accountLabel =
    extractString(metaSource, [
      'accountLabel',
      'account_label',
      'account',
      'email',
    ]) ?? (userObj ? extractString(userObj, ['email', 'name']) : undefined);

  const planName = extractString(metaSource, [
    'planName',
    'plan_name',
    'plan',
    'tier',
    'subscription',
  ]);

  const credits = extractAiCredits(rootObj);

  return {
    source: 'agy-cli',
    fetchedAt,
    ...(accountLabel ? { accountLabel } : {}),
    ...(planName ? { planName } : {}),
    ...credits,
    groups,
  };
}
