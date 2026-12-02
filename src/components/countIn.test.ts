import { describe, expect, it } from 'vitest';
import {
  COUNT_IN_MS, COUNT_IN_OPACITY_END, COUNT_IN_OPACITY_START,
  countInEntryOffsetPx, countInShare, countInOpacity, countInRemainingMs, countInSecondsLeft, countInStartPositionMs
} from './countIn';

describe('count-in', () => {
  it('starts with the whole count ahead, in song time, at any speed', () => {
    expect(countInStartPositionMs(COUNT_IN_MS, 1)).toBe(-5000);
    expect(countInStartPositionMs(COUNT_IN_MS, 0.5)).toBe(-2500);
    expect(countInStartPositionMs(COUNT_IN_MS, 2)).toBe(-10000);
  });

  it('counts real seconds whatever the speed', () => {
    for (const speed of [0.25, 0.5, 1, 1.5, 2]) {
      const start = countInStartPositionMs(COUNT_IN_MS, speed);
      expect(countInRemainingMs(start, speed)).toBeCloseTo(5000);
      expect(countInSecondsLeft(start, speed)).toBe(5);
      expect(countInSecondsLeft(start * 0.2 + 1, speed)).toBe(1);
    }
    expect(countInSecondsLeft(0, 1)).toBe(0);
    expect(countInSecondsLeft(300, 1)).toBe(0);
  });

  it('fades from discreet to almost gone and is removed when the music begins', () => {
    expect(countInOpacity(5000, 5000)).toBeCloseTo(COUNT_IN_OPACITY_START);
    expect(COUNT_IN_OPACITY_START).toBeLessThan(0.7);
    const samples = [5000, 4000, 3000, 2000, 1000, 100].map((left) => countInOpacity(left, 5000));
    for (let i = 1; i < samples.length; i++) expect(samples[i]).toBeLessThan(samples[i - 1]);
    expect(samples[samples.length - 1]).toBeGreaterThan(COUNT_IN_OPACITY_END);
    expect(countInOpacity(0, 5000)).toBe(0);
    expect(countInOpacity(-10, 5000)).toBe(0);
    expect(countInOpacity(7000, 5000)).toBeCloseTo(COUNT_IN_OPACITY_START);
  });

  it('copes with a count of 3 s (the next exercise of a session)', () => {
    expect(countInOpacity(3000, 3000)).toBeCloseTo(COUNT_IN_OPACITY_START);
    expect(countInOpacity(1500, 3000)).toBeCloseTo((COUNT_IN_OPACITY_START + COUNT_IN_OPACITY_END) / 2);
  });
});

describe('the notes coming in during the count', () => {
  const screens = [
    { width: 360, lineX: 120, noteWidthPx: 28, pxPerMs: 0.03 },
    { width: 844, lineX: 236, noteWidthPx: 28, pxPerMs: 0.076 },
    { width: 1366, lineX: 360, noteWidthPx: 46, pxPerMs: 0.126 },
    { width: 2560, lineX: 360, noteWidthPx: 72, pxPerMs: 0.275 }
  ];
  // Where a note at `timeMs` is drawn at a moment of a count of 5 s at 1x
  const drawnX = (screen: (typeof screens)[number], timeMs: number, positionMs: number, firstMs = 0) => {
    const { width, lineX, noteWidthPx, pxPerMs } = screen;
    const offset = countInEntryOffsetPx({ share: countInShare(positionMs, 1, COUNT_IN_MS), firstAheadPx: pxPerMs * (firstMs + COUNT_IN_MS), width, lineX, noteWidthPx });
    return lineX + pxPerMs * (timeMs - positionMs) + offset;
  };

  it('starts with every note past the right edge, so the lane is empty', () => {
    for (const screen of screens) {
      for (const firstMs of [0, 750]) {
        expect(drawnX(screen, firstMs, -COUNT_IN_MS, firstMs)).toBeGreaterThanOrEqual(screen.width + screen.noteWidthPx - 1e-6);
      }
    }
  });

  it('brings them in from the right, the first note first, never moving back', () => {
    for (const screen of screens) {
      const entered = new Map<number, number>(); // note time → the moment it crossed the right edge
      let previous = Infinity;
      for (let position = -COUNT_IN_MS; position <= 0; position += 16) {
        const x = drawnX(screen, 0, position);
        expect(x).toBeLessThanOrEqual(previous);
        previous = x;
        for (const note of [0, 500, 1000, 2000]) {
          if (!entered.has(note) && drawnX(screen, note, position) <= screen.width) entered.set(note, position);
        }
      }
      const order = [...entered.entries()].sort((a, b) => a[1] - b[1]).map(([note]) => note);
      expect(order[0]).toBe(0);
      expect(order).toEqual([...order].sort((a, b) => a - b));
      // A later note is always to the right of an earlier one: the offset is the same for all of them
      expect(drawnX(screen, 500, -2000)).toBeGreaterThan(drawnX(screen, 0, -2000));
    }
  });

  it('ends exactly where the song puts them, at the speed of the music', () => {
    for (const screen of screens) {
      expect(drawnX(screen, 0, 0)).toBeCloseTo(screen.lineX);
      expect(drawnX(screen, 1000, 0)).toBeCloseTo(screen.lineX + screen.pxPerMs * 1000);
      // Over the last frame of the count the note moves as it will during the song: no jolt
      const lastStep = drawnX(screen, 0, -16) - drawnX(screen, 0, 0);
      expect(lastStep).toBeCloseTo(screen.pxPerMs * 16, 1);
    }
  });

  it('adds nothing when the first note is already past the edge on its own, or there is no note', () => {
    expect(countInEntryOffsetPx({ share: 1, firstAheadPx: 5000, width: 1366, lineX: 360, noteWidthPx: 46 })).toBe(0);
    expect(countInEntryOffsetPx({ share: 1, firstAheadPx: Infinity, width: 1366, lineX: 360, noteWidthPx: 46 })).toBe(0);
    expect(countInEntryOffsetPx({ share: 0, firstAheadPx: 0, width: 1366, lineX: 360, noteWidthPx: 46 })).toBe(0);
  });

  it('measures what is left of the count in real time', () => {
    expect(countInShare(-5000, 1, 5000)).toBe(1);
    expect(countInShare(-1250, 0.5, 5000)).toBeCloseTo(0.5);
    expect(countInShare(-1500, 1, 3000)).toBeCloseTo(0.5);
    expect(countInShare(200, 1, 5000)).toBe(0);
  });
});
