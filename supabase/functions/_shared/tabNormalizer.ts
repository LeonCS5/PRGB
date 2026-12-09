// Tab normalizer, shared by the app (src/services/tabsApi.ts) and the Edge Functions so
// the server counts notes and song length exactly like the game. Pure TypeScript: no Deno or DOM APIs,
// relative imports only and with the .ts extension (the Edge Function bundler only ships supabase/functions).

import { deriveNormalizedTab } from './score/deriveTab.ts';
import { parseRawTab } from './score/parseRawTab.ts';

/** The provider answered, but not in the shape the app reads. Not a connectivity problem. */
export class TabsFormatError extends Error {
  constructor(what: string) {
    super(`Unexpected response format: ${what}`);
    this.name = 'TabsFormatError';
  }
}

/**
 * The meta `image` goes straight into the CDN path: only a plain token, never a path or a query. The source now
 * sends tokens made of dot-separated parts (`ta.tpdxgo.n0000000000.xxxx`), so a dot is allowed between parts, but
 * never leading, trailing or doubled: `.`, `..` and `a..b` stay out.
 */
export const isSafeImageSegment = (image: unknown): image is string =>
  typeof image === 'string' && /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(image);

export interface SongMeta {
  songId: number;
  revisionId: number;
  title: string;
  artist: string;
  image: string;
  tracks: {
    instrumentId: number;
    instrument: string;
    name: string;
    tuning: number[];
    difficulty?: number;
    partId: number;
  }[];
}

// What a strummed chord is judged by. The pitch detector hears one pitch at a time: on a chord it reports the
// root, usually an octave or two down, so the root is what can be checked, and A and Am read the same.
export interface ChordTarget {
  label: string; // shown over the chord, e.g. "Am7"
  rootClass: number; // pitch class, 0 = C
  toneClasses: number[]; // pitch classes of every note of the chord
}

export interface NoteEvent {
  id: string;
  timeMs: number;
  durationMs: number;
  string: number; // 1-indexed: 1 = high string (e.g. high E), 6 = low string (low E)
  fret: number;
  midiNote: number;
  freqHz: number;
  noteName: string;
  palmMute?: boolean;
  tie?: boolean;
  hammerOnOrPullOff?: boolean;
  slide?: string;
  vibrato?: boolean;
  dead?: boolean; // muted "x" note: percussive, no defined pitch
  ghost?: boolean; // played softly, usually not required
  tapping?: boolean;
  grace?: boolean; // ornamental, takes no time of its own
  harmonic?: string; // 'natural' | 'artificial' | 'pinch' | ...; midiNote is the sounding pitch when known
  bendSemitones?: number; // highest bend target above midiNote
  // Set only by the exercises bundled with the app, never by a downloaded tab
  chord?: ChordTarget; // lowest note of a strummed chord: the one note judged, for the whole chord
  chordMember?: boolean; // any other note of that chord: drawn, never judged
  acceptClasses?: number[]; // arpeggio note: with strings ringing together the detector reads the chord, not the note
}

export interface BeatMark {
  timeMs: number;
  accent: boolean; // first beat of the measure
}

export interface NormalizedSongTab {
  songId: number;
  title: string;
  artist: string;
  trackName: string;
  tuning: number[]; // e.g. [64, 59, 55, 50, 45, 40]
  stringCount: number;
  totalDurationMs: number;
  notes: NoteEvent[];
  beatGrid: BeatMark[]; // metronome beats, following time signature and tempo changes
  initialBpm: number;
  // Only on a study (src/services/studies.ts): where each of its blocks starts, shown on the lane and in the result.
  // The parser never writes it.
  sections?: TabSection[];
}

export interface TabSection {
  timeMs: number;
  label: string;
}

// Pitch helpers moved to score/pitch.ts (the score module uses them); the old import path keeps working
export { midiToFrequency, midiToNoteName, soundingMidi } from './score/pitch.ts';

/**
 * Map the body of the source's /api/meta/{songId} response. A track's partId (the CDN file name) is its
 * numeric partId or, when missing, its index in the list.
 * `any` on purpose: the JSON is reverse-engineered and untyped; fields are checked where they are read.
 */
export function normalizeSongMeta(data: any): SongMeta {
  if (!isSafeImageSegment(data.image)) throw new TabsFormatError('meta with unsafe image');
  return {
    songId: data.songId,
    revisionId: data.revisionId || data.latestRevisionId,
    title: data.title,
    artist: data.artist,
    image: data.image,
    tracks: data.tracks.map((t: any, idx: number) => ({
      instrumentId: t.instrumentId,
      instrument: t.instrument,
      name: t.name,
      tuning: t.tuning || [64, 59, 55, 50, 45, 40],
      difficulty: t.difficulty,
      partId: typeof t.partId === 'number' ? t.partId : idx
    }))
  };
}

/**
 * Convert the raw measure/beat hierarchy into a clean linear note timeline for the game: the raw JSON is read into a
 * PrgbScore (score/parseRawTab.ts) and the score is flattened into notes (score/deriveTab.ts).
 * `any` on purpose: the JSON is reverse-engineered and untyped; fields are checked where they are read.
 */
export function normalizeTab(rawTab: any, songMeta: SongMeta, trackIndex: number): NormalizedSongTab {
  return deriveNormalizedTab(parseRawTab(rawTab, songMeta, trackIndex));
}
