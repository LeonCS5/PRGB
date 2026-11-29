// PrgbScore -> the linear note timeline the game plays (NormalizedSongTab). Ties are resolved here (a tied note holds
// the previous note of its string), grace notes are placed before their beat, ids are numbered in written order and
// the result is sorted by time. Same arithmetic and rounding as the parser it replaced.
// Pure TypeScript, relative imports only, with the .ts extension.

import type { BeatMark, NormalizedSongTab, NoteEvent } from '../tabNormalizer.ts';
import { midiToFrequency, midiToNoteName, soundingMidi } from './pitch.ts';
import type { DeriveOptions, PrgbScore } from './types.ts';

export function deriveNormalizedTab(score: PrgbScore, _options: DeriveOptions = {}): NormalizedSongTab {
  const notes: NoteEvent[] = [];
  let noteIdCounter = 0;
  // Last emitted note per string, so tied notes extend it instead of becoming a new hit
  const lastNoteByString = new Map<number, NoteEvent>();
  const tuning = score.tuning;

  for (const measure of score.measures) {
    for (const beat of measure.beats) {
      for (const note of beat.notes) {
        const stringNum = note.stringIndex + 1;

        const previous = lastNoteByString.get(stringNum);
        if (note.tie && previous && !beat.grace) {
          // Techniques written on the tied part (e.g. bend after sustain) still apply to the held note
          previous.durationMs = Math.round(beat.startMs + beat.durationMs - previous.timeMs);
          if (note.bendSemitones !== undefined) {
            previous.bendSemitones = Math.max(previous.bendSemitones ?? 0, note.bendSemitones);
          }
          if (note.vibrato) previous.vibrato = true;
          continue;
        }

        const openMidi = tuning[note.stringIndex] ?? (64 - note.stringIndex * 5);
        const midiNote = soundingMidi(openMidi, note.fret, note.harmonic, note.harmonicFret);

        const event: NoteEvent = {
          id: `note-${++noteIdCounter}`,
          timeMs: Math.round(beat.grace ? beat.placedMs : beat.startMs),
          durationMs: Math.round(beat.durationMs),
          string: stringNum,
          fret: note.fret,
          midiNote,
          freqHz: midiToFrequency(midiNote),
          noteName: midiToNoteName(midiNote),
          palmMute: note.palmMute,
          tie: note.tie,
          hammerOnOrPullOff: note.hammerOnOrPullOff,
          slide: note.slide,
          vibrato: note.vibrato,
          dead: note.dead,
          ghost: note.ghost,
          tapping: beat.tapping,
          grace: beat.grace,
          harmonic: note.harmonic,
          bendSemitones: note.bendSemitones
        };
        notes.push(event);
        if (!beat.grace) lastNoteByString.set(stringNum, event);
      }
    }
  }

  // Grace notes are placed before their beat, after earlier notes were already pushed
  notes.sort((a, b) => a.timeMs - b.timeMs);

  const beatGrid: BeatMark[] = score.beatGrid.map((mark) => ({ timeMs: mark.timeMs, accent: mark.accent }));

  return {
    songId: score.songId,
    title: score.title,
    artist: score.artist,
    trackName: score.trackName,
    tuning,
    stringCount: score.stringCount,
    totalDurationMs: Math.round(score.totalMs),
    notes,
    beatGrid,
    initialBpm: score.initialBpm
  };
}
