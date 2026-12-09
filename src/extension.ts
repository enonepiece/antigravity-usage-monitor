import * as vscode from 'vscode';
import { SettingsManager } from './config/settings';
import { AgyCliProvider } from './providers/agyCliProvider';
import { DemoQuotaProvider } from './providers/demoQuotaProvider';
import { AlertService } from './services/alertService';
import { HistoryStore } from './services/historyStore';
import { setLanguageOverride, t } from './services/i18n';
import { QuotaPoller } from './services/quotaPoller';
import { SidebarViewProvider } from './ui/sidebarViewProvider';
import { StatusBarController } from './ui/statusBarController';

export async function activate(
  context: vscode.ExtensionContext
): Promise<void> {
  const settingsManager = new SettingsManager();
  const initialSettings = settingsManager.getSettings();
  setLanguageOverride(initialSettings.language);

  const historyStore = new HistoryStore(context.globalStorageUri.fsPath);
  await historyStore.init();

  const agyProvider = new AgyCliProvider(initialSettings.agyPath);
  const demoProvider = new DemoQuotaProvider();
  const alertService = new AlertService();

  const poller = new QuotaPoller(
    settingsManager,
    agyProvider,
    demoProvider,
    historyStore,
    alertService
  );

  const statusBar = new StatusBarController();
  const sidebarProvider = new SidebarViewProvider(
    context.extensionUri,
    poller,
    settingsManager,
    historyStore
  );

  const pollerSub = poller.onDidUpdate((state) => {
    statusBar.update(state, settingsManager.getSettings());
  });

  const settingsSub = settingsManager.onDidChange((nextSettings) => {
    setLanguageOverride(nextSettings.language);
    statusBar.update(poller.getState(), nextSettings);
    void sidebarProvider.postState();
  });

  const webviewReg = vscode.window.registerWebviewViewProvider(
    SidebarViewProvider.viewId,
    sidebarProvider,
    { webviewOptions: { retainContextWhenHidden: true } }
  );

  const cmdRefresh = vscode.commands.registerCommand(
    'antigravityUsage.refresh',
    async () => {
      await poller.refresh();
    }
  );

  const cmdOpenDashboard = vscode.commands.registerCommand(
    'antigravityUsage.openDashboard',
    async () => {
      await vscode.commands.executeCommand(
        `${SidebarViewProvider.viewId}.focus`
      );
    }
  );

  const cmdToggleDisplayMode = vscode.commands.registerCommand(
    'antigravityUsage.toggleDisplayMode',
    async () => {
      const current = settingsManager.getSettings().displayMode;
      const next = current === 'remaining' ? 'used' : 'remaining';
      await settingsManager.updateSetting('displayMode', next);
    }
  );

  const cmdToggleDemoMode = vscode.commands.registerCommand(
    'antigravityUsage.toggleDemoMode',
    async () => {
      const current = settingsManager.getSettings().dataSource;
      const next = current === 'demo' ? 'auto' : 'demo';
      await settingsManager.updateSetting('dataSource', next);
    }
  );

  const cmdOpenSettings = vscode.commands.registerCommand(
    'antigravityUsage.openSettings',
    async () => {
      await vscode.commands.executeCommand(
        'workbench.action.openSettings',
        'antigravityUsage'
      );
    }
  );

  const cmdClearHistory = vscode.commands.registerCommand(
    'antigravityUsage.clearHistory',
    async () => {
      const confirmLabel = t('history.clear');
      const choice = await vscode.window.showWarningMessage(
        t('history.clearConfirm'),
        { modal: true },
        confirmLabel
      );
      if (choice !== confirmLabel) {
        return;
      }
      await historyStore.clear();
      await sidebarProvider.postState();
      void vscode.window.showInformationMessage(
        t('history.cleared')
      );
    }
  );

  context.subscriptions.push(
    settingsManager,
    poller,
    statusBar,
    sidebarProvider,
    pollerSub,
    settingsSub,
    webviewReg,
    cmdRefresh,
    cmdOpenDashboard,
    cmdToggleDisplayMode,
    cmdToggleDemoMode,
    cmdOpenSettings,
    cmdClearHistory
  );

  statusBar.update(poller.getState(), settingsManager.getSettings());
  poller.start();
}

export function deactivate(): void {
  // Disposables are cleaned up via context.subscriptions.
}
