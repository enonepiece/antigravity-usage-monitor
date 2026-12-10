import { execFile } from 'child_process';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { QuotaSnapshot } from '../types/quota';
import { parseAgyUsageJson } from './agyJsonParser';
import { QuotaFetchError, QuotaProvider } from './quotaProvider';

const CLI_TIMEOUT_MS = 15_000;

async function fileExists(filePath: string): Promise<boolean> {
  if (!filePath) {
    return false;
  }
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile();
  } catch {
    return false;
  }
}

function getCommonInstallPaths(): string[] {
  const home = os.homedir();
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA ?? path.join(home, 'AppData', 'Local');
    const programFiles = process.env.ProgramFiles ?? 'C:\\Program Files';
    return [
      path.join(localAppData, 'agy', 'bin', 'agy.exe'),
      path.join(localAppData, 'Programs', 'Antigravity', 'agy.exe'),
      path.join(localAppData, 'Programs', 'agy', 'agy.exe'),
      path.join(programFiles, 'Antigravity', 'agy.exe'),
      path.join(home, '.local', 'bin', 'agy.exe'),
      path.join(home, '.antigravity', 'bin', 'agy.exe'),
    ];
  }

  return [
    '/usr/local/bin/agy',
    '/opt/homebrew/bin/agy',
    '/usr/bin/agy',
    path.join(home, '.local', 'bin', 'agy'),
    path.join(home, '.antigravity', 'bin', 'agy'),
  ];
}

export async function resolveAgyBinary(customPath?: string): Promise<string | null> {
  const trimmed = customPath?.trim();
  if (trimmed) {
    return (await fileExists(trimmed)) ? trimmed : null;
  }

  const exeNames = process.platform === 'win32' ? ['agy.exe', 'agy'] : ['agy'];
  const pathEnv = process.env.PATH ?? '';
  const pathDirs = pathEnv.split(path.delimiter).filter(Boolean);

  for (const dir of pathDirs) {
    for (const exe of exeNames) {
      const candidate = path.join(dir, exe);
      if (await fileExists(candidate)) {
        return candidate;
      }
    }
  }

  for (const candidate of getCommonInstallPaths()) {
    if (await fileExists(candidate)) {
      return candidate;
    }
  }

  return null;
}

async function resolveWindowsHeadlessHost(): Promise<string | null> {
  if (process.platform !== 'win32') {
    return null;
  }
  const sysRoot = process.env.SystemRoot ?? 'C:\\Windows';
  const conhost = path.join(sysRoot, 'System32', 'conhost.exe');
  return (await fileExists(conhost)) ? conhost : null;
}

function classifyCliError(
  err: NodeJS.ErrnoException & { killed?: boolean; signal?: NodeJS.Signals | null },
  stdout: string,
  stderr: string
): QuotaFetchError {
  if (err.code === 'ENOENT') {
    return new QuotaFetchError(
      'CLI_NOT_FOUND',
      'Antigravity CLI (agy) was not found.',
      err.message
    );
  }

  if (err.killed || err.signal === 'SIGTERM' || err.code === 'ETIMEDOUT' || err.name === 'AbortError') {
    return new QuotaFetchError(
      'TIMEOUT',
      'Timed out waiting for agy usage --json.',
      stderr || err.message
    );
  }

  const combined = `${stderr}\n${stdout}\n${err.message}`.toLowerCase();

  if (
    /api[_\s-]?key|gemini_api_key|api key mode|not supported with api key/.test(
      combined
    )
  ) {
    return new QuotaFetchError(
      'API_KEY_MODE',
      'Quota monitoring is unavailable while using API Key mode.',
      stderr || err.message
    );
  }

  if (
    /not authenticated|unauthenticated|not logged in|login required|sign in|unauthorized|auth.*required|no active account/.test(
      combined
    )
  ) {
    return new QuotaFetchError(
      'NOT_AUTHENTICATED',
      'Antigravity CLI is not signed in. Please authenticate first.',
      stderr || err.message
    );
  }

  return new QuotaFetchError(
    'UNKNOWN',
    err.message || 'Failed to execute agy usage --json.',
    stderr || undefined
  );
}

export class AgyCliProvider implements QuotaProvider {
  public readonly id = 'agy-cli' as const;
  private customPath: string;

  constructor(customPath: string = '') {
    this.customPath = customPath;
  }

  public setCustomPath(customPath: string): void {
    this.customPath = customPath;
  }

  public async isAvailable(): Promise<boolean> {
    const resolved = await resolveAgyBinary(this.customPath);
    return resolved !== null;
  }

  public async fetchQuota(signal?: AbortSignal): Promise<QuotaSnapshot> {
    const customTrimmed = this.customPath.trim();
    const resolved = await resolveAgyBinary(customTrimmed);

    if (!resolved) {
      throw new QuotaFetchError(
        'CLI_NOT_FOUND',
        customTrimmed
          ? `Configured agy CLI path does not exist: ${customTrimmed}`
          : 'Antigravity CLI (agy) was not found in PATH or common install locations.'
      );
    }

    const headlessHost = await resolveWindowsHeadlessHost();
    const execBinary = headlessHost ?? resolved;
    const execArgs = headlessHost
      ? ['--headless', '--width', '32766', resolved, 'usage', '--json']
      : ['usage', '--json'];

    const { stdout, stderr } = await new Promise<{
      stdout: string;
      stderr: string;
    }>((resolve, reject) => {
      execFile(
        execBinary,
        execArgs,
        {
          cwd: os.tmpdir(),
          timeout: CLI_TIMEOUT_MS,
          maxBuffer: 2 * 1024 * 1024,
          windowsHide: true,
          signal,
        },
        (error, out, errOut) => {
          if (error) {
            const errObj = error as NodeJS.ErrnoException & {
              killed?: boolean;
              signal?: NodeJS.Signals | null;
            };
            const classified = classifyCliError(errObj, out ?? '', errOut ?? '');
            reject(classified);
            return;
          }
          resolve({ stdout: out ?? '', stderr: errOut ?? '' });
        }
      );
    });

    if (stderr && !stdout.trim()) {
      const classified = classifyCliError(
        new Error(stderr),
        stdout,
        stderr
      );
      throw classified;
    }

    try {
      return parseAgyUsageJson(stdout);
    } catch (err) {
      const classified = classifyCliError(new Error(''), stdout, stderr);
      if (classified.code !== 'UNKNOWN') {
        throw classified;
      }
      throw err;
    }
  }
}
