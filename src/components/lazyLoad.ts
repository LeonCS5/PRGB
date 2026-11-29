import { createElement, lazy, useSyncExternalStore, type FC } from 'react';

// React.lazy keeps a rejected import forever, so a chunk that failed once (a deploy removed it, the network dropped)
// would fail again on every retry. Each lazy screen here can be rebuilt after a failure to import it afresh.

export class LazyLoadError extends Error {
  constructor(cause: unknown) {
    super('Falha ao carregar um trecho do PRGB.', { cause });
    this.name = 'LazyLoadError';
  }
}

const CHUNK_ERROR = /dynamically imported module|importing a module script failed|unable to preload|failed to fetch/i;

export const isLoadFailure = (error: unknown): boolean =>
  error instanceof LazyLoadError || (error instanceof Error && CHUNK_ERROR.test(error.message));

// The neural engine is optional and stays out of the offline precache on purpose: when it cannot be downloaded the
// player must see why, in place, and keep the game. It never means "a new version replaced the files".
const OPTIONAL_ASSET = /nam-engine|[\\/]assets[\\/]nam-/i;

const messageOf = (error: unknown): string => {
  if (error instanceof LazyLoadError) return messageOf(error.cause);
  if (error instanceof Error) return error.message;
  return typeof error === 'string' ? error : '';
};

export const isOptionalAssetFailure = (error: unknown): boolean => OPTIONAL_ASSET.test(messageOf(error));

interface Slot {
  failed: boolean;
  reset: () => void;
}

const slots = new Set<Slot>();

export const hasFailedLazyLoad = (): boolean => [...slots].some((slot) => slot.failed);

// Rebuilds every lazy screen whose import failed, so the next render imports it again
export const resetFailedLazyLoads = (): void => {
  slots.forEach((slot) => slot.reset());
};

// A game on screen holds a run, a clock and the audio: nothing in the app may reload the page under it
let gamesOpen = 0;

export const markGameOpen = (): (() => void) => {
  gamesOpen += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    gamesOpen -= 1;
  };
};

export const isGameOpen = (): boolean => gamesOpen > 0;

// A failed import is tried again twice before the player hears about it: most failures are a network blip
const RETRY_DELAYS_MS = [500, 1500];

const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

export const loadWithRetries = async <M>(load: () => Promise<M>, delays: readonly number[] = RETRY_DELAYS_MS): Promise<M> => {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await load();
    } catch (error) {
      if (attempt >= delays.length || isOptionalAssetFailure(error)) throw error;
      await wait(delays[attempt]);
    }
  }
};

// A new deploy deletes the old chunks: a stale tab fails to import them. One reload fetches the new page; the mark
// keeps a chunk that is really missing from reloading in a loop.
const RELOAD_KEY = 'prgb:preload-reload:v1';
const RELOAD_GAP_MS = 30_000;
const RELOAD_NOTICE_MS = 900; // how long "Atualizando o PRGB…" stays on screen before the page reloads

export const shouldReloadOnPreloadError = (now: number, stored: string | null): boolean => {
  const last = Number(stored);
  return !Number.isFinite(last) || last <= 0 || now - last > RELOAD_GAP_MS;
};

export type LoadRecovery = 'reload' | 'show';

export interface RecoveryContext {
  error: unknown;
  gameOpen: boolean;
  online: boolean;
  now: number;
  stored: string | null;
}

// What to do once a screen could not be downloaded even after the retries: reload only for the case a reload fixes
// (a stale tab, online, nobody in the middle of a game, not reloaded a moment ago); otherwise say what happened
export const decideLoadRecovery = ({ error, gameOpen, online, now, stored }: RecoveryContext): LoadRecovery => {
  if (isOptionalAssetFailure(error) || gameOpen || !online) return 'show';
  return shouldReloadOnPreloadError(now, stored) ? 'reload' : 'show';
};

let updating = false;
const listeners = new Set<() => void>();

const setUpdating = (next: boolean): void => {
  updating = next;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** True while the page is about to reload to pick up a new version: the failure notice says so instead of failing. */
export const useUpdatingNotice = (): boolean => useSyncExternalStore(subscribe, () => updating, () => false);

export interface RecoveryEnv {
  now: () => number;
  online: () => boolean;
  storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  reload: () => void;
  schedule: (action: () => void, ms: number) => void;
}

const browserEnv = (): RecoveryEnv => {
  let storage: Storage | null = null;
  try {
    storage = window.sessionStorage;
  } catch {
    storage = null; // blocked storage
  }
  return {
    now: () => Date.now(),
    online: () => navigator.onLine !== false,
    storage,
    reload: () => window.location.reload(),
    schedule: (action, ms) => { window.setTimeout(action, ms); }
  };
};

export const recoverFromLoadFailure = (error: unknown, env: RecoveryEnv = browserEnv()): LoadRecovery => {
  let stored: string | null = null;
  try {
    stored = env.storage?.getItem(RELOAD_KEY) ?? null;
  } catch {
    return 'show';
  }
  // Without storage there is no mark to stop a loop, so the player gets the notice and the choice instead
  if (!env.storage) return 'show';
  const now = env.now();
  const decision = decideLoadRecovery({ error, gameOpen: isGameOpen(), online: env.online(), now, stored });
  if (decision === 'show') return 'show';
  try {
    env.storage.setItem(RELOAD_KEY, String(now));
  } catch {
    return 'show';
  }
  setUpdating(true);
  env.schedule(env.reload, RELOAD_NOTICE_MS);
  return 'reload';
};

// `pick` chooses the component out of the imported module (they are named exports)
export function lazyWithRetry<M, P extends object>(load: () => Promise<M>, pick: (module: M) => FC<P>): FC<P> {
  const build = () => lazy(() => loadWithRetries(load).then((module) => ({ default: pick(module) }), (error: unknown) => {
    slot.failed = true;
    recoverFromLoadFailure(error);
    throw new LazyLoadError(error);
  }));
  let Inner = build();
  const slot: Slot = {
    failed: false,
    reset: () => {
      if (!slot.failed) return;
      slot.failed = false;
      Inner = build();
    }
  };
  slots.add(slot);
  // Reads `Inner` on every render, so a rebuilt one takes over after the reset
  return (props) => createElement(Inner as FC<P>, props);
}
