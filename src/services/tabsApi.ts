// The tab format of the game and its parser: the demo, the repertoire and the exercises are written as raw
// tabs and go through it. It lives in supabase/functions/_shared so the ranking Edge Function counts notes
// like the game does.

import {
  normalizeTab as normalizeRawTab,
  type NormalizedSongTab,
  type SongMeta
} from '../../supabase/functions/_shared/tabNormalizer.ts';

export {
  TabsFormatError,
  midiToFrequency,
  midiToNoteName,
  soundingMidi,
  type BeatMark,
  type ChordTarget,
  type NormalizedSongTab,
  type NoteEvent,
  type SongMeta
} from '../../supabase/functions/_shared/tabNormalizer.ts';

export interface TabTrack {
  instrumentId: number;
  instrument: string;
  name: string;
  tuning: number[]; // MIDI notes, e.g. [64, 59, 55, 50, 45, 40]
  difficulty?: number;
  hash: string;
  partId?: number;
}

export class TabsApi {
  /**
   * Convert the raw measure/beat hierarchy into a clean linear note timeline for the game
   */
  static normalizeTab(rawTab: unknown, songMeta: SongMeta, trackIndex: number): NormalizedSongTab {
    return normalizeRawTab(rawTab, songMeta, trackIndex);
  }
}
