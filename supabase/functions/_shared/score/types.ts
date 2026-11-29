// PrgbScore: the tab as it is WRITTEN (measures, beats, notes, with their exact time), before it is flattened into the
// game's note timeline. One parser (parseRawTab) reads the provider's raw JSON into it; one function
// (deriveNormalizedTab) turns it into what the game plays. Anything the game needs to know about a tab (and any new
// thing we start to read from the raw JSON) is added here first, so the app and the Edge Function read tabs one way.
// Types and one constant: no other runtime code.

/** Resolution of `ticks`: a whole note. Ticks are metadata; the milliseconds below are what the game uses. */
export const TICKS_PER_WHOLE = 1920;

export interface ScoreNote {
  /** Raw 0-based string: 0 = the highest string, matching tuning[0]. */
  stringIndex: number;
  fret: number;
  /** Tied to the previous note of the same string: it holds that note instead of being a new hit. */
  tie: boolean;
  hammerOnOrPullOff: boolean;
  slide?: string;
  vibrato: boolean;
  palmMute: boolean;
  dead: boolean;
  ghost: boolean;
  harmonic?: string;
  harmonicFret?: number;
  /** Highest bend target in semitones above the fretted note; undefined without a bend. */
  bendSemitones?: number;
}

export interface ScoreBeat {
  /** Written length as a fraction of a whole note, dots and tuplets already included by the source. */
  duration: [number, number];
  ticks: number;
  /** Where the beat starts (unrounded) and how long it lasts, at the tempo of its measure. */
  startMs: number;
  durationMs: number;
  startTick: number;
  /** The beat takes no time of its own and is drawn just before the next real beat. */
  grace: boolean;
  /** Start of a grace beat (unrounded): back from the next real beat by the length of the run. */
  placedMs: number;
  tapping: boolean;
  /** Empty for a rest. */
  notes: ScoreNote[];
}

export interface ScoreMeasure {
  index: number;
  bpm: number;
  signature: [number, number];
  startMs: number;
  startTick: number;
  beats: ScoreBeat[];
}

export interface ScoreBeatMark {
  timeMs: number;
  accent: boolean;
}

export interface PrgbScore {
  songId: number;
  title: string;
  artist: string;
  trackName: string;
  tuning: number[];
  stringCount: number;
  initialBpm: number;
  totalMs: number;
  totalTicks: number;
  measures: ScoreMeasure[];
  /** Metronome pulses, following the time signature and the tempo changes. */
  beatGrid: ScoreBeatMark[];
}

/** What `deriveNormalizedTab` can be asked for. Empty today: the options of the next phases (repeats, voices) go here. */
export type DeriveOptions = Record<string, never>;
