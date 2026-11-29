// Golden test of the tab parser (round 21, F0/F1). Every tab the app can build, plus hand-written raw fixtures, is
// parsed and fingerprinted; the fingerprints live in golden/tabs.golden.txt, which was generated from the parser
// BEFORE the PrgbScore module existed. Two checks keep the module honest:
//  - the snapshot: today's output hashes to what the old parser produced;
//  - the differential: the frozen old parser (golden/legacyNormalizer.ts) and the current one give strictly equal
//    results for every call, which also catches a key that exists with `undefined` (the hash drops those).
// Update the snapshot (`vitest -u`) only when a change in how tabs are read is intended.

import { describe, expect, it, vi } from 'vitest';
import { maxPossibleScore, countScorableNotes } from '../../supabase/functions/_shared/scoreLimits';
import { normalizeSongMeta, type NormalizedSongTab } from '../../supabase/functions/_shared/tabNormalizer';
import { SONG_CATALOG } from '../content/songs';
import { getDemoSong } from './demoSong';
import { EXERCISE_CATEGORIES, buildExerciseTab } from './exercises';
import { fingerprint, hash53 } from './golden/hash';
import { legacyNormalizeTab } from './golden/legacyNormalizer';
import { META_CASES, RAW_CASES } from './golden/rawCases';
import { KEYS } from './musicTheory';
import { loadSong } from './songs';
import { TabsApi } from './tabsApi';

vi.setConfig({ testTimeout: 120000 });

const SNAPSHOT = './golden/tabs.golden.txt';

type Outcome = { ok: NormalizedSongTab } | { threw: string };

const attempt = (run: () => NormalizedSongTab): Outcome => {
  try {
    return { ok: run() };
  } catch (error) {
    return { threw: `${(error as Error).name}: ${(error as Error).message}` };
  }
};

const describeTab = (tab: NormalizedSongTab): string =>
  `notes=${tab.notes.length} dur=${tab.totalDurationMs} grid=${tab.beatGrid.length} hash=${fingerprint(tab)}`;

const describeOutcome = (outcome: Outcome): string => ('ok' in outcome ? describeTab(outcome.ok) : `threw=${outcome.threw}`);

// Every call to the parser made while building the corpus is replayed against the frozen old parser. The spy is
// installed inside the test because the Vitest config resets mocks between tests.
const mismatches: string[] = [];
let compared = 0;
const replayAgainstFrozen = () => {
  const original = TabsApi.normalizeTab.bind(TabsApi);
  return vi.spyOn(TabsApi, 'normalizeTab').mockImplementation((raw, meta, trackIndex) => {
    const current = attempt(() => original(raw, meta, trackIndex));
    const frozen = attempt(() => legacyNormalizeTab(raw, meta, trackIndex));
    compared += 1;
    try {
      expect(current).toStrictEqual(frozen);
    } catch {
      mismatches.push(`${meta.title} (${meta.songId})`);
    }
    if ('threw' in current) throw new Error(current.threw);
    return current.ok;
  });
};

const exerciseLines = (): string[] => {
  const lines: string[] = [];
  let variants = 0;
  let notes = 0;
  const all: string[] = [];
  for (const category of EXERCISE_CATEGORIES) {
    const patterns = category.patterns.length > 0 ? category.patterns : [undefined];
    for (const group of category.groups) {
      for (const item of group.exercises) {
        const keys = item.keyed ? KEYS.map((_, key) => key) : [0];
        const hashes: string[] = [];
        for (const key of keys) {
          for (const pattern of patterns) {
            const tab = buildExerciseTab(item, key, pattern);
            variants += 1;
            notes += tab.notes.length;
            hashes.push(fingerprint(tab));
          }
        }
        const joined = hashes.join(',');
        all.push(joined);
        lines.push(`exercise ${item.code} variants=${hashes.length} hash=${hash53(joined)}`);
      }
    }
  }
  lines.push(`exercises total variants=${variants} notes=${notes} hash=${hash53(all.join('|'))}`);
  return lines;
};

const songLines = async (): Promise<string[]> => {
  const lines: string[] = [];
  for (const entry of SONG_CATALOG) {
    const song = await loadSong(entry.info.code);
    if (!song) throw new Error(`song ${entry.info.code} did not load`);
    for (const part of entry.info.parts) {
      const tab = song.buildTab(part.code);
      lines.push(`song ${entry.info.code}/${part.code} id=${tab.songId} ${describeTab(tab)} scorable=${countScorableNotes(tab.notes)}`);
    }
  }
  return lines;
};

const rawLines = (): string[] => [
  ...RAW_CASES.map(({ name, raw, meta, trackIndex }) => `raw ${name} ${describeOutcome(attempt(() => TabsApi.normalizeTab(raw, meta, trackIndex)))}`),
  ...META_CASES.map(({ name, data }) => {
    try {
      return `meta ${name} ${fingerprint(normalizeSongMeta(data))}`;
    } catch (error) {
      return `meta ${name} threw=${(error as Error).name}: ${(error as Error).message}`;
    }
  })
];

describe('the tab parser, frozen', () => {
  it('keeps every tab the app can build exactly as it was, and as the old parser reads it', async () => {
    const spy = replayAgainstFrozen();
    const demo = getDemoSong();
    const lines = [
      `demo ${describeTab(demo)}`,
      ...rawLines(),
      ...(await songLines()),
      ...exerciseLines()
    ];
    await expect(`${lines.join('\n')}\n`).toMatchFileSnapshot(SNAPSHOT);
    expect(spy).toHaveBeenCalled();
    expect(compared).toBeGreaterThan(3350);
    expect(mismatches).toEqual([]);
  });

  it('locks the two tabs the server knows (the ranking compares against them)', async () => {
    const demo = getDemoSong();
    expect(demo.notes.length).toBe(41);
    expect(demo.totalDurationMs).toBe(18667);
    expect(maxPossibleScore(countScorableNotes(demo.notes))).toBe(20100);

    const ode = await loadSong(1);
    const tab = ode?.buildTab(0);
    expect(tab?.songId).toBe(-200010);
    expect(tab?.notes.length).toBe(62);
    expect(tab?.totalDurationMs).toBe(53333);
    expect(maxPossibleScore(countScorableNotes(tab?.notes ?? []))).toBe(32700);
  });
});
