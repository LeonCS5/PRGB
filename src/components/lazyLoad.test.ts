import { createElement, Suspense, type FC } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasFailedLazyLoad, isLoadFailure, LazyLoadError, lazyWithRetry, resetFailedLazyLoads, shouldReloadOnPreloadError } from './lazyLoad';

describe('lazyWithRetry', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('fails only after the automatic retries, and imports again once the failed screens are reset', async () => {
    vi.useFakeTimers();
    const failure = new TypeError('Failed to fetch dynamically imported module: /assets/x.js');
    const load = vi.fn()
      .mockRejectedValueOnce(failure)
      .mockRejectedValueOnce(failure)
      .mockRejectedValueOnce(failure)
      .mockReturnValue(new Promise(() => undefined));
    const Screen = lazyWithRetry(load, (module: { Screen: FC<{ name: string }> }) => module.Screen);
    const render = () => renderToStaticMarkup(createElement(Suspense, { fallback: 'carregando' }, createElement(Screen, { name: 'x' })));

    expect(render()).toBe('carregando');
    await vi.advanceTimersByTimeAsync(0);
    expect(hasFailedLazyLoad()).toBe(false); // the first failure is not shown: it is tried again
    await vi.advanceTimersByTimeAsync(500);
    expect(hasFailedLazyLoad()).toBe(false);
    await vi.advanceTimersByTimeAsync(1_500);
    expect(hasFailedLazyLoad()).toBe(true);
    expect(load).toHaveBeenCalledTimes(3);
    render(); // the rejected import stays cached: rendering again does not import again
    expect(load).toHaveBeenCalledTimes(3);

    resetFailedLazyLoads();
    expect(hasFailedLazyLoad()).toBe(false);
    expect(render()).toBe('carregando');
    expect(load).toHaveBeenCalledTimes(4);
  });
});

describe('isLoadFailure', () => {
  it('tells a failed import from any other error', () => {
    expect(isLoadFailure(new LazyLoadError(new Error('x')))).toBe(true);
    expect(isLoadFailure(new TypeError('error loading dynamically imported module'))).toBe(true);
    expect(isLoadFailure(new Error('Cannot read properties of undefined'))).toBe(false);
    expect(isLoadFailure('texto')).toBe(false);
  });
});

describe('shouldReloadOnPreloadError', () => {
  it('reloads once, then not again within the same half minute', () => {
    expect(shouldReloadOnPreloadError(1_000_000, null)).toBe(true);
    expect(shouldReloadOnPreloadError(1_010_000, '1000000')).toBe(false);
    expect(shouldReloadOnPreloadError(1_100_000, '1000000')).toBe(true);
    expect(shouldReloadOnPreloadError(1_000_000, 'lixo')).toBe(true);
  });
});
