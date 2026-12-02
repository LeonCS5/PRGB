import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHORD_RECORDS_KEY, saveChordRun } from '../services/chordRecords';
import { buildLocalDataExport, clearLocalData } from './localData';

// The chord trainer's best marks are local data like the rest: they are exported and erased with it
const makeStorage = (): Storage => {
  const store = new Map<string, string>();
  return {
    get length() { return store.size; },
    key: (i: number) => [...store.keys()][i] ?? null,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
    removeItem: (key: string) => { store.delete(key); },
    clear: () => { store.clear(); }
  } as Storage;
};

let ls: Storage;

beforeEach(() => {
  ls = makeStorage();
  vi.stubGlobal('localStorage', ls);
  vi.stubGlobal('sessionStorage', makeStorage());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('chord trainer marks in the local data', () => {
  it('are in the export, and the description says so', () => {
    expect((JSON.parse(buildLocalDataExport()) as { chordTrainer: unknown }).chordTrainer).toEqual({});
    saveChordRun(60, { chords: 14, bestStreak: 9, avgChangeMs: 3900 }, 1234);
    const data = JSON.parse(buildLocalDataExport()) as { chordTrainer: Record<string, { chords: number }>; description: string };
    expect(data.chordTrainer['60'].chords).toBe(14);
    expect(data.description).toContain('Treino de acordes');
  });

  it('are erased with the rest', () => {
    saveChordRun(30, { chords: 5, bestStreak: 5, avgChangeMs: 2000 }, 1);
    expect(ls.getItem(CHORD_RECORDS_KEY)).not.toBeNull();
    clearLocalData();
    expect(ls.getItem(CHORD_RECORDS_KEY)).toBeNull();
  });
});
