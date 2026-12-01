import { describe, expect, it } from 'vitest';
import { waitHoldMs, type WaitLane } from './waitMode';

const lane = (times: number[], states: Record<string, string> = {}): WaitLane => ({
  notes: times.map((timeMs, index) => ({ id: `n${index}`, timeMs })),
  states: new Map(Object.entries(states))
});
const all = () => true;

describe('waitHoldMs', () => {
  it('lets the clock run when no pending note is in the way', () => {
    expect(waitHoldMs(0, 16, 0, [lane([1000])], all)).toBe(16);
  });

  it('stops the clock on the next pending note', () => {
    expect(waitHoldMs(990, 1010, 0, [lane([1000, 2000])], all)).toBe(1000);
  });

  it('keeps the clock still while that note is still pending', () => {
    expect(waitHoldMs(1000, 1016, 0, [lane([1000, 2000])], all)).toBe(1000);
    expect(waitHoldMs(1000, 1016, 0, [lane([1000, 2000])], all)).toBe(1000);
  });

  it('goes on once the note has a result', () => {
    expect(waitHoldMs(1000, 1016, 0, [lane([1000, 2000], { n0: 'perfect' })], all)).toBe(1016);
    expect(waitHoldMs(1000, 1016, 0, [lane([1000, 2000], { n0: 'miss' })], all)).toBe(1016);
  });

  it('holds on the note shifted by the input delay', () => {
    expect(waitHoldMs(1000, 1100, 60, [lane([1000])], all)).toBe(1060);
  });

  it('does not wait for notes the judge skips', () => {
    expect(waitHoldMs(990, 1010, 0, [lane([1000, 1500])], (note) => note.id !== 'n0')).toBe(1010);
  });

  it('waits on the earliest note of any lane', () => {
    expect(waitHoldMs(990, 1010, 0, [lane([1005]), lane([1000])], all)).toBe(1000);
  });

  it('never moves the clock backwards', () => {
    expect(waitHoldMs(1100, 1116, 0, [lane([1000])], all)).toBe(1100);
  });

  it('ignores notes that were left far behind', () => {
    expect(waitHoldMs(5000, 5016, 0, [lane([1000])], all)).toBe(5016);
  });
});
