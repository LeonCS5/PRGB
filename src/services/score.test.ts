import { describe, expect, it } from 'vitest';
import { deriveNormalizedTab } from '../../supabase/functions/_shared/score/deriveTab';
import { parseRawTab } from '../../supabase/functions/_shared/score/parseRawTab';
import { READ_KEYS, formatKeyReport, inspectRawTabKeys } from '../../supabase/functions/_shared/score/readKeys';
import { TICKS_PER_WHOLE } from '../../supabase/functions/_shared/score/types';
import { normalizeTab } from '../../supabase/functions/_shared/tabNormalizer';
import { rawDemo } from './demoSong';
import { goldenMeta, RAW_CASES } from './golden/rawCases';

// Wraps a raw tab so every property the parser reads is recorded by place in the tree (the keys of READ_KEYS)
function recording(raw: unknown): { proxy: unknown; reads: Map<string, Set<string>> } {
  const reads = new Map<string, Set<string>>();
  const wrap = (value: unknown, path: string): unknown => {
    if (value === null || typeof value !== 'object') return value;
    const isList = Array.isArray(value);
    return new Proxy(value as object, {
      get(target, key, receiver) {
        const child = Reflect.get(target, key, receiver);
        if (typeof key === 'symbol') return child;
        if (isList) return /^\d+$/.test(key) ? wrap(child, `${path}[]`) : child;
        if (!reads.has(path)) reads.set(path, new Set());
        reads.get(path)!.add(key);
        return wrap(child, path === '' ? key : `${path}.${key}`);
      }
    });
  };
  return { proxy: wrap(raw, ''), reads };
}

describe('READ_KEYS', () => {
  it('lists every raw key the parser reads, on every fixture', () => {
    const unlisted: string[] = [];
    for (const { name, raw, meta, trackIndex } of [...RAW_CASES, { name: 'demo', raw: rawDemo, meta: goldenMeta(), trackIndex: 0 }]) {
      const { proxy, reads } = recording(raw);
      try {
        parseRawTab(proxy, meta, trackIndex);
      } catch {
        // some fixtures are broken on purpose; what was read before the failure still counts
      }
      for (const [path, keys] of reads) {
        for (const key of keys) if (!(READ_KEYS[path] ?? []).includes(key)) unlisted.push(`${name}: ${path || '(root)'}.${key}`);
      }
    }
    expect(unlisted).toEqual([]);
  });

  it('has no key the parser never reads on the fixtures (keeps the list honest)', () => {
    const seen = new Map<string, Set<string>>();
    for (const { raw, meta, trackIndex } of [...RAW_CASES, { raw: rawDemo, meta: goldenMeta(), trackIndex: 0 }]) {
      const { proxy, reads } = recording(raw);
      try {
        parseRawTab(proxy, meta, trackIndex);
      } catch {
        // see above
      }
      for (const [path, keys] of reads) keys.forEach((key) => seen.set(path, (seen.get(path) ?? new Set()).add(key)));
    }
    const never: string[] = [];
    for (const [path, keys] of Object.entries(READ_KEYS)) for (const key of keys) if (!seen.get(path)?.has(key)) never.push(`${path}.${key}`);
    expect(never).toEqual([]);
  });
});

describe('inspectRawTabKeys', () => {
  const raw = {
    tuning: [64, 59, 55, 50, 45, 40],
    title: 'A Secret Title',
    lyrics: ['la la la'],
    automations: { tempo: [{ measure: 0, bpm: 90, label: 'Secret label' }] },
    measures: [{ repeatOpen: true, voices: [{ beats: [{ duration: [1, 4], chord: 'Am', notes: [{ string: 0, fret: 3, text: 'Secret note', bend: { tone: 100, points: [1] } }] }] }] }]
  };

  it('flags the keys the parser ignores and marks the ones it reads', () => {
    const reports = inspectRawTabKeys(raw);
    const unread = reports.filter((r) => !r.read).map((r) => `${r.path}.${r.key}`);
    expect(unread).toEqual(expect.arrayContaining(['.title', '.lyrics', 'measures[].repeatOpen', 'measures[].voices[].beats[].chord', 'measures[].voices[].beats[].notes[].text', 'measures[].voices[].beats[].notes[].bend.points']));
    expect(reports.find((r) => r.path === 'measures[].voices[].beats[].notes[]' && r.key === 'fret')).toMatchObject({ read: true, count: 1, types: ['number'] });
    expect(reports[0].read).toBe(false);
  });

  it('never copies a value into the report', () => {
    const text = formatKeyReport(inspectRawTabKeys(raw));
    expect(text).not.toMatch(/Secret|la la la|Am\b/);
    expect(text).toContain('UNREAD');
  });

  it('copes with anything the provider sends', () => {
    expect(inspectRawTabKeys(null)).toEqual([]);
    expect(inspectRawTabKeys('text')).toEqual([]);
    expect(() => inspectRawTabKeys({ measures: [null, 3, [[]], { voices: 'x' }] })).not.toThrow();
  });
});

describe('PrgbScore', () => {
  it('is what normalizeTab flattens: deriving from the score gives the same tab', () => {
    for (const { raw, meta, trackIndex } of RAW_CASES) {
      expect(deriveNormalizedTab(parseRawTab(raw, meta, trackIndex))).toStrictEqual(normalizeTab(raw, meta, trackIndex));
    }
  });

  it('keeps the written structure with exact time and ticks as metadata', () => {
    const score = parseRawTab(rawDemo, goldenMeta(), 0);
    expect(score.measures).toHaveLength(rawDemo.measures.length);
    expect(score.measures[0].signature).toEqual([4, 4]);
    expect(score.measures[0].beats[0]).toMatchObject({ duration: [1, 4], ticks: TICKS_PER_WHOLE / 4, startTick: 0, grace: false });
    expect(score.measures[0].beats[1].startTick).toBe(TICKS_PER_WHOLE / 4);
    // 7 bars of 4/4 in the demo: 7 whole notes
    expect(score.totalTicks).toBe(7 * TICKS_PER_WHOLE);
    expect(Math.round(score.totalMs)).toBe(18667);
    expect(score.initialBpm).toBe(90);
  });

  it('keeps ties as written (the hold is resolved when the tab is derived)', () => {
    const score = parseRawTab(rawDemo, goldenMeta(), 0);
    const written = score.measures.flatMap((m) => m.beats.flatMap((b) => b.notes));
    expect(written.some((n) => n.tie)).toBe(true);
    const tab = deriveNormalizedTab(score);
    expect(tab.notes.length).toBe(written.length - written.filter((n) => n.tie).length);
  });
});
