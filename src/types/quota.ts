export type QuotaHealthLevel = 'normal' | 'warning' | 'critical' | 'exhausted';

export type DisplayMode = 'remaining' | 'used';

export type DataSourceMode = 'auto' | 'agy-cli' | 'demo';

export type LanguageSetting = 'auto' | 'en' | 'zh-tw' | 'ja' | 'ko';

export type HistoryRange = '6h' | '24h' | '7d';

export type HistoryMetric = '5h' | 'weekly' | 'overall';

export interface QuotaWindow {
  label: string;
  remainingPercent: number;
  usedPercent: number;
  resetsAt?: string;
  resetInSeconds?: number;
}

export interface ModelGroupQuota {
  id: string;
  name: string;
  models: string[];
  remainingPercent: number;
  usedPercent: number;
  resetsAt?: string;
  windows?: QuotaWindow[];
  usingCredits?: boolean;
  note?: string;
}

export interface QuotaSnapshot {
  source: 'agy-cli' | 'demo';
  fetchedAt: string;
  accountLabel?: string;
  planName?: string;
  aiCreditsEnabled?: boolean;
  aiCreditsRemaining?: number;
  groups: ModelGroupQuota[];
}

export type QuotaErrorCode =
  | 'CLI_NOT_FOUND'
  | 'NOT_AUTHENTICATED'
  | 'API_KEY_MODE'
  | 'TIMEOUT'
  | 'PARSE_ERROR'
  | 'UNKNOWN';

export interface QuotaErrorInfo {
  code: QuotaErrorCode;
  message: string;
  details?: string;
}

export interface ExtensionSettings {
  dataSource: DataSourceMode;
  agyPath: string;
  language: LanguageSetting;
  displayMode: DisplayMode;
  pinnedGroup: string;
  refreshIntervalSeconds: number;
  pauseWhenUnfocused: boolean;
  warningThresholdPercent: number;
  criticalThresholdPercent: number;
  enableNotifications: boolean;
  historyRetentionDays: number;
}

export interface HistorySample {
  timestamp: string;
  source: 'agy-cli' | 'demo';
  groups: Record<
    string,
    {
      name: string;
      remainingPercent: number;
      usedPercent: number;
      fiveHourRemaining?: number;
      fiveHourUsed?: number;
      weeklyRemaining?: number;
      weeklyUsed?: number;
    }
  >;
}

export interface HistorySummary {
  range: HistoryRange;
  metric?: HistoryMetric;
  samples: HistorySample[];
  groupIds: string[];
  groupNames: Record<string, string>;
  stats: Record<
    string,
    {
      minRemaining: number;
      maxRemaining: number;
      deltaRemaining: number;
    }
  >;
}

export type PollerStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface PollerState {
  status: PollerStatus;
  snapshot?: QuotaSnapshot;
  error?: QuotaErrorInfo;
  lastUpdatedAt?: string;
}
