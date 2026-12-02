import { describe, expect, it } from 'vitest';
import { CHORD_RECORDS_KEY, clearChordRecords, exportChordRecords, isBetter, loadChordRecords, saveChordRun } from './chordRecords';

const memory = (initial: Record<string, string> = {}) => {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
    removeItem: (key: string) => { data.delete(key); },
    data
  };
};

describe('chord records', () => {
  it('starts empty and saves the first run of a duration', () => {
    const storage = memory();
    expect(loadChordRecords(storage)).toEqual({});
    expect(saveChordRun(60, { chords: 12, bestStreak: 7, avgChangeMs: 4800 }, 1000, storage)).toBe(true);
    expect(loadChordRecords(storage)[60]).toEqual({ chords: 12, bestStreak: 7, avgChangeMs: 4800, at: 1000 });
    expect(loadChordRecords(storage)[30]).toBeUndefined();
  });

  it('keeps one best per duration and only replaces it with a better one', () => {
    const storage = memory();
    saveChordRun(30, { chords: 10, bestStreak: 5, avgChangeMs: 3000 }, 1, storage);
    expect(saveChordRun(30, { chords: 9, bestStreak: 9, avgChangeMs: 1000 }, 2, storage)).toBe(false);
    expect(saveChordRun(30, { chords: 11, bestStreak: 2, avgChangeMs: 2700 }, 3, storage)).toBe(true);
    expect(saveChordRun(90, { chords: 3, bestStreak: 3, avgChangeMs: 9000 }, 4, storage)).toBe(true);
    const records = loadChordRecords(storage);
    expect(records[30]?.chords).toBe(11);
    expect(records[90]?.chords).toBe(3);
  });

  it('breaks a tie by the shorter mean change, and never saves a run with no chord', () => {
    expect(isBetter({ chords: 8, bestStreak: 8, avgChangeMs: 3000, at: 2 }, { chords: 8, bestStreak: 8, avgChangeMs: 3500, at: 1 })).toBe(true);
    expect(isBetter({ chords: 8, bestStreak: 8, avgChangeMs: 3500, at: 2 }, { chords: 8, bestStreak: 8, avgChangeMs: 3000, at: 1 })).toBe(false);
    expect(isBetter({ chords: 0, bestStreak: 0, avgChangeMs: 0, at: 1 }, undefined)).toBe(false);
  });

  it('ignores tampered or foreign data without throwing', () => {
    for (const raw of ['not json', '[]', '{"version":2,"best":{}}', '{"version":1,"best":{"30":{"chords":-1,"bestStreak":0,"avgChangeMs":0,"at":0}}}',
      '{"version":1,"best":{"30":{"chords":3,"bestStreak":9,"avgChangeMs":0,"at":0}}}', '{"version":1,"best":{"45":{"chords":3,"bestStreak":1,"avgChangeMs":0,"at":0}}}']) {
      expect(loadChordRecords(memory({ [CHORD_RECORDS_KEY]: raw }))).toEqual({});
    }
  });

  it('survives storage that throws or does not exist', () => {
    const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); }, removeItem: () => { throw new Error('blocked'); } };
    expect(loadChordRecords(broken)).toEqual({});
    expect(saveChordRun(30, { chords: 1, bestStreak: 1, avgChangeMs: 0 }, 1, broken)).toBe(false);
    expect(saveChordRun(30, { chords: 1, bestStreak: 1, avgChangeMs: 0 }, 1, null)).toBe(false);
    expect(() => clearChordRecords(broken)).not.toThrow();
    expect(exportChordRecords(null)).toEqual({});
  });

  it('is erased by clear', () => {
    const storage = memory();
    saveChordRun(30, { chords: 4, bestStreak: 4, avgChangeMs: 2000 }, 1, storage);
    clearChordRecords(storage);
    expect(storage.data.has(CHORD_RECORDS_KEY)).toBe(false);
    expect(loadChordRecords(storage)).toEqual({});
  });
});
