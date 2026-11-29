// Raw tab fixtures for the golden test of the tab parser. They are written by hand and cover every key and every
// odd corner the parser reads, so a change in how any of them is read shows up in the snapshot.

import type { SongMeta } from '../../../supabase/functions/_shared/tabNormalizer.ts';

const STANDARD = [64, 59, 55, 50, 45, 40];

export const goldenMeta = (overrides: Partial<SongMeta['tracks'][number]> = {}): SongMeta => ({
  songId: 123,
  revisionId: 7,
  title: 'Fixture',
  artist: 'Nobody',
  image: 'abc_1-2',
  tracks: [{ instrumentId: 30, instrument: 'Guitar', name: 'Lead', tuning: STANDARD, partId: 0, ...overrides }]
});

const q = (notes: unknown[], extra: Record<string, unknown> = {}) => ({ duration: [1, 4], notes, ...extra });
const e = (notes: unknown[], extra: Record<string, unknown> = {}) => ({ duration: [1, 8], notes, ...extra });
const bar = (beats: unknown[], signature?: [number, number]) => ({ ...(signature ? { signature } : {}), voices: [{ beats }] });

export interface RawCase {
  name: string;
  raw: unknown;
  meta: SongMeta;
  trackIndex: number;
}

export const RAW_CASES: RawCase[] = [
  {
    name: 'plain-4-4',
    raw: {
      tuning: STANDARD,
      automations: { tempo: [{ measure: 0, bpm: 100 }] },
      measures: [bar([q([{ string: 0, fret: 3 }]), q([{ string: 1, fret: 0 }]), q([{ string: 5, fret: 0 }]), q([], { rest: true })], [4, 4])]
    },
    meta: goldenMeta(),
    trackIndex: 0
  },
  {
    name: 'tempo-change-and-signature-change',
    raw: {
      tuning: STANDARD,
      automations: { tempo: [{ measure: 0, bpm: 90 }, { measure: 2, bpm: 140 }, { measure: 3, bpm: 61.5 }] },
      measures: [
        bar([q([{ string: 2, fret: 2 }]), q([{ string: 2, fret: 4 }]), q([{ string: 2, fret: 5 }]), q([{ string: 2, fret: 7 }])], [4, 4]),
        bar([{ duration: [3, 8], notes: [{ string: 3, fret: 0 }] }, { duration: [3, 8], notes: [{ string: 3, fret: 2 }] }], [6, 8]),
        bar([q([{ string: 4, fret: 3 }]), q([{ string: 4, fret: 5 }]), q([{ string: 4, fret: 7 }])], [3, 4]),
        bar([{ duration: [1, 3], notes: [{ string: 1, fret: 5 }] }, { duration: [1, 3], notes: [{ string: 1, fret: 7 }] }, { duration: [1, 3], notes: [{ string: 1, fret: 8 }] }], [4, 4])
      ]
    },
    meta: goldenMeta(),
    trackIndex: 0
  },
  {
    name: 'pickup-bar-and-no-tempo',
    raw: {
      tuning: STANDARD,
      measures: [bar([q([{ string: 0, fret: 0 }])], [4, 4]), bar([q([{ string: 0, fret: 1 }]), q([{ string: 0, fret: 3 }]), q([{ string: 0, fret: 5 }]), q([{ string: 0, fret: 7 }])])]
    },
    meta: goldenMeta(),
    trackIndex: 0
  },
  {
    name: 'ties-bends-vibrato',
    raw: {
      tuning: STANDARD,
      automations: { tempo: [{ measure: 0, bpm: 80 }] },
      measures: [
        bar([
          q([{ string: 1, fret: 8, bend: { tone: 100 } }]),
          q([{ string: 1, fret: 8, tie: true, bend: { tone: 150 }, leftHandVibrato: true }]),
          q([{ string: 1, fret: 8, tie: true }], { vibrato: true }),
          q([{ string: 2, fret: 7, tie: true }]),
          q([{ string: 1, fret: 5, bend: { tone: 0 } }])
        ], [5, 4])
      ]
    },
    meta: goldenMeta(),
    trackIndex: 0
  },
  {
    name: 'grace-notes-and-techniques',
    raw: {
      tuning: STANDARD,
      automations: { tempo: [{ measure: 0, bpm: 120 }] },
      measures: [
        bar([
          q([{ string: 0, fret: 5 }]),
          { duration: [1, 16], graceNote: true, notes: [{ string: 0, fret: 3 }] },
          { duration: [1, 16], graceNote: true, notes: [{ string: 0, fret: 4 }] },
          q([{ string: 0, fret: 5, hp: true }]),
          q([{ string: 0, fret: 7, slide: 'shift' }], { palmMute: true }),
          q([{ string: 0, fret: 0, dead: true }, { string: 1, fret: 0, ghost: true }], { tapping: true })
        ], [4, 4]),
        bar([
          { duration: [1, 16], graceNote: true, notes: [{ string: 2, fret: 2 }] },
          q([{ string: 2, fret: 4, palmMute: true }]),
          q([{ string: 3, fret: 2 }, { string: 4, fret: 2 }, { string: 5, fret: 0 }]),
          { duration: [1, 2], notes: [{ string: 0, fret: 1 }], rest: true }
        ])
      ]
    },
    meta: goldenMeta(),
    trackIndex: 0
  },
  {
    name: 'harmonics',
    raw: {
      tuning: STANDARD,
      automations: { tempo: [{ measure: 0, bpm: 70 }] },
      measures: [
        bar([
          q([{ string: 5, fret: 12, harmonic: 'natural' }]),
          q([{ string: 5, fret: 7, harmonic: 'natural' }]),
          q([{ string: 5, fret: 5, harmonic: 'natural' }]),
          q([{ string: 5, fret: 6, harmonic: 'natural' }]),
          q([{ string: 4, fret: 5, harmonic: 'artificial', harmonicFret: 12 }]),
          q([{ string: 4, fret: 5, harmonic: 'pinch', harmonicFret: 7 }]),
          q([{ string: 4, fret: 5, harmonic: 'pinch', harmonicFret: 99 }]),
          q([{ string: 4, fret: 5, harmonic: 'tap' }])
        ], [8, 4])
      ]
    },
    meta: goldenMeta(),
    trackIndex: 0
  },
  {
    name: 'odd-tunings-and-strings',
    raw: {
      tuning: [64, 59, 55, 50, 45, 38, 33],
      automations: { tempo: [{ measure: 0, bpm: 110 }] },
      measures: [bar([q([{ string: 6, fret: 0 }]), q([{ string: 7, fret: 3 }]), q([{ string: -1, fret: 2 }]), q([{ fret: 4 }]), q([{ string: 0 }]), q([{ string: 1, fret: 'x' }])], [6, 4])]
    },
    meta: goldenMeta({ tuning: [64, 59, 55, 50, 45, 38, 33] }),
    trackIndex: 0
  },
  {
    name: 'tuning-from-track-and-track-fallback',
    raw: {
      automations: { tempo: [{ measure: 0, bpm: 95 }] },
      measures: [bar([q([{ string: 0, fret: 2 }]), q([{ string: 5, fret: 2 }])], [2, 4])]
    },
    meta: goldenMeta({ tuning: [62, 57, 53, 48, 43, 38], name: '', instrument: 'Drop' }),
    trackIndex: 9
  },
  {
    name: 'no-tuning-anywhere-and-track-without-name',
    raw: {
      automations: { tempo: [{ measure: 0, bpm: 95 }] },
      measures: [bar([q([{ string: 0, fret: 2 }])], [1, 4])]
    },
    meta: goldenMeta({ tuning: undefined as unknown as number[], name: '', instrument: '' }),
    trackIndex: 0
  },
  {
    name: 'empty-and-sparse-structures',
    raw: {
      tuning: STANDARD,
      automations: { tempo: 'nope' },
      measures: [{ voices: [] }, {}, { voices: [{ beats: [] }] }, { voices: [{}] }, { signature: [0, 4], voices: [{ beats: [q([{ string: 0, fret: 1 }]), { notes: [{ string: 1, fret: 1 }] }] }] }, { signature: 'x', voices: [{ beats: [{ duration: [1, 4], notes: 'nope' }, q([{ rest: true }])] }] }]
    },
    meta: goldenMeta(),
    trackIndex: 0
  },
  {
    name: 'second-voice-is-ignored',
    raw: {
      tuning: STANDARD,
      automations: { tempo: [{ measure: 0, bpm: 100 }] },
      measures: [{ signature: [4, 4], voices: [{ beats: [q([{ string: 0, fret: 1 }])] }, { beats: [q([{ string: 5, fret: 0 }]), q([{ string: 5, fret: 2 }])] }] }]
    },
    meta: goldenMeta(),
    trackIndex: 0
  },
  {
    name: 'eighth-run-with-dotted-and-triplets',
    raw: {
      tuning: STANDARD,
      automations: { tempo: [{ measure: 0, bpm: 133.3 }] },
      measures: [
        bar([{ duration: [3, 16], notes: [{ string: 2, fret: 5 }] }, { duration: [1, 16], notes: [{ string: 2, fret: 7 }] }, e([{ string: 2, fret: 9 }]), e([{ string: 2, fret: 10 }]), { duration: [1, 12], notes: [{ string: 1, fret: 3 }] }, { duration: [1, 12], notes: [{ string: 1, fret: 5 }] }, { duration: [1, 12], notes: [{ string: 1, fret: 6 }] }, { duration: [1, 4], notes: [{ string: 0, fret: 0 }] }], [4, 4])
      ]
    },
    meta: goldenMeta(),
    trackIndex: 0
  }
];

/** Meta bodies the provider can answer with, for `normalizeSongMeta`. */
export const META_CASES: { name: string; data: unknown }[] = [
  { name: 'complete', data: { songId: 5, revisionId: 9, title: 'T', artist: 'A', image: 'img-1_x', tracks: [{ instrumentId: 1, instrument: 'Guitar', name: 'Lead', tuning: [64, 59, 55, 50, 45, 40], difficulty: 3, partId: 4 }] } },
  { name: 'latest-revision-and-defaults', data: { songId: 5, latestRevisionId: 11, title: 'T', artist: 'A', image: 'i', tracks: [{ instrumentId: 1, instrument: 'Bass', name: 'B' }, { instrumentId: 2, instrument: 'Drums', name: 'D', partId: 'x' }] } },
  { name: 'unsafe-image', data: { songId: 5, image: '../x', tracks: [] } },
  { name: 'no-tracks', data: { songId: 5, image: 'ok' } }
];
