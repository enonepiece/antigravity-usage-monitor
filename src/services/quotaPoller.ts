import * as vscode from 'vscode';
import { SettingsManager } from '../config/settings';
import { AgyCliProvider } from '../providers/agyCliProvider';
import { DemoQuotaProvider } from '../providers/demoQuotaProvider';
import { QuotaFetchError } from '../providers/quotaProvider';
import { ExtensionSettings, PollerState, QuotaErrorInfo } from '../types/quota';
import { AlertService } from './alertService';
import { HistoryStore } from './historyStore';

const FOCUS_REFRESH_COOLDOWN_MS = 15_000;

export class QuotaPoller implements vscode.Disposable {
  private readonly emitter = new vscode.EventEmitter<PollerState>();
  public readonly onDidUpdate: vscode.Event<PollerState> = this.emitter.event;

  private readonly disposables: vscode.Disposable[] = [];
  private state: PollerState = { status: 'idle' };
  private timer: ReturnType<typeof setInterval> | undefined;
  private abortController: AbortController | undefined;
  private isFocused: boolean = vscode.window.state.focused;
  private lastSettings: ExtensionSettings;

  constructor(
    private readonly settingsManager: SettingsManager,
    private readonly agyProvider: AgyCliProvider,
    private readonly demoProvider: DemoQuotaProvider,
    private readonly historyStore: HistoryStore,
    private readonly alertService: AlertService
  ) {
    this.lastSettings = this.settingsManager.getSettings();
  }

  public getState(): PollerState {
    return this.state;
  }

  public start(): void {
    this.disposables.push(
      vscode.window.onDidChangeWindowState((windowState) => {
        this.isFocused = windowState.focused;
        const settings = this.settingsManager.getSettings();
        if (settings.pauseWhenUnfocused) {
          if (this.isFocused) {
            this.restartTimer(settings);
            const lastMs = this.state.lastUpdatedAt
              ? Date.parse(this.state.lastUpdatedAt)
              : 0;
            if (!Number.isFinite(lastMs) || Date.now() - lastMs >= FOCUS_REFRESH_COOLDOWN_MS) {
              void this.refresh();
            }
          } else {
            this.stopTimer();
          }
        }
      })
    );

    this.disposables.push(
      this.settingsManager.onDidChange((newSettings) => {
        const sourceChanged =
          newSettings.dataSource !== this.lastSettings.dataSource ||
          newSettings.agyPath !== this.lastSettings.agyPath;
        const intervalChanged =
          newSettings.refreshIntervalSeconds !==
            this.lastSettings.refreshIntervalSeconds ||
          newSettings.pauseWhenUnfocused !==
            this.lastSettings.pauseWhenUnfocused;

        this.lastSettings = newSettings;

        if (intervalChanged) {
          this.restartTimer(newSettings);
        }

        if (sourceChanged) {
          void this.refresh();
        } else {
          // Re-emit current state so UI updates displayMode, pinnedGroup, thresholds
          this.emitter.fire(this.state);
        }
      })
    );

    this.restartTimer(this.lastSettings);
    void this.refresh();
  }

  private stopTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  private restartTimer(settings: ExtensionSettings): void {
    this.stopTimer();
    if (settings.pauseWhenUnfocused && !this.isFocused) {
      return;
    }
    const intervalMs = Math.max(15, settings.refreshIntervalSeconds) * 1000;
    this.timer = setInterval(() => {
      void this.refresh();
    }, intervalMs);
  }

  public async refresh(): Promise<void> {
    if (this.abortController) {
      this.abortController.abort();
    }
    const controller = new AbortController();
    this.abortController = controller;

    const settings = this.settingsManager.getSettings();
    this.agyProvider.setCustomPath(settings.agyPath);

    this.state = {
      ...this.state,
      status: 'loading',
    };
    this.emitter.fire(this.state);

    const provider =
      settings.dataSource === 'demo' ? this.demoProvider : this.agyProvider;

    try {
      const snapshot = await provider.fetchQuota(controller.signal);
      if (controller.signal.aborted) {
        return;
      }

      if (snapshot.source === 'demo') {
        await this.historyStore.seedDemoHistoryIfEmpty();
      }
      await this.historyStore.record(snapshot, settings.historyRetentionDays);
      await this.alertService.notifyIfNeeded(snapshot, settings);

      this.state = {
        status: 'ready',
        snapshot,
        lastUpdatedAt: snapshot.fetchedAt,
      };
      this.emitter.fire(this.state);
    } catch (err) {
      if (controller.signal.aborted) {
        return;
      }

      const errorInfo: QuotaErrorInfo =
        err instanceof QuotaFetchError
          ? {
              code: err.code,
              message: err.message,
              ...(err.details ? { details: err.details } : {}),
            }
          : {
              code: 'UNKNOWN',
              message: err instanceof Error ? err.message : String(err),
            };

      const isHardConfigError =
        errorInfo.code === 'CLI_NOT_FOUND' ||
        errorInfo.code === 'NOT_AUTHENTICATED' ||
        errorInfo.code === 'API_KEY_MODE';

      this.state = {
        status: 'error',
        ...(isHardConfigError ? {} : { snapshot: this.state.snapshot }),
        error: errorInfo,
        lastUpdatedAt: this.state.lastUpdatedAt,
      };
      this.emitter.fire(this.state);
    } finally {
      if (this.abortController === controller) {
        this.abortController = undefined;
      }
    }
  }

  public dispose(): void {
    this.stopTimer();
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = undefined;
    }
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
    this.emitter.dispose();
  }
}
