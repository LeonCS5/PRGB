import { describe, expect, it, vi } from 'vitest';

// Fresh module each time: the guard is kept at module level
const load = async () => {
  vi.resetModules();
  return import('./backGuard');
};

describe('back guard', () => {
  it('lets the layer close when no game registered one', async () => {
    const { backGuardBlocks } = await load();
    expect(backGuardBlocks()).toBe(false);
  });

  it('asks the game, and keeps the layer only when the game says so', async () => {
    const { backGuardBlocks, setBackGuard } = await load();
    let running = true;
    setBackGuard(() => running);
    expect(backGuardBlocks()).toBe(true);
    running = false;
    expect(backGuardBlocks()).toBe(false);
  });

  it('forgets the game when it goes away, and only that game', async () => {
    const { backGuardBlocks, setBackGuard } = await load();
    const dropFirst = setBackGuard(() => true);
    const dropSecond = setBackGuard(() => true);
    dropFirst(); // an older game cleaning up must not remove the newer one
    expect(backGuardBlocks()).toBe(true);
    dropSecond();
    expect(backGuardBlocks()).toBe(false);
  });
});
