import * as vscode from 'vscode';
import {
  DataSourceMode,
  DisplayMode,
  ExtensionSettings,
  LanguageSetting,
} from '../types/quota';

const SECTION = 'antigravityUsage';

function clampNumber(
  val: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, val));
}

function normalizeDataSource(val: unknown): DataSourceMode {
  if (val === 'auto' || val === 'agy-cli' || val === 'demo') {
    return val;
  }
  return 'auto';
}

function normalizeDisplayMode(val: unknown): DisplayMode {
  if (val === 'remaining' || val === 'used') {
    return val;
  }
  return 'remaining';
}

function normalizeLanguage(val: unknown): LanguageSetting {
  if (
    val === 'auto' ||
    val === 'en' ||
    val === 'zh-tw' ||
    val === 'ja' ||
    val === 'ko'
  ) {
    return val;
  }
  return 'auto';
}

export class SettingsManager implements vscode.Disposable {
  private readonly emitter = new vscode.EventEmitter<ExtensionSettings>();
  public readonly onDidChange: vscode.Event<ExtensionSettings> =
    this.emitter.event;
  private readonly configListener: vscode.Disposable;

  constructor() {
    this.configListener = vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration(SECTION)) {
        this.emitter.fire(this.getSettings());
      }
    });
  }

  public getSettings(): ExtensionSettings {
    const cfg = vscode.workspace.getConfiguration(SECTION);

    return {
      dataSource: normalizeDataSource(cfg.get<unknown>('dataSource')),
      agyPath: (cfg.get<string>('agyPath') ?? '').trim(),
      language: normalizeLanguage(cfg.get<unknown>('language')),
      displayMode: normalizeDisplayMode(cfg.get<unknown>('displayMode')),
      pinnedGroup: (cfg.get<string>('pinnedGroup') ?? '').trim(),
      refreshIntervalSeconds: clampNumber(
        cfg.get<unknown>('refreshIntervalSeconds'),
        60,
        15,
        86400
      ),
      pauseWhenUnfocused: cfg.get<boolean>('pauseWhenUnfocused') ?? true,
      warningThresholdPercent: clampNumber(
        cfg.get<unknown>('warningThresholdPercent'),
        30,
        1,
        99
      ),
      criticalThresholdPercent: clampNumber(
        cfg.get<unknown>('criticalThresholdPercent'),
        10,
        0,
        95
      ),
      enableNotifications: cfg.get<boolean>('enableNotifications') ?? true,
      historyRetentionDays: clampNumber(
        cfg.get<unknown>('historyRetentionDays'),
        7,
        1,
        30
      ),
    };
  }

  public async updateSetting<K extends keyof ExtensionSettings>(
    key: K,
    value: ExtensionSettings[K]
  ): Promise<void> {
    const cfg = vscode.workspace.getConfiguration(SECTION);
    await cfg.update(key, value, vscode.ConfigurationTarget.Global);
  }

  public dispose(): void {
    this.configListener.dispose();
    this.emitter.dispose();
  }
}
