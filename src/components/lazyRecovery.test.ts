import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  decideLoadRecovery, isGameOpen, isOptionalAssetFailure, LazyLoadError, loadWithRetries, markGameOpen,
  recoverFromLoadFailure, type RecoveryEnv
} from './lazyLoad';

const STALE_TAB = new TypeError('Failed to fetch dynamically imported module: https://prgb.vercel.app/assets/TrailScreen-abc123.js');
const NAM_ENGINE = new TypeError('Failed to fetch dynamically imported module: https://prgb.vercel.app/assets/nam-engine-9f8e7d.js');

describe('isOptionalAssetFailure', () => {
  it('knows the neural engine, also inside a LazyLoadError, and nothing else', () => {
    expect(isOptionalAssetFailure(NAM_ENGINE)).toBe(true);
    expect(isOptionalAssetFailure(new LazyLoadError(NAM_ENGINE))).toBe(true);
    expect(isOptionalAssetFailure(STALE_TAB)).toBe(false);
    expect(isOptionalAssetFailure(new LazyLoadError(STALE_TAB))).toBe(false);
    expect(isOptionalAssetFailure(undefined)).toBe(false);
  });
});

describe('loadWithRetries', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('imports again after a failure and gives the module once it comes', async () => {
    vi.useFakeTimers();
    const load = vi.fn().mockRejectedValueOnce(STALE_TAB).mockResolvedValue({ ok: true });
    const result = loadWithRetries(load);
    await vi.advanceTimersByTimeAsync(500);
    await expect(result).resolves.toEqual({ ok: true });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('gives up after two retries, 500 ms and 1,5 s later', async () => {
    vi.useFakeTimers();
    const load = vi.fn().mockRejectedValue(STALE_TAB);
    const settled = loadWithRetries(load).catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(499);
    expect(load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(load).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1_499);
    expect(load).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(await settled).toBe(STALE_TAB);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('does not retry the optional neural engine', async () => {
    const load = vi.fn().mockRejectedValue(NAM_ENGINE);
    await expect(loadWithRetries(load)).rejects.toBe(NAM_ENGINE);
    expect(load).toHaveBeenCalledTimes(1);
  });
});

describe('decideLoadRecovery', () => {
  const base = { error: STALE_TAB, gameOpen: false, online: true, now: 1_000_000, stored: null };

  it('reloads for a stale tab that is online with no game on screen', () => {
    expect(decideLoadRecovery(base)).toBe('reload');
  });

  it('never reloads for the neural engine', () => {
    expect(decideLoadRecovery({ ...base, error: NAM_ENGINE })).toBe('show');
  });

  it('never reloads while a game is on screen', () => {
    expect(decideLoadRecovery({ ...base, gameOpen: true })).toBe('show');
  });

  it('does not reload offline, where the page would not come back either', () => {
    expect(decideLoadRecovery({ ...base, online: false })).toBe('show');
  });

  it('reloads only once in half a minute, so a really missing file cannot loop', () => {
    expect(decideLoadRecovery({ ...base, stored: '990000' })).toBe('show');
    expect(decideLoadRecovery({ ...base, stored: '900000' })).toBe('reload');
  });
});

describe('recoverFromLoadFailure', () => {
  const envWith = (overrides: Partial<RecoveryEnv> = {}) => {
    const reload = vi.fn();
    const scheduled: Array<{ action: () => void; ms: number }> = [];
    const data: Record<string, string> = {};
    const env: RecoveryEnv = {
      now: () => 2_000_000,
      online: () => true,
      storage: { getItem: (key) => data[key] ?? null, setItem: (key, value) => { data[key] = value; } },
      reload,
      schedule: (action, ms) => { scheduled.push({ action, ms }); },
      ...overrides
    };
    return { env, reload, scheduled, data };
  };

  it('announces the update, then reloads once, and marks the time', () => {
    const { env, reload, scheduled, data } = envWith();
    expect(recoverFromLoadFailure(STALE_TAB, env)).toBe('reload');
    expect(reload).not.toHaveBeenCalled(); // the notice is on screen first
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0].ms).toBeGreaterThan(0);
    scheduled[0].action();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(data['prgb:preload-reload:v1']).toBe('2000000');
    // a second failure right after does not reload again
    expect(recoverFromLoadFailure(STALE_TAB, env)).toBe('show');
    expect(scheduled).toHaveLength(1);
  });

  it('leaves the neural engine failure alone', () => {
    const { env, scheduled } = envWith();
    expect(recoverFromLoadFailure(NAM_ENGINE, env)).toBe('show');
    expect(scheduled).toHaveLength(0);
  });

  it('does not reload under a game on screen, and does again once the game is gone', () => {
    const { env, scheduled } = envWith();
    const release = markGameOpen();
    expect(isGameOpen()).toBe(true);
    expect(recoverFromLoadFailure(STALE_TAB, env)).toBe('show');
    expect(scheduled).toHaveLength(0);
    release();
    release(); // releasing twice does not count twice
    expect(isGameOpen()).toBe(false);
    expect(recoverFromLoadFailure(STALE_TAB, env)).toBe('reload');
  });

  it('does not reload when the browser blocks storage (no mark to stop a loop)', () => {
    const { env, scheduled } = envWith({ storage: null });
    expect(recoverFromLoadFailure(STALE_TAB, env)).toBe('show');
    expect(scheduled).toHaveLength(0);
  });
});
