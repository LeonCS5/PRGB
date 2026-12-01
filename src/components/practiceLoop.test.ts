import { describe, expect, it } from 'vitest';
import type { BeatMark, NoteEvent } from '../services/tabsApi';
import { HIT_EARLY_MS } from '../services/scoring';
import {
  LOOP_ENTRY_LEAD_MS,
  MIN_LOOP_MS,
  NO_LOOP_MARKS,
  barPlacement,
  describeLoop,
  entryPositionMs,
  inRange,
  isOutsideLoop,
  lapLengthMs,
  rangeOf,
  setMark,
  snapMark,
  wrapPosition
} from './practiceLoop';

const note = (timeMs: number, durationMs = 400, extra: Partial<NoteEvent> = {}): NoteEvent => ({
  id: `n${timeMs}`, timeMs, durationMs, string: 3, fret: 5, midiNote: 64, freqHz: 329.6, noteName: 'E4', ...extra
});
// 4/4 at 120 BPM: a beat every 500 ms, a bar line every 2000 ms
const grid = (bars: number): BeatMark[] => Array.from({ length: bars * 4 }, (_, index) => ({ timeMs: index * 500, accent: index % 4 === 0 }));
const DURATION = 16000;
const source = (notes: NoteEvent[]) => ({ notes, beatGrid: grid(8), durationMs: DURATION });
const eighths = Array.from({ length: 32 }, (_, index) => note(index * 500, 400));

describe('rangeOf', () => {
  it('is null with no marks', () => {
    expect(rangeOf(NO_LOOP_MARKS, DURATION)).toBeNull();
  });

  it('runs to the end of the song with only a start and from the beginning with only an end', () => {
    expect(rangeOf({ startMs: 4000, endMs: null }, DURATION)).toEqual({ startMs: 4000, endMs: DURATION });
    expect(rangeOf({ startMs: null, endMs: 6000 }, DURATION)).toEqual({ startMs: 0, endMs: 6000 });
  });

  it('refuses a stretch shorter than the minimum', () => {
    expect(rangeOf({ startMs: 4000, endMs: 4000 + MIN_LOOP_MS - 1 }, DURATION)).toBeNull();
    expect(rangeOf({ startMs: 4000, endMs: 4000 + MIN_LOOP_MS }, DURATION)).toEqual({ startMs: 4000, endMs: 4000 + MIN_LOOP_MS });
    expect(rangeOf({ startMs: DURATION - 500, endMs: null }, DURATION)).toBeNull();
  });
});

describe('inRange and lapLengthMs', () => {
  it('counts every note when there is no stretch', () => {
    expect(inRange(null, 12345)).toBe(true);
    expect(lapLengthMs(null, DURATION)).toBe(DURATION);
  });

  it('takes the start and leaves the end', () => {
    const range = { startMs: 4000, endMs: 8000 };
    expect(inRange(range, 3999)).toBe(false);
    expect(inRange(range, 4000)).toBe(true);
    expect(inRange(range, 7999)).toBe(true);
    expect(inRange(range, 8000)).toBe(false);
    expect(lapLengthMs(range, DURATION)).toBe(4000);
  });
});

describe('snapMark', () => {
  it('snaps to the nearest bar line when asked', () => {
    expect(snapMark('start', 4300, source(eighths), true)).toBe(4000);
    expect(snapMark('start', 5100, source(eighths), true)).toBe(6000);
    expect(snapMark('end', 8900, source(eighths), true)).toBe(8000);
  });

  it('offers the start of the song and its end as bar limits', () => {
    expect(snapMark('start', 300, source(eighths), true)).toBe(0);
    expect(snapMark('end', DURATION - 100, source(eighths), true)).toBe(DURATION);
  });

  it('starts on a note and ends where a note finishes when not snapping to bars', () => {
    const notes = [note(1000, 300), note(2600, 300), note(4000, 1000)];
    expect(snapMark('start', 2400, source(notes), false)).toBe(2600);
    expect(snapMark('end', 2700, source(notes), false)).toBe(2900);
    expect(snapMark('end', 4900, source(notes), false)).toBe(5000);
  });

  it('falls back to the notes when the song has no bar lines', () => {
    const noBars = { notes: [note(1000), note(3000)], beatGrid: [{ timeMs: 0, accent: false }], durationMs: DURATION };
    expect(snapMark('start', 2800, noBars, true)).toBe(3000);
  });

  it('keeps the time as pressed when there is nothing to snap to, and stays inside the song', () => {
    const empty = { notes: [], beatGrid: [], durationMs: DURATION };
    expect(snapMark('start', 4321, empty, true)).toBe(4321);
    expect(snapMark('end', DURATION + 500, empty, false)).toBe(DURATION);
    expect(snapMark('start', -300, empty, false)).toBe(0);
  });

  it('ignores tied and grace notes as places to start', () => {
    const notes = [note(1000), note(1800, 200, { tie: true }), note(2000, 200, { grace: true }), note(3000)];
    expect(snapMark('start', 1900, source(notes), false)).toBe(1000);
  });
});

describe('setMark', () => {
  it('sets the first mark', () => {
    const result = setMark(NO_LOOP_MARKS, 'start', 4000, DURATION);
    expect(result).toEqual({ marks: { startMs: 4000, endMs: null }, error: null, droppedEnd: false });
  });

  it('sets an end that leaves a long enough stretch', () => {
    const result = setMark({ startMs: 4000, endMs: null }, 'end', 8000, DURATION);
    expect(result.marks).toEqual({ startMs: 4000, endMs: 8000 });
  });

  it('refuses an end that is too close to the start, changing nothing', () => {
    const before = { startMs: 4000, endMs: null };
    const result = setMark(before, 'end', 5000, DURATION);
    expect(result.error).toBe('short');
    expect(result.marks).toBe(before);
  });

  it('refuses an end under the minimum when there is no start either', () => {
    expect(setMark(NO_LOOP_MARKS, 'end', 1000, DURATION).error).toBe('short');
  });

  it('clears the end when a new start would pass it', () => {
    const result = setMark({ startMs: 2000, endMs: 6000 }, 'start', 7000, DURATION);
    expect(result.marks).toEqual({ startMs: 7000, endMs: null });
    expect(result.droppedEnd).toBe(true);
  });

  it('keeps the end when the new start leaves a long enough stretch', () => {
    const result = setMark({ startMs: 2000, endMs: 8000 }, 'start', 5000, DURATION);
    expect(result.marks).toEqual({ startMs: 5000, endMs: 8000 });
    expect(result.droppedEnd).toBe(false);
  });

  it('refuses a start too close to the end of the song', () => {
    expect(setMark(NO_LOOP_MARKS, 'start', DURATION - 1000, DURATION).error).toBe('short');
  });
});

describe('wrapPosition', () => {
  it('does not wrap while the lap is on', () => {
    expect(wrapPosition(DURATION - HIT_EARLY_MS - 1, null, DURATION, HIT_EARLY_MS)).toBeNull();
    expect(wrapPosition(7000, { startMs: 4000, endMs: 8000 }, DURATION, HIT_EARLY_MS)).toBeNull();
  });

  it('turns a whole song lap a little before its end', () => {
    expect(wrapPosition(DURATION - HIT_EARLY_MS, null, DURATION, HIT_EARLY_MS)).toBe(-HIT_EARLY_MS);
  });

  it('turns a stretch lap back to its start, a little early', () => {
    const range = { startMs: 4000, endMs: 8000 };
    expect(wrapPosition(8000 - HIT_EARLY_MS + 5, range, DURATION, HIT_EARLY_MS)).toBeCloseTo(4000 - HIT_EARLY_MS + 5, 6);
  });

  it('comes back by whole laps from far past the end, ending inside one lap', () => {
    const range = { startMs: 4000, endMs: 8000 };
    for (const next of [8000, 9000, 12000, 15999]) {
      const wrapped = wrapPosition(next, range, DURATION, HIT_EARLY_MS) as number;
      expect(wrapped).toBeLessThan(range.endMs - HIT_EARLY_MS);
      expect(wrapped).toBeGreaterThanOrEqual(range.startMs - HIT_EARLY_MS);
      expect((next - wrapped) % 4000).toBe(0);
    }
  });

  it('works at any speed: it only looks at the song clock', () => {
    const range = { startMs: 1000, endMs: 3500 };
    // a slow speed moves the clock in small steps: it still turns once, at the same place
    let position = 1000;
    let turns = 0;
    for (let step = 0; step < 5000; step++) {
      position += 0.25 * 16;
      const wrapped = wrapPosition(position, range, DURATION, HIT_EARLY_MS);
      if (wrapped !== null) {
        position = wrapped;
        turns++;
      }
    }
    expect(turns).toBeGreaterThan(1);
    expect(position).toBeLessThan(range.endMs);
  });
});

describe('entry and outside', () => {
  it('starts a little before the stretch, never before the song', () => {
    expect(entryPositionMs({ startMs: 4000, endMs: 8000 })).toBe(4000 - LOOP_ENTRY_LEAD_MS);
    expect(entryPositionMs({ startMs: 300, endMs: 8000 })).toBe(0);
  });

  it('tells where the laps never go', () => {
    const range = { startMs: 4000, endMs: 8000 };
    expect(isOutsideLoop(5000, range, HIT_EARLY_MS)).toBe(false);
    expect(isOutsideLoop(3000, range, HIT_EARLY_MS)).toBe(false);
    expect(isOutsideLoop(2999, range, HIT_EARLY_MS)).toBe(true);
    expect(isOutsideLoop(8000 - HIT_EARLY_MS, range, HIT_EARLY_MS)).toBe(true);
  });
});

describe('describeLoop and barPlacement', () => {
  it('explains the three states in Portuguese', () => {
    expect(describeLoop(NO_LOOP_MARKS, DURATION)).toMatch(/^Sem trecho/);
    expect(describeLoop({ startMs: 4000, endMs: 12000 }, DURATION)).toBe('Trecho de 0:04 a 0:12 (8 s).');
    expect(describeLoop({ startMs: 4000, endMs: null }, DURATION)).toBe('Trecho de 0:04 até o fim da música (12 s).');
    expect(describeLoop({ startMs: null, endMs: 6000 }, DURATION)).toBe('Trecho do começo até 0:06 (6 s).');
    expect(describeLoop({ startMs: DURATION - 100, endMs: null }, DURATION)).toBe('O trecho precisa ter pelo menos 2 s.');
  });

  it('places the stretch over the bar in percent', () => {
    expect(barPlacement({ startMs: 4000, endMs: 12000 }, DURATION)).toEqual({ leftPct: 25, widthPct: 50 });
  });
});
