import { EventEmitter } from 'events';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { PassThrough } from 'stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuotaFetchError } from '../src/providers/quotaProvider';

const spawnMock = vi.hoisted(() => vi.fn());

vi.mock('child_process', () => ({
  spawn: spawnMock,
}));

import { AgyCliProvider } from '../src/providers/agyCliProvider';

function createMockChild() {
  const child = new EventEmitter() as EventEmitter & {
    stdout: PassThrough;
    stderr: PassThrough;
    kill: ReturnType<typeof vi.fn>;
  };
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.kill = vi.fn(() => {
    child.emit('close', null, 'SIGTERM');
  });
  return child;
}

const tempFiles: string[] = [];

async function makeDummyBinary(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'agy-cli-test-'));
  const file = path.join(dir, 'agy.exe');
  await fs.writeFile(file, 'dummy', 'utf8');
  tempFiles.push(dir);
  return file;
}

afterEach(async () => {
  spawnMock.mockReset();
  while (tempFiles.length > 0) {
    const dir = tempFiles.pop();
    if (dir) {
      await fs.rm(dir, { recursive: true, force: true });
    }
  }
});

describe('AgyCliProvider', () => {
  it('throws CLI_NOT_FOUND when custom path does not exist', async () => {
    const provider = new AgyCliProvider(
      path.join(os.tmpdir(), 'definitely-missing-agy-binary-12345.exe')
    );

    await expect(provider.fetchQuota()).rejects.toMatchObject({
      code: 'CLI_NOT_FOUND',
    });
    expect(spawnMock).not.toHaveBeenCalled();
  });

  it('spawns agy directly with windowsHide: true and stdio ignore/pipe/pipe, and parses valid JSON', async () => {
    const bin = await makeDummyBinary();
    const child = createMockChild();
    spawnMock.mockReturnValue(child);

    const provider = new AgyCliProvider(bin);
    const promise = provider.fetchQuota();

    await vi.waitFor(() => {
      expect(spawnMock).toHaveBeenCalledTimes(1);
    });

    expect(spawnMock).toHaveBeenCalledWith(bin, ['usage', '--json'], {
      cwd: os.tmpdir(),
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const payload = JSON.stringify({
      groups: [{ id: 'gemini', name: 'Gemini', remainingPercent: 80 }],
    });
    child.stdout.write(payload);
    child.stdout.end();
    child.stderr.end();
    child.emit('close', 0, null);

    const snapshot = await promise;
    expect(snapshot.source).toBe('agy-cli');
    expect(snapshot.groups[0]).toMatchObject({
      id: 'gemini',
      remainingPercent: 80,
      usedPercent: 20,
    });
  });

  it('rejects immediately with TIMEOUT when AbortSignal is already aborted', async () => {
    const bin = await makeDummyBinary();
    const controller = new AbortController();
    controller.abort();

    const provider = new AgyCliProvider(bin);
    await expect(provider.fetchQuota(controller.signal)).rejects.toBeInstanceOf(
      QuotaFetchError
    );
    await expect(provider.fetchQuota(controller.signal)).rejects.toMatchObject({
      code: 'TIMEOUT',
    });
    expect(spawnMock).not.toHaveBeenCalled();
  });

  it('kills the spawned child and rejects with TIMEOUT when aborted mid-flight', async () => {
    const bin = await makeDummyBinary();
    const child = createMockChild();
    spawnMock.mockReturnValue(child);

    const controller = new AbortController();
    const provider = new AgyCliProvider(bin);
    const promise = provider.fetchQuota(controller.signal);

    await vi.waitFor(() => {
      expect(spawnMock).toHaveBeenCalledTimes(1);
    });

    controller.abort();

    await expect(promise).rejects.toMatchObject({ code: 'TIMEOUT' });
    expect(child.kill).toHaveBeenCalledTimes(1);
  });

  it('classifies NOT_AUTHENTICATED and API_KEY_MODE errors on non-zero exit', async () => {
    const bin = await makeDummyBinary();

    const childAuth = createMockChild();
    spawnMock.mockReturnValueOnce(childAuth);
    const provider = new AgyCliProvider(bin);
    const authPromise = provider.fetchQuota();

    await vi.waitFor(() => {
      expect(spawnMock).toHaveBeenCalledTimes(1);
    });
    childAuth.stderr.write('Error: Not logged in. Please sign in.');
    childAuth.stderr.end();
    childAuth.stdout.end();
    childAuth.emit('close', 1, null);
    await expect(authPromise).rejects.toMatchObject({ code: 'NOT_AUTHENTICATED' });

    const childApiKey = createMockChild();
    spawnMock.mockReturnValueOnce(childApiKey);
    const apiKeyPromise = provider.fetchQuota();

    await vi.waitFor(() => {
      expect(spawnMock).toHaveBeenCalledTimes(2);
    });
    childApiKey.stderr.write('GEMINI_API_KEY is set; not supported with API key mode.');
    childApiKey.stderr.end();
    childApiKey.stdout.end();
    childApiKey.emit('close', 1, null);
    await expect(apiKeyPromise).rejects.toMatchObject({ code: 'API_KEY_MODE' });
  });
});
