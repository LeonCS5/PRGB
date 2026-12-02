// Personal bests of the chord trainer's timed challenge, kept only in this browser (localStorage). Nothing leaves the
// device and none of it goes to the ranking. Storage can be blocked, full or tampered with: every read is validated
// field by field and nothing throws.

export const CHORD_RECORDS_KEY = 'prgb:chords:v1';
const DATA_VERSION = 1;

export const CHALLENGE_SECONDS = [30, 60, 90] as const;
export type ChallengeSeconds = (typeof CHALLENGE_SECONDS)[number];

export interface ChordBest {
  chords: number; // chords played right
  bestStreak: number; // most in a row without a skip
  avgChangeMs: number; // mean time from one chord to the next, 0 when there was only one
  at: number; // epoch ms
}

export type ChordRecords = Partial<Record<ChallengeSeconds, ChordBest>>;

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const defaultStorage = (): StorageLike | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

const MAX_COUNT = 10_000;
const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_COUNT;

const parseBest = (value: unknown): ChordBest | null => {
  if (typeof value !== 'object' || value === null) return null;
  const { chords, bestStreak, avgChangeMs, at } = value as Record<string, unknown>;
  if (!isCount(chords) || !isCount(bestStreak) || bestStreak > chords) return null;
  if (typeof avgChangeMs !== 'number' || !Number.isFinite(avgChangeMs) || avgChangeMs < 0 || avgChangeMs > 3_600_000) return null;
  if (typeof at !== 'number' || !Number.isFinite(at) || at < 0) return null;
  return { chords, bestStreak, avgChangeMs: Math.round(avgChangeMs), at };
};

export function loadChordRecords(storage: StorageLike | null = defaultStorage()): ChordRecords {
  try {
    const raw = storage?.getItem(CHORD_RECORDS_KEY);
    if (!raw) return {};
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null || (data as { version?: unknown }).version !== DATA_VERSION) return {};
    const best = (data as { best?: unknown }).best;
    if (typeof best !== 'object' || best === null) return {};
    const records: ChordRecords = {};
    for (const seconds of CHALLENGE_SECONDS) {
      const parsed = parseBest((best as Record<string, unknown>)[String(seconds)]);
      if (parsed) records[seconds] = parsed;
    }
    return records;
  } catch {
    return {};
  }
}

/** More chords wins; with the same count, the shorter mean change wins. */
export const isBetter = (candidate: ChordBest, current: ChordBest | undefined): boolean => {
  if (!current) return candidate.chords > 0;
  if (candidate.chords !== current.chords) return candidate.chords > current.chords;
  return candidate.chords > 1 && candidate.avgChangeMs > 0 && candidate.avgChangeMs < (current.avgChangeMs || Infinity);
};

/** Saves the run when it beats the best of that duration; returns whether it did (false also when storage fails). */
export function saveChordRun(seconds: ChallengeSeconds, run: Omit<ChordBest, 'at'>, now: number, storage: StorageLike | null = defaultStorage()): boolean {
  try {
    if (storage === null) return false;
    const records = loadChordRecords(storage);
    const candidate: ChordBest = { ...run, avgChangeMs: Math.round(run.avgChangeMs), at: now };
    if (!isBetter(candidate, records[seconds])) return false;
    records[seconds] = candidate;
    storage.setItem(CHORD_RECORDS_KEY, JSON.stringify({ version: DATA_VERSION, best: records }));
    return true;
  } catch {
    return false;
  }
}

export function exportChordRecords(storage: StorageLike | null = defaultStorage()): ChordRecords {
  return loadChordRecords(storage);
}

export function clearChordRecords(storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.removeItem(CHORD_RECORDS_KEY);
  } catch {
    // Without storage there is nothing to erase.
  }
}
