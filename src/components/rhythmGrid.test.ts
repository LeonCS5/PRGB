import { describe, expect, it } from 'vitest';
import { EXERCISE_CATEGORIES, buildExerciseTab } from '../services/exercises';
import type { BeatMark, NoteEvent } from '../services/tabsApi';
import { SEGMENT_GAP_MAX_SHARE, beatNumbers, rhythmSegments, rulerPlace, segmentEnd, subdivisionTicks } from './rhythmGrid';

// A 4/4 grid at `bpm`, `bars` long
const grid = (bpm: number, bars = 1): BeatMark[] => {
  const beatMs = 60000 / bpm;
  return Array.from({ length: bars * 4 }, (_, index) => ({ timeMs: index * beatMs, accent: index % 4 === 0 }));
};

// How many ticks each beat got (the division minus one), beat by beat
const perBeat = (beats: BeatMark[], ticks: ReturnType<typeof subdivisionTicks>): number[] =>
  beats.map((beat, index) => ticks.filter((tick) => tick.timeMs > beat.timeMs && tick.timeMs < (beats[index + 1]?.timeMs ?? Infinity)).length);

const ritmo = EXERCISE_CATEGORIES.find((category) => category.id === 'ritmo');
const rhythmTab = (title: string) => {
  const item = ritmo?.groups.flatMap((group) => group.exercises).find((each) => each.title.startsWith(title));
  if (!item) throw new Error(`exercício ${title} não encontrado`);
  return buildExerciseTab(item, 9);
};
const attacksOf = (tab: ReturnType<typeof rhythmTab>): number[] =>
  tab.notes.filter((note) => !note.grace && !note.chordMember).map((note) => note.timeMs);

describe('subdivisionTicks', () => {
  it('draws nothing between the beats when every note is on a beat', () => {
    expect(subdivisionTicks(grid(80), [0, 750, 1500, 2250], 3000)).toEqual([]);
  });

  it('halves the beat for notes on the "e", and marks the middle as the half', () => {
    const ticks = subdivisionTicks(grid(80), [375, 1125, 1875, 2625], 3000);
    expect(ticks.map((tick) => tick.timeMs)).toEqual([375, 1125, 1875, 2625]);
    expect(ticks.every((tick) => tick.half)).toBe(true);
  });

  it('uses quarters of the beat for a gallop (one eighth, two sixteenths)', () => {
    const beats = grid(80);
    expect(perBeat(beats, subdivisionTicks(beats, [0, 375, 563, 750, 1125, 1313], 3000))).toEqual([3, 3, 3, 3]);
  });

  it('uses thirds for a shuffle (long, short), never halves', () => {
    const beats = grid(80);
    const ticks = subdivisionTicks(beats, [0, 500, 750, 1250, 1500, 2000, 2250, 2750], 3000);
    expect(perBeat(beats, ticks)).toEqual([2, 2, 2, 2]);
    expect(ticks.some((tick) => tick.half)).toBe(false);
  });

  it('chooses per bar: a bar of triplets next to a bar of eighths', () => {
    const beats = grid(60, 2);
    const attacks = [0, 333, 667, 1000, 4000, 4500, 5000];
    expect(perBeat(beats, subdivisionTicks(beats, attacks, 8000))).toEqual([2, 2, 2, 2, 1, 1, 1, 1]);
  });

  it('draws no grid where the notes follow none (a free rhythm)', () => {
    expect(subdivisionTicks(grid(60), [0, 137, 411, 1290], 4000)).toEqual([]);
  });

  it('closes the last beat with the length of the one before it', () => {
    const ticks = subdivisionTicks(grid(80), [2625], 3000);
    expect(ticks.map((tick) => tick.timeMs)).toContain(2625);
  });

  it('follows the rhythm exercises as their descriptions count them', () => {
    const expected: Record<string, number> = {
      'Uma batida por tempo': 0,
      'Duas batidas por tempo': 1,
      Contratempo: 1,
      'Síncope': 1,
      'Funk em semicolcheias': 3,
      Shuffle: 2,
      'Três notas por tempo': 2,
      Galope: 3,
      'Quatro batidas por tempo': 3
    };
    for (const [title, ticksPerBeat] of Object.entries(expected)) {
      const tab = rhythmTab(title);
      const ticks = subdivisionTicks(tab.beatGrid, attacksOf(tab), tab.totalDurationMs);
      expect(perBeat(tab.beatGrid, ticks).every((count) => count === ticksPerBeat), title).toBe(true);
    }
  });
});

describe('rhythmSegments', () => {
  const note = (timeMs: number, durationMs: number, extra: Partial<NoteEvent> = {}): NoteEvent => ({
    id: `n${timeMs}-${extra.string ?? 1}`, timeMs, durationMs, string: 1, fret: 0, midiNote: 64, freqHz: 329.6, noteName: 'E4', ...extra
  });

  it('makes a strum one segment, as long as its longest note', () => {
    expect(rhythmSegments([note(0, 300, { string: 1 }), note(10, 375, { string: 2 }), note(375, 375)])).toEqual([
      { startMs: 0, endMs: 375 },
      { startMs: 375, endMs: 750 }
    ]);
  });

  it('leaves a rest as an empty space', () => {
    expect(rhythmSegments([note(0, 750), note(1500, 750)])).toEqual([{ startMs: 0, endMs: 750 }, { startMs: 1500, endMs: 2250 }]);
  });

  it('never runs past the next attack (a note left ringing)', () => {
    expect(rhythmSegments([note(0, 2000), note(500, 500)])[0].endMs).toBe(500);
  });

  it('gives a grace note no segment of its own', () => {
    expect(rhythmSegments([note(-60, 60, { grace: true }), note(0, 500)])).toEqual([{ startMs: 0, endMs: 500 }]);
  });

  it('shows the shuffle as long, short and the gallop as long, short, short', () => {
    const lengths = (title: string) => rhythmSegments(rhythmTab(title).notes).slice(0, 3).map((segment) => segment.endMs - segment.startMs);
    expect(lengths('Shuffle')).toEqual([500, 250, 500]);
    expect(lengths('Galope')).toEqual([375, 188, 187]); // ms rounded by the parser
  });
});

describe('segmentEnd', () => {
  it('keeps the proportion of the written values: a quarter is about twice an eighth', () => {
    const quarter = segmentEnd(0, 94, 42);
    const eighth = segmentEnd(0, 47, 42);
    expect(quarter / eighth).toBeGreaterThan(1.8);
    expect(quarter / eighth).toBeLessThan(2.3);
  });

  it('leaves a gap so two notes in a row read as two', () => {
    expect(segmentEnd(0, 100, 40)).toBeLessThan(100);
  });

  it('never lets the gap eat a short note', () => {
    expect(segmentEnd(0, 10, 60)).toBeCloseTo(10 * (1 - SEGMENT_GAP_MAX_SHARE));
  });

  it('has no length for a note without duration', () => {
    expect(segmentEnd(50, 50, 40)).toBe(50);
    expect(segmentEnd(50, 40, 40)).toBe(50);
  });
});

describe('rulerPlace', () => {
  it('sits below the notes of the lowest string and inside the lane', () => {
    for (const [lowestY, noteHeight, bottom] of [[361, 42, 430], [244, 28, 290], [122, 18, 145]]) {
      const place = rulerPlace(lowestY, noteHeight, bottom, 1);
      expect(place.y - place.thickness / 2).toBeGreaterThan(lowestY + noteHeight / 2);
      expect((place.labelY ?? place.y) + (place.labelY === null ? place.thickness / 2 : place.labelPx / 2)).toBeLessThan(bottom + 0.01);
    }
  });

  it('drops the beat numbers when the lane is too short for them', () => {
    expect(rulerPlace(361, 42, 430, 1).labelY).not.toBe(null);
    expect(rulerPlace(122, 18, 136, 1).labelY).toBe(null);
  });
});

describe('beatNumbers', () => {
  it('counts the beats inside each bar', () => {
    expect(beatNumbers([
      { timeMs: 0, accent: true }, { timeMs: 500, accent: false }, { timeMs: 1000, accent: false },
      { timeMs: 1500, accent: true }, { timeMs: 2000, accent: false }
    ])).toEqual(['1', '2', '3', '1', '2']);
  });
});
